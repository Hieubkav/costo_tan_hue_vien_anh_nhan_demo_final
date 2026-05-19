import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

/** Nhận batch dữ liệu parsed từ client và lưu vào DB */
export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

export const importBatch = mutation({
  args: {
    monthId: v.id("months"),
    fileName: v.string(),
    isFinalBatch: v.optional(v.boolean()),
    importedEmployeeCodes: v.optional(v.array(v.string())),
    storageId: v.optional(v.id("_storage")),
    fileSize: v.optional(v.number()),
    contentType: v.optional(v.string()),
    employees: v.array(
      v.object({
        employeeCode: v.string(),
        employeeName: v.string(),
        department: v.string(),
        groupCode: v.union(v.string(), v.null()),
        groupCodeEndDate: v.union(v.string(), v.null()),
        workdays: v.number(),
        dayTokens: v.array(v.string()),
        lastDayOffPrevMonth: v.optional(v.union(v.number(), v.null())),
        overtimeHours: v.number(),
        lateMinutes: v.number(),
        phepNam: v.number(),
      })
    ),
  },
  handler: async (ctx, args) => {
    const month = await ctx.db.get(args.monthId);
    if (!month) throw new Error("Tháng không tồn tại");
    if (month.status === "finalized") throw new Error("Tháng đã chốt, không thể import lại");
    if (month.locked) throw new Error("Tháng đang bị khóa. Hãy mở khóa trước khi import.");

    if (args.isFinalBatch && args.storageId) {
      const oldBatches = await ctx.db
        .query("importBatches")
        .withIndex("by_monthId", (q) => q.eq("monthId", args.monthId))
        .collect();
      for (const oldBatch of oldBatches) {
        if (oldBatch.storageId && oldBatch.storageId !== args.storageId) {
          try {
            await ctx.storage.delete(oldBatch.storageId);
          } catch {
            await ctx.db.patch(oldBatch._id, {
              storageId: undefined,
              isLatestFile: false,
            });
          }
        }
        if (oldBatch.isLatestFile) {
          await ctx.db.patch(oldBatch._id, { isLatestFile: false });
        }
      }
    }

    // Tạo import batch
    const batchId = await ctx.db.insert("importBatches", {
      monthId: args.monthId,
      fileName: args.fileName,
      uploadedAt: Date.now(),
      status: "processing",
      totalRows: args.employees.length,
      successRows: 0,
      errorRows: 0,
      storageId: args.storageId,
      fileSize: args.fileSize,
      contentType: args.contentType,
      isLatestFile: Boolean(args.storageId),
    });

    // Lấy departments map
    const allDepts = await ctx.db.query("departments").collect();
    const deptByName = new Map(
      allDepts.map((d) => [d.name.toLowerCase(), d])
    );

    let successCount = 0;
    let errorCount = 0;
    const batchErrors: string[] = [];
    const seenCodes = new Set<string>();

    for (let i = 0; i < args.employees.length; i++) {
      const emp = args.employees[i];
      const code = emp.employeeCode.trim();

      if (!code) {
        errorCount++;
        batchErrors.push(`Row ${i + 1}: Thiếu mã nhân viên`);
        continue;
      }
      if (seenCodes.has(code)) {
        errorCount++;
        batchErrors.push(`Row ${i + 1}: Mã nhân viên ${code} bị trùng trong batch`);
        continue;
      }
      seenCodes.add(code);
      if (!emp.employeeName.trim()) {
        errorCount++;
        batchErrors.push(`Row ${i + 1}: Thiếu họ tên nhân viên ${code}`);
        continue;
      }
      if (!emp.department.trim()) {
        errorCount++;
        batchErrors.push(`Row ${i + 1}: Thiếu phòng ban của ${code}`);
        continue;
      }
      if (emp.workdays < 0) {
        errorCount++;
        batchErrors.push(`Row ${i + 1}: Ngày công âm không hợp lệ (${code})`);
        continue;
      }
      if (emp.lateMinutes < 0 || emp.overtimeHours < 0 || emp.phepNam < 0) {
        errorCount++;
        batchErrors.push(`Row ${i + 1}: Trễ/OT/phép năm âm không hợp lệ (${code})`);
        continue;
      }
      // Tìm/tạo department
      let dept = deptByName.get(emp.department.toLowerCase());
      if (!dept) {
        // Tìm gần đúng (case-insensitive, trim)
        const normalized = emp.department.trim().toLowerCase();
        for (const [key, value] of deptByName) {
          if (key.includes(normalized) || normalized.includes(key)) {
            dept = value;
            break;
          }
        }
      }

      if (!dept) {
        // Tạo phòng ban mới
        const newDeptId = await ctx.db.insert("departments", {
          name: emp.department,
          isActive: true,
        });
        const newDept = await ctx.db.get(newDeptId);
        if (newDept) {
          dept = newDept;
          deptByName.set(emp.department.toLowerCase(), newDept);
        }
      }

      if (!dept) {
        errorCount++;
        batchErrors.push(`Row ${i + 1}: Không tìm thấy phòng ban "${emp.department}"`);
        continue;
      }

      // Tìm/tạo employee
      let employee = await ctx.db
        .query("employees")
        .withIndex("by_code", (q) => q.eq("code", code))
        .first();

      if (!employee) {
        const empId = await ctx.db.insert("employees", {
          code,
          name: emp.employeeName,
          departmentId: dept._id,
          isActive: true,
        });
        employee = await ctx.db.get(empId);
      } else {
        // Cập nhật tên + phòng ban nếu cần
        await ctx.db.patch(employee._id, {
          name: emp.employeeName,
          departmentId: dept._id,
          isActive: true,
        });
      }

      if (!employee) {
        errorCount++;
        continue;
      }

      // Tạo employee month snapshot
      const existingSnapshot = await ctx.db
        .query("employeeMonthSnapshots")
        .withIndex("by_monthEmployee", (q) =>
          q.eq("monthId", args.monthId).eq("employeeId", employee!._id)
        )
        .first();

      if (existingSnapshot) {
        await ctx.db.patch(existingSnapshot._id, {
          departmentId: dept._id,
          workdays: emp.workdays,
          overtimeHours: emp.overtimeHours,
          lateMinutes: emp.lateMinutes,
          phepNam: emp.phepNam,
          groupCode: emp.groupCode ?? undefined,
          groupCodeEndDate: emp.groupCodeEndDate ?? undefined,
          dayTokens: emp.dayTokens,
          lastDayOffPrevMonth: emp.lastDayOffPrevMonth ?? existingSnapshot.lastDayOffPrevMonth,
          isActive: true,
        });
      } else {
        await ctx.db.insert("employeeMonthSnapshots", {
          monthId: args.monthId,
          employeeId: employee._id,
          departmentId: dept._id,
          workdays: emp.workdays,
          overtimeHours: emp.overtimeHours,
          lateMinutes: emp.lateMinutes,
          phepNam: emp.phepNam,
          groupCode: emp.groupCode ?? undefined,
          groupCodeEndDate: emp.groupCodeEndDate ?? undefined,
          dayTokens: emp.dayTokens,
          lastDayOffPrevMonth: emp.lastDayOffPrevMonth ?? undefined,
          isActive: true,
        });
      }

      // Lưu import row
      await ctx.db.insert("importRows", {
        batchId,
        rowIndex: i,
        employeeCode: code,
        employeeName: emp.employeeName,
        department: emp.department,
        rawData: emp,
        status: "matched",
        matchedEmployeeId: employee._id,
      });

      successCount++;
    }

    if (args.isFinalBatch && args.importedEmployeeCodes) {
      const imported = new Set(args.importedEmployeeCodes.map((code) => code.trim()).filter(Boolean));
      const snapshots = await ctx.db
        .query("employeeMonthSnapshots")
        .withIndex("by_monthId", (q) => q.eq("monthId", args.monthId))
        .collect();

      const employeesForSnaps = await Promise.all(snapshots.map((s) => ctx.db.get(s.employeeId)));
      const empMap = new Map(employeesForSnaps.filter(Boolean).map((e) => [e!._id, e!]));
      for (const snapshot of snapshots) {
        const employee = empMap.get(snapshot.employeeId);
        if (!employee) continue;
        if (!imported.has(employee.code) && snapshot.isActive) {
          await ctx.db.patch(snapshot._id, { isActive: false });
          await ctx.db.patch(employee._id, { isActive: false });
          await ctx.db.insert("auditLogs", {
            monthId: args.monthId,
            employeeId: employee._id,
            action: "deactivate_missing_from_import",
            changedAt: Date.now(),
            oldValue: "active",
            newValue: "inactive",
          });
        }
      }
    }

    // Cập nhật batch
    await ctx.db.patch(batchId, {
      status: errorCount > 0 && successCount === 0 ? "error" : "completed",
      successRows: successCount,
      errorRows: errorCount,
      errors: batchErrors.length > 0 ? batchErrors : undefined,
    });

    // Cập nhật month status
    if (month.status === "draft") {
      await ctx.db.patch(args.monthId, { status: "running" });
    }

    await ctx.db.insert("auditLogs", {
      monthId: args.monthId,
      action: "import_batch",
      changedAt: Date.now(),
      newValue: `file=${args.fileName}; rows=${args.employees.length}; success=${successCount}; errors=${errorCount}; final=${Boolean(args.isFinalBatch)}`,
    });

    return {
      batchId,
      totalRows: args.employees.length,
      successRows: successCount,
      errorRows: errorCount,
      errors: batchErrors,
    };
  },
});

/** Lấy danh sách import batches cho 1 tháng */
export const listBatches = query({
  args: { monthId: v.id("months") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("importBatches")
      .withIndex("by_monthId", (q) => q.eq("monthId", args.monthId))
      .collect();
  },
});

export const getLatestUploadedFile = query({
  args: { monthId: v.id("months") },
  handler: async (ctx, args) => {
    // Scan desc by creation time, tìm batch đầu tiên có storageId — tránh collect all
    const cursor = ctx.db
      .query("importBatches")
      .withIndex("by_monthId", (q) => q.eq("monthId", args.monthId))
      .order("desc");
    for await (const batch of cursor) {
      if (batch.storageId) {
        return {
          fileName: batch.fileName,
          uploadedAt: batch.uploadedAt,
          fileSize: batch.fileSize,
          contentType: batch.contentType,
          url: await ctx.storage.getUrl(batch.storageId),
        };
      }
    }
    return null;
  },
});

/** Lấy snapshots nhân viên theo tháng — optimized batch load */
export const getMonthSnapshots = query({
  args: { monthId: v.id("months") },
  handler: async (ctx, args) => {
    const snapshots = await ctx.db
      .query("employeeMonthSnapshots")
      .withIndex("by_monthId", (q) => q.eq("monthId", args.monthId))
      .collect();

    const employeeIds = [...new Set(snapshots.map((snapshot) => snapshot.employeeId))];
    const departmentIds = [...new Set(snapshots.map((snapshot) => snapshot.departmentId))];
    const [employees, departments] = await Promise.all([
      Promise.all(employeeIds.map((id) => ctx.db.get(id))),
      Promise.all(departmentIds.map((id) => ctx.db.get(id))),
    ]);
    const empMap = new Map(employees.filter(Boolean).map((e) => [e!._id, e!]));
    const deptMap = new Map(departments.filter(Boolean).map((d) => [d!._id, d!]));

    const results = snapshots.map((snap) => {
      const employee = empMap.get(snap.employeeId);
      const department = deptMap.get(snap.departmentId);
      return {
        ...snap,
        employeeCode: employee?.code ?? "",
        employeeName: employee?.name ?? "",
        departmentName: department?.name ?? "",
      };
    });

    results.sort((a, b) => {
      const deptCmp = a.departmentName.localeCompare(b.departmentName);
      if (deptCmp !== 0) return deptCmp;
      return a.employeeName.localeCompare(b.employeeName);
    });

    return results;
  },
});

/** Đếm snapshots theo phòng ban — optimized */
export const getMonthStats = query({
  args: { monthId: v.id("months") },
  handler: async (ctx, args) => {
    const snapshots = await ctx.db
      .query("employeeMonthSnapshots")
      .withIndex("by_monthActive", (q) => q.eq("monthId", args.monthId).eq("isActive", true))
      .collect();

    const departmentIds = [...new Set(snapshots.map((snapshot) => snapshot.departmentId))];
    const departments = await Promise.all(departmentIds.map((id) => ctx.db.get(id)));
    const deptMap = new Map(departments.filter(Boolean).map((d) => [d!._id, d!]));

    const byDept: Record<string, { count: number; deptId: string; deptName: string }> = {};
    let totalEmployees = 0;
    let totalWithOT = 0;
    let totalWithLate = 0;
    let totalWithPN = 0;
    let totalWithGroup = 0;

    for (const s of snapshots) {
      totalEmployees++;
      if ((s.overtimeHours ?? 0) > 0) totalWithOT++;
      if ((s.lateMinutes ?? 0) > 0) totalWithLate++;
      if ((s.phepNam ?? 0) > 0) totalWithPN++;
      if (s.groupCode) totalWithGroup++;

      const deptName = deptMap.get(s.departmentId)?.name ?? "Không xác định";
      const key = s.departmentId;
      if (!byDept[key]) byDept[key] = { count: 0, deptId: key, deptName };
      byDept[key].count++;
    }

    return {
      totalEmployees,
      totalWithOT,
      totalWithLate,
      totalWithPN,
      totalWithGroup,
      byDepartment: Object.values(byDept).sort((a, b) =>
        a.deptName.localeCompare(b.deptName)
      ),
    };
  },
});

export const getImportReviewData = query({
  args: { monthId: v.id("months") },
  handler: async (ctx, args) => {
    const snapshots = await ctx.db
      .query("employeeMonthSnapshots")
      .withIndex("by_monthId", (q) => q.eq("monthId", args.monthId))
      .collect();
    const employeeIds = [...new Set(snapshots.map((snapshot) => snapshot.employeeId))];
    const departmentIds = [...new Set(snapshots.map((snapshot) => snapshot.departmentId))];
    const [employeesById, departmentsById] = await Promise.all([
      Promise.all(employeeIds.map((id) => ctx.db.get(id))),
      Promise.all(departmentIds.map((id) => ctx.db.get(id))),
    ]);
    const empMap = new Map(employeesById.filter(Boolean).map((employee) => [employee!._id, employee!]));
    const deptMap = new Map(departmentsById.filter(Boolean).map((dept) => [dept!._id, dept!]));
    const employees = snapshots.map((snapshot) => {
      const employee = empMap.get(snapshot.employeeId);
      const department = deptMap.get(snapshot.departmentId);
      return {
        employeeId: snapshot.employeeId,
        code: employee?.code ?? "",
        name: employee?.name ?? "",
        department: department?.name ?? "Không xác định",
        isActive: snapshot.isActive,
        workdays: snapshot.workdays ?? 0,
        lateMinutes: snapshot.lateMinutes ?? 0,
        overtimeHours: snapshot.overtimeHours ?? 0,
        phepNam: snapshot.phepNam ?? 0,
        groupCode: snapshot.groupCode,
        groupCodeEndDate: snapshot.groupCodeEndDate,
        lastDayOffPrevMonth: snapshot.lastDayOffPrevMonth,
      };
    }).sort((a, b) => {
      const deptCmp = a.department.localeCompare(b.department);
      if (deptCmp !== 0) return deptCmp;
      return a.name.localeCompare(b.name);
    });

    const departments = new Map<string, { name: string; total: number; active: number; inactive: number }>();
    const groups = new Map<string, { code: string; count: number; withEndDate: number }>();
    const late = [];
    const overtime = [];
    const annualLeave = [];
    const previousRest = [];

    for (const employee of employees) {
      const dept = departments.get(employee.department) ?? { name: employee.department, total: 0, active: 0, inactive: 0 };
      dept.total++;
      if (employee.isActive) dept.active++; else dept.inactive++;
      departments.set(employee.department, dept);

      if (employee.groupCode) {
        const group = groups.get(employee.groupCode) ?? { code: employee.groupCode, count: 0, withEndDate: 0 };
        group.count++;
        if (employee.groupCodeEndDate) group.withEndDate++;
        groups.set(employee.groupCode, group);
      }
      if (employee.lateMinutes > 0) late.push(employee);
      if (employee.overtimeHours > 0) overtime.push(employee);
      if (employee.phepNam > 0) annualLeave.push(employee);
      if (employee.lastDayOffPrevMonth) previousRest.push(employee);
    }

    return {
      employees,
      departments: [...departments.values()].sort((a, b) => a.name.localeCompare(b.name)),
      groups: [...groups.values()].sort((a, b) => a.code.localeCompare(b.code)),
      late,
      overtime,
      annualLeave,
      previousRest,
    };
  },
});

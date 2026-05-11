import { mutation, query } from "./_generated/server";
import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";

const dayTypeToToken: Record<number, string> = {
  0: "X",
  1: "LP",
  2: "PN",
  3: "Ô",
  4: "TS",
  5: "DS",
  6: "O",
  7: "NL",
  8: "OF",
  9: "P",
};

function sourceMonthKey(monthId: string) {
  return `duckdb:${monthId}`;
}

function parseMonth(value: string) {
  const [month, year] = value.split("/").map(Number);
  return { month, year, daysInMonth: new Date(year, month, 0).getDate() };
}

function toNumber(value: unknown) {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

async function getDepartmentBySource(ctx: any, key: string, sourceId?: string, code?: string) {
  if (sourceId) {
    const byId = await ctx.db
      .query("departments")
      .withIndex("by_source", (q: any) => q.eq("sourceMonthKey", key).eq("sourceId", sourceId))
      .first();
    if (byId) return byId;
  }
  if (code) {
    return await ctx.db
      .query("departments")
      .withIndex("by_sourceCode", (q: any) => q.eq("sourceMonthKey", key).eq("code", code.toUpperCase()))
      .first();
  }
  return null;
}

async function ensureFallbackDepartment(ctx: any, key: string) {
  const existing = await getDepartmentBySource(ctx, key, "__UNKNOWN__", "__UNKNOWN__");
  if (existing) return existing._id as Id<"departments">;
  return await ctx.db.insert("departments", {
    name: "Chưa xác định",
    code: "__UNKNOWN__",
    sourceMonthKey: key,
    sourceId: "__UNKNOWN__",
    isActive: true,
    sortOrder: 999999,
  });
}

function buildRules(rows: any[]) {
  const byKey = new Map(rows.map((r) => [r.param_key, r]));
  const numberRule = (key: string, fallback: number) => {
    const value = Number(byKey.get(key)?.param_value);
    return Number.isFinite(value) ? value : fallback;
  };
  return {
    maxConsecutiveWorkdays: numberRule("max_consecutive_days", 6),
    maxCrossMonthRestGapDays: 6,
    restBalanceMaxDifference: 1,
    shiftBalanceMaxDifference: 1,
    lateMaxMinutesPerDay: 9,
    minOvertimeMinutesPerDay: 60,
    maxOvertimeMinutesBetweenRestDays: 720,
    sameDepartmentDailyOtMaxDifferenceMinutes: 30,
    specialGroupMaxHoursPerDayDefault: 7,
    pnPlacement: "rest_tail",
    pnPlacementStrictness: "warning",
    balanceRestByDepartment: true,
    protectedDepartmentNames: ["Ban giám đốc", "Ban Giám Đốc"],
    multiShiftDepartmentNames: ["Bảo vệ", "Cửa Hàng", "Nhà Hàng", "Kinh Doanh"],
    importAuxPriority: "sheet1_over_template",
    duckdbRawRules: rows,
  };
}

export const importConfig = mutation({
  args: {
    months: v.array(v.any()),
    departments: v.array(v.any()),
    shifts: v.array(v.any()),
    leaveTypes: v.array(v.any()),
    specialGroups: v.array(v.any()),
    allocRules: v.array(v.any()),
    distributionStatus: v.array(v.any()),
  },
  handler: async (ctx, args) => {
    const monthIdMap: Record<string, string> = {};

    for (const row of args.months) {
      const parsed = parseMonth(String(row.month));
      const key = sourceMonthKey(String(row.id));
      const existing = await ctx.db
        .query("months")
        .withIndex("by_yearMonth", (q) => q.eq("year", parsed.year).eq("month", parsed.month))
        .first();
      const monthAllocRules = args.allocRules.filter((r) => r.month_id === row.id);
      const status = args.distributionStatus.find((s) => s.month_id === row.id);
      const settings = {
        version: 1,
        source: {
          type: "duckdb_migration",
          label: `Migrated from DuckDB ${row.id}`,
          capturedAt: Date.now(),
        },
        rules: buildRules(monthAllocRules),
        priorMonth: { required: true, strategy: "import_last_rest_day" },
        snapshots: { departments: [], workSchedules: [], leaveTypes: [], specialGroups: [] },
        migration: {
          source: "duckdb",
          duckdbId: row.id,
          sourceMonthKey: key,
          label: row.label,
          fromDate: row.from_date,
          toDate: row.to_date,
          note: row.note,
          distributionStatus: status ?? null,
        },
      };
      const patch = { year: parsed.year, month: parsed.month, daysInMonth: parsed.daysInMonth, status: "draft" as const, settings };
      const monthId = existing ? existing._id : await ctx.db.insert("months", patch);
      if (existing) await ctx.db.patch(existing._id, patch);
      monthIdMap[row.id] = String(monthId);
    }

    for (const d of args.departments) {
      const key = sourceMonthKey(String(d.month_id));
      const existing = await getDepartmentBySource(ctx, key, String(d.id), String(d.code));
      const doc = {
        name: String(d.name || d.code || "Chưa đặt tên"),
        code: String(d.code || "").toUpperCase(),
        sourceMonthKey: key,
        sourceId: String(d.id),
        isActive: Boolean(d.active),
      };
      if (existing) await ctx.db.patch(existing._id, doc);
      else await ctx.db.insert("departments", doc);
    }

    for (const sg of args.specialGroups) {
      const key = sourceMonthKey(String(sg.month_id));
      const existing = await ctx.db.query("specialGroups")
        .withIndex("by_source", (q) => q.eq("sourceMonthKey", key).eq("sourceId", String(sg.id)))
        .first();
      const doc = {
        code: String(sg.code || "").toUpperCase(),
        name: String(sg.name || sg.code || "Nhóm đặc thù"),
        sourceMonthKey: key,
        sourceId: String(sg.id),
        maxHoursPerDay: toNumber(sg.work_hours || 7),
      };
      if (existing) await ctx.db.patch(existing._id, doc);
      else await ctx.db.insert("specialGroups", doc);
    }

    for (const lt of args.leaveTypes) {
      const key = sourceMonthKey(String(lt.month_id));
      const existing = await ctx.db.query("leaveTypes")
        .withIndex("by_source", (q) => q.eq("sourceMonthKey", key).eq("sourceId", String(lt.id)))
        .first();
      const code = String(lt.code || "").trim();
      const doc = {
        code,
        name: String(lt.name || code),
        sourceMonthKey: key,
        sourceId: String(lt.id),
        isPaid: Boolean(lt.paid),
        affectsWorkday: !["X", "X/2", "LL", "LN"].includes(code),
      };
      if (existing) await ctx.db.patch(existing._id, doc);
      else await ctx.db.insert("leaveTypes", doc);
    }

    for (const s of args.shifts) {
      const key = sourceMonthKey(String(s.month_id));
      const dept = await getDepartmentBySource(ctx, key, s.department_id ? String(s.department_id) : undefined);
      const existing = await ctx.db.query("workSchedules")
        .withIndex("by_source", (q) => q.eq("sourceMonthKey", key).eq("sourceId", String(s.id)))
        .first();
      const shiftType: "shift1" | "shift2" | false = String(s.shift_type).includes("2")
        ? "shift2"
        : String(s.shift_type).includes("1")
          ? "shift1"
          : false;
      const doc = {
        name: String(s.name || "Ca làm việc"),
        departmentId: dept?._id,
        sourceMonthKey: key,
        sourceId: String(s.id),
        checkInTime: String(s.clock_in || "07:30"),
        checkInTimeFrom: String(s.window_start || s.clock_in || "07:30"),
        checkOutTime: String(s.clock_out || "16:30"),
        checkOutTimeTo: String(s.window_end || s.clock_out || "16:30"),
        shiftType,
        overtimeCalculationMethod: String(s.ot_calc || "").includes("giờ vào") ? "subtract_from_checkin" as const : "add_to_checkout" as const,
        overtimeThreshold: toNumber(s.ot_threshold),
        lateThreshold: toNumber(s.late_minutes),
        isDefault: Boolean(s.is_default),
      };
      if (existing) await ctx.db.patch(existing._id, doc);
      else await ctx.db.insert("workSchedules", doc);
    }

    for (const row of args.months) {
      const monthId = monthIdMap[row.id] as Id<"months">;
      const key = sourceMonthKey(String(row.id));
      const month = await ctx.db.get(monthId);
      if (!month) continue;
      const [departments, workSchedules, leaveTypes, specialGroups] = await Promise.all([
        ctx.db.query("departments").withIndex("by_source", (q: any) => q.eq("sourceMonthKey", key)).collect(),
        ctx.db.query("workSchedules").withIndex("by_sourceMonth", (q: any) => q.eq("sourceMonthKey", key)).collect(),
        ctx.db.query("leaveTypes").withIndex("by_sourceMonth", (q: any) => q.eq("sourceMonthKey", key)).collect(),
        ctx.db.query("specialGroups").withIndex("by_sourceMonth", (q: any) => q.eq("sourceMonthKey", key)).collect(),
      ]);
      await ensureFallbackDepartment(ctx, key);
      await ctx.db.patch(monthId, {
        settings: {
          ...month.settings,
          snapshots: {
            departments: departments.map((d: any) => ({ id: d._id, name: d.name, code: d.code, isActive: d.isActive })),
            workSchedules: workSchedules.map((s: any) => ({ id: s._id, name: s.name, departmentId: s.departmentId, shiftType: s.shiftType, checkInTime: s.checkInTime, checkInTimeFrom: s.checkInTimeFrom, checkOutTime: s.checkOutTime, checkOutTimeTo: s.checkOutTimeTo, overtimeCalculationMethod: s.overtimeCalculationMethod, overtimeThreshold: s.overtimeThreshold, lateThreshold: s.lateThreshold, isDefault: s.isDefault })),
            leaveTypes: leaveTypes.map((t: any) => ({ code: t.code, name: t.name, isPaid: t.isPaid, affectsWorkday: t.affectsWorkday })),
            specialGroups: specialGroups.map((g: any) => ({ code: g.code, name: g.name, maxHoursPerDay: g.maxHoursPerDay })),
          },
        },
      });
    }

    return { months: args.months.length, departments: args.departments.length, shifts: args.shifts.length };
  },
});

export const importEmployees = mutation({
  args: { rows: v.array(v.any()) },
  handler: async (ctx, args) => {
    let imported = 0;
    for (const row of args.rows) {
      const key = sourceMonthKey(String(row.month_id));
      const { month, year } = parseMonth(String(row.month_value));
      const monthDoc = await ctx.db.query("months")
        .withIndex("by_yearMonth", (q) => q.eq("year", year).eq("month", month))
        .first();
      if (!monthDoc) continue;
      const dept = await getDepartmentBySource(ctx, key, row.department_id ? String(row.department_id) : undefined, row.ma_pb ? String(row.ma_pb) : undefined);
      const fallbackDepartmentId = await ensureFallbackDepartment(ctx, key);
      const departmentId = (dept?._id ?? fallbackDepartmentId) as Id<"departments">;
      let employee = await ctx.db.query("employees")
        .withIndex("by_code", (q) => q.eq("code", String(row.code)))
        .first();
      if (!employee) {
        const id = await ctx.db.insert("employees", {
          code: String(row.code),
          name: String(row.name),
          departmentId,
          sourceSystem: "duckdb",
          sourceIds: [String(row.id)],
          isActive: Boolean(row.active),
        });
        employee = await ctx.db.get(id);
      } else {
        const sourceIds = new Set([...(employee.sourceIds ?? []), String(row.id)]);
        await ctx.db.patch(employee._id, {
          name: String(row.name || employee.name),
          departmentId: employee.departmentId ?? departmentId,
          sourceSystem: employee.sourceSystem ?? "duckdb",
          sourceIds: [...sourceIds],
          isActive: Boolean(row.active),
        });
      }
      if (!employee) continue;
      const existingSnap = await ctx.db.query("employeeMonthSnapshots")
        .withIndex("by_monthEmployee", (q) => q.eq("monthId", monthDoc._id).eq("employeeId", employee._id))
        .first();
      const dayTokens = Array.from({ length: monthDoc.daysInMonth }, (_, i) => String(row[`day_${i + 1}`] ?? "").trim());
      const snapshot = {
        monthId: monthDoc._id,
        employeeId: employee._id,
        departmentId,
        sourceMonthKey: key,
        sourceEmployeeId: String(row.id),
        workdays: toNumber(row.workdays),
        overtimeHours: toNumber(row.overtime_hours),
        lateMinutes: toNumber(row.late_minutes),
        phepNam: toNumber(row.phep_nam),
        groupCode: row.special_group ? String(row.special_group) : undefined,
        groupCodeEndDate: row.group_code_end_date ? String(row.group_code_end_date) : undefined,
        dayTokens,
        lastDayOffPrevMonth: row.ngay_nghi_cuoi_thang_truoc ? toNumber(row.ngay_nghi_cuoi_thang_truoc) : undefined,
        isActive: Boolean(row.active),
      };
      if (existingSnap) await ctx.db.patch(existingSnap._id, snapshot);
      else await ctx.db.insert("employeeMonthSnapshots", snapshot);
      imported++;
    }
    return { imported };
  },
});

export const importAttendance = mutation({
  args: { rows: v.array(v.any()) },
  handler: async (ctx, args) => {
    let imported = 0;
    for (const row of args.rows) {
      const key = sourceMonthKey(String(row.month_id));
      const { month, year } = parseMonth(String(row.month_value));
      const monthDoc = await ctx.db.query("months")
        .withIndex("by_yearMonth", (q) => q.eq("year", year).eq("month", month))
        .first();
      if (!monthDoc) continue;
      const snapshot = await ctx.db.query("employeeMonthSnapshots")
        .withIndex("by_sourceMonthEmployee", (q) => q.eq("sourceMonthKey", key).eq("sourceEmployeeId", String(row.employee_id)))
        .first();
      if (!snapshot) continue;
      const day = toNumber(row.day);
      const existing = await ctx.db.query("attendanceDayEntries")
        .withIndex("by_monthEmployeeDay", (q) => q.eq("monthId", monthDoc._id).eq("employeeId", snapshot.employeeId).eq("day", day))
        .first();
      const shiftCode = String(row.shift_code ?? "");
      const doc = {
        monthId: monthDoc._id,
        employeeId: snapshot.employeeId,
        day,
        token: dayTypeToToken[toNumber(row.day_type)] ?? "X",
        shiftType: shiftCode.includes("2") ? "shift2" as const : shiftCode.includes("1") ? "shift1" as const : undefined,
        checkIn: row.check_in ? String(row.check_in) : undefined,
        checkOut: row.check_out ? String(row.check_out) : undefined,
        lateMinutes: toNumber(row.late_mins),
        overtimeMinutes: Math.round(toNumber(row.ot_hours) * 60),
        isManualEdit: false,
        source: "allocated" as const,
      };
      if (existing) await ctx.db.patch(existing._id, doc);
      else await ctx.db.insert("attendanceDayEntries", doc);
      imported++;
    }
    return { imported };
  },
});

export const getMigrationSummary = query({
  args: {},
  handler: async (ctx) => {
    const months = await ctx.db.query("months").collect();
    const migratedMonths = months.filter((m) => m.settings?.migration?.source === "duckdb");
    const byMonth = await Promise.all(migratedMonths.map(async (m) => {
      const snapshots = await ctx.db.query("employeeMonthSnapshots")
        .withIndex("by_monthId", (q) => q.eq("monthId", m._id))
        .collect();
      const attendance = await ctx.db.query("attendanceDayEntries")
        .withIndex("by_monthDay", (q) => q.eq("monthId", m._id))
        .take(10000);
      return {
        duckdbId: m.settings?.migration?.duckdbId,
        convexId: String(m._id),
        month: `${String(m.month).padStart(2, "0")}/${m.year}`,
        employees: snapshots.length,
        attendanceEntries: attendance.length,
        attendanceEntriesCapped: attendance.length >= 10000,
      };
    }));
    return {
      months: migratedMonths.length,
      byMonth,
      departments: (await ctx.db.query("departments").collect()).filter((d) => d.sourceMonthKey?.startsWith("duckdb:")).length,
      workSchedules: (await ctx.db.query("workSchedules").collect()).filter((s) => s.sourceMonthKey?.startsWith("duckdb:")).length,
      leaveTypes: (await ctx.db.query("leaveTypes").collect()).filter((t) => t.sourceMonthKey?.startsWith("duckdb:")).length,
      specialGroups: (await ctx.db.query("specialGroups").collect()).filter((g) => g.sourceMonthKey?.startsWith("duckdb:")).length,
    };
  },
});

export const listMigratedMonths = query({
  args: {},
  handler: async (ctx) => {
    const months = await ctx.db.query("months").collect();
    return months
      .filter((m) => m.settings?.migration?.source === "duckdb")
      .map((m) => ({
        id: m._id,
        duckdbId: m.settings?.migration?.duckdbId,
        month: `${String(m.month).padStart(2, "0")}/${m.year}`,
      }));
  },
});

export const paginateAttendanceEntries = query({
  args: {
    monthId: v.id("months"),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("attendanceDayEntries")
      .withIndex("by_monthDay", (q) => q.eq("monthId", args.monthId))
      .paginate(args.paginationOpts);
  },
});

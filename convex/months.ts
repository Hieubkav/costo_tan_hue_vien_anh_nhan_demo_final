import { query, mutation, action, internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { UPSTREAM_ALLOC_RULES } from "./upstreamSeedData";

type MonthSettings = {
  version: number;
  source: {
    type: "default" | "previous_month" | "copied_month";
    monthId?: Id<"months">;
    label: string;
    capturedAt: number;
  };
  rules: {
    maxConsecutiveWorkdays: number;
    maxCrossMonthRestGapDays: number;
    restBalanceMaxDifference: number;
    maxDayOffDifference?: number;
    shiftBalanceMaxDifference: number;
    lateMaxMinutesPerDay: number;
    minOvertimeMinutesPerDay: number;
    maxOvertimeMinutesBetweenRestDays: number;
    sameDepartmentDailyOtMaxDifferenceMinutes: number;
    specialGroupMaxHoursPerDayDefault: number;
    pnPlacement: "rest_tail";
    pnPlacementStrictness: "warning";
    pnStartFromDay?: number;
    balanceRestByDepartment: boolean;
    protectedDepartmentNames: string[];
    multiShiftDepartmentNames: string[];
    importAuxPriority: "sheet1_over_template";
  };
  priorMonth: {
    required: boolean;
    strategy: "system_previous_month" | "import_last_rest_day" | "fallback_no_previous";
    warning?: string;
  };
  snapshots: {
    departments: { id: Id<"departments">; name: string; isActive: boolean; sortOrder?: number }[];
    workSchedules: {
      id: Id<"workSchedules">;
      name: string;
      departmentId?: Id<"departments">;
      shiftType: "shift1" | "shift2" | false;
      checkInTime: string;
      checkInTimeFrom: string;
      checkOutTime: string;
      checkOutTimeTo: string;
      overtimeCalculationMethod: "add_to_checkout" | "subtract_from_checkin";
      overtimeThreshold: number;
      lateThreshold: number;
      isDefault: boolean;
    }[];
    leaveTypes: { code: string; name: string; isPaid: boolean; affectsWorkday: boolean; sortOrder?: number }[];
    specialGroups: { code: string; name: string; maxHoursPerDay: number }[];
  };
};

const formatDateTime = (time: number) => {
  const date = new Date(time);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

const previousYearMonth = (year: number, month: number) =>
  month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };

async function buildDefaultSettings(
  ctx: any,
  input: { year: number; month: number; sourceMonthId?: Id<"months"> }
): Promise<MonthSettings> {
  const prevYm = previousYearMonth(input.year, input.month);
  const [departments, workSchedules, leaveTypes, specialGroups, previousMonth, sourceMonth] = await Promise.all([
    ctx.db.query("departments").collect(),
    ctx.db.query("workSchedules").collect(),
    ctx.db.query("leaveTypes").collect(),
    ctx.db.query("specialGroups").collect(),
    ctx.db.query("months")
      .withIndex("by_yearMonth", (q: any) => q.eq("year", prevYm.year).eq("month", prevYm.month))
      .first(),
    input.sourceMonthId ? ctx.db.get(input.sourceMonthId) : Promise.resolve(null),
  ]);

  const copiedSettings = sourceMonth?.settings as MonthSettings | undefined;
  const copiedRules = copiedSettings?.rules;
  const sourceType = input.sourceMonthId
    ? "copied_month"
    : previousMonth?.settings
      ? "previous_month"
      : "default";
  const sourceId = input.sourceMonthId ?? (sourceType === "previous_month" ? previousMonth?._id : undefined);
  const sourceLabel = sourceMonth
    ? `Copy từ tháng ${sourceMonth.month}/${sourceMonth.year}`
    : previousMonth?.settings
      ? `Copy từ tháng liền kề ${previousMonth.month}/${previousMonth.year}`
      : "Cấu hình chuẩn chung Tân Huê Viên";

  return {
    version: 1,
    source: {
      type: sourceType,
      monthId: sourceId,
      label: sourceLabel,
      capturedAt: Date.now(),
    },
    rules: {
      maxConsecutiveWorkdays: copiedRules?.maxConsecutiveWorkdays ?? 6,
      maxCrossMonthRestGapDays: copiedRules?.maxCrossMonthRestGapDays ?? 6,
      restBalanceMaxDifference: copiedRules?.restBalanceMaxDifference ?? 1,
      maxDayOffDifference: copiedRules?.maxDayOffDifference ?? UPSTREAM_ALLOC_RULES.maxDayOffDifference,
      shiftBalanceMaxDifference: copiedRules?.shiftBalanceMaxDifference ?? 1,
      lateMaxMinutesPerDay: copiedRules?.lateMaxMinutesPerDay ?? 9,
      minOvertimeMinutesPerDay: copiedRules?.minOvertimeMinutesPerDay ?? 60,
      maxOvertimeMinutesBetweenRestDays: copiedRules?.maxOvertimeMinutesBetweenRestDays ?? 720,
      sameDepartmentDailyOtMaxDifferenceMinutes: copiedRules?.sameDepartmentDailyOtMaxDifferenceMinutes ?? 30,
      specialGroupMaxHoursPerDayDefault: copiedRules?.specialGroupMaxHoursPerDayDefault ?? 7,
      pnPlacement: "rest_tail",
      pnPlacementStrictness: "warning",
      pnStartFromDay: copiedRules?.pnStartFromDay ?? UPSTREAM_ALLOC_RULES.pnStartFromDay,
      balanceRestByDepartment: copiedRules?.balanceRestByDepartment ?? true,
      protectedDepartmentNames: copiedRules?.protectedDepartmentNames ?? ["Ban giám đốc"],
      multiShiftDepartmentNames: copiedRules?.multiShiftDepartmentNames ?? ["Bảo vệ", "Cửa Hàng", "Nhà Hàng", "Kinh Doanh"],
      importAuxPriority: "sheet1_over_template",
    },
    priorMonth: {
      required: true,
      strategy: previousMonth ? "system_previous_month" : "import_last_rest_day",
      warning: previousMonth
        ? undefined
        : "Không có tháng liền kề trước trong hệ thống. Cần dùng cột ngày nghỉ cuối tháng trước từ import hoặc fallback an toàn.",
    },
    snapshots: {
      departments: departments.map((department: any) => ({
        id: department._id,
        name: department.name,
        isActive: department.isActive,
        sortOrder: department.sortOrder,
      })),
      workSchedules: workSchedules.map((schedule: any) => ({
        id: schedule._id,
        name: schedule.name,
        departmentId: schedule.departmentId,
        shiftType: schedule.shiftType,
        checkInTime: schedule.checkInTime,
        checkInTimeFrom: schedule.checkInTimeFrom,
        checkOutTime: schedule.checkOutTime,
        checkOutTimeTo: schedule.checkOutTimeTo,
        overtimeCalculationMethod: schedule.overtimeCalculationMethod,
        overtimeThreshold: schedule.overtimeThreshold,
        lateThreshold: schedule.lateThreshold,
        isDefault: schedule.isDefault,
      })),
      leaveTypes: leaveTypes.map((type: any) => ({
        code: type.code,
        name: type.name,
        isPaid: type.isPaid,
        affectsWorkday: type.affectsWorkday,
        sortOrder: type.sortOrder,
      })),
      specialGroups: specialGroups.map((group: any) => ({
        code: group.code,
        name: group.name,
        maxHoursPerDay: group.maxHoursPerDay,
      })),
    },
  };
}

/** Lấy tất cả tháng, sắp xếp mới nhất trước */
export const list = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("months")
      .withIndex("by_yearMonth")
      .order("desc")
      .collect();
  },
});

/** Lấy danh sách tháng kèm tổng nhân viên để hiển thị dạng list view */
export const listWithStats = query({
  args: {},
  handler: async (ctx) => {
    const months = await ctx.db.query("months")
      .withIndex("by_yearMonth")
      .order("desc")
      .collect();
    const employeeCounts = await Promise.all(
      months.map(async (month) => {
        const snapshots = await ctx.db
          .query("employeeMonthSnapshots")
          .withIndex("by_monthActive", (q) => q.eq("monthId", month._id).eq("isActive", true))
          .take(501);
        return [String(month._id), snapshots.length > 500 ? 500 : snapshots.length] as const;
      })
    );
    const employeeCountByMonth = new Map(employeeCounts);

    return months.map((month) => ({
      ...month,
      name: `Tháng ${month.month}/${month.year} - ${formatDateTime(month._creationTime)}`,
      monthDate: `01/${String(month.month).padStart(2, "0")}/${month.year}`,
      employeeCount: employeeCountByMonth.get(String(month._id)) ?? 0,
      employeeCountCapped: (employeeCountByMonth.get(String(month._id)) ?? 0) >= 500,
    }));
  },
});

/** Lấy tháng theo ID */
export const getById = query({
  args: { id: v.id("months") },
  handler: async (ctx, args) => {
    const month = await ctx.db.get(args.id);
    if (!month) return null;

    // Pipeline progress — inline to save a round-trip
    const emptyProgress = { import: false, allocate: false, shift: false, lateot: false, inout: false, validate: false, review: false };
    const snap = await ctx.db.query("employeeMonthSnapshots")
      .withIndex("by_monthId", (q) => q.eq("monthId", args.id))
      .first();
    if (!snap) return { ...month, pipeline: emptyProgress };

    const sampleEmpId = snap.employeeId;
    const entry = await ctx.db.query("attendanceDayEntries")
      .withIndex("by_monthEmployee", (q) => q.eq("monthId", args.id).eq("employeeId", sampleEmpId))
      .first();
    if (!entry) return { ...month, pipeline: { ...emptyProgress, import: true } };

    const hasShift = !!entry.shiftId;
    const entries = await ctx.db.query("attendanceDayEntries")
      .withIndex("by_monthEmployee", (q) => q.eq("monthId", args.id).eq("employeeId", sampleEmpId))
      .collect();
    const workEntries = entries.filter(e => e.token === "X" || e.token === "LL" || e.token === "LN");
    const hasLateOTData = workEntries.some(e => (e.lateMinutes ?? 0) > 0 || (e.overtimeMinutes ?? 0) > 0);
    const noLateOTNeeded = (snap.lateMinutes ?? 0) === 0 && (snap.overtimeHours ?? 0) === 0;
    const hasLateOT = hasShift && (hasLateOTData || noLateOTNeeded);
    const hasInOut = hasLateOT && workEntries.some(e => !!e.checkIn && e.checkIn !== "00:00");
    const violation = await ctx.db.query("violations")
      .withIndex("by_monthId", (q) => q.eq("monthId", args.id))
      .first();
    const hasValidate = hasInOut && violation !== null;
    const finalization = await ctx.db.query("finalizationResults")
      .withIndex("by_monthId", (q) => q.eq("monthId", args.id))
      .first();

    return {
      ...month,
      pipeline: { import: true, allocate: true, shift: hasShift, lateot: hasLateOT, inout: hasInOut, validate: hasValidate, review: finalization !== null },
    };
  },
});

export const getConfigSummary = query({
  args: { id: v.id("months") },
  handler: async (ctx, args) => {
    const month = await ctx.db.get(args.id);
    if (!month) throw new Error("Tháng không tồn tại");
    const settings = month.settings as MonthSettings | undefined;
    const prevYm = previousYearMonth(month.year, month.month);
    const previousMonth = await ctx.db.query("months")
      .withIndex("by_yearMonth", (q) => q.eq("year", prevYm.year).eq("month", prevYm.month))
      .first();
    const snapshots = await ctx.db.query("employeeMonthSnapshots")
      .withIndex("by_monthId", (q) => q.eq("monthId", args.id))
      .collect();
    const active = snapshots.filter((snapshot) => snapshot.isActive);
    const importedLastRestCount = active.filter((snapshot) => snapshot.lastDayOffPrevMonth).length;

    return {
      hasSettings: Boolean(settings),
      sourceLabel: (settings?.source.label ?? "Chưa chụp cấu hình").replace("THV", "Tân Huê Viên"),
      sourceType: settings?.source.type ?? "default",
      capturedAt: settings?.source.capturedAt,
      rules: settings?.rules ?? {
        maxConsecutiveWorkdays: 6,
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
        protectedDepartmentNames: ["Ban giám đốc"],
        multiShiftDepartmentNames: ["Bảo vệ", "Cửa Hàng", "Nhà Hàng", "Kinh Doanh"],
        importAuxPriority: "sheet1_over_template",
      },
      commonRecords: [
        { group: "Quy tắc chung", key: "maxConsecutiveWorkdays", name: "Số ngày làm liên tục tối đa", value: settings?.rules.maxConsecutiveWorkdays ?? 6, unit: "ngày", source: "SRS/Quy trình Tân Huê Viên" },
        { group: "Quy tắc chung", key: "maxCrossMonthRestGapDays", name: "Khoảng cách nghỉ liên tháng tối đa", value: settings?.rules.maxCrossMonthRestGapDays ?? 6, unit: "ngày", source: "SRS/Quy trình Tân Huê Viên" },
        { group: "Quy tắc chung", key: "restBalanceMaxDifference", name: "Chênh lệch số ngày nghỉ trong phòng ban", value: settings?.rules.restBalanceMaxDifference ?? 1, unit: "ngày", source: "Playbook C1" },
        { group: "Quy tắc chung", key: "shiftBalanceMaxDifference", name: "Chênh lệch chia ca trong ngày", value: settings?.rules.shiftBalanceMaxDifference ?? 1, unit: "người", source: "Playbook C2" },
        { group: "Quy tắc chung", key: "protectedDepartmentNames", name: "Phòng ban không phân bổ nghỉ tự động", value: (settings?.rules.protectedDepartmentNames ?? ["Ban giám đốc"]).join(", "), unit: "", source: "Quy trình Tân Huê Viên" },
        { group: "Quy tắc chung", key: "multiShiftDepartmentNames", name: "Phòng ban nhiều ca", value: (settings?.rules.multiShiftDepartmentNames ?? ["Bảo vệ", "Cửa Hàng", "Nhà Hàng", "Kinh Doanh"]).join(", "), unit: "", source: "Quy trình Tân Huê Viên" },
        { group: "Phép năm", key: "pnPlacement", name: "Vị trí phép năm", value: "Cuối kỳ nghỉ", unit: "", source: "Quy trình Tân Huê Viên" },
        { group: "Trễ / Tăng ca", key: "lateMaxMinutesPerDay", name: "Trễ tối đa mỗi ngày", value: settings?.rules.lateMaxMinutesPerDay ?? 9, unit: "phút", source: "SRS/Quy trình Tân Huê Viên" },
        { group: "Trễ / Tăng ca", key: "minOvertimeMinutesPerDay", name: "Tăng ca (OT) tối thiểu nếu có tăng ca", value: settings?.rules.minOvertimeMinutesPerDay ?? 60, unit: "phút", source: "SRS/Quy trình Tân Huê Viên" },
        { group: "Trễ / Tăng ca", key: "maxOvertimeMinutesBetweenRestDays", name: "Tăng ca (OT) tối đa giữa 2 ngày nghỉ", value: Math.round((settings?.rules.maxOvertimeMinutesBetweenRestDays ?? 720) / 60), unit: "giờ", source: "SRS/Quy trình Tân Huê Viên" },
        { group: "Trễ / Tăng ca", key: "sameDepartmentDailyOtMaxDifferenceMinutes", name: "Chênh lệch tăng ca (OT) cùng phòng ban/ngày", value: settings?.rules.sameDepartmentDailyOtMaxDifferenceMinutes ?? 30, unit: "phút", source: "Quy tắc công bằng" },
        { group: "Nhóm đặc thù", key: "specialGroupMaxHoursPerDayDefault", name: "Giờ làm tối đa nhóm đặc thù", value: settings?.rules.specialGroupMaxHoursPerDayDefault ?? 7, unit: "giờ/ngày", source: "SRS/nhóm đặc thù.xlsx" },
        { group: "Nhập liệu", key: "importAuxPriority", name: "Ưu tiên dữ liệu phụ Sheet1", value: "Ghi đè template nếu có mã NV", unit: "", source: "Excel template Sheet1" },
      ],
      priorMonth: {
        exists: Boolean(previousMonth),
        label: previousMonth ? `Tháng ${previousMonth.month}/${previousMonth.year}` : undefined,
        strategy: settings?.priorMonth.strategy ?? (previousMonth ? "system_previous_month" : "import_last_rest_day"),
        warning: settings?.priorMonth.warning,
        importedLastRestCount,
        activeEmployeeCount: active.length,
      },
      snapshots: settings ? {
        departments: settings.snapshots.departments.length,
        workSchedules: settings.snapshots.workSchedules.length,
        leaveTypes: settings.snapshots.leaveTypes.length,
        specialGroups: settings.snapshots.specialGroups.length,
      } : undefined,
    };
  },
});

/** Lấy tháng theo year/month */
export const getByYearMonth = query({
  args: { year: v.number(), month: v.number() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("months")
      .withIndex("by_yearMonth", (q) =>
        q.eq("year", args.year).eq("month", args.month)
      )
      .first();
  },
});

/** Tạo tháng mới */
export const create = mutation({
  args: {
    year: v.number(),
    month: v.number(),
  },
  handler: async (ctx, args) => {
    // Kiểm tra trùng
    const existing = await ctx.db
      .query("months")
      .withIndex("by_yearMonth", (q) =>
        q.eq("year", args.year).eq("month", args.month)
      )
      .first();
    if (existing) throw new Error(`Tháng ${args.month}/${args.year} đã tồn tại`);

    // Tính số ngày trong tháng
    const daysInMonth = new Date(args.year, args.month, 0).getDate();

    const monthId = await ctx.db.insert("months", {
      year: args.year,
      month: args.month,
      status: "draft",
      daysInMonth,
      locked: false,
      settings: await buildDefaultSettings(ctx, { year: args.year, month: args.month }),
    });
    return monthId;
  },
});

export const resetSettings = mutation({
  args: {
    id: v.id("months"),
    source: v.union(v.literal("default"), v.literal("previous"), v.literal("month")),
    sourceMonthId: v.optional(v.id("months")),
  },
  handler: async (ctx, args) => {
    const month = await ctx.db.get(args.id);
    if (!month) throw new Error("Tháng không tồn tại");
    if (month.status === "finalized") throw new Error("Không thể đổi cấu hình tháng đã chốt");
    if (month.locked) throw new Error("Tháng đang bị khóa. Hãy mở khóa trước khi đổi cấu hình.");

    const prevYm = previousYearMonth(month.year, month.month);
    const previousMonth = await ctx.db.query("months")
      .withIndex("by_yearMonth", (q) => q.eq("year", prevYm.year).eq("month", prevYm.month))
      .first();
    const sourceMonthId = args.source === "month"
      ? args.sourceMonthId
      : args.source === "previous"
        ? previousMonth?._id
        : undefined;
    if (args.source === "month" && !sourceMonthId) throw new Error("Thiếu tháng nguồn để copy cấu hình");
    if (args.source === "previous" && !sourceMonthId) throw new Error("Không có tháng liền kề trước để copy");

    const settings = await buildDefaultSettings(ctx, {
      year: month.year,
      month: month.month,
      sourceMonthId,
    });
    if (args.source === "default") {
      settings.source = {
        type: "default",
        label: "Cấu hình chuẩn chung Tân Huê Viên",
        capturedAt: Date.now(),
      };
    }
    await ctx.db.patch(args.id, { settings });
    await ctx.db.insert("auditLogs", {
      monthId: args.id,
      action: "reset_month_settings",
      changedAt: Date.now(),
      newValue: `${settings.source.label}; rules=${JSON.stringify(settings.rules)}`,
    });
    return { sourceLabel: settings.source.label.replace("THV", "Tân Huê Viên") };
  },
});

/** Cập nhật tháng/năm của workspace tháng */
export const update = mutation({
  args: {
    id: v.id("months"),
    year: v.number(),
    month: v.number(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Tháng không tồn tại");
    if (existing.status === "finalized") {
      throw new Error("Không thể sửa tháng đã chốt");
    }
    if (existing.locked) {
      throw new Error("Tháng đang bị khóa. Hãy mở khóa trước khi chỉnh sửa.");
    }

    const duplicate = await ctx.db
      .query("months")
      .withIndex("by_yearMonth", (q) =>
        q.eq("year", args.year).eq("month", args.month)
      )
      .first();
    if (duplicate && duplicate._id !== args.id) {
      throw new Error(`Tháng ${args.month}/${args.year} đã tồn tại`);
    }

    await ctx.db.patch(args.id, {
      year: args.year,
      month: args.month,
      daysInMonth: new Date(args.year, args.month, 0).getDate(),
      settings: await buildDefaultSettings(ctx, { year: args.year, month: args.month }),
      locked: existing.locked ?? false,
    });
  },
});


export const toggleLock = mutation({
  args: { id: v.id("months"), locked: v.boolean() },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Tháng không tồn tại");
    if (existing.status === "finalized" && !args.locked) {
      throw new Error("Không thể mở khóa tháng đã chốt");
    }
    await ctx.db.patch(args.id, { locked: args.locked });
    await ctx.db.insert("auditLogs", {
      monthId: args.id,
      action: args.locked ? "lock_month" : "unlock_month",
      fieldChanged: "locked",
      oldValue: String(existing.locked ?? false),
      newValue: String(args.locked),
      changedAt: Date.now(),
    });
    return { locked: args.locked };
  },
});
/** Cập nhật trạng thái tháng */
export const updateStatus = mutation({
  args: {
    id: v.id("months"),
    status: v.union(
      v.literal("draft"),
      v.literal("running"),
      v.literal("finalized")
    ),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Tháng không tồn tại");
    await ctx.db.patch(args.id, { status: args.status });
  },
});

/** Internal: xóa tối đa BATCH_SIZE docs từ 1 bảng theo index monthId, trả về số đã xóa */
const DELETE_BATCH_SIZE = 4000;

export const _deleteBatchByMonth = internalMutation({
  args: {
    table: v.string(),
    indexName: v.string(),
    monthId: v.id("months"),
  },
  handler: async (ctx, args) => {
    const docs = await (ctx.db.query as any)(args.table)
      .withIndex(args.indexName, (q: any) => q.eq("monthId", args.monthId))
      .take(DELETE_BATCH_SIZE);
    for (const doc of docs) await ctx.db.delete(doc._id);
    return docs.length;
  },
});

/** Internal: xóa importRows theo batchId */
export const _deleteImportRowsByBatch = internalMutation({
  args: { batchId: v.id("importBatches") },
  handler: async (ctx, args) => {
    const rows = await ctx.db.query("importRows")
      .withIndex("by_batchId", (q) => q.eq("batchId", args.batchId))
      .take(DELETE_BATCH_SIZE);
    for (const row of rows) await ctx.db.delete(row._id);
    return rows.length;
  },
});

/** Internal: xóa 1 document theo id (idempotent — bỏ qua nếu đã xóa) */
export const _deleteDoc = internalMutation({
  args: { id: v.string() },
  handler: async (ctx, args) => {
    const doc = await ctx.db.get(args.id as any);
    if (doc) await ctx.db.delete(doc._id);
  },
});

/** Internal: cập nhật tiến trình xóa để client hiển thị reactive */
export const _updateDeleteProgress = internalMutation({
  args: {
    id: v.id("months"),
    step: v.number(),
    totalSteps: v.number(),
    label: v.string(),
    deletedSoFar: v.number(),
  },
  handler: async (ctx, args) => {
    const month = await ctx.db.get(args.id);
    if (!month) return;
    await ctx.db.patch(args.id, {
      settings: {
        ...month.settings,
        deletionProgress: {
          step: args.step,
          totalSteps: args.totalSteps,
          label: args.label,
          deletedSoFar: args.deletedSoFar,
          updatedAt: Date.now(),
        },
      },
    });
  },
});

/** Xóa tháng và toàn bộ dữ liệu liên quan (trừ tháng đã chốt) — dùng action để phân trang */
export const remove = action({
  args: { id: v.id("months") },
  handler: async (ctx, args) => {
    // Validate — nếu đã bị xóa (double-click) thì return luôn
    const existing = await ctx.runQuery(internal.months._getMonthForDelete, { id: args.id });
    if (!existing) return;
    if (existing.status === "finalized") {
      throw new Error("Không thể xóa tháng đã chốt");
    }
    if (existing.locked) {
      throw new Error("Tháng đang bị khóa. Hãy mở khóa trước khi xóa.");
    }

    const TOTAL_STEPS = 7;
    let totalDeleted = 0;

    const progress = async (step: number, label: string) => {
      await ctx.runMutation(internal.months._updateDeleteProgress, {
        id: args.id,
        step,
        totalSteps: TOTAL_STEPS,
        label,
        deletedSoFar: totalDeleted,
      });
    };

    // Helper: xóa hết docs, cập nhật progress sau mỗi batch
    const drainTable = async (table: string, indexName: string, step: number, label: string) => {
      await progress(step, label);
      let deleted: number;
      do {
        deleted = await ctx.runMutation(internal.months._deleteBatchByMonth, {
          table,
          indexName,
          monthId: args.id,
        });
        totalDeleted += deleted;
        if (deleted === DELETE_BATCH_SIZE) {
          await progress(step, `${label} (${totalDeleted.toLocaleString("vi-VN")} dòng)`);
        }
      } while (deleted === DELETE_BATCH_SIZE);
    };

    // 1/7 — bảng lớn nhất
    await drainTable("attendanceDayEntries", "by_monthEmployee", 1, "Xóa dữ liệu chấm công");
    // 2/7
    await drainTable("employeeMonthSnapshots", "by_monthId", 2, "Xóa snapshots nhân viên");
    // 3/7
    await drainTable("violations", "by_monthId", 3, "Xóa violations");
    // 4/7
    await drainTable("auditLogs", "by_monthId", 4, "Xóa nhật ký");
    // 5/7
    await drainTable("finalizationResults", "by_monthId", 5, "Xóa kết quả chốt");

    // 6/7 — importBatches + importRows
    await progress(6, "Xóa dữ liệu import");
    let batchDeleted: number;
    do {
      batchDeleted = await ctx.runMutation(internal.months._deleteImportBatchesChunk, {
        monthId: args.id,
      });
      totalDeleted += batchDeleted;
    } while (batchDeleted > 0);

    // 7/7 — xóa chính bản ghi month
    await progress(7, "Hoàn tất xóa");
    await ctx.runMutation(internal.months._deleteDoc, { id: args.id as string });
  },
});

/** Internal query: lấy month để validate trước khi xóa */
export const _getMonthForDelete = internalQuery({
  args: { id: v.id("months") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

/** Internal: xóa 1 chunk importBatches + importRows con */
export const _deleteImportBatchesChunk = internalMutation({
  args: { monthId: v.id("months") },
  handler: async (ctx, args) => {
    const batches = await ctx.db.query("importBatches")
      .withIndex("by_monthId", (q) => q.eq("monthId", args.monthId))
      .take(50);
    for (const batch of batches) {
      // Xóa importRows của batch này
      let rowDeleted: number;
      do {
        const rows = await ctx.db.query("importRows")
          .withIndex("by_batchId", (q) => q.eq("batchId", batch._id))
          .take(DELETE_BATCH_SIZE);
        for (const row of rows) await ctx.db.delete(row._id);
        rowDeleted = rows.length;
      } while (rowDeleted === DELETE_BATCH_SIZE);
      await ctx.db.delete(batch._id);
    }
    return batches.length;
  },
});


import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    username: v.string(),
    passwordHash: v.string(),
    role: v.string(),
    fullName: v.optional(v.string()),
    note: v.optional(v.string()),
    isActive: v.boolean(),
  })
    .index("by_username", ["username"])
    .index("by_isActive", ["isActive"]),

  // ═══════════════════════════════════════════════
  // CONFIG LAYER
  // ═══════════════════════════════════════════════

  /** Phòng ban */
  departments: defineTable({
    name: v.string(),
    code: v.optional(v.string()),
    parentId: v.optional(v.id("departments")),
    sourceMonthKey: v.optional(v.string()),
    sourceId: v.optional(v.string()),
    legacyId: v.optional(v.number()),
    isActive: v.boolean(),
    sortOrder: v.optional(v.number()),
  })
    .index("by_isActive", ["isActive"])
    .index("by_legacyId", ["legacyId"])
    .index("by_source", ["sourceMonthKey", "sourceId"])
    .index("by_sourceMonth", ["sourceMonthKey"])
    .index("by_sourceCode", ["sourceMonthKey", "code"]),


  /** Finalization results — các phương án/kết quả chốt có thể lưu nhiều lần */
  finalizationResults: defineTable({
    monthId: v.id("months"),
    name: v.string(),
    profile: v.optional(v.string()),
    createdAt: v.number(),
    violationTotal: v.number(),
    openCount: v.number(),
    errorCount: v.number(),
    warningCount: v.number(),
    infoCount: v.number(),
    status: v.union(v.literal("saved"), v.literal("selected")),
  }).index("by_monthId", ["monthId"]),
  /** Ca làm việc / Work schedules */
  workSchedules: defineTable({
    name: v.string(),
    departmentId: v.optional(v.id("departments")),
    departmentLegacyId: v.optional(v.number()),
    sourceMonthKey: v.optional(v.string()),
    sourceId: v.optional(v.string()),
    checkInTime: v.string(), // "HH:mm"
    checkInTimeFrom: v.string(), // "HH:mm"
    checkOutTime: v.string(), // "HH:mm"
    checkOutTimeTo: v.string(), // "HH:mm"
    shiftType: v.union(v.literal("shift1"), v.literal("shift2"), v.literal(false)),
    overtimeCalculationMethod: v.union(
      v.literal("add_to_checkout"),
      v.literal("subtract_from_checkin")
    ),
    overtimeThreshold: v.number(), // minutes
    lateThreshold: v.number(), // minutes
    isDefault: v.boolean(),
    legacyId: v.optional(v.number()),
  })
    .index("by_departmentId", ["departmentId"])
    .index("by_legacyId", ["legacyId"])
    .index("by_source", ["sourceMonthKey", "sourceId"])
    .index("by_sourceMonth", ["sourceMonthKey"]),

  /** Loại nghỉ / Attendance tokens */
  leaveTypes: defineTable({
    code: v.string(), // X, PN, Ô, TS, ...
    name: v.string(),
    sourceMonthKey: v.optional(v.string()),
    sourceId: v.optional(v.string()),
    isPaid: v.boolean(),
    affectsWorkday: v.boolean(), // true = ngày này không tính ngày công
    sortOrder: v.optional(v.number()),
  })
    .index("by_code", ["code"])
    .index("by_source", ["sourceMonthKey", "sourceId"])
    .index("by_sourceMonth", ["sourceMonthKey"]),

  /** Nhóm đặc thù */
  specialGroups: defineTable({
    code: v.string(), // 18_DUOI_18, 19A_CO_THAI, 19_NUOI_CON_NHO
    name: v.string(),
    sourceMonthKey: v.optional(v.string()),
    sourceId: v.optional(v.string()),
    maxHoursPerDay: v.number(), // mặc định 7
  })
    .index("by_code", ["code"])
    .index("by_source", ["sourceMonthKey", "sourceId"])
    .index("by_sourceMonth", ["sourceMonthKey"]),

  // ═══════════════════════════════════════════════
  // MONTH LAYER
  // ═══════════════════════════════════════════════

  /** Month workspace */
  months: defineTable({
    year: v.number(),
    month: v.number(), // 1-12
    status: v.union(
      v.literal("draft"),
      v.literal("running"),
      v.literal("finalized")
    ),
    daysInMonth: v.number(),
    locked: v.optional(v.boolean()),
    // Snapshot settings cho tháng này
    settings: v.optional(v.any()),
  }).index("by_yearMonth", ["year", "month"]),

  // ═══════════════════════════════════════════════
  // EMPLOYEE LAYER
  // ═══════════════════════════════════════════════

  /** Employee master */
  employees: defineTable({
    code: v.string(),
    name: v.string(),
    departmentId: v.optional(v.id("departments")),
    sourceSystem: v.optional(v.string()),
    sourceIds: v.optional(v.array(v.string())),
    isActive: v.boolean(),
    legacyId: v.optional(v.number()),
  })
    .index("by_code", ["code"])
    .index("by_isActive", ["isActive"])
    .index("by_departmentId", ["departmentId"])
    .index("by_departmentActive", ["departmentId", "isActive"])
    .index("by_legacyId", ["legacyId"])
    .index("by_sourceSystem", ["sourceSystem"]),

  /** Employee monthly snapshot — ảnh chụp nhân sự tháng */
  employeeMonthSnapshots: defineTable({
    monthId: v.id("months"),
    employeeId: v.id("employees"),
    departmentId: v.id("departments"),
    sourceMonthKey: v.optional(v.string()),
    sourceEmployeeId: v.optional(v.string()),
    workScheduleId: v.optional(v.id("workSchedules")),
    // Dữ liệu import
    workdays: v.optional(v.number()),
    overtimeHours: v.optional(v.number()),
    lateMinutes: v.optional(v.number()),
    phepNam: v.optional(v.number()),
    // Special group
    groupCode: v.optional(v.string()),
    groupCodeEndDate: v.optional(v.string()),
    // Day tokens from Excel (Day 1..Day 31)
    dayTokens: v.optional(v.array(v.string())), // length = daysInMonth
    // Cross-month data
    lastDayOffPrevMonth: v.optional(v.number()), // day number
    // Status
    isActive: v.boolean(),
  })
    .index("by_monthId", ["monthId"])
    .index("by_monthActive", ["monthId", "isActive"])
    .index("by_monthEmployee", ["monthId", "employeeId"])
    .index("by_sourceMonthEmployee", ["sourceMonthKey", "sourceEmployeeId"])
    .index("by_departmentMonth", ["departmentId", "monthId"])
    .index("by_departmentMonthActive", ["departmentId", "monthId", "isActive"]),

  // ═══════════════════════════════════════════════
  // ATTENDANCE LAYER
  // ═══════════════════════════════════════════════

  /** Attendance day entries — dữ liệu cấp ngày */
  attendanceDayEntries: defineTable({
    monthId: v.id("months"),
    employeeId: v.id("employees"),
    day: v.number(), // 1-31
    // Token chấm công (X, PN, LP, ...)
    token: v.string(),
    // Ca được gán
    shiftId: v.optional(v.id("workSchedules")),
    shiftType: v.optional(v.union(v.literal("shift1"), v.literal("shift2"))),
    // Giờ In/Out
    checkIn: v.optional(v.string()), // "HH:mm" hoặc token nghỉ
    checkOut: v.optional(v.string()), // "HH:mm" hoặc token nghỉ
    // Trễ & OT
    lateMinutes: v.optional(v.number()),
    overtimeMinutes: v.optional(v.number()),
    // Provenance
    isManualEdit: v.boolean(),
    source: v.union(
      v.literal("import"),
      v.literal("allocated"),
      v.literal("manual")
    ),
  })
    .index("by_monthEmployee", ["monthId", "employeeId"])
    .index("by_monthDay", ["monthId", "day"])
    .index("by_monthEmployeeDay", ["monthId", "employeeId", "day"]),

  // ═══════════════════════════════════════════════
  // VALIDATION LAYER
  // ═══════════════════════════════════════════════

  /** Violations — lỗi do 13 bộ lọc phát hiện */
  violations: defineTable({
    monthId: v.id("months"),
    employeeId: v.optional(v.id("employees")),
    ruleCode: v.string(), // "RULE_01" .. "RULE_13"
    day: v.optional(v.number()),
    scope: v.string(), // "employee" | "department" | "month"
    severity: v.union(v.literal("error"), v.literal("warning"), v.literal("info")),
    message: v.string(),
    fixTarget: v.optional(v.string()),
    runId: v.optional(v.string()),
    status: v.union(
      v.literal("open"),
      v.literal("fixed"),
      v.literal("rechecked"),
      v.literal("accepted")
    ),
  })
    .index("by_monthId", ["monthId"])
    .index("by_monthEmployee", ["monthId", "employeeId"])
    .index("by_monthRule", ["monthId", "ruleCode"]),

  // ═══════════════════════════════════════════════
  // AUDIT LAYER
  // ═══════════════════════════════════════════════

  /** Audit logs — nhật ký thay đổi */
  auditLogs: defineTable({
    monthId: v.id("months"),
    employeeId: v.optional(v.id("employees")),
    day: v.optional(v.number()),
    action: v.string(), // "manual_edit", "import", "allocate", "finalize", ...
    fieldChanged: v.optional(v.string()),
    oldValue: v.optional(v.string()),
    newValue: v.optional(v.string()),
    changedBy: v.optional(v.string()),
    changedAt: v.number(), // timestamp
    reason: v.optional(v.string()),
  })
    .index("by_monthId", ["monthId"])
    .index("by_monthEmployee", ["monthId", "employeeId"]),

  // ═══════════════════════════════════════════════
  // IMPORT LAYER
  // ═══════════════════════════════════════════════

  /** Import batches — lô nhập liệu */
  importBatches: defineTable({
    monthId: v.id("months"),
    fileName: v.string(),
    uploadedAt: v.number(), // timestamp
    status: v.union(
      v.literal("pending"),
      v.literal("processing"),
      v.literal("completed"),
      v.literal("error")
    ),
    totalRows: v.optional(v.number()),
    successRows: v.optional(v.number()),
    errorRows: v.optional(v.number()),
    errors: v.optional(v.array(v.string())),
    storageId: v.optional(v.id("_storage")),
    fileSize: v.optional(v.number()),
    contentType: v.optional(v.string()),
    isLatestFile: v.optional(v.boolean()),
  }).index("by_monthId", ["monthId"]),

  /** Import rows — dữ liệu staging từng dòng */
  importRows: defineTable({
    batchId: v.id("importBatches"),
    rowIndex: v.number(),
    employeeCode: v.string(),
    employeeName: v.optional(v.string()),
    department: v.optional(v.string()),
    rawData: v.any(), // toàn bộ dòng raw JSON
    status: v.union(
      v.literal("pending"),
      v.literal("matched"),
      v.literal("created"),
      v.literal("error")
    ),
    matchedEmployeeId: v.optional(v.id("employees")),
    errors: v.optional(v.array(v.string())),
  })
    .index("by_batchId", ["batchId"])
    .index("by_employeeCode", ["employeeCode"]),
});

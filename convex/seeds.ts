import { mutation, query } from "./_generated/server";

/** Seed phòng ban từ data cứng */
export const seedDepartments = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("departments").first();
    if (existing) return "Departments already seeded";

    const departments = [
      { name: "Ban giám đốc", legacyId: 2, sortOrder: 1 },
      { name: "Kế toán", legacyId: 4, sortOrder: 2 },
      { name: "Bảo vệ", legacyId: 6, sortOrder: 3 },
      { name: "Cơ Điện", legacyId: 9, sortOrder: 4 },
      { name: "Kho Thành Phẩm", legacyId: 11, sortOrder: 5 },
      { name: "Vệ Sinh", legacyId: 30, sortOrder: 6 },
      { name: "Cơ khí", legacyId: 31, sortOrder: 7 },
      { name: "Nhà Hàng", legacyId: 32, sortOrder: 8 },
      { name: "Cửa Hàng", legacyId: 33, sortOrder: 9 },
      { name: "Chi nhánh ST", legacyId: 34, sortOrder: 10 },
      { name: "Kinh Doanh", legacyId: 35, sortOrder: 11 },
      { name: "Tổng hợp", legacyId: 59, sortOrder: 12 },
      { name: "Công nghệ TT", legacyId: 60, sortOrder: 13 },
    ];

    for (const dept of departments) {
      await ctx.db.insert("departments", { ...dept, isActive: true });
    }
    return `Seeded ${departments.length} departments`;
  },
});

/** Seed ca làm việc từ data cứng */
export const seedWorkSchedules = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("workSchedules").first();
    if (existing) return "Work schedules already seeded";

    // Lấy department map
    const depts = await ctx.db.query("departments").collect();
    const deptMap = new Map(depts.map((d) => [d.legacyId, d._id]));

    const schedules = [
      { name: "Giờ làm việc chung", checkInTime: "07:30", checkInTimeFrom: "07:20", checkOutTime: "16:30", checkOutTimeTo: "16:35", shiftType: false as const, overtimeCalculationMethod: "add_to_checkout" as const, overtimeThreshold: 60, lateThreshold: 0, isDefault: true, legacyId: 19 },
      { name: "Tổng hợp", deptLegacy: 59, checkInTime: "07:30", checkInTimeFrom: "07:20", checkOutTime: "17:00", checkOutTimeTo: "17:10", shiftType: "shift1" as const, overtimeCalculationMethod: "add_to_checkout" as const, overtimeThreshold: 60, lateThreshold: 0, isDefault: false, legacyId: 20 },
      { name: "Kế toán", deptLegacy: 4, checkInTime: "07:30", checkInTimeFrom: "07:20", checkOutTime: "17:00", checkOutTimeTo: "17:10", shiftType: "shift1" as const, overtimeCalculationMethod: "add_to_checkout" as const, overtimeThreshold: 60, lateThreshold: 0, isDefault: false, legacyId: 21 },
      { name: "Kho Thành Phẩm", deptLegacy: 11, checkInTime: "07:30", checkInTimeFrom: "07:20", checkOutTime: "17:00", checkOutTimeTo: "17:10", shiftType: "shift1" as const, overtimeCalculationMethod: "add_to_checkout" as const, overtimeThreshold: 60, lateThreshold: 0, isDefault: false, legacyId: 22 },
      { name: "Chi nhánh ST", deptLegacy: 34, checkInTime: "07:30", checkInTimeFrom: "07:20", checkOutTime: "17:00", checkOutTimeTo: "17:10", shiftType: "shift1" as const, overtimeCalculationMethod: "add_to_checkout" as const, overtimeThreshold: 60, lateThreshold: 0, isDefault: false, legacyId: 23 },
      { name: "Cơ Điện", deptLegacy: 9, checkInTime: "07:30", checkInTimeFrom: "07:20", checkOutTime: "17:00", checkOutTimeTo: "17:10", shiftType: "shift1" as const, overtimeCalculationMethod: "add_to_checkout" as const, overtimeThreshold: 60, lateThreshold: 0, isDefault: false, legacyId: 24 },
      { name: "Cơ khí", deptLegacy: 31, checkInTime: "07:30", checkInTimeFrom: "07:20", checkOutTime: "17:00", checkOutTimeTo: "17:10", shiftType: "shift1" as const, overtimeCalculationMethod: "add_to_checkout" as const, overtimeThreshold: 60, lateThreshold: 0, isDefault: false, legacyId: 25 },
      { name: "Vệ Sinh", deptLegacy: 30, checkInTime: "07:30", checkInTimeFrom: "07:20", checkOutTime: "17:00", checkOutTimeTo: "17:10", shiftType: "shift1" as const, overtimeCalculationMethod: "add_to_checkout" as const, overtimeThreshold: 60, lateThreshold: 0, isDefault: false, legacyId: 26 },
      { name: "Bảo vệ (Ca 1)", deptLegacy: 6, checkInTime: "06:00", checkInTimeFrom: "05:50", checkOutTime: "14:00", checkOutTimeTo: "14:10", shiftType: "shift1" as const, overtimeCalculationMethod: "add_to_checkout" as const, overtimeThreshold: 0, lateThreshold: 0, isDefault: false, legacyId: 27 },
      { name: "Bảo vệ (Ca 2)", deptLegacy: 6, checkInTime: "10:00", checkInTimeFrom: "09:50", checkOutTime: "18:00", checkOutTimeTo: "18:10", shiftType: "shift2" as const, overtimeCalculationMethod: "add_to_checkout" as const, overtimeThreshold: 0, lateThreshold: 0, isDefault: false, legacyId: 28 },
      { name: "Cửa Hàng (Ca 1)", deptLegacy: 33, checkInTime: "06:30", checkInTimeFrom: "06:20", checkOutTime: "14:30", checkOutTimeTo: "14:40", shiftType: "shift1" as const, overtimeCalculationMethod: "add_to_checkout" as const, overtimeThreshold: 0, lateThreshold: 0, isDefault: false, legacyId: 29 },
      { name: "Cửa Hàng (Ca 2)", deptLegacy: 33, checkInTime: "12:00", checkInTimeFrom: "11:50", checkOutTime: "20:00", checkOutTimeTo: "20:10", shiftType: "shift2" as const, overtimeCalculationMethod: "subtract_from_checkin" as const, overtimeThreshold: 0, lateThreshold: 0, isDefault: false, legacyId: 30 },
      { name: "Nhà Hàng (Ca 1)", deptLegacy: 32, checkInTime: "06:30", checkInTimeFrom: "06:20", checkOutTime: "14:30", checkOutTimeTo: "14:40", shiftType: "shift1" as const, overtimeCalculationMethod: "add_to_checkout" as const, overtimeThreshold: 0, lateThreshold: 0, isDefault: false, legacyId: 31 },
      { name: "Nhà Hàng (Ca 2)", deptLegacy: 32, checkInTime: "12:00", checkInTimeFrom: "11:50", checkOutTime: "20:00", checkOutTimeTo: "20:10", shiftType: "shift2" as const, overtimeCalculationMethod: "subtract_from_checkin" as const, overtimeThreshold: 0, lateThreshold: 0, isDefault: false, legacyId: 32 },
      { name: "Kinh Doanh (Ca 1)", deptLegacy: 35, checkInTime: "07:00", checkInTimeFrom: "06:50", checkOutTime: "15:00", checkOutTimeTo: "15:10", shiftType: "shift1" as const, overtimeCalculationMethod: "add_to_checkout" as const, overtimeThreshold: 0, lateThreshold: 0, isDefault: false, legacyId: 33 },
      { name: "Kinh Doanh (Ca 2)", deptLegacy: 35, checkInTime: "14:00", checkInTimeFrom: "13:50", checkOutTime: "22:00", checkOutTimeTo: "22:10", shiftType: "shift2" as const, overtimeCalculationMethod: "subtract_from_checkin" as const, overtimeThreshold: 0, lateThreshold: 0, isDefault: false, legacyId: 34 },
      { name: "Công nghệ TT", deptLegacy: 60, checkInTime: "07:30", checkInTimeFrom: "07:20", checkOutTime: "17:00", checkOutTimeTo: "17:10", shiftType: "shift1" as const, overtimeCalculationMethod: "add_to_checkout" as const, overtimeThreshold: 60, lateThreshold: 0, isDefault: false, legacyId: 38 },
    ];

    for (const s of schedules) {
      const { deptLegacy, ...rest } = s as typeof s & { deptLegacy?: number };
      const departmentId = deptLegacy ? deptMap.get(deptLegacy) : undefined;
      await ctx.db.insert("workSchedules", {
        ...rest,
        departmentId,
        departmentLegacyId: deptLegacy,
      });
    }
    return `Seeded ${schedules.length} work schedules`;
  },
});

/** Seed leave types */
export const seedLeaveTypes = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("leaveTypes").first();
    if (existing) return "Leave types already seeded";

    const types = [
      { code: "X", name: "Làm 1 ngày", isPaid: true, affectsWorkday: false, sortOrder: 1 },
      { code: "X/2", name: "Làm nửa ngày", isPaid: true, affectsWorkday: false, sortOrder: 2 },
      { code: "P", name: "Nghỉ có phép", isPaid: true, affectsWorkday: true, sortOrder: 3 },
      { code: "PN", name: "Phép năm", isPaid: true, affectsWorkday: true, sortOrder: 4 },
      { code: "LP", name: "Nghỉ tour", isPaid: false, affectsWorkday: true, sortOrder: 5 },
      { code: "Ô", name: "Nghỉ ốm", isPaid: true, affectsWorkday: true, sortOrder: 6 },
      { code: "TS", name: "Thai sản", isPaid: true, affectsWorkday: true, sortOrder: 7 },
      { code: "DS", name: "Dưỡng sức", isPaid: true, affectsWorkday: true, sortOrder: 8 },
      { code: "O", name: "Nghỉ không phép", isPaid: false, affectsWorkday: true, sortOrder: 9 },
      { code: "NL", name: "Nghỉ lễ", isPaid: true, affectsWorkday: true, sortOrder: 10 },
      { code: "LL", name: "Làm ngày lễ", isPaid: true, affectsWorkday: false, sortOrder: 11 },
      { code: "LN", name: "Làm ngày nghỉ", isPaid: true, affectsWorkday: false, sortOrder: 12 },
      { code: "H", name: "Nghỉ hưởng lương", isPaid: true, affectsWorkday: true, sortOrder: 13 },
      { code: "B", name: "Không đi làm", isPaid: false, affectsWorkday: true, sortOrder: 14 },
      { code: "OF", name: "Thôi việc", isPaid: false, affectsWorkday: true, sortOrder: 15 },
    ];

    for (const t of types) {
      await ctx.db.insert("leaveTypes", t);
    }
    return `Seeded ${types.length} leave types`;
  },
});

/** Seed special groups */
export const seedSpecialGroups = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("specialGroups").first();
    if (existing) return "Special groups already seeded";

    const groups = [
      { code: "18_DUOI_18", name: "Dưới 18 tuổi", maxHoursPerDay: 7 },
      { code: "19A_CO_THAI", name: "Mang thai", maxHoursPerDay: 7 },
      { code: "19_NUOI_CON_NHO", name: "Nuôi con nhỏ", maxHoursPerDay: 7 },
    ];

    for (const g of groups) {
      await ctx.db.insert("specialGroups", g);
    }
    return `Seeded ${groups.length} special groups`;
  },
});

/** Check seed status */
export const checkSeedStatus = query({
  args: {},
  handler: async (ctx) => {
    const depts = await ctx.db.query("departments").collect();
    const schedules = await ctx.db.query("workSchedules").collect();
    const leaveTypes = await ctx.db.query("leaveTypes").collect();
    const specialGroups = await ctx.db.query("specialGroups").collect();

    return {
      departments: depts.length,
      workSchedules: schedules.length,
      leaveTypes: leaveTypes.length,
      specialGroups: specialGroups.length,
      isSeeded: depts.length > 0 && schedules.length > 0,
    };
  },
});

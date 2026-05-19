import { mutation, query } from "./_generated/server";
import {
  UPSTREAM_DEPARTMENTS,
  UPSTREAM_LEAVE_TYPES,
  UPSTREAM_SPECIAL_GROUPS,
  UPSTREAM_WORK_SCHEDULES,
} from "./upstreamSeedData";

/** Seed phòng ban từ data cứng */
export const seedDepartments = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("departments").first();
    if (existing) return "Departments already seeded";

    for (const dept of UPSTREAM_DEPARTMENTS) {
      await ctx.db.insert("departments", { ...dept, isActive: true });
    }
    return `Seeded ${UPSTREAM_DEPARTMENTS.length} departments`;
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
    const deptByCode = new Map(depts.map((d) => [d.code, d._id]));

    for (const s of UPSTREAM_WORK_SCHEDULES) {
      const departmentCode = "departmentCode" in s ? s.departmentCode : undefined;
      const { departmentCode: _departmentCode, ...rest } = s as typeof s & { departmentCode?: string };
      const departmentId = departmentCode ? deptByCode.get(departmentCode) : undefined;
      await ctx.db.insert("workSchedules", {
        ...rest,
        departmentId,
      });
    }
    return `Seeded ${UPSTREAM_WORK_SCHEDULES.length} work schedules`;
  },
});

/** Seed leave types */
export const seedLeaveTypes = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("leaveTypes").first();
    if (existing) return "Leave types already seeded";

    for (const t of UPSTREAM_LEAVE_TYPES) {
      await ctx.db.insert("leaveTypes", t);
    }
    return `Seeded ${UPSTREAM_LEAVE_TYPES.length} leave types`;
  },
});

/** Seed special groups */
export const seedSpecialGroups = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("specialGroups").first();
    if (existing) return "Special groups already seeded";

    for (const g of UPSTREAM_SPECIAL_GROUPS) {
      await ctx.db.insert("specialGroups", g);
    }
    return `Seeded ${UPSTREAM_SPECIAL_GROUPS.length} special groups`;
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

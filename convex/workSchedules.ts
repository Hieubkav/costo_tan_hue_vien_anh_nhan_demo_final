import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

/** Lấy tất cả ca làm việc */
export const list = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("workSchedules").collect();
  },
});

/** Lấy ca theo phòng ban */
export const listByDepartment = query({
  args: { departmentId: v.id("departments") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("workSchedules")
      .withIndex("by_departmentId", (q) => q.eq("departmentId", args.departmentId))
      .collect();
  },
});

/** Lấy ca mặc định */
export const getDefault = query({
  args: {},
  handler: async (ctx) => {
    // Scan tuần tự, trả về ngay khi tìm thấy — tránh collect all
    const cursor = ctx.db.query("workSchedules");
    for await (const s of cursor) {
      if (s.isDefault) return s;
    }
    return null;
  },
});

/** Tạo ca làm việc */
export const create = mutation({
  args: {
    name: v.string(),
    departmentId: v.optional(v.id("departments")),
    departmentLegacyId: v.optional(v.number()),
    checkInTime: v.string(),
    checkInTimeFrom: v.string(),
    checkOutTime: v.string(),
    checkOutTimeTo: v.string(),
    shiftType: v.union(v.literal("shift1"), v.literal("shift2"), v.literal(false)),
    overtimeCalculationMethod: v.union(
      v.literal("add_to_checkout"),
      v.literal("subtract_from_checkin")
    ),
    overtimeThreshold: v.number(),
    lateThreshold: v.number(),
    isDefault: v.boolean(),
    legacyId: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("workSchedules", args);
  },
});

/** Cập nhật ca */
export const update = mutation({
  args: {
    id: v.id("workSchedules"),
    name: v.optional(v.string()),
    checkInTime: v.optional(v.string()),
    checkInTimeFrom: v.optional(v.string()),
    checkOutTime: v.optional(v.string()),
    checkOutTimeTo: v.optional(v.string()),
    overtimeThreshold: v.optional(v.number()),
    lateThreshold: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { id, ...fields } = args;
    const existing = await ctx.db.get(id);
    if (!existing) throw new Error("Ca làm việc không tồn tại");
    await ctx.db.patch(id, fields);
  },
});

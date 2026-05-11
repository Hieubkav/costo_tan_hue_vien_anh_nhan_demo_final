import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

/** Lấy tất cả phòng ban đang hoạt động */
export const list = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("departments")
      .withIndex("by_isActive", (q) => q.eq("isActive", true))
      .collect();
  },
});

/** Lấy tất cả phòng ban (kể cả inactive) */
export const listAll = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("departments").collect();
  },
});

/** Lấy phòng ban theo ID */
export const getById = query({
  args: { id: v.id("departments") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

/** Tạo phòng ban */
export const create = mutation({
  args: {
    name: v.string(),
    parentId: v.optional(v.id("departments")),
    legacyId: v.optional(v.number()),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("departments", {
      ...args,
      isActive: true,
    });
  },
});

/** Cập nhật phòng ban */
export const update = mutation({
  args: {
    id: v.id("departments"),
    name: v.optional(v.string()),
    parentId: v.optional(v.id("departments")),
    isActive: v.optional(v.boolean()),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { id, ...fields } = args;
    const existing = await ctx.db.get(id);
    if (!existing) throw new Error("Phòng ban không tồn tại");
    await ctx.db.patch(id, fields);
  },
});

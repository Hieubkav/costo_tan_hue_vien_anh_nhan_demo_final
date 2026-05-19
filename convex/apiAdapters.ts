import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";
import { UPSTREAM_ALLOC_RULES } from "./upstreamSeedData";

const DAY_COUNT = 31;
const WORK_TOKENS = new Set(["X", "X/2", "LL", "LN"]);

const tokenToDayType: Record<string, number> = {
  X: 0, "": 0, LP: 1, L: 1, PN: 2, "Ô": 3, TS: 4, DS: 5, O: 6, NL: 7, OF: 8, P: 9,
  "X/2": 10, LL: 11, LN: 12, H: 13, B: 14,
};

function dayType(token: string) {
  return tokenToDayType[token] ?? 0;
}

function monthLabel(month: { month: number; year: number }) {
  return `${String(month.month).padStart(2, "0")}/${month.year}`;
}

function tokenFromDayType(value: string | number) {
  const map: Record<number, string> = { 0: "X", 1: "LP", 2: "PN", 3: "Ô", 4: "TS", 5: "DS", 6: "O", 7: "NL", 8: "OF", 9: "P", 10: "X/2", 11: "LL", 12: "LN" };
  if (typeof value === "number") return map[value] ?? String(value);
  const numeric = Number(value);
  if (Number.isFinite(numeric) && String(numeric) === value) return map[numeric] ?? value;
  return value;
}

function fromDate(month: { month: number; year: number }) {
  return `01/${String(month.month).padStart(2, "0")}/${month.year}`;
}

function toDate(month: { month: number; year: number; daysInMonth: number }) {
  return `${String(month.daysInMonth).padStart(2, "0")}/${String(month.month).padStart(2, "0")}/${month.year}`;
}

function parseMonth(value: string) {
  const [m, y] = value.split("/").map(Number);
  if (!m || !y) throw new Error("Tháng không hợp lệ");
  return { month: m, year: y, daysInMonth: new Date(y, m, 0).getDate() };
}

function shiftLabel(value: "shift1" | "shift2" | false | undefined) {
  if (value === "shift1") return "Ca 1";
  if (value === "shift2") return "Ca 2";
  return "";
}

function shiftValue(value?: string): "shift1" | "shift2" | false {
  if (value === "Ca 2" || value === "shift2") return "shift2";
  if (value === "Ca 1" || value === "shift1") return "shift1";
  return false;
}

function otCalcValue(value?: string): "add_to_checkout" | "subtract_from_checkin" {
  return value?.toLowerCase().includes("vào") || value?.toLowerCase().includes("trưa")
    ? "subtract_from_checkin"
    : "add_to_checkout";
}

function otCalcLabel(value: "add_to_checkout" | "subtract_from_checkin") {
  return value === "subtract_from_checkin" ? "Tính từ giờ vào (trưa)" : "Tính từ giờ ra (công)";
}

function assertWritable(month: { locked?: boolean; status: string }) {
  if (month.status === "finalized") throw new Error("Tháng đã chốt, không thể chỉnh sửa");
  if (month.locked) throw new Error("Tháng đang bị khóa. Hãy mở khóa trước.");
}

async function getMonthOrThrow(ctx: any, id: Id<"months">) {
  const month = await ctx.db.get(id);
  if (!month) throw new Error("Tháng không tồn tại");
  return month;
}

async function sourceKeyForMonth(ctx: any, monthId?: Id<"months">) {
  if (!monthId) return undefined;
  const month = await ctx.db.get(monthId);
  return month ? monthLabel(month) : undefined;
}

async function scopedRows(ctx: any, table: string, monthId?: Id<"months">) {
  const key = await sourceKeyForMonth(ctx, monthId);
  if (!key) return await (ctx.db.query as any)(table).collect();
  const scoped = await (ctx.db.query as any)(table).withIndex("by_sourceMonth", (q: any) => q.eq("sourceMonthKey", key)).collect();
  return scoped.length > 0 ? scoped : await (ctx.db.query as any)(table).collect();
}

export const listUsers = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("users").collect();
    return rows.sort((a, b) => a._creationTime - b._creationTime).map((u) => ({
      id: u._id,
      username: u.username,
      full_name: u.fullName ?? "",
      role: u.role,
      note: u.note ?? "",
      created_at: new Date(u._creationTime).toISOString().slice(0, 10),
    }));
  },
});

export const getUserForLogin = query({
  args: { username: v.string() },
  handler: async (ctx, args) => {
    const u = await ctx.db.query("users").withIndex("by_username", (q) => q.eq("username", args.username)).first();
    if (!u || !u.isActive) return null;
    return { id: u._id, username: u.username, passwordHash: u.passwordHash, role: u.role, fullName: u.fullName ?? "" };
  },
});

export const ensureDefaultUser = mutation({
  args: { username: v.string(), passwordHash: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db.query("users").withIndex("by_username", (q) => q.eq("username", args.username)).first();
    if (existing) return { ok: true, id: existing._id, created: false };
    const id = await ctx.db.insert("users", { username: args.username, passwordHash: args.passwordHash, role: "admin", fullName: "Administrator", note: "Default local admin", isActive: true });
    return { ok: true, id, created: true };
  },
});

export const createUser = mutation({
  args: { username: v.string(), passwordHash: v.string(), role: v.optional(v.string()), fullName: v.optional(v.string()), note: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const existing = await ctx.db.query("users").withIndex("by_username", (q) => q.eq("username", args.username)).first();
    if (existing) throw new Error("Tên đăng nhập đã tồn tại");
    const id = await ctx.db.insert("users", { username: args.username, passwordHash: args.passwordHash, role: args.role ?? "admin", fullName: args.fullName ?? "", note: args.note ?? "", isActive: true });
    return { ok: true, id };
  },
});

export const updateUser = mutation({
  args: { id: v.id("users"), passwordHash: v.optional(v.string()), role: v.optional(v.string()), fullName: v.optional(v.string()), note: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const patch: any = {};
    if (args.passwordHash) patch.passwordHash = args.passwordHash;
    if (args.role) patch.role = args.role;
    if (args.fullName !== undefined) patch.fullName = args.fullName;
    if (args.note !== undefined) patch.note = args.note;
    await ctx.db.patch(args.id, patch);
    return { ok: true };
  },
});

export const deleteUser = mutation({
  args: { id: v.id("users") },
  handler: async (ctx, args) => {
    const active = await ctx.db.query("users").withIndex("by_isActive", (q) => q.eq("isActive", true)).collect();
    if (active.length <= 1) throw new Error("Không thể xóa user cuối cùng");
    await ctx.db.patch(args.id, { isActive: false });
    return { ok: true };
  },
});

export const listMonths = query({
  args: {},
  handler: async (ctx) => {
    const months = await ctx.db.query("months").withIndex("by_yearMonth").order("desc").collect();
    return months.map((m) => ({
      id: m._id,
      label: m.settings?.label ?? `Tháng ${monthLabel(m)}`,
      month: monthLabel(m),
      fromDate: m.settings?.fromDate ?? fromDate(m),
      toDate: m.settings?.toDate ?? toDate(m),
      note: m.settings?.note ?? "",
      createdAt: new Date(m._creationTime).toISOString().slice(0, 10),
      locked: Boolean(m.locked),
    }));
  },
});

export const createMonth = mutation({
  args: { label: v.optional(v.string()), month: v.string(), fromDate: v.optional(v.string()), toDate: v.optional(v.string()), note: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const parsed = parseMonth(args.month);
    const existing = await ctx.db.query("months")
      .withIndex("by_yearMonth", (q) => q.eq("year", parsed.year).eq("month", parsed.month))
      .first();
    if (existing) throw new Error("Tháng đã tồn tại");
    const id = await ctx.db.insert("months", {
      year: parsed.year,
      month: parsed.month,
      daysInMonth: parsed.daysInMonth,
      status: "draft",
      locked: false,
      settings: { label: args.label ?? `Tháng ${args.month}`, fromDate: args.fromDate, toDate: args.toDate, note: args.note ?? "", rules: { ...UPSTREAM_ALLOC_RULES } },
    });
    return { ok: true, id };
  },
});

export const updateMonth = mutation({
  args: { id: v.id("months"), label: v.optional(v.string()), fromDate: v.optional(v.string()), toDate: v.optional(v.string()), note: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const month = await getMonthOrThrow(ctx, args.id);
    assertWritable(month);
    await ctx.db.patch(args.id, {
      settings: { ...month.settings, label: args.label, fromDate: args.fromDate, toDate: args.toDate, note: args.note ?? "" },
    });
    return { ok: true };
  },
});

export const deleteMonth = mutation({
  args: { id: v.id("months") },
  handler: async (ctx, args) => {
    const month = await getMonthOrThrow(ctx, args.id);
    assertWritable(month);
    const tables = [
      ["attendanceDayEntries", "by_monthEmployee"],
      ["employeeMonthSnapshots", "by_monthId"],
      ["violations", "by_monthId"],
      ["auditLogs", "by_monthId"],
      ["finalizationResults", "by_monthId"],
      ["importBatches", "by_monthId"],
    ] as const;
    for (const [table, index] of tables) {
      let docs = await (ctx.db.query as any)(table).withIndex(index, (q: any) => q.eq("monthId", args.id)).take(500);
      while (docs.length > 0) {
        for (const doc of docs) await ctx.db.delete(doc._id);
        docs = await (ctx.db.query as any)(table).withIndex(index, (q: any) => q.eq("monthId", args.id)).take(500);
      }
    }
    await ctx.db.delete(args.id);
    return { ok: true, deleted: {} };
  },
});

export const toggleMonthLock = mutation({
  args: { id: v.id("months"), locked: v.boolean() },
  handler: async (ctx, args) => {
    const month = await getMonthOrThrow(ctx, args.id);
    if (month.status === "finalized" && !args.locked) throw new Error("Không thể mở khóa tháng đã chốt");
    await ctx.db.patch(args.id, { locked: args.locked });
    return { ok: true, locked: args.locked };
  },
});

export const copyMonth = mutation({
  args: { fromMonthId: v.id("months"), toMonthId: v.id("months") },
  handler: async (ctx, args) => {
    const source = await getMonthOrThrow(ctx, args.fromMonthId);
    const target = await getMonthOrThrow(ctx, args.toMonthId);
    assertWritable(target);
    await ctx.db.patch(args.toMonthId, {
      settings: { ...target.settings, rules: source.settings?.rules ?? target.settings?.rules, copiedFrom: String(args.fromMonthId) },
    });
    return { ok: true, copied: { settings: 1 } };
  },
});

export const listDepartments = query({
  args: { monthId: v.optional(v.id("months")) },
  handler: async (ctx, args) => {
    const depts: any[] = await scopedRows(ctx, "departments", args.monthId);
    const parentIds = [...new Set(depts.map((d: any) => d.parentId).filter(Boolean))] as Id<"departments">[];
    const parents = await Promise.all(parentIds.map((id) => ctx.db.get(id)));
    const parentMap = new Map(parents.filter(Boolean).map((p) => [String(p!._id), p!.name]));
    return depts.sort((a: any, b: any) => (a.sortOrder ?? 9999) - (b.sortOrder ?? 9999)).map((d: any) => ({
      id: d._id,
      monthId: "",
      code: d.code ?? String(d.legacyId ?? ""),
      name: d.name,
      parentId: d.parentId ?? null,
      parentName: d.parentId ? parentMap.get(String(d.parentId)) ?? null : null,
      active: d.isActive,
      note: "",
      createdAt: new Date(d._creationTime).toISOString().slice(0, 10),
    }));
  },
});

export const upsertDepartment = mutation({
  args: { id: v.optional(v.id("departments")), monthId: v.optional(v.id("months")), code: v.optional(v.string()), name: v.string(), parentId: v.optional(v.union(v.id("departments"), v.null())), note: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const sourceMonthKey = await sourceKeyForMonth(ctx, args.monthId);
    if (args.id) {
      await ctx.db.patch(args.id, { code: args.code, name: args.name, parentId: args.parentId ?? undefined, sourceMonthKey });
      return { ok: true, id: args.id };
    }
    const id = await ctx.db.insert("departments", { code: args.code, name: args.name, parentId: args.parentId ?? undefined, sourceMonthKey, isActive: true });
    return { ok: true, id };
  },
});

export const setDepartmentActive = mutation({
  args: { id: v.id("departments"), active: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Phòng ban không tồn tại");
    await ctx.db.patch(args.id, { isActive: args.active ?? !existing.isActive });
    return { ok: true };
  },
});

export const listShifts = query({
  args: { monthId: v.optional(v.id("months")) },
  handler: async (ctx, args) => {
    const [schedules, depts]: [any[], any[]] = await Promise.all([scopedRows(ctx, "workSchedules", args.monthId), scopedRows(ctx, "departments", args.monthId)]);
    const deptMap = new Map<string, any>(depts.map((d: any) => [String(d._id), d]));
    return schedules.map((s: any) => {
      const dept = s.departmentId ? deptMap.get(String(s.departmentId)) : undefined;
      return {
        id: s._id,
        monthId: "",
        name: s.name,
        departmentId: s.departmentId ?? null,
        departmentName: dept?.name ?? null,
        departmentCode: dept?.code ?? null,
        isDefault: s.isDefault,
        shiftType: shiftLabel(s.shiftType),
        windowStart: s.checkInTimeFrom,
        clockIn: s.checkInTime,
        clockOut: s.checkOutTime,
        windowEnd: s.checkOutTimeTo,
        lateMinutes: s.lateThreshold,
        otThreshold: s.overtimeThreshold,
        otCalc: otCalcLabel(s.overtimeCalculationMethod),
        note: "",
        createdAt: new Date(s._creationTime).toISOString().slice(0, 10),
      };
    });
  },
});

export const upsertShift = mutation({
  args: {
    id: v.optional(v.id("workSchedules")),
    monthId: v.optional(v.id("months")),
    name: v.string(),
    departmentId: v.optional(v.union(v.id("departments"), v.null())),
    isDefault: v.optional(v.boolean()),
    shiftType: v.optional(v.string()),
    windowStart: v.optional(v.string()),
    clockIn: v.string(),
    clockOut: v.string(),
    windowEnd: v.optional(v.string()),
    lateMinutes: v.optional(v.number()),
    otThreshold: v.optional(v.number()),
    otCalc: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const sourceMonthKey = await sourceKeyForMonth(ctx, args.monthId);
    const patch = {
      name: args.name,
      departmentId: args.departmentId ?? undefined,
      isDefault: Boolean(args.isDefault),
      shiftType: shiftValue(args.shiftType),
      checkInTimeFrom: args.windowStart ?? args.clockIn,
      checkInTime: args.clockIn,
      checkOutTime: args.clockOut,
      checkOutTimeTo: args.windowEnd ?? args.clockOut,
      lateThreshold: args.lateMinutes ?? 0,
      overtimeThreshold: args.otThreshold ?? 0,
      overtimeCalculationMethod: otCalcValue(args.otCalc),
      sourceMonthKey,
    };
    if (args.id) {
      await ctx.db.patch(args.id, patch);
      return { ok: true, id: args.id };
    }
    const id = await ctx.db.insert("workSchedules", { ...patch, legacyId: undefined });
    return { ok: true, id };
  },
});

export const deleteShift = mutation({
  args: { id: v.id("workSchedules") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
    return { ok: true };
  },
});

export const listLeaveTypes = query({
  args: { monthId: v.optional(v.id("months")) },
  handler: async (ctx, args) => {
    const rows: any[] = await scopedRows(ctx, "leaveTypes", args.monthId);
    return rows.sort((a: any, b: any) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)).map((r: any) => ({
      id: r._id, monthId: "", code: r.code, name: r.name, description: "", paid: r.isPaid, note: "", createdAt: new Date(r._creationTime).toISOString().slice(0, 10),
    }));
  },
});

export const upsertLeaveType = mutation({
  args: { id: v.optional(v.id("leaveTypes")), monthId: v.optional(v.id("months")), code: v.string(), name: v.string(), description: v.optional(v.string()), paid: v.optional(v.boolean()), note: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const sourceMonthKey = await sourceKeyForMonth(ctx, args.monthId);
    const patch = { code: args.code, name: args.name, sourceMonthKey, isPaid: Boolean(args.paid), affectsWorkday: !WORK_TOKENS.has(args.code) };
    if (args.id) {
      await ctx.db.patch(args.id, patch);
      return { ok: true, id: args.id };
    }
    const id = await ctx.db.insert("leaveTypes", patch);
    return { ok: true, id };
  },
});

export const deleteLeaveType = mutation({
  args: { id: v.id("leaveTypes") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
    return { ok: true };
  },
});

export const listSpecialGroups = query({
  args: { monthId: v.optional(v.id("months")) },
  handler: async (ctx, args) => {
    const rows: any[] = await scopedRows(ctx, "specialGroups", args.monthId);
    return rows.map((r: any) => ({
      id: r._id, monthId: "", code: r.code, name: r.name, workHours: r.maxHoursPerDay, note: "", createdAt: new Date(r._creationTime).toISOString().slice(0, 10),
    }));
  },
});

export const upsertSpecialGroup = mutation({
  args: { id: v.optional(v.id("specialGroups")), monthId: v.optional(v.id("months")), code: v.string(), name: v.string(), workHours: v.number(), note: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const sourceMonthKey = await sourceKeyForMonth(ctx, args.monthId);
    const patch = { code: args.code, name: args.name, sourceMonthKey, maxHoursPerDay: args.workHours };
    if (args.id) {
      await ctx.db.patch(args.id, patch);
      return { ok: true, id: args.id };
    }
    const id = await ctx.db.insert("specialGroups", patch);
    return { ok: true, id };
  },
});

export const deleteSpecialGroup = mutation({
  args: { id: v.id("specialGroups") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
    return { ok: true };
  },
});

const RULE_ROWS = [
  ["wk1", "WORK_RULE", "Quy tắc làm việc", "Giới hạn ngày làm liên tục", "maxConsecutiveWorkdays", "6 ngày", "Sau tối đa 6 ngày làm liên tiếp phải có ít nhất 1 ngày nghỉ."],
  ["wk2", "WORK_RULE", "Quy tắc làm việc", "Khoảng cách nghỉ liên tháng", "maxCrossMonthRestGapDays", "≤ 6 ngày", "Khoảng cách nghỉ liên tháng không vượt quá 6 ngày."],
  ["wk3", "WORK_RULE", "Quy tắc làm việc", "Phân bổ ngày nghỉ đồng đều", "restBalanceMaxDifference", "±1 ngày", "Số ngày nghỉ trong cùng phòng ban chênh lệch tối đa 1 ngày."],
  ["wk4", "WORK_RULE", "Quy tắc làm việc", "Phép năm đặt từ ngày thứ", "pnStartFromDay", "Từ ngày 15", "PN chỉ xếp từ ngày cấu hình trở đi."],
] as const;

export const listAllocRules = query({
  args: { monthId: v.id("months") },
  handler: async (ctx, args) => {
    const month = await getMonthOrThrow(ctx, args.monthId);
    const rules = month.settings?.rules ?? {};
    const customRows = Array.isArray(month.settings?.allocRulesRows) ? month.settings.allocRulesRows : [];
    return [
      ...RULE_ROWS.map(([id, groupCode, groupName, name, paramKey, defaultParam, description]) => ({
        id, monthId: args.monthId, groupCode, groupName, name, paramKey,
        paramValue: Number(rules[paramKey] ?? (UPSTREAM_ALLOC_RULES as any)[paramKey] ?? 0) || null,
        defaultParam, specificValue: String(rules[paramKey] ?? ""), description, active: true,
        createdAt: new Date(month._creationTime).toISOString().slice(0, 10),
      })),
      ...customRows,
    ];
  },
});

export const upsertAllocRule = mutation({
  args: {
    monthId: v.id("months"),
    id: v.optional(v.string()),
    groupCode: v.optional(v.string()),
    groupName: v.optional(v.string()),
    name: v.string(),
    paramKey: v.optional(v.string()),
    paramValue: v.optional(v.union(v.number(), v.null())),
    defaultParam: v.optional(v.string()),
    specificValue: v.optional(v.string()),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const month = await getMonthOrThrow(ctx, args.monthId);
    assertWritable(month);
    const settings = { ...month.settings };
    const rules = { ...(settings.rules ?? {}) };
    if (args.paramKey && args.paramValue !== undefined && args.paramValue !== null) rules[args.paramKey] = args.paramValue;
    const rows = Array.isArray(settings.allocRulesRows) ? [...settings.allocRulesRows] : [];
    const id = args.id ?? `rule_${Date.now()}`;
    const row = {
      id, monthId: args.monthId, groupCode: args.groupCode ?? "WORK_RULE", groupName: args.groupName ?? "Quy tắc làm việc",
      name: args.name, paramKey: args.paramKey ?? "", paramValue: args.paramValue ?? null,
      defaultParam: args.defaultParam ?? "", specificValue: args.specificValue ?? "", description: args.description ?? "",
      active: true, createdAt: new Date().toISOString().slice(0, 10),
    };
    const index = rows.findIndex((r: any) => r.id === id);
    if (index >= 0) rows[index] = row; else if (!RULE_ROWS.some(([rid]) => rid === id)) rows.push(row);
    await ctx.db.patch(args.monthId, { settings: { ...settings, rules, allocRulesRows: rows } });
    return { ok: true, id };
  },
});

export const toggleAllocRule = mutation({
  args: { monthId: v.id("months"), id: v.string() },
  handler: async (ctx, args) => {
    const month = await getMonthOrThrow(ctx, args.monthId);
    assertWritable(month);
    const rows = Array.isArray(month.settings?.allocRulesRows) ? [...month.settings.allocRulesRows] : [];
    const index = rows.findIndex((r: any) => r.id === args.id);
    if (index >= 0) rows[index] = { ...rows[index], active: !rows[index].active };
    await ctx.db.patch(args.monthId, { settings: { ...month.settings, allocRulesRows: rows } });
    return { ok: true };
  },
});

export const deleteAllocRule = mutation({
  args: { monthId: v.id("months"), id: v.string() },
  handler: async (ctx, args) => {
    const month = await getMonthOrThrow(ctx, args.monthId);
    assertWritable(month);
    const rows = (Array.isArray(month.settings?.allocRulesRows) ? month.settings.allocRulesRows : []).filter((r: any) => r.id !== args.id);
    await ctx.db.patch(args.monthId, { settings: { ...month.settings, allocRulesRows: rows } });
    return { ok: true };
  },
});

async function employeeRows(ctx: any, monthId: Id<"months">, offset = 0, limit = 999999) {
  const snaps = await ctx.db.query("employeeMonthSnapshots")
    .withIndex("by_monthId", (q: any) => q.eq("monthId", monthId))
    .take(offset + limit + 1);
  const page = snaps.slice(offset, offset + limit);
  const employeeIds = [...new Set(page.map((s: any) => s.employeeId))];
  const departmentIds = [...new Set(page.map((s: any) => s.departmentId))];
  const [emps, depts, groups] = await Promise.all([
    Promise.all(employeeIds.map((id) => ctx.db.get(id))),
    Promise.all(departmentIds.map((id) => ctx.db.get(id))),
    ctx.db.query("specialGroups").collect(),
  ]);
  const empMap = new Map(emps.filter(Boolean).map((e) => [String(e!._id), e!]));
  const deptMap = new Map(depts.filter(Boolean).map((d) => [String(d!._id), d!]));
  const groupMap = new Map<string, any>(groups.map((g: any) => [g.code, g]));
  const rows = page.map((snap: any) => {
    const emp = empMap.get(String(snap.employeeId));
    const dept = deptMap.get(String(snap.departmentId));
    const group = snap.groupCode ? groupMap.get(snap.groupCode) : undefined;
    const days = snap.dayTokens ?? [];
    const row: any = {
      id: snap._id, employeeId: snap.employeeId, monthId, code: emp?.code ?? "", name: emp?.name ?? "",
      departmentId: snap.departmentId, maPb: dept?.code ?? "", departmentCode: dept?.code ?? null, departmentName: dept?.name ?? null,
      specialGroup: snap.groupCode ?? "", specialGroupName: group?.name ?? null, groupCodeEndDate: snap.groupCodeEndDate ?? "",
      ngayNghiCuoiThangTruoc: snap.lastDayOffPrevMonth ? String(snap.lastDayOffPrevMonth) : "",
      workdays: String(snap.workdays ?? ""), overtimeHours: String(snap.overtimeHours ?? ""), lateMinutes: String(snap.lateMinutes ?? ""), phepNam: String(snap.phepNam ?? ""),
      active: snap.isActive, createdAt: new Date(snap._creationTime).toISOString().slice(0, 10),
    };
    for (let i = 1; i <= DAY_COUNT; i++) row[`day_${i}`] = days[i - 1] ?? "";
    return row;
  }).sort((a: any, b: any) => a.code.localeCompare(b.code));
  return { rows, total: snaps.length > offset + limit ? offset + limit + 1 : snaps.length };
}

export const listEmployees = query({
  args: { monthId: v.id("months"), offset: v.optional(v.number()), limit: v.optional(v.number()) },
  handler: async (ctx, args) => employeeRows(ctx, args.monthId, args.offset ?? 0, args.limit ?? 999999),
});

export const upsertEmployee = mutation({
  args: {
    monthId: v.id("months"), snapshotId: v.optional(v.id("employeeMonthSnapshots")), code: v.string(), name: v.string(),
    departmentId: v.id("departments"), specialGroup: v.optional(v.string()), groupCodeEndDate: v.optional(v.string()),
    ngayNghiCuoiThangTruoc: v.optional(v.string()), workdays: v.optional(v.string()), overtimeHours: v.optional(v.string()),
    lateMinutes: v.optional(v.string()), phepNam: v.optional(v.string()), days: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const month = await getMonthOrThrow(ctx, args.monthId);
    assertWritable(month);
    let emp = await ctx.db.query("employees").withIndex("by_code", (q) => q.eq("code", args.code)).first();
    if (!emp) {
      const employeeId = await ctx.db.insert("employees", { code: args.code, name: args.name, departmentId: args.departmentId, isActive: true });
      emp = await ctx.db.get(employeeId);
    } else {
      await ctx.db.patch(emp._id, { name: args.name, departmentId: args.departmentId, isActive: true });
    }
    if (!emp) throw new Error("Không thể lưu nhân viên");
    const patch = {
      monthId: args.monthId, employeeId: emp._id, departmentId: args.departmentId,
      groupCode: args.specialGroup || undefined, groupCodeEndDate: args.groupCodeEndDate || undefined,
      lastDayOffPrevMonth: args.ngayNghiCuoiThangTruoc ? Number(args.ngayNghiCuoiThangTruoc) || undefined : undefined,
      workdays: Number(args.workdays) || 0, overtimeHours: Number(args.overtimeHours) || 0, lateMinutes: Number(args.lateMinutes) || 0, phepNam: Number(args.phepNam) || 0,
      dayTokens: args.days ?? Array(DAY_COUNT).fill(""), isActive: true,
    };
    if (args.snapshotId) {
      await ctx.db.patch(args.snapshotId, patch);
      return { ok: true, id: args.snapshotId };
    }
    const existing = await ctx.db.query("employeeMonthSnapshots").withIndex("by_monthEmployee", (q) => q.eq("monthId", args.monthId).eq("employeeId", emp!._id)).first();
    if (existing) {
      await ctx.db.patch(existing._id, patch);
      return { ok: true, id: existing._id };
    }
    const id = await ctx.db.insert("employeeMonthSnapshots", patch);
    return { ok: true, id };
  },
});

export const setEmployeeActive = mutation({
  args: { snapshotId: v.id("employeeMonthSnapshots"), active: v.boolean() },
  handler: async (ctx, args) => {
    const snap = await ctx.db.get(args.snapshotId);
    if (!snap) throw new Error("Nhân viên tháng không tồn tại");
    const month = await getMonthOrThrow(ctx, snap.monthId);
    assertWritable(month);
    await ctx.db.patch(args.snapshotId, { isActive: args.active });
    await ctx.db.patch(snap.employeeId, { isActive: args.active });
    return { ok: true };
  },
});

async function attendanceRows(ctx: any, monthId: Id<"months">, offset = 0, limit = 100) {
  const { rows, total } = await employeeRows(ctx, monthId, offset, limit);
  const items = [];
  for (const row of rows) {
    const entries = await ctx.db.query("attendanceDayEntries")
      .withIndex("by_monthEmployee", (q: any) => q.eq("monthId", monthId).eq("employeeId", row.employeeId))
      .collect();
    const byDay = new Map(entries.map((e: any) => [e.day, e]));
    items.push({ row, entries, byDay });
  }
  return { items, total };
}

export const getDistributionStatus = query({
  args: { monthId: v.id("months") },
  handler: async (ctx, args) => {
    const month = await getMonthOrThrow(ctx, args.monthId);
    const pipeline = month.settings?.pipeline ?? {};
    const sample = await ctx.db.query("attendanceDayEntries").withIndex("by_monthDay", (q) => q.eq("monthId", args.monthId).eq("day", 1)).first();
    const hasEntries = Boolean(sample);
    return {
      monthId: args.monthId,
      step1Done: Boolean(pipeline.step1Done ?? hasEntries),
      step2Done: Boolean(pipeline.step2Done),
      step3Done: Boolean(pipeline.step3Done),
      step4Done: Boolean(pipeline.step4Done),
      step5Done: Boolean(pipeline.step5Done),
      step6Done: Boolean(pipeline.step6Done),
    };
  },
});

export const markDistributionStep = mutation({
  args: { monthId: v.id("months"), step: v.number(), done: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const month = await getMonthOrThrow(ctx, args.monthId);
    await ctx.db.patch(args.monthId, { settings: { ...month.settings, pipeline: { ...(month.settings?.pipeline ?? {}), [`step${args.step}Done`]: args.done ?? true } } });
    return { ok: true, step: args.step };
  },
});

export const invalidateDistributionAfter = mutation({
  args: { monthId: v.id("months"), afterDisplayStep: v.number() },
  handler: async (ctx, args) => {
    const month = await getMonthOrThrow(ctx, args.monthId);
    assertWritable(month);
    const pipeline = { ...(month.settings?.pipeline ?? {}) };
    const reset: number[] = [];
    for (let step = Math.floor(args.afterDisplayStep) + 1; step <= 7; step++) {
      if (pipeline[`step${step}Done`]) reset.push(step);
      pipeline[`step${step}Done`] = false;
    }
    await ctx.db.patch(args.monthId, { settings: { ...month.settings, pipeline } });
    return { ok: true, reset };
  },
});

export const bulkSetEmployeeField = mutation({
  args: { monthId: v.id("months"), ids: v.array(v.id("employeeMonthSnapshots")), field: v.string(), value: v.union(v.string(), v.number(), v.boolean(), v.null()) },
  handler: async (ctx, args) => {
    const month = await getMonthOrThrow(ctx, args.monthId);
    assertWritable(month);
    const allowed = new Set(["workdays", "overtimeHours", "lateMinutes", "phepNam", "groupCode", "groupCodeEndDate", "lastDayOffPrevMonth", "isActive"]);
    if (!allowed.has(args.field)) throw new Error("Field không được phép bulk update");
    let updated = 0;
    for (const id of args.ids) {
      const snap = await ctx.db.get(id);
      if (!snap || snap.monthId !== args.monthId) continue;
      const numeric = new Set(["workdays", "overtimeHours", "lateMinutes", "phepNam", "lastDayOffPrevMonth"]);
      const patch: any = { [args.field]: numeric.has(args.field) ? Number(args.value ?? 0) : args.value };
      await ctx.db.patch(id, patch);
      updated++;
    }
    return { ok: true, updated };
  },
});

export const syncPrevMonthRestDays = mutation({
  args: { monthId: v.id("months") },
  handler: async (ctx, args) => {
    const month = await getMonthOrThrow(ctx, args.monthId);
    assertWritable(month);
    const prevMonthNum = month.month === 1 ? 12 : month.month - 1;
    const prevYear = month.month === 1 ? month.year - 1 : month.year;
    const prev = await ctx.db.query("months").withIndex("by_yearMonth", (q) => q.eq("year", prevYear).eq("month", prevMonthNum)).first();
    if (!prev) return { ok: true, synced: 0, missingPrevMonth: true };
    const snaps = await ctx.db.query("employeeMonthSnapshots").withIndex("by_monthId", (q) => q.eq("monthId", args.monthId)).collect();
    let synced = 0;
    for (const snap of snaps) {
      const entries = await ctx.db.query("attendanceDayEntries").withIndex("by_monthEmployee", (q) => q.eq("monthId", prev._id).eq("employeeId", snap.employeeId)).collect();
      const restDays = entries.filter((e) => !WORK_TOKENS.has(e.token)).map((e) => e.day).sort((a, b) => b - a);
      if (restDays[0]) {
        await ctx.db.patch(snap._id, { lastDayOffPrevMonth: restDays[0] });
        synced++;
      }
    }
    return { ok: true, synced };
  },
});

export const relinkEmployeeDepartments = mutation({
  args: { monthId: v.id("months") },
  handler: async (ctx, args) => {
    const month = await getMonthOrThrow(ctx, args.monthId);
    assertWritable(month);
    const snaps = await ctx.db.query("employeeMonthSnapshots").withIndex("by_monthId", (q) => q.eq("monthId", args.monthId)).collect();
    let linked = 0;
    const notFound: string[] = [];
    for (const snap of snaps) {
      const emp = await ctx.db.get(snap.employeeId);
      if (!emp?.departmentId) {
        notFound.push(String(snap.employeeId));
        continue;
      }
      if (snap.departmentId !== emp.departmentId) {
        await ctx.db.patch(snap._id, { departmentId: emp.departmentId });
        linked++;
      }
    }
    return { ok: true, linked, notFound, totalChecked: snaps.length };
  },
});

export const getDistributionStep = query({
  args: { monthId: v.id("months"), step: v.number(), offset: v.number(), limit: v.number() },
  handler: async (ctx, args) => {
    if (args.step === 2) {
      const { rows, total } = await employeeRows(ctx, args.monthId, args.offset, args.limit);
      return { data: rows.map((r: any) => ({
        id: r.id, code: r.code, name: r.name, deptName: r.departmentName ?? "", specialGroup: r.specialGroup,
        ngayNghiCuoiThangTruoc: r.ngayNghiCuoiThangTruoc, workdays: r.workdays, overtimeHours: r.overtimeHours, lateMinutes: r.lateMinutes, phepNam: r.phepNam,
        days: Array.from({ length: DAY_COUNT }, (_, i) => ({ day: i + 1, symbol: r[`day_${i + 1}`] ?? "" })),
      })), total };
    }
    const { items, total } = await attendanceRows(ctx, args.monthId, args.offset, args.limit);
    const data = items.map(({ row, entries }: any) => {
      const days = entries.sort((a: any, b: any) => a.day - b.day).map((e: any) => {
        const base: any = { day: e.day, dayType: dayType(e.token), shiftCode: shiftLabel(e.shiftType), checkIn: e.checkIn ?? "", checkOut: e.checkOut ?? "", otHours: (e.overtimeMinutes ?? 0) / 60, lateMins: e.lateMinutes ?? 0, otH: (e.overtimeMinutes ?? 0) / 60, lateM: e.lateMinutes ?? 0 };
        if (args.step === 7) return { ...base, empId: row.employeeId, code: row.code, empName: row.name, deptName: row.departmentName ?? "" };
        return base;
      });
      if (args.step === 7) return { code: row.code, name: row.name, deptName: row.departmentName ?? "", days, workCount: days.filter((d: any) => d.dayType === 0 || d.dayType === 10 || d.dayType === 11 || d.dayType === 12).length, restCount: days.filter((d: any) => d.dayType !== 0 && d.dayType !== 10 && d.dayType !== 11 && d.dayType !== 12).length, totalOT: days.reduce((s: number, d: any) => s + d.otHours, 0), totalLate: days.reduce((s: number, d: any) => s + d.lateMins, 0) };
      return { code: row.code, name: row.name, deptName: row.departmentName ?? "", totalOT: days.reduce((s: number, d: any) => s + d.otH, 0), totalLate: days.reduce((s: number, d: any) => s + d.lateM, 0), days };
    });
    return { data, total };
  },
});

export const clearDistribution = mutation({
  args: { monthId: v.id("months") },
  handler: async (ctx, args) => {
    const month = await getMonthOrThrow(ctx, args.monthId);
    assertWritable(month);
    let docs = await ctx.db.query("attendanceDayEntries").withIndex("by_monthDay", (q) => q.eq("monthId", args.monthId).eq("day", 1)).take(500);
    for (let day = 1; day <= month.daysInMonth; day++) {
      docs = await ctx.db.query("attendanceDayEntries").withIndex("by_monthDay", (q) => q.eq("monthId", args.monthId).eq("day", day)).take(1000);
      for (const doc of docs) await ctx.db.delete(doc._id);
    }
    await ctx.db.patch(args.monthId, { settings: { ...month.settings, pipeline: {} } });
    return { ok: true, monthId: args.monthId };
  },
});

export const validateSummary = query({
  args: { monthId: v.id("months") },
  handler: async (ctx, args) => {
    const violations = await ctx.db.query("violations").withIndex("by_monthId", (q) => q.eq("monthId", args.monthId)).collect();
    const snaps = await ctx.db.query("employeeMonthSnapshots").withIndex("by_monthId", (q) => q.eq("monthId", args.monthId)).collect();
    const byRule = new Map<string, typeof violations>();
    for (const violation of violations) {
      if (!byRule.has(violation.ruleCode)) byRule.set(violation.ruleCode, []);
      byRule.get(violation.ruleCode)!.push(violation);
    }
    const results = [...byRule.entries()].map(([rule, rows]) => ({
      id: rule,
      label: rule,
      description: rule,
      status: rows.some((r) => r.severity === "error") ? "error" : "warning",
      violations: rows.map((r) => ({ code: "", name: "", deptName: "", day: r.day ?? 0, detail: r.message })),
      violationCount: rows.length,
      checkedCount: snaps.length,
    }));
    return {
      monthId: args.monthId,
      totalEmps: snaps.length,
      totalViolations: violations.length,
      overallStatus: violations.some((v) => v.severity === "error") ? "error" : violations.length ? "warning" : "ok",
      checkedAt: new Date().toISOString(),
      results,
    };
  },
});

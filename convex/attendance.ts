import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";

const WORK_TOKENS = new Set(["X", "X/2", "LL", "LN"]);
const FULL_WORK_TOKENS = new Set(["X", "LL", "LN"]);
const LEAVE_TOKENS = new Set(["P", "PN", "LP", "Ô", "TS", "DS", "O", "NL", "L", "H", "B", "OF"]);
const VALID_TOKENS = new Set([...WORK_TOKENS, ...LEAVE_TOKENS, ""]);

type AttendanceRules = {
  maxConsecutiveWorkdays: number;
  maxCrossMonthRestGapDays: number;
  restBalanceMaxDifference: number;
  shiftBalanceMaxDifference: number;
  lateMaxMinutesPerDay: number;
  minOvertimeMinutesPerDay: number;
  maxOvertimeMinutesBetweenRestDays: number;
  sameDepartmentDailyOtMaxDifferenceMinutes: number;
  specialGroupMaxHoursPerDayDefault: number;
  protectedDepartmentNames: string[];
  multiShiftDepartmentNames: string[];
};

function getRules(month: { settings?: any }): AttendanceRules {
  const rules = month.settings?.rules ?? {};
  return {
    maxConsecutiveWorkdays: Number(rules.maxConsecutiveWorkdays ?? 6),
    maxCrossMonthRestGapDays: Number(rules.maxCrossMonthRestGapDays ?? 6),
    restBalanceMaxDifference: Number(rules.restBalanceMaxDifference ?? 1),
    shiftBalanceMaxDifference: Number(rules.shiftBalanceMaxDifference ?? 1),
    lateMaxMinutesPerDay: Number(rules.lateMaxMinutesPerDay ?? 9),
    minOvertimeMinutesPerDay: Number(rules.minOvertimeMinutesPerDay ?? 60),
    maxOvertimeMinutesBetweenRestDays: Number(rules.maxOvertimeMinutesBetweenRestDays ?? 720),
    sameDepartmentDailyOtMaxDifferenceMinutes: Number(rules.sameDepartmentDailyOtMaxDifferenceMinutes ?? 30),
    specialGroupMaxHoursPerDayDefault: Number(rules.specialGroupMaxHoursPerDayDefault ?? 7),
    protectedDepartmentNames: Array.isArray(rules.protectedDepartmentNames) ? rules.protectedDepartmentNames : ["Ban giám đốc"],
    multiShiftDepartmentNames: Array.isArray(rules.multiShiftDepartmentNames) ? rules.multiShiftDepartmentNames : ["Bảo vệ", "Cửa Hàng", "Nhà Hàng", "Kinh Doanh"],
  };
}

function isWorkToken(t: string) {
  return WORK_TOKENS.has(t);
}

function isFullWorkToken(t: string) {
  return FULL_WORK_TOKENS.has(t);
}

function isLeaveToken(t: string) {
  return LEAVE_TOKENS.has(t);
}

function parseTime(s: string): number {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
}

function formatTime(mins: number): string {
  const normalized = ((mins % 1440) + 1440) % 1440;
  return `${String(Math.floor(normalized / 60)).padStart(2, "0")}:${String(normalized % 60).padStart(2, "0")}`;
}

function getPreviousYearMonth(year: number, month: number) {
  return month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
}

function workdayValue(token: string) {
  if (token === "X/2") return 0.5;
  return isFullWorkToken(token) ? 1 : 0;
}

function normalizeToken(token: string) {
  const t = token.trim();
  if (!t) return "X";
  return VALID_TOKENS.has(t) ? t : t;
}

function normalizeWindow(offset: number, limit: number) {
  return {
    offset: Math.max(0, Math.floor(offset)),
    limit: Math.max(1, Math.min(Math.floor(limit), 50)),
  };
}

async function getActiveSnapshotWindow(ctx: any, monthId: Id<"months">, offsetArg: number, limitArg: number) {
  const { offset, limit } = normalizeWindow(offsetArg, limitArg);
  const window = await ctx.db
    .query("employeeMonthSnapshots")
    .withIndex("by_monthActive", (q: any) => q.eq("monthId", monthId).eq("isActive", true))
    .take(offset + limit + 1);
  const batch = window.slice(offset, offset + limit);
  const hasMore = window.length > offset + limit;
  return {
    batch,
    offset,
    limit,
    hasMore,
    total: hasMore ? offset + limit + 1 : offset + batch.length,
  };
}

function countWorkdays(plan: string[]) {
  return plan.reduce((total, token) => total + workdayValue(token), 0);
}

function countRestDays(plan: string[]) {
  return plan.filter((token) => !isWorkToken(token)).length;
}

function findLastRestDay(plan: string[]) {
  for (let i = plan.length - 1; i >= 0; i--) {
    if (!isWorkToken(plan[i])) return i + 1;
  }
  return undefined;
}

function findFirstRestDay(plan: string[]) {
  const idx = plan.findIndex((token) => !isWorkToken(token));
  return idx >= 0 ? idx + 1 : undefined;
}

function trailingWorkdays(plan: string[]) {
  let count = 0;
  for (let i = plan.length - 1; i >= 0; i--) {
    if (!isWorkToken(plan[i])) break;
    count++;
  }
  return count;
}

function previousRestDistance(plan: string[], dayIndex: number, prevTrailingWork = 0) {
  let distance = prevTrailingWork + dayIndex + 1;
  for (let i = dayIndex - 1; i >= 0; i--) {
    if (!isWorkToken(plan[i])) {
      distance = dayIndex - i;
      break;
    }
  }
  return distance;
}

function nextRestDistance(plan: string[], dayIndex: number) {
  for (let i = dayIndex + 1; i < plan.length; i++) {
    if (!isWorkToken(plan[i])) return i - dayIndex;
  }
  return plan.length - dayIndex;
}

function chooseBestRestDay(plan: string[], prevTrailingWork: number) {
  let best = -1;
  let bestScore = -1;
  for (let i = 0; i < plan.length; i++) {
    if (!isWorkToken(plan[i])) continue;
    const score = Math.min(previousRestDistance(plan, i, prevTrailingWork), nextRestDistance(plan, i));
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  }
  return best;
}

function enforceMaxStreak(plan: string[], prevTrailingWork: number, maxConsecutiveWorkdays: number) {
  let streak = prevTrailingWork;
  for (let i = 0; i < plan.length; i++) {
    if (!isWorkToken(plan[i])) {
      streak = 0;
      continue;
    }
    streak++;
    if (streak > maxConsecutiveWorkdays) {
      plan[i] = "LP";
      streak = 0;
    }
  }
}

function placeAnnualLeaveAtRestTail(plan: string[], targetPn: number) {
  if (targetPn <= 0) return;
  let existing = plan.filter((token) => token === "PN").length;
  if (existing >= targetPn) return;

  for (let i = plan.length - 1; i >= 0 && existing < targetPn; i--) {
    if (plan[i] === "LP" || plan[i] === "B" || plan[i] === "P" || plan[i] === "L") {
      const nextIsWork = i === plan.length - 1 || isWorkToken(plan[i + 1]);
      if (nextIsWork) {
        plan[i] = "PN";
        existing++;
      }
    }
  }
  for (let i = plan.length - 1; i >= 0 && existing < targetPn; i--) {
    if (plan[i] === "LP" || plan[i] === "B" || plan[i] === "P" || plan[i] === "L") {
      plan[i] = "PN";
      existing++;
    }
  }
}

// ═══════ STEP 1: ALLOCATE (batched) ═══════
export const allocateRestDaysBatch = mutation({
  args: { monthId: v.id("months"), offset: v.number(), limit: v.number() },
  handler: async (ctx, args) => {
    const month = await ctx.db.get(args.monthId);
    if (!month) throw new Error("Tháng không tồn tại");
    if (month.status === "finalized") throw new Error("Tháng đã chốt, không thể phân bổ lại");
    const rules = getRules(month);

    const allDepts = await ctx.db.query("departments").collect();
    const deptMap = new Map(allDepts.map(d => [d._id, d]));
    const prevYm = getPreviousYearMonth(month.year, month.month);
    const prevMonth = await ctx.db.query("months")
      .withIndex("by_yearMonth", (q) => q.eq("year", prevYm.year).eq("month", prevYm.month))
      .first();

    const { batch, hasMore, total } = await getActiveSnapshotWindow(ctx, args.monthId, args.offset, args.limit);
    let created = 0;
    for (const snap of batch) {
      const dept = deptMap.get(snap.departmentId);
      const isProtectedDept = dept ? rules.protectedDepartmentNames.includes(dept.name) : false;
      const dim = month.daysInMonth;
      const targetWorkdays = Math.max(0, Math.min(dim, snap.workdays ?? dim));
      const targetRestDays = Math.max(0, Math.round(dim - targetWorkdays));
      const tokens = snap.dayTokens ?? Array(dim).fill("");
      const plan = Array.from({ length: dim }, (_, d) => normalizeToken(tokens[d] ?? ""));

      let prevTrailing = 0;
      let prevSource = "fallback_no_previous";
      if (prevMonth) {
        const prevEntries = await ctx.db.query("attendanceDayEntries")
          .withIndex("by_monthEmployee", (q) => q.eq("monthId", prevMonth._id).eq("employeeId", snap.employeeId))
          .collect();
        const prevPlan = prevEntries.sort((a, b) => a.day - b.day).map((entry) => entry.token);
        prevTrailing = trailingWorkdays(prevPlan);
        const lastRest = findLastRestDay(prevPlan);
        prevSource = lastRest ? "system_previous_month" : "previous_month_without_entries";
        if (lastRest && snap.lastDayOffPrevMonth !== lastRest) {
          await ctx.db.patch(snap._id, { lastDayOffPrevMonth: lastRest });
        }
      } else if (snap.lastDayOffPrevMonth) {
        const prevDays = new Date(prevYm.year, prevYm.month, 0).getDate();
        prevTrailing = Math.max(0, prevDays - snap.lastDayOffPrevMonth);
        prevSource = "import_last_rest_day";
      }

      if (!isProtectedDept) {
        while (countRestDays(plan) < targetRestDays) {
          const idx = chooseBestRestDay(plan, prevTrailing);
          if (idx < 0) break;
          plan[idx] = "LP";
        }
        enforceMaxStreak(plan, prevTrailing, rules.maxConsecutiveWorkdays);
      }

      placeAnnualLeaveAtRestTail(plan, Math.round(snap.phepNam ?? 0));

      while (countWorkdays(plan) > targetWorkdays) {
        const idx = chooseBestRestDay(plan, prevTrailing);
        if (idx < 0) break;
        plan[idx] = "LP";
      }
      if (!isProtectedDept) enforceMaxStreak(plan, prevTrailing, rules.maxConsecutiveWorkdays);

      const firstRest = findFirstRestDay(plan);
      const lastRest = findLastRestDay(plan);

      const old = await ctx.db.query("attendanceDayEntries").withIndex("by_monthEmployee", (q) => q.eq("monthId", args.monthId).eq("employeeId", snap.employeeId)).collect();
      for (const e of old) {
        if (e.isManualEdit) continue;
        await ctx.db.delete(e._id);
      }
      const remaining = await ctx.db.query("attendanceDayEntries").withIndex("by_monthEmployee", (q) => q.eq("monthId", args.monthId).eq("employeeId", snap.employeeId)).collect();
      const manualByDay = new Map(remaining.map((entry) => [entry.day, entry]));
      for (let d = 0; d < dim; d++) {
        const manual = manualByDay.get(d + 1);
        if (manual) continue;
        await ctx.db.insert("attendanceDayEntries", {
          monthId: args.monthId,
          employeeId: snap.employeeId,
          day: d + 1,
          token: plan[d],
          isManualEdit: false,
          source: "allocated",
        });
        created++;
      }
      await ctx.db.insert("auditLogs", {
        monthId: args.monthId,
        employeeId: snap.employeeId,
        action: "allocate_rest_days",
        changedAt: Date.now(),
        newValue: `source=${prevSource}; maxStreak=${rules.maxConsecutiveWorkdays}; firstRest=${firstRest ?? ""}; lastRest=${lastRest ?? ""}; workdays=${countWorkdays(plan)}; restDays=${countRestDays(plan)}`,
      });
    }
    return { created, processed: batch.length, total, hasMore };
  },
});

// ═══════ STEP 2: ASSIGN SHIFTS (batched) ═══════
export const assignShiftsBatch = mutation({
  args: { monthId: v.id("months"), offset: v.number(), limit: v.number() },
  handler: async (ctx, args) => {
    const month = await ctx.db.get(args.monthId);
    if (!month) throw new Error("Tháng không tồn tại");
    if (month.status === "finalized") throw new Error("Tháng đã chốt, không thể chia ca lại");

    const schedules = await ctx.db.query("workSchedules").collect();
    const schedByDept = new Map<Id<"departments">, typeof schedules>();
    for (const s of schedules) {
      if (!s.departmentId) continue;
      if (!schedByDept.has(s.departmentId)) schedByDept.set(s.departmentId, []);
      schedByDept.get(s.departmentId)!.push(s);
    }
    const defaultSched = schedules.find(s => s.isDefault);
    const { batch, hasMore, total } = await getActiveSnapshotWindow(ctx, args.monthId, args.offset, args.limit);
    let assigned = 0;

    // Query entries per employee (not per day) to stay under read limit
    for (const snap of batch) {
      const entries = await ctx.db.query("attendanceDayEntries")
        .withIndex("by_monthEmployee", (q) => q.eq("monthId", args.monthId).eq("employeeId", snap.employeeId))
        .collect();
      const workEntries = entries.filter(e => isWorkToken(e.token) && !e.isManualEdit);
      if (workEntries.length === 0) continue;

      const deptScheds = (schedByDept.get(snap.departmentId) ?? []).sort((a, b) => {
        const av = a.shiftType === "shift2" ? 2 : 1;
        const bv = b.shiftType === "shift2" ? 2 : 1;
        return av - bv;
      });
      const available = deptScheds.length > 0 ? deptScheds : defaultSched ? [defaultSched] : [];
      if (available.length === 0) continue;

      const preferred = snap.workScheduleId ? schedules.find(s => s._id === snap.workScheduleId) : undefined;
      for (let i = 0; i < workEntries.length; i++) {
        const sched = preferred ?? available[i % available.length];
        const shiftType = sched.shiftType === false ? undefined : sched.shiftType;
        await ctx.db.patch(workEntries[i]._id, { shiftId: sched._id, shiftType });
        assigned++;
      }
    }
    return { assigned, processed: batch.length, total, hasMore };
  },
});

// ═══════ STEP 3: LATE/OT (batched) ═══════
export const distributeLateOTBatch = mutation({
  args: { monthId: v.id("months"), offset: v.number(), limit: v.number() },
  handler: async (ctx, args) => {
    const month = await ctx.db.get(args.monthId);
    if (!month) throw new Error("Tháng không tồn tại");
    if (month.status === "finalized") throw new Error("Tháng đã chốt, không thể phân bổ trễ/OT lại");
    const rules = getRules(month);

    const schedules = await ctx.db.query("workSchedules").collect();
    const schedMap = new Map(schedules.map((schedule) => [schedule._id, schedule]));
    const specialGroups = await ctx.db.query("specialGroups").collect();
    const groupMap = new Map(specialGroups.map((group) => [group.code, group]));
    const { batch, hasMore, total } = await getActiveSnapshotWindow(ctx, args.monthId, args.offset, args.limit);
    let lateD = 0, otD = 0;
    for (const snap of batch) {
      const tLate = snap.lateMinutes ?? 0; const tOT = (snap.overtimeHours ?? 0) * 60;
      const entries = await ctx.db.query("attendanceDayEntries").withIndex("by_monthEmployee", (q) => q.eq("monthId", args.monthId).eq("employeeId", snap.employeeId)).collect();
      for (const entry of entries) {
        if (!entry.isManualEdit) await ctx.db.patch(entry._id, { lateMinutes: undefined, overtimeMinutes: undefined });
      }
      if (tLate === 0 && tOT === 0) continue;
      const sortedEntries = [...entries].sort((a,b) => a.day - b.day);
      const work = sortedEntries.filter(e => isFullWorkToken(e.token) && !e.isManualEdit);
      if (work.length === 0) continue;
      if (tLate > 0) {
        let rem = tLate;
        for (const e of work) {
          if (rem <= 0) break;
          const limit = Math.min(rules.lateMaxMinutesPerDay, Math.max(0, schedMap.get(e.shiftId as Id<"workSchedules">)?.lateThreshold || rules.lateMaxMinutesPerDay));
          if (limit <= 0) continue;
          const l = Math.min(limit, rem);
          await ctx.db.patch(e._id, { lateMinutes: l });
          rem -= l;
          lateD++;
        }
      }
      if (tOT > 0) {
        let rem = Math.round(tOT);
        let segmentOt = 0;
        for (let index = 0; index < sortedEntries.length; index++) {
          const e = sortedEntries[index];
          if (!isFullWorkToken(e.token)) {
            segmentOt = 0;
            continue;
          }
          if (rem <= 0) break;
          const schedule = e.shiftId ? schedMap.get(e.shiftId) : undefined;
          const minOt = Math.max(rules.minOvertimeMinutesPerDay, schedule?.overtimeThreshold ?? rules.minOvertimeMinutesPerDay);
          const group = snap.groupCode ? groupMap.get(snap.groupCode) : undefined;
          const baseMinutes = schedule ? parseTime(schedule.checkOutTime) - parseTime(schedule.checkInTime) : 480;
          if (group && baseMinutes >= group.maxHoursPerDay * 60) continue;
          if (segmentOt + minOt > rules.maxOvertimeMinutesBetweenRestDays) continue;
          const remainingWorkDays = sortedEntries.slice(index).filter((entry) => isFullWorkToken(entry.token)).length;
          const candidate = Math.max(minOt, Math.ceil(rem / Math.max(1, remainingWorkDays)));
          const o = Math.min(rem, Math.min(candidate, rules.maxOvertimeMinutesBetweenRestDays - segmentOt));
          if (o < minOt) continue;
          await ctx.db.patch(e._id, { overtimeMinutes: o });
          rem -= o;
          segmentOt += o;
          otD++;
        }
      }
    }
    return { lateDistributed: lateD, otDistributed: otD, processed: batch.length, total, hasMore };
  },
});

// ═══════ STEP 4: IN/OUT (batched) ═══════
export const generateInOutBatch = mutation({
  args: { monthId: v.id("months"), offset: v.number(), limit: v.number() },
  handler: async (ctx, args) => {
    const month = await ctx.db.get(args.monthId);
    if (!month) throw new Error("Tháng không tồn tại");
    if (month.status === "finalized") throw new Error("Tháng đã chốt, không thể sinh giờ lại");

    const schedules = await ctx.db.query("workSchedules").collect();
    const schedMap = new Map(schedules.map(s => [s._id, s]));
    const defaultSched = schedules.find(s => s.isDefault);
    const specialGroups = await ctx.db.query("specialGroups").collect();
    const groupMap = new Map(specialGroups.map(g => [g.code, g]));
    const { batch, hasMore, total } = await getActiveSnapshotWindow(ctx, args.monthId, args.offset, args.limit);
    let gen = 0;
    for (const snap of batch) {
      const entries = await ctx.db.query("attendanceDayEntries").withIndex("by_monthEmployee", (q) => q.eq("monthId", args.monthId).eq("employeeId", snap.employeeId)).collect();
      for (const entry of entries) {
        if (entry.isManualEdit) continue;
        const sched = entry.shiftId ? schedMap.get(entry.shiftId) : defaultSched;
        if (!sched) continue;
        if (isLeaveToken(entry.token)) { await ctx.db.patch(entry._id, { checkIn: "00:00", checkOut: "00:00" }); gen++; continue; }
        if (entry.token === "X/2") { await ctx.db.patch(entry._id, { checkIn: sched.checkInTime, checkOut: formatTime(parseTime(sched.checkInTime) + 240) }); gen++; continue; }
        let ci = parseTime(sched.checkInTime); let co = parseTime(sched.checkOutTime);
        if ((entry.lateMinutes ?? 0) > 0) ci += entry.lateMinutes!;
        if ((entry.overtimeMinutes ?? 0) > 0) { if (sched.overtimeCalculationMethod === "add_to_checkout") co += entry.overtimeMinutes!; else ci -= entry.overtimeMinutes!; }
        if (snap.groupCode) {
          const isExpired = snap.groupCodeEndDate ? Date.parse(snap.groupCodeEndDate) < Date.UTC(month.year, month.month - 1, entry.day) : false;
          const g = groupMap.get(snap.groupCode);
          if (!isExpired && g && co - ci > g.maxHoursPerDay * 60) co = ci + g.maxHoursPerDay * 60;
        }
        await ctx.db.patch(entry._id, { checkIn: formatTime(ci), checkOut: formatTime(co) }); gen++;
      }
    }
    return { generated: gen, processed: batch.length, total, hasMore };
  },
});

// ═══════ QUERIES ═══════
/** Load entries by department — REQUIRED to stay under 32000 read limit */
export const getEntries = query({
  args: { monthId: v.id("months"), departmentId: v.id("departments") },
  handler: async (ctx, args) => {
    const snapshots = await ctx.db.query("employeeMonthSnapshots")
      .withIndex("by_departmentMonthActive", (q) => q.eq("departmentId", args.departmentId).eq("monthId", args.monthId).eq("isActive", true))
      .collect();
    const dept = await ctx.db.get(args.departmentId);
    const deptName = dept?.name ?? "";

    const results = [];
    for (const snap of snapshots) {
      const emp = await ctx.db.get(snap.employeeId);
      if (!emp) continue;
      const entries = await ctx.db.query("attendanceDayEntries")
        .withIndex("by_monthEmployee", (q) => q.eq("monthId", args.monthId).eq("employeeId", emp._id))
        .collect();
      if (entries.length === 0) continue;
      results.push({
        employeeId: emp._id, employeeCode: emp.code, employeeName: emp.name, departmentName: deptName,
        days: entries.sort((a,b) => a.day - b.day).map(e => ({ _id: e._id, day: e.day, token: e.token, checkIn: e.checkIn, checkOut: e.checkOut, lateMinutes: e.lateMinutes, overtimeMinutes: e.overtimeMinutes, shiftType: e.shiftType, isManualEdit: e.isManualEdit })),
      });
    }
    results.sort((a,b) => a.employeeName.localeCompare(b.employeeName));
    return results;
  },
});

/** Load attendance entries by page; departmentId omitted means all employees */
export const getEntriesPage = query({
  args: {
    monthId: v.id("months"),
    departmentId: v.optional(v.id("departments")),
    page: v.number(),
    pageSize: v.number(),
  },
  handler: async (ctx, args) => {
    const pageSize = Math.max(20, Math.min(args.pageSize, 200));
    const page = Math.max(1, args.page);
    const readLimit = page * pageSize + 1;
    const snapshots = args.departmentId
      ? await ctx.db.query("employeeMonthSnapshots")
          .withIndex("by_departmentMonthActive", (q) => q.eq("departmentId", args.departmentId!).eq("monthId", args.monthId).eq("isActive", true))
          .take(readLimit)
      : await ctx.db.query("employeeMonthSnapshots")
          .withIndex("by_monthActive", (q) => q.eq("monthId", args.monthId).eq("isActive", true))
          .take(readLimit);
    const hasMore = snapshots.length > page * pageSize;
    const pageSnapshots = snapshots.slice((page - 1) * pageSize, page * pageSize);
    const items = [];

    for (const snap of pageSnapshots) {
      const emp = await ctx.db.get(snap.employeeId);
      if (!emp) continue;
      const department = await ctx.db.get(snap.departmentId);
      const entries = await ctx.db.query("attendanceDayEntries")
        .withIndex("by_monthEmployee", (q) => q.eq("monthId", args.monthId).eq("employeeId", emp._id))
        .collect();
      if (entries.length === 0) continue;
      items.push({
        employeeId: emp._id,
        employeeCode: emp.code,
        employeeName: emp.name,
        departmentName: department?.name ?? "",
        days: entries.sort((a,b) => a.day - b.day).map(e => ({ _id: e._id, day: e.day, token: e.token, checkIn: e.checkIn, checkOut: e.checkOut, lateMinutes: e.lateMinutes, overtimeMinutes: e.overtimeMinutes, shiftType: e.shiftType, isManualEdit: e.isManualEdit })),
      });
    }

    let hasAttendance = false;
    if (snapshots.length > 0 && items.length > 0) {
      hasAttendance = true;
    } else if (snapshots.length > 0) {
      const sample = await ctx.db.query("attendanceDayEntries")
        .withIndex("by_monthEmployee", (q) => q.eq("monthId", args.monthId).eq("employeeId", snapshots[0].employeeId))
        .first();
      hasAttendance = !!sample;
    }
    const visibleSnapshots = snapshots.slice(0, page * pageSize);
    const total = hasMore ? page * pageSize + 1 : snapshots.length;

    return {
      items,
      page,
      pageSize,
      total,
      totalPages: Math.max(page, page + (hasMore ? 1 : 0)),
      stats: {
        totalEmployees: total,
        totalWithOT: visibleSnapshots.filter(s => (s.overtimeHours ?? 0) > 0).length,
        totalWithLate: visibleSnapshots.filter(s => (s.lateMinutes ?? 0) > 0).length,
        totalWithPN: visibleSnapshots.filter(s => (s.phepNam ?? 0) > 0).length,
        hasAttendance,
      },
    };
  },
});

/** Stats from snapshots (fast, no read limit) */
export const getStats = query({
  args: { monthId: v.id("months") },
  handler: async (ctx, args) => {
    const snaps = await ctx.db.query("employeeMonthSnapshots")
      .withIndex("by_monthActive", (q) => q.eq("monthId", args.monthId).eq("isActive", true)).collect();
    // Check if attendance has been generated by sampling first employee
    let hasAttendance = false;
    if (snaps.length > 0) {
      const sample = await ctx.db.query("attendanceDayEntries")
        .withIndex("by_monthEmployee", (q) => q.eq("monthId", args.monthId).eq("employeeId", snaps[0].employeeId))
        .first();
      hasAttendance = !!sample;
    }
    // Single-pass count — tránh 3 lần .filter()
    let totalWithOT = 0, totalWithLate = 0, totalWithPN = 0;
    for (const s of snaps) {
      if ((s.overtimeHours ?? 0) > 0) totalWithOT++;
      if ((s.lateMinutes ?? 0) > 0) totalWithLate++;
      if ((s.phepNam ?? 0) > 0) totalWithPN++;
    }
    return {
      totalEmployees: snaps.length,
      totalWithOT,
      totalWithLate,
      totalWithPN,
      hasAttendance,
    };
  },
});

export const editEntry = mutation({
  args: { entryId: v.id("attendanceDayEntries"), token: v.optional(v.string()), checkIn: v.optional(v.string()), checkOut: v.optional(v.string()), reason: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const entry = await ctx.db.get(args.entryId); if (!entry) throw new Error("Entry không tồn tại");
    const patch: Record<string, unknown> = { isManualEdit: true, source: "manual" as const };
    if (args.token !== undefined) patch.token = args.token;
    if (args.checkIn !== undefined) patch.checkIn = args.checkIn;
    if (args.checkOut !== undefined) patch.checkOut = args.checkOut;
    await ctx.db.patch(args.entryId, patch);
    await ctx.db.insert("auditLogs", { monthId: entry.monthId, employeeId: entry.employeeId, day: entry.day, action: "manual_edit", fieldChanged: args.token !== undefined ? "token" : "checkIn/Out", oldValue: `${entry.token} ${entry.checkIn??""}-${entry.checkOut??""}`, newValue: `${args.token??entry.token} ${args.checkIn??entry.checkIn??""}-${args.checkOut??entry.checkOut??""}`, changedAt: Date.now(), reason: args.reason });
  },
});

export const setEntryLock = mutation({
  args: { entryId: v.id("attendanceDayEntries"), locked: v.boolean(), reason: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const entry = await ctx.db.get(args.entryId);
    if (!entry) throw new Error("Entry không tồn tại");
    await ctx.db.patch(args.entryId, {
      isManualEdit: args.locked,
      source: args.locked ? "manual" : "allocated",
    });
    await ctx.db.insert("auditLogs", {
      monthId: entry.monthId,
      employeeId: entry.employeeId,
      day: entry.day,
      action: args.locked ? "lock_entry" : "unlock_entry",
      fieldChanged: "isManualEdit",
      oldValue: String(entry.isManualEdit),
      newValue: String(args.locked),
      changedAt: Date.now(),
      reason: args.reason,
    });
  },
});

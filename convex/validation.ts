import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";

// ═══════════════════════════════════════
// 13 RULE CHECKERS
// ═══════════════════════════════════════

const WORK_TOKENS = new Set(["X", "X/2", "LL", "LN"]);
const FULL_WORK_TOKENS = new Set(["X", "LL", "LN"]);
const LEAVE_TOKENS = new Set(["P", "PN", "LP", "Ô", "TS", "DS", "O", "NL", "L", "H", "B", "OF"]);
const DEFAULT_VALID_TOKENS = new Set([...WORK_TOKENS, ...LEAVE_TOKENS, ""]);

function getRules(month: { settings?: any }) {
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
  };
}

function isWorkToken(token: string) {
  return WORK_TOKENS.has(token);
}

function isFullWorkToken(token: string) {
  return FULL_WORK_TOKENS.has(token);
}

function parseTime(value?: string) {
  if (!value || value === "00:00") return undefined;
  const [h, m] = value.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return undefined;
  return h * 60 + m;
}

function workdayValue(token: string) {
  if (token === "X/2") return 0.5;
  return isFullWorkToken(token) ? 1 : 0;
}

function normalizeWindow(offset?: number, limit?: number) {
  return {
    offset: Math.max(0, Math.floor(offset ?? 0)),
    limit: Math.max(1, Math.min(Math.floor(limit ?? 50), 50)),
  };
}

const VALIDATION_LOCK_TTL_MS = 10 * 60 * 1000;

function assertValidationRun(month: any, runId?: string) {
  if (!runId) return;
  const lock = month.settings?.validationLock;
  if (!lock || lock.runId !== runId) {
    throw new Error("Phiên kiểm tra đã hết hạn hoặc bị phiên khác thay thế");
  }
}

export const startValidationRun = mutation({
  args: { monthId: v.id("months"), runId: v.string() },
  handler: async (ctx, args) => {
    const month = await ctx.db.get(args.monthId);
    if (!month) throw new Error("Tháng không tồn tại");
    const now = Date.now();
    const lock = month.settings?.validationLock;
    if (lock?.runId && lock.runId !== args.runId && now - Number(lock.startedAt ?? 0) < VALIDATION_LOCK_TTL_MS) {
      throw new Error("Tháng này đang được kiểm tra ở phiên khác");
    }
    await ctx.db.patch(args.monthId, {
      settings: {
        ...month.settings,
        validationLock: { runId: args.runId, startedAt: now },
      },
    });
    return { runId: args.runId };
  },
});

export const releaseValidationRun = mutation({
  args: { monthId: v.id("months"), runId: v.string() },
  handler: async (ctx, args) => {
    const month = await ctx.db.get(args.monthId);
    if (!month) return { released: false };
    if (month.settings?.validationLock?.runId !== args.runId) return { released: false };
    const settings = { ...month.settings };
    delete settings.validationLock;
    await ctx.db.patch(args.monthId, { settings });
    return { released: true };
  },
});

export const clearValidationViolationsBatch = mutation({
  args: { monthId: v.id("months"), runId: v.string(), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const month = await ctx.db.get(args.monthId);
    if (!month) throw new Error("Tháng không tồn tại");
    assertValidationRun(month, args.runId);
    const limit = Math.max(1, Math.min(Math.floor(args.limit ?? 1000), 5000));
    const old = await ctx.db.query("violations")
      .withIndex("by_monthId", (q) => q.eq("monthId", args.monthId))
      .take(limit);
    for (const v of old) await ctx.db.delete(v._id);
    return { processed: old.length, hasMore: old.length === limit };
  },
});

export const runAllChecks = mutation({
  args: {
    monthId: v.id("months"),
    offset: v.optional(v.number()),
    limit: v.optional(v.number()),
    reset: v.optional(v.boolean()),
    runId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const month = await ctx.db.get(args.monthId);
    if (!month) throw new Error("Tháng không tồn tại");
    assertValidationRun(month, args.runId);
    const rules = getRules(month);
    const { offset, limit } = normalizeWindow(args.offset, args.limit);

    if (args.reset) {
      const old = await ctx.db.query("violations")
        .withIndex("by_monthId", (q) => q.eq("monthId", args.monthId))
        .take(5000);
      for (const v of old) await ctx.db.delete(v._id);
    }

    const snapshotWindow = await ctx.db.query("employeeMonthSnapshots")
      .withIndex("by_monthActive", (q) => q.eq("monthId", args.monthId).eq("isActive", true))
      .take(offset + limit + 1);
    const snapshots = snapshotWindow.slice(offset, offset + limit);
    const hasMore = snapshotWindow.length > offset + limit;
    const total = hasMore ? offset + limit + 1 : offset + snapshots.length;
    const [allEmps, entriesByEmployee] = await Promise.all([
      Promise.all(snapshots.map((snapshot) => ctx.db.get(snapshot.employeeId))),
      Promise.all(snapshots.map((snapshot) => ctx.db.query("attendanceDayEntries")
        .withIndex("by_monthEmployee", (q) => q.eq("monthId", args.monthId).eq("employeeId", snapshot.employeeId))
        .collect())),
    ]);
    const entries = entriesByEmployee.flat();
    const settings = month.settings?.snapshots;
    const schedules = settings?.workSchedules ?? (await ctx.db.query("workSchedules").collect());
    const leaveTypes = settings?.leaveTypes ?? (await ctx.db.query("leaveTypes").collect());
    const specialGroups = settings?.specialGroups ?? (await ctx.db.query("specialGroups").collect());
    const fallbackDepartments = settings?.departments ? [] : await Promise.all(
      [...new Set(snapshots.map((snapshot) => snapshot.departmentId))].map((id) => ctx.db.get(id))
    );
    const deptMap = new Map<string, any>((settings?.departments ?? fallbackDepartments.filter(Boolean)).map((d: any) => [String(d.id ?? d._id), d]));
    const empMap = new Map(allEmps.filter(Boolean).map(e => [String(e!._id), e!]));
    const snapMap = new Map(snapshots.map(s => [String(s.employeeId), s]));
    const scheduleMap = new Map<string, any>(schedules.map((s: any) => [String(s.id ?? s._id), s]));
    const groupMap = new Map<string, any>(specialGroups.map((g: any) => [g.code, g]));
    const validTokens = new Set(leaveTypes.map((type: any) => type.code));
    for (const token of DEFAULT_VALID_TOKENS) validTokens.add(token);

    // Group entries by employee
    const byEmp = new Map<string, typeof entries>();
    for (const e of entries) {
      const key = String(e.employeeId);
      if (!byEmp.has(key)) byEmp.set(key, []);
      byEmp.get(key)!.push(e);
    }

    let totalViolations = 0;

    async function insertViolation(input: {
      employeeId?: Id<"employees">;
      ruleCode: string;
      day?: number;
      scope: string;
      severity: "error" | "warning" | "info";
      message: string;
      fixTarget?: string;
    }) {
      await ctx.db.insert("violations", {
        monthId: args.monthId,
        employeeId: input.employeeId,
        ruleCode: input.ruleCode,
        day: input.day,
        scope: input.scope,
        severity: input.severity,
        message: input.message,
        fixTarget: input.fixTarget,
        runId: args.runId,
        status: "open",
      });
      totalViolations++;
    }

    for (const [empId, empEntries] of byEmp) {
      const emp = empMap.get(empId);
      if (!emp) continue;
      const snap = snapMap.get(empId);
      const sorted = empEntries.sort((a, b) => a.day - b.day);

      // RULE 01: Phòng ban/NV không hợp lệ
      const snapDept = snap?.departmentId;
      const dept = snapDept ? deptMap.get(String(snapDept)) : undefined;
      if (!snapDept || !dept || !dept.isActive) {
        await insertViolation({
          employeeId: emp._id,
          ruleCode: "RULE_01", scope: "employee", severity: "error",
          message: `${emp.code} ${emp.name}: Phòng ban không hợp lệ hoặc đã vô hiệu hóa`,
          fixTarget: "snapshot.departmentId",
        });
      }

      // RULE 02: quá số ngày làm liên tiếp theo cấu hình tháng
      let streak = 0;
      for (const e of sorted) {
        if (isWorkToken(e.token)) {
          streak++;
          if (streak > rules.maxConsecutiveWorkdays) {
            await insertViolation({
              employeeId: emp._id, day: e.day,
              ruleCode: "RULE_02", scope: "employee", severity: "error",
              message: `${emp.code}: ${streak} ngày làm liên tiếp (>${rules.maxConsecutiveWorkdays}) tại ngày ${e.day}`,
              fixTarget: `day.${e.day}.token`,
            });
          }
        } else { streak = 0; }
      }

      // RULE 03: Khoảng cách nghỉ liên tháng
      if (snap?.lastDayOffPrevMonth) {
        const prevYm = month.month === 1 ? { year: month.year - 1, month: 12 } : { year: month.year, month: month.month - 1 };
        const prevDays = new Date(prevYm.year, prevYm.month, 0).getDate();
        const firstRestDay = sorted.find(e => !isWorkToken(e.token))?.day ?? month.daysInMonth + 1;
        const gap = (prevDays - snap.lastDayOffPrevMonth) + firstRestDay - 1;
        if (gap > rules.maxCrossMonthRestGapDays) {
          await insertViolation({
            employeeId: emp._id,
            ruleCode: "RULE_03", scope: "employee", severity: "warning",
            message: `${emp.code}: Khoảng cách nghỉ liên tháng = ${gap} ngày (>${rules.maxCrossMonthRestGapDays})`,
            fixTarget: "day.1.token",
          });
        }
      }

      // RULE 05: PN sai vị trí hoặc lệch số lượng
      const pnCount = sorted.filter((e) => e.token === "PN").length;
      if (snap?.phepNam !== undefined && Math.abs(pnCount - snap.phepNam) > 0.01) {
        await insertViolation({
          employeeId: emp._id,
          ruleCode: "RULE_05", scope: "employee", severity: "warning",
          message: `${emp.code}: PN thực tế ${pnCount} ngày ≠ phép năm nhập ${snap.phepNam}`,
          fixTarget: "day.PN",
        });
      }
      for (let i = 0; i < sorted.length; i++) {
        const e = sorted[i];
        if (e.token !== "PN") continue;
        const next = sorted[i + 1];
        const nextIsRest = next ? !isWorkToken(next.token) : false;
        if ((e.checkIn && e.checkIn !== "00:00") || nextIsRest) {
          await insertViolation({
            employeeId: emp._id, day: e.day,
            ruleCode: "RULE_05", scope: "employee", severity: "warning",
            message: `${emp.code}: PN ngày ${e.day} chưa nằm ở cuối kỳ nghỉ`,
            fixTarget: `day.${e.day}.token`,
          });
        }
      }

      // RULE 07: Trễ vượt 9 phút/ngày
      for (const e of sorted) {
        const schedule = e.shiftId ? scheduleMap.get(String(e.shiftId)) : undefined;
        const limit = Math.min(rules.lateMaxMinutesPerDay, schedule?.lateThreshold && schedule.lateThreshold > 0 ? schedule.lateThreshold : rules.lateMaxMinutesPerDay);
        if ((e.lateMinutes ?? 0) > limit) {
          await insertViolation({
            employeeId: emp._id, day: e.day,
            ruleCode: "RULE_07", scope: "employee", severity: "warning",
            message: `${emp.code}: Trễ ${e.lateMinutes}p ngày ${e.day} (>${limit}p)`,
            fixTarget: `day.${e.day}.lateMinutes`,
          });
        }
      }

      // RULE 08: OT < threshold hoặc OT giữa 2 ngày nghỉ tour > 12h
      let tourOt = 0;
      for (const e of sorted) {
        if (!isWorkToken(e.token)) {
          if (tourOt > rules.maxOvertimeMinutesBetweenRestDays) {
            await insertViolation({
              employeeId: emp._id, day: e.day,
              ruleCode: "RULE_08", scope: "employee", severity: "warning",
              message: `${emp.code}: Tổng OT giữa hai ngày nghỉ = ${tourOt}p (>${rules.maxOvertimeMinutesBetweenRestDays}p)`,
              fixTarget: `day.${e.day}.overtimeMinutes`,
            });
          }
          tourOt = 0;
          continue;
        }
        const ot = e.overtimeMinutes ?? 0;
        tourOt += ot;
        const schedule = e.shiftId ? scheduleMap.get(String(e.shiftId)) : undefined;
        const minOt = Math.max(rules.minOvertimeMinutesPerDay, schedule?.overtimeThreshold && schedule.overtimeThreshold > 0 ? schedule.overtimeThreshold : rules.minOvertimeMinutesPerDay);
        if (ot > 0 && ot < minOt) {
          await insertViolation({
            employeeId: emp._id, day: e.day,
            ruleCode: "RULE_08", scope: "employee", severity: "warning",
            message: `${emp.code}: OT ${ot}p ngày ${e.day} (<${minOt}p)`,
            fixTarget: `day.${e.day}.overtimeMinutes`,
          });
        }
      }
      if (tourOt > rules.maxOvertimeMinutesBetweenRestDays) {
        await insertViolation({
          employeeId: emp._id,
          ruleCode: "RULE_08", scope: "employee", severity: "warning",
          message: `${emp.code}: Tổng OT cuối chuỗi làm = ${tourOt}p (>${rules.maxOvertimeMinutesBetweenRestDays}p)`,
          fixTarget: "employee.overtimeMinutes",
        });
      }

      // RULE 10: Nhóm đặc thù > 7h
      if (snap?.groupCode) {
        const group = groupMap.get(snap.groupCode);
        const limit = (group?.maxHoursPerDay ?? rules.specialGroupMaxHoursPerDayDefault) * 60;
        for (const e of sorted) {
          const isExpired = snap.groupCodeEndDate ? Date.parse(snap.groupCodeEndDate) < Date.UTC(month.year, month.month - 1, e.day) : false;
          const ci = parseTime(e.checkIn);
          const co = parseTime(e.checkOut);
          if (!isExpired && ci !== undefined && co !== undefined) {
            const workMins = co >= ci ? co - ci : co + 1440 - ci;
            if (workMins > limit) {
              await insertViolation({
                employeeId: emp._id, day: e.day,
                ruleCode: "RULE_10", scope: "employee", severity: "error",
                message: `${emp.code} (${snap.groupCode}): ${Math.floor(workMins/60)}h${workMins%60}p ngày ${e.day} (> ${limit / 60}h)`,
                fixTarget: `day.${e.day}.checkOut`,
              });
            }
          }
        }
      }

      // RULE 11: Giờ In/Out không hợp lệ
      for (const e of sorted) {
        const ci = parseTime(e.checkIn);
        const co = parseTime(e.checkOut);
        const schedule = e.shiftId ? scheduleMap.get(String(e.shiftId)) : undefined;
        if (isWorkToken(e.token) && (ci === undefined || co === undefined)) {
          await insertViolation({
            employeeId: emp._id, day: e.day,
            ruleCode: "RULE_11", scope: "employee", severity: "error",
            message: `${emp.code}: Thiếu giờ vào/ra ngày làm ${e.day}`,
            fixTarget: `day.${e.day}`,
          });
          continue;
        }
        if (ci !== undefined && co !== undefined) {
          const duration = co >= ci ? co - ci : co + 1440 - ci;
          if (duration <= 0) {
            await insertViolation({
              employeeId: emp._id, day: e.day,
              ruleCode: "RULE_11", scope: "employee", severity: "error",
              message: `${emp.code}: In(${e.checkIn}) >= Out(${e.checkOut}) ngày ${e.day}`,
              fixTarget: `day.${e.day}`,
            });
          }
          if (schedule && isWorkToken(e.token)) {
            const inStd = parseTime(schedule.checkInTime) ?? ci;
            const outStd = parseTime(schedule.checkOutTime) ?? co;
            const lower = inStd - 120 - (e.overtimeMinutes ?? 0);
            const upper = outStd + 120 + (e.overtimeMinutes ?? 0);
            if (ci < lower || co > upper) {
              await insertViolation({
                employeeId: emp._id, day: e.day,
                ruleCode: "RULE_11", scope: "employee", severity: "warning",
                message: `${emp.code}: Giờ ${e.checkIn}-${e.checkOut} nằm ngoài khung hợp lý ngày ${e.day}`,
                fixTarget: `day.${e.day}`,
              });
            }
          }
        }
      }

      // RULE 12: Token không hợp lệ
      for (const e of sorted) {
        if (!validTokens.has(e.token)) {
          await insertViolation({
            employeeId: emp._id, day: e.day,
            ruleCode: "RULE_12", scope: "employee", severity: "error",
            message: `${emp.code}: Token "${e.token}" không hợp lệ ngày ${e.day}`,
            fixTarget: `day.${e.day}.token`,
          });
        }
      }

      // RULE 13: Tổng ngày công không khớp
      if (snap) {
        const totalWork = sorted.reduce((sum, e) => sum + workdayValue(e.token), 0);
        const totalLate = sorted.reduce((sum, e) => sum + (e.lateMinutes ?? 0), 0);
        const totalOtHours = sorted.reduce((sum, e) => sum + (e.overtimeMinutes ?? 0), 0) / 60;
        const expected = snap.workdays ?? 0;
        if (expected > 0 && Math.abs(totalWork - expected) > 0.01) {
          await insertViolation({
            employeeId: emp._id,
            ruleCode: "RULE_13", scope: "employee", severity: "warning",
            message: `${emp.code}: Ngày công thực tế ${totalWork} ≠ expected ${expected}`,
            fixTarget: "snapshot.workdays",
          });
        }
        if (Math.abs(totalLate - (snap.lateMinutes ?? 0)) > 0.01) {
          await insertViolation({
            employeeId: emp._id,
            ruleCode: "RULE_13", scope: "employee", severity: "warning",
            message: `${emp.code}: Tổng trễ chi tiết ${totalLate}p ≠ import ${snap.lateMinutes ?? 0}p`,
            fixTarget: "snapshot.lateMinutes",
          });
        }
        if (Math.abs(totalOtHours - (snap.overtimeHours ?? 0)) > 0.01) {
          await insertViolation({
            employeeId: emp._id,
            ruleCode: "RULE_13", scope: "employee", severity: "warning",
            message: `${emp.code}: Tổng OT chi tiết ${totalOtHours.toFixed(2)}h ≠ import ${snap.overtimeHours ?? 0}h`,
            fixTarget: "snapshot.overtimeHours",
          });
        }
      }
    }

    if (offset === 0 && !hasMore && args.limit === undefined) {
    // RULE 04: Phân bổ nghỉ không đều (department level)
    const byDeptEntries = new Map<string, Map<string, number>>();
    for (const [empId, empEntries] of byEmp) {
      const snap = snapMap.get(empId);
      if (!snap?.departmentId) continue;
      const dept = deptMap.get(String(snap.departmentId));
      if (dept?.name && rules.protectedDepartmentNames.includes(dept.name)) continue;
      const dKey = String(snap.departmentId);
      if (!byDeptEntries.has(dKey)) byDeptEntries.set(dKey, new Map());
      const restCount = empEntries.filter(e => !isWorkToken(e.token)).length;
      byDeptEntries.get(dKey)!.set(empId, restCount);
    }
    for (const [deptId, empRests] of byDeptEntries) {
      const vals = [...empRests.values()];
      if (vals.length < 2) continue;
      const min = Math.min(...vals);
      const max = Math.max(...vals);
      if (max - min > rules.restBalanceMaxDifference) {
        const dept = deptMap.get(deptId);
        await insertViolation({
          ruleCode: "RULE_04", scope: "department", severity: "warning",
          message: `${dept?.name}: Chênh lệch nghỉ ${max - min} ngày (${min}-${max})`,
          fixTarget: "department.allocation",
        });
      }
    }

    // RULE 06: Chia ca không cân bằng theo từng ngày/phòng ban
    for (const day of Array.from({ length: month.daysInMonth }, (_, i) => i + 1)) {
      const byDeptShift = new Map<string, Record<string, number>>();
      for (const entry of entries.filter((e) => e.day === day && isWorkToken(e.token))) {
        const snap = snapMap.get(String(entry.employeeId));
        if (!snap) continue;
        const deptKey = String(snap.departmentId);
        if (!byDeptShift.has(deptKey)) byDeptShift.set(deptKey, {});
        const bucket = byDeptShift.get(deptKey)!;
        const shift = entry.shiftType ?? "default";
        bucket[shift] = (bucket[shift] ?? 0) + 1;
      }
      for (const [deptId, counts] of byDeptShift) {
        const values = Object.values(counts);
        if (values.length < 2) continue;
        const min = Math.min(...values);
        const max = Math.max(...values);
        if (max - min > rules.shiftBalanceMaxDifference) {
          const dept = deptMap.get(deptId);
          await insertViolation({
          ruleCode: "RULE_06", scope: "department", severity: "info",
            day,
            message: `${dept?.name}: Chia ca ngày ${day} lệch ${max - min} NV`,
            fixTarget: `department.shift_balance.day.${day}`,
          });
        }
      }
    }

    // RULE 09: OT không đều trong PB theo từng ngày
    for (const day of Array.from({ length: month.daysInMonth }, (_, i) => i + 1)) {
      const byDeptOt = new Map<string, number[]>();
      for (const entry of entries.filter((e) => e.day === day && isWorkToken(e.token))) {
        const snap = snapMap.get(String(entry.employeeId));
        if (!snap) continue;
        const deptKey = String(snap.departmentId);
        if (!byDeptOt.has(deptKey)) byDeptOt.set(deptKey, []);
        byDeptOt.get(deptKey)!.push(entry.overtimeMinutes ?? 0);
      }
      for (const [deptId, otValues] of byDeptOt) {
        const withOt = otValues.filter((value) => value > 0);
        if (withOt.length < 2) continue;
        const min = Math.min(...withOt);
        const max = Math.max(...withOt);
        if (max - min > rules.sameDepartmentDailyOtMaxDifferenceMinutes) {
          const dept = deptMap.get(deptId);
          await insertViolation({
            ruleCode: "RULE_09", scope: "department", severity: "info",
            day,
            message: `${dept?.name}: OT ngày ${day} lệch ${max - min}p (${min}-${max})`,
            fixTarget: `department.ot_balance.day.${day}`,
          });
        }
      }
    }

    }

    if (!hasMore) {
      await ctx.db.insert("auditLogs", {
        monthId: args.monthId,
        action: "run_validation",
        changedAt: Date.now(),
        newValue: `${totalViolations} violations found in final batch`,
      });
    }

    return { totalViolations, processed: snapshots.length, total, hasMore };
  },
});

export const runRestBalanceCheck = mutation({
  args: { monthId: v.id("months"), departmentId: v.id("departments"), runId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const month = await ctx.db.get(args.monthId);
    if (!month) throw new Error("Tháng không tồn tại");
    assertValidationRun(month, args.runId);
    const rules = getRules(month);
    const dept = month.settings?.snapshots?.departments?.find((d: any) => String(d.id) === String(args.departmentId)) ?? await ctx.db.get(args.departmentId);
    if (!dept || rules.protectedDepartmentNames.includes(dept.name)) return { processed: 0, totalViolations: 0 };

    const snapshots = await ctx.db.query("employeeMonthSnapshots")
      .withIndex("by_departmentMonthActive", (q) => q.eq("departmentId", args.departmentId).eq("monthId", args.monthId).eq("isActive", true))
      .collect();
    const restCounts = new Map<string, number>();
    for (const snap of snapshots) {
      const entries = await ctx.db.query("attendanceDayEntries")
        .withIndex("by_monthEmployee", (q) => q.eq("monthId", args.monthId).eq("employeeId", snap.employeeId))
        .collect();
      restCounts.set(String(snap.employeeId), entries.filter((entry) => !isWorkToken(entry.token)).length);
    }
    const vals = [...restCounts.values()];
    if (vals.length < 2) return { processed: snapshots.length, totalViolations: 0 };
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    if (max - min <= rules.restBalanceMaxDifference) return { processed: snapshots.length, totalViolations: 0 };
    await ctx.db.insert("violations", {
      monthId: args.monthId,
      ruleCode: "RULE_04",
      scope: "department",
      severity: "warning",
      message: `${dept.name}: Chênh lệch nghỉ ${max - min} ngày (${min}-${max})`,
      fixTarget: "department.allocation",
      runId: args.runId,
      status: "open",
    });
    return { processed: snapshots.length, totalViolations: 1 };
  },
});

export const runDailyDepartmentChecks = mutation({
  args: { monthId: v.id("months"), day: v.number(), runId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const month = await ctx.db.get(args.monthId);
    if (!month) throw new Error("Tháng không tồn tại");
    assertValidationRun(month, args.runId);
    const rules = getRules(month);
    const deptMap = new Map<string, any>((month.settings?.snapshots?.departments ?? []).map((d: any) => [String(d.id), d]));
    const entries = await ctx.db.query("attendanceDayEntries")
      .withIndex("by_monthDay", (q) => q.eq("monthId", args.monthId).eq("day", args.day))
      .collect();
    const byDeptShift = new Map<string, Record<string, number>>();
    const byDeptOt = new Map<string, number[]>();

    for (const entry of entries) {
      if (!isWorkToken(entry.token)) continue;
      const snap = await ctx.db.query("employeeMonthSnapshots")
        .withIndex("by_monthEmployee", (q) => q.eq("monthId", args.monthId).eq("employeeId", entry.employeeId))
        .first();
      if (!snap) continue;
      const deptKey = String(snap.departmentId);
      if (!byDeptShift.has(deptKey)) byDeptShift.set(deptKey, {});
      const shiftBucket = byDeptShift.get(deptKey)!;
      const shift = entry.shiftType ?? "default";
      shiftBucket[shift] = (shiftBucket[shift] ?? 0) + 1;
      if (!byDeptOt.has(deptKey)) byDeptOt.set(deptKey, []);
      byDeptOt.get(deptKey)!.push(entry.overtimeMinutes ?? 0);
    }

    let totalViolations = 0;
    for (const [deptId, counts] of byDeptShift) {
      const values = Object.values(counts);
      if (values.length < 2) continue;
      const min = Math.min(...values);
      const max = Math.max(...values);
      if (max - min > rules.shiftBalanceMaxDifference) {
        const dept = deptMap.get(deptId) ?? await ctx.db.get(deptId as Id<"departments">);
        await ctx.db.insert("violations", {
          monthId: args.monthId,
          ruleCode: "RULE_06",
          scope: "department",
          severity: "info",
          day: args.day,
          message: `${dept?.name}: Chia ca ngày ${args.day} lệch ${max - min} NV`,
          fixTarget: `department.shift_balance.day.${args.day}`,
          runId: args.runId,
          status: "open",
        });
        totalViolations++;
      }
    }
    for (const [deptId, otValues] of byDeptOt) {
      const withOt = otValues.filter((value) => value > 0);
      if (withOt.length < 2) continue;
      const min = Math.min(...withOt);
      const max = Math.max(...withOt);
      if (max - min > rules.sameDepartmentDailyOtMaxDifferenceMinutes) {
        const dept = deptMap.get(deptId) ?? await ctx.db.get(deptId as Id<"departments">);
        await ctx.db.insert("violations", {
          monthId: args.monthId,
          ruleCode: "RULE_09",
          scope: "department",
          severity: "info",
          day: args.day,
          message: `${dept?.name}: OT ngày ${args.day} lệch ${max - min}p (${min}-${max})`,
          fixTarget: `department.ot_balance.day.${args.day}`,
          runId: args.runId,
          status: "open",
        });
        totalViolations++;
      }
    }
    return { processed: entries.length, totalViolations };
  },
});

// ═══════════════════════════════════════
// QUERIES
// ═══════════════════════════════════════

export const getViolationsWithStats = query({
  args: { monthId: v.id("months") },
  handler: async (ctx, args) => {
    const violations = await ctx.db.query("violations")
      .withIndex("by_monthId", (q) => q.eq("monthId", args.monthId))
      .collect();
    // Single-pass stats — tránh 3 lần .filter() lặp lại
    const byRule: Record<string, number> = {};
    const bySeverity: Record<string, number> = {};
    let open = 0;
    for (const v of violations) {
      byRule[v.ruleCode] = (byRule[v.ruleCode] ?? 0) + 1;
      bySeverity[v.severity] = (bySeverity[v.severity] ?? 0) + 1;
      if (v.status === "open") open++;
    }
    return {
      violations,
      stats: { total: violations.length, open, byRule, bySeverity },
    };
  },
});

export const listFinalizationResults = query({
  args: { monthId: v.id("months") },
  handler: async (ctx, args) => {
    const results = await ctx.db.query("finalizationResults")
      .withIndex("by_monthId", (q) => q.eq("monthId", args.monthId))
      .collect();
    return results.sort((a, b) => b.createdAt - a.createdAt);
  },
});

export const updateFinalizationResult = mutation({
  args: {
    id: v.id("finalizationResults"),
    name: v.optional(v.string()),
    profile: v.optional(v.string()),
    status: v.optional(v.union(v.literal("saved"), v.literal("selected"))),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Kết quả chốt không tồn tại");
    const patch: { name?: string; profile?: string; status?: "saved" | "selected" } = {};
    if (args.name !== undefined) patch.name = args.name.trim() || existing.name;
    if (args.profile !== undefined) patch.profile = args.profile;
    if (args.status !== undefined) patch.status = args.status;
    await ctx.db.patch(args.id, patch);
    if (args.status === "selected") {
      await ctx.db.insert("auditLogs", {
        monthId: existing.monthId,
        action: "select_finalization_result",
        changedAt: Date.now(),
        newValue: String(args.id),
      });
    }
    return { ok: true };
  },
});

export const deleteFinalizationResult = mutation({
  args: { id: v.id("finalizationResults"), confirmText: v.string() },
  handler: async (ctx, args) => {
    if (args.confirmText !== "XOA") throw new Error("Cần xác nhận bằng chữ XOA");
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Kết quả chốt không tồn tại");
    await ctx.db.delete(args.id);
    await ctx.db.insert("auditLogs", {
      monthId: existing.monthId,
      action: "delete_finalization_result",
      changedAt: Date.now(),
      oldValue: existing.name,
    });
    return { ok: true };
  },
});

// ═══════════════════════════════════════
// FINALIZE
// ═══════════════════════════════════════

export const finalizeMonth = mutation({
  args: {
    monthId: v.id("months"),
    name: v.optional(v.string()),
    profile: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const month = await ctx.db.get(args.monthId);
    if (!month) throw new Error("Tháng không tồn tại");

    const violations = await ctx.db.query("violations")
      .withIndex("by_monthId", (q) => q.eq("monthId", args.monthId))
      .collect();
    // Single-pass count — tránh 4 lần .filter() trên toàn bộ array
    let openCount = 0, errorCount = 0, warningCount = 0, infoCount = 0;
    for (const v of violations) {
      if (v.status !== "open") continue;
      openCount++;
      if (v.severity === "error") errorCount++;
      else if (v.severity === "warning") warningCount++;
      else if (v.severity === "info") infoCount++;
    }
    const createdAt = Date.now();
    const name = args.name ?? `Kết quả chốt ${new Date(createdAt).toLocaleString("vi-VN")}`;

    const resultId = await ctx.db.insert("finalizationResults", {
      monthId: args.monthId,
      name,
      profile: args.profile,
      createdAt,
      violationTotal: violations.length,
      openCount,
      errorCount,
      warningCount,
      infoCount,
      status: "saved",
    });

    await ctx.db.patch(args.monthId, {
      settings: {
        ...month.settings,
        lastFinalizationResultId: resultId,
        lastFinalizedAt: createdAt,
      },
    });

    await ctx.db.insert("auditLogs", {
      monthId: args.monthId,
      action: "finalize",
      changedAt: Date.now(),
      newValue: `result=${resultId}; errors=${errorCount}; warnings=${warningCount}; info=${infoCount}; open=${openCount}`,
    });

    return { status: "saved", resultId, name, openCount, errorCount, warningCount, infoCount };
  },
});

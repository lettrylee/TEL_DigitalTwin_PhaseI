import {
  BoothSpatial,
  DataSnapshot,
  ProductionTask,
  LaborRecord,
  LaborBenchmark,
  ResourceActivity,
  InterruptionEvent,
  UnifiedIncident,
  DefectDetail,
  WorkerProfile,
  TaskSkillRequirement,
  WorkerDiagnosisResult,
  SkillComparisonRow,
  CertComparisonRow,
  ZoneInfo
} from '../domain/types';
import { getTokyoDateKey, isSameTokyoDate, isValidSnapshotTimestamp, safeDiffMinutes } from '../domain/time';

function getTokyoDayStartMs(snapshotTimeJst?: string): number | null {
  const dayKey = getTokyoDateKey(snapshotTimeJst);
  if (!dayKey) return null;
  const ms = Date.parse(`${dayKey}T00:00:00+09:00`);
  return Number.isFinite(ms) ? ms : null;
}

function isDateRangeCoveringDay(
  startIso: string | undefined,
  endIso: string | undefined,
  dayKey: string
): boolean {
  const sKey = getTokyoDateKey(startIso);
  const eKey = getTokyoDateKey(endIso);
  if (sKey && eKey) return sKey <= dayKey && dayKey <= eKey;
  if (sKey) return sKey === dayKey;
  if (eKey) return eKey === dayKey;
  return false;
}

/** Whether a task belongs to the Asia/Tokyo natural day of snapshotTimeJst */
export function isTaskInTokyoDay(task: ProductionTask, snapshotTimeJst?: string): boolean {
  if (!snapshotTimeJst) return true;
  const todayKey = getTokyoDateKey(snapshotTimeJst);
  if (!todayKey) return true;
  if (isDateRangeCoveringDay(task.plannedStart, task.plannedEnd, todayKey)) return true;
  if (isDateRangeCoveringDay(task.actualStart, task.actualEnd, todayKey)) return true;
  if (task.status === 'IN_PROGRESS' || task.status === 'INTERRUPTED') {
    const startKey = getTokyoDateKey(task.actualStart || task.plannedStart);
    if (!startKey || startKey <= todayKey) return true;
  }
  return false;
}

/** Helper: Calculate interval union duration in minutes */
export function calculateIntervalUnionMinutes(intervals: [number, number][]): number {
  if (intervals.length === 0) return 0;
  // Sort intervals by start time
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  let current = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    const next = sorted[i];
    if (next[0] <= current[1]) {
      // Overlap or contiguous
      current = [current[0], Math.max(current[1], next[1])];
    } else {
      merged.push(current);
      current = next;
    }
  }
  merged.push(current);

  return merged.reduce((sum, [start, end]) => sum + (end - start), 0);
}

/** Helper: parse ISO date difference in hours */
export function diffHours(startIso: string, endIso: string): number {
  const ms = new Date(endIso).getTime() - new Date(startIso).getTime();
  return ms / (1000 * 60 * 60);
}

/** Helper: parse ISO date difference in minutes */
export function diffMinutes(startIso: string, endIso: string): number {
  const ms = new Date(endIso).getTime() - new Date(startIso).getTime();
  return ms / (1000 * 60);
}

/** K01: 作业进度 (有效任务完成率) */
export interface K01Result {
  totalValidTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  interruptedTasks: number;
  notStartedTasks: number;
  cancelledTasks: number;
  completionRate: number | null; // null if no valid tasks
  validTasks: ProductionTask[];
  cancelledTaskList: ProductionTask[];
}

export function calculateK01(tasks: ProductionTask[], snapshotTimeJst?: string): K01Result {
  const dedupMap = new Map<string, ProductionTask>();
  for (const t of tasks) {
    if (isTaskInTokyoDay(t, snapshotTimeJst)) {
      dedupMap.set(t.taskId, t);
    }
  }
  const scopedTasks = Array.from(dedupMap.values());
  const validTasks = scopedTasks.filter(t => !t.isCancelled && t.status !== 'CANCELLED');
  const cancelledTaskList = scopedTasks.filter(t => t.isCancelled || t.status === 'CANCELLED');
  const completed = validTasks.filter(t => t.status === 'COMPLETED').length;
  const inProgress = validTasks.filter(t => t.status === 'IN_PROGRESS').length;
  const interrupted = validTasks.filter(t => t.status === 'INTERRUPTED').length;
  const notStarted = validTasks.filter(t => t.status === 'NOT_STARTED').length;

  const total = validTasks.length;
  const rate = total > 0 ? (completed / total) * 100 : null;

  return {
    totalValidTasks: total,
    completedTasks: completed,
    inProgressTasks: inProgress,
    interruptedTasks: interrupted,
    notStartedTasks: notStarted,
    cancelledTasks: cancelledTaskList.length,
    completionRate: rate,
    validTasks,
    cancelledTaskList
  };
}

/** K02: 工期偏差 (仅对已完结且时间字段有效任务计算最终偏差，未完成任务单独展示截至快照已用历时) */
export interface K02TaskDetail {
  taskId: string;
  status: ProductionTask['status'];
  isCompleted: boolean;
  isCalculable: boolean;
  plannedDurationHours: number | null;
  actualDurationHours: number | null;
  durationDiffHours: number | null;
  deviationRate: number | null; // percentage
  elapsedHours: number | null;
  invalidReasonZh?: string;
  invalidReasonJa?: string;
}

export interface K02Summary {
  finishedTaskCount: number;
  calculableFinishedTaskCount: number;
  totalPlannedHours: number;
  totalActualHours: number;
  totalDiffHours: number;
  overallDeviationRate: number | null;
  taskDetails: K02TaskDetail[];
}

export function calculateK02(tasks: ProductionTask[], snapshotTimeJst: string): K02Summary {
  const dedupMap = new Map<string, ProductionTask>();
  for (const t of tasks) {
    if (!t.isCancelled && t.status !== 'CANCELLED') {
      dedupMap.set(t.taskId, t);
    }
  }
  const validTasks = Array.from(dedupMap.values());
  const hasSnapshotDay = isValidSnapshotTimestamp(snapshotTimeJst);
  const todayCompletedTasks = validTasks.filter(t => {
    if (t.status !== 'COMPLETED') return false;
    if (!isValidSnapshotTimestamp(t.actualEnd)) {
      return isTaskInTokyoDay(t, snapshotTimeJst);
    }
    return hasSnapshotDay ? isSameTokyoDate(t.actualEnd, snapshotTimeJst) : true;
  });

  let totalPlanned = 0;
  let totalActual = 0;
  let calculableCount = 0;
  const details: K02TaskDetail[] = [];

  for (const t of todayCompletedTasks) {
    const hasPlanned = isValidSnapshotTimestamp(t.plannedStart) && isValidSnapshotTimestamp(t.plannedEnd);
    const hasActual = isValidSnapshotTimestamp(t.actualStart) && isValidSnapshotTimestamp(t.actualEnd);
    const planned = hasPlanned ? diffHours(t.plannedStart, t.plannedEnd) : null;
    const actual = hasActual ? diffHours(t.actualStart!, t.actualEnd!) : null;
    const validPlanned = planned !== null && Number.isFinite(planned) && planned > 0;
    const validActual = actual !== null && Number.isFinite(actual) && actual >= 0;

    if (validPlanned && validActual) {
      const diff = actual - planned;
      const rate = (diff / planned) * 100;
      totalPlanned += planned;
      totalActual += actual;
      calculableCount += 1;
      details.push({
        taskId: t.taskId,
        status: t.status,
        isCompleted: true,
        isCalculable: true,
        plannedDurationHours: Number(planned.toFixed(2)),
        actualDurationHours: Number(actual.toFixed(2)),
        durationDiffHours: Number(diff.toFixed(2)),
        deviationRate: Number(rate.toFixed(1)),
        elapsedHours: Number(actual.toFixed(2))
      });
    } else {
      let invalidReasonZh = '时间字段缺失或异常，不计入偏差';
      let invalidReasonJa = '時刻データ欠損・異常のため差異計算対象外';
      if (!hasPlanned || !validPlanned) {
        invalidReasonZh = '计划起止时间缺失或无效（计划历时 ≤ 0）';
        invalidReasonJa = '計画開始・終了時刻が欠損または不正（計画時間 ≤ 0）';
      } else if (!hasActual || !validActual) {
        invalidReasonZh = '实际起止时间缺失或早于开始时间';
        invalidReasonJa = '実績開始・終了時刻が欠損または不正';
      }
      details.push({
        taskId: t.taskId,
        status: t.status,
        isCompleted: true,
        isCalculable: false,
        plannedDurationHours: validPlanned ? Number(planned.toFixed(2)) : null,
        actualDurationHours: validActual ? Number(actual.toFixed(2)) : null,
        durationDiffHours: null,
        deviationRate: null,
        elapsedHours: validActual ? Number(actual.toFixed(2)) : null,
        invalidReasonZh,
        invalidReasonJa
      });
    }
  }

  for (const t of validTasks) {
    if (t.status === 'COMPLETED') continue;
    const hasPlanned = isValidSnapshotTimestamp(t.plannedStart) && isValidSnapshotTimestamp(t.plannedEnd);
    const plannedRaw = hasPlanned ? diffHours(t.plannedStart, t.plannedEnd) : null;
    const validPlanned = plannedRaw !== null && Number.isFinite(plannedRaw) && plannedRaw > 0;

    const canCalcElapsed = isValidSnapshotTimestamp(t.actualStart) && hasSnapshotDay;
    const elapsedRaw = canCalcElapsed ? diffHours(t.actualStart!, snapshotTimeJst) : null;
    const validElapsed = elapsedRaw !== null && Number.isFinite(elapsedRaw) && elapsedRaw >= 0;

    let invalidReasonZh: string | undefined;
    let invalidReasonJa: string | undefined;
    if (!validElapsed) {
      invalidReasonZh = t.status === 'NOT_STARTED' ? '任务尚未开始，暂无已用历时' : '实际开始时间缺失或晚于快照时间';
      invalidReasonJa = t.status === 'NOT_STARTED' ? '未着手のため経過時間なし' : '実績開始時刻が欠損または基準時点より後';
    } else if (!validPlanned) {
      invalidReasonZh = '计划历时缺失（仍可查看截至快照已用历时）';
      invalidReasonJa = '計画時間欠損（基準時点までの経過時間は参照可能）';
    }

    details.push({
      taskId: t.taskId,
      status: t.status,
      isCompleted: false,
      isCalculable: false,
      plannedDurationHours: validPlanned ? Number(plannedRaw.toFixed(2)) : null,
      actualDurationHours: validElapsed ? Number(elapsedRaw.toFixed(2)) : null,
      durationDiffHours: null,
      deviationRate: null,
      elapsedHours: validElapsed ? Number(elapsedRaw.toFixed(2)) : null,
      invalidReasonZh,
      invalidReasonJa
    });
  }

  const totalDiff = totalActual - totalPlanned;
  const overallRate = totalPlanned > 0 ? (totalDiff / totalPlanned) * 100 : null;

  return {
    finishedTaskCount: todayCompletedTasks.length,
    calculableFinishedTaskCount: calculableCount,
    totalPlannedHours: Number(totalPlanned.toFixed(2)),
    totalActualHours: Number(totalActual.toFixed(2)),
    totalDiffHours: Number(totalDiff.toFixed(2)),
    overallDeviationRate: overallRate !== null ? Number(overallRate.toFixed(1)) : null,
    taskDetails: details
  };
}

/** K03: 工数偏差 (人工工数 / 人时，支持计划工数与标准工数基准切换，缺失与真实 0 分离) */
export type LaborBasis = 'planned' | 'standard';

export interface K03TaskBreakdown {
  taskId: string;
  plannedLaborHours: number | null;
  standardLaborHours: number | null;
  benchmarkHours: number | null;
  actualLaborHours: number | null;
  diffHours: number | null;
  rate: number | null;
  hasBenchmark: boolean;
  hasActualRecords: boolean;
  isComparable: boolean;
  missingReasonZh?: string;
  missingReasonJa?: string;
  recordIds: string[];
  records: LaborRecord[];
}

export interface K03Summary {
  basis: LaborBasis;
  totalPlannedLaborHours: number;
  totalBenchmarkHours: number;
  totalActualLaborHours: number;
  totalDiffHours: number;
  laborDeviationRate: number | null;
  comparableTaskCount: number;
  missingDataTaskCount: number;
  taskBreakdown: K03TaskBreakdown[];
}

export function calculateK03(
  tasks: ProductionTask[],
  benchmarks: LaborBenchmark[],
  laborRecords: LaborRecord[],
  basis: LaborBasis = 'planned'
): K03Summary {
  const validTasks = tasks.filter(t => !t.isCancelled && t.status !== 'CANCELLED');
  const validTaskIds = new Set(validTasks.map(t => t.taskId));

  // Deduplicate labor records by recordId (excluding cancelled)
  const recordById = new Map<string, LaborRecord>();
  for (const r of laborRecords) {
    if (!r.isCancelled && validTaskIds.has(r.taskId)) {
      recordById.set(r.recordId, r);
    }
  }
  const validRecords = Array.from(recordById.values());

  const benchmarkMap = new Map<string, LaborBenchmark>();
  benchmarks.forEach(b => {
    if (validTaskIds.has(b.taskId)) {
      benchmarkMap.set(b.taskId, b);
    }
  });

  const recordsByTask = new Map<string, LaborRecord[]>();
  validRecords.forEach(r => {
    const list = recordsByTask.get(r.taskId) ?? [];
    list.push(r);
    recordsByTask.set(r.taskId, list);
  });

  let sumBenchmark = 0;
  let sumActual = 0;
  let comparableCount = 0;
  let missingCount = 0;
  const breakdown: K03TaskBreakdown[] = [];

  for (const taskId of validTaskIds) {
    const bm = benchmarkMap.get(taskId);
    const taskRecs = recordsByTask.get(taskId) ?? [];
    const plannedVal = bm && Number.isFinite(bm.plannedLaborHours) ? bm.plannedLaborHours : null;
    const standardVal = bm && Number.isFinite(bm.standardLaborHours) ? bm.standardLaborHours : null;
    const selectedBench = basis === 'standard' ? standardVal : plannedVal;
    const hasBenchmark = selectedBench !== null && selectedBench > 0;
    const hasActualRecords = taskRecs.length > 0;
    const actualVal = hasActualRecords
      ? taskRecs.reduce((sum, r) => sum + r.actualHours, 0)
      : null;

    if (!bm && !hasActualRecords) {
      continue;
    }

    const isComparable = hasBenchmark && hasActualRecords && actualVal !== null;
    let diff: number | null = null;
    let rate: number | null = null;
    let missingReasonZh: string | undefined;
    let missingReasonJa: string | undefined;

    if (isComparable) {
      diff = actualVal - selectedBench!;
      rate = (diff / selectedBench!) * 100;
      sumBenchmark += selectedBench!;
      sumActual += actualVal;
      comparableCount += 1;
    } else {
      missingCount += 1;
      if (!hasBenchmark && !hasActualRecords) {
        missingReasonZh = '缺少工数基准与实际工时记录';
        missingReasonJa = '工数基準・実績工数記録ともに欠損';
      } else if (!hasBenchmark) {
        missingReasonZh = basis === 'standard' ? '缺少标准工数基准' : '缺少计划工数基准';
        missingReasonJa = basis === 'standard' ? '標準工数基準が未登録' : '計画工数基準が未登録';
      } else {
        missingReasonZh = '暂无实际工时记录（未计入偏差）';
        missingReasonJa = '実績工数記録なし（差異計算対象外）';
      }
    }

    breakdown.push({
      taskId,
      plannedLaborHours: plannedVal !== null ? Number(plannedVal.toFixed(2)) : null,
      standardLaborHours: standardVal !== null ? Number(standardVal.toFixed(2)) : null,
      benchmarkHours: selectedBench !== null ? Number(selectedBench.toFixed(2)) : null,
      actualLaborHours: actualVal !== null ? Number(actualVal.toFixed(2)) : null,
      diffHours: diff !== null ? Number(diff.toFixed(2)) : null,
      rate: rate !== null ? Number(rate.toFixed(1)) : null,
      hasBenchmark,
      hasActualRecords,
      isComparable,
      missingReasonZh,
      missingReasonJa,
      recordIds: taskRecs.map(r => r.recordId),
      records: taskRecs
    });
  }

  const totalDiff = sumActual - sumBenchmark;
  const overallRate = sumBenchmark > 0 ? (totalDiff / sumBenchmark) * 100 : null;

  return {
    basis,
    totalPlannedLaborHours: Number(sumBenchmark.toFixed(2)),
    totalBenchmarkHours: Number(sumBenchmark.toFixed(2)),
    totalActualLaborHours: Number(sumActual.toFixed(2)),
    totalDiffHours: Number(totalDiff.toFixed(2)),
    laborDeviationRate: overallRate !== null ? Number(overallRate.toFixed(1)) : null,
    comparableTaskCount: comparableCount,
    missingDataTaskCount: missingCount,
    taskBreakdown: breakdown
  };
}

/** K04: 作业区稼动率 (活动区间并集 ÷ 标准可用时间，多资源加权相除) */
export interface K04ResourceItem {
  resourceId: string;
  availableMinutes: number;
  activeMinutes: number;
  rate: number | null;
}

export interface K04Summary {
  totalAvailableMinutes: number;
  totalActiveMinutes: number;
  utilizationRate: number | null; // null when no available resource data
  activeUnitCount: number; // distinct resources with valid active work records on the target day
  resourceBreakdown: K04ResourceItem[];
}

export interface K04ZoneUnitRow {
  boothId: string;
  displayCode: string;
  floorId: '3-2F' | '3-3F';
  zoneId: string;
  zoneNameZh: string;
  zoneNameJa: string;
  nameZh: string;
  nameJa: string;
  availableMinutes: number;
  activeMinutes: number;
  rate: number | null;
  hasActivityRecord: boolean;
}

export interface K04ZoneSummary {
  zoneId: string;
  floorId: '3-2F' | '3-3F';
  nameZh: string;
  nameJa: string;
  availableMinutes: number;
  activeMinutes: number;
  rate: number | null;
  unitCount: number;
  measuredUnitCount: number;
  units: K04ZoneUnitRow[];
}

export function calculateK04(
  activities: ResourceActivity[],
  targetResourceIds?: string[],
  snapshotTimeJst?: string
): K04Summary {
  let filtered = targetResourceIds !== undefined
    ? activities.filter(a => targetResourceIds.includes(a.resourceId))
    : activities;

  if (snapshotTimeJst) {
    filtered = filtered.filter(a => isSameTokyoDate(a.date, snapshotTimeJst));
  }

  // Merge multiple records for the same resourceId on the same day: sum shift availableMinutes & union activeIntervals
  const byResource = new Map<string, { availableMinutes: number; intervals: [number, number][] }>();
  filtered.forEach(act => {
    const existing = byResource.get(act.resourceId) ?? { availableMinutes: 0, intervals: [] };
    existing.availableMinutes += act.standardAvailableMinutes;
    existing.intervals.push(...act.activeIntervals);
    byResource.set(act.resourceId, existing);
  });

  let totalAvail = 0;
  let totalActive = 0;
  const activeUnitSet = new Set<string>();
  const breakdown: K04ResourceItem[] = [];

  byResource.forEach((data, resourceId) => {
    const activeMins = calculateIntervalUnionMinutes(data.intervals);
    if (activeMins > 0) {
      activeUnitSet.add(resourceId);
    }
    const rate = data.availableMinutes > 0
      ? Number(((activeMins / data.availableMinutes) * 100).toFixed(1))
      : null;
    totalAvail += data.availableMinutes;
    totalActive += activeMins;
    breakdown.push({
      resourceId,
      availableMinutes: data.availableMinutes,
      activeMinutes: activeMins,
      rate
    });
  });

  const overallRate = totalAvail > 0 ? Number(((totalActive / totalAvail) * 100).toFixed(1)) : null;

  return {
    totalAvailableMinutes: totalAvail,
    totalActiveMinutes: totalActive,
    utilizationRate: overallRate,
    activeUnitCount: activeUnitSet.size,
    resourceBreakdown: breakdown
  };
}

/** Build 总体 -> 区域 -> 工作单元 hierarchy for K04 drilldown using identical union & sum-ratio rules */
export function calculateK04Hierarchy(
  booths: BoothSpatial[],
  zones: ZoneInfo[],
  activities: ResourceActivity[],
  snapshotTimeJst?: string
): { zones: K04ZoneSummary[]; units: K04ZoneUnitRow[] } {
  const k04 = calculateK04(activities, undefined, snapshotTimeJst);
  const byRes = new Map(k04.resourceBreakdown.map(r => [r.resourceId, r]));
  const zoneMeta = new Map(zones.map(z => [z.zoneId, z]));

  const zoneBuckets = new Map<string, K04ZoneUnitRow[]>();
  const allUnits: K04ZoneUnitRow[] = [];

  for (const b of booths) {
    if (b.isNonBusinessBlue) continue;
    const z = zoneMeta.get(b.zoneId);
    if (z?.isBackground) continue;
    const res = byRes.get(b.boothId);
    const unitRow: K04ZoneUnitRow = {
      boothId: b.boothId,
      displayCode: b.displayCode || b.rawMark || b.boothId,
      floorId: b.floorId ?? '3-2F',
      zoneId: b.zoneId,
      zoneNameZh: z?.nameZh ?? b.zoneId,
      zoneNameJa: z?.nameJa ?? b.zoneId,
      nameZh: b.nameZh,
      nameJa: b.nameJa,
      availableMinutes: res ? res.availableMinutes : 0,
      activeMinutes: res ? res.activeMinutes : 0,
      rate: res ? res.rate : null,
      hasActivityRecord: !!res
    };
    allUnits.push(unitRow);
    const list = zoneBuckets.get(b.zoneId) ?? [];
    list.push(unitRow);
    zoneBuckets.set(b.zoneId, list);
  }

  const zoneSummaries: K04ZoneSummary[] = [];
  for (const z of zones) {
    const units = zoneBuckets.get(z.zoneId);
    if (!units || units.length === 0) continue;
    const avail = units.reduce((s, u) => s + u.availableMinutes, 0);
    const active = units.reduce((s, u) => s + u.activeMinutes, 0);
    const measuredUnitCount = units.filter(u => u.hasActivityRecord).length;
    zoneSummaries.push({
      zoneId: z.zoneId,
      floorId: z.floorId ?? '3-2F',
      nameZh: z.nameZh,
      nameJa: z.nameJa,
      availableMinutes: avail,
      activeMinutes: active,
      rate: avail > 0 ? Number(((active / avail) * 100).toFixed(1)) : null,
      unitCount: units.length,
      measuredUnitCount,
      units
    });
  }

  return { zones: zoneSummaries, units: allUnits };
}

/** K06: 作业中断与等待 (按有效中断 ID 去重；时长按同一任务区间并集并裁切至统计时段与快照，再跨任务合计) */
export interface K06EventDetail {
  event: InterruptionEvent;
  effectiveDurationMinutes: number;
  isOngoingAtSnapshot: boolean;
}

export interface K06Summary {
  totalEventCount: number;
  ongoingEventCount: number;
  totalDeduplicatedMinutes: number;
  reasonSumMinutes: number;
  hasCrossReasonOverlap: boolean;
  events: InterruptionEvent[];
  eventDetails: K06EventDetail[];
  reasonDistribution: {
    reasonZh: string;
    reasonJa: string;
    count: number;
    durationMinutes: number;
  }[];
}

function resolveClippedIntervalMinutes(
  ev: InterruptionEvent,
  dayStartMs: number | null,
  snapshotMs: number | null
): { interval: [number, number] | null; effectiveMinutes: number; isOngoingAtSnapshot: boolean } {
  const startValid = isValidSnapshotTimestamp(ev.start);
  const recoveryValid = isValidSnapshotTimestamp(ev.recovery);
  const startMs = startValid ? new Date(ev.start).getTime() : null;
  const recoveryMs = recoveryValid ? new Date(ev.recovery!).getTime() : null;

  const isOngoingAtSnapshot = (() => {
    if (!ev.isOngoing && recoveryValid) {
      if (snapshotMs !== null && recoveryMs !== null && recoveryMs > snapshotMs) return true;
      return false;
    }
    if (snapshotMs !== null && startMs !== null && startMs > snapshotMs) return false;
    if (snapshotMs !== null && recoveryMs !== null && recoveryMs <= snapshotMs) return false;
    return ev.isOngoing || !recoveryValid;
  })();

  if (startMs !== null) {
    const rawEndMs = isOngoingAtSnapshot
      ? (snapshotMs ?? (startMs + Math.max(0, ev.durationMinutes) * 60000))
      : (recoveryMs ?? (startMs + Math.max(0, ev.durationMinutes) * 60000));

    const clippedStart = dayStartMs !== null ? Math.max(dayStartMs, startMs) : startMs;
    const clippedEnd = snapshotMs !== null ? Math.min(snapshotMs, rawEndMs) : rawEndMs;

    if (clippedEnd > clippedStart) {
      const startMin = clippedStart / 60000;
      const endMin = clippedEnd / 60000;
      return {
        interval: [startMin, endMin],
        effectiveMinutes: Math.round(endMin - startMin),
        isOngoingAtSnapshot
      };
    }
    return { interval: null, effectiveMinutes: 0, isOngoingAtSnapshot };
  }

  return {
    interval: null,
    effectiveMinutes: Math.max(0, Math.round(ev.durationMinutes)),
    isOngoingAtSnapshot
  };
}

function sumPerTaskUnionMinutes(items: { taskId: string; interval: [number, number] | null; fallbackMinutes: number }[]): number {
  const byTask = new Map<string, [number, number][]>();
  let fallbackSum = 0;
  for (const item of items) {
    if (item.interval) {
      const list = byTask.get(item.taskId) ?? [];
      list.push(item.interval);
      byTask.set(item.taskId, list);
    } else {
      fallbackSum += item.fallbackMinutes;
    }
  }
  let unionSum = 0;
  for (const intervals of byTask.values()) {
    unionSum += calculateIntervalUnionMinutes(intervals);
  }
  return Math.round(unionSum + fallbackSum);
}

export function calculateK06(interruptions: InterruptionEvent[], snapshotTimeJst?: string): K06Summary {
  const uniqueMap = new Map<string, InterruptionEvent>();
  interruptions.forEach(i => uniqueMap.set(i.interruptionId, i));
  const uniqueEvents = Array.from(uniqueMap.values());

  const snapshotMs = isValidSnapshotTimestamp(snapshotTimeJst) ? new Date(snapshotTimeJst).getTime() : null;
  const dayStartMs = snapshotMs !== null ? getTokyoDayStartMs(snapshotTimeJst) : null;

  const eventDetails: K06EventDetail[] = [];
  const intervalEntries: { event: InterruptionEvent; taskId: string; interval: [number, number] | null; fallbackMinutes: number }[] = [];

  for (const ev of uniqueEvents) {
    const resolved = resolveClippedIntervalMinutes(ev, dayStartMs, snapshotMs);
    eventDetails.push({
      event: ev,
      effectiveDurationMinutes: resolved.effectiveMinutes,
      isOngoingAtSnapshot: resolved.isOngoingAtSnapshot
    });
    intervalEntries.push({
      event: ev,
      taskId: ev.taskId || ev.boothId || ev.interruptionId,
      interval: resolved.interval,
      fallbackMinutes: resolved.effectiveMinutes
    });
  }

  const ongoing = eventDetails.filter(d => d.isOngoingAtSnapshot).length;
  const totalMinutes = sumPerTaskUnionMinutes(intervalEntries);

  // Group by reason: compute union per task within each reason
  const byReason = new Map<string, { reasonZh: string; reasonJa: string; entries: typeof intervalEntries }>();
  for (const entry of intervalEntries) {
    const key = entry.event.reasonZh;
    const existing = byReason.get(key) ?? {
      reasonZh: entry.event.reasonZh,
      reasonJa: entry.event.reasonJa,
      entries: []
    };
    existing.entries.push(entry);
    byReason.set(key, existing);
  }

  const reasonDistribution = Array.from(byReason.values()).map(group => ({
    reasonZh: group.reasonZh,
    reasonJa: group.reasonJa,
    count: group.entries.length,
    durationMinutes: sumPerTaskUnionMinutes(group.entries)
  }));

  const reasonSumMinutes = reasonDistribution.reduce((s, r) => s + r.durationMinutes, 0);

  return {
    totalEventCount: uniqueEvents.length,
    ongoingEventCount: ongoing,
    totalDeduplicatedMinutes: totalMinutes,
    reasonSumMinutes,
    hasCrossReasonOverlap: reasonSumMinutes > totalMinutes,
    events: uniqueEvents,
    eventDetails,
    reasonDistribution
  };
}

/** K08: 统一异常件数 (跨MES与Q-vics去重，按唯一incidentId计数) */
export interface K08Summary {
  totalIncidents: number;
  currentUnresolvedCount: number; // OPEN + PROCESSING (excludes CLOSED / RESOLVED)
  todayIncidentCount: number;     // Reported on snapshotTimeJst's Asia/Tokyo natural day (deduplicated)
  openCount: number;
  processingCount: number;
  resolvedCount: number;
  closedCount: number;
  incidents: UnifiedIncident[];
  categoryBreakdown: {
    category: UnifiedIncident['category'];
    count: number;
  }[];
}

export function calculateK08(incidents: UnifiedIncident[], snapshotTimeJst?: string): K08Summary {
  const valid = incidents.filter(i => !i.isCancelled && i.status !== 'CANCELLED');
  // Deduplicate by incidentId
  const uniqueMap = new Map<string, UnifiedIncident>();
  valid.forEach(i => uniqueMap.set(i.incidentId, i));
  const uniqueIncidents = Array.from(uniqueMap.values());

  const categories: Record<UnifiedIncident['category'], number> = {
    SHORTAGE: 0,
    DEFECT: 0,
    OTHER: 0
  };

  let open = 0;
  let processing = 0;
  let closed = 0;
  let todayCount = 0;
  const hasSnapshotDay = isValidSnapshotTimestamp(snapshotTimeJst);

  uniqueIncidents.forEach(i => {
    categories[i.category] = (categories[i.category] || 0) + 1;
    const status = i.status === 'RESOLVED' ? 'CLOSED' : i.status;
    if (status === 'OPEN') open++;
    else if (status === 'PROCESSING') processing++;
    else if (status === 'CLOSED') closed++;

    if (!hasSnapshotDay || isSameTokyoDate(i.occurrenceTime, snapshotTimeJst)) {
      todayCount++;
    }
  });

  return {
    totalIncidents: uniqueIncidents.length,
    currentUnresolvedCount: open + processing,
    todayIncidentCount: todayCount,
    openCount: open,
    processingCount: processing,
    resolvedCount: 0,
    closedCount: closed,
    incidents: uniqueIncidents,
    categoryBreakdown: [
      { category: 'SHORTAGE', count: categories.SHORTAGE },
      { category: 'DEFECT', count: categories.DEFECT },
      { category: 'OTHER', count: categories.OTHER }
    ]
  };
}

/** K04 Unit-level Activity Interval Audit (for Booth Detail evidence breakdown) */
export interface K04IntervalAuditRow {
  index: number;
  date: string;
  startMinute: number;
  endMinute: number;
  startLabel: string;
  endLabel: string;
  rawMinutes: number;
  overlapDeductedMinutes: number;
  effectiveMinutes: number;
}

export interface K04UnitIntervalAudit {
  resourceId: string;
  availableMinutes: number;
  rawTotalMinutes: number;
  overlapDeductedMinutes: number;
  effectiveTotalMinutes: number;
  rate: number | null;
  hasActivityRecord: boolean;
  rows: K04IntervalAuditRow[];
}

function formatShiftOffsetMinute(offsetMin: number): string {
  // Activity intervals are offset from 08:00 JST shift start (0..480 -> 08:00..16:00)
  const totalMin = Math.max(0, Math.round(8 * 60 + offsetMin));
  const hh = String(Math.floor(totalMin / 60) % 24).padStart(2, '0');
  const mm = String(totalMin % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function calculateK04UnitIntervalAudit(
  activities: ResourceActivity[],
  resourceId: string,
  snapshotTimeJst?: string
): K04UnitIntervalAudit {
  let filtered = activities.filter(a => a.resourceId === resourceId);
  if (snapshotTimeJst) {
    filtered = filtered.filter(a => isSameTokyoDate(a.date, snapshotTimeJst));
  }
  const availableMinutes = filtered.reduce((s, a) => s + a.standardAvailableMinutes, 0);
  const rawList: { date: string; start: number; end: number }[] = [];
  for (const act of filtered) {
    for (const [s, e] of act.activeIntervals) {
      if (Number.isFinite(s) && Number.isFinite(e) && e > s) {
        rawList.push({ date: act.date, start: s, end: e });
      }
    }
  }
  rawList.sort((a, b) => a.start - b.start || a.end - b.end);

  let coveredUntil = -Infinity;
  let rawTotal = 0;
  let effectiveTotal = 0;
  const rows: K04IntervalAuditRow[] = rawList.map((item, idx) => {
    const rawMin = Math.round(item.end - item.start);
    const effStart = Math.max(item.start, coveredUntil);
    const effMin = Math.max(0, Math.round(item.end - effStart));
    const overlapMin = Math.max(0, rawMin - effMin);
    coveredUntil = Math.max(coveredUntil, item.end);
    rawTotal += rawMin;
    effectiveTotal += effMin;
    return {
      index: idx + 1,
      date: item.date,
      startMinute: item.start,
      endMinute: item.end,
      startLabel: formatShiftOffsetMinute(item.start),
      endLabel: formatShiftOffsetMinute(item.end),
      rawMinutes: rawMin,
      overlapDeductedMinutes: overlapMin,
      effectiveMinutes: effMin
    };
  });

  const rate = availableMinutes > 0 ? Number(((effectiveTotal / availableMinutes) * 100).toFixed(1)) : null;
  return {
    resourceId,
    availableMinutes,
    rawTotalMinutes: rawTotal,
    overlapDeductedMinutes: Math.max(0, rawTotal - effectiveTotal),
    effectiveTotalMinutes: effectiveTotal,
    rate,
    hasActivityRecord: filtered.length > 0,
    rows
  };
}

/** K09: 异常处理历时计算（严格以业务数据快照为未关闭事件的结束基准，禁止使用系统当前时间） */
export type K09TotalStatusMode = 'CLOSED' | 'AWAITING_CLOSE' | 'ONGOING' | 'UNKNOWN';

export interface K09Detail {
  incidentId: string;
  responseMinutes: number | null;
  processingMinutes: number | null;
  isProcessingOngoing: boolean;
  totalDurationMinutes: number | null;
  totalStatusMode: K09TotalStatusMode;
  invalidReasonZh?: string;
  invalidReasonJa?: string;
}

export function calculateK09ForDefect(defect: DefectDetail, snapshotTimeJst?: string): K09Detail {
  const hasSnapshot = isValidSnapshotTimestamp(snapshotTimeJst);
  const snapshotMs = hasSnapshot ? new Date(snapshotTimeJst).getTime() : null;
  const occurredValid = isValidSnapshotTimestamp(defect.occurredAt);
  const occurredMs = occurredValid ? new Date(defect.occurredAt).getTime() : null;

  // Guard: missing occurredAt or snapshot earlier than occurrence
  if (!occurredValid || occurredMs === null) {
    return {
      incidentId: defect.incidentId,
      responseMinutes: null,
      processingMinutes: null,
      isProcessingOngoing: false,
      totalDurationMinutes: null,
      totalStatusMode: 'UNKNOWN',
      invalidReasonZh: '异常发生时间缺失或格式无效',
      invalidReasonJa: '異常発生日時が欠損または不正です'
    };
  }
  if (snapshotMs !== null && snapshotMs < occurredMs) {
    return {
      incidentId: defect.incidentId,
      responseMinutes: null,
      processingMinutes: null,
      isProcessingOngoing: false,
      totalDurationMinutes: null,
      totalStatusMode: 'UNKNOWN',
      invalidReasonZh: '业务快照早于事件发生时间，无法计算历时',
      invalidReasonJa: 'データ基準時点が発生日時より前のため算出不可'
    };
  }

  // Response duration: processingStartedAt - occurredAt
  const responseRaw = safeDiffMinutes(defect.occurredAt, defect.processingStartedAt);
  const responseMinutes = responseRaw !== null ? Math.round(responseRaw) : null;

  // Processing duration: completedAt - processingStartedAt (or snapshot - processingStartedAt while processing)
  let processingMinutes: number | null = null;
  let isProcessingOngoing = false;
  if (isValidSnapshotTimestamp(defect.processingStartedAt)) {
    if (isValidSnapshotTimestamp(defect.completedAt)) {
      const p = safeDiffMinutes(defect.processingStartedAt, defect.completedAt);
      processingMinutes = p !== null ? Math.round(p) : null;
    } else if (hasSnapshot) {
      const p = safeDiffMinutes(defect.processingStartedAt, snapshotTimeJst);
      processingMinutes = p !== null ? Math.round(p) : null;
      isProcessingOngoing = processingMinutes !== null;
    }
  }

  // Total duration: strictly bounded by closedAt or snapshotTimeJst (never system Date.now())
  let totalDurationMinutes: number | null = null;
  let totalStatusMode: K09TotalStatusMode = 'UNKNOWN';

  if (isValidSnapshotTimestamp(defect.closedAt)) {
    const t = safeDiffMinutes(defect.occurredAt, defect.closedAt);
    totalDurationMinutes = t !== null ? Math.round(t) : null;
    totalStatusMode = totalDurationMinutes !== null ? 'CLOSED' : 'UNKNOWN';
  } else if (isValidSnapshotTimestamp(defect.completedAt)) {
    // Completed but not formally closed yet (Q07: keep completed fact separate from formal closure)
    const endRef = hasSnapshot ? snapshotTimeJst : defect.completedAt;
    const t = safeDiffMinutes(defect.occurredAt, endRef);
    totalDurationMinutes = t !== null ? Math.round(t) : null;
    totalStatusMode = totalDurationMinutes !== null ? 'AWAITING_CLOSE' : 'UNKNOWN';
  } else if (hasSnapshot) {
    const t = safeDiffMinutes(defect.occurredAt, snapshotTimeJst);
    totalDurationMinutes = t !== null ? Math.round(t) : null;
    totalStatusMode = totalDurationMinutes !== null ? 'ONGOING' : 'UNKNOWN';
  }

  return {
    incidentId: defect.incidentId,
    responseMinutes,
    processingMinutes,
    isProcessingOngoing,
    totalDurationMinutes,
    totalStatusMode
  };
}

/** K13b: 个人技能画像逐项比对与诊断 (纯函数，严格区分已确认差距与缺失数据，无综合评分) */
export function diagnoseWorkerForTask(
  worker: WorkerProfile,
  requirement: TaskSkillRequirement | undefined,
  snapshotTimeJst: string
): WorkerDiagnosisResult {
  // Case: Worker has no profile registered -> DATA_PENDING
  if (worker.hasMissingProfile || !worker.skills || worker.skills.length === 0) {
    return {
      workerId: worker.workerId,
      taskId: requirement?.taskId || '',
      overallStatus: 'DATA_PENDING',
      skillRows: [],
      certRows: [],
      summaryZh: '该作业人员技能档案尚未录入，标记为待补数据，暂无法完成匹配判断。',
      summaryJa: '作業者スキルプロフィール未登録のためデータ補完待ちとなり、適合判定を保留しています。',
      isDemoRule: false,
      ruleVersion: 'PHASE1_RULES_v1.0'
    };
  }

  // If no requirements defined for task -> unified DATA_PENDING wording (Section 12.4)
  if (!requirement) {
    return {
      workerId: worker.workerId,
      taskId: '',
      overallStatus: 'DATA_PENDING',
      skillRows: [],
      certRows: [],
      summaryZh: '当前任务尚未取得技能及资格基准，暂时无法完成匹配判断。',
      summaryJa: '対象タスクのスキル・資格基準が未取得のため、適合判定を完了できません。',
      isDemoRule: false,
      ruleVersion: 'PHASE1_RULES_v1.0'
    };
  }

  const skillRows: SkillComparisonRow[] = [];
  let hasConfirmedSkillGap = false;
  let hasMissingSkillData = false;
  const gapHighlightsZh: string[] = [];
  const gapHighlightsJa: string[] = [];

  for (const req of requirement.requiredSkills) {
    const found = worker.skills.find(s => s.skillCode === req.skillCode);
    const actualLevel = found ? found.level : null;
    const isMet = actualLevel !== null && actualLevel >= req.minimumLevel;

    let gapReasonZh = '满足要求';
    let gapReasonJa = '要件充足';
    if (actualLevel === null) {
      hasMissingSkillData = true;
      gapReasonZh = '待补数据（缺少该技能记录）';
      gapReasonJa = 'データ補完待ち（スキル記録なし）';
    } else if (actualLevel < req.minimumLevel) {
      hasConfirmedSkillGap = true;
      const diff = req.minimumLevel - actualLevel;
      gapReasonZh = `存在差距：要求 Lv.${req.minimumLevel}，当前 Lv.${actualLevel}（差距 ${diff} 级）`;
      gapReasonJa = `差異あり：要求 Lv.${req.minimumLevel}、現在 Lv.${actualLevel}（不足 ${diff}）`;
      gapHighlightsZh.push(`${req.skillNameZh}要求 Lv.${req.minimumLevel}，当前 Lv.${actualLevel}，差距 ${diff} 级`);
      gapHighlightsJa.push(`${req.skillNameJa}は要求 Lv.${req.minimumLevel}に対し現在 Lv.${actualLevel}（不足 ${diff}）`);
    }

    skillRows.push({
      skillCode: req.skillCode,
      skillNameZh: req.skillNameZh,
      skillNameJa: req.skillNameJa,
      requiredLevel: req.minimumLevel,
      actualLevel,
      isMet,
      gapReasonZh,
      gapReasonJa
    });
  }

  const certRows: CertComparisonRow[] = [];
  let hasConfirmedCertGap = false;
  let hasMissingCertData = false;
  const snapshotValid = isValidSnapshotTimestamp(snapshotTimeJst);
  const snapshotDate = snapshotValid ? new Date(snapshotTimeJst).getTime() : null;

  for (const certCode of requirement.requiredCertCodes) {
    const found = worker.qualifications.find(q => q.certCode === certCode);
    const hasCert = !!found;
    let isValid = false;
    let gapReasonZh = '资格有效';
    let gapReasonJa = '資格有効';

    if (!found) {
      // Section 12.3 & Q09: missing qualification record -> DATA_PENDING, not auto-judged as absent
      hasMissingCertData = true;
      gapReasonZh = '待补数据（暂无该资格记录）';
      gapReasonJa = 'データ補完待ち（資格記録なし）';
    } else if (!isValidSnapshotTimestamp(found.validUntil) || snapshotDate === null) {
      hasMissingCertData = true;
      gapReasonZh = '待补数据（有效期或数据时点未知）';
      gapReasonJa = 'データ補完待ち（有効期限または基準時点不明）';
    } else {
      const validUntilTime = new Date(found.validUntil).getTime();
      isValid = validUntilTime >= snapshotDate && found.isValid;
      if (!isValid) {
        hasConfirmedCertGap = true;
        gapReasonZh = `资格已失效（有效期至 ${found.validUntil}）`;
        gapReasonJa = `資格有効期限切れ（期限：${found.validUntil}）`;
        gapHighlightsZh.push(`${found.certNameZh}已于 ${found.validUntil} 失效`);
        gapHighlightsJa.push(`${found.certNameJa}は ${found.validUntil} に期限切れ`);
      }
    }

    certRows.push({
      certCode,
      certNameZh: found?.certNameZh || certCode,
      certNameJa: found?.certNameJa || certCode,
      isRequired: true,
      hasCert,
      validUntil: found?.validUntil,
      isValid,
      gapReasonZh,
      gapReasonJa
    });
  }

  const hasConfirmedGap = hasConfirmedSkillGap || hasConfirmedCertGap;
  const hasMissingAny = hasMissingSkillData || hasMissingCertData;
  const overallStatus: WorkerDiagnosisResult['overallStatus'] = hasConfirmedGap
    ? 'GAP_DETECTED'
    : hasMissingAny
    ? 'DATA_PENDING'
    : 'MEETS_REQUIREMENTS';

  let summaryZh: string;
  let summaryJa: string;
  if (overallStatus === 'MEETS_REQUIREMENTS') {
    summaryZh = '所有必需技能等级与作业资格均有有效记录且满足当前任务要求。';
    summaryJa = 'すべての必須スキルレベルおよび資格が有効記録に基づきタスク要件を満たしています。';
  } else if (overallStatus === 'GAP_DETECTED') {
    summaryZh = `${gapHighlightsZh.join('；')}。${hasMissingAny ? '另有部分项目缺少记录，待补充核查。' : ''}`;
    summaryJa = `${gapHighlightsJa.join('；')}。${hasMissingAny ? '一部項目は記録未登録のため確認待ちです。' : ''}`;
  } else {
    summaryZh = '部分必需技能或资格记录缺失，暂标记为待补数据，不直接判定为不合格。';
    summaryJa = '一部の必須スキルまたは資格記録が未登録のためデータ補完待ちとしています（不適合判定なし）。';
  }

  return {
    workerId: worker.workerId,
    taskId: requirement.taskId,
    overallStatus,
    skillRows,
    certRows,
    summaryZh,
    summaryJa,
    isDemoRule: false,
    ruleVersion: 'PHASE1_RULES_v1.0'
  };
}

import {
  DataSnapshot,
  BoothDisplayStatus,
  ProductionTask,
  BoothSpatial,
  UnifiedIncident,
  IncidentStatus,
  WorkerProfile
} from './types';
import { ASSEMBLY_GROUP_ZONE_ID, ASSEMBLY_SUB_ZONE_IDS } from '../scene/workZoneStats';
import { PHASE1_BACKGROUND_ZONE_IDS } from '../data/floorPlan';

/** Whether a booth belongs to a background-only spatial zone (excluded from Phase I business scope) */
export function isBackgroundZoneBooth(
  booth: Pick<BoothSpatial, 'zoneId'>,
  snapshot?: Pick<DataSnapshot, 'zones'>
): boolean {
  if (PHASE1_BACKGROUND_ZONE_IDS.has(booth.zoneId)) return true;
  if (snapshot) {
    const zone = snapshot.zones.find(z => z.zoneId === booth.zoneId);
    if (zone?.isBackground) return true;
  }
  return false;
}

export interface ScopeFilter {
  zoneId: string;      // '' means all
  boothId?: string;    // '' or undefined means all; exact booth filter from StationDrawer "查看更多"
  process: string;     // '' means all
  status: string;      // '' means all
  searchQuery: string;
}

export const INITIAL_SCOPE: ScopeFilter = {
  zoneId: '',
  boothId: '',
  process: '',
  status: '',
  searchQuery: ''
};

export type BoothTaskRole = 'CURRENT' | 'PLANNED' | 'RECENT' | 'NONE';

export interface BoothTaskContext {
  primaryTask?: ProductionTask;
  taskRole: BoothTaskRole;
  plannedTasks: ProductionTask[];
  recentTasks: ProductionTask[];
}

/** Resolve effective business IDs for a booth (self + optional regionBoothId fallback) */
export function getEffectiveBoothIds(boothId: string, booths?: BoothSpatial[]): string[] {
  const booth = booths?.find(b => b.boothId === boothId);
  if (booth?.regionBoothId && booth.regionBoothId !== boothId) {
    return [boothId, booth.regionBoothId];
  }
  return [boothId];
}

/** Unified primary task & role resolver shared by FloatingBadge, StationDrawer, and OverviewPage */
export function resolveBoothTaskContext(
  boothId: string,
  tasks: ProductionTask[],
  booths?: BoothSpatial[]
): BoothTaskContext {
  const candidateIds = getEffectiveBoothIds(boothId, booths);
  let boothTasks = tasks.filter(t => t.boothId === candidateIds[0] && !t.isCancelled && t.status !== 'CANCELLED');
  if (boothTasks.length === 0 && candidateIds[1]) {
    boothTasks = tasks.filter(t => t.boothId === candidateIds[1] && !t.isCancelled && t.status !== 'CANCELLED');
  }

  const order: Record<string, number> = {
    INTERRUPTED: 1,
    IN_PROGRESS: 2,
    NOT_STARTED: 3,
    COMPLETED: 4
  };
  const sorted = [...boothTasks].sort((a, b) => (order[a.status] || 99) - (order[b.status] || 99));
  const primaryTask = sorted[0];

  const taskRole: BoothTaskRole = !primaryTask
    ? 'NONE'
    : primaryTask.status === 'IN_PROGRESS' || primaryTask.status === 'INTERRUPTED'
    ? 'CURRENT'
    : primaryTask.status === 'NOT_STARTED'
    ? 'PLANNED'
    : 'RECENT';

  return {
    primaryTask,
    taskRole,
    plannedTasks: sorted.filter(t => t.status === 'NOT_STARTED'),
    recentTasks: sorted.filter(t => t.status === 'COMPLETED')
  };
}

/** Get the primary active task for a booth (supports regionBoothId fallback) */
export function getPrimaryTaskForBooth(
  boothId: string,
  tasks: ProductionTask[],
  booths?: BoothSpatial[]
): ProductionTask | undefined {
  return resolveBoothTaskContext(boothId, tasks, booths).primaryTask;
}

export type CanonicalIncidentStatus = 'OPEN' | 'PROCESSING' | 'CLOSED' | 'CANCELLED';

/** Normalize legacy RESOLVED status to unified CLOSED status */
export function normalizeIncidentStatus(status: IncidentStatus): CanonicalIncidentStatus {
  if (status === 'RESOLVED') return 'CLOSED';
  return status;
}

/** Whether an incident is closed (includes legacy RESOLVED records) */
export function isIncidentClosed(inc: Pick<UnifiedIncident, 'status' | 'isCancelled'>): boolean {
  if (inc.isCancelled || inc.status === 'CANCELLED') return false;
  return normalizeIncidentStatus(inc.status) === 'CLOSED';
}

/** Whether an incident is still unresolved (OPEN or PROCESSING even after MES initial action) */
export function isIncidentUnresolved(inc: UnifiedIncident): boolean {
  if (inc.isCancelled || inc.status === 'CANCELLED') return false;
  const status = normalizeIncidentStatus(inc.status);
  return status === 'OPEN' || status === 'PROCESSING';
}

/** Deterministic manager-friendly sort: unresolved -> active MES alert -> newest occurrenceTime */
export function sortIncidentsForManager(incidents: UnifiedIncident[]): UnifiedIncident[] {
  return [...incidents].sort((a, b) => {
    const aUnres = isIncidentUnresolved(a) ? 0 : 1;
    const bUnres = isIncidentUnresolved(b) ? 0 : 1;
    if (aUnres !== bUnres) return aUnres - bUnres;

    const aAlert = a.mesAlertActive === true ? 0 : 1;
    const bAlert = b.mesAlertActive === true ? 0 : 1;
    if (aAlert !== bAlert) return aAlert - bAlert;

    return b.occurrenceTime.localeCompare(a.occurrenceTime);
  });
}

/** Determine visual status of a booth (separates MES station alert from defect closure) */
export function getBoothDisplayStatus(
  boothId: string,
  snapshot: DataSnapshot
): BoothDisplayStatus {
  const booth = snapshot.booths.find(b => b.boothId === boothId);
  if (booth?.isNonBusinessBlue) {
    return 'IDLE';
  }

  const candidateIds = getEffectiveBoothIds(boothId, snapshot.booths);
  const matchId = (id: string) => candidateIds.includes(id);

  const activeInterruptions = snapshot.interruptions.filter(i => matchId(i.boothId) && i.isOngoing);
  const activeStationAlerts = snapshot.incidents.filter(i => {
    if (!matchId(i.boothId) || i.isCancelled) return false;
    if (i.status !== 'OPEN' && i.status !== 'PROCESSING') return false;
    // Defect whose MES initial action cleared the station alert (mesAlertActive === false) no longer colors the booth
    if (i.category === 'DEFECT' && i.mesAlertActive === false) return false;
    return i.category === 'DEFECT' || i.category === 'SHORTAGE' || i.mesAlertActive === true;
  });

  if (activeInterruptions.length > 0 || activeStationAlerts.length > 0) {
    const isWaiting = activeInterruptions.some(i => i.reasonZh.includes('等待') || i.reasonJa.includes('待機'));
    if (isWaiting) return 'WAITING';
    return 'EXCEPTION';
  }

  const primaryTask = getPrimaryTaskForBooth(boothId, snapshot.tasks, snapshot.booths);
  if (!primaryTask) return 'IDLE';

  if (primaryTask.status === 'IN_PROGRESS') return 'WORKING';
  if (primaryTask.status === 'INTERRUPTED') return 'EXCEPTION';
  if (primaryTask.status === 'NOT_STARTED') return 'IDLE';
  if (primaryTask.status === 'COMPLETED') return 'IDLE';

  return 'IDLE';
}

export interface ActiveBoothWorker {
  worker: WorkerProfile;
  assignmentId: string;
  taskId: string;
  role: 'PRIMARY' | 'SUPPORT';
}

/**
 * Resolve deduplicated currently on-site workers for a booth at the snapshot timestamp.
 * - IDLE, background, and non-business booths always have 0 currently on-site workers.
 * - Only assignments bound to currently active (IN_PROGRESS / INTERRUPTED) non-cancelled tasks count.
 *   Historical COMPLETED tasks or CLOSED incidents never trigger current on-site worker presence.
 */
export function getActiveBoothWorkers(
  boothId: string,
  snapshot: DataSnapshot
): ActiveBoothWorker[] {
  const booth = snapshot.booths.find(b => b.boothId === boothId);
  if (!booth || booth.isNonBusinessBlue || isBackgroundZoneBooth(booth, snapshot)) {
    return [];
  }
  const displayStatus = getBoothDisplayStatus(boothId, snapshot);
  if (displayStatus === 'IDLE') {
    return [];
  }

  const candidateIds = getEffectiveBoothIds(boothId, snapshot.booths);
  const taskById = new Map(snapshot.tasks.map(t => [t.taskId, t]));
  const workerById = new Map(snapshot.workers.map(w => [w.workerId, w]));
  const seenWorkerIds = new Set<string>();
  const result: ActiveBoothWorker[] = [];

  for (const asg of snapshot.assignments) {
    if (!candidateIds.includes(asg.boothId)) continue;
    const task = taskById.get(asg.taskId);
    if (!task || task.isCancelled || (task.status !== 'IN_PROGRESS' && task.status !== 'INTERRUPTED')) {
      continue;
    }
    if (seenWorkerIds.has(asg.workerId)) continue;
    const worker = workerById.get(asg.workerId);
    if (!worker) continue;
    seenWorkerIds.add(asg.workerId);
    result.push({
      worker,
      assignmentId: asg.assignmentId,
      taskId: asg.taskId,
      role: asg.role
    });
  }

  return result;
}

/** Check if a booth matches current global scope filter */
export function isBoothInScope(
  booth: BoothSpatial,
  scope: ScopeFilter,
  snapshot: DataSnapshot
): boolean {
  if (isBackgroundZoneBooth(booth, snapshot)) {
    return false;
  }

  if (scope.boothId) {
    if (booth.boothId !== scope.boothId) return false;
  }

  if (scope.zoneId) {
    if (scope.zoneId === ASSEMBLY_GROUP_ZONE_ID) {
      if (!(ASSEMBLY_SUB_ZONE_IDS as readonly string[]).includes(booth.zoneId)) return false;
    } else if (scope.zoneId === 'Z-ATTACH') {
      if (booth.zoneId !== 'Z-ATT-N' && booth.zoneId !== 'Z-ATT-S') return false;
    } else if (booth.zoneId !== scope.zoneId) {
      return false;
    }
  }

  const primaryTask = getPrimaryTaskForBooth(booth.boothId, snapshot.tasks, snapshot.booths);

  if (scope.process) {
    const taskProcess = primaryTask ? primaryTask.processZh : booth.defaultProcessZh;
    const taskProcessJa = primaryTask ? primaryTask.processJa : booth.defaultProcessJa;
    if (taskProcess !== scope.process && taskProcessJa !== scope.process) return false;
  }

  if (scope.status) {
    const displayStatus = getBoothDisplayStatus(booth.boothId, snapshot);
    if (displayStatus !== scope.status && primaryTask?.status !== scope.status) return false;
  }

  if (scope.searchQuery) {
    const query = scope.searchQuery.trim().toLowerCase();
    const matchId =
      booth.boothId.toLowerCase().includes(query) ||
      booth.rawMark.toLowerCase().includes(query) ||
      (booth.displayCode || '').toLowerCase().includes(query) ||
      (booth.mesStationCode || '').toLowerCase().includes(query);
    const matchName = booth.nameZh.toLowerCase().includes(query) || booth.nameJa.toLowerCase().includes(query);
    const matchTask = primaryTask ? primaryTask.taskId.toLowerCase().includes(query) : false;
    if (!matchId && !matchName && !matchTask) return false;
  }

  return true;
}

/** Filter snapshot collections consistently by active ScopeFilter (always excluding Phase I background zones) */
export function getScopedData(snapshot: DataSnapshot, scope: ScopeFilter) {
  const hasFilter = !!(scope.zoneId || scope.boothId || scope.process || scope.status || scope.searchQuery);
  const scopedBooths = hasFilter
    ? snapshot.booths.filter(b => isBoothInScope(b, scope, snapshot))
    : snapshot.booths.filter(b => !isBackgroundZoneBooth(b, snapshot));

  const boothIdSet = new Set<string>();
  for (const b of scopedBooths) {
    boothIdSet.add(b.boothId);
    if (b.regionBoothId) {
      boothIdSet.add(b.regionBoothId);
    }
  }

  const tasks = snapshot.tasks.filter(t => boothIdSet.has(t.boothId));
  const taskIdSet = new Set(tasks.map(t => t.taskId));

  return {
    boothIds: Array.from(boothIdSet),
    tasks,
    laborRecords: snapshot.laborRecords.filter(r => taskIdSet.has(r.taskId)),
    laborBenchmarks: snapshot.laborBenchmarks.filter(b => taskIdSet.has(b.taskId)),
    resourceActivities: snapshot.resourceActivities.filter(a => boothIdSet.has(a.resourceId)),
    interruptions: snapshot.interruptions.filter(i => boothIdSet.has(i.boothId)),
    // Unmapped incidents (boothId === '') are kept when no spatial scope filter is active,
    // while incidents belonging to excluded background zones are always excluded.
    incidents: snapshot.incidents.filter(inc =>
      inc.boothId ? boothIdSet.has(inc.boothId) : !hasFilter
    )
  };
}

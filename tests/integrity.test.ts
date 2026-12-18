import { describe, it, expect } from 'vitest';
import { INITIAL_SNAPSHOT } from '../src/data/fixtures';
import { FLOOR_WIDTH, FLOOR_DEPTH, CONTEXT_AREA_ANCHORS } from '../src/data/floorPlan';
import {
  getScopedData,
  INITIAL_SCOPE,
  getPrimaryTaskForBooth,
  getActiveBoothWorkers,
  isBackgroundZoneBooth,
  resolveBoothTaskContext,
  getBoothDisplayStatus,
  isIncidentUnresolved,
  isIncidentClosed,
  normalizeIncidentStatus,
  sortIncidentsForManager
} from '../src/domain/query';
import { zhCN } from '../src/i18n/zh-CN';
import { jaJP } from '../src/i18n/ja-JP';
import { calculateK03, calculateK04, calculateK08 } from '../src/metrics/calculations';
import { IDLE_BOOTH_HEIGHT_SCALE, getBoothDisplayHeight } from '../src/scene/BoothMesh';
import { getZoneBooths, computeZoneBoundaryGeometry } from '../src/scene/workZoneStats';
import { getWorkerVisualColors } from '../src/scene/WorkerMesh';
import { THEME_TOKENS } from '../src/theme/tokens';
import { paginateItems, buildPageTokens } from '../src/components/PaginationBar';

describe('Floorplan Geometry, 125 Blue Cells & Business Integrity', () => {
  it('models exact 104 2F + 16 3F (120 total) physical blue cells and blueprint group counts', () => {
    const countByZone = (z: string) => INITIAL_SNAPSHOT.booths.filter(b => b.zoneId === z).length;
    const countByMark = (m: string) => INITIAL_SNAPSHOT.booths.filter(b => b.rawMark === m).length;

    expect(INITIAL_SNAPSHOT.booths.length).toBe(120);
    expect(INITIAL_SNAPSHOT.booths.filter(b => (b.floorId ?? '3-2F') === '3-2F').length).toBe(104);
    expect(INITIAL_SNAPSHOT.booths.filter(b => b.floorId === '3-3F').length).toBe(16);
    expect(countByZone('Z-3F-PL')).toBe(16);
    const expected3FCodes = [
      'SE1', 'SE1-2', 'SE1-3', 'SE1-4',
      'SE2', 'SE2-2', 'SE2-3', 'SE2-4',
      'SE3', 'SE3-2', 'SE3-3', 'SE3-4',
      'SE9', 'SE9-2', 'SE9-3', 'SE9-4'
    ];
    expect(
      INITIAL_SNAPSHOT.booths.filter(b => b.zoneId === 'Z-3F-PL').map(b => b.displayCode)
    ).toEqual(expected3FCodes);
    expect(countByZone('Z-ADJ1')).toBe(24);
    expect(countByZone('Z-ASM')).toBe(20);
    expect(countByZone('Z-LO')).toBe(1);
    expect(countByZone('Z-CELL2')).toBe(4);
    expect(countByZone('Z-OS')).toBe(4);
    expect(countByZone('Z-GS')).toBe(4);
    expect(countByZone('Z-EU')).toBe(4);
    expect(countByZone('Z-CU')).toBe(3);
    expect(countByZone('Z-CS')).toBe(3);
    expect(countByZone('Z-ATT-N') + countByZone('Z-ATT-S')).toBe(2);

    // Right Wing: 35 total = 10 MAIN (AA1..AA9 + AAA) + 19 mapped SD (OS:3, LID:4, EU:2, GS:2, GU:3, CU:5) + 4 ungrouped SD (Z-R-SD) + 2 non-business aux (1 TOOL + 1 Stock)
    expect(countByZone('Z-R-ASM')).toBe(10);
    expect(countByMark('AAA')).toBe(1);
    expect(countByZone('Z-R-OS')).toBe(3);
    expect(countByZone('Z-R-LID')).toBe(4);
    expect(countByZone('Z-R-EU')).toBe(2);
    expect(countByZone('Z-R-GS')).toBe(2);
    expect(countByZone('Z-R-GU')).toBe(3);
    expect(countByZone('Z-R-CU')).toBe(5);
    expect(countByZone('Z-R-SD')).toBe(4);
    const totalRwSd =
      countByZone('Z-R-OS') +
      countByZone('Z-R-LID') +
      countByZone('Z-R-EU') +
      countByZone('Z-R-GS') +
      countByZone('Z-R-GU') +
      countByZone('Z-R-CU') +
      countByZone('Z-R-SD');
    expect(totalRwSd).toBe(23);
    expect(countByZone('Z-R-TC')).toBe(2); // 1 TOOL + 1 Stock
    expect(countByZone('Z-R-ASM') + totalRwSd + countByZone('Z-R-TC')).toBe(35);
    expect(countByMark('TOOL')).toBe(1);
    expect(countByMark('Stock')).toBe(1);
  });

  it('enforces unique physicalCellKey / boothId, uniform frame height, and 98.4 x 88.4 floor bounds', () => {
    const phyKeys = new Set(INITIAL_SNAPSHOT.booths.map(b => b.physicalCellKey));
    const boothIds = new Set(INITIAL_SNAPSHOT.booths.map(b => b.boothId));
    expect(phyKeys.size).toBe(120);
    expect(boothIds.size).toBe(120);

    const halfW = FLOOR_WIDTH / 2;
    const halfD = FLOOR_DEPTH / 2;

    for (const b of INITIAL_SNAPSHOT.booths) {
      expect(b.size[1]).toBe(2.4);
      expect(b.position[0] - b.size[0] / 2).toBeGreaterThanOrEqual(-halfW);
      expect(b.position[0] + b.size[0] / 2).toBeLessThanOrEqual(halfW);
      expect(b.position[2] - b.size[2] / 2).toBeGreaterThanOrEqual(-halfD);
      expect(b.position[2] + b.size[2] / 2).toBeLessThanOrEqual(halfD);
    }

    expect(CONTEXT_AREA_ANCHORS.length).toBe(8);
    expect(CONTEXT_AREA_ANCHORS.some(a => a.id === 'attach' && a.nameZh === '附件作业区')).toBe(true);
  });

  it('preserves INT-ASM-08, INT-ATT-N/S, and region-level INT-R-ASM without duplicating tasks or hours', () => {
    // INT-ASM-08 keeps TASK-ASM-008 and its 2 assigned workers
    const asm08Task = getPrimaryTaskForBooth('INT-ASM-08', INITIAL_SNAPSHOT.tasks, INITIAL_SNAPSHOT.booths);
    expect(asm08Task?.taskId).toBe('TASK-ASM-008');
    const asm08Workers = INITIAL_SNAPSHOT.assignments.filter(a => a.boothId === 'INT-ASM-08');
    expect(asm08Workers.length).toBe(2);

    // INT-ATT-N and INT-ATT-S keep distinct business identities
    expect(INITIAL_SNAPSHOT.booths.some(b => b.boothId === 'INT-ATT-N' && b.zoneId === 'Z-ATT-N')).toBe(true);
    expect(INITIAL_SNAPSHOT.booths.some(b => b.boothId === 'INT-ATT-S' && b.zoneId === 'Z-ATT-S')).toBe(true);

    // Z-R-ASM (MAIN) uses per-unit tasks without duplicating hours across its 10 cells
    const scopedRw = getScopedData(INITIAL_SNAPSHOT, { ...INITIAL_SCOPE, zoneId: 'Z-R-ASM' });
    expect(scopedRw.tasks.length).toBe(3);
    const k03Rw = calculateK03(scopedRw.tasks, scopedRw.laborBenchmarks, scopedRw.laborRecords);
    expect(k03Rw.totalActualLaborHours).toBeGreaterThan(0);

    // Individual MAIN cells resolve independently (AA1 working, AA2 idle)
    const main01Task = getPrimaryTaskForBooth('INT-MAIN-01', INITIAL_SNAPSHOT.tasks, INITIAL_SNAPSHOT.booths);
    expect(main01Task?.taskId).toBe('TASK-MAIN-001');
    expect(getBoothDisplayStatus('INT-MAIN-01', INITIAL_SNAPSHOT)).toBe('WORKING');
    expect(getBoothDisplayStatus('INT-MAIN-02', INITIAL_SNAPSHOT)).toBe('IDLE');
  });

  it('keeps TOOL/CONTROL/Stock non-business and ensures all business records reference valid blue IDs', () => {
    const validBusinessIds = new Set<string>(INITIAL_SNAPSHOT.booths.map(b => b.boothId));
    for (const b of INITIAL_SNAPSHOT.booths) {
      if (b.regionBoothId) validBusinessIds.add(b.regionBoothId);
    }
    const nonBusinessIds = new Set(
      INITIAL_SNAPSHOT.booths.filter(b => b.isNonBusinessBlue).map(b => b.boothId)
    );
    expect(nonBusinessIds.size).toBe(2);

    const workerIds = new Set(INITIAL_SNAPSHOT.workers.map(w => w.workerId));
    const taskIds = new Set(INITIAL_SNAPSHOT.tasks.map(t => t.taskId));

    for (const t of INITIAL_SNAPSHOT.tasks) {
      expect(validBusinessIds.has(t.boothId)).toBe(true);
      expect(nonBusinessIds.has(t.boothId)).toBe(false);
    }
    for (const r of INITIAL_SNAPSHOT.resourceActivities) {
      expect(validBusinessIds.has(r.resourceId)).toBe(true);
      expect(nonBusinessIds.has(r.resourceId)).toBe(false);
    }
    for (const asg of INITIAL_SNAPSHOT.assignments) {
      expect(workerIds.has(asg.workerId)).toBe(true);
      expect(validBusinessIds.has(asg.boothId)).toBe(true);
      expect(taskIds.has(asg.taskId)).toBe(true);
    }
    for (const inc of INITIAL_SNAPSHOT.incidents) {
      if (inc.boothId) {
        expect(validBusinessIds.has(inc.boothId)).toBe(true);
        expect(nonBusinessIds.has(inc.boothId)).toBe(false);
      }
    }
  });

  it('returns null utilization (暂无数据) for blue zones without activity intervals', () => {
    const scopedAttN = getScopedData(INITIAL_SNAPSHOT, { ...INITIAL_SCOPE, zoneId: 'Z-ATT-N' });
    const k04AttN = calculateK04(scopedAttN.resourceActivities);
    expect(k04AttN.utilizationRate).toBeNull();
    expect(scopedAttN.tasks.length).toBe(0);
  });

  it('counts unmapped floor-level incident in global K08 total but excludes it from zone-filtered scopes', () => {
    const globalK08 = calculateK08(INITIAL_SNAPSHOT.incidents);
    expect(globalK08.totalIncidents).toBe(20); // 5 baseline + 13 LineOut demo records + 2 3F PL incidents (includes 1 unmapped E-OTH-005)

    const scopedAsm = getScopedData(INITIAL_SNAPSHOT, { ...INITIAL_SCOPE, zoneId: 'Z-ASM' });
    const asmK08 = calculateK08(scopedAsm.incidents);
    expect(asmK08.totalIncidents).toBe(1); // E-MAT-001 only

    // Booth-level exact scope for LineOut (INT-LO-01) returns all 13 records across PROCESSING/RESOLVED/CLOSED without station alert
    const scopedLo = getScopedData(INITIAL_SNAPSHOT, { ...INITIAL_SCOPE, boothId: 'INT-LO-01' });
    expect(scopedLo.incidents.length).toBe(13);
    expect(new Set(scopedLo.incidents.map(i => i.category))).toEqual(new Set(['SHORTAGE', 'DEFECT']));
    expect(new Set(scopedLo.incidents.map(i => i.status))).toEqual(new Set(['PROCESSING', 'RESOLVED', 'CLOSED']));
    expect(getBoothDisplayStatus('INT-LO-01', INITIAL_SNAPSHOT)).toBe('WORKING');

    // Pagination slice: 13 sorted items -> page 1 has 10, page 2 has 3; pageSize 20 -> 1 page of 13
    const sortedLo = sortIncidentsForManager(scopedLo.incidents);
    const p1 = paginateItems(sortedLo, 1, 10);
    const p2 = paginateItems(sortedLo, 2, 10);
    const p20 = paginateItems(sortedLo, 1, 20);
    expect(p1.items.length).toBe(10);
    expect(p1.totalPages).toBe(2);
    expect(p2.items.length).toBe(3);
    expect(p2.startIndex).toBe(11);
    expect(p2.endIndex).toBe(13);
    expect(p20.items.length).toBe(13);
    expect(p20.totalPages).toBe(1);
    expect(buildPageTokens(1, 2)).toEqual([1, 2]);
  });

  it('separates MES station alert clearance from unresolved defect status', () => {
    const eQ004 = INITIAL_SNAPSHOT.incidents.find(i => i.incidentId === 'E-Q-004')!;
    expect(eQ004.mesAlertActive).toBe(false);
    expect(eQ004.status).toBe('PROCESSING');
    expect(isIncidentUnresolved(eQ004)).toBe(true);

    // INT-CU-01 returns to base WORKING color after MES initial action cleared station alert
    expect(getBoothDisplayStatus('INT-CU-01', INITIAL_SNAPSHOT)).toBe('WORKING');

    // If another active alert co-exists on INT-CU-01, booth color still reflects EXCEPTION
    const withSecondAlert = {
      ...INITIAL_SNAPSHOT,
      incidents: [
        ...INITIAL_SNAPSHOT.incidents,
        {
          ...eQ004,
          incidentId: 'E-Q-999',
          mesAlertActive: true,
          status: 'OPEN' as const
        }
      ]
    };
    expect(getBoothDisplayStatus('INT-CU-01', withSecondAlert)).toBe('EXCEPTION');
  });

  it('resolves unified task roles (CURRENT / PLANNED / RECENT / NONE) and sorts unresolved incidents first', () => {
    const ctxCurrent = resolveBoothTaskContext('INT-ASM-08', INITIAL_SNAPSHOT.tasks, INITIAL_SNAPSHOT.booths);
    expect(ctxCurrent.taskRole).toBe('CURRENT');
    expect(ctxCurrent.primaryTask?.orderId).toBe('ORD-202611-01');

    const ctxPlanned = resolveBoothTaskContext('INT-CS-01', INITIAL_SNAPSHOT.tasks, INITIAL_SNAPSHOT.booths);
    expect(ctxPlanned.taskRole).toBe('PLANNED');

    const ctxRecent = resolveBoothTaskContext('INT-ADJ1-01', INITIAL_SNAPSHOT.tasks, INITIAL_SNAPSHOT.booths);
    expect(ctxRecent.taskRole).toBe('RECENT');

    const ctxNone = resolveBoothTaskContext('INT-ADJ1-02', INITIAL_SNAPSHOT.tasks, INITIAL_SNAPSHOT.booths);
    expect(ctxNone.taskRole).toBe('NONE');

    const sorted = sortIncidentsForManager(INITIAL_SNAPSHOT.incidents);
    expect(isIncidentUnresolved(sorted[0])).toBe(true);
    expect(isIncidentUnresolved(sorted[1])).toBe(true);
    expect(isIncidentUnresolved(sorted[sorted.length - 1])).toBe(false);
  });

  it('partitions 2 auxiliary non-business blocks and 23 operational SD right-wing cells into 6 business zones (19) + 4 ungrouped', () => {
    const auxCells = INITIAL_SNAPSHOT.booths.filter(b => b.isNonBusinessBlue);
    expect(auxCells.length).toBe(2);
    expect(auxCells.filter(b => b.boothId === 'INT-RW-TOOL-01').length).toBe(1);
    expect(auxCells.filter(b => b.boothId === 'INT-RW-STOCK-01').length).toBe(1);

    const expectedSixZones: Record<string, string[]> = {
      'Z-R-OS': ['SD7-2', 'SD8', 'SD8-2'],
      'Z-R-LID': ['SD5', 'SD5-2', 'SD3', 'SD3-2'],
      'Z-R-EU': ['SD6', 'SD4'],
      'Z-R-GS': ['SD6-2', 'SD4-2'],
      'Z-R-GU': ['SD9-3', 'SD2-3', 'SD2-2'],
      'Z-R-CU': ['SD9', 'SD1', 'SD1-2', 'SD1-3', 'SD1-4']
    };
    const seenSd = new Set<string>();
    let mappedTotal = 0;
    for (const [zoneId, expectedCodes] of Object.entries(expectedSixZones)) {
      const members = getZoneBooths(zoneId, INITIAL_SNAPSHOT.booths);
      const actualCodes = members.map(b => b.displayCode).sort();
      expect(actualCodes).toEqual([...expectedCodes].sort());
      members.forEach(b => seenSd.add(b.displayCode!));
      mappedTotal += members.length;
    }
    expect(mappedTotal).toBe(19);

    const ungroupedSd = getZoneBooths('Z-R-SD', INITIAL_SNAPSHOT.booths);
    expect(ungroupedSd.map(b => b.displayCode).sort()).toEqual(['SD2', 'SD7', 'SD9-2', 'SD9-4']);
    ungroupedSd.forEach(b => seenSd.add(b.displayCode!));
    expect(seenSd.size).toBe(23);

    // Central SE zones remain completely separate from right-wing SD zones
    expect(getZoneBooths('Z-OS', INITIAL_SNAPSHOT.booths).length).toBe(4);
    expect(getZoneBooths('Z-EU', INITIAL_SNAPSHOT.booths).length).toBe(4);
    expect(getZoneBooths('Z-GS', INITIAL_SNAPSHOT.booths).length).toBe(4);
    expect(getZoneBooths('Z-CU', INITIAL_SNAPSHOT.booths).length).toBe(3);
    expect(getZoneBooths('Z-R-OS', INITIAL_SNAPSHOT.booths).some(b => b.zoneId === 'Z-OS')).toBe(false);

    // LID boundary excludes middle TOOL block
    const lidBoundary = computeZoneBoundaryGeometry(getZoneBooths('Z-R-LID', INITIAL_SNAPSHOT.booths), 0.42);
    const middleTool = auxCells.find(b => b.rawMark === 'TOOL')!;
    for (const [minX, minZ, maxX, maxZ] of lidBoundary.fillRects) {
      const inside =
        middleTool.position[0] > minX &&
        middleTool.position[0] < maxX &&
        middleTool.position[2] > minZ &&
        middleTool.position[2] < maxZ;
      expect(inside).toBe(false);
    }

    const mainCells = INITIAL_SNAPSHOT.booths.filter(b => b.zoneId === 'Z-R-ASM');
    expect(mainCells.length).toBe(10);
    const mainWorking = mainCells.filter(c => getBoothDisplayStatus(c.boothId, INITIAL_SNAPSHOT) === 'WORKING');
    const mainIdle = mainCells.filter(c => getBoothDisplayStatus(c.boothId, INITIAL_SNAPSHOT) === 'IDLE');
    expect(mainWorking.length).toBeGreaterThanOrEqual(1);
    expect(mainIdle.length).toBeGreaterThanOrEqual(1);
  });

  it('guarantees balanced WORKING/IDLE distribution per business zone and strict 1-to-1 worker consistency', () => {
    const operationalBooths = INITIAL_SNAPSHOT.booths.filter(
      b => !b.isNonBusinessBlue && !isBackgroundZoneBooth(b, INITIAL_SNAPSHOT)
    );

    // 1. Per-zone status distribution
    const byZone = new Map<string, typeof operationalBooths>();
    for (const b of operationalBooths) {
      const list = byZone.get(b.zoneId) ?? [];
      list.push(b);
      byZone.set(b.zoneId, list);
    }

    for (const [zoneId, members] of byZone.entries()) {
      const working = members.filter(b => getBoothDisplayStatus(b.boothId, INITIAL_SNAPSHOT) === 'WORKING').length;
      const waitOrExc = members.filter(b => {
        const st = getBoothDisplayStatus(b.boothId, INITIAL_SNAPSHOT);
        return st === 'WAITING' || st === 'EXCEPTION';
      }).length;
      const idle = members.filter(b => getBoothDisplayStatus(b.boothId, INITIAL_SNAPSHOT) === 'IDLE').length;

      expect(working + waitOrExc + idle, `Zone ${zoneId} total`).toBe(members.length);
      if (members.length >= 2) {
        expect(working, `Zone ${zoneId} must have >= 1 WORKING unit`).toBeGreaterThanOrEqual(1);
        expect(idle, `Zone ${zoneId} must have >= 1 IDLE unit`).toBeGreaterThanOrEqual(1);
      }
      if (zoneId === 'Z-ASM' || zoneId === 'Z-3F-PL') {
        expect(waitOrExc, `Zone ${zoneId} must preserve WAITING/EXCEPTION`).toBeGreaterThanOrEqual(1);
      }
    }

    // 2. Strict 1-to-1 worker presence invariants & global snapshot uniqueness
    let activeWithoutWorkers = 0;
    let idleWithWorkers = 0;
    const workerToBooths = new Map<string, string[]>();

    for (const b of operationalBooths) {
      const status = getBoothDisplayStatus(b.boothId, INITIAL_SNAPSHOT);
      const activeWorkers = getActiveBoothWorkers(b.boothId, INITIAL_SNAPSHOT);

      if (status === 'IDLE') {
        if (activeWorkers.length > 0) idleWithWorkers++;
      } else {
        if (activeWorkers.length === 0) activeWithoutWorkers++;
        for (const aw of activeWorkers) {
          const list = workerToBooths.get(aw.worker.workerId) ?? [];
          list.push(b.boothId);
          workerToBooths.set(aw.worker.workerId, list);
        }
      }
    }

    const duplicateWorkers = Array.from(workerToBooths.entries()).filter(([, ids]) => ids.length > 1);
    expect(activeWithoutWorkers).toBe(0);
    expect(idleWithWorkers).toBe(0);
    expect(duplicateWorkers).toEqual([]);

    // Historical COMPLETED booths must have 0 currently on-site workers
    for (const completedBoothId of ['INT-ADJ1-01', 'INT-ASM-01', 'INT-CELL2-01', 'INT-3F-SE1']) {
      expect(getBoothDisplayStatus(completedBoothId, INITIAL_SNAPSHOT)).toBe('IDLE');
      expect(getActiveBoothWorkers(completedBoothId, INITIAL_SNAPSHOT).length).toBe(0);
    }

    // Multi-worker active booths preserve exact deduplicated headcount
    expect(getActiveBoothWorkers('INT-ASM-08', INITIAL_SNAPSHOT).length).toBe(2);
    expect(getActiveBoothWorkers('INT-CELL2-02', INITIAL_SNAPSHOT).length).toBe(2);
  });

  it('lowers only IDLE booth frame height by IDLE_BOOTH_HEIGHT_SCALE while keeping other statuses at full height', () => {
    expect(IDLE_BOOTH_HEIGHT_SCALE).toBe(0.5);
    const baseHeight = 2.8;
    expect(getBoothDisplayHeight(baseHeight, 'IDLE')).toBeCloseTo(baseHeight * 0.5);
    expect(getBoothDisplayHeight(baseHeight, 'WORKING')).toBe(baseHeight);
    expect(getBoothDisplayHeight(baseHeight, 'EXCEPTION')).toBe(baseHeight);
    expect(getBoothDisplayHeight(baseHeight, 'WAITING')).toBe(baseHeight);
    expect(getBoothDisplayHeight(baseHeight, 'MISSING_DATA')).toBe(baseHeight);
  });

  it('unifies worker 3D suit, collar, foot ring, and hover feedback across multi-worker tasks', () => {
    for (const themeName of ['light', 'dark'] as const) {
      const s = THEME_TOKENS[themeName].scene;
      const idle = getWorkerVisualColors(s, false);
      const hovered = getWorkerVisualColors(s, true);
      expect(idle.suitColor).toBe(s.workerSuit);
      expect(idle.trimColor).toBe(s.boothColors.working);
      expect(idle.ringColor).toBe(s.boothColors.working);
      expect(hovered.visorColor).toBe(s.boothColors.working);
      expect(hovered.ringColor).toBe(s.boothColors.working);
    }

    // Two workers on TASK-ASM-008 (INT-ASM-08) retain individual labor records & profiles
    const asm08Asgs = INITIAL_SNAPSHOT.assignments.filter(a => a.boothId === 'INT-ASM-08');
    expect(asm08Asgs.length).toBe(2);
    for (const asg of asm08Asgs) {
      expect(INITIAL_SNAPSHOT.workers.some(w => w.workerId === asg.workerId)).toBe(true);
      expect(INITIAL_SNAPSHOT.laborRecords.some(r => r.taskId === 'TASK-ASM-008' && r.workerId === asg.workerId)).toBe(true);
    }
  });

  it('assigns deterministic floor displayCodes and displayCodeBasis by blueprint geometry', () => {
    const byId = new Map(INITIAL_SNAPSHOT.booths.map(b => [b.boothId, b]));

    // 1. Right-wing MAIN1..MAIN9 -> AA1..AA9, AAA -> AAA, SD9-4 separate in Z-R-SD
    for (let i = 1; i <= 9; i++) {
      const m = INITIAL_SNAPSHOT.booths.find(b => b.rawMark === `MAIN${i}`)!;
      expect(m.displayCode).toBe(`AA${i}`);
      expect(m.displayCodeBasis).toBe('DRAWING');
    }
    const aaa = byId.get('INT-MAIN-10')!;
    expect(aaa.displayCode).toBe('AAA');
    expect(aaa.zoneId).toBe('Z-R-ASM');
    const sd94 = byId.get('INT-RW-SD9-4')!;
    expect(sd94.displayCode).toBe('SD9-4');
    expect(sd94.zoneId).toBe('Z-R-SD');

    // 2. Central A45..A11 (20 merged cells, 1 per formal A-code, assembly group total = 42)
    const asmCells = INITIAL_SNAPSHOT.booths.filter(b => b.zoneId === 'Z-ASM');
    expect(asmCells.length).toBe(20);
    const asmCodes = new Set(asmCells.map(b => b.displayCode));
    expect(asmCodes.size).toBe(20);
    expect(getZoneBooths('Z-ASM-ALL', INITIAL_SNAPSHOT.booths).length).toBe(42);
    expect(byId.get('INT-ASM-08')?.displayCode).toBe('A43');
    expect(asmCodes.has('A45')).toBe(true);
    expect(asmCodes.has('A41')).toBe(true);
    expect(asmCodes.has('A11')).toBe(true);
    const a35 = asmCells.find(b => b.displayCode === 'A35')!;
    const a34 = asmCells.find(b => b.displayCode === 'A34')!;
    expect(a35.position[0]).toBeLessThan(a34.position[0]);
    expect(a35.displayCodeBasis).toBe('DRAWING');

    // 3. Lower assembly SE8..SE4
    expect(byId.get('INT-OS-01')?.displayCode).toBe('SE8');
    expect(byId.get('INT-OS-04')?.displayCode).toBe('SE8-4');
    expect(byId.get('INT-GS-01')?.displayCode).toBe('SE7');
    expect(byId.get('INT-EU-01')?.displayCode).toBe('SE6');
    expect(byId.get('INT-CU-01')?.displayCode).toBe('SE5');
    expect(byId.get('INT-CS-01')?.displayCode).toBe('SE4');
    expect(byId.get('INT-CS-03')?.displayCode).toBe('SE4-3');

    // 4. Left CAR adjustment I85..I52 + I91/I92 (assigned by physical Z-row, not 4x6 slicing)
    expect(byId.get('INT-ADJ1-01')?.displayCode).toBe('I85');
    expect(byId.get('INT-ADJ1-06')?.displayCode).toBe('I80');
    expect(byId.get('INT-ADJ1-19')?.displayCode).toBe('I55');
    expect(byId.get('INT-ADJ1-22')?.displayCode).toBe('I52');
    expect(byId.get('INT-ADJ1-23')?.displayCode).toBe('I91');
    expect(byId.get('INT-ADJ1-24')?.displayCode).toBe('I92');
    expect(byId.get('INT-CELL2-01')?.displayCode).toBe('TMP-CELL-01');
    expect(byId.get('INT-LO-01')?.displayCode).toBe('TMP-LO-01');
    // Background-only attachment zones have no operational floor codes and are excluded from Phase I business scope
    expect(byId.get('INT-ATT-N')?.displayCode).toBeUndefined();
    expect(byId.get('INT-ATT-S')?.displayCode).toBeUndefined();
    expect(INITIAL_SNAPSHOT.zones.find(z => z.zoneId === 'Z-ATT-N')?.isBackground).toBe(true);
    expect(INITIAL_SNAPSHOT.zones.find(z => z.zoneId === 'Z-ATT-S')?.isBackground).toBe(true);
    const defaultScoped = getScopedData(INITIAL_SNAPSHOT, INITIAL_SCOPE);
    expect(defaultScoped.boothIds).not.toContain('INT-ATT-N');
    expect(defaultScoped.boothIds).not.toContain('INT-ATT-S');
    expect(defaultScoped.tasks.some(t => t.boothId === 'INT-ATT-S' || t.boothId === 'INT-ATT-N')).toBe(false);
    expect(defaultScoped.resourceActivities.some(a => a.resourceId === 'INT-ATT-S' || a.resourceId === 'INT-ATT-N')).toBe(false);

    // 5. SD2 / SD1 bottom rows order
    expect(byId.get('INT-RW-SD2')?.position[0]).toBeLessThan(byId.get('INT-RW-SD2-3')!.position[0]);
    expect(byId.get('INT-RW-SD2-3')?.position[0]).toBeLessThan(byId.get('INT-RW-SD2-2')!.position[0]);
    expect(byId.get('INT-RW-SD1')?.position[0]).toBeLessThan(byId.get('INT-RW-SD1-4')!.position[0]);

    // 6. Search by displayCode resolves the exact booth
    const searchedSd = getScopedData(INITIAL_SNAPSHOT, { ...INITIAL_SCOPE, searchQuery: 'SD9-4' });
    expect(searchedSd.boothIds).toContain('INT-RW-SD9-4');
    const searchedAdj = getScopedData(INITIAL_SNAPSHOT, { ...INITIAL_SCOPE, searchQuery: 'I85' });
    expect(searchedAdj.boothIds).toEqual(['INT-ADJ1-01']);

    // 7. Non-business static blocks have no displayCode
    for (const aux of INITIAL_SNAPSHOT.booths.filter(b => b.isNonBusinessBlue)) {
      expect(aux.displayCode).toBeUndefined();
    }
  });

  it('filters overview incidents to OPEN/PROCESSING, unifies RESOLVED into CLOSED, and removes demo/simulation copy', () => {
    // 1. LineOut (INT-LO-01): MES-LO-8713 (PROCESSING, mesAlertActive: false) stays unresolved; MES-LO-8712 (legacy RESOLVED) is closed
    const loIncidents = INITIAL_SNAPSHOT.incidents.filter(i => i.boothId === 'INT-LO-01' && !i.isCancelled);
    const loUnresolved = loIncidents.filter(isIncidentUnresolved);
    expect(loUnresolved.map(i => i.mesIncidentId)).toEqual(['MES-LO-8713']);
    expect(loUnresolved[0].mesAlertActive).toBe(false);
    expect(loUnresolved[0].status).toBe('PROCESSING');

    const lo8712 = loIncidents.find(i => i.mesIncidentId === 'MES-LO-8712')!;
    expect(isIncidentUnresolved(lo8712)).toBe(false);
    expect(isIncidentClosed(lo8712)).toBe(true);
    expect(normalizeIncidentStatus(lo8712.status)).toBe('CLOSED');

    // 2. K08 stats fold legacy RESOLVED into closedCount
    const k08 = calculateK08(INITIAL_SNAPSHOT.incidents);
    expect(k08.resolvedCount).toBe(0);
    expect(k08.openCount + k08.processingCount + k08.closedCount).toBe(k08.totalIncidents);
    expect(zhCN.RESOLVED).toBe('已关闭');
    expect(zhCN.CLOSED).toBe('已关闭');
    expect(jaJP.RESOLVED).toBe('クローズ済み');
    expect(jaJP.CLOSED).toBe('クローズ済み');
    expect(zhCN.DEFECT).toBe('异常');
    expect(jaJP.DEFECT).toBe('不具合');
    expect(zhCN.occurredTime).toBe('上报时间');
    expect(jaJP.occurredTime).toBe('報告日時');
    expect(zhCN.appTitle).toBe('东京电子数字孪生');
    expect(jaJP.appTitle).toBe('東京エレクトロン デジタルツイン');
    expect(INITIAL_SNAPSHOT.layerNameZh).toBe('藤井事业所 3号栋 2层 · MES HC3-2');
    expect(INITIAL_SNAPSHOT.layerNameJa).toBe('藤井事業所 3号棟 2階 · MES HC3-2');

    // 3. No demo/simulation markers in user-visible fixtures or i18n dictionaries, and no 不具合 in Chinese UI copy
    const forbiddenPattern = /演示|模拟|デモ|仮想|サンプル|プロトタイプ|ダミー|DEMO-LAYER|已解决|解消済/;
    for (const [k, v] of Object.entries(zhCN)) {
      expect(forbiddenPattern.test(v), `zhCN.${k}: ${v}`).toBe(false);
      expect(v.includes('不具合'), `zhCN.${k} should not contain 不具合: ${v}`).toBe(false);
    }
    for (const [k, v] of Object.entries(jaJP)) {
      expect(forbiddenPattern.test(v), `jaJP.${k}: ${v}`).toBe(false);
    }
    for (const tk of INITIAL_SNAPSHOT.tasks) {
      expect(forbiddenPattern.test(tk.productModelZh)).toBe(false);
      expect(forbiddenPattern.test(tk.productModelJa)).toBe(false);
    }
    for (const inc of INITIAL_SNAPSHOT.incidents) {
      expect(forbiddenPattern.test(inc.summaryZh)).toBe(false);
      expect(forbiddenPattern.test(inc.summaryJa)).toBe(false);
    }
    for (const s of INITIAL_SNAPSHOT.shortages) {
      expect(forbiddenPattern.test(s.materialNameZh)).toBe(false);
      expect(forbiddenPattern.test(s.materialNameJa)).toBe(false);
    }
    for (const d of INITIAL_SNAPSHOT.defects) {
      expect(forbiddenPattern.test(d.phenomenonZh)).toBe(false);
      expect(forbiddenPattern.test(d.phenomenonJa)).toBe(false);
      expect(forbiddenPattern.test(d.mesInitialActionNoteZh || '')).toBe(false);
      expect(forbiddenPattern.test(d.mesInitialActionNoteJa || '')).toBe(false);
    }
  });
});

import { describe, it, expect } from 'vitest';
import {
  calculateK01,
  calculateK02,
  calculateK03,
  calculateK04,
  calculateK04Hierarchy,
  calculateK06,
  calculateK08,
  calculateK09ForDefect,
  calculateIntervalUnionMinutes
} from '../src/metrics/calculations';
import { INITIAL_SNAPSHOT } from '../src/data/fixtures';
import { getScopedData, INITIAL_SCOPE } from '../src/domain/query';
import { ProductionTask, LaborBenchmark, LaborRecord, ResourceActivity, InterruptionEvent, UnifiedIncident, DefectDetail } from '../src/domain/types';

describe('Phase I Deterministic KPI Calculations (Section 10.3)', () => {
  it('K01: 10 valid tasks, 4 completed, 1 cancelled excluded from denominator -> 40%', () => {
    const tasks: ProductionTask[] = [
      ...Array.from({ length: 4 }, (_, i) => ({
        taskId: `T-C-${i}`, orderId: 'O1', productModelZh: 'A', productModelJa: 'A', processZh: 'P', processJa: 'P',
        boothId: 'B01', plannedStart: '2026-11-27T08:00:00+09:00', plannedEnd: '2026-11-27T10:00:00+09:00',
        status: 'COMPLETED' as const, planVersion: 'v1', updatedAt: '2026-11-27T10:00:00+09:00'
      })),
      ...Array.from({ length: 6 }, (_, i) => ({
        taskId: `T-P-${i}`, orderId: 'O1', productModelZh: 'A', productModelJa: 'A', processZh: 'P', processJa: 'P',
        boothId: 'B01', plannedStart: '2026-11-27T08:00:00+09:00', plannedEnd: '2026-11-27T10:00:00+09:00',
        status: 'IN_PROGRESS' as const, planVersion: 'v1', updatedAt: '2026-11-27T10:00:00+09:00'
      })),
      {
        taskId: 'T-CANCELLED', orderId: 'O1', productModelZh: 'A', productModelJa: 'A', processZh: 'P', processJa: 'P',
        boothId: 'B01', plannedStart: '2026-11-27T08:00:00+09:00', plannedEnd: '2026-11-27T10:00:00+09:00',
        status: 'CANCELLED' as const, isCancelled: true, planVersion: 'v1', updatedAt: '2026-11-27T10:00:00+09:00'
      }
    ];

    const res = calculateK01(tasks);
    expect(res.totalValidTasks).toBe(10);
    expect(res.completedTasks).toBe(4);
    expect(res.cancelledTasks).toBe(1);
    expect(res.completionRate).toBe(40);
  });

  it('K02: planned 2h, actual 2.5h -> diff +0.5h (+25%); in-progress task does not pollute final deviation', () => {
    const tasks: ProductionTask[] = [
      {
        taskId: 'T-DONE', orderId: 'O1', productModelZh: 'A', productModelJa: 'A', processZh: 'P', processJa: 'P',
        boothId: 'B01', plannedStart: '2026-11-27T08:00:00+09:00', plannedEnd: '2026-11-27T10:00:00+09:00',
        actualStart: '2026-11-27T08:00:00+09:00', actualEnd: '2026-11-27T10:30:00+09:00',
        status: 'COMPLETED', planVersion: 'v1', updatedAt: '2026-11-27T10:30:00+09:00'
      },
      {
        taskId: 'T-PROGRESS', orderId: 'O1', productModelZh: 'A', productModelJa: 'A', processZh: 'P', processJa: 'P',
        boothId: 'B02', plannedStart: '2026-11-27T13:00:00+09:00', plannedEnd: '2026-11-27T17:00:00+09:00',
        actualStart: '2026-11-27T13:00:00+09:00',
        status: 'IN_PROGRESS', planVersion: 'v1', updatedAt: '2026-11-27T16:00:00+09:00'
      }
    ];

    const res = calculateK02(tasks, '2026-11-27T16:00:00+09:00');
    expect(res.finishedTaskCount).toBe(1);
    expect(res.totalPlannedHours).toBe(2);
    expect(res.totalActualHours).toBe(2.5);
    expect(res.totalDiffHours).toBe(0.5);
    expect(res.overallDeviationRate).toBe(25);

    const progressDetail = res.taskDetails.find(d => d.taskId === 'T-PROGRESS');
    expect(progressDetail?.isCompleted).toBe(false);
    expect(progressDetail?.elapsedHours).toBe(3);
  });

  it('K03: benchmark 6 person-hours, actual 7.5 person-hours -> diff +1.5 person-hours (+25%)', () => {
    const tasks: ProductionTask[] = [{
      taskId: 'TASK-K03', orderId: 'O1', productModelZh: 'A', productModelJa: 'A', processZh: 'P', processJa: 'P',
      boothId: 'B01', plannedStart: '2026-11-27T08:00:00+09:00', plannedEnd: '2026-11-27T10:00:00+09:00',
      status: 'IN_PROGRESS', planVersion: 'v1', updatedAt: '2026-11-27T10:00:00+09:00'
    }];
    const benchmarks: LaborBenchmark[] = [{
      taskId: 'TASK-K03', processZh: 'P', plannedLaborHours: 6.0, standardLaborHours: 6.0, unit: 'person-hours'
    }];
    const records: LaborRecord[] = [
      { recordId: 'R1', taskId: 'TASK-K03', workerId: 'W1', workDate: '2026-11-27', actualHours: 4.0, role: 'PRIMARY' },
      { recordId: 'R2', taskId: 'TASK-K03', workerId: 'W2', workDate: '2026-11-27', actualHours: 3.5, role: 'SUPPORT' }
    ];

    const res = calculateK03(tasks, benchmarks, records);
    expect(res.totalPlannedLaborHours).toBe(6.0);
    expect(res.totalActualLaborHours).toBe(7.5);
    expect(res.totalDiffHours).toBe(1.5);
    expect(res.laborDeviationRate).toBe(25);
  });

  it('K04: available 480m, active intervals [0,120], [90,240], [300,420] -> union 360m, utilization 75%', () => {
    const intervals: [number, number][] = [[0, 120], [90, 240], [300, 420]];
    const union = calculateIntervalUnionMinutes(intervals);
    expect(union).toBe(360);

    const activities: ResourceActivity[] = [{
      resourceId: 'B01', date: '2026-11-27', standardAvailableMinutes: 480, activeIntervals: intervals
    }];
    const res = calculateK04(activities);
    expect(res.totalActiveMinutes).toBe(360);
    expect(res.totalAvailableMinutes).toBe(480);
    expect(res.utilizationRate).toBe(75);
  });

  it('K06: 10:00-10:30 and 10:20-10:50 two overlapping events -> 2 events, deduplicated union duration 50min', () => {
    const interruptions: InterruptionEvent[] = [
      {
        interruptionId: 'INT-1', taskId: 'T1', boothId: 'B01',
        start: '2026-11-27T10:00:00+09:00', recovery: '2026-11-27T10:30:00+09:00',
        durationMinutes: 30, reasonZh: '故障查修', reasonJa: '故障調査', isOngoing: false
      },
      {
        interruptionId: 'INT-2', taskId: 'T1', boothId: 'B01',
        start: '2026-11-27T10:20:00+09:00', recovery: '2026-11-27T10:50:00+09:00',
        durationMinutes: 20, // 20m unique additional duration
        reasonZh: '故障查修', reasonJa: '故障調査', isOngoing: false
      }
    ];

    const res = calculateK06(interruptions);
    expect(res.totalEventCount).toBe(2);
    expect(res.totalDeduplicatedMinutes).toBe(50);
  });

  it('K08: MES and Q-vics two records for 1 unified event -> deduplicated count 1', () => {
    const incidents: UnifiedIncident[] = [
      {
        incidentId: 'E-Q-002', mesIncidentId: 'MES-001', qvicsIncidentId: 'QVICS-001',
        boothId: 'B09', category: 'DEFECT', summaryZh: '测试', summaryJa: 'テスト',
        occurrenceTime: '2026-11-27T10:00:00+09:00', status: 'CLOSED',
        responsibleDeptZh: '品保', responsibleDeptJa: '品保', updatedAt: '2026-11-27T11:00:00+09:00'
      },
      // Duplicate entry simulation
      {
        incidentId: 'E-Q-002', mesIncidentId: 'MES-001', qvicsIncidentId: 'QVICS-001',
        boothId: 'B09', category: 'DEFECT', summaryZh: '测试重复', summaryJa: 'テスト重複',
        occurrenceTime: '2026-11-27T10:00:00+09:00', status: 'CLOSED',
        responsibleDeptZh: '品保', responsibleDeptJa: '品保', updatedAt: '2026-11-27T11:00:00+09:00'
      }
    ];

    const res = calculateK08(incidents);
    expect(res.totalIncidents).toBe(1);
  });

  it('K09: occurred 10:00, accepted 10:10, started 10:15, completed 11:00, closed 11:10 -> processing 45m, response 15m, total 70m', () => {
    const defect: DefectDetail = {
      incidentId: 'E-Q-009', qvicsId: 'Q-009',
      phenomenonZh: '现象', phenomenonJa: '現象',
      existingReasonZh: '原因', existingReasonJa: '原因',
      handlingActionZh: '处置', handlingActionJa: '処置',
      responsiblePerson: '佐藤', responsibleDeptZh: '品保', responsibleDeptJa: '品保',
      occurredAt: '2026-11-27T10:00:00+09:00',
      acceptedAt: '2026-11-27T10:10:00+09:00',
      processingStartedAt: '2026-11-27T10:15:00+09:00',
      completedAt: '2026-11-27T11:00:00+09:00',
      closedAt: '2026-11-27T11:10:00+09:00',
      status: 'CLOSED'
    };

    const res = calculateK09ForDefect(defect);
    expect(res.processingMinutes).toBe(45);
    expect(res.responseMinutes).toBe(15);
    expect(res.totalDurationMinutes).toBe(70);
  });

  it('K01/K02/K04/K08 Asia/Tokyo natural-day rules for Overview SummaryCards', () => {
    const snapshotTimeJst = '2026-11-27T16:00:00+09:00';

    // K01: excludes yesterday completed & tomorrow planned, keeps today's tasks
    const tasks: ProductionTask[] = [
      {
        taskId: 'T-YEST', orderId: 'O1', productModelZh: 'A', productModelJa: 'A', processZh: 'P', processJa: 'P',
        boothId: 'B01', plannedStart: '2026-11-26T08:00:00+09:00', plannedEnd: '2026-11-26T10:00:00+09:00',
        actualStart: '2026-11-26T08:00:00+09:00', actualEnd: '2026-11-26T10:00:00+09:00',
        status: 'COMPLETED', planVersion: 'v1', updatedAt: '2026-11-26T10:00:00+09:00'
      },
      {
        taskId: 'T-TODAY-DONE', orderId: 'O1', productModelZh: 'A', productModelJa: 'A', processZh: 'P', processJa: 'P',
        boothId: 'B01', plannedStart: '2026-11-27T08:00:00+09:00', plannedEnd: '2026-11-27T10:00:00+09:00',
        actualStart: '2026-11-27T08:00:00+09:00', actualEnd: '2026-11-27T10:00:00+09:00',
        status: 'COMPLETED', planVersion: 'v1', updatedAt: '2026-11-27T10:00:00+09:00'
      },
      {
        taskId: 'T-TODAY-DONE-NOBASLINE', orderId: 'O1', productModelZh: 'A', productModelJa: 'A', processZh: 'P', processJa: 'P',
        boothId: 'B02', plannedStart: '', plannedEnd: '',
        actualStart: '2026-11-27T09:00:00+09:00', actualEnd: '2026-11-27T11:00:00+09:00',
        status: 'COMPLETED', planVersion: 'v1', updatedAt: '2026-11-27T11:00:00+09:00'
      },
      {
        taskId: 'T-TOMORROW', orderId: 'O1', productModelZh: 'A', productModelJa: 'A', processZh: 'P', processJa: 'P',
        boothId: 'B03', plannedStart: '2026-11-28T08:00:00+09:00', plannedEnd: '2026-11-28T10:00:00+09:00',
        status: 'NOT_STARTED', planVersion: 'v1', updatedAt: '2026-11-27T10:00:00+09:00'
      }
    ];
    const k01 = calculateK01(tasks, snapshotTimeJst);
    expect(k01.totalValidTasks).toBe(2);
    expect(k01.completedTasks).toBe(2);

    // K02: counts both today's completed tasks, computes deviation only for tasks with valid baseline
    const k02 = calculateK02(tasks, snapshotTimeJst);
    expect(k02.finishedTaskCount).toBe(2);
    expect(k02.overallDeviationRate).toBe(0);

    // K02 with only missing-baseline completed task -> finishedTaskCount=1, overallDeviationRate=null
    const k02Missing = calculateK02([tasks[2]], snapshotTimeJst);
    expect(k02Missing.finishedTaskCount).toBe(1);
    expect(k02Missing.overallDeviationRate).toBeNull();

    // K04: deduplicates activeUnitCount across multiple records for same unit, excludes 0-active & other dates
    const activities: ResourceActivity[] = [
      { resourceId: 'B01', date: '2026-11-27', standardAvailableMinutes: 240, activeIntervals: [[0, 120]] },
      { resourceId: 'B01', date: '2026-11-27', standardAvailableMinutes: 240, activeIntervals: [[120, 240]] },
      { resourceId: 'B02', date: '2026-11-27', standardAvailableMinutes: 480, activeIntervals: [] },
      { resourceId: 'B03', date: '2026-11-26', standardAvailableMinutes: 480, activeIntervals: [[0, 300]] }
    ];
    const k04 = calculateK04(activities, undefined, snapshotTimeJst);
    expect(k04.activeUnitCount).toBe(1);
    expect(k04.totalAvailableMinutes).toBe(960);
    expect(k04.totalActiveMinutes).toBe(240);
    expect(k04.utilizationRate).toBe(25);

    // K08: currentUnresolvedCount includes yesterday's OPEN/PROCESSING; todayIncidentCount includes today's CLOSED
    const incidents: UnifiedIncident[] = [
      {
        incidentId: 'INC-YEST-OPEN', boothId: 'B01', category: 'DEFECT', summaryZh: '昨日未闭环', summaryJa: '昨日未閉',
        occurrenceTime: '2026-11-26T15:00:00+09:00', status: 'PROCESSING',
        responsibleDeptZh: '品保', responsibleDeptJa: '品保', updatedAt: '2026-11-27T09:00:00+09:00'
      },
      {
        incidentId: 'INC-TODAY-CLOSED', boothId: 'B01', category: 'SHORTAGE', summaryZh: '今日已关闭', summaryJa: '本日完了',
        occurrenceTime: '2026-11-27T10:00:00+09:00', status: 'CLOSED',
        responsibleDeptZh: '物料', responsibleDeptJa: '資材', updatedAt: '2026-11-27T12:00:00+09:00'
      },
      {
        incidentId: 'INC-TODAY-OPEN', boothId: 'B02', category: 'DEFECT', summaryZh: '今日处理中', summaryJa: '本日対応中',
        occurrenceTime: '2026-11-27T14:00:00+09:00', status: 'OPEN',
        responsibleDeptZh: '品保', responsibleDeptJa: '品保', updatedAt: '2026-11-27T14:00:00+09:00'
      },
      // Duplicate ID should not be double counted
      {
        incidentId: 'INC-TODAY-OPEN', boothId: 'B02', category: 'DEFECT', summaryZh: '今日处理中重复', summaryJa: '本日対応中重複',
        occurrenceTime: '2026-11-27T14:00:00+09:00', status: 'OPEN',
        responsibleDeptZh: '品保', responsibleDeptJa: '品保', updatedAt: '2026-11-27T14:00:00+09:00'
      }
    ];
    const k08 = calculateK08(incidents, snapshotTimeJst);
    expect(k08.currentUnresolvedCount).toBe(2); // INC-YEST-OPEN + INC-TODAY-OPEN
    expect(k08.todayIncidentCount).toBe(2);     // INC-TODAY-CLOSED + INC-TODAY-OPEN
  });

  it('KPI Analysis upgraded business rules: K02 missing planned elapsed, K03 basis switch & missing vs 0, K04 null vs 0%, K06 cross-reason overlap union', () => {
    const snapshotTimeJst = INITIAL_SNAPSHOT.snapshotTimeJst;
    const scoped = getScopedData(INITIAL_SNAPSHOT, INITIAL_SCOPE);

    // 1. K02: unfinished task with missing plannedStart/plannedEnd still computes elapsedHours to snapshot
    const missingPlanTask: ProductionTask = {
      taskId: 'TASK-NO-PLAN', orderId: 'O1', productModelZh: '装置A', productModelJa: '装置A',
      processZh: '调试①', processJa: '調整①', boothId: 'INT-ADJ1-02',
      plannedStart: '', plannedEnd: '', actualStart: '2026-11-27T13:00:00+09:00',
      status: 'IN_PROGRESS', planVersion: 'v1', updatedAt: snapshotTimeJst
    };
    const k02MissingPlan = calculateK02([missingPlanTask], snapshotTimeJst);
    expect(k02MissingPlan.finishedTaskCount).toBe(0);
    expect(k02MissingPlan.calculableFinishedTaskCount).toBe(0);
    expect(k02MissingPlan.taskDetails[0].plannedDurationHours).toBeNull();
    expect(k02MissingPlan.taskDetails[0].elapsedHours).toBe(3);

    // 2. K03: planned vs standard basis switch recalculates totals; missing benchmark (TASK-R-SD-001) excluded from comparable total
    const k03Planned = calculateK03(scoped.tasks, scoped.laborBenchmarks, scoped.laborRecords, 'planned');
    const k03Standard = calculateK03(scoped.tasks, scoped.laborBenchmarks, scoped.laborRecords, 'standard');
    expect(k03Planned.totalBenchmarkHours).not.toBe(k03Standard.totalBenchmarkHours);
    expect(k03Planned.laborDeviationRate).not.toBe(k03Standard.laborDeviationRate);
    const missingBenchRow = k03Planned.taskBreakdown.find(r => r.taskId === 'TASK-R-SD-001');
    expect(missingBenchRow).toBeDefined();
    expect(missingBenchRow?.isComparable).toBe(false);
    expect(missingBenchRow?.benchmarkHours).toBeNull();
    expect(missingBenchRow?.actualLaborHours).toBe(4.83);
    expect(missingBenchRow?.diffHours).toBeNull();

    // K03: genuine 0 actual record is comparable, whereas missing actual record is NOT comparable
    const zeroRecK03 = calculateK03(
      [
        {
          taskId: 'T-ZERO', orderId: 'O1', productModelZh: 'A', productModelJa: 'A', processZh: 'P', processJa: 'P',
          boothId: 'B01', plannedStart: '2026-11-27T08:00:00+09:00', plannedEnd: '2026-11-27T10:00:00+09:00',
          status: 'IN_PROGRESS', planVersion: 'v1', updatedAt: snapshotTimeJst
        }
      ],
      [{ taskId: 'T-ZERO', processZh: 'P', plannedLaborHours: 4, standardLaborHours: 3.5, unit: 'person-hours' }],
      [{ recordId: 'LR-ZERO', taskId: 'T-ZERO', workerId: 'W01', workDate: '2026-11-27', actualHours: 0, role: 'PRIMARY' }],
      'planned'
    );
    expect(zeroRecK03.comparableTaskCount).toBe(1);
    expect(zeroRecK03.taskBreakdown[0].actualLaborHours).toBe(0);
    expect(zeroRecK03.taskBreakdown[0].diffHours).toBe(-4);

    // 3. K04: available=0 -> null (—), available>0 & active=0 -> 0%, hierarchy includes 3F units
    const k04Edge = calculateK04(
      [
        { resourceId: 'R-NO-AVAIL', date: '2026-11-27', standardAvailableMinutes: 0, activeIntervals: [] },
        { resourceId: 'R-ZERO-ACT', date: '2026-11-27', standardAvailableMinutes: 480, activeIntervals: [] }
      ],
      undefined,
      snapshotTimeJst
    );
    expect(k04Edge.resourceBreakdown.find(r => r.resourceId === 'R-NO-AVAIL')?.rate).toBeNull();
    expect(k04Edge.resourceBreakdown.find(r => r.resourceId === 'R-ZERO-ACT')?.rate).toBe(0);

    const k04Hier = calculateK04Hierarchy(INITIAL_SNAPSHOT.booths, INITIAL_SNAPSHOT.zones, scoped.resourceActivities, snapshotTimeJst);
    expect(k04Hier.units.some(u => u.floorId === '3-3F' && u.boothId === 'INT-3F-SE2')).toBe(true);

    // 4. K06: INITIAL_SNAPSHOT TASK-OS-001 overlapping waits (10:00-10:30 & 10:20-10:50) -> union 50m, total 200m, cross-reason overlap flagged
    const k06 = calculateK06(scoped.interruptions, snapshotTimeJst);
    expect(k06.totalEventCount).toBe(4);
    expect(k06.ongoingEventCount).toBe(2);
    expect(k06.totalDeduplicatedMinutes).toBe(200);
    expect(k06.reasonSumMinutes).toBe(210);
    expect(k06.hasCrossReasonOverlap).toBe(true);

    // 5. Chinese fixture copy contains no "初动"
    for (const inc of INITIAL_SNAPSHOT.incidents) {
      expect(inc.summaryZh.includes('初动')).toBe(false);
    }
    for (const def of INITIAL_SNAPSHOT.defects) {
      expect((def.mesInitialActionNoteZh || '').includes('初动')).toBe(false);
    }

    // 6. P0-01: Defect duration strictly bounded by snapshotTimeJst (never system Date.now())
    const elo013 = INITIAL_SNAPSHOT.defects.find(d => d.incidentId === 'E-LO-013')!;
    const k09Ongoing = calculateK09ForDefect(elo013, snapshotTimeJst);
    expect(k09Ongoing.responseMinutes).toBe(13);
    expect(k09Ongoing.processingMinutes).toBe(42);
    expect(k09Ongoing.isProcessingOngoing).toBe(true);
    expect(k09Ongoing.totalDurationMinutes).toBe(55);
    expect(k09Ongoing.totalStatusMode).toBe('ONGOING');

    // Time anomaly guard: snapshot earlier than occurrence returns null (no negative / NaN / 30300)
    const k09Invalid = calculateK09ForDefect(elo013, '2026-11-27T14:00:00+09:00');
    expect(k09Invalid.totalDurationMinutes).toBeNull();
    expect(k09Invalid.responseMinutes).toBeNull();

    // 7. P0-02: Z-ADJ1 (2F 调试区①) exact zone utilization = 365 / 960 = 38.0% (24 units, 2 measured)
    const adj1Zone = k04Hier.zones.find(z => z.zoneId === 'Z-ADJ1')!;
    expect(adj1Zone.unitCount).toBe(24);
    expect(adj1Zone.measuredUnitCount).toBe(2);
    expect(adj1Zone.activeMinutes).toBe(365);
    expect(adj1Zone.availableMinutes).toBe(960);
    expect(adj1Zone.rate).toBe(38);
  });
});

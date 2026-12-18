import { describe, it, expect } from 'vitest';
import { diagnoseWorkerForTask } from '../src/metrics/calculations';
import { WorkerProfile, TaskSkillRequirement } from '../src/domain/types';
import { INITIAL_SNAPSHOT } from '../src/data/fixtures';
import { getBoothDisplayStatus, getEffectiveBoothIds, resolveBoothTaskContext } from '../src/domain/query';

describe('K13b Skill Diagnosis Test (Section 8.4 & 10.2)', () => {
  const req: TaskSkillRequirement = {
    taskId: 'TASK-SUB-004',
    processZh: '配管装配',
    requiredSkills: [
      { skillCode: 'SK-PIP-01', skillNameZh: '配管连接', skillNameJa: '配管接続', minimumLevel: 3 },
      { skillCode: 'SK-MEC-01', skillNameZh: '机械装配', skillNameJa: '機械組立', minimumLevel: 2 }
    ],
    requiredCertCodes: ['QC-GAS-01']
  };

  it('Worker 1 (Sato Kenichi W03) meets all requirements -> MEETS_REQUIREMENTS', () => {
    const sato: WorkerProfile = {
      workerId: 'W03', nameZh: '佐藤 健一', nameJa: '佐藤 健一', orgZh: '制造二部', orgJa: '製造二部',
      roleZh: '主装配技师', roleJa: '主組立技師', avatarSeed: 'W03',
      skills: [
        { skillCode: 'SK-PIP-01', skillNameZh: '配管连接', skillNameJa: '配管接続', level: 4, evaluatedAt: '2026-10-01' },
        { skillCode: 'SK-MEC-01', skillNameZh: '机械装配', skillNameJa: '機械組立', level: 4, evaluatedAt: '2026-10-01' }
      ],
      qualifications: [
        { certCode: 'QC-GAS-01', certNameZh: '高压气体制造保安资格', certNameJa: '高圧ガス製造保安責任者', validUntil: '2027-12-31', isValid: true }
      ],
      updatedAt: '2026-11-20T10:00:00+09:00'
    };

    const res = diagnoseWorkerForTask(sato, req, '2026-11-27T16:00:00+09:00');
    expect(res.overallStatus).toBe('MEETS_REQUIREMENTS');
    expect(res.skillRows.every(r => r.isMet)).toBe(true);
    expect(res.certRows.every(c => c.isValid)).toBe(true);
  });

  it('Worker 2 (Tanaka Yuta W04) has piping deficiency (Level 2 < 3) -> GAP_DETECTED', () => {
    const tanaka: WorkerProfile = {
      workerId: 'W04', nameZh: '田中 裕太', nameJa: '田中 裕太', orgZh: '制造二部', orgJa: '製造二部',
      roleZh: '辅助装配工', roleJa: '補助作業者', avatarSeed: 'W04',
      skills: [
        { skillCode: 'SK-PIP-01', skillNameZh: '配管连接', skillNameJa: '配管接続', level: 2, evaluatedAt: '2026-08-15' },
        { skillCode: 'SK-MEC-01', skillNameZh: '机械装配', skillNameJa: '機械組立', level: 3, evaluatedAt: '2026-08-15' }
      ],
      qualifications: [
        { certCode: 'QC-GAS-01', certNameZh: '高压气体制造保安资格', certNameJa: '高圧ガス製造保安責任者', validUntil: '2027-12-31', isValid: true }
      ],
      updatedAt: '2026-11-20T10:00:00+09:00'
    };

    const res = diagnoseWorkerForTask(tanaka, req, '2026-11-27T16:00:00+09:00');
    expect(res.overallStatus).toBe('GAP_DETECTED');
    const pipRow = res.skillRows.find(r => r.skillCode === 'SK-PIP-01');
    expect(pipRow?.isMet).toBe(false);
    expect(pipRow?.actualLevel).toBe(2);
    expect(pipRow?.requiredLevel).toBe(3);
  });

  it('Worker with missing profile (Takahashi Takumi W08) -> DATA_PENDING (not failed)', () => {
    const takahashi: WorkerProfile = {
      workerId: 'W08', nameZh: '高桥 拓海', nameJa: '高橋 拓海', orgZh: '派遣课', orgJa: '派遣課',
      roleZh: '作业员', roleJa: '作業員', avatarSeed: 'W08',
      skills: [], qualifications: [], hasMissingProfile: true,
      updatedAt: '2026-11-27T08:00:00+09:00'
    };

    const res = diagnoseWorkerForTask(takahashi, req, '2026-11-27T16:00:00+09:00');
    expect(res.overallStatus).toBe('DATA_PENDING');
  });

  it('Expired qualification -> GAP_DETECTED', () => {
    const worker: WorkerProfile = {
      workerId: 'W99', nameZh: '测试人员', nameJa: 'テスト', orgZh: '制造部', orgJa: '製造部',
      roleZh: '技师', roleJa: '技師', avatarSeed: 'W99',
      skills: [
        { skillCode: 'SK-PIP-01', skillNameZh: '配管连接', skillNameJa: '配管接続', level: 4, evaluatedAt: '2026-10-01' },
        { skillCode: 'SK-MEC-01', skillNameZh: '机械装配', skillNameJa: '機械組立', level: 4, evaluatedAt: '2026-10-01' }
      ],
      qualifications: [
        { certCode: 'QC-GAS-01', certNameZh: '高压气体制造保安资格', certNameJa: '高圧ガス製造保安責任者', validUntil: '2025-10-31', isValid: false }
      ],
      updatedAt: '2026-11-20T10:00:00+09:00'
    };

    const res = diagnoseWorkerForTask(worker, req, '2026-11-27T16:00:00+09:00');
    expect(res.overallStatus).toBe('GAP_DETECTED');
    const certRow = res.certRows.find(c => c.certCode === 'QC-GAS-01');
    expect(certRow?.isValid).toBe(false);
  });
});

describe('INITIAL_SNAPSHOT WORKING booths skill coverage', () => {
  it('provides >= 3 matched-scale skills for most WORKING tasks and reserves exactly 2 exception units', () => {
    const workingBooths = INITIAL_SNAPSHOT.booths.filter(
      b => getBoothDisplayStatus(b.boothId, INITIAL_SNAPSHOT) === 'WORKING'
    );
    expect(workingBooths.length).toBeGreaterThan(0);

    const taskIdsSeen = new Set<string>();
    const missingProfileBooths = new Set<string>();
    const noReqTaskIds = new Set<string>();
    const statuses = new Set<string>();

    for (const booth of workingBooths) {
      const ctx = resolveBoothTaskContext(booth.boothId, INITIAL_SNAPSHOT.tasks, INITIAL_SNAPSHOT.booths);
      const task = ctx.primaryTask;
      expect(task).toBeDefined();
      if (!task || taskIdsSeen.has(task.taskId)) continue;
      taskIdsSeen.add(task.taskId);

      const effectiveIds = getEffectiveBoothIds(booth.boothId, INITIAL_SNAPSHOT.booths);
      const workers = INITIAL_SNAPSHOT.assignments
        .filter(a => effectiveIds.includes(a.boothId))
        .map(a => INITIAL_SNAPSHOT.workers.find(w => w.workerId === a.workerId)!)
        .filter(Boolean);
      expect(workers.length).toBeGreaterThan(0);

      const req = INITIAL_SNAPSHOT.taskRequirements.find(r => r.taskId === task.taskId);
      if (!req) {
        noReqTaskIds.add(task.taskId);
        for (const w of workers) {
          const diag = diagnoseWorkerForTask(w, undefined, INITIAL_SNAPSHOT.snapshotTimeJst);
          expect(diag.overallStatus).toBe('DATA_PENDING');
        }
        continue;
      }

      for (const w of workers) {
        const diag = diagnoseWorkerForTask(w, req, INITIAL_SNAPSHOT.snapshotTimeJst);
        statuses.add(diag.overallStatus);
        if (w.hasMissingProfile) {
          missingProfileBooths.add(booth.boothId);
          expect(diag.overallStatus).toBe('DATA_PENDING');
        } else {
          expect(diag.skillRows.length).toBeGreaterThanOrEqual(3);
          const overlappingValid = diag.skillRows.filter(r => r.actualLevel !== null && r.requiredLevel > 0);
          expect(overlappingValid.length).toBeGreaterThanOrEqual(3);
        }
      }
    }

    expect(missingProfileBooths.size).toBe(1);
    expect(noReqTaskIds.size).toBe(1);
    expect(statuses.has('MEETS_REQUIREMENTS')).toBe(true);
    expect(statuses.has('GAP_DETECTED')).toBe(true);
    expect(statuses.has('DATA_PENDING')).toBe(true);
  });
});

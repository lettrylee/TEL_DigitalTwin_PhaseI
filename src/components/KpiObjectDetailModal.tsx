import React, { useEffect } from 'react';
import { useI18n } from '../i18n';
import { useTheme } from '../theme';
import { DataSnapshot } from '../domain/types';
import {
  getActiveBoothWorkers,
  getBoothDisplayStatus
} from '../domain/query';
import { formatTokyoDateTime } from '../domain/time';
import {
  calculateK02,
  calculateK03,
  calculateK04,
  calculateK04UnitIntervalAudit,
  calculateK06,
  LaborBasis as CalcLaborBasis
} from '../metrics/calculations';
import { getStatusColor } from '../theme/tokens';
import { AiAnalysisPanel } from './AiAnalysisPanel';
import { WorkerSkillProfileContent } from './WorkerDrawer';
import { ShortageModal } from './ShortageModal';
import { DefectModal } from './DefectModal';
import { IncidentDetailModal } from './IncidentDetailModal';
import {
  X,
  MapPin,
  ArrowLeft,
  ClipboardList,
  Clock,
  Users,
  AlertTriangle,
  User,
  Activity,
  ChevronRight
} from 'lucide-react';

export type KpiObjectTarget =
  | { kind: 'TASK'; taskId: string }
  | { kind: 'BOOTH'; boothId: string }
  | { kind: 'WORKER'; workerId: string; taskId?: string }
  | { kind: 'INTERRUPTION'; interruptionId: string }
  | { kind: 'INCIDENT'; incidentId: string };

interface KpiObjectDetailModalProps {
  target: KpiObjectTarget;
  snapshot: DataSnapshot;
  laborBasis: CalcLaborBasis;
  canGoBack: boolean;
  onGoBack: () => void;
  onOpenTarget: (next: KpiObjectTarget) => void;
  onLocateBooth: (boothId: string) => void;
  onClose: () => void;
}

function getFloorBadge(floorId?: string): string {
  return floorId === '3-3F' ? '3F' : '2F';
}

export const KpiObjectDetailModal: React.FC<KpiObjectDetailModalProps> = ({
  target,
  snapshot,
  laborBasis,
  canGoBack,
  onGoBack,
  onOpenTarget,
  onLocateBooth,
  onClose
}) => {
  const { lang, t } = useI18n();
  const { theme } = useTheme();
  const isJa = lang === 'ja-JP';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Delegate INCIDENT directly to existing rich modals (ShortageModal / DefectModal / IncidentDetailModal)
  if (target.kind === 'INCIDENT') {
    const inc = snapshot.incidents.find(i => i.incidentId === target.incidentId);
    if (!inc) return null;
    if (inc.category === 'SHORTAGE') {
      const shortage = snapshot.shortages.find(s => s.incidentId === inc.incidentId);
      if (shortage) {
        return (
          <ShortageModal
            shortage={shortage}
            incident={inc}
            interruptions={snapshot.interruptions}
            snapshot={snapshot}
            onClose={onClose}
          />
        );
      }
    }
    if (inc.category === 'DEFECT') {
      const defect = snapshot.defects.find(d => d.incidentId === inc.incidentId);
      if (defect) {
        return (
          <DefectModal
            defect={defect}
            incident={inc}
            snapshot={snapshot}
            onClose={onClose}
          />
        );
      }
    }
    return (
      <IncidentDetailModal
        incident={inc}
        snapshot={snapshot}
        onClose={onClose}
      />
    );
  }

  // WORKER detail modal
  if (target.kind === 'WORKER') {
    const worker = snapshot.workers.find(w => w.workerId === target.workerId);
    if (!worker) return null;
    const task = target.taskId ? snapshot.tasks.find(tk => tk.taskId === target.taskId) : undefined;
    const requirement = task ? snapshot.taskRequirements.find(r => r.taskId === task.taskId) : undefined;

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 select-none">
        <div
          data-testid="kpi-object-modal"
          className="relative flex max-h-[90vh] w-full max-w-2xl flex-col rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden text-sm text-[var(--text-secondary)]"
        >
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-subtle)] px-5">
            <div className="flex items-center space-x-2.5 min-w-0">
              {canGoBack && (
                <button
                  type="button"
                  onClick={onGoBack}
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  title={isJa ? '戻る' : '返回上一级'}
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
              )}
              <User className="h-5 w-5 text-[var(--accent-working-text)] shrink-0" />
              <h3 className="text-base font-bold text-[var(--text-primary)] truncate">
                {isJa ? worker.nameJa : worker.nameZh}
              </h3>
              <span className="font-mono text-xs text-[var(--text-muted)] shrink-0">
                {worker.workerId} · {isJa ? worker.orgJa : worker.orgZh}
              </span>
            </div>
            <button onClick={onClose} className="rounded p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            <WorkerSkillProfileContent
              worker={worker}
              task={task}
              requirement={requirement}
              snapshot={snapshot}
            />
          </div>
          <div className="flex justify-end border-t border-[var(--border-default)] bg-[var(--bg-subtle)] px-5 py-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-1.5 font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              {t('close')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // TASK detail modal
  if (target.kind === 'TASK') {
    const task = snapshot.tasks.find(tk => tk.taskId === target.taskId);
    if (!task) return null;
    const booth = snapshot.booths.find(b => b.boothId === task.boothId);
    const zone = booth ? snapshot.zones.find(z => z.zoneId === booth.zoneId) : undefined;
    const k02Row = calculateK02([task], snapshot.snapshotTimeJst).taskDetails[0];
    const k03Row = calculateK03([task], snapshot.laborBenchmarks, snapshot.laborRecords, laborBasis).taskBreakdown[0];
    const taskAssignments = snapshot.assignments.filter(a => a.taskId === task.taskId);
    const taskWorkers = Array.from(
      new Map(
        taskAssignments
          .map(a => snapshot.workers.find(w => w.workerId === a.workerId))
          .filter((w): w is NonNullable<typeof w> => Boolean(w))
          .map(w => [w.workerId, w])
      ).values()
    );
    const taskInterruptions = snapshot.interruptions.filter(i => i.taskId === task.taskId);
    const taskIncidents = snapshot.incidents.filter(i => i.taskId === task.taskId && !i.isCancelled);
    const statusColor = getStatusColor(task.status, theme);

    const evidenceIds = [
      task.taskId,
      ...(booth ? [booth.boothId] : []),
      ...(k03Row?.recordIds ?? []),
      ...taskInterruptions.map(i => i.interruptionId),
      ...taskIncidents.map(i => i.incidentId)
    ];

    const summaryContext = isJa
      ? `タスク ${task.taskId}（${task.processJa}・${t(task.status as any)}）。計画工期 ${k02Row?.plannedDurationHours ?? '—'}h、実績/経過 ${k02Row?.actualDurationHours ?? k02Row?.elapsedHours ?? '—'}h；工数基準 ${k03Row?.benchmarkHours ?? '—'}人時、実績 ${k03Row?.actualLaborHours ?? '—'}人時。`
      : `任务 ${task.taskId}（${task.processZh} · ${t(task.status as any)}）。计划历时 ${k02Row?.plannedDurationHours ?? '—'}h，实际/已用历时 ${k02Row?.actualDurationHours ?? k02Row?.elapsedHours ?? '—'}h；工数基准 ${k03Row?.benchmarkHours ?? '—'} 人时，实际工数 ${k03Row?.actualLaborHours ?? '—'} 人时。`;

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 select-none">
        <div
          data-testid="kpi-object-modal"
          className="relative flex max-h-[90vh] w-full max-w-3xl flex-col rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden text-sm text-[var(--text-secondary)]"
        >
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-subtle)] px-5">
            <div className="flex items-center space-x-2.5 min-w-0">
              {canGoBack && (
                <button
                  type="button"
                  onClick={onGoBack}
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
              )}
              <ClipboardList className="h-5 w-5 text-[var(--accent-working-text)] shrink-0" />
              <h3 className="text-base font-bold text-[var(--text-primary)] font-mono">{task.taskId}</h3>
              <span
                className="rounded px-2 py-0.5 text-xs font-bold whitespace-nowrap"
                style={{ color: statusColor, backgroundColor: `${statusColor}20`, border: `1px solid ${statusColor}` }}
              >
                {t(task.status as any)}
              </span>
            </div>
            <div className="flex items-center space-x-2">
              {booth && (
                <button
                  type="button"
                  onClick={() => onLocateBooth(booth.boothId)}
                  className="inline-flex items-center gap-1 rounded border border-[var(--accent-working-border)] bg-[var(--accent-working-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-working-text)] hover:opacity-90"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  <span>{t('locateIn3D')}</span>
                </button>
              )}
              <button onClick={onClose} className="rounded p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Basic Info */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-3.5">
              <div>
                <div className="text-xs text-[var(--text-muted)]">{isJa ? 'オーダー / 製品' : '订单 / 产品'}</div>
                <div className="mt-0.5 font-mono font-semibold text-[var(--text-primary)]">
                  {task.orderId} · {isJa ? task.productModelJa : task.productModelZh}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">{isJa ? '工程' : '工序'}</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {isJa ? task.processJa : task.processZh}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">{isJa ? 'フロア / エリア' : '楼层 / 区域'}</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {zone ? (isJa ? zone.nameJa : zone.nameZh) : (booth ? getFloorBadge(booth.floorId) : '—')}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">{isJa ? '作業ユニット' : '工作单元'}</div>
                {booth ? (
                  <button
                    type="button"
                    onClick={() => onOpenTarget({ kind: 'BOOTH', boothId: booth.boothId })}
                    className="mt-0.5 inline-flex items-center gap-1 font-mono font-bold text-[var(--accent-working-text)] hover:underline"
                  >
                    <span>{booth.displayCode || booth.boothId}</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <div className="mt-0.5 font-mono text-[var(--text-muted)]">{task.boothId}</div>
                )}
              </div>
            </div>

            {/* Schedule & Duration */}
            <div className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)]">
                <Clock className="h-4 w-4 text-[var(--accent-working-text)]" />
                <span>{isJa ? '工期・所要時間' : '工期与历时核算'}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <div className="text-[var(--text-muted)]">{t('plannedWindow')}</div>
                  <div className="font-mono text-[var(--text-primary)] mt-0.5">
                    {formatTokyoDateTime(task.plannedStart)} ~ {formatTokyoDateTime(task.plannedEnd)}
                  </div>
                </div>
                <div>
                  <div className="text-[var(--text-muted)]">{t('actualWindow')}</div>
                  <div className="font-mono text-[var(--text-primary)] mt-0.5">
                    {task.actualStart ? formatTokyoDateTime(task.actualStart) : '—'} ~ {task.actualEnd ? formatTokyoDateTime(task.actualEnd) : (isJa ? '進行中' : '进行中')}
                  </div>
                </div>
                <div>
                  <div className="text-[var(--text-muted)]">{isJa ? '計画 / 実績(経過)' : '计划 / 实际(已用)'}</div>
                  <div className="font-mono font-bold text-[var(--text-primary)] mt-0.5">
                    {k02Row?.plannedDurationHours !== null && k02Row?.plannedDurationHours !== undefined ? `${k02Row.plannedDurationHours}h` : '—'}
                    {' / '}
                    {k02Row?.isCompleted
                      ? (k02Row.actualDurationHours !== null ? `${k02Row.actualDurationHours}h` : '—')
                      : (k02Row?.elapsedHours !== null && k02Row?.elapsedHours !== undefined ? `${k02Row.elapsedHours}h` : '—')}
                  </div>
                </div>
                <div>
                  <div className="text-[var(--text-muted)]">{t('durationDiff')}</div>
                  <div className="font-mono font-bold text-[var(--text-primary)] mt-0.5">
                    {k02Row?.durationDiffHours !== null && k02Row?.durationDiffHours !== undefined
                      ? `${k02Row.durationDiffHours > 0 ? '+' : ''}${k02Row.durationDiffHours}h (${k02Row.deviationRate! > 0 ? '+' : ''}${k02Row.deviationRate}%)`
                      : '—'}
                  </div>
                </div>
              </div>
              {k02Row?.invalidReasonZh && (
                <div className="text-xs text-[var(--text-muted)]">
                  ※ {isJa ? k02Row.invalidReasonJa : k02Row.invalidReasonZh}
                </div>
              )}
            </div>

            {/* Labor Records & Benchmark */}
            <div className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)]">
                  <Users className="h-4 w-4 text-[var(--accent-working-text)]" />
                  <span>{isJa ? '工数基準・実績工数明細（人時）' : '工数基准与实际工时记录（人时）'}</span>
                </div>
                <span className="text-xs text-[var(--text-muted)]">
                  {laborBasis === 'standard'
                    ? (isJa ? '現在基準：標準工数' : '当前口径：标准工数')
                    : (isJa ? '現在基準：計画工数' : '当前口径：计划工数')}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <div className="text-[var(--text-muted)]">{isJa ? '計画工数' : '计划工数'}</div>
                  <div className="font-mono font-bold text-[var(--text-primary)] mt-0.5">
                    {k03Row?.plannedLaborHours !== null && k03Row?.plannedLaborHours !== undefined ? `${k03Row.plannedLaborHours} ${isJa ? '人時' : '人时'}` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[var(--text-muted)]">{isJa ? '標準工数' : '标准工数'}</div>
                  <div className="font-mono font-bold text-[var(--text-primary)] mt-0.5">
                    {k03Row?.standardLaborHours !== null && k03Row?.standardLaborHours !== undefined ? `${k03Row.standardLaborHours} ${isJa ? '人時' : '人时'}` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[var(--text-muted)]">{t('actualHours')}</div>
                  <div className="font-mono font-bold text-[var(--text-primary)] mt-0.5">
                    {k03Row?.hasActualRecords && k03Row.actualLaborHours !== null ? `${k03Row.actualLaborHours} ${isJa ? '人時' : '人时'}` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[var(--text-muted)]">{t('hoursDiff')}</div>
                  <div className="font-mono font-bold text-[var(--text-primary)] mt-0.5">
                    {k03Row?.isComparable && k03Row.diffHours !== null
                      ? `${k03Row.diffHours > 0 ? '+' : ''}${k03Row.diffHours} (${k03Row.rate! > 0 ? '+' : ''}${k03Row.rate}%)${
                          task.status !== 'COMPLETED' && k03Row.diffHours < 0
                            ? (isJa ? '（未完了・投入中）' : '（任务未完成）')
                            : ''
                        }`
                      : '—'}
                  </div>
                </div>
              </div>
              {k03Row?.missingReasonZh && (
                <div className="rounded bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--accent-exception-text)] border border-[var(--border-subtle)]">
                  ※ {isJa ? k03Row.missingReasonJa : k03Row.missingReasonZh}
                </div>
              )}

              {k03Row && k03Row.records.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-default)] text-[var(--text-muted)]">
                        <th className="py-1.5">{isJa ? '記録ID' : '记录ID'}</th>
                        <th className="py-1.5">{isJa ? '作業者' : '作业人员'}</th>
                        <th className="py-1.5">{isJa ? '日付' : '日期'}</th>
                        <th className="py-1.5">{isJa ? '役割' : '角色'}</th>
                        <th className="py-1.5 text-right">{isJa ? '実績人時' : '实报人时'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {k03Row.records.map(rec => {
                        const w = snapshot.workers.find(x => x.workerId === rec.workerId);
                        return (
                          <tr key={rec.recordId}>
                            <td className="py-1.5 font-mono text-[var(--text-muted)]">{rec.recordId}</td>
                            <td className="py-1.5">
                              <button
                                type="button"
                                onClick={() => onOpenTarget({ kind: 'WORKER', workerId: rec.workerId, taskId: task.taskId })}
                                className="font-semibold text-[var(--accent-working-text)] hover:underline"
                              >
                                {w ? (isJa ? w.nameJa : w.nameZh) : rec.workerId} ({rec.workerId})
                              </button>
                            </td>
                            <td className="py-1.5 font-mono">{rec.workDate}</td>
                            <td className="py-1.5">{rec.role === 'PRIMARY' ? (isJa ? '主担当' : '主作业') : (isJa ? '補助' : '辅助')}</td>
                            <td className="py-1.5 text-right font-mono font-bold text-[var(--text-primary)]">{rec.actualHours}h</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-xs text-[var(--text-muted)]">
                  {isJa ? '該当タスクの実績工数レコードはまだ登録されていません。' : '当前任务暂无已报实际工时记录（按记录ID去重统计，不以任务历时代替人工投入）。'}
                </div>
              )}
            </div>

            {/* Assigned Workers -> Skill Diagnosis Entry */}
            <div className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-3.5 space-y-2">
              <div className="text-sm font-bold text-[var(--text-primary)]">
                {isJa ? '担当作業者・スキル照合' : '关联作业人员与技能诊断'}
              </div>
              {taskWorkers.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {taskWorkers.map(w => (
                    <button
                      key={w.workerId}
                      type="button"
                      onClick={() => onOpenTarget({ kind: 'WORKER', workerId: w.workerId, taskId: task.taskId })}
                      className="inline-flex items-center gap-1.5 rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-working)] hover:text-[var(--accent-working-text)]"
                    >
                      <User className="h-3.5 w-3.5" />
                      <span>{isJa ? w.nameJa : w.nameZh}</span>
                      <span className="font-mono text-[var(--text-muted)]">({w.workerId})</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-[var(--text-muted)]">{t('noWorkerInBooth')}</div>
              )}
            </div>

            {/* Related Interruptions & Incidents */}
            {(taskInterruptions.length > 0 || taskIncidents.length > 0) && (
              <div className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-3.5 space-y-2">
                <div className="text-sm font-bold text-[var(--text-primary)]">
                  {isJa ? '関連する待機・異常記録' : '关联停工等待与异常记录'}
                </div>
                <div className="space-y-1.5">
                  {taskInterruptions.map(it => (
                    <button
                      key={it.interruptionId}
                      type="button"
                      onClick={() => onOpenTarget({ kind: 'INTERRUPTION', interruptionId: it.interruptionId })}
                      className="flex w-full items-center justify-between rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-left text-xs hover:bg-[var(--bg-hover)]"
                    >
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        [{it.interruptionId}] {isJa ? it.reasonJa : it.reasonZh}
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
                    </button>
                  ))}
                  {taskIncidents.map(inc => (
                    <button
                      key={inc.incidentId}
                      type="button"
                      onClick={() => onOpenTarget({ kind: 'INCIDENT', incidentId: inc.incidentId })}
                      className="flex w-full items-center justify-between rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-left text-xs hover:bg-[var(--bg-hover)]"
                    >
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        [{inc.mesIncidentId || inc.incidentId}] {isJa ? inc.summaryJa : inc.summaryZh}
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <AiAnalysisPanel
              targetKpi="TASK"
              objectId={task.taskId}
              scopeKey={`TASK::${task.taskId}::${laborBasis}`}
              snapshotTimeJst={snapshot.snapshotTimeJst}
              evidenceIds={evidenceIds}
              summaryContext={summaryContext}
            />
          </div>

          <div className="flex justify-end border-t border-[var(--border-default)] bg-[var(--bg-subtle)] px-5 py-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-1.5 font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              {t('close')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // BOOTH detail modal
  if (target.kind === 'BOOTH') {
    const booth = snapshot.booths.find(b => b.boothId === target.boothId);
    if (!booth) return null;
    const zone = snapshot.zones.find(z => z.zoneId === booth.zoneId);
    const status = getBoothDisplayStatus(booth.boothId, snapshot);
    const statusColor = getStatusColor(status, theme);
    const k04Unit = calculateK04(snapshot.resourceActivities, [booth.boothId], snapshot.snapshotTimeJst);
    const k04Audit = calculateK04UnitIntervalAudit(snapshot.resourceActivities, booth.boothId, snapshot.snapshotTimeJst);
    const boothTasks = snapshot.tasks.filter(tk => tk.boothId === booth.boothId && !tk.isCancelled && tk.status !== 'CANCELLED');
    const activeWorkers = getActiveBoothWorkers(booth.boothId, snapshot);
    const boothIncidents = snapshot.incidents.filter(i => i.boothId === booth.boothId && !i.isCancelled);
    const primaryTask = boothTasks.find(tk => tk.status === 'IN_PROGRESS' || tk.status === 'INTERRUPTED') ?? boothTasks[0];

    const evidenceIds = [
      booth.boothId,
      ...boothTasks.map(tk => tk.taskId),
      ...activeWorkers.map(aw => aw.worker.workerId),
      ...boothIncidents.map(i => i.incidentId)
    ];

    const summaryContext = isJa
      ? `${booth.nameJa}（状態：${t(status as any)}）。本日稼働 ${k04Unit.totalActiveMinutes}分 / 基準 ${k04Unit.totalAvailableMinutes}分（稼働率 ${k04Unit.utilizationRate !== null ? `${k04Unit.utilizationRate}%` : '—'}）、現在在場作業者 ${activeWorkers.length} 名。`
      : `${booth.nameZh}（当前状态：${t(status as any)}）。本日有效作业 ${k04Unit.totalActiveMinutes} 分钟 / 可用 ${k04Unit.totalAvailableMinutes} 分钟（稼动率 ${k04Unit.utilizationRate !== null ? `${k04Unit.utilizationRate}%` : '—'}），当前在场人员 ${activeWorkers.length} 名。`;

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 select-none">
        <div
          data-testid="kpi-object-modal"
          className="relative flex max-h-[90vh] w-full max-w-3xl flex-col rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden text-sm text-[var(--text-secondary)]"
        >
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-subtle)] px-5">
            <div className="flex items-center space-x-2.5 min-w-0">
              {canGoBack && (
                <button
                  type="button"
                  onClick={onGoBack}
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
              )}
              <Activity className="h-5 w-5 text-[var(--accent-working-text)] shrink-0" />
              <h3 className="text-base font-bold text-[var(--text-primary)] truncate">
                {isJa ? booth.nameJa : booth.nameZh}
              </h3>
              <span
                className="rounded px-2 py-0.5 text-xs font-bold whitespace-nowrap"
                style={{ color: statusColor, backgroundColor: `${statusColor}20`, border: `1px solid ${statusColor}` }}
              >
                {t(status as any)}
              </span>
            </div>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                data-testid="kpi-locate-3d-btn"
                onClick={() => onLocateBooth(booth.boothId)}
                className="inline-flex items-center gap-1 rounded border border-[var(--accent-working-border)] bg-[var(--accent-working-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-working-text)] hover:opacity-90"
              >
                <MapPin className="h-3.5 w-3.5" />
                <span>{t('locateIn3D')}</span>
              </button>
              <button onClick={onClose} className="rounded p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-3.5">
              <div>
                <div className="text-xs text-[var(--text-muted)]">{isJa ? 'フロア / エリア' : '楼层 / 区域'}</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {zone ? (isJa ? zone.nameJa : zone.nameZh) : getFloorBadge(booth.floorId)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">{isJa ? '区画コード' : '地板编号'}</div>
                <div className="mt-0.5 font-mono font-bold text-[var(--text-primary)]">{booth.displayCode || booth.boothId}</div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">{isJa ? '有効作業 / 可用分' : '有效作业 / 可用分钟'}</div>
                <div className="mt-0.5 font-mono font-bold text-[var(--text-primary)]">
                  {k04Unit.totalActiveMinutes} / {k04Unit.totalAvailableMinutes} min
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">{t('k04Title')}</div>
                <div className="mt-0.5 font-mono font-bold text-[var(--accent-working-text)]">
                  {k04Unit.utilizationRate !== null ? `${k04Unit.utilizationRate}%` : '—'}
                </div>
              </div>
            </div>

            {/* Activity Interval Audit Breakdown (Section 10.5) */}
            <div data-testid="booth-interval-audit" className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[var(--text-primary)]">
                  {isJa ? '稼働活動区間・算出根拠' : '活动区间核算依据'}
                </span>
                <span className="font-mono text-xs text-[var(--text-muted)]">
                  {k04Audit.hasActivityRecord
                    ? `${isJa ? '原始計' : '原始'} ${k04Audit.rawTotalMinutes}m − ${isJa ? '重複控除' : '重叠扣除'} ${k04Audit.overlapDeductedMinutes}m = ${isJa ? '有効' : '有效'} ${k04Audit.effectiveTotalMinutes}m / ${k04Audit.availableMinutes}m`
                    : (isJa ? '活動記録なし（未集計）' : '缺少活动区间记录（未纳入稼动统计）')}
                </span>
              </div>
              {k04Audit.rows.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-default)] text-[var(--text-muted)]">
                        <th className="py-1.5">#</th>
                        <th className="py-1.5">{isJa ? '開始時刻' : '开始时间'}</th>
                        <th className="py-1.5">{isJa ? '終了時刻' : '结束时间'}</th>
                        <th className="py-1.5 text-right">{isJa ? '原始時間' : '原始时长'}</th>
                        <th className="py-1.5 text-right">{isJa ? '重複控除' : '重叠扣除'}</th>
                        <th className="py-1.5 text-right">{isJa ? '有効時間' : '有效时长'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)] font-mono">
                      {k04Audit.rows.map(row => (
                        <tr key={row.index}>
                          <td className="py-1.5 text-[var(--text-muted)]">#{row.index}</td>
                          <td className="py-1.5 text-[var(--text-primary)]">{row.startLabel}</td>
                          <td className="py-1.5 text-[var(--text-primary)]">{row.endLabel}</td>
                          <td className="py-1.5 text-right">{row.rawMinutes} min</td>
                          <td className="py-1.5 text-right text-[var(--text-muted)]">{row.overlapDeductedMinutes} min</td>
                          <td className="py-1.5 text-right font-bold text-[var(--accent-working-text)]">{row.effectiveMinutes} min</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-xs text-[var(--text-muted)]">
                  {isJa
                    ? '本日の活動区間記録がないため、稼働率は「—」（算出対象外）として扱います。'
                    : '本日无有效活动区间记录，不直接认定为 0%，状态为缺少活动记录。'}
                </div>
              )}
            </div>

            {/* Tasks */}
            <div className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-3.5 space-y-2">
              <div className="text-sm font-bold text-[var(--text-primary)]">
                {isJa ? `関連タスク（${boothTasks.length} 件）` : `关联任务（${boothTasks.length} 条）`}
              </div>
              {boothTasks.length > 0 ? (
                <div className="space-y-1.5">
                  {boothTasks.map(tk => (
                    <button
                      key={tk.taskId}
                      type="button"
                      onClick={() => onOpenTarget({ kind: 'TASK', taskId: tk.taskId })}
                      className="flex w-full items-center justify-between rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-left text-xs hover:bg-[var(--bg-hover)]"
                    >
                      <span className="font-mono font-semibold text-[var(--text-primary)]">
                        {tk.taskId} · {isJa ? tk.processJa : tk.processZh}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                        <span>{t(tk.status as any)}</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-[var(--text-muted)]">{t('noTasksInBooth')}</div>
              )}
            </div>

            {/* On-site workers */}
            <div className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-3.5 space-y-2">
              <div className="text-sm font-bold text-[var(--text-primary)]">
                {isJa ? `現在在場作業者（${activeWorkers.length} 名）` : `当前在场作业人员（${activeWorkers.length} 名）`}
              </div>
              {activeWorkers.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {activeWorkers.map(item => (
                    <button
                      key={item.worker.workerId}
                      type="button"
                      onClick={() => onOpenTarget({ kind: 'WORKER', workerId: item.worker.workerId, taskId: primaryTask?.taskId })}
                      className="inline-flex items-center gap-1.5 rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-working)] hover:text-[var(--accent-working-text)]"
                    >
                      <User className="h-3.5 w-3.5" />
                      <span>{isJa ? item.worker.nameJa : item.worker.nameZh}</span>
                      <span className="font-mono text-[var(--text-muted)]">({item.worker.workerId})</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-[var(--text-muted)]">{t('noWorkerInBooth')}</div>
              )}
            </div>

            <AiAnalysisPanel
              targetKpi="BOOTH"
              objectId={booth.boothId}
              scopeKey={`BOOTH::${booth.boothId}`}
              snapshotTimeJst={snapshot.snapshotTimeJst}
              evidenceIds={evidenceIds}
              summaryContext={summaryContext}
            />
          </div>

          <div className="flex justify-end border-t border-[var(--border-default)] bg-[var(--bg-subtle)] px-5 py-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-1.5 font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              {t('close')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // INTERRUPTION detail modal
  const ev = snapshot.interruptions.find(i => i.interruptionId === target.interruptionId);
  if (!ev) return null;
  const booth = snapshot.booths.find(b => b.boothId === ev.boothId);
  const zone = booth ? snapshot.zones.find(z => z.zoneId === booth.zoneId) : undefined;
  const k06Single = calculateK06([ev], snapshot.snapshotTimeJst);
  const detail = k06Single.eventDetails[0];
  const assocInc = ev.associatedIncidentId
    ? snapshot.incidents.find(i => i.incidentId === ev.associatedIncidentId)
    : undefined;

  const evidenceIds = [
    ev.interruptionId,
    ...(ev.taskId ? [ev.taskId] : []),
    ...(ev.boothId ? [ev.boothId] : []),
    ...(assocInc ? [assocInc.incidentId] : [])
  ];

  const summaryContext = isJa
    ? `待機記録 ${ev.interruptionId}（${ev.reasonJa}）。開始 ${formatTokyoDateTime(ev.start)}、基準時点までの有効待機 ${detail?.effectiveDurationMinutes ?? ev.durationMinutes} 分（${detail?.isOngoingAtSnapshot ? '未復旧・継続中' : '復旧済'}）。`
    : `停工等待记录 ${ev.interruptionId}（${ev.reasonZh}）。开始于 ${formatTokyoDateTime(ev.start)}，截至快照有效等待 ${detail?.effectiveDurationMinutes ?? ev.durationMinutes} 分钟（${detail?.isOngoingAtSnapshot ? '持续中未恢复' : '已恢复'}）。`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 select-none">
      <div
        data-testid="kpi-object-modal"
        className="relative flex max-h-[90vh] w-full max-w-2xl flex-col rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden text-sm text-[var(--text-secondary)]"
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-subtle)] px-5">
          <div className="flex items-center space-x-2.5 min-w-0">
            {canGoBack && (
              <button
                type="button"
                onClick={onGoBack}
                className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <AlertTriangle className="h-5 w-5 text-[var(--accent-exception-text)] shrink-0" />
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              {isJa ? '作業中断・待機記録詳細' : '停工等待记录详情'}
            </h3>
            <span className="font-mono text-xs text-[var(--accent-exception-text)] font-semibold">{ev.interruptionId}</span>
          </div>
          <div className="flex items-center space-x-2">
            {booth && (
              <button
                type="button"
                onClick={() => onLocateBooth(booth.boothId)}
                className="inline-flex items-center gap-1 rounded border border-[var(--accent-working-border)] bg-[var(--accent-working-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-working-text)] hover:opacity-90"
              >
                <MapPin className="h-3.5 w-3.5" />
                <span>{t('locateIn3D')}</span>
              </button>
            )}
            <button onClick={onClose} className="rounded p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3.5 rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-4">
            <div className="col-span-2">
              <div className="text-xs text-[var(--text-muted)]">{isJa ? '中断・待機要因' : '停工等待原因'}</div>
              <div className="mt-0.5 font-bold text-[var(--text-primary)]">{isJa ? ev.reasonJa : ev.reasonZh}</div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">{isJa ? '作業ユニット' : '工作单元'}</div>
              {booth ? (
                <button
                  type="button"
                  onClick={() => onOpenTarget({ kind: 'BOOTH', boothId: booth.boothId })}
                  className="mt-0.5 font-semibold text-[var(--accent-working-text)] hover:underline"
                >
                  {zone ? `${isJa ? zone.nameJa : zone.nameZh} · ` : ''}{booth.displayCode || booth.boothId}
                </button>
              ) : (
                <div className="mt-0.5 text-[var(--text-muted)]">{ev.boothId || t('unmapped')}</div>
              )}
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">{isJa ? '関連タスク' : '关联任务'}</div>
              <button
                type="button"
                onClick={() => onOpenTarget({ kind: 'TASK', taskId: ev.taskId })}
                className="mt-0.5 font-mono font-semibold text-[var(--accent-working-text)] hover:underline"
              >
                {ev.taskId}
              </button>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">{isJa ? '開始時刻' : '开始时间'}</div>
              <div className="mt-0.5 font-mono text-[var(--text-primary)]">{formatTokyoDateTime(ev.start)}</div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">{isJa ? '復旧時刻' : '恢复时间'}</div>
              <div className="mt-0.5 font-mono text-[var(--text-primary)]">
                {ev.recovery ? formatTokyoDateTime(ev.recovery) : (isJa ? '未復旧（基準時点まで集計）' : '未恢复（计算至快照时点）')}
              </div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">{isJa ? '基準時点までの有効時間' : '截至快照有效时长'}</div>
              <div className="mt-0.5 font-mono font-bold text-[var(--accent-exception-text)]">
                {detail?.effectiveDurationMinutes ?? ev.durationMinutes} min
              </div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">{isJa ? '状態' : '状态'}</div>
              <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                {detail?.isOngoingAtSnapshot ? (isJa ? '継続中（未復旧）' : '持续中未恢复') : (isJa ? '復旧済' : '已恢复')}
              </div>
            </div>
          </div>

          <div className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-3.5 flex items-center justify-between">
            <div>
              <div className="text-xs text-[var(--text-muted)]">{isJa ? '関連異常イベント' : '关联异常记录'}</div>
              <div className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                {assocInc
                  ? `${assocInc.mesIncidentId || assocInc.incidentId} · ${isJa ? assocInc.summaryJa : assocInc.summaryZh}`
                  : (isJa ? '関連異常なし（待機記録単体として閲覧可能）' : '无关联异常记录（支持单独查看本条等待记录）')}
              </div>
            </div>
            {assocInc && (
              <button
                type="button"
                onClick={() => onOpenTarget({ kind: 'INCIDENT', incidentId: assocInc.incidentId })}
                className="shrink-0 rounded bg-[var(--accent-working)] px-3 py-1.5 text-xs font-semibold text-[var(--text-on-accent)] hover:opacity-90"
              >
                {t('viewDetail')}
              </button>
            )}
          </div>

          <AiAnalysisPanel
            targetKpi="INTERRUPTION"
            objectId={ev.interruptionId}
            scopeKey={`INTERRUPTION::${ev.interruptionId}`}
            snapshotTimeJst={snapshot.snapshotTimeJst}
            evidenceIds={evidenceIds}
            summaryContext={summaryContext}
          />
        </div>

        <div className="flex justify-end border-t border-[var(--border-default)] bg-[var(--bg-subtle)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-1.5 font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            {t('close')}
          </button>
        </div>
      </div>
    </div>
  );
};

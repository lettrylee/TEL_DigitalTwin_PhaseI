import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { useTheme } from '../theme';
import { BoothSpatial, DataSnapshot, WorkerProfile } from '../domain/types';
import {
  getBoothDisplayStatus,
  getEffectiveBoothIds,
  getActiveBoothWorkers,
  resolveBoothTaskContext,
  isIncidentUnresolved,
  normalizeIncidentStatus,
  sortIncidentsForManager
} from '../domain/query';
import { formatIncidentReportTime, formatSnapshotTime, isValidSnapshotTimestamp } from '../domain/time';
import { diffHours, diagnoseWorkerForTask, calculateK06 } from '../metrics/calculations';
import { getStatusColor } from '../theme/tokens';
import { X, User, ExternalLink, ArrowRight, ArrowLeft, AlertTriangle, Clock, ChevronsDown, ChevronsUp } from 'lucide-react';
import { WorkerSkillProfileContent } from './WorkerDrawer';
import { AiAnalysisPanel } from './AiAnalysisPanel';

interface StationDrawerProps {
  booth: BoothSpatial;
  snapshot: DataSnapshot;
  locatedIncidentId?: string | null;
  onReturnToIncidents?: () => void;
  onClose: () => void;
  onOpenShortage: (incidentId: string) => void;
  onOpenDefect: (incidentId: string) => void;
  onOpenWorker: (workerId: string) => void;
  onViewMoreIncidents?: (boothId: string) => void;
}

export const StationDrawer: React.FC<StationDrawerProps> = ({
  booth,
  snapshot,
  locatedIncidentId,
  onReturnToIncidents,
  onClose,
  onOpenShortage,
  onOpenDefect,
  onOpenWorker: _onOpenWorker,
  onViewMoreIncidents
}) => {
  const { lang, t } = useI18n();
  const { theme } = useTheme();
  const isJa = lang === 'ja-JP';

  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'INCIDENTS' | 'WORKERS'>('OVERVIEW');
  const [expandedWorkerId, setExpandedWorkerId] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const lastBoothIdRef = useRef<string | null>(null);

  const toggleWorkerSkill = (workerId: string) => {
    setExpandedWorkerId(prev => (prev === workerId ? null : workerId));
  };

  const displayStatus = getBoothDisplayStatus(booth.boothId, snapshot);
  const statusColor = getStatusColor(displayStatus, theme);

  const effectiveIds = getEffectiveBoothIds(booth.boothId, snapshot.booths);
  const matchesBooth = (id: string) => effectiveIds.includes(id);

  // Unified primary task & role resolution (matches FloatingBadge & OverviewPage)
  const taskCtx = resolveBoothTaskContext(booth.boothId, snapshot.tasks, snapshot.booths);
  const { primaryTask, taskRole, plannedTasks, recentTasks } = taskCtx;
  const taskRequirement = primaryTask
    ? snapshot.taskRequirements.find(r => r.taskId === primaryTask.taskId)
    : undefined;

  const boothTasks = snapshot.tasks.filter(t => matchesBooth(t.boothId) && !t.isCancelled && t.status !== 'CANCELLED');
  const boothIncidents = snapshot.incidents.filter(i => matchesBooth(i.boothId) && !i.isCancelled);
  const unresolvedIncidents = sortIncidentsForManager(boothIncidents.filter(isIncidentUnresolved));
  const boothInterruptions = snapshot.interruptions.filter(i => matchesBooth(i.boothId));
  const activeWorkers = getActiveBoothWorkers(booth.boothId, snapshot);
  const assignedWorkers: WorkerProfile[] = activeWorkers.map(item => item.worker);

  // Reuse the same drawer instance when switching booths; default-expand the first worker while preserving manual toggle on refresh
  useEffect(() => {
    if (lastBoothIdRef.current !== booth.boothId) {
      lastBoothIdRef.current = booth.boothId;
      setActiveTab('OVERVIEW');
      setExpandedWorkerId(assignedWorkers[0]?.workerId ?? null);
      if (bodyRef.current) {
        bodyRef.current.scrollTop = 0;
      }
    }
  }, [booth.boothId, assignedWorkers]);

  const boothSummaryContext = (() => {
    const boothName = isJa ? booth.nameJa : booth.nameZh;
    const statusText = t(displayStatus as any);
    const parts: string[] = [];

    if (primaryTask) {
      const procName = isJa ? primaryTask.processJa : primaryTask.processZh;
      const benchmark = snapshot.laborBenchmarks.find(b => b.taskId === primaryTask.taskId);
      const records = snapshot.laborRecords.filter(r => r.taskId === primaryTask.taskId && !r.isCancelled);
      const actualLabor = records.reduce((sum, r) => sum + r.actualHours, 0);
      const plannedDur = diffHours(primaryTask.plannedStart, primaryTask.plannedEnd);

      if (isJa) {
        parts.push(`タスク ${primaryTask.orderId}（${procName}）は「${t(primaryTask.status as any)}」、計画工期 ${plannedDur.toFixed(1)}h。`);
        if (benchmark || records.length > 0) {
          const planH = benchmark ? `${benchmark.plannedLaborHours}人時` : 'データなし';
          const actH = records.length > 0 ? `${actualLabor.toFixed(1)}人時` : 'データなし';
          parts.push(`工数：計画 ${planH}／実績 ${actH}。`);
        } else {
          parts.push('工数データ：基準・実績ともに未登録（データ欠損）。');
        }
      } else {
        parts.push(`当前任务 ${primaryTask.orderId}（${procName}）状态为「${t(primaryTask.status as any)}」，计划工期 ${plannedDur.toFixed(1)}h。`);
        if (benchmark || records.length > 0) {
          const planH = benchmark ? `${benchmark.plannedLaborHours}人时` : '暂无数据';
          const actH = records.length > 0 ? `${actualLabor.toFixed(1)}人时` : '暂无数据';
          parts.push(`工时：计划 ${planH} / 实际 ${actH}。`);
        } else {
          parts.push('工时数据：计划基准与实际工时均暂无记录（数据缺失）。');
        }
      }
    } else {
      parts.push(
        isJa
          ? '現在、本ブースに紐づく有効な作業タスクはありません（待機・空き状態）。'
          : '当前单元无绑定有效作业任务（空闲状态），暂无工时基准与实绩记录。'
      );
    }

    const ongoingWait = boothInterruptions.filter(i => i.isOngoing);
    if (unresolvedIncidents.length > 0 || ongoingWait.length > 0) {
      const waitMins = ongoingWait.reduce((s, i) => s + i.durationMinutes, 0);
      const waitReason = ongoingWait[0] ? (isJa ? ongoingWait[0].reasonJa : ongoingWait[0].reasonZh) : '';
      if (isJa) {
        parts.push(
          `異常・待機：未解消インシデント ${unresolvedIncidents.length} 件${
            ongoingWait.length > 0 ? `、継続中の停止待機 ${ongoingWait.length} 件（累計 ${waitMins}分${waitReason ? `・${waitReason}` : ''}）` : ''
          }。`
        );
      } else {
        parts.push(
          `异常与等待：未解除异常 ${unresolvedIncidents.length} 件${
            ongoingWait.length > 0 ? `，持续中停工等待 ${ongoingWait.length} 件（累计 ${waitMins}m${waitReason ? `，${waitReason}` : ''}）` : ''
          }。`
        );
      }
    } else {
      parts.push(isJa ? '異常・待機：未解消インシデントおよび停止待機はありません。' : '异常与等待：当前无未解除异常及停工等待。');
    }

    const missingProfiles = assignedWorkers.filter(w => w.hasMissingProfile);
    if (missingProfiles.length > 0) {
      parts.push(
        isJa
          ? `データ欠損注記：作業者 ${missingProfiles.length} 名のスキル資料が未登録のため、該当者のスキル適合判定は保留中です。`
          : `缺失数据说明：${missingProfiles.length} 名作业人员技能档案缺失（待补数据），对应匹配判定暂记为“无法判定”。`
      );
    }

    return isJa
      ? `${boothName}（状態：${statusText}）：${parts.join(' ')}`
      : `${boothName}（当前状态：${statusText}）：${parts.join(' ')}`;
  })();

  const boothEvidenceIds = [
    booth.boothId,
    ...(primaryTask ? [primaryTask.taskId] : []),
    ...unresolvedIncidents.map(i => i.incidentId),
    ...boothInterruptions.map(i => i.interruptionId),
    ...assignedWorkers.map(w => w.workerId)
  ];

  const zoneObj = snapshot.zones.find(z => z.zoneId === booth.zoneId);
  const locatedIncident = locatedIncidentId
    ? snapshot.incidents.find(i => i.incidentId === locatedIncidentId && matchesBooth(i.boothId))
    : undefined;
  const locatedIncidentInterruptions = locatedIncident
    ? boothInterruptions.filter(it => it.associatedIncidentId === locatedIncident.incidentId)
    : [];
  const locatedWaitMins = locatedIncidentInterruptions.length > 0
    ? calculateK06(locatedIncidentInterruptions, snapshot.snapshotTimeJst).totalDeduplicatedMinutes
    : null;
  const ongoingBoothInterruptions = calculateK06(boothInterruptions, snapshot.snapshotTimeJst).eventDetails.filter(
    d => d.isOngoingAtSnapshot
  );

  const tabClass = (key: typeof activeTab) =>
    `flex-1 whitespace-nowrap px-2 py-3 font-semibold transition-colors ${
      activeTab === key
        ? 'border-b-2 border-[var(--accent-working)] text-[var(--accent-working-text)] bg-[var(--bg-surface)]'
        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
    }`;

  return (
    <div className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[580px] flex-col border-l border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl select-none text-sm text-[var(--text-secondary)]">
      {/* Drawer Header: Station Name + Work Status + Temp Code Note */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-subtle)] px-5">
        <div className="flex items-center space-x-2 min-w-0 pr-2">
          <span className="truncate text-base font-bold text-[var(--text-primary)]">{isJa ? booth.nameJa : booth.nameZh}</span>
          {booth.displayCodeBasis === 'TEMPORARY' && (
            <span className="shrink-0 rounded border border-[var(--border-strong)] bg-[var(--bg-page)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
              {isJa ? '仮コード' : '临时编号'}
            </span>
          )}
          <span
            className="shrink-0 whitespace-nowrap rounded px-2.5 py-0.5 text-sm font-bold"
            style={{ color: statusColor, backgroundColor: `${statusColor}20`, border: `1px solid ${statusColor}` }}
          >
            {t(displayStatus as any)}
          </span>
        </div>
        <button onClick={onClose} className="rounded p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Pinned Located Incident Context Banner (Section 7.3) */}
      {locatedIncident && (
        <div
          data-testid="station-located-incident-banner"
          className="shrink-0 border-b border-[var(--accent-exception-border)] bg-[var(--accent-exception-bg)] px-4 py-2.5 text-xs space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-bold text-[var(--accent-exception-text)]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>{isJa ? '位置確認中イベント' : '当前定位事件'}</span>
              <span className="font-mono">{locatedIncident.mesIncidentId || locatedIncident.incidentId}</span>
            </div>
            {onReturnToIncidents && (
              <button
                type="button"
                data-testid="return-to-incidents-btn"
                onClick={onReturnToIncidents}
                className="inline-flex items-center gap-1 rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-0.5 font-semibold text-[var(--text-primary)] hover:border-[var(--accent-working)] hover:text-[var(--accent-working-text)]"
              >
                <ArrowLeft className="h-3 w-3" />
                <span>{isJa ? '異常一覧へ戻る' : '返回异常清单'}</span>
              </button>
            )}
          </div>
          <div className="text-[var(--text-primary)] font-medium truncate" title={isJa ? locatedIncident.summaryJa : locatedIncident.summaryZh}>
            {isJa ? locatedIncident.summaryJa : locatedIncident.summaryZh}
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-secondary)]">
              {locatedWaitMins !== null ? `${isJa ? '待機' : '已等待'} ${locatedWaitMins} ${isJa ? '分' : '分钟'} · ` : ''}
              {t(normalizeIncidentStatus(locatedIncident.status) as any)}
            </span>
            <button
              type="button"
              onClick={() => {
                if (locatedIncident.category === 'SHORTAGE') onOpenShortage(locatedIncident.incidentId);
                else if (locatedIncident.category === 'DEFECT') onOpenDefect(locatedIncident.incidentId);
              }}
              className="font-semibold text-[var(--accent-working-text)] hover:underline"
            >
              {isJa ? 'イベント詳細を見る' : '查看事件详情'}
            </button>
          </div>
        </div>
      )}

      {/* 3 Tabs Bar */}
      <div className="flex border-b border-[var(--border-default)] bg-[var(--bg-page)] text-center text-[15px] leading-snug">
        <button onClick={() => setActiveTab('OVERVIEW')} className={tabClass('OVERVIEW')}>
          {t('tabOverview')}
        </button>
        <button onClick={() => setActiveTab('WORKERS')} className={tabClass('WORKERS')}>
          {t('tabWorkers')}
        </button>
        <button onClick={() => setActiveTab('INCIDENTS')} className={tabClass('INCIDENTS')}>
          {t('tabIncidents')}
        </button>
      </div>

      {/* Drawer Body */}
      <div ref={bodyRef} className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Tab 1: Overview — Exception/Waiting priority first when interrupted, then Order/Task/Labor/AI */}
            {activeTab === 'OVERVIEW' && (
          <div className="space-y-3.5 text-sm">
            {/* Priority Exception / Ongoing Interruption Block (Section 8.2) */}
            {(ongoingBoothInterruptions.length > 0 || displayStatus === 'WAITING' || displayStatus === 'EXCEPTION') && (
              <div
                data-testid="station-priority-alert-block"
                className="rounded border border-[var(--accent-exception-border)] bg-[var(--accent-exception-bg)] p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-[var(--accent-exception-text)]">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{isJa ? '現在の中断・待機状況' : '当前中断与等待事实'}</span>
                  </div>
                  {ongoingBoothInterruptions[0] && (
                    <span className="font-mono text-xs font-bold text-[var(--accent-exception-text)]">
                      {isJa ? '待機中 ' : '已等待 '}
                      {ongoingBoothInterruptions.reduce((s, d) => s + d.effectiveDurationMinutes, 0)} {isJa ? '分' : '分钟'}
                    </span>
                  )}
                </div>
                {ongoingBoothInterruptions.map(({ event: ev, effectiveDurationMinutes }) => {
                  const assocInc = ev.associatedIncidentId
                    ? snapshot.incidents.find(i => i.incidentId === ev.associatedIncidentId)
                    : undefined;
                  return (
                    <div key={ev.interruptionId} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs space-y-1">
                      <div className="font-semibold text-[var(--text-primary)]">{isJa ? ev.reasonJa : ev.reasonZh}</div>
                      <div className="flex items-center justify-between text-[var(--text-muted)]">
                        <span className="font-mono">
                          {isJa ? '開始：' : '开始：'}{ev.start.slice(11, 16)} · {effectiveDurationMinutes} {isJa ? '分' : '分钟'}
                        </span>
                        {assocInc && (
                          <button
                            type="button"
                            onClick={() => {
                              if (assocInc.category === 'SHORTAGE') onOpenShortage(assocInc.incidentId);
                              else if (assocInc.category === 'DEFECT') onOpenDefect(assocInc.incidentId);
                            }}
                            className="font-semibold text-[var(--accent-working-text)] hover:underline"
                          >
                            {assocInc.mesIncidentId || assocInc.incidentId} · {t('viewDetail')}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 1. Station & Current Order / Current Process */}
            <div className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[15px] font-bold text-[var(--accent-working-text)]">
                  {isJa ? '現在の受注・工程' : '当前作业订单与工序'}
                </span>
                <span className="text-sm font-medium text-[var(--text-secondary)]">
                  {zoneObj ? (isJa ? zoneObj.nameJa : zoneObj.nameZh) : booth.zoneId}
                </span>
              </div>

              {taskRole === 'CURRENT' && primaryTask ? (
                <div className="space-y-2 pt-0.5">
                  <div className="flex items-center justify-between rounded border border-[var(--accent-working-border)] bg-[var(--accent-working-bg)] px-3 py-2">
                    <span className="text-sm font-medium text-[var(--text-secondary)]">
                      {isJa ? '現在 ERP 受注番号' : '当前 ERP 订单'}
                    </span>
                    <span className="font-mono text-base font-semibold text-[var(--text-primary)]">
                      {primaryTask.orderId}
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-3 px-1">
                    <span className="shrink-0 text-[var(--text-secondary)]">
                      {isJa ? '現在工程（ID＋名称）' : '当前工序（编号＋名称）'}:
                    </span>
                    <span className="text-right font-semibold text-[var(--text-primary)]">
                      {primaryTask.processId ? `${primaryTask.processId} · ` : ''}
                      {isJa ? primaryTask.processJa : primaryTask.processZh}
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-3 px-1">
                    <span className="shrink-0 text-[var(--text-secondary)]">{t('productModel')}:</span>
                    <span className="text-right font-medium text-[var(--text-primary)]">
                      {isJa ? primaryTask.productModelJa : primaryTask.productModelZh}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 px-1">
                    <span className="shrink-0 text-[var(--text-secondary)]">{t('status')}:</span>
                    <span className="font-bold text-[var(--text-primary)]">{t(primaryTask.status as any)}</span>
                  </div>
                </div>
              ) : (
                <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--text-secondary)]">
                  <div className="font-semibold text-[var(--text-primary)]">
                    {isJa ? '現在作業なし' : '当前无作业'}
                  </div>
                </div>
              )}

              {/* Planned / Recent tasks shown with their own distinct identity */}
              {plannedTasks.length > 0 && (
                <div className="border-t border-[var(--border-subtle)] pt-2 space-y-1.5">
                  <div className="text-[13px] font-semibold text-[var(--text-muted)]">
                    {isJa ? '予定タスク（未着手）' : '计划任务（未开始）'}
                  </div>
                  {plannedTasks.map(pt => (
                    <div key={pt.taskId} className="flex items-center justify-between rounded bg-[var(--bg-surface)] px-2.5 py-1.5 text-[13px] border border-[var(--border-subtle)]">
                      <span className="font-mono font-semibold text-[var(--text-primary)]">{pt.orderId}</span>
                      <span className="text-[var(--text-secondary)]">
                        {pt.processId ? `${pt.processId} · ` : ''}{isJa ? pt.processJa : pt.processZh}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {recentTasks.length > 0 && taskRole !== 'CURRENT' && (
                <div className="border-t border-[var(--border-subtle)] pt-2 space-y-1.5">
                  <div className="text-[13px] font-semibold text-[var(--text-muted)]">
                    {isJa ? '直近完了タスク' : '最近任务（已完结）'}
                  </div>
                  {recentTasks.map(rt => (
                    <div key={rt.taskId} className="flex items-center justify-between rounded bg-[var(--bg-surface)] px-2.5 py-1.5 text-[13px] border border-[var(--border-subtle)]">
                      <span className="font-mono font-semibold text-[var(--text-primary)]">{rt.orderId}</span>
                      <span className="text-[var(--text-secondary)]">
                        {rt.processId ? `${rt.processId} · ` : ''}{isJa ? rt.processJa : rt.processZh}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 2. Task & Labor Hours Card (merged into Task Overview) */}
            <div className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-3.5 space-y-2.5">
              <div className="flex items-center space-x-1.5 text-[15px] font-bold text-[var(--accent-working-text)]">
                <Clock className="h-4 w-4" />
                <span>{isJa ? 'タスク工数' : '任务工数'}</span>
              </div>
              {boothTasks.length > 0 ? (
                <div className="space-y-2.5">
                  {boothTasks.map(tk => {
                    const benchmark = snapshot.laborBenchmarks.find(b => b.taskId === tk.taskId);
                    const records = snapshot.laborRecords.filter(r => r.taskId === tk.taskId && !r.isCancelled);
                    const actualLabor = records.reduce((sum, r) => sum + r.actualHours, 0);

                    const plannedDuration = diffHours(tk.plannedStart, tk.plannedEnd);
                    const isFinished = tk.status === 'COMPLETED' && tk.actualStart && tk.actualEnd;
                    const actualDuration = isFinished
                      ? diffHours(tk.actualStart!, tk.actualEnd!)
                      : tk.actualStart
                      ? diffHours(tk.actualStart!, snapshot.snapshotTimeJst)
                      : 0;

                    const durationDiff = isFinished ? actualDuration - plannedDuration : 0;
                    const laborDiff = benchmark ? actualLabor - benchmark.plannedLaborHours : 0;

                    return (
                      <div key={tk.taskId} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2">
                        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                          <div>
                            <span className="font-mono text-base font-bold text-[var(--accent-working-text)]">{tk.orderId}</span>
                            <span className="ml-2 font-mono text-[13px] text-[var(--text-muted)]">({tk.taskId})</span>
                          </div>
                          <span className="whitespace-nowrap rounded bg-[var(--accent-neutral-bg)] px-2.5 py-0.5 text-sm font-bold text-[var(--text-primary)]">{t(tk.status as any)}</span>
                        </div>

                        <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                          <div className="col-span-2">
                            <span className="text-[var(--text-secondary)]">{t('currentProcess')}: </span>
                            <span className="text-[var(--text-primary)] font-medium">
                              {tk.processId ? `${tk.processId} · ` : ''}{isJa ? tk.processJa : tk.processZh}
                            </span>
                          </div>
                          <div className="col-span-2">
                            <span className="text-[var(--text-secondary)]">{t('productModel')}: </span>
                            <span className="text-[var(--text-primary)] font-medium">{isJa ? tk.productModelJa : tk.productModelZh}</span>
                          </div>
                          <div>
                            <span className="text-[var(--text-muted)]">{isJa ? '計画所要時間: ' : '计划历时: '}</span>
                            <span className="font-mono text-[var(--text-primary)]">{plannedDuration.toFixed(1)}h</span>
                          </div>
                          <div>
                            <span className="text-[var(--text-muted)]">{isFinished ? (isJa ? '実績所要時間: ' : '实际历时: ') : t('elapsedTime') + ': '}</span>
                            <span className="font-mono text-[var(--text-primary)]">{actualDuration.toFixed(1)}h</span>
                          </div>
                          {isFinished && (
                            <div className="col-span-2">
                              <span className="text-[var(--text-muted)]">{t('durationDiff')}: </span>
                              <span className={`font-mono font-bold ${durationDiff > 0 ? 'text-[var(--accent-exception-text)]' : 'text-[var(--accent-completed-text)]'}`}>
                                {durationDiff > 0 ? `+${durationDiff.toFixed(2)}` : durationDiff.toFixed(2)}h
                              </span>
                            </div>
                          )}
                        </div>

                        {benchmark && (
                          <div className="border-t border-[var(--border-subtle)] pt-2 space-y-1 text-sm">
                            <div className="flex justify-between">
                              <span className="text-[var(--text-muted)]">{t('plannedHours')}:</span>
                              <span className="font-mono text-[var(--text-primary)]">{benchmark.plannedLaborHours} {isJa ? '人時' : '人时'}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[var(--text-muted)]">{t('actualHours')}:</span>
                              <span className="font-mono font-bold text-[var(--text-primary)]">{actualLabor.toFixed(2)} {isJa ? '人時' : '人时'}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[var(--text-muted)]">{t('hoursDiff')}:</span>
                              <span className={`font-mono font-bold ${laborDiff > 0 ? 'text-[var(--accent-exception-text)]' : 'text-[var(--accent-completed-text)]'}`}>
                                {laborDiff > 0 ? `+${laborDiff.toFixed(2)}` : laborDiff.toFixed(2)} {isJa ? '人時' : '人时'}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-center text-[var(--text-secondary)] py-3 text-sm">{t('noTasksInBooth')}</p>
              )}
            </div>

            {/* 3. Associated Incidents & Waiting (OPEN / PROCESSING only) */}
            <div className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center space-x-1.5 text-[15px] font-bold text-[var(--accent-exception-text)]">
                  <AlertTriangle className="h-4 w-4" />
                  <span>{isJa ? '関連異常・待機状況' : '关联异常与等待'}</span>
                </span>
              </div>

              {unresolvedIncidents.length > 0 ? (
                <div className="space-y-2">
                  {unresolvedIncidents.map(inc => {
                    const displayStatus = normalizeIncidentStatus(inc.status);
                    return (
                      <div
                        key={inc.incidentId}
                        className="rounded border border-[var(--accent-exception-border)] bg-[var(--accent-exception-bg)] p-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-mono font-bold text-[var(--accent-exception-text)]">{inc.mesIncidentId || '—'}</span>
                          <span className="font-semibold text-[var(--text-primary)] whitespace-nowrap">{t(displayStatus as any)}</span>
                        </div>
                        <div className="text-sm text-[var(--text-primary)] leading-snug">
                          {isJa ? inc.summaryJa : inc.summaryZh}
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1.5">
                          <span className="text-sm font-medium text-[var(--text-muted)]">
                            {formatIncidentReportTime(inc.occurrenceTime, lang)}
                          </span>
                          {inc.category === 'SHORTAGE' && (
                            <button
                              type="button"
                              onClick={() => onOpenShortage(inc.incidentId)}
                              className="inline-flex min-h-[36px] shrink-0 items-center justify-center whitespace-nowrap rounded border border-[var(--accent-exception-border)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-[15px] font-semibold text-[var(--accent-exception-text)] hover:border-[var(--accent-exception)] hover:bg-[var(--accent-exception)] hover:text-[var(--text-on-accent)] focus-visible:outline-[var(--accent-exception)] focus-visible:shadow-[0_0_0_3px_var(--accent-exception-bg)] transition-colors"
                            >
                              {t('viewDetail')} ›
                            </button>
                          )}
                          {inc.category === 'DEFECT' && (
                            <button
                              type="button"
                              onClick={() => onOpenDefect(inc.incidentId)}
                              className="inline-flex min-h-[36px] shrink-0 items-center justify-center whitespace-nowrap rounded border border-[var(--accent-exception-border)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-[15px] font-semibold text-[var(--accent-exception-text)] hover:border-[var(--accent-exception)] hover:bg-[var(--accent-exception)] hover:text-[var(--text-on-accent)] focus-visible:outline-[var(--accent-exception)] focus-visible:shadow-[0_0_0_3px_var(--accent-exception-bg)] transition-colors"
                            >
                              {t('viewDetail')} ›
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-sm text-[var(--text-secondary)]">{t('noActiveIncidentInBooth')}</div>
              )}
            </div>

            {/* 4. IndustryGPT Analysis Assistant (OVERVIEW tab only, manual trigger) */}
            <AiAnalysisPanel
              targetKpi="BOOTH"
              objectId={booth.boothId}
              scopeKey={`BOOTH::${booth.boothId}`}
              snapshotTimeJst={snapshot.snapshotTimeJst}
              evidenceIds={boothEvidenceIds}
              summaryContext={boothSummaryContext}
              descriptionZh={t('demoExplanationTag')}
              descriptionJa={t('demoExplanationTag')}
            />
          </div>
        )}

        {/* Tab 3: Incidents & Interruptions */}
        {activeTab === 'INCIDENTS' && (
          <div className="space-y-3.5 text-sm">
            {boothInterruptions.length > 0 && (
              <div className="space-y-2">
                <div className="font-bold text-[var(--accent-exception-text)]">{isJa ? 'ライン停止・待機履歴' : '实际停工等待记录'}</div>
                {boothInterruptions.map(it => (
                  <div key={it.interruptionId} className="rounded border border-[var(--accent-exception-border)] bg-[var(--bg-page)] p-3 space-y-1.5">
                    <div className="flex justify-between gap-2">
                      <span className="font-bold text-[var(--text-primary)]">{isJa ? it.reasonJa : it.reasonZh}</span>
                      <span className="font-mono font-bold text-[var(--accent-exception-text)] shrink-0">{it.durationMinutes} 分</span>
                    </div>
                    <div className="text-[13px] text-[var(--text-muted)]">
                      {it.start.slice(11, 16)} ~ {it.recovery ? it.recovery.slice(11, 16) : (isJa ? '継続中' : '持续中')}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="text-[15px] font-bold text-[var(--text-primary)]">{isJa ? '異常明細' : '异常明细'}</div>
                {boothIncidents.length > 0 && (
                  <span className="font-mono text-sm text-[var(--text-secondary)]">
                    {boothIncidents.length > 10
                      ? (isJa ? `最新 10 / 全 ${boothIncidents.length} 件` : `最近 10 / 共 ${boothIncidents.length} 条`)
                      : (isJa ? `全 ${boothIncidents.length} 件` : `共 ${boothIncidents.length} 条`)}
                  </span>
                )}
              </div>
              {boothIncidents.length > 0 ? (
                <>
                  {[...boothIncidents]
                    .sort((a, b) => b.occurrenceTime.localeCompare(a.occurrenceTime))
                    .slice(0, 10)
                    .map(inc => {
                      const displayStatus = normalizeIncidentStatus(inc.status);
                      const incStatusColor = getStatusColor(displayStatus, theme);
                      const unres = isIncidentUnresolved(inc);
                      const canOpenDetail = inc.category === 'SHORTAGE' || inc.category === 'DEFECT';
                      const openCardDetail = () => {
                        if (inc.category === 'SHORTAGE') onOpenShortage(inc.incidentId);
                        else if (inc.category === 'DEFECT') onOpenDefect(inc.incidentId);
                      };

                      return (
                        <div
                          key={inc.incidentId}
                          data-testid={`drawer-incident-card-${inc.incidentId}`}
                          role={canOpenDetail ? 'button' : undefined}
                          tabIndex={canOpenDetail ? 0 : undefined}
                          onClick={canOpenDetail ? openCardDetail : undefined}
                          onKeyDown={
                            canOpenDetail
                              ? (e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    openCardDetail();
                                  }
                                }
                              : undefined
                          }
                          className={`rounded border p-3.5 space-y-2 transition-colors ${
                            unres
                              ? 'border-[var(--accent-exception-border)] bg-[var(--accent-exception-bg)]'
                              : 'border-[var(--border-default)] bg-[var(--bg-page)]'
                          } ${
                            canOpenDetail
                              ? unres
                                ? 'cursor-pointer hover:border-[var(--accent-exception)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-exception-border)]'
                                : 'cursor-pointer hover:border-[var(--accent-working)] hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]'
                              : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`font-mono text-base font-bold whitespace-nowrap ${
                                unres ? 'text-[var(--accent-exception-text)]' : 'text-[var(--accent-working-text)]'
                              }`}
                            >
                              {inc.mesIncidentId || '—'}
                            </span>
                            <span
                              className="inline-block whitespace-nowrap rounded px-2.5 py-0.5 text-sm font-bold"
                              style={{
                                color: incStatusColor,
                                backgroundColor: `${incStatusColor}20`,
                                border: `1px solid ${incStatusColor}`
                              }}
                            >
                              {t(displayStatus as any)}
                            </span>
                          </div>

                          <p className="text-sm text-[var(--text-primary)] font-medium leading-relaxed">
                            {isJa ? inc.summaryJa : inc.summaryZh}
                          </p>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                            <span className="font-mono text-[13px] text-[var(--text-secondary)] whitespace-nowrap">
                              {inc.occurrenceTime.slice(0, 16).replace('T', ' ')}
                            </span>
                            {canOpenDetail && (
                              <ArrowRight
                                className={`h-4 w-4 shrink-0 ${
                                  unres ? 'text-[var(--accent-exception-text)]' : 'text-[var(--accent-working-text)]'
                                }`}
                              />
                            )}
                          </div>
                        </div>
                      );
                    })}

                  {onViewMoreIncidents && (
                    <button
                      type="button"
                      data-testid="drawer-incidents-view-more"
                      onClick={() => onViewMoreIncidents(booth.boothId)}
                      className="inline-flex min-h-[38px] w-full items-center justify-center space-x-1.5 whitespace-nowrap rounded border border-[var(--accent-working-border)] bg-[var(--accent-working-bg)] px-4 py-2 text-[15px] font-semibold text-[var(--accent-working-text)] hover:bg-[var(--accent-working)] hover:text-[var(--text-on-accent)] transition-colors"
                    >
                      <span>{isJa ? 'さらに表示' : '查看更多'}</span>
                      <ExternalLink className="h-4 w-4 shrink-0" />
                    </button>
                  )}
                </>
              ) : (
                <p className="text-center text-sm text-[var(--text-secondary)] py-4">{t('noIncidentInBooth')}</p>
              )}
            </div>
          </div>
        )}

        {/* Tab 4: Workers (inline accordion skill analysis, single expanded card at a time) */}
        {activeTab === 'WORKERS' && (
          <div className="space-y-3 text-sm">
            {assignedWorkers.length > 0 ? (
              assignedWorkers.map(wk => {
                const diag = diagnoseWorkerForTask(wk, taskRequirement, snapshot.snapshotTimeJst);
                const matchLabel =
                  diag.overallStatus === 'MEETS_REQUIREMENTS'
                    ? (isJa ? 'スキル適合' : '技能匹配')
                    : diag.overallStatus === 'GAP_DETECTED'
                    ? (isJa ? 'スキル不一致' : '技能不匹配')
                    : (isJa ? '判定不可' : '无法判定');
                const matchBadgeClass =
                  diag.overallStatus === 'MEETS_REQUIREMENTS'
                    ? 'bg-[var(--accent-completed-bg)] text-[var(--accent-completed-text)] border-[var(--accent-completed-border)]'
                    : diag.overallStatus === 'GAP_DETECTED'
                    ? 'bg-[var(--accent-exception-bg)] text-[var(--accent-exception-text)] border-[var(--accent-exception-border)]'
                    : 'bg-[var(--accent-neutral-bg)] text-[var(--text-muted)] border-[var(--border-default)]';
                const isExpanded = expandedWorkerId === wk.workerId;

                return (
                  <div
                    key={wk.workerId}
                    data-testid={`worker-card-${wk.workerId}`}
                    className="overflow-hidden rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)]"
                  >
                    <div className="p-3.5 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start space-x-3 min-w-0 flex-1">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-working-bg)] text-[var(--accent-working-text)]">
                            <User className="h-5 w-5" />
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="font-bold text-base text-[var(--text-primary)] leading-snug">
                              {isJa ? wk.nameJa : wk.nameZh}
                            </div>
                            <div className="text-[14px] text-[var(--text-secondary)] leading-snug break-words">
                              <span className="font-mono">{wk.workerId}</span>
                              <span>｜{isJa ? wk.orgJa : wk.orgZh}</span>
                            </div>
                          </div>
                        </div>
                        <span
                          data-testid={`worker-match-badge-${wk.workerId}`}
                          className={`shrink-0 rounded border px-2.5 py-1 text-sm font-bold whitespace-nowrap ${matchBadgeClass}`}
                        >
                          {matchLabel}
                        </span>
                      </div>

                      {isExpanded && (
                        <div
                          data-testid={`worker-skill-expanded-${wk.workerId}`}
                          className="border-t border-[var(--border-subtle)] pt-3 space-y-3"
                        >
                          <WorkerSkillProfileContent
                            worker={wk}
                            task={primaryTask}
                            requirement={taskRequirement}
                            snapshot={snapshot}
                            showIndustryGpt={false}
                            showDiagnosisSummary={false}
                          />
                        </div>
                      )}
                    </div>

                    <div className="border-t border-[var(--border-default)] bg-[var(--bg-surface)]">
                      <button
                        type="button"
                        data-testid={`worker-skill-btn-${wk.workerId}`}
                        onClick={() => toggleWorkerSkill(wk.workerId)}
                        className="flex min-h-[42px] w-full items-center justify-center gap-1.5 whitespace-nowrap px-4 py-2 text-[16px] font-semibold text-[var(--accent-working-text)] hover:bg-[var(--accent-working-bg)] transition-colors"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronsUp className="h-[18px] w-[18px] shrink-0" />
                            <span>{isJa ? '閉じる' : '收起'}</span>
                          </>
                        ) : (
                          <>
                            <ChevronsDown className="h-[18px] w-[18px] shrink-0" />
                            <span>{isJa ? 'スキル分析' : '技能分析'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-center text-[var(--text-muted)] py-6">{t('noWorkerInBooth')}</p>
            )}
          </div>
        )}
      </div>

      {/* Drawer Footer: Snapshot Timestamp at bottom-right */}
      <div className="flex shrink-0 items-center justify-end border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-5 py-2.5 text-xs text-[var(--text-muted)]">
        <span>
          {isValidSnapshotTimestamp(snapshot.snapshotTimeJst)
            ? `${t('snapshotTime')}: ${formatSnapshotTime(snapshot.snapshotTimeJst, lang, 'full')}`
            : formatSnapshotTime(snapshot.snapshotTimeJst, lang, 'full')}
        </span>
      </div>
    </div>
  );
};

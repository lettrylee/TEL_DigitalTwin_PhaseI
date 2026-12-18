import React, { useMemo } from 'react';
import { useI18n } from '../i18n';
import { useTheme } from '../theme';
import { DataSnapshot } from '../domain/types';
import { ScopeFilter, isIncidentUnresolved, normalizeIncidentStatus, sortIncidentsForManager } from '../domain/query';
import { formatSnapshotTime, formatTokyoDateTime, isSameTokyoDate } from '../domain/time';
import { AnalysisEvidenceItem, AnalysisScopeSummaryItem, AnalysisStructuredSections } from '../data/providers';
import {
  K01Result,
  K02Summary,
  K03Summary,
  K04Summary,
  K04ZoneSummary,
  K04ZoneUnitRow,
  K06Summary,
  K08Summary,
  LaborBasis
} from '../metrics/calculations';
import { getStatusColor } from '../theme/tokens';
import { PaginationBar, paginateItems } from './PaginationBar';
import { AiAnalysisPanel } from './AiAnalysisPanel';
import { KpiObjectTarget } from './KpiObjectDetailModal';
import { X, MapPin, ChevronRight, ArrowLeft } from 'lucide-react';

export type KpiCardId = 'K01' | 'K02' | 'K03' | 'K04' | 'K06' | 'K08';

export interface KpiDrilldownState {
  kpi: KpiCardId;
  subFilter: string;
  zoneFilter?: string;
  page: number;
  pageSize: number;
}

interface KpiDrilldownDrawerProps {
  state: KpiDrilldownState;
  snapshot: DataSnapshot;
  scope: ScopeFilter;
  k01: K01Result;
  k02: K02Summary;
  k03: K03Summary;
  k04: K04Summary;
  k04Zones: K04ZoneSummary[];
  k04Units: K04ZoneUnitRow[];
  k06: K06Summary;
  k08: K08Summary;
  laborBasis: LaborBasis;
  onChangeLaborBasis: (basis: LaborBasis) => void;
  onChangeState: (updater: (prev: KpiDrilldownState) => KpiDrilldownState) => void;
  onOpenObject: (target: KpiObjectTarget) => void;
  onLocateBooth: (boothId: string) => void;
  onClose: () => void;
}

function getFloorTag(floorId?: string): string {
  return floorId === '3-3F' ? '3F' : '2F';
}

export const KpiDrilldownDrawer: React.FC<KpiDrilldownDrawerProps> = ({
  state,
  snapshot,
  scope,
  k01,
  k02,
  k03,
  k04,
  k04Zones,
  k04Units,
  k06,
  k08,
  laborBasis,
  onChangeLaborBasis,
  onChangeState,
  onOpenObject,
  onLocateBooth,
  onClose
}) => {
  const { lang, t } = useI18n();
  const { theme } = useTheme();
  const isJa = lang === 'ja-JP';

  const boothMap = useMemo(
    () => new Map(snapshot.booths.map(b => [b.boothId, b])),
    [snapshot.booths]
  );
  const zoneMap = useMemo(
    () => new Map(snapshot.zones.map(z => [z.zoneId, z])),
    [snapshot.zones]
  );

  const taskMap = useMemo(
    () => new Map(snapshot.tasks.map(tk => [tk.taskId, tk])),
    [snapshot.tasks]
  );

  const scopeKey = useMemo(
    () => `${JSON.stringify(scope)}::${state.kpi}::${state.subFilter}::${state.zoneFilter || ''}::${laborBasis}`,
    [scope, state.kpi, state.subFilter, state.zoneFilter, laborBasis]
  );

  const handleSelectEvidence = (item: AnalysisEvidenceItem) => {
    if (item.kind === 'TASK') onOpenObject({ kind: 'TASK', taskId: item.id });
    else if (item.kind === 'BOOTH') onOpenObject({ kind: 'BOOTH', boothId: item.id });
    else if (item.kind === 'WORKER') onOpenObject({ kind: 'WORKER', workerId: item.id, taskId: item.taskId });
    else if (item.kind === 'INTERRUPTION') onOpenObject({ kind: 'INTERRUPTION', interruptionId: item.id });
    else if (item.kind === 'INCIDENT') onOpenObject({ kind: 'INCIDENT', incidentId: item.id });
  };

  const snapLabel = formatSnapshotTime(snapshot.snapshotTimeJst, lang, 'full');

  const getBoothLabel = (boothId?: string) => {
    if (!boothId) return t('unmapped');
    const b = boothMap.get(boothId);
    if (!b) return boothId;
    const z = zoneMap.get(b.zoneId);
    const zName = z ? (isJa ? z.nameJa : z.nameZh) : getFloorTag(b.floorId);
    return `${zName} · ${b.displayCode || b.boothId}`;
  };

  const titleByKpi: Record<KpiCardId, string> = {
    K01: t('k01Title'),
    K02: t('k02Title'),
    K03: t('k03Title'),
    K04: t('k04Title'),
    K06: t('k06Title'),
    K08: t('k08Title')
  };

  const setSubFilter = (subFilter: string, zoneFilter?: string) => {
    onChangeState(prev => ({ ...prev, subFilter, zoneFilter, page: 1 }));
  };

  const renderFilterPill = (key: string, label: string, count: number, active: boolean) => (
    <button
      key={key}
      type="button"
      onClick={() => setSubFilter(key, undefined)}
      className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-semibold transition-colors ${
        active
          ? 'border-[var(--accent-working)] bg-[var(--accent-working)] text-[var(--text-on-accent)]'
          : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
      }`}
    >
      <span>{label}</span>
      <span className="font-mono opacity-90">{count}</span>
    </button>
  );

  // Compute filtered list & exact scoped AI context per KPI
  let bodyContent: React.ReactNode = null;
  let totalFilteredCount = 0;
  let evidenceIds: string[] = [];
  let evidenceItems: AnalysisEvidenceItem[] = [];
  let aiScopeSummary: AnalysisScopeSummaryItem[] = [];
  let aiStructuredSections: AnalysisStructuredSections | undefined = undefined;
  let aiSummaryContext = '';
  const globalScopeName = scope.zoneId
    ? (() => {
        const z = zoneMap.get(scope.zoneId);
        return z ? (isJa ? z.nameJa : z.nameZh) : scope.zoneId;
      })()
    : (isJa ? '2F＋3F 全エリア' : '2F＋3F 全部业务区域');

  if (state.kpi === 'K01') {
    const filteredTasks =
      state.subFilter === 'CANCELLED'
        ? k01.cancelledTaskList
        : state.subFilter === 'ALL'
        ? k01.validTasks
        : k01.validTasks.filter(tk => tk.status === state.subFilter);

    totalFilteredCount = filteredTasks.length;
    evidenceIds = filteredTasks.map(tk => tk.taskId);
    evidenceItems = filteredTasks.map(tk => ({
      id: tk.taskId,
      label: `${tk.taskId} · ${isJa ? tk.processJa : tk.processZh}`,
      kind: 'TASK' as const
    }));
    aiScopeSummary = [
      { label: isJa ? '分析対象' : '分析对象', value: `${globalScopeName} · ${state.subFilter === 'ALL' ? (isJa ? '有効タスク全体' : '全部有效任务') : state.subFilter === 'CANCELLED' ? (isJa ? '計画取消' : '计划取消') : t(state.subFilter as any)}` },
      { label: isJa ? 'データ基準' : '数据时点', value: snapLabel },
      { label: isJa ? '現在表示件数' : '当前子集任务', value: `${filteredTasks.length} ${isJa ? '件' : '件'}` },
      { label: isJa ? '完了 / 有効総数' : '已完成 / 有效总数', value: `${k01.completedTasks} / ${k01.totalValidTasks}` },
      { label: isJa ? '完了率' : '完成率', value: k01.completionRate !== null ? `${k01.completionRate.toFixed(1)}%` : '—' },
      { label: isJa ? '計画取消（除外）' : '计划取消（分母外）', value: `${k01.cancelledTasks} 件` }
    ];
    aiStructuredSections = {
      currentSituation: isJa
        ? `対象範囲の有効タスク ${k01.totalValidTasks} 件中、完了 ${k01.completedTasks} 件（完了率 ${k01.completionRate !== null ? k01.completionRate.toFixed(1) : '—'}%）、作業中 ${k01.inProgressTasks} 件、中断 ${k01.interruptedTasks} 件、未着手 ${k01.notStartedTasks} 件。現在選択中の子集合は ${filteredTasks.length} 件です。`
        : `当前范围内有效任务共 ${k01.totalValidTasks} 件，已完成 ${k01.completedTasks} 件（完成率 ${k01.completionRate !== null ? k01.completionRate.toFixed(1) : '—'}%），进行中 ${k01.inProgressTasks} 件，中断 ${k01.interruptedTasks} 件，未开始 ${k01.notStartedTasks} 件。当前所选子集共 ${filteredTasks.length} 件。`,
      basis: isJa
        ? `完了有効タスク数 ÷ 本日対象有効タスク総数（計画取消 ${k01.cancelledTasks} 件は分母から除外）。`
        : `按任务件数计算：已完成有效任务数 ÷ 本日应执行有效任务总数（计划取消 ${k01.cancelledTasks} 件已排除出分母）。`,
      toCheck: k01.interruptedTasks > 0 || k01.notStartedTasks > 0
        ? (isJa ? `中断中 ${k01.interruptedTasks} 件・未着手 ${k01.notStartedTasks} 件の進捗および関連異常を確認してください。` : `建议优先核查中断任务（${k01.interruptedTasks} 件）与未开始任务（${k01.notStartedTasks} 件）的现场情况。`)
        : undefined
    };
    aiSummaryContext = aiStructuredSections.currentSituation;

    const paged = paginateItems(filteredTasks, state.page, state.pageSize);
    bodyContent = (
      <>
        <div className="flex flex-wrap gap-2">
          {renderFilterPill('ALL', isJa ? '有効タスク全体' : '全部有效任务', k01.totalValidTasks, state.subFilter === 'ALL')}
          {renderFilterPill('COMPLETED', t('COMPLETED'), k01.completedTasks, state.subFilter === 'COMPLETED')}
          {renderFilterPill('IN_PROGRESS', t('IN_PROGRESS'), k01.inProgressTasks, state.subFilter === 'IN_PROGRESS')}
          {renderFilterPill('INTERRUPTED', t('INTERRUPTED'), k01.interruptedTasks, state.subFilter === 'INTERRUPTED')}
          {renderFilterPill('NOT_STARTED', t('NOT_STARTED'), k01.notStartedTasks, state.subFilter === 'NOT_STARTED')}
          {renderFilterPill('CANCELLED', isJa ? '計画取消（除外）' : '计划取消（分母外）', k01.cancelledTasks, state.subFilter === 'CANCELLED')}
        </div>

        <div className="overflow-x-auto rounded border border-[var(--border-default)] bg-[var(--bg-surface)]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                <th className="px-3 py-2">{isJa ? 'タスクID' : '任务编号'}</th>
                <th className="px-3 py-2">{isJa ? 'エリア / ユニット' : '楼层 · 区域 / 工作单元'}</th>
                <th className="px-3 py-2">{isJa ? '工程' : '工序'}</th>
                <th className="px-3 py-2">{t('status')}</th>
                <th className="px-3 py-2 text-right">{isJa ? '操作' : '操作'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {paged.items.map(tk => {
                const stColor = getStatusColor(tk.status, theme);
                const booth = boothMap.get(tk.boothId);
                return (
                  <tr
                    key={tk.taskId}
                    onClick={() => onOpenObject({ kind: 'TASK', taskId: tk.taskId })}
                    className="cursor-pointer hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <td className="px-3 py-2 font-mono font-bold text-[var(--accent-working-text)]">{tk.taskId}</td>
                    <td className="px-3 py-2 text-[var(--text-primary)]">{getBoothLabel(tk.boothId)}</td>
                    <td className="px-3 py-2">{isJa ? tk.processJa : tk.processZh}</td>
                    <td className="px-3 py-2">
                      <span
                        className="rounded px-2 py-0.5 font-semibold whitespace-nowrap"
                        style={{ color: stColor, backgroundColor: `${stColor}20` }}
                      >
                        {t(tk.status as any)}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="inline-flex items-center gap-2">
                        {booth && (
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              onLocateBooth(booth.boothId);
                            }}
                            className="inline-flex items-center gap-0.5 text-[var(--accent-working-text)] hover:underline"
                          >
                            <MapPin className="h-3 w-3" />
                            <span>{isJa ? '位置' : '定位'}</span>
                          </button>
                        )}
                        <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      </div>
                    </td>
                  </tr>
                );
              })}
              {paged.items.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-[var(--text-muted)]">
                    {isJa ? '該当するタスクはありません' : '当前条件下无任务记录'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          currentPage={paged.currentPage}
          totalItems={paged.totalItems}
          pageSize={state.pageSize}
          onPageChange={p => onChangeState(prev => ({ ...prev, page: p }))}
          onPageSizeChange={s => onChangeState(prev => ({ ...prev, pageSize: s, page: 1 }))}
        />
      </>
    );
  } else if (state.kpi === 'K02') {
    const calculableCompleted = k02.taskDetails.filter(d => d.isCompleted && d.isCalculable);
    const allCompleted = k02.taskDetails.filter(d => d.isCompleted);
    const unfinished = k02.taskDetails.filter(d => !d.isCompleted);

    const rows =
      state.subFilter === 'UNFINISHED'
        ? unfinished
        : state.subFilter === 'COMPLETED_ALL'
        ? allCompleted
        : state.subFilter === 'ALL'
        ? k02.taskDetails
        : calculableCompleted;

    totalFilteredCount = rows.length;
    evidenceIds = rows.map(r => r.taskId);
    evidenceItems = rows.map(r => {
      const tk = taskMap.get(r.taskId);
      return {
        id: r.taskId,
        label: tk ? `${r.taskId} · ${isJa ? tk.processJa : tk.processZh}` : r.taskId,
        kind: 'TASK' as const
      };
    });
    const sumDiffCheck = Number(calculableCompleted.reduce((s, r) => s + (r.durationDiffHours ?? 0), 0).toFixed(2));
    aiScopeSummary = [
      { label: isJa ? '分析対象' : '分析对象', value: globalScopeName },
      { label: isJa ? 'データ基準' : '数据时点', value: snapLabel },
      { label: isJa ? '完了 / 算出可能' : '已完成 / 可算偏差', value: `${k02.finishedTaskCount} / ${k02.calculableFinishedTaskCount} 件` },
      { label: isJa ? '計画 / 実績歴時' : '计划 / 实际历时', value: `${k02.totalPlannedHours}h / ${k02.totalActualHours}h` },
      { label: isJa ? '工期差異' : '工期偏差', value: `${k02.totalDiffHours > 0 ? '+' : ''}${k02.totalDiffHours}h (${k02.overallDeviationRate ?? '—'}%)` },
      { label: isJa ? '未完了タスク' : '未完成任务', value: `${unfinished.length} 件` }
    ];
    aiStructuredSections = {
      currentSituation: isJa
        ? `本日完了かつ時間有効なタスク ${k02.calculableFinishedTaskCount} 件の計画歴時計 ${k02.totalPlannedHours}h に対し実績歴時計 ${k02.totalActualHours}h、差異は ${k02.totalDiffHours > 0 ? '+' : ''}${k02.totalDiffHours}h（${k02.overallDeviationRate ?? '—'}%）です。`
        : `本日已完成且时间有效的 ${k02.calculableFinishedTaskCount} 件任务计划历时合计 ${k02.totalPlannedHours}h，实际历时合计 ${k02.totalActualHours}h，偏差 ${k02.totalDiffHours > 0 ? '+' : ''}${k02.totalDiffHours}h（${k02.overallDeviationRate ?? '—'}%）。`,
      basis: isJa
        ? `未完了タスク ${unfinished.length} 件は基準時点までの経過時間のみ独立表示し、完了工期差異には含めていません。`
        : `未完成任务（${unfinished.length} 件）仅单独统计截至数据时点的已耗历时，未混入完工工期偏差。`,
      toCheck: k02.finishedTaskCount > k02.calculableFinishedTaskCount
        ? (isJa ? `完了タスクのうち ${k02.finishedTaskCount - k02.calculableFinishedTaskCount} 件は時間記録欠損のため算出対象外です。` : `已完成任务中有 ${k02.finishedTaskCount - k02.calculableFinishedTaskCount} 件因时间字段缺失未纳入偏差计算，可进入明细核查。`)
        : undefined
    };
    aiSummaryContext = aiStructuredSections.currentSituation;

    const paged = paginateItems(rows, state.page, state.pageSize);
    bodyContent = (
      <>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-3 text-center text-xs">
          <div>
            <div className="text-[var(--text-muted)]">{isJa ? '完了 / 計算可能' : '已完成 / 可算偏差'}</div>
            <div className="font-mono text-sm font-bold text-[var(--text-primary)]">
              {k02.finishedTaskCount} / {k02.calculableFinishedTaskCount}
            </div>
          </div>
          <div>
            <div className="text-[var(--text-muted)]">{isJa ? '計画歴時計' : '计划历时合计'}</div>
            <div className="font-mono text-sm font-bold text-[var(--text-primary)]">{k02.totalPlannedHours}h</div>
          </div>
          <div>
            <div className="text-[var(--text-muted)]">{isJa ? '実績歴時計' : '实际历时合计'}</div>
            <div className="font-mono text-sm font-bold text-[var(--text-primary)]">{k02.totalActualHours}h</div>
          </div>
          <div>
            <div className="text-[var(--text-muted)]">{isJa ? '差値合計（検算）' : '各行差值之和'}</div>
            <div className={`font-mono text-sm font-bold ${sumDiffCheck > 0 ? 'text-[var(--accent-exception-text)]' : 'text-[var(--accent-completed-text)]'}`}>
              {sumDiffCheck > 0 ? `+${sumDiffCheck}` : sumDiffCheck}h
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {renderFilterPill('CALCULABLE', isJa ? '偏差計算対象（完了）' : '参与偏差计算（已完成）', calculableCompleted.length, state.subFilter === 'CALCULABLE' || state.subFilter === 'MAIN')}
          {renderFilterPill('COMPLETED_ALL', isJa ? '完了タスク全体' : '全部已完成任务', allCompleted.length, state.subFilter === 'COMPLETED_ALL')}
          {renderFilterPill('UNFINISHED', isJa ? '未完了・経過時間' : '未完成（截至快照已用历时）', unfinished.length, state.subFilter === 'UNFINISHED')}
          {renderFilterPill('ALL', isJa ? '全タスク' : '全部任务', k02.taskDetails.length, state.subFilter === 'ALL')}
        </div>

        <div className="overflow-x-auto rounded border border-[var(--border-default)] bg-[var(--bg-surface)]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                <th className="px-3 py-2">{isJa ? 'タスクID' : '任务编号'}</th>
                <th className="px-3 py-2">{t('status')}</th>
                <th className="px-3 py-2 text-right">{isJa ? '計画歴時' : '计划历时'}</th>
                <th className="px-3 py-2 text-right">{isJa ? '実績 / 経過' : '实际 / 已用历时'}</th>
                <th className="px-3 py-2 text-right">{isJa ? '差値' : '差值'}</th>
                <th className="px-3 py-2 text-right">{isJa ? '差異率' : '偏差率'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {paged.items.map(d => (
                <tr
                  key={d.taskId}
                  onClick={() => onOpenObject({ kind: 'TASK', taskId: d.taskId })}
                  className="cursor-pointer hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <td className="px-3 py-2">
                    <div className="font-mono font-bold text-[var(--accent-working-text)]">{d.taskId}</div>
                    {d.invalidReasonZh && (
                      <div className="text-[11px] text-[var(--text-muted)]">{isJa ? d.invalidReasonJa : d.invalidReasonZh}</div>
                    )}
                  </td>
                  <td className="px-3 py-2">{t(d.status as any)}</td>
                  <td className="px-3 py-2 text-right font-mono">
                    {d.plannedDurationHours !== null ? `${d.plannedDurationHours}h` : '—'}
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-semibold text-[var(--text-primary)]">
                    {d.isCompleted
                      ? (d.actualDurationHours !== null ? `${d.actualDurationHours}h` : '—')
                      : (d.elapsedHours !== null ? `${d.elapsedHours}h` : '—')}
                  </td>
                  <td className={`px-3 py-2 text-right font-mono font-bold ${
                    d.durationDiffHours === null
                      ? 'text-[var(--text-muted)]'
                      : d.durationDiffHours > 0
                      ? 'text-[var(--accent-exception-text)]'
                      : 'text-[var(--accent-completed-text)]'
                  }`}>
                    {d.durationDiffHours !== null ? `${d.durationDiffHours > 0 ? '+' : ''}${d.durationDiffHours}h` : '—'}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">
                    {d.deviationRate !== null ? `${d.deviationRate > 0 ? '+' : ''}${d.deviationRate}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PaginationBar
          currentPage={paged.currentPage}
          totalItems={paged.totalItems}
          pageSize={state.pageSize}
          onPageChange={p => onChangeState(prev => ({ ...prev, page: p }))}
          onPageSizeChange={s => onChangeState(prev => ({ ...prev, pageSize: s, page: 1 }))}
        />
      </>
    );
  } else if (state.kpi === 'K03') {
    const comparableRows = k03.taskBreakdown.filter(r => r.isComparable);
    const missingRows = k03.taskBreakdown.filter(r => !r.isComparable);
    const completedRows = k03.taskBreakdown.filter(r => taskMap.get(r.taskId)?.status === 'COMPLETED');
    const inProgressRows = k03.taskBreakdown.filter(r => taskMap.get(r.taskId)?.status === 'IN_PROGRESS');
    const interruptedRows = k03.taskBreakdown.filter(r => taskMap.get(r.taskId)?.status === 'INTERRUPTED');
    const notStartedRows = k03.taskBreakdown.filter(r => taskMap.get(r.taskId)?.status === 'NOT_STARTED');
    const unfinishedComparableCount = comparableRows.filter(r => taskMap.get(r.taskId)?.status !== 'COMPLETED').length;

    const rows =
      state.subFilter === 'COMPARABLE'
        ? comparableRows
        : state.subFilter === 'MISSING'
        ? missingRows
        : state.subFilter === 'COMPLETED'
        ? completedRows
        : state.subFilter === 'IN_PROGRESS'
        ? inProgressRows
        : state.subFilter === 'INTERRUPTED'
        ? interruptedRows
        : state.subFilter === 'NOT_STARTED'
        ? notStartedRows
        : k03.taskBreakdown;

    const subComparable = rows.filter(r => r.isComparable);
    const subBench = Number(subComparable.reduce((s, r) => s + (r.benchmarkHours ?? 0), 0).toFixed(2));
    const subActual = Number(subComparable.reduce((s, r) => s + (r.actualLaborHours ?? 0), 0).toFixed(2));
    const subDiff = Number((subActual - subBench).toFixed(2));
    const subRate = subBench > 0 ? Number(((subDiff / subBench) * 100).toFixed(1)) : null;

    totalFilteredCount = rows.length;
    evidenceIds = rows.map(r => r.taskId);
    evidenceItems = rows.map(r => {
      const tk = taskMap.get(r.taskId);
      return {
        id: r.taskId,
        label: tk ? `${r.taskId} · ${isJa ? tk.processJa : tk.processZh}` : r.taskId,
        kind: 'TASK' as const
      };
    });

    const basisLabel = laborBasis === 'standard' ? (isJa ? '標準工数' : '标准工数') : (isJa ? '計画工数' : '计划工数');
    aiScopeSummary = [
      { label: isJa ? '分析対象' : '分析对象', value: `${globalScopeName} · ${basisLabel}` },
      { label: isJa ? 'データ基準' : '数据时点', value: snapLabel },
      { label: isJa ? '比較可能 / 全タスク' : '可比 / 当前任务', value: `${subComparable.length} / ${rows.length} 件` },
      { label: isJa ? '基準合計' : '基准工数合计', value: `${subBench} ${isJa ? '人時' : '人时'}` },
      { label: isJa ? '実績合計' : '实际申报工数', value: `${subActual} ${isJa ? '人時' : '人时'}` },
      { label: isJa ? '差額 / 差異率' : '当前差额 / 偏差率', value: subComparable.length > 0 ? `${subDiff > 0 ? '+' : ''}${subDiff} (${subRate ?? '—'}%)` : '—' }
    ];
    aiStructuredSections = {
      currentSituation: isJa
        ? `現在の${basisLabel}基準において、比較可能タスク ${subComparable.length} 件の実績申告工数は ${subActual} 人時、基準合計 ${subBench} 人時との差額は ${subDiff > 0 ? '+' : ''}${subDiff} 人時（${subRate ?? '—'}%）です。`
        : `当前${basisLabel}口径下，可比任务（${subComparable.length} 件）实际申报工数 ${subActual} 人时，较基准合计 ${subBench} 人时差额 ${subDiff > 0 ? '+' : ''}${subDiff} 人时（${subRate ?? '—'}%）。`,
      basis: isJa
        ? `完了 ${completedRows.length} 件・作業中 ${inProgressRows.length} 件・中断 ${interruptedRows.length} 件・未着手 ${notStartedRows.length} 件。欠損タスク ${missingRows.length} 件は差異集計から除外しています。`
        : `构成包含已完成 ${completedRows.length} 件、进行中 ${inProgressRows.length} 件、中断 ${interruptedRows.length} 件、未开始 ${notStartedRows.length} 件；缺少资料的 ${missingRows.length} 件任务已排除出偏差总值。`,
      toCheck: unfinishedComparableCount > 0 || missingRows.length > 0
        ? (isJa
            ? `未完了タスク（${unfinishedComparableCount} 件）は今後も工数が加算されるため、マイナス差額を工数削減とは判断できません。資料欠損 ${missingRows.length} 件も併せてご確認ください。`
            : `因仍存在 ${unfinishedComparableCount} 件未完成任务，实际申报工数仍将继续增加，当前负差额不能解释为工数节约；另有 ${missingRows.length} 件缺资料任务可进入明细核查。`)
        : undefined
    };
    aiSummaryContext = aiStructuredSections.currentSituation;

    const paged = paginateItems(rows, state.page, state.pageSize);
    bodyContent = (
      <>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-3">
          <div className="inline-flex rounded border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5 text-xs">
            <button
              type="button"
              data-testid="k03-basis-planned"
              onClick={() => onChangeLaborBasis('planned')}
              className={`rounded px-3 py-1 font-semibold transition-colors ${
                laborBasis === 'planned'
                  ? 'bg-[var(--accent-working)] text-[var(--text-on-accent)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {isJa ? '計画工数基準' : '计划工数'}
            </button>
            <button
              type="button"
              data-testid="k03-basis-standard"
              onClick={() => onChangeLaborBasis('standard')}
              className={`rounded px-3 py-1 font-semibold transition-colors ${
                laborBasis === 'standard'
                  ? 'bg-[var(--accent-working)] text-[var(--text-on-accent)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {isJa ? '標準工数基準' : '标准工数'}
            </button>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono">
            <span>{isJa ? '基準計' : '基准合计'}: <b>{subBench}</b></span>
            <span>{isJa ? '実績計' : '实际合计'}: <b>{subActual}</b></span>
            <span className={subDiff > 0 ? 'text-[var(--accent-exception-text)] font-bold' : unfinishedComparableCount > 0 ? 'text-[var(--text-primary)] font-bold' : 'text-[var(--accent-completed-text)] font-bold'}>
              {subDiff > 0 ? `+${subDiff}` : subDiff} ({subRate !== null ? `${subRate > 0 ? '+' : ''}${subRate}%` : '—'})
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {renderFilterPill('ALL', isJa ? '全タスク' : '全部任务', k03.taskBreakdown.length, state.subFilter === 'ALL')}
          {renderFilterPill('COMPARABLE', isJa ? '比較可能' : '可比任务', comparableRows.length, state.subFilter === 'COMPARABLE')}
          {renderFilterPill('COMPLETED', t('COMPLETED'), completedRows.length, state.subFilter === 'COMPLETED')}
          {renderFilterPill('IN_PROGRESS', t('IN_PROGRESS'), inProgressRows.length, state.subFilter === 'IN_PROGRESS')}
          {renderFilterPill('INTERRUPTED', t('INTERRUPTED'), interruptedRows.length, state.subFilter === 'INTERRUPTED')}
          {renderFilterPill('NOT_STARTED', t('NOT_STARTED'), notStartedRows.length, state.subFilter === 'NOT_STARTED')}
          {renderFilterPill('MISSING', isJa ? '資料欠損' : '缺资料任务', missingRows.length, state.subFilter === 'MISSING')}
        </div>

        <div className="overflow-x-auto rounded border border-[var(--border-default)] bg-[var(--bg-surface)]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                <th className="px-3 py-2">{isJa ? 'タスクID' : '任务编号'}</th>
                <th className="px-3 py-2 text-right">{laborBasis === 'standard' ? (isJa ? '標準人時' : '标准人时') : (isJa ? '計画人時' : '计划人时')}</th>
                <th className="px-3 py-2 text-right">{isJa ? '実績人時' : '实际人时'}</th>
                <th className="px-3 py-2 text-right">{isJa ? '差値' : '差值'}</th>
                <th className="px-3 py-2 text-right">{isJa ? '差異率' : '偏差率'}</th>
                <th className="px-3 py-2">{isJa ? '記録数 / 備考' : '记录 / 缺失说明'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {paged.items.map(tb => (
                <tr
                  key={tb.taskId}
                  onClick={() => onOpenObject({ kind: 'TASK', taskId: tb.taskId })}
                  className="cursor-pointer hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <td className="px-3 py-2 font-mono font-bold text-[var(--accent-working-text)]">{tb.taskId}</td>
                  <td className="px-3 py-2 text-right font-mono">
                    {tb.benchmarkHours !== null ? tb.benchmarkHours : '—'}
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-semibold text-[var(--text-primary)]">
                    {tb.hasActualRecords && tb.actualLaborHours !== null ? tb.actualLaborHours : '—'}
                  </td>
                  <td className={`px-3 py-2 text-right font-mono font-bold ${
                    tb.diffHours === null
                      ? 'text-[var(--text-muted)]'
                      : tb.diffHours > 0
                      ? 'text-[var(--accent-exception-text)]'
                      : 'text-[var(--accent-completed-text)]'
                  }`}>
                    {tb.diffHours !== null ? `${tb.diffHours > 0 ? '+' : ''}${tb.diffHours}` : '—'}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">
                    {tb.rate !== null ? `${tb.rate > 0 ? '+' : ''}${tb.rate}%` : '—'}
                  </td>
                  <td className="px-3 py-2 text-[var(--text-muted)]">
                    {tb.isComparable
                      ? (isJa ? `${tb.records.length} 件記録` : `${tb.records.length} 条工时记录`)
                      : (isJa ? tb.missingReasonJa : tb.missingReasonZh)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PaginationBar
          currentPage={paged.currentPage}
          totalItems={paged.totalItems}
          pageSize={state.pageSize}
          onPageChange={p => onChangeState(prev => ({ ...prev, page: p }))}
          onPageSizeChange={s => onChangeState(prev => ({ ...prev, pageSize: s, page: 1 }))}
        />
      </>
    );
  } else if (state.kpi === 'K04') {
    const viewZones = state.subFilter === 'ZONES' && !state.zoneFilter;
    const activeZoneObj = state.zoneFilter ? k04Zones.find(z => z.zoneId === state.zoneFilter) : undefined;
    const filteredUnits = state.zoneFilter
      ? k04Units.filter(u => u.zoneId === state.zoneFilter)
      : state.subFilter === 'MEASURED'
      ? k04Units.filter(u => u.hasActivityRecord)
      : k04Units;

    // P0-02 FIX: Compute summary stats strictly from activeZoneObj or active subset (never leak global 60.9% into a single zone!)
    const displayActiveMin = activeZoneObj
      ? activeZoneObj.activeMinutes
      : filteredUnits.reduce((s, u) => s + u.activeMinutes, 0);
    const displayAvailMin = activeZoneObj
      ? activeZoneObj.availableMinutes
      : filteredUnits.reduce((s, u) => s + u.availableMinutes, 0);
    const displayRate = displayAvailMin > 0
      ? Number(((displayActiveMin / displayAvailMin) * 100).toFixed(1))
      : null;
    const displayUnitTotal = activeZoneObj ? activeZoneObj.unitCount : filteredUnits.length;
    const displayMeasuredCount = activeZoneObj
      ? activeZoneObj.measuredUnitCount
      : filteredUnits.filter(u => u.hasActivityRecord).length;
    const displayUnmeasuredCount = Math.max(0, displayUnitTotal - displayMeasuredCount);
    const displayScopeName = activeZoneObj
      ? (isJa ? activeZoneObj.nameJa : activeZoneObj.nameZh)
      : globalScopeName;

    totalFilteredCount = viewZones ? k04Zones.length : filteredUnits.length;
    evidenceIds = viewZones ? k04Zones.map(z => z.zoneId) : filteredUnits.map(u => u.boothId);
    evidenceItems = viewZones
      ? k04Zones.map(z => ({
          id: z.zoneId,
          label: `${isJa ? z.nameJa : z.nameZh} (${z.rate !== null ? `${z.rate}%` : '—'})`
        }))
      : filteredUnits.map(u => ({
          id: u.boothId,
          label: `${u.displayCode} · ${isJa ? u.zoneNameJa : u.zoneNameZh}`,
          kind: 'BOOTH' as const
        }));

    aiScopeSummary = [
      { label: isJa ? '分析対象' : '分析对象', value: displayScopeName },
      { label: isJa ? 'データ基準' : '数据时点', value: snapLabel },
      { label: isJa ? '作業ユニット総数' : '工作单元总数', value: `${displayUnitTotal} ${isJa ? '件' : '个'}` },
      { label: isJa ? '有効集計ユニット' : '有效统计单元', value: `${displayMeasuredCount} ${isJa ? '件' : '个'}` },
      { label: isJa ? '有効作業 / 可用時間' : '有效作业 / 可用时间', value: `${displayActiveMin} / ${displayAvailMin} min` },
      { label: isJa ? '稼働率' : '稼动率', value: displayRate !== null ? `${displayRate}%` : '—' }
    ];
    aiStructuredSections = {
      currentSituation: isJa
        ? `${displayScopeName}の稼働率は ${displayRate !== null ? `${displayRate}%` : '—'}（有効作業 ${displayActiveMin} 分 ÷ 可用時間 ${displayAvailMin} 分）。対象ユニット ${displayUnitTotal} 件のうち、有効活動記録あり ${displayMeasuredCount} 件、記録なし ${displayUnmeasuredCount} 件です。`
        : `${displayScopeName}当前稼动率为 ${displayRate !== null ? `${displayRate}%` : '—'}（有效作业 ${displayActiveMin} 分钟 ÷ 可用时间 ${displayAvailMin} 分钟）。共 ${displayUnitTotal} 个工作单元，其中含有效活动记录 ${displayMeasuredCount} 个，未计入统计 ${displayUnmeasuredCount} 个。`,
      basis: isJa
        ? '同一ユニット内の重複活動区間は和集合で集計し、エリアおよび全体は有効作業合計 ÷ 可用時間合計で算出しています。'
        : '同一工作单元重叠活动区间取并集；区域与总体按「有效作业时间合计 ÷ 可用时间合计」计算，未对单元百分比取算术平均。',
      toCheck: displayUnmeasuredCount > 0
        ? (isJa
            ? `活動記録のない ${displayUnmeasuredCount} ユニットは統計対象外であり、稼働率0%や生産効率低下とは判定していません。`
            : `当前有 ${displayUnmeasuredCount} 个工作单元缺少活动记录，本结果仅代表已纳入统计的 ${displayMeasuredCount} 个单元，不直接认定其余单元为 0% 或效率低下。`)
        : undefined
    };
    aiSummaryContext = aiStructuredSections.currentSituation;

    const pagedUnits = paginateItems(filteredUnits, state.page, state.pageSize);
    const pagedZones = paginateItems(k04Zones, state.page, state.pageSize);

    bodyContent = (
      <>
        <div data-testid="k04-drawer-summary" className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-3 text-center text-xs">
          <div>
            <div className="text-[var(--text-muted)]">{isJa ? '対象ユニット（有効/総数）' : '有效统计 / 总单元'}</div>
            <div className="font-mono text-sm font-bold text-[var(--text-primary)]">
              {displayMeasuredCount} / {displayUnitTotal}
            </div>
          </div>
          <div>
            <div className="text-[var(--text-muted)]">{isJa ? '有効作業合計' : '有效作业合计'}</div>
            <div className="font-mono text-sm font-bold text-[var(--text-primary)]">{displayActiveMin} min</div>
          </div>
          <div>
            <div className="text-[var(--text-muted)]">{isJa ? '可用時間合計' : '可用时间合计'}</div>
            <div className="font-mono text-sm font-bold text-[var(--text-primary)]">{displayAvailMin} min</div>
          </div>
          <div>
            <div className="text-[var(--text-muted)]">{activeZoneObj ? (isJa ? 'エリア稼働率' : '区域稼动率') : (isJa ? '総稼働率' : '总体稼动率')}</div>
            <div data-testid="k04-drawer-rate" className="font-mono text-sm font-bold text-[var(--accent-working-text)]">
              {displayRate !== null ? `${displayRate}%` : '—'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {renderFilterPill('ZONES', isJa ? 'エリア別集計' : '按区域汇总', k04Zones.length, viewZones)}
          {renderFilterPill('MEASURED', isJa ? '計測済ユニット' : '有稼动记录单元', k04Units.filter(u => u.hasActivityRecord).length, state.subFilter === 'MEASURED' && !state.zoneFilter)}
          {renderFilterPill('UNITS', isJa ? '全作業ユニット' : '全部工作单元', k04Units.length, state.subFilter === 'UNITS' && !state.zoneFilter)}
          {activeZoneObj && (
            <button
              type="button"
              onClick={() => setSubFilter('ZONES', undefined)}
              className="inline-flex items-center gap-1 rounded border border-[var(--accent-working-border)] bg-[var(--accent-working-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-working-text)]"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>{isJa ? activeZoneObj.nameJa : activeZoneObj.nameZh} ({activeZoneObj.unitCount})</span>
            </button>
          )}
        </div>

        {viewZones ? (
          <>
            <div className="overflow-x-auto rounded border border-[var(--border-default)] bg-[var(--bg-surface)]">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                    <th className="px-3 py-2">{isJa ? 'エリア' : '区域'}</th>
                    <th className="px-3 py-2 text-right">{isJa ? 'ユニット数' : '单元数'}</th>
                    <th className="px-3 py-2 text-right">{isJa ? '有効作業分' : '有效作业(分)'}</th>
                    <th className="px-3 py-2 text-right">{isJa ? '可用分' : '可用时间(分)'}</th>
                    <th className="px-3 py-2 text-right">{isJa ? '稼働率' : '稼动率'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {pagedZones.items.map(z => (
                    <tr
                      key={z.zoneId}
                      onClick={() => setSubFilter('UNITS', z.zoneId)}
                      className="cursor-pointer hover:bg-[var(--bg-hover)] transition-colors"
                    >
                      <td className="px-3 py-2 font-semibold text-[var(--text-primary)]">{isJa ? z.nameJa : z.nameZh}</td>
                      <td className="px-3 py-2 text-right font-mono">{z.unitCount}</td>
                      <td className="px-3 py-2 text-right font-mono">{z.activeMinutes}</td>
                      <td className="px-3 py-2 text-right font-mono">{z.availableMinutes}</td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-[var(--accent-working-text)]">
                        {z.rate !== null ? `${z.rate}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar
              currentPage={pagedZones.currentPage}
              totalItems={pagedZones.totalItems}
              pageSize={state.pageSize}
              onPageChange={p => onChangeState(prev => ({ ...prev, page: p }))}
              onPageSizeChange={s => onChangeState(prev => ({ ...prev, pageSize: s, page: 1 }))}
            />
          </>
        ) : (
          <>
            <div className="overflow-x-auto rounded border border-[var(--border-default)] bg-[var(--bg-surface)]">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                    <th className="px-3 py-2">{isJa ? 'フロア・エリア / ユニット' : '楼层 · 区域 / 工作单元'}</th>
                    <th className="px-3 py-2 text-right">{isJa ? '有効作業分' : '有效作业(分)'}</th>
                    <th className="px-3 py-2 text-right">{isJa ? '可用分' : '可用时间(分)'}</th>
                    <th className="px-3 py-2 text-right">{isJa ? '稼働率' : '稼动率'}</th>
                    <th className="px-3 py-2 text-right">{isJa ? '操作' : '操作'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {pagedUnits.items.map(u => (
                    <tr
                      key={u.boothId}
                      onClick={() => onOpenObject({ kind: 'BOOTH', boothId: u.boothId })}
                      className="cursor-pointer hover:bg-[var(--bg-hover)] transition-colors"
                    >
                      <td className="px-3 py-2">
                        <span className="font-semibold text-[var(--text-primary)]">{isJa ? u.zoneNameJa : u.zoneNameZh}</span>
                        <span className="mx-1 text-[var(--text-muted)]">·</span>
                        <span className="font-mono font-bold text-[var(--accent-working-text)]">{u.displayCode}</span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono">{u.activeMinutes}</td>
                      <td className="px-3 py-2 text-right font-mono">{u.availableMinutes}</td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-[var(--text-primary)]">
                        {u.rate !== null ? `${u.rate}%` : '—'}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              onLocateBooth(u.boothId);
                            }}
                            className="inline-flex items-center gap-0.5 text-[var(--accent-working-text)] hover:underline"
                          >
                            <MapPin className="h-3 w-3" />
                            <span>{isJa ? '位置' : '定位'}</span>
                          </button>
                          <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar
              currentPage={pagedUnits.currentPage}
              totalItems={pagedUnits.totalItems}
              pageSize={state.pageSize}
              onPageChange={p => onChangeState(prev => ({ ...prev, page: p }))}
              onPageSizeChange={s => onChangeState(prev => ({ ...prev, pageSize: s, page: 1 }))}
            />
          </>
        )}
      </>
    );
  } else if (state.kpi === 'K06') {
    const rawFiltered =
      state.subFilter === 'ONGOING'
        ? k06.eventDetails.filter(d => d.isOngoingAtSnapshot)
        : state.subFilter.startsWith('REASON::')
        ? k06.eventDetails.filter(d => d.event.reasonZh === state.subFilter.slice('REASON::'.length))
        : k06.eventDetails;

    // Default manager sort: ongoing first -> longer duration -> recovered (Section 10.6)
    const filteredDetails = [...rawFiltered].sort((a, b) => {
      if (a.isOngoingAtSnapshot !== b.isOngoingAtSnapshot) {
        return a.isOngoingAtSnapshot ? -1 : 1;
      }
      return b.effectiveDurationMinutes - a.effectiveDurationMinutes;
    });

    const overlapDeducted = Math.max(0, k06.reasonSumMinutes - k06.totalDeduplicatedMinutes);
    const subOngoingCount = filteredDetails.filter(d => d.isOngoingAtSnapshot).length;
    const subRawSum = filteredDetails.reduce((s, d) => s + d.effectiveDurationMinutes, 0);

    totalFilteredCount = filteredDetails.length;
    evidenceIds = filteredDetails.map(d => d.event.interruptionId);
    evidenceItems = filteredDetails.map(d => {
      const b = boothMap.get(d.event.boothId);
      const code = b?.displayCode || d.event.boothId;
      return {
        id: d.event.interruptionId,
        label: `${code} · ${isJa ? d.event.reasonJa : d.event.reasonZh}`,
        kind: 'INTERRUPTION' as const
      };
    });

    aiScopeSummary = [
      { label: isJa ? '分析対象' : '分析对象', value: `${globalScopeName} · ${state.subFilter === 'ONGOING' ? (isJa ? '未復旧のみ' : '未恢复事件') : state.subFilter.startsWith('REASON::') ? state.subFilter.slice('REASON::'.length) : (isJa ? '全待機イベント' : '全部有效等待')}` },
      { label: isJa ? 'データ基準' : '数据时点', value: snapLabel },
      { label: isJa ? '有効件数 / 未復旧' : '有效事件 / 未恢复', value: `${filteredDetails.length} / ${subOngoingCount} 件` },
      { label: isJa ? '分類時間合計' : '原始时长合计', value: `${state.subFilter === 'ALL' ? k06.reasonSumMinutes : subRawSum} min` },
      { label: isJa ? '重複控除' : '重叠扣除', value: `${state.subFilter === 'ALL' ? overlapDeducted : 0} min` },
      { label: isJa ? '重複排除累計' : '去重累计等待', value: `${state.subFilter === 'ALL' ? k06.totalDeduplicatedMinutes : subRawSum} min` }
    ];
    aiStructuredSections = {
      currentSituation: isJa
        ? `対象範囲の有効待機イベントは ${filteredDetails.length} 件（うち未復旧 ${subOngoingCount} 件）、同一タスク重複排除後の累計待機時間は ${state.subFilter === 'ALL' ? k06.totalDeduplicatedMinutes : subRawSum} 分です。`
        : `当前范围内有效等待事件 ${filteredDetails.length} 件（未恢复 ${subOngoingCount} 件），去重后累计等待时长 ${state.subFilter === 'ALL' ? k06.totalDeduplicatedMinutes : subRawSum} 分钟。`,
      basis: isJa
        ? `分類別原始合計 ${k06.reasonSumMinutes} 分 − 同一タスク重複控除 ${overlapDeducted} 分 ＝ 累計待機 ${k06.totalDeduplicatedMinutes} 分。異なるタスク間の待機は重複控除しません。`
        : `分类时长合计 ${k06.reasonSumMinutes} 分钟 − 同一任务重叠扣除 ${overlapDeducted} 分钟 ＝ 累计去重等待 ${k06.totalDeduplicatedMinutes} 分钟；不同任务的等待不跨任务去重。`,
      toCheck: subOngoingCount > 0
        ? (isJa ? `現在未復旧の ${subOngoingCount} 件について、欠品入荷または現場再開状況を確認してください。` : `建议优先核查当前未恢复的 ${subOngoingCount} 件等待记录及其关联异常进展。`)
        : undefined
    };
    aiSummaryContext = aiStructuredSections.currentSituation;

    const paged = paginateItems(filteredDetails, state.page, state.pageSize);
    bodyContent = (
      <>
        <div data-testid="k06-drawer-summary" className="grid grid-cols-3 gap-2 rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-3 text-center text-xs">
          <div>
            <div className="text-[var(--text-muted)]">{isJa ? '分類時間合計' : '分类时间合计'}</div>
            <div className="font-mono text-sm font-bold text-[var(--text-primary)]">{k06.reasonSumMinutes} min</div>
          </div>
          <div>
            <div className="text-[var(--text-muted)]">{isJa ? '重複控除' : '重叠扣除'}</div>
            <div className="font-mono text-sm font-bold text-[var(--text-secondary)]">-{overlapDeducted} min</div>
          </div>
          <div>
            <div className="text-[var(--text-muted)]">{isJa ? '累計待機時間' : '累计等待时间'}</div>
            <div className="font-mono text-sm font-bold text-[var(--accent-exception-text)]">{k06.totalDeduplicatedMinutes} min</div>
          </div>
        </div>
        {k06.hasCrossReasonOverlap && (
          <div className="rounded border border-[var(--accent-exception-border)] bg-[var(--accent-exception-bg)] px-3 py-2 text-xs text-[var(--accent-exception-text)]">
            {isJa
              ? `※ 同一タスクに要因を跨ぐ重複待機（${overlapDeducted} 分）があるため、累計待機時間（${k06.totalDeduplicatedMinutes} 分）は分類合計（${k06.reasonSumMinutes} 分）から重複を控除した値です。`
              : `※ 口径说明：同一任务存在跨原因重叠等待（${overlapDeducted} 分钟），累计去重等待（${k06.totalDeduplicatedMinutes} 分钟）＝ 分类合计（${k06.reasonSumMinutes} 分钟）− 重叠扣除（${overlapDeducted} 分钟）。`}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {renderFilterPill('ALL', isJa ? '全待機イベント' : '全部有效等待', k06.totalEventCount, state.subFilter === 'ALL')}
          {renderFilterPill('ONGOING', isJa ? '未復旧・継続中' : '持续中未恢复', k06.ongoingEventCount, state.subFilter === 'ONGOING')}
          {k06.reasonDistribution.map(r =>
            renderFilterPill(
              `REASON::${r.reasonZh}`,
              `${isJa ? r.reasonJa : r.reasonZh} (${r.durationMinutes}m)`,
              r.count,
              state.subFilter === `REASON::${r.reasonZh}`
            )
          )}
        </div>

        <div className="overflow-x-auto rounded border border-[var(--border-default)] bg-[var(--bg-surface)]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                <th className="px-3 py-2">{isJa ? 'ユニット / タスク' : '工作单元 / 任务'}</th>
                <th className="px-3 py-2">{isJa ? '要因' : '停工原因'}</th>
                <th className="px-3 py-2">{isJa ? '開始 〜 復旧' : '开始 ~ 恢复'}</th>
                <th className="px-3 py-2 text-right">{isJa ? '有効時間' : '截至快照时长'}</th>
                <th className="px-3 py-2">{t('status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {paged.items.map(({ event: ev, effectiveDurationMinutes, isOngoingAtSnapshot }) => (
                <tr
                  key={ev.interruptionId}
                  onClick={() => onOpenObject({ kind: 'INTERRUPTION', interruptionId: ev.interruptionId })}
                  className="cursor-pointer hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <td className="px-3 py-2">
                    <div className="font-semibold text-[var(--text-primary)]">{getBoothLabel(ev.boothId)}</div>
                    <div className="font-mono text-[11px] text-[var(--accent-working-text)]">{ev.taskId}</div>
                  </td>
                  <td className="px-3 py-2 max-w-[220px] truncate" title={isJa ? ev.reasonJa : ev.reasonZh}>
                    {isJa ? ev.reasonJa : ev.reasonZh}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px]">
                    {formatTokyoDateTime(ev.start)} ~ {ev.recovery ? formatTokyoDateTime(ev.recovery) : (isJa ? '継続中' : '持续中')}
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-bold text-[var(--accent-exception-text)]">
                    {effectiveDurationMinutes}m
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span className={`rounded px-2 py-0.5 font-semibold ${
                      isOngoingAtSnapshot
                        ? 'bg-[var(--accent-exception-bg)] text-[var(--accent-exception-text)]'
                        : 'bg-[var(--accent-neutral-bg)] text-[var(--text-muted)]'
                    }`}>
                      {isOngoingAtSnapshot ? (isJa ? '未復旧' : '未恢复') : (isJa ? '復旧済' : '已恢复')}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PaginationBar
          currentPage={paged.currentPage}
          totalItems={paged.totalItems}
          pageSize={state.pageSize}
          onPageChange={p => onChangeState(prev => ({ ...prev, page: p }))}
          onPageSizeChange={s => onChangeState(prev => ({ ...prev, pageSize: s, page: 1 }))}
        />
      </>
    );
  } else {
    // K08
    const sortedAll = sortIncidentsForManager(k08.incidents);
    const filteredIncidents =
      state.subFilter === 'UNRESOLVED'
        ? sortedAll.filter(isIncidentUnresolved)
        : state.subFilter === 'TODAY'
        ? sortedAll.filter(i => isSameTokyoDate(i.occurrenceTime, snapshot.snapshotTimeJst))
        : state.subFilter === 'OPEN' || state.subFilter === 'PROCESSING' || state.subFilter === 'CLOSED'
        ? sortedAll.filter(i => normalizeIncidentStatus(i.status) === state.subFilter)
        : state.subFilter === 'SHORTAGE' || state.subFilter === 'DEFECT' || state.subFilter === 'OTHER'
        ? sortedAll.filter(i => i.category === state.subFilter)
        : sortedAll;

    const subUnresolved = filteredIncidents.filter(isIncidentUnresolved).length;
    totalFilteredCount = filteredIncidents.length;
    evidenceIds = filteredIncidents.map(i => i.incidentId);
    evidenceItems = filteredIncidents.map(i => {
      const b = i.boothId ? boothMap.get(i.boothId) : undefined;
      const prefix = b ? (b.displayCode || b.boothId) : (isJa ? '未紐付' : '未映射');
      return {
        id: i.incidentId,
        label: `${i.mesIncidentId || i.incidentId} · ${prefix}`,
        kind: 'INCIDENT' as const
      };
    });
    aiScopeSummary = [
      { label: isJa ? '分析対象' : '分析对象', value: `${globalScopeName} · ${state.subFilter === 'ALL' ? (isJa ? '有効異常総数' : '有效异常总数') : state.subFilter === 'UNRESOLVED' ? (isJa ? '現在未クローズ' : '当前未关闭') : state.subFilter === 'TODAY' ? (isJa ? '本日報告' : '本日上报') : t(state.subFilter as any)}` },
      { label: isJa ? 'データ基準' : '数据时点', value: snapLabel },
      { label: isJa ? '現在子集合件数' : '当前子集件数', value: `${filteredIncidents.length} 件` },
      { label: isJa ? 'うち未クローズ' : '其中未关闭', value: `${subUnresolved} 件` },
      { label: isJa ? '本日報告件数' : '本日上报件数', value: `${k08.todayIncidentCount} 件` },
      { label: isJa ? '有効総数' : '范围有效总数', value: `${k08.totalIncidents} 件` }
    ];
    aiStructuredSections = {
      currentSituation: isJa
        ? `現在選択中の異常集合は ${filteredIncidents.length} 件（うち未クローズ ${subUnresolved} 件）。対象範囲全体では有効異常 ${k08.totalIncidents} 件、未クローズ ${k08.currentUnresolvedCount} 件、本日報告 ${k08.todayIncidentCount} 件です。`
        : `当前所选异常子集共 ${filteredIncidents.length} 件（其中未关闭 ${subUnresolved} 件）；当前范围内有效异常总数 ${k08.totalIncidents} 件、当前未关闭 ${k08.currentUnresolvedCount} 件、本日上报 ${k08.todayIncidentCount} 件。`,
      basis: isJa
        ? 'MESおよびQ-vicsで明確に紐付けられたイベントは統一IDで重複排除しています。'
        : 'MES 与 Q-vics 存在明确关联的事件按统一事件 ID 去重统计，未关闭状态与现场告警解除独立核算。',
      toCheck: subUnresolved > 0
        ? (isJa ? `未クローズ ${subUnresolved} 件の詳細および対応期限を確認してください。` : `建议优先查看当前未关闭的 ${subUnresolved} 件异常详情与现场处理进展。`)
        : undefined
    };
    aiSummaryContext = aiStructuredSections.currentSituation;

    const paged = paginateItems(filteredIncidents, state.page, state.pageSize);
    bodyContent = (
      <>
        <div className="flex flex-wrap gap-2">
          {renderFilterPill('ALL', isJa ? '有効異常総数' : '有效异常总数', k08.totalIncidents, state.subFilter === 'ALL')}
          {renderFilterPill('UNRESOLVED', isJa ? '現在未クローズ' : '当前未关闭', k08.currentUnresolvedCount, state.subFilter === 'UNRESOLVED')}
          {renderFilterPill('TODAY', isJa ? '本日報告' : '本日上报', k08.todayIncidentCount, state.subFilter === 'TODAY')}
          {k08.categoryBreakdown.map(cb =>
            renderFilterPill(cb.category, t(cb.category as any), cb.count, state.subFilter === cb.category)
          )}
        </div>

        <div className="overflow-x-auto rounded border border-[var(--border-default)] bg-[var(--bg-surface)]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                <th className="px-3 py-2">{t('incidentId')}</th>
                <th className="px-3 py-2">{t('category')}</th>
                <th className="px-3 py-2">{t('occurredTime')}</th>
                <th className="px-3 py-2">{isJa ? 'エリア / ユニット' : '区域 / 工位'}</th>
                <th className="px-3 py-2">{t('status')}</th>
                <th className="px-3 py-2 text-right">{isJa ? '操作' : '操作'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {paged.items.map(inc => {
                const canon = normalizeIncidentStatus(inc.status);
                const isClosed = canon === 'CLOSED';
                const booth = inc.boothId ? boothMap.get(inc.boothId) : undefined;
                return (
                  <tr
                    key={inc.incidentId}
                    onClick={() => onOpenObject({ kind: 'INCIDENT', incidentId: inc.incidentId })}
                    className="cursor-pointer hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <td className="px-3 py-2 font-mono font-bold text-[var(--accent-working-text)]">
                      {inc.mesIncidentId || inc.incidentId}
                    </td>
                    <td className="px-3 py-2">{t(inc.category as any)}</td>
                    <td className="px-3 py-2 font-mono text-[11px]">{formatTokyoDateTime(inc.occurrenceTime)}</td>
                    <td className="px-3 py-2 text-[var(--text-primary)]">{getBoothLabel(inc.boothId)}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`rounded px-2 py-0.5 font-semibold whitespace-nowrap ${
                          isClosed
                            ? 'bg-[var(--accent-neutral-bg)] text-[var(--text-muted)]'
                            : 'bg-[var(--accent-exception-bg)] text-[var(--accent-exception-text)]'
                        }`}
                      >
                        {t(canon as any)}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          disabled={!booth}
                          onClick={e => {
                            e.stopPropagation();
                            if (booth) onLocateBooth(booth.boothId);
                          }}
                          className={`inline-flex items-center gap-0.5 ${
                            booth
                              ? 'text-[var(--accent-working-text)] hover:underline'
                              : 'text-[var(--text-muted)] opacity-45 cursor-not-allowed'
                          }`}
                          title={booth ? t('locateIn3D') : t('unmapped')}
                        >
                          <MapPin className="h-3 w-3" />
                          <span>{isJa ? '位置' : '定位'}</span>
                        </button>
                        <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <PaginationBar
          currentPage={paged.currentPage}
          totalItems={paged.totalItems}
          pageSize={state.pageSize}
          onPageChange={p => onChangeState(prev => ({ ...prev, page: p }))}
          onPageSizeChange={s => onChangeState(prev => ({ ...prev, pageSize: s, page: 1 }))}
        />
      </>
    );
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/40 backdrop-blur-[1px] select-none">
      <div
        data-testid="kpi-drilldown-drawer"
        className="flex h-full w-full max-w-4xl flex-col border-l border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl text-sm text-[var(--text-secondary)]"
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-subtle)] px-5">
          <div className="flex items-center gap-2.5">
            <h3 className="text-base font-bold text-[var(--text-primary)]">{titleByKpi[state.kpi]}</h3>
            <span className="rounded bg-[var(--bg-page)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--text-secondary)] border border-[var(--border-subtle)]">
              {isJa ? `計 ${totalFilteredCount} 件` : `共 ${totalFilteredCount} 条`}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {bodyContent}

          {/* Manual-trigger AI analysis strictly bound to current KPI + active subset/zone + evidence */}
          <AiAnalysisPanel
            targetKpi={state.kpi}
            objectId={state.zoneFilter || scope.zoneId || 'ALL_FLOORS'}
            scopeKey={scopeKey}
            snapshotTimeJst={snapshot.snapshotTimeJst}
            evidenceIds={evidenceIds}
            evidenceItems={evidenceItems}
            scopeSummary={aiScopeSummary}
            structuredSections={aiStructuredSections}
            summaryContext={aiSummaryContext}
            onSelectEvidence={handleSelectEvidence}
          />
        </div>
      </div>
    </div>
  );
};

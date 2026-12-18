import React, { useMemo, useState } from 'react';
import { useI18n } from '../i18n';
import { useTheme } from '../theme';
import { DataSnapshot } from '../domain/types';
import { ScopeFilter, getScopedData, isBackgroundZoneBooth } from '../domain/query';
import { formatSnapshotTime, isValidSnapshotTimestamp } from '../domain/time';
import {
  K01Result,
  K02Summary,
  K04Summary,
  K06Summary,
  K08Summary,
  LaborBasis,
  calculateK03,
  calculateK04Hierarchy
} from '../metrics/calculations';
import { KpiDrilldownDrawer, KpiCardId, KpiDrilldownState } from '../components/KpiDrilldownDrawer';
import { KpiObjectDetailModal, KpiObjectTarget } from '../components/KpiObjectDetailModal';
import {
  CheckCircle2,
  Clock,
  Users,
  Activity,
  AlertTriangle,
  AlertOctagon,
  ChevronRight
} from 'lucide-react';

interface KpiPageProps {
  snapshot: DataSnapshot;
  scope: ScopeFilter;
  k01: K01Result;
  k02: K02Summary;
  k04: K04Summary;
  k06: K06Summary;
  k08: K08Summary;
  onSelectStation: (boothId: string) => void;
  onNavigateTo3D: () => void;
}

export const KpiPage: React.FC<KpiPageProps> = ({
  snapshot,
  scope,
  k01,
  k02,
  k04,
  k06,
  k08,
  onSelectStation,
  onNavigateTo3D
}) => {
  const { lang, t } = useI18n();
  const { tokens } = useTheme();
  const c = tokens.chart;
  const isJa = lang === 'ja-JP';

  const [laborBasis, setLaborBasis] = useState<LaborBasis>('planned');
  const [drilldown, setDrilldown] = useState<KpiDrilldownState | null>(null);
  const [objectStack, setObjectStack] = useState<KpiObjectTarget[]>([]);

  // Use identical scoped data for K03 basis switching and K04 zone/unit hierarchy
  const scoped = useMemo(() => getScopedData(snapshot, scope), [snapshot, scope]);

  const k03 = useMemo(
    () => calculateK03(scoped.tasks, scoped.laborBenchmarks, scoped.laborRecords, laborBasis),
    [scoped.tasks, scoped.laborBenchmarks, scoped.laborRecords, laborBasis]
  );

  const scopedOperationalBooths = useMemo(() => {
    const idSet = new Set(scoped.boothIds);
    return snapshot.booths.filter(
      b => idSet.has(b.boothId) && !b.isNonBusinessBlue && !isBackgroundZoneBooth(b, snapshot)
    );
  }, [scoped.boothIds, snapshot]);

  const k04Hierarchy = useMemo(
    () => calculateK04Hierarchy(scopedOperationalBooths, snapshot.zones, scoped.resourceActivities, snapshot.snapshotTimeJst),
    [scopedOperationalBooths, snapshot.zones, scoped.resourceActivities, snapshot.snapshotTimeJst]
  );

  const handleLocateBooth = (boothId: string) => {
    setObjectStack([]);
    setDrilldown(null);
    onSelectStation(boothId);
    onNavigateTo3D();
  };

  const openDrilldown = (kpi: KpiCardId, subFilter: string, zoneFilter?: string) => {
    setDrilldown({
      kpi,
      subFilter,
      zoneFilter,
      page: 1,
      pageSize: 10
    });
  };

  const openObject = (target: KpiObjectTarget) => {
    setObjectStack(prev => [...prev, target]);
  };

  const popObject = () => {
    setObjectStack(prev => prev.slice(0, -1));
  };

  const closeAllObjects = () => {
    setObjectStack([]);
  };

  const k01Items = [
    { key: 'COMPLETED', label: t('COMPLETED'), count: k01.completedTasks, color: c.completed },
    { key: 'IN_PROGRESS', label: t('IN_PROGRESS'), count: k01.inProgressTasks, color: c.working },
    { key: 'INTERRUPTED', label: t('INTERRUPTED'), count: k01.interruptedTasks, color: c.exception },
    { key: 'NOT_STARTED', label: t('NOT_STARTED'), count: k01.notStartedTasks, color: c.neutral }
  ];

  const k02UnfinishedRows = k02.taskDetails.filter(d => !d.isCompleted);

  const maxLaborVal = Math.max(
    1,
    ...k03.taskBreakdown.map(tb => Math.max(tb.benchmarkHours ?? 0, tb.actualLaborHours ?? 0))
  );

  const cardClass =
    'rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between';

  const viewAllBtnClass =
    'inline-flex items-center gap-0.5 text-xs font-semibold text-[var(--accent-working-text)] hover:underline whitespace-nowrap';

  const activeObject = objectStack.length > 0 ? objectStack[objectStack.length - 1] : null;

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-page)] p-5 select-none text-sm text-[var(--text-secondary)]">
      {/* Page Title */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-default)] pb-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-primary)]">
            {isJa ? '生産実績・KPI分析' : '生产实绩与KPI分析'}
          </h2>
          <p className="mt-0.5 text-sm text-[var(--text-muted)]">
            {isJa ? '集計範囲：' : '统计范围：'}
            <span className="font-semibold text-[var(--text-primary)]">
              {scope.zoneId
                ? (() => {
                    const z = snapshot.zones.find(x => x.zoneId === scope.zoneId);
                    return z ? (isJa ? z.nameJa : z.nameZh) : scope.zoneId;
                  })()
                : (isJa ? '2F＋3F · 全業務エリア' : '2F＋3F · 全部业务区域')}
            </span>
            {scope.process && ` · ${scope.process}`}
            {scope.status && ` · ${t(scope.status as any)}`}
            {scope.searchQuery && ` · "${scope.searchQuery}"`}
          </p>
        </div>
        <div className="rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-1.5 font-mono text-sm font-medium text-[var(--text-secondary)]">
          {isValidSnapshotTimestamp(snapshot.snapshotTimeJst)
            ? `${t('snapshotTime')}: ${formatSnapshotTime(snapshot.snapshotTimeJst, lang, 'full')}`
            : formatSnapshotTime(snapshot.snapshotTimeJst, lang, 'full')}
        </div>
      </div>

      {/* Grid: 2 rows of 3 dense visual cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card 1: 作业进度 */}
        <div data-testid="kpi-card-K01" className={cardClass} style={{ boxShadow: tokens.ui.cardShadow }}>
          <div>
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
              <div className="flex items-center space-x-2">
                <CheckCircle2 className="h-5 w-5 text-[var(--accent-completed-text)]" />
                <h3 className="text-base font-bold text-[var(--text-primary)]">{t('k01Title')}</h3>
              </div>
              <button
                type="button"
                data-testid="kpi-main-K01"
                onClick={() => openDrilldown('K01', 'ALL')}
                className="font-mono text-2xl font-bold text-[var(--accent-completed-text)] hover:underline"
                title={isJa ? '有効タスク一覧を表示' : '查看有效任务明细'}
              >
                {k01.completionRate !== null ? `${k01.completionRate.toFixed(1)}%` : '—'}
              </button>
            </div>

            {/* Stacked Progress Bar */}
            <div className="mt-3">
              <div className="mb-1.5 flex justify-between text-sm">
                <button
                  type="button"
                  onClick={() => openDrilldown('K01', 'ALL')}
                  className="text-[var(--text-secondary)] hover:text-[var(--accent-working-text)]"
                >
                  {isJa ? '有効タスク総数' : '有效应执行任务总数'}
                </button>
                <button
                  type="button"
                  onClick={() => openDrilldown('K01', 'ALL')}
                  className="font-mono font-bold text-[var(--text-primary)] hover:text-[var(--accent-working-text)]"
                >
                  {k01.totalValidTasks} {isJa ? '件' : '条'}
                </button>
              </div>
              <div className="flex h-3.5 w-full overflow-hidden rounded" style={{ backgroundColor: c.trackBg }}>
                {k01Items.map(item => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => openDrilldown('K01', item.key)}
                    style={{
                      width: `${k01.totalValidTasks > 0 ? (item.count / k01.totalValidTasks) * 100 : 0}%`,
                      backgroundColor: item.color
                    }}
                    title={`${item.label}: ${item.count}`}
                  />
                ))}
              </div>
            </div>

            {/* Breakdown Bars */}
            <div className="mt-3.5 space-y-1.5">
              {k01Items.map(item => (
                <button
                  key={item.key}
                  type="button"
                  data-testid={`kpi-K01-row-${item.key}`}
                  onClick={() => openDrilldown('K01', item.key)}
                  className="group flex w-full items-center space-x-3 rounded px-1.5 py-1 text-left text-sm hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <span className="w-20 truncate font-medium text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
                    {item.label}
                  </span>
                  <div className="flex-1 h-2.5 rounded-sm overflow-hidden" style={{ backgroundColor: c.trackBg }}>
                    <div
                      className="h-full rounded-sm"
                      style={{
                        width: `${k01.totalValidTasks > 0 ? (item.count / k01.totalValidTasks) * 100 : 0}%`,
                        backgroundColor: item.color
                      }}
                    />
                  </div>
                  <span className="w-12 text-right font-mono font-bold text-[var(--text-primary)]">
                    {item.count} {isJa ? '件' : '条'}
                  </span>
                </button>
              ))}
              <button
                type="button"
                data-testid="kpi-K01-row-CANCELLED"
                onClick={() => openDrilldown('K01', 'CANCELLED')}
                className="flex w-full justify-between rounded px-1.5 py-1 text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors"
              >
                <span>{isJa ? '計画変更取消（分母除外）' : '计划取消（排除出分母）'}</span>
                <span className="font-mono font-semibold">{k01.cancelledTasks} {isJa ? '件' : '条'}</span>
              </button>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-[13px] text-[var(--text-muted)]">
            <span className="truncate">
              {isJa ? '完了有効タスク ÷ 有効タスク総数' : '已完结有效任务 ÷ 同范围有效任务'}
            </span>
            <button
              type="button"
              data-testid="kpi-viewall-K01"
              onClick={() => openDrilldown('K01', 'ALL')}
              className={viewAllBtnClass}
            >
              <span>{isJa ? `すべて表示 (${k01.totalValidTasks})` : `查看全部（${k01.totalValidTasks}）`}</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Card 2: 工期偏差 */}
        <div data-testid="kpi-card-K02" className={cardClass} style={{ boxShadow: tokens.ui.cardShadow }}>
          <div>
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
              <div className="flex items-center space-x-2">
                <Clock className="h-5 w-5 text-[var(--accent-working-text)]" />
                <h3 className="text-base font-bold text-[var(--text-primary)]">{t('k02Title')}</h3>
              </div>
              <button
                type="button"
                data-testid="kpi-main-K02"
                onClick={() => openDrilldown('K02', 'CALCULABLE')}
                className={`font-mono text-2xl font-bold hover:underline ${
                  k02.calculableFinishedTaskCount === 0
                    ? 'text-[var(--text-muted)]'
                    : k02.totalDiffHours > 0
                    ? 'text-[var(--accent-exception-text)]'
                    : 'text-[var(--accent-completed-text)]'
                }`}
              >
                {k02.calculableFinishedTaskCount > 0
                  ? `${k02.totalDiffHours > 0 ? `+${k02.totalDiffHours}` : k02.totalDiffHours}h`
                  : '—'}
              </button>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 rounded bg-[var(--bg-page)] p-2.5 text-center border border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => openDrilldown('K02', 'CALCULABLE')}
                className="rounded py-0.5 hover:bg-[var(--bg-hover)]"
              >
                <div className="text-[13px] text-[var(--text-muted)]">{isJa ? '計画計' : '计划历时'}</div>
                <div className="font-mono text-base font-bold text-[var(--text-primary)]">{k02.totalPlannedHours}h</div>
              </button>
              <button
                type="button"
                onClick={() => openDrilldown('K02', 'CALCULABLE')}
                className="rounded py-0.5 hover:bg-[var(--bg-hover)]"
              >
                <div className="text-[13px] text-[var(--text-muted)]">{isJa ? '実績計' : '实际历时'}</div>
                <div className="font-mono text-base font-bold text-[var(--text-primary)]">{k02.totalActualHours}h</div>
              </button>
              <button
                type="button"
                onClick={() => openDrilldown('K02', 'CALCULABLE')}
                className="rounded py-0.5 hover:bg-[var(--bg-hover)]"
              >
                <div className="text-[13px] text-[var(--text-muted)]">{isJa ? '差異率' : '偏差率'}</div>
                <div className={`font-mono text-base font-bold ${(k02.overallDeviationRate ?? 0) > 0 ? 'text-[var(--accent-exception-text)]' : 'text-[var(--accent-completed-text)]'}`}>
                  {k02.overallDeviationRate !== null ? `${k02.overallDeviationRate > 0 ? '+' : ''}${k02.overallDeviationRate}%` : '—'}
                </div>
              </button>
            </div>

            <div className="mt-2 flex items-center justify-between text-xs text-[var(--text-muted)]">
              <button
                type="button"
                onClick={() => openDrilldown('K02', 'COMPLETED_ALL')}
                className="hover:text-[var(--accent-working-text)]"
              >
                {isJa
                  ? `本日完了 ${k02.finishedTaskCount} 件（可算 ${k02.calculableFinishedTaskCount} 件）`
                  : `已完成 ${k02.finishedTaskCount} 条（可算偏差 ${k02.calculableFinishedTaskCount} 条）`}
              </button>
              <button
                type="button"
                onClick={() => openDrilldown('K02', 'UNFINISHED')}
                className="font-semibold text-[var(--accent-working-text)] hover:underline"
              >
                {isJa ? `未完了 ${k02UnfinishedRows.length} 件` : `未完成 ${k02UnfinishedRows.length} 条`}
              </button>
            </div>

            <div className="mt-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--accent-working-text)]">
                <span>{isJa ? '未完了タスク経過時間（プレビュー）' : '未完成任务已用历时（预览）'}</span>
                <span className="font-mono text-[var(--text-muted)]">
                  {Math.min(4, k02UnfinishedRows.length)} / {k02UnfinishedRows.length}
                </span>
              </div>
              {k02UnfinishedRows.slice(0, 4).map(d => (
                <button
                  key={d.taskId}
                  type="button"
                  onClick={() => openObject({ kind: 'TASK', taskId: d.taskId })}
                  className="flex w-full items-center justify-between rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-sm hover:border-[var(--accent-working)] transition-colors"
                >
                  <span className="font-mono font-medium text-[var(--text-secondary)]">{d.taskId}</span>
                  <div className="flex items-center space-x-2 font-mono">
                    <span className="text-[var(--text-primary)] font-bold">
                      {d.elapsedHours !== null ? `${d.elapsedHours}h` : '—'}
                    </span>
                    <span className="text-[13px] text-[var(--text-muted)]">
                      / {d.plannedDurationHours !== null ? `${d.plannedDurationHours}h` : '—'}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-[13px] text-[var(--text-muted)]">
            <span className="truncate">
              {isJa ? '未完了タスクは最終偏差に混入しません' : '未完成任务不计入完工偏差'}
            </span>
            <button
              type="button"
              data-testid="kpi-viewall-K02"
              onClick={() => openDrilldown('K02', 'ALL')}
              className={viewAllBtnClass}
            >
              <span>{isJa ? `すべて表示 (${k02.taskDetails.length})` : `查看全部（${k02.taskDetails.length}）`}</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Card 3: 工数偏差 */}
        <div data-testid="kpi-card-K03" className={cardClass} style={{ boxShadow: tokens.ui.cardShadow }}>
          <div>
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
              <div className="flex items-center space-x-2">
                <Users className="h-5 w-5 text-[var(--accent-working-text)]" />
                <h3 className="text-base font-bold text-[var(--text-primary)]">{t('k03Title')}</h3>
              </div>
              <button
                type="button"
                data-testid="kpi-main-K03"
                onClick={() => openDrilldown('K03', 'COMPARABLE')}
                className={`font-mono text-2xl font-bold hover:underline ${
                  k03.comparableTaskCount === 0
                    ? 'text-[var(--text-muted)]'
                    : k03.totalDiffHours > 0
                    ? 'text-[var(--accent-exception-text)]'
                    : k01.inProgressTasks + k01.interruptedTasks > 0
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--accent-completed-text)]'
                }`}
              >
                {k03.comparableTaskCount > 0
                  ? `${k03.totalDiffHours > 0 ? `+${k03.totalDiffHours}` : k03.totalDiffHours} ${isJa ? '人時' : '人时'}`
                  : '—'}
              </button>
            </div>

            {/* Planned vs Standard Basis Switch */}
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <div className="inline-flex rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-0.5 text-xs">
                <button
                  type="button"
                  data-testid="kpi-card-K03-basis-planned"
                  onClick={() => setLaborBasis('planned')}
                  className={`rounded px-2.5 py-0.5 font-semibold transition-colors ${
                    laborBasis === 'planned'
                      ? 'bg-[var(--accent-working)] text-[var(--text-on-accent)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isJa ? '計画工数' : '计划工数'}
                </button>
                <button
                  type="button"
                  data-testid="kpi-card-K03-basis-standard"
                  onClick={() => setLaborBasis('standard')}
                  className={`rounded px-2.5 py-0.5 font-semibold transition-colors ${
                    laborBasis === 'standard'
                      ? 'bg-[var(--accent-working)] text-[var(--text-on-accent)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isJa ? '標準工数' : '标准工数'}
                </button>
              </div>
              {k03.missingDataTaskCount > 0 && (
                <button
                  type="button"
                  onClick={() => openDrilldown('K03', 'MISSING')}
                  className="text-xs font-medium text-[var(--accent-exception-text)] hover:underline"
                >
                  {isJa ? `欠損 ${k03.missingDataTaskCount} 件` : `缺资料 ${k03.missingDataTaskCount} 条`}
                </button>
              )}
            </div>

            <div className="mt-2.5 grid grid-cols-3 gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5 text-center">
              <div>
                <div className="text-[13px] text-[var(--text-muted)]">
                  {laborBasis === 'standard' ? (isJa ? '標準基準' : '标准基准') : (isJa ? '計画基準' : '计划基准')}
                </div>
                <div className="font-mono text-base font-bold text-[var(--text-primary)]">{k03.totalBenchmarkHours}</div>
              </div>
              <div>
                <div className="text-[13px] text-[var(--text-muted)]">{isJa ? '実績工数' : '实际工数'}</div>
                <div className="font-mono text-base font-bold text-[var(--text-primary)]">{k03.totalActualLaborHours}</div>
              </div>
              <div>
                <div className="text-[13px] text-[var(--text-muted)]">{isJa ? '差異率' : '偏差率'}</div>
                <div className={`font-mono text-base font-bold ${(k03.laborDeviationRate ?? 0) > 0 ? 'text-[var(--accent-exception-text)]' : 'text-[var(--accent-completed-text)]'}`}>
                  {k03.laborDeviationRate !== null ? `${k03.laborDeviationRate > 0 ? '+' : ''}${k03.laborDeviationRate}%` : '—'}
                </div>
              </div>
            </div>

            <div className="mt-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--accent-working-text)]">
                <span>{isJa ? 'タスク別基準対実績 (人時)' : '任务基准 vs 实绩预览 (人时)'}</span>
                <span className="font-mono text-[var(--text-muted)]">
                  {Math.min(4, k03.taskBreakdown.length)} / {k03.taskBreakdown.length}
                </span>
              </div>
              {k03.taskBreakdown.slice(0, 4).map(tb => (
                <button
                  key={tb.taskId}
                  type="button"
                  onClick={() => openObject({ kind: 'TASK', taskId: tb.taskId })}
                  className="block w-full space-y-1 rounded px-1.5 py-1 text-left text-sm hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <div className="flex justify-between">
                    <span className="font-mono text-[var(--text-secondary)]">{tb.taskId}</span>
                    <span
                      className={`font-mono font-bold ${
                        tb.diffHours === null
                          ? 'text-[var(--text-muted)]'
                          : tb.diffHours > 0
                          ? 'text-[var(--accent-exception-text)]'
                          : 'text-[var(--accent-completed-text)]'
                      }`}
                    >
                      {tb.hasActualRecords && tb.actualLaborHours !== null ? tb.actualLaborHours : '—'} / {tb.benchmarkHours ?? '—'}
                      {tb.diffHours !== null ? ` (${tb.diffHours > 0 ? `+${tb.diffHours}` : tb.diffHours})` : ''}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-sm overflow-hidden" style={{ backgroundColor: c.trackBg }}>
                    <div
                      className="h-full rounded-sm"
                      style={{
                        width: `${((tb.actualLaborHours ?? 0) / maxLaborVal) * 100}%`,
                        backgroundColor: tb.diffHours === null ? c.neutral : tb.diffHours > 0 ? c.exception : c.completed
                      }}
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-[13px] text-[var(--text-muted)]">
            <span className="truncate">
              {isJa ? '人員の実績申告記録に基づく集計（未完了含む）' : '人工工数按人员实际申报记录统计（含未完工任务）'}
            </span>
            <button
              type="button"
              data-testid="kpi-viewall-K03"
              onClick={() => openDrilldown('K03', 'ALL')}
              className={viewAllBtnClass}
            >
              <span>{isJa ? `すべて表示 (${k03.taskBreakdown.length})` : `查看全部（${k03.taskBreakdown.length}）`}</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Card 4: 作业区稼动率 (prioritizes Zone Summary on card face, Section 10.5) */}
        <div data-testid="kpi-card-K04" className={cardClass} style={{ boxShadow: tokens.ui.cardShadow }}>
          <div>
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
              <div className="flex items-center space-x-2">
                <Activity className="h-5 w-5 text-[var(--accent-working-text)]" />
                <h3 className="text-base font-bold text-[var(--text-primary)]">{t('k04Title')}</h3>
              </div>
              <button
                type="button"
                data-testid="kpi-main-K04"
                onClick={() => openDrilldown('K04', 'ZONES')}
                className="font-mono text-2xl font-bold text-[var(--accent-working-text)] hover:underline"
              >
                {k04.utilizationRate !== null ? `${k04.utilizationRate}%` : '—'}
              </button>
            </div>

            <div className="mt-2.5 flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span className="font-mono">
                {k04.totalActiveMinutes.toLocaleString()} / {k04.totalAvailableMinutes.toLocaleString()} min · {isJa ? '有効' : '有效统计'} {k04.resourceBreakdown.length}/{k04Hierarchy.units.length}
              </span>
              <button
                type="button"
                onClick={() => openDrilldown('K04', 'ZONES')}
                className="font-semibold text-[var(--accent-working-text)] hover:underline"
              >
                {isJa ? `全エリア (${k04Hierarchy.zones.length})` : `全部区域 (${k04Hierarchy.zones.length})`}
              </button>
            </div>

            <div className="mt-2 space-y-1.5">
              {k04Hierarchy.zones.length > 0 ? (
                k04Hierarchy.zones.slice(0, 6).map(z => (
                  <button
                    key={z.zoneId}
                    type="button"
                    data-testid={`kpi-K04-zone-${z.zoneId}`}
                    onClick={() => openDrilldown('K04', 'UNITS', z.zoneId)}
                    className="group flex w-full cursor-pointer items-center space-x-2.5 rounded px-2 py-1 text-left hover:bg-[var(--bg-hover)] text-sm transition-colors"
                  >
                    <span className="w-36 truncate font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-working-text)]" title={isJa ? z.nameJa : z.nameZh}>
                      {isJa ? z.nameJa : z.nameZh}
                    </span>
                    <div className="flex-1 h-2.5 rounded-sm overflow-hidden" style={{ backgroundColor: c.trackBg }}>
                      <div
                        className="h-full rounded-sm transition-all"
                        style={{ width: `${z.rate ?? 0}%`, backgroundColor: c.working }}
                      />
                    </div>
                    <span className="w-12 text-right font-mono font-bold text-[var(--text-primary)]">
                      {z.rate !== null ? `${z.rate}%` : '—'}
                    </span>
                    <span className="w-10 text-right font-mono text-xs text-[var(--text-muted)]" title={isJa ? '有効集計 / 総ユニット' : '有效统计 / 总单元'}>
                      {z.measuredUnitCount}/{z.unitCount}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)] group-hover:text-[var(--accent-working-text)] shrink-0" />
                  </button>
                ))
              ) : (
                <div className="py-6 text-center text-sm text-[var(--text-muted)]">
                  {isJa ? '稼働時間データなし' : '暂无可用稼动区间数据'}
                </div>
              )}
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-[13px] text-[var(--text-muted)]">
            <span className="truncate">
              {isJa ? '区間和集合・総活動分÷総基準分' : '同单元取并集，有效作业合计 ÷ 可用合计'}
            </span>
            <button
              type="button"
              data-testid="kpi-viewall-K04"
              onClick={() => openDrilldown('K04', 'UNITS')}
              className={viewAllBtnClass}
            >
              <span>{isJa ? `全ユニット (${k04Hierarchy.units.length})` : `查看全部（${k04Hierarchy.units.length}）`}</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Card 5: 作业中断与等待 */}
        <div data-testid="kpi-card-K06" className={cardClass} style={{ boxShadow: tokens.ui.cardShadow }}>
          <div>
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
              <div className="flex items-center space-x-2">
                <AlertTriangle className="h-5 w-5 text-[var(--accent-exception-text)]" />
                <h3 className="text-base font-bold text-[var(--text-primary)]">{t('k06Title')}</h3>
              </div>
              <button
                type="button"
                data-testid="kpi-main-K06"
                onClick={() => openDrilldown('K06', 'ALL')}
                className="font-mono text-2xl font-bold text-[var(--accent-exception-text)] hover:underline"
              >
                {k06.totalDeduplicatedMinutes}m
              </button>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5 text-center">
              <button
                type="button"
                onClick={() => openDrilldown('K06', 'ALL')}
                className="rounded py-0.5 hover:bg-[var(--bg-hover)]"
              >
                <div className="text-[13px] text-[var(--text-muted)]">{isJa ? '有効待機件数' : '有效等待事件'}</div>
                <div className="font-mono text-base font-bold text-[var(--text-primary)]">{k06.totalEventCount} 件</div>
              </button>
              <button
                type="button"
                data-testid="kpi-K06-ongoing"
                onClick={() => openDrilldown('K06', 'ONGOING')}
                className="rounded py-0.5 hover:bg-[var(--bg-hover)]"
              >
                <div className="text-[13px] text-[var(--text-muted)]">{isJa ? '未復旧・継続中' : '持续中未恢复'}</div>
                <div className="font-mono text-base font-bold text-[var(--accent-exception-text)]">{k06.ongoingEventCount} 件</div>
              </button>
            </div>

            <div className="mt-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--accent-exception-text)]">
                <span>{isJa ? '要因別待機時間（クリックで内訳）' : '停工原因分布（点击查看明细）'}</span>
                {k06.hasCrossReasonOverlap && (
                  <span className="font-normal text-[var(--text-muted)]">
                    {isJa ? '要因間重複あり' : '含跨原因重叠'}
                  </span>
                )}
              </div>
              {k06.reasonDistribution.map((r, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => openDrilldown('K06', `REASON::${r.reasonZh}`)}
                  className="block w-full space-y-1 rounded px-1.5 py-1 text-left text-sm hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <div className="flex justify-between gap-2">
                    <span className="truncate text-[var(--text-secondary)]">• {isJa ? r.reasonJa : r.reasonZh}</span>
                    <span className="font-mono font-bold text-[var(--accent-exception-text)] shrink-0">
                      {r.durationMinutes}m ({r.count})
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-sm overflow-hidden" style={{ backgroundColor: c.trackBg }}>
                    <div
                      className="h-full rounded-sm"
                      style={{
                        width: `${(r.durationMinutes / Math.max(1, k06.totalDeduplicatedMinutes)) * 100}%`,
                        backgroundColor: c.exception
                      }}
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-[13px] text-[var(--text-muted)]">
            <span className="truncate">
              {isJa ? '同一タスク重複区間は和集合集計' : '同任务重叠区间取并集，再跨任务合计'}
            </span>
            <button
              type="button"
              data-testid="kpi-viewall-K06"
              onClick={() => openDrilldown('K06', 'ALL')}
              className={viewAllBtnClass}
            >
              <span>{isJa ? `すべて表示 (${k06.totalEventCount})` : `查看全部（${k06.totalEventCount}）`}</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Card 6: 有效异常件数 */}
        <div data-testid="kpi-card-K08" className={cardClass} style={{ boxShadow: tokens.ui.cardShadow }}>
          <div>
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
              <div className="flex items-center space-x-2">
                <AlertOctagon className="h-5 w-5 text-[var(--accent-exception-text)]" />
                <h3 className="text-base font-bold text-[var(--text-primary)]">{t('k08Title')}</h3>
              </div>
              <button
                type="button"
                data-testid="kpi-main-K08"
                onClick={() => openDrilldown('K08', 'ALL')}
                className="font-mono text-2xl font-bold text-[var(--accent-exception-text)] hover:underline"
              >
                {k08.totalIncidents} 件
              </button>
            </div>

            {/* 3 distinct K08 scopes: total / unresolved / today */}
            <div className="mt-3 grid grid-cols-3 gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5 text-center">
              <button
                type="button"
                onClick={() => openDrilldown('K08', 'ALL')}
                className="rounded py-0.5 hover:bg-[var(--bg-hover)]"
              >
                <div className="text-[13px] text-[var(--text-muted)]">{isJa ? '有効総数' : '有效异常总数'}</div>
                <div className="font-mono text-base font-bold text-[var(--text-primary)]">{k08.totalIncidents}</div>
              </button>
              <button
                type="button"
                data-testid="kpi-K08-unresolved"
                onClick={() => openDrilldown('K08', 'UNRESOLVED')}
                className="rounded py-0.5 hover:bg-[var(--bg-hover)]"
              >
                <div className="text-[13px] text-[var(--text-muted)]">{isJa ? '現在未クローズ' : '当前未关闭'}</div>
                <div className="font-mono text-base font-bold text-[var(--accent-exception-text)]">{k08.currentUnresolvedCount}</div>
              </button>
              <button
                type="button"
                data-testid="kpi-K08-today"
                onClick={() => openDrilldown('K08', 'TODAY')}
                className="rounded py-0.5 hover:bg-[var(--bg-hover)]"
              >
                <div className="text-[13px] text-[var(--text-muted)]">{isJa ? '本日報告' : '本日上报'}</div>
                <div className="font-mono text-base font-bold text-[var(--text-primary)]">{k08.todayIncidentCount}</div>
              </button>
            </div>

            {/* Category Breakdown (clickable to exact subset) */}
            <div className="mt-3.5 space-y-2">
              {k08.categoryBreakdown.map(cb => (
                <button
                  key={cb.category}
                  type="button"
                  data-testid={`kpi-K08-cat-${cb.category}`}
                  onClick={() => openDrilldown('K08', cb.category)}
                  className="group flex w-full items-center space-x-3 rounded px-1.5 py-1.5 text-left text-sm hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <span className="w-20 font-medium text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
                    {t(cb.category as any)}
                  </span>
                  <div className="flex-1 h-2.5 rounded-sm overflow-hidden" style={{ backgroundColor: c.trackBg }}>
                    <div
                      className="h-full rounded-sm"
                      style={{
                        width: `${k08.totalIncidents > 0 ? (cb.count / k08.totalIncidents) * 100 : 0}%`,
                        backgroundColor: c.exception
                      }}
                    />
                  </div>
                  <span className="w-12 text-right font-mono font-bold text-[var(--text-primary)]">
                    {cb.count} 件
                  </span>
                </button>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-muted)]">
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => openDrilldown('K08', 'OPEN')} className="hover:text-[var(--accent-working-text)]">
                  {t('OPEN')} <b className="font-mono text-[var(--text-primary)]">{k08.openCount}</b>
                </button>
                <span>/</span>
                <button type="button" onClick={() => openDrilldown('K08', 'PROCESSING')} className="hover:text-[var(--accent-working-text)]">
                  {t('PROCESSING')} <b className="font-mono text-[var(--accent-exception-text)]">{k08.processingCount}</b>
                </button>
                <span>/</span>
                <button type="button" onClick={() => openDrilldown('K08', 'CLOSED')} className="hover:text-[var(--accent-working-text)]">
                  {t('CLOSED')} <b className="font-mono text-[var(--text-secondary)]">{k08.closedCount}</b>
                </button>
              </div>
              <span className="text-[11px]">{isJa ? 'クリックで状態別表示' : '点击状态查看明细'}</span>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-[13px] text-[var(--text-muted)]">
            <span className="truncate">
              {isJa ? 'MES・Q-vics重複は統一IDで集約' : '同一事件跨 MES 与 Q-vics 按统一 ID 去重'}
            </span>
            <button
              type="button"
              data-testid="kpi-viewall-K08"
              onClick={() => openDrilldown('K08', 'ALL')}
              className={viewAllBtnClass}
            >
              <span>{isJa ? `すべて表示 (${k08.totalIncidents})` : `查看全部（${k08.totalIncidents}）`}</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Level 2: KPI Full / Subset Drilldown Drawer (keeps filter & page when Level 3 opens/closes) */}
      {drilldown && (
        <KpiDrilldownDrawer
          state={drilldown}
          snapshot={snapshot}
          scope={scope}
          k01={k01}
          k02={k02}
          k03={k03}
          k04={k04}
          k04Zones={k04Hierarchy.zones}
          k04Units={k04Hierarchy.units}
          k06={k06}
          k08={k08}
          laborBasis={laborBasis}
          onChangeLaborBasis={setLaborBasis}
          onChangeState={updater => setDrilldown(prev => (prev ? updater(prev) : prev))}
          onOpenObject={openObject}
          onLocateBooth={handleLocateBooth}
          onClose={() => setDrilldown(null)}
        />
      )}

      {/* Level 3: Single Object Detail Modal (closing returns to exact drilldown state) */}
      {activeObject && (
        <KpiObjectDetailModal
          target={activeObject}
          snapshot={snapshot}
          laborBasis={laborBasis}
          canGoBack={objectStack.length > 1}
          onGoBack={popObject}
          onOpenTarget={openObject}
          onLocateBooth={handleLocateBooth}
          onClose={closeAllObjects}
        />
      )}
    </div>
  );
};

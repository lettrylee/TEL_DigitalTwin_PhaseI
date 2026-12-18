import React from 'react';
import { useI18n } from '../i18n';
import { useTheme } from '../theme';
import {
  K01Result,
  K02Summary,
  K03Summary,
  K04Summary,
  K06Summary,
  K08Summary
} from '../metrics/calculations';
import { CheckCircle2, Clock, Users, Activity, AlertTriangle, AlertOctagon } from 'lucide-react';

interface SummaryCardsProps {
  k01: K01Result;
  k02: K02Summary;
  k03: K03Summary;
  k04: K04Summary;
  k06: K06Summary;
  k08: K08Summary;
  totalOperationalUnits?: number;
  unresolvedIncidentCount?: number;
  onCardClick: (kpiId: string) => void;
}

const ZERO_OR_EMPTY_CLASS = 'text-[var(--text-placeholder)]';
const FOOTER_CLASS = 'block truncate text-sm font-normal leading-5 text-[var(--text-secondary)]';
const VALUE_ROW_CLASS = 'flex min-h-[32px] items-baseline space-x-1.5 my-0.5';

export const SummaryCards: React.FC<SummaryCardsProps> = ({
  k01,
  k02,
  k03,
  k04,
  k06,
  k08,
  totalOperationalUnits,
  unresolvedIncidentCount,
  onCardClick
}) => {
  const { lang } = useI18n();
  const { tokens } = useTheme();
  const isJa = lang === 'ja-JP';
  const noDataText = isJa ? 'データなし' : '暂无数据';

  const k02Diff = k02.totalDiffHours;
  const k02Sign = k02Diff > 0 ? '+' : '';
  const k03Diff = k03.totalDiffHours;
  const k03Sign = k03Diff > 0 ? '+' : '';
  const hasUnfinishedTasks = k01.inProgressTasks + k01.interruptedTasks + k01.notStartedTasks > 0;
  const currentIncidentCount = unresolvedIncidentCount ?? k08.currentUnresolvedCount;
  const measuredUnitCount = k04.resourceBreakdown.length;

  const cardClass =
    'group flex flex-col justify-between rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-2.5 cursor-pointer transition-colors hover:border-[var(--accent-working)]';

  return (
    <div className="grid min-h-[112px] w-full shrink-0 grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 border-b border-[var(--border-default)] bg-[var(--bg-page)] p-2.5 select-none">
      {/* 1. K01 Today's Progress */}
      <div
        data-testid="summary-card-k01"
        onClick={() => onCardClick('K01')}
        className={cardClass}
        style={{ boxShadow: tokens.ui.cardShadow }}
        title={isJa ? '本日有効タスクの完了率（取消除外）' : '今日有效应执行任务完成比例（排除取消）'}
      >
        <div className="flex items-center justify-between">
          <span className="text-[15px] font-bold leading-5 text-[var(--text-secondary)]">
            {isJa ? '本日タスク完了率' : '本日应执行任务完成率'}
          </span>
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent-completed-text)]" />
        </div>
        <div className={VALUE_ROW_CLASS}>
          {k01.completionRate === null ? (
            <span className={`text-2xl font-bold font-mono ${ZERO_OR_EMPTY_CLASS}`}>
              {noDataText}
            </span>
          ) : (
            <>
              <span
                className={`text-2xl font-bold font-mono ${
                  k01.completionRate === 0 ? ZERO_OR_EMPTY_CLASS : 'text-[var(--text-primary)]'
                }`}
              >
                {k01.completionRate === 0 ? '0%' : `${k01.completionRate.toFixed(1)}%`}
              </span>
              <span className="text-sm font-mono text-[var(--text-secondary)]">
                (
                <span className={k01.completedTasks === 0 ? ZERO_OR_EMPTY_CLASS : ''}>
                  {k01.completedTasks}
                </span>
                /
                <span className={k01.totalValidTasks === 0 ? ZERO_OR_EMPTY_CLASS : ''}>
                  {k01.totalValidTasks}
                </span>
                {' '}
                {isJa ? '件' : '任务'})
              </span>
            </>
          )}
        </div>
        <span data-testid="summary-card-footer-k01" className={FOOTER_CLASS}>
          {isJa ? '作業中' : '进行中'} {k01.inProgressTasks} · {isJa ? '中断' : '中断'} {k01.interruptedTasks} · {isJa ? '未着手' : '未开始'} {k01.notStartedTasks}
        </span>
      </div>

      {/* 2. K02 Duration Deviation */}
      <div
        data-testid="summary-card-k02"
        onClick={() => onCardClick('K02')}
        className={cardClass}
        style={{ boxShadow: tokens.ui.cardShadow }}
        title={isJa ? '本日完了タスクの実績所要時間差異（進行中タスクは集計除外）' : '今日已完成任务工期实际偏差（进行中任务不计入最终统计）'}
      >
        <div className="flex items-center justify-between">
          <span className="text-[15px] font-bold leading-5 text-[var(--text-secondary)]">
            {isJa ? '所要時間差異' : '工期偏差'}
          </span>
          <Clock className="h-4 w-4 shrink-0 text-[var(--accent-working-text)]" />
        </div>
        <div className={VALUE_ROW_CLASS}>
          {k02.overallDeviationRate === null ? (
            <span className={`text-2xl font-bold font-mono ${ZERO_OR_EMPTY_CLASS}`}>
              {noDataText}
            </span>
          ) : (
            <>
              <span
                className={`text-2xl font-bold font-mono ${
                  k02.overallDeviationRate === 0
                    ? ZERO_OR_EMPTY_CLASS
                    : k02Diff > 0
                    ? 'text-[var(--accent-exception-text)]'
                    : 'text-[var(--accent-completed-text)]'
                }`}
              >
                {k02.overallDeviationRate === 0 ? '0%' : `${k02Sign}${k02.overallDeviationRate}%`}
              </span>
              <span
                className={`text-sm font-mono ${
                  k02Diff === 0 ? ZERO_OR_EMPTY_CLASS : 'text-[var(--text-secondary)]'
                }`}
              >
                ({k02Diff === 0 ? '0h' : `${k02Sign}${k02Diff}h`})
              </span>
            </>
          )}
        </div>
        <span data-testid="summary-card-footer-k02" className={FOOTER_CLASS}>
          {isJa ? '本日完了タスク：' : '今日已完成任务：'}
          <span className={k02.finishedTaskCount === 0 ? ZERO_OR_EMPTY_CLASS : ''}>
            {k02.finishedTaskCount} {isJa ? '件' : '个'}
          </span>
        </span>
      </div>

      {/* 3. K03 Labor Hours Deviation (baseline style for Line 3) */}
      <div
        data-testid="summary-card-k03"
        onClick={() => onCardClick('K03')}
        className={cardClass}
        style={{ boxShadow: tokens.ui.cardShadow }}
        title={isJa ? '計画工数に対する実績工数（人時）の差異' : '计划人工工数基准对实际人工工数（人时）差异'}
      >
        <div className="flex items-center justify-between">
          <span className="text-[15px] font-bold leading-5 text-[var(--text-secondary)]">
            {isJa ? '工数差異' : '工数偏差'}
          </span>
          <Users className="h-4 w-4 shrink-0 text-[var(--accent-working-text)]" />
        </div>
        <div className={VALUE_ROW_CLASS}>
          {k03.laborDeviationRate === null ? (
            <span className={`text-2xl font-bold font-mono ${ZERO_OR_EMPTY_CLASS}`}>
              {noDataText}
            </span>
          ) : (
            <>
              <span
                className={`text-2xl font-bold font-mono ${
                  k03.laborDeviationRate === 0
                    ? ZERO_OR_EMPTY_CLASS
                    : k03Diff > 0
                    ? 'text-[var(--accent-exception-text)]'
                    : hasUnfinishedTasks
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--accent-completed-text)]'
                }`}
              >
                {k03.laborDeviationRate === 0 ? '0%' : `${k03Sign}${k03.laborDeviationRate}%`}
              </span>
              <span
                className={`text-sm font-mono ${
                  k03Diff === 0 ? ZERO_OR_EMPTY_CLASS : 'text-[var(--text-secondary)]'
                }`}
              >
                (
                {k03Diff === 0
                  ? `0 ${isJa ? '人時' : '人时'}`
                  : `${k03Sign}${k03Diff} ${isJa ? '人時' : '人时'}`}
                )
              </span>
            </>
          )}
        </div>
        <span data-testid="summary-card-footer-k03" className={FOOTER_CLASS}>
          {isJa ? '計画基準・実績：' : '计划基准 · 实报 '}
          <span className={k03.totalActualLaborHours === 0 ? ZERO_OR_EMPTY_CLASS : ''}>
            {k03.totalActualLaborHours} {isJa ? '人時' : '人时'}
          </span>
          {hasUnfinishedTasks ? (isJa ? '（未完含む）' : '（含未完工）') : ''}
        </span>
      </div>

      {/* 4. K04 Today's Area Utilization */}
      <div
        data-testid="summary-card-k04"
        onClick={() => onCardClick('K04')}
        className={cardClass}
        style={{ boxShadow: tokens.ui.cardShadow }}
        title={isJa ? '本日作業ユニットの活動時間（区間和）÷標準利用可能時間' : '今日作业单元活动区间并集 ÷ 标准可用时间'}
      >
        <div className="flex items-center justify-between">
          <span className="text-[15px] font-bold leading-5 text-[var(--text-secondary)]">
            {isJa ? '本日稼働率' : '今日稼动率'}
          </span>
          <Activity className="h-4 w-4 shrink-0 text-[var(--accent-working-text)]" />
        </div>
        <div className={VALUE_ROW_CLASS}>
          {k04.utilizationRate === null ? (
            <span className={`text-2xl font-bold font-mono ${ZERO_OR_EMPTY_CLASS}`}>
              {noDataText}
            </span>
          ) : (
            <>
              <span
                className={`text-2xl font-bold font-mono ${
                  k04.utilizationRate === 0 ? ZERO_OR_EMPTY_CLASS : 'text-[var(--text-primary)]'
                }`}
              >
                {k04.utilizationRate === 0 ? '0%' : `${k04.utilizationRate}%`}
              </span>
              <span className="text-sm font-mono text-[var(--text-secondary)]">
                ({k04.totalActiveMinutes.toLocaleString()}/{k04.totalAvailableMinutes.toLocaleString()} min)
              </span>
            </>
          )}
        </div>
        <span data-testid="summary-card-footer-k04" className={FOOTER_CLASS}>
          {isJa ? '有効統計ユニット：' : '有效统计单元：'}
          <span className={measuredUnitCount === 0 ? ZERO_OR_EMPTY_CLASS : ''}>
            {measuredUnitCount}{totalOperationalUnits ? ` / ${totalOperationalUnits}` : ''}
          </span>
        </span>
      </div>

      {/* 5. K06 Waiting / Interruption Duration */}
      <div
        data-testid="summary-card-k06"
        onClick={() => onCardClick('K06')}
        className={`group flex flex-col justify-between rounded border px-3.5 py-2.5 cursor-pointer transition-colors hover:border-[var(--accent-working)] ${
          k06.ongoingEventCount > 0
            ? 'border-[var(--accent-exception-border)] bg-[var(--accent-exception-bg)]'
            : 'border-[var(--border-default)] bg-[var(--bg-surface)]'
        }`}
        style={{ boxShadow: tokens.ui.cardShadow }}
        title={isJa ? '待機・中断の重複排除累計時間と件数' : '等待/中断去重累计时长与有效事件件数'}
      >
        <div className="flex items-center justify-between">
          <span className="text-[15px] font-bold leading-5 text-[var(--text-primary)]">
            {isJa ? '待機・中断時間' : '等待/中断时长'}
          </span>
          <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--accent-exception-text)]" />
        </div>
        <div className="flex min-h-[32px] items-baseline my-0.5 whitespace-nowrap">
          <span
            className={`text-2xl font-bold font-mono ${
              k06.totalDeduplicatedMinutes === 0
                ? ZERO_OR_EMPTY_CLASS
                : 'text-[var(--accent-exception-text)]'
            }`}
          >
            {k06.totalDeduplicatedMinutes} min
          </span>
          <span
            className={`text-sm font-mono ${
              k06.totalEventCount === 0 ? ZERO_OR_EMPTY_CLASS : 'text-[var(--text-secondary)]'
            }`}
          >
            （{k06.totalEventCount} 件）
          </span>
        </div>
        <span data-testid="summary-card-footer-k06" className={FOOTER_CLASS}>
          {isJa ? '未復旧：' : '未恢复：'}
          <span className={k06.ongoingEventCount === 0 ? ZERO_OR_EMPTY_CLASS : ''}>
            {k06.ongoingEventCount} 件
          </span>
        </span>
      </div>

      {/* 6. K08 Current Incidents */}
      <div
        data-testid="summary-card-k08"
        onClick={() => onCardClick('K08')}
        className={`group flex flex-col justify-between rounded border px-3.5 py-2.5 cursor-pointer transition-colors hover:border-[var(--accent-working)] ${
          currentIncidentCount > 0
            ? 'border-[var(--accent-exception-border)] bg-[var(--accent-exception-bg)]'
            : 'border-[var(--border-default)] bg-[var(--bg-surface)]'
        }`}
        style={{ boxShadow: tokens.ui.cardShadow }}
        title={isJa ? '未対応・対応中の異常件数（クリックで一覧へ）' : '未处理与处理中的当前异常总数（点击进入异常清单）'}
      >
        <div className="flex items-center justify-between">
          <span className="text-[15px] font-bold leading-5 text-[var(--text-primary)]">
            {isJa ? '現在の異常' : '当前异常'}
          </span>
          <AlertOctagon className="h-4 w-4 shrink-0 text-[var(--accent-exception-text)]" />
        </div>
        <div className={VALUE_ROW_CLASS}>
          <span
            className={`text-2xl font-bold font-mono ${
              currentIncidentCount === 0
                ? ZERO_OR_EMPTY_CLASS
                : 'text-[var(--accent-exception-text)]'
            }`}
          >
            {currentIncidentCount} 件
          </span>
        </div>
        <span data-testid="summary-card-footer-k08" className={FOOTER_CLASS}>
          {isJa ? '本日報告件数：' : '本日上报：'}
          <span className={k08.todayIncidentCount === 0 ? ZERO_OR_EMPTY_CLASS : ''}>
            {k08.todayIncidentCount} 件
          </span>
        </span>
      </div>
    </div>
  );
};

import React from 'react';
import { useI18n } from '../i18n';
import { useTheme } from '../theme';
import { BoothSpatial } from '../domain/types';
import { K01Result, K04Summary, K06Summary } from '../metrics/calculations';
import { ChevronDown, ChevronUp, BarChart2 } from 'lucide-react';

interface BottomChartsProps {
  booths: BoothSpatial[];
  k01: K01Result;
  k04: K04Summary;
  k06: K06Summary;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectStation: (boothId: string) => void;
}

export const BottomCharts: React.FC<BottomChartsProps> = ({
  booths,
  k01,
  k04,
  k06,
  collapsed,
  onToggleCollapse,
  onSelectStation
}) => {
  const { lang, t } = useI18n();
  const { tokens } = useTheme();
  const c = tokens.chart;
  const isJa = lang === 'ja-JP';

  const headerTitle = isJa ? 'エリア統計サマリー' : '区域统计总览';

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={false}
        className="flex h-10 w-full cursor-pointer items-center justify-between border-t border-[var(--border-default)] bg-[var(--bg-surface)] px-4 text-sm select-none transition-colors hover:bg-[var(--bg-subtle)]"
        title={isJa ? 'チャート展開' : '展开图表'}
      >
        <div className="flex items-center space-x-2 text-[15px] font-bold text-[var(--text-primary)]">
          <BarChart2 className="h-4 w-4 text-[var(--accent-working-text)]" />
          <span>{headerTitle}</span>
        </div>
        <span className="flex items-center space-x-1 text-[15px] font-medium text-[var(--accent-working-text)]">
          <span>{isJa ? '展開' : '展开'}</span>
          <ChevronUp className="h-4 w-4" />
        </span>
      </button>
    );
  }

  // Task distribution data
  const statusItems = [
    { label: t('COMPLETED'), count: k01.completedTasks, color: c.completed },
    { label: t('IN_PROGRESS'), count: k01.inProgressTasks, color: c.working },
    { label: t('INTERRUPTED'), count: k01.interruptedTasks, color: c.exception },
    { label: t('NOT_STARTED'), count: k01.notStartedTasks, color: c.neutral },
  ];
  const maxTaskCount = Math.max(1, k01.totalValidTasks);

  return (
    <div
      data-testid="bottom-charts-panel"
      className="flex w-full shrink-0 flex-col border-t border-[var(--border-default)] bg-[var(--bg-surface)] select-none text-sm"
    >
      {/* Bar Header (entire bar triggers expand/collapse) */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={true}
        className="flex h-10 w-full shrink-0 cursor-pointer items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-subtle)] px-4 transition-colors hover:bg-[var(--bg-surface)]"
        title={isJa ? 'チャート格納' : '收起图表'}
      >
        <div className="flex items-center space-x-2 text-[15px] font-bold text-[var(--text-primary)]">
          <BarChart2 className="h-4 w-4 text-[var(--accent-working-text)]" />
          <span>{headerTitle}</span>
        </div>
        <span className="flex items-center space-x-1 text-[15px] font-medium text-[var(--text-secondary)]">
          <span>{isJa ? '格納' : '收起'}</span>
          <ChevronDown className="h-4 w-4" />
        </span>
      </button>

      {/* 3 Columns of compact charts (auto-sized to tallest card, no internal clipping) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 p-3 bg-[var(--bg-page)]">
        {/* Chart 1: K01 Task Status Stack */}
        <div
          className="rounded border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5 flex flex-col justify-between gap-2"
          style={{ boxShadow: tokens.ui.cardShadow }}
        >
          <div className="flex justify-between items-center gap-2 text-[var(--text-primary)]">
            <span className="font-semibold text-[15px]">{isJa ? 'タスク状態別分布' : '任务状态分布'}</span>
            <span className="font-mono text-sm text-[var(--text-secondary)] whitespace-nowrap">
              {isJa ? '計 ' : '计 '}
              <strong className="font-bold text-[var(--text-primary)]">{k01.totalValidTasks}</strong>
              {isJa ? ' 件' : ' 条'}
            </span>
          </div>

          <div className="space-y-1.5">
            {statusItems.map(item => (
              <div key={item.label} className="flex items-center space-x-2.5">
                <span className="w-20 shrink-0 truncate text-sm text-[var(--text-secondary)]">{item.label}</span>
                <div className="flex-1 h-3.5 rounded-sm overflow-hidden" style={{ backgroundColor: c.trackBg }}>
                  <div
                    className="h-full rounded-sm transition-all duration-300"
                    style={{
                      width: `${(item.count / maxTaskCount) * 100}%`,
                      backgroundColor: item.color
                    }}
                  />
                </div>
                <span className="font-mono text-sm font-bold text-[var(--text-primary)] w-7 text-right">
                  {item.count}
                </span>
              </div>
            ))}
          </div>

          <div className="text-[13px] text-[var(--text-muted)] border-t border-[var(--border-subtle)] pt-1.5">
            {isJa ? '単位：タスク数（設備生産台数とは異なります）' : '统计单位：有效任务条数（非设备产量）'}
          </div>
        </div>

        {/* Chart 2: K04 Utilization by Booth */}
        <div
          className="rounded border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5 flex flex-col justify-between gap-2"
          style={{ boxShadow: tokens.ui.cardShadow }}
        >
          <div className="flex justify-between items-center gap-2 text-[var(--text-primary)]">
            <span className="font-semibold text-[15px]">{isJa ? 'ブース別稼働率 Top 5' : '工位稼动率对比 (Top 5)'}</span>
            <span className="font-mono text-sm font-bold text-[var(--accent-working-text)] whitespace-nowrap">
              {k04.utilizationRate !== null ? `${k04.utilizationRate}% ${isJa ? '加重計' : '加权总计'}` : (isJa ? 'データなし' : '暂无数据')}
            </span>
          </div>

          <div className="space-y-1.5">
            {k04.resourceBreakdown.length > 0 ? (
              [...k04.resourceBreakdown]
                .sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1))
                .slice(0, 4)
                .map(res => {
                  const boothObj = booths.find(b => b.boothId === res.resourceId);
                  const displayName = boothObj ? (isJa ? boothObj.nameJa : boothObj.nameZh) : res.resourceId;
                  return (
                    <div
                      key={res.resourceId}
                      onClick={() => onSelectStation(res.resourceId)}
                      className="group flex cursor-pointer items-center space-x-2.5 hover:bg-[var(--bg-hover)] rounded px-1 py-0.5"
                      title={displayName}
                    >
                      <span className="w-36 shrink-0 truncate text-sm font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-working-text)]">
                        {displayName}
                      </span>
                      <div className="flex-1 h-3 rounded-sm overflow-hidden" style={{ backgroundColor: c.trackBg }}>
                        <div
                          className="h-full rounded-sm transition-all duration-300"
                          style={{ width: `${res.rate}%`, backgroundColor: c.working }}
                        />
                      </div>
                      <span className="font-mono text-sm font-semibold text-[var(--text-primary)] w-14 text-right">
                        {res.rate}%
                      </span>
                    </div>
                  );
                })
            ) : (
              <div className="py-4 text-center text-sm text-[var(--text-muted)]">
                {isJa ? 'データなし' : '暂无数据'}
              </div>
            )}
          </div>

          <div className="text-[13px] text-[var(--text-muted)] border-t border-[var(--border-subtle)] pt-1.5">
            {isJa ? '活動区間の和集合÷基準可能時間 (480分)' : '稼动口径：活动区间并集 ÷ 标准可用时间 (480min)'}
          </div>
        </div>

        {/* Chart 3: K06 Interruption Causes */}
        <div
          className="rounded border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5 flex flex-col justify-between gap-2"
          style={{ boxShadow: tokens.ui.cardShadow }}
        >
          <div className="flex justify-between items-center gap-2 text-[var(--text-primary)]">
            <span className="font-semibold text-[15px]">{isJa ? '実待機要因と累計所要時間' : '实际停工等待原因与时长'}</span>
            <span className="font-mono text-sm font-bold text-[var(--accent-exception-text)] whitespace-nowrap">
              {k06.totalDeduplicatedMinutes}m {isJa ? '累計' : '累计'}
            </span>
          </div>

          <div className="space-y-2">
            {k06.reasonDistribution.length > 0 ? (
              k06.reasonDistribution.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between text-sm">
                  <span className="truncate flex-1 pr-2 text-[var(--text-secondary)]" title={isJa ? item.reasonJa : item.reasonZh}>
                    • {isJa ? item.reasonJa : item.reasonZh}
                  </span>
                  <div className="flex items-center space-x-2 font-mono text-sm shrink-0">
                    <span className="text-[var(--text-muted)]">({item.count}件)</span>
                    <span className="text-[var(--accent-exception-text)] font-bold">{item.durationMinutes}m</span>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center text-sm text-[var(--text-muted)] py-2">{t('none')}</div>
            )}
          </div>

          <div className="text-[13px] text-[var(--text-muted)] border-t border-[var(--border-subtle)] pt-1.5">
            {isJa ? '重複排除済累計時間（工場全体停工ではありません）' : '去重累计等待时间（非整厂停工）'}
          </div>
        </div>
      </div>
    </div>
  );
};

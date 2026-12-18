import React, { useEffect } from 'react';
import { useI18n } from '../i18n';
import { useTheme } from '../theme';
import { DataSnapshot, ShortageDetail, UnifiedIncident, InterruptionEvent } from '../domain/types';
import { normalizeIncidentStatus } from '../domain/query';
import { formatSnapshotTime, formatTokyoDateTime, isValidSnapshotTimestamp } from '../domain/time';
import { calculateK06 } from '../metrics/calculations';
import { X, Package, AlertTriangle } from 'lucide-react';
import { getStatusColor } from '../theme/tokens';

interface ShortageModalProps {
  shortage: ShortageDetail;
  incident?: UnifiedIncident;
  interruptions: InterruptionEvent[];
  snapshot?: DataSnapshot;
  onClose: () => void;
}

export const ShortageModal: React.FC<ShortageModalProps> = ({
  shortage,
  incident,
  interruptions,
  snapshot,
  onClose
}) => {
  const { lang, t } = useI18n();
  const { theme } = useTheme();
  const isJa = lang === 'ja-JP';

  const displayStatus = normalizeIncidentStatus(shortage.status);
  const statusColor = getStatusColor(displayStatus, theme);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const relatedInterruptions = interruptions.filter(
    i => i.associatedIncidentId === shortage.incidentId
  );
  const k06Related = calculateK06(relatedInterruptions, snapshot?.snapshotTimeJst);

  const boothObj = incident?.boothId && snapshot
    ? snapshot.booths.find(b => b.boothId === incident.boothId) ||
      snapshot.booths.find(b => b.regionBoothId === incident.boothId)
    : undefined;
  const zoneObj = boothObj && snapshot
    ? snapshot.zones.find(z => z.zoneId === boothObj.zoneId)
    : undefined;
  const taskObj = incident?.taskId && snapshot
    ? snapshot.tasks.find(tk => tk.taskId === incident.taskId)
    : undefined;

  // Compare expectedArrival vs promisedArrival (only from existing timestamps, no prediction)
  const arrivalDiffMinutes = (() => {
    if (!isValidSnapshotTimestamp(shortage.promisedArrival) || !isValidSnapshotTimestamp(shortage.expectedArrival)) {
      return null;
    }
    const diff = Math.round(
      (new Date(shortage.expectedArrival).getTime() - new Date(shortage.promisedArrival).getTime()) / 60000
    );
    return Number.isFinite(diff) ? diff : null;
  })();

  const hasOngoingWait = k06Related.ongoingEventCount > 0;
  const hasRecoveredWait = k06Related.eventDetails.some(d => !d.isOngoingAtSnapshot && !!d.event.recovery);

  const recoveryFactText = (() => {
    if (relatedInterruptions.length === 0) {
      return isJa ? '本欠品によるライン停止は発生していません。' : '当前缺料未造成工位停工等待。';
    }
    if (hasOngoingWait) {
      const matLabel = t(shortage.fieldArrivalStatus as any);
      return isJa
        ? `資材状況：${matLabel}。現時点で作業再開記録はありません。`
        : `当前物料状态：${matLabel}，尚无恢复作业记录。`;
    }
    if (hasRecoveredWait) {
      return isJa ? '停止待機は復旧記録が確認されています。' : '已有实际恢复作业记录。';
    }
    return isJa ? '復旧記録を確認中です。' : '尚无恢复作业记录。';
  })();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 select-none">
      <div
        data-testid="shortage-modal"
        className="relative flex max-h-[90vh] w-full max-w-3xl flex-col rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden text-sm text-[var(--text-secondary)]"
      >
        {/* Header */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-subtle)] px-5">
          <div className="flex items-center space-x-2.5 min-w-0">
            <Package className="h-5 w-5 text-[var(--accent-working-text)] shrink-0" />
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              {isJa ? '欠品詳細' : '缺料事件详情'}
            </h3>
            <span className="font-mono text-sm text-[var(--accent-working-text)] font-semibold">
              {incident?.mesIncidentId || shortage.incidentId}
            </span>
          </div>
          <button onClick={onClose} className="rounded p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Section 1: Event & Affected Objects */}
          <div className="rounded border border-[var(--accent-working-border)] bg-[var(--accent-working-bg)] p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-[var(--accent-working-text)]">
                {isJa ? '1. イベント・影響対象' : '1. 事件与影响对象'}
              </span>
              <span
                className="whitespace-nowrap rounded px-2.5 py-0.5 text-xs font-bold"
                style={{ color: statusColor, backgroundColor: `${statusColor}20`, border: `1px solid ${statusColor}` }}
              >
                {t(displayStatus as any)}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
              <div>
                <div className="text-xs text-[var(--text-muted)]">{isJa ? 'MESイベントID' : 'MES 来源事件编号'}</div>
                <div className="font-mono font-bold text-[var(--text-primary)] mt-0.5">
                  {incident?.mesIncidentId || '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">{isJa ? '統一イベントID' : '系统统一事件编号'}</div>
                <div className="font-mono font-semibold text-[var(--text-primary)] mt-0.5">
                  {shortage.incidentId}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">{isJa ? '現在待機時間' : '当前等待时长'}</div>
                <div data-testid="shortage-wait-min" className="font-mono font-bold text-[var(--accent-exception-text)] mt-0.5">
                  {relatedInterruptions.length > 0 ? `${k06Related.totalDeduplicatedMinutes} ${isJa ? '分' : '分钟'}` : '0 分钟'}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">{isJa ? 'フロア・エリア' : '所属楼层 / 区域'}</div>
                <div className="font-semibold text-[var(--text-primary)] mt-0.5">
                  {zoneObj ? (isJa ? zoneObj.nameJa : zoneObj.nameZh) : (boothObj ? (boothObj.floorId === '3-3F' ? '3F' : '2F') : t('unmapped'))}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">{isJa ? '作業ユニット' : '工作单元'}</div>
                <div className="font-mono font-bold text-[var(--text-primary)] mt-0.5">
                  {boothObj ? (boothObj.displayCode || boothObj.boothId) : (incident?.boothId || t('unmapped'))}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">{isJa ? '関連タスク / オーダー' : '关联任务 / 订单'}</div>
                <div className="font-mono font-semibold text-[var(--text-primary)] mt-0.5">
                  {taskObj ? `${taskObj.taskId} · ${taskObj.orderId}` : (incident?.taskId || '—')}
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Shortage Facts */}
          <div className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-4">
            <div className="text-sm font-bold text-[var(--accent-working-text)] mb-3">
              {isJa ? '2. 欠品情報' : '2. 缺料信息'}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
              <div className="col-span-2 sm:col-span-2">
                <div className="text-xs text-[var(--text-muted)]">{t('materialName')}</div>
                <div className="font-bold text-[var(--text-primary)] mt-0.5">
                  {isJa ? shortage.materialNameJa : shortage.materialNameZh}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">{t('materialCode')}</div>
                <div className="font-mono font-bold text-[var(--text-primary)] mt-0.5">{shortage.materialCode}</div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">{t('shortageQty')}</div>
                <div className="font-mono font-bold text-[var(--accent-exception-text)] mt-0.5">
                  {shortage.shortageQuantity} {shortage.unit}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">{t('demandDate')}</div>
                <div className="font-mono text-[var(--text-primary)] mt-0.5">
                  {shortage.demandDate.replace(/-/g, '/')}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">{t('fieldStatus')}</div>
                <div className="mt-0.5">
                  <span className="rounded bg-[var(--accent-neutral-bg)] px-2 py-0.5 text-xs font-bold text-[var(--text-primary)]">
                    {t(shortage.fieldArrivalStatus as any)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Arrival Information & Promised vs Expected Diff */}
          <div className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-[var(--accent-working-text)]">
                {isJa ? '3. 入荷・配膳情報' : '3. 到货信息'}
              </span>
              {arrivalDiffMinutes !== null && (
                <span
                  data-testid="shortage-arrival-diff"
                  className={`rounded px-2.5 py-0.5 text-xs font-bold font-mono ${
                    arrivalDiffMinutes > 0
                      ? 'bg-[var(--accent-exception-bg)] text-[var(--accent-exception-text)]'
                      : 'bg-[var(--accent-completed-bg)] text-[var(--accent-completed-text)]'
                  }`}
                >
                  {arrivalDiffMinutes > 0
                    ? (isJa ? `回答納期より ${arrivalDiffMinutes} 分遅延見込` : `预计晚于承诺 ${arrivalDiffMinutes} 分钟`)
                    : arrivalDiffMinutes < 0
                    ? (isJa ? `回答納期より ${Math.abs(arrivalDiffMinutes)} 分早期見込` : `预计早于承诺 ${Math.abs(arrivalDiffMinutes)} 分钟`)
                    : (isJa ? '回答納期どおり' : '与承诺到货一致')}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <div>
                <div className="text-xs text-[var(--text-muted)]">{t('promisedArrival')}</div>
                <div className="font-mono font-semibold text-[var(--text-primary)] mt-0.5">
                  {formatTokyoDateTime(shortage.promisedArrival)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">{t('expectedArrival')}</div>
                <div className="font-mono font-semibold text-[var(--text-primary)] mt-0.5">
                  {formatTokyoDateTime(shortage.expectedArrival)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">{t('actualArrival')}</div>
                <div className="font-mono text-[var(--text-primary)] mt-0.5">
                  {formatTokyoDateTime(shortage.actualArrival)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">{t('respDept')}</div>
                <div className="text-[var(--text-primary)] mt-0.5">
                  {isJa ? shortage.responsibleDeptJa : shortage.responsibleDeptZh}
                </div>
              </div>
            </div>
          </div>

          {/* Section 4: Work Impact & Recovery Status */}
          <div className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2 text-sm font-bold text-[var(--accent-exception-text)]">
                <AlertTriangle className="h-4 w-4" />
                <span>{isJa ? '4. 作業影響・復旧状況' : '4. 作业影响与恢复情况'}</span>
              </div>
              {snapshot?.snapshotTimeJst && (
                <span className="font-mono text-xs text-[var(--text-muted)]">
                  {isJa ? '基準時点：' : '数据截至：'}{formatSnapshotTime(snapshot.snapshotTimeJst, lang, 'full')}
                </span>
              )}
            </div>

            <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]">
              {recoveryFactText}
            </div>

            {k06Related.eventDetails.length > 0 && (
              <div className="space-y-2">
                {k06Related.eventDetails.map(({ event: it, effectiveDurationMinutes, isOngoingAtSnapshot }) => (
                  <div key={it.interruptionId} className="flex items-center justify-between rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-sm">
                    <div>
                      <div className="font-semibold text-[var(--text-primary)]">{isJa ? it.reasonJa : it.reasonZh}</div>
                      <div className="text-xs text-[var(--text-muted)] font-mono mt-1">
                        {formatTokyoDateTime(it.start)} ~ {it.recovery ? formatTokyoDateTime(it.recovery) : (isJa ? '未復旧（基準時点まで集計）' : '尚未恢复（计算至数据时点）')}
                      </div>
                    </div>
                    <span className="font-mono font-bold text-[var(--accent-exception-text)] shrink-0">
                      {effectiveDurationMinutes} {isJa ? '分' : '分钟'} · {isOngoingAtSnapshot ? (isJa ? '未復旧' : '未恢复') : (isJa ? '復旧済' : '已恢复')}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-1 text-xs text-[var(--text-muted)]">
              <span className="font-semibold text-[var(--text-secondary)]">{t('downstreamTasks')}：</span>
              {shortage.associatedDownstreamTasks && shortage.associatedDownstreamTasks.length > 0
                ? shortage.associatedDownstreamTasks.join('、')
                : (isJa ? '明確な関連後工程タスクの記録は未取得です。' : '未取得明确的关联下游任务依据。')}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-[var(--border-default)] bg-[var(--bg-subtle)] p-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[36px] items-center justify-center whitespace-nowrap rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-5 py-2 text-[15px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
          >
            {t('close')}
          </button>
        </div>
      </div>
    </div>
  );
};

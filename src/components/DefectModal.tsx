import React, { useEffect } from 'react';
import { useI18n } from '../i18n';
import { DataSnapshot, DefectDetail, UnifiedIncident } from '../domain/types';
import { normalizeIncidentStatus } from '../domain/query';
import { formatSnapshotTime, formatTokyoDateTime, formatTokyoShortTime } from '../domain/time';
import { calculateK09ForDefect } from '../metrics/calculations';
import { X, AlertOctagon, ShieldCheck, BellRing, GitBranch } from 'lucide-react';

interface DefectModalProps {
  defect: DefectDetail;
  incident?: UnifiedIncident;
  snapshot?: DataSnapshot;
  onClose: () => void;
}

export const DefectModal: React.FC<DefectModalProps> = ({ defect, incident, snapshot, onClose }) => {
  const { lang, t } = useI18n();
  const isJa = lang === 'ja-JP';

  const k09 = calculateK09ForDefect(defect, snapshot?.snapshotTimeJst);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const mesAlertActive = defect.mesAlertActive ?? incident?.mesAlertActive;
  const defectStatus = normalizeIncidentStatus(defect.status ?? incident?.status ?? 'OPEN');
  const isUnresolved = defectStatus === 'OPEN' || defectStatus === 'PROCESSING';

  const boothObj = incident?.boothId
    ? snapshot?.booths.find(b => b.boothId === incident.boothId) ||
      snapshot?.booths.find(b => b.regionBoothId === incident.boothId)
    : undefined;
  const procId = defect.processId || incident?.processId;
  const procName = defect.processZh
    ? (isJa ? defect.processJa : defect.processZh)
    : incident?.processZh
    ? (isJa ? incident.processJa : incident.processZh)
    : undefined;

  const currentStepLabel = defect.closedAt || defectStatus === 'CLOSED'
    ? (isJa ? '完了（是正完了）' : '已关闭（闭环完成）')
    : defect.completedAt
    ? (isJa ? '処置完了・クローズ待ち' : '处理完成 · 待关闭确认')
    : defect.processingStartedAt
    ? (isJa ? '原因調査・是正対応中' : '原因调查与整改处理中')
    : defect.acceptedAt
    ? (isJa ? '受付済・対応着手待ち' : '已受理 · 待开始处理')
    : (isJa ? '発生直後・受付待ち' : '刚发生 · 待受理');

  const timeline = [
    { label: isJa ? '発生' : '发生', time: defect.occurredAt, done: !!defect.occurredAt },
    { label: isJa ? '受付' : '受理', time: defect.acceptedAt, done: !!defect.acceptedAt },
    { label: isJa ? '対応開始' : '开始处理', time: defect.processingStartedAt, done: !!defect.processingStartedAt },
    { label: isJa ? '対応完了' : '处理完成', time: defect.completedAt, done: !!defect.completedAt },
    { label: isJa ? 'クローズ' : '关闭确认', time: defect.closedAt, done: !!defect.closedAt },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 select-none">
      <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden text-sm text-[var(--text-secondary)]">
        {/* Header */}
        <div className="flex h-14 items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-subtle)] px-5">
          <div className="flex items-center space-x-2.5">
            <AlertOctagon className="h-5 w-5 text-[var(--accent-exception-text)]" />
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              {isJa ? '不具合詳細（Q-vics / EDOS経由）' : '异常事件详情（Q-vics 经 EDOS）'}
            </h3>
            <span className="font-mono text-sm text-[var(--accent-exception-text)] font-semibold">{defect.incidentId}</span>
          </div>
          <button onClick={onClose} className="rounded p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Top Dual Status Strip: MES Station Alert / Initial Action vs Defect Resolution Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              className={`rounded border p-3.5 ${
                mesAlertActive === true
                  ? 'border-[var(--accent-exception-border)] bg-[var(--accent-exception-bg)]'
                  : 'border-[var(--border-default)] bg-[var(--bg-page)]'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="flex items-center space-x-1.5 text-[13px] font-bold text-[var(--text-secondary)]">
                  <BellRing className="h-3.5 w-3.5" />
                  <span>{isJa ? '現場側 MES ブース警報' : '现场作业侧 · MES 工位告警'}</span>
                </span>
                <span
                  className={`whitespace-nowrap rounded px-2.5 py-0.5 text-sm font-bold ${
                    mesAlertActive === true
                      ? 'bg-[var(--accent-exception)] text-[var(--text-on-accent)]'
                      : mesAlertActive === false
                      ? 'bg-[var(--accent-completed-bg)] text-[var(--accent-completed-text)]'
                      : 'bg-[var(--accent-neutral-bg)] text-[var(--text-muted)]'
                  }`}
                >
                  {mesAlertActive === true
                    ? (isJa ? '初動対応待ち' : '待初步处置')
                    : mesAlertActive === false
                    ? (isJa ? '初動対応済' : '工位告警已解除')
                    : (isJa ? '状態不明' : '状态未知')}
                </span>
              </div>
              <div className="text-[13px] text-[var(--text-secondary)] space-y-1">
                {defect.mesInitialActionAt && (
                  <div className="text-xs text-[var(--text-muted)] font-mono">
                    {isJa ? '初動対応日時：' : '现场初步处置时间：'}{formatTokyoDateTime(defect.mesInitialActionAt)}
                  </div>
                )}
                <div>
                  {defect.mesInitialActionNoteZh
                    ? (isJa ? defect.mesInitialActionNoteJa : defect.mesInitialActionNoteZh)
                    : (isJa ? '初動対応記録は未登録です。' : '暂无现场初步处置记录。')}
                </div>
              </div>
            </div>

            <div
              className={`rounded border p-3.5 ${
                isUnresolved
                  ? 'border-[var(--accent-exception-border)] bg-[var(--accent-exception-bg)]'
                  : 'border-[var(--border-default)] bg-[var(--bg-page)]'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[13px] font-bold text-[var(--text-secondary)]">
                  {isJa ? '品質管理側 Q-vics 状態' : '质量管理侧 · Q-vics 事件状态'}
                </span>
                <span
                  className={`whitespace-nowrap rounded px-2.5 py-0.5 text-sm font-bold ${
                    isUnresolved
                      ? 'bg-[var(--accent-exception)] text-[var(--text-on-accent)]'
                      : 'bg-[var(--accent-neutral-bg)] text-[var(--text-muted)]'
                  }`}
                >
                  {t(defectStatus as any)}
                </span>
              </div>
              <div className="text-[13px] text-[var(--text-secondary)] space-y-1">
                <div>
                  {isUnresolved
                    ? (isJa ? 'MES警報解除後も、Q-vics側で正式クローズされるまで対応中として管理されます。' : 'MES 工位告警解除与质量事件关闭为独立状态，Q-vics 质量事件仍在处理中。')
                    : (isJa ? 'Q-vics の是正処置およびクローズ確認が完了しています。' : 'Q-vics 质量事件已完成整改与正式关闭确认。')}
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  {t('respDept')}：{isJa ? defect.responsibleDeptJa : defect.responsibleDeptZh}
                </div>
              </div>
            </div>
          </div>

          {/* Priority Location & Step Block */}
          <div className="rounded border border-[var(--accent-working-border)] bg-[var(--accent-working-bg)] p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-[13px]">
            <div>
              <div className="text-[var(--text-muted)]">{isJa ? '発生ブース' : '异常发生工位'}</div>
              <div className="mt-0.5 font-bold text-[15px] text-[var(--text-primary)]">
                {boothObj ? (isJa ? boothObj.nameJa : boothObj.nameZh) : (incident?.boothId || t('unmapped'))}
              </div>
            </div>
            <div>
              <div className="text-[var(--text-muted)]">{isJa ? '発生工程' : '关联发生工序'}</div>
              <div className="mt-0.5 font-bold text-[15px] text-[var(--text-primary)]">
                {procName ? `${procId ? procId + ' · ' : ''}${procName}` : (isJa ? 'データなし' : '暂无数据')}
              </div>
            </div>
            <div>
              <div className="text-[var(--text-muted)]">{isJa ? '現在の対応段階' : '当前处理到哪一步'}</div>
              <div className="mt-0.5 font-bold text-[15px] text-[var(--accent-working-text)]">{currentStepLabel}</div>
            </div>
          </div>

          {/* Timeline & Durations (K09) */}
          <div className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-4">
            <div className="text-[15px] font-bold text-[var(--accent-working-text)] mb-3 flex items-center justify-between">
              <span>{isJa ? '1. イベント対応履歴タイムライン' : '1. 事件处理履历时间线'}</span>
              <span className="font-mono text-xs text-[var(--text-muted)]">
                {isJa ? `出典: Q-vics（EDOS経由） · ${defect.qvicsId}` : `来源: Q-vics（经 EDOS） · ${defect.qvicsId}`}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-2 text-center my-3">
              {timeline.map((step, idx) => (
                <div key={idx} className="flex flex-col items-center">
                  <div
                    className={`h-7 w-7 rounded-full flex items-center justify-center text-sm font-bold ${
                      step.done
                        ? 'bg-[var(--accent-completed)] text-[var(--text-on-accent)]'
                        : 'bg-[var(--accent-neutral-bg)] text-[var(--text-muted)]'
                    }`}
                  >
                    {idx + 1}
                  </div>
                  <span className="mt-1.5 font-semibold text-[13px] text-[var(--text-primary)]">{step.label}</span>
                  <span className="font-mono text-xs text-[var(--text-muted)] mt-0.5 truncate w-full">
                    {formatTokyoShortTime(step.time, snapshot?.snapshotTimeJst || defect.occurredAt)}
                  </span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-3 border-t border-[var(--border-subtle)] pt-3 mt-2 text-center">
              <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
                <div className="text-[13px] text-[var(--text-muted)]">{t('responseDuration')}</div>
                <div data-testid="defect-response-min" className="font-mono text-base font-bold text-[var(--text-primary)]">
                  {k09.responseMinutes !== null ? `${k09.responseMinutes} ${isJa ? '分' : '分钟'}` : '—'}
                </div>
              </div>
              <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
                <div className="text-[13px] text-[var(--text-muted)]">
                  {k09.isProcessingOngoing
                    ? (isJa ? '経過対応時間' : '已处理时间')
                    : t('processingDuration')}
                </div>
                <div data-testid="defect-processing-min" className="font-mono text-base font-bold text-[var(--accent-working-text)]">
                  {k09.processingMinutes !== null ? `${k09.processingMinutes} ${isJa ? '分' : '分钟'}` : '—'}
                </div>
              </div>
              <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
                <div className="text-[13px] text-[var(--text-muted)]">
                  {k09.totalStatusMode === 'ONGOING'
                    ? (isJa ? '発生経過時間' : '事件已持续')
                    : k09.totalStatusMode === 'AWAITING_CLOSE'
                    ? (isJa ? '処置完了・クローズ待ち' : '事件已持续（待关闭）')
                    : t('totalDuration')}
                </div>
                <div data-testid="defect-total-min" className="font-mono text-base font-bold text-[var(--accent-exception-text)]">
                  {k09.totalDurationMinutes !== null ? `${k09.totalDurationMinutes} ${isJa ? '分' : '分钟'}` : '—'}
                </div>
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>
                {k09.invalidReasonZh
                  ? (isJa ? k09.invalidReasonJa : k09.invalidReasonZh)
                  : k09.totalStatusMode === 'ONGOING'
                  ? (isJa ? '未クローズのためデータ基準時点までの経過時間を表示しています。' : '未关闭事件按当前业务数据时点核算已持续时长。')
                  : k09.totalStatusMode === 'AWAITING_CLOSE'
                  ? (isJa ? '処置完了済・正式クローズ確認待ち。' : '已处理完成，等待正式关闭确认。')
                  : (isJa ? '正式クローズ時点までの実績時間です。' : '按正式关闭确认时间核算完整历时。')}
              </span>
              {snapshot?.snapshotTimeJst && (
                <span className="font-mono shrink-0">
                  {isJa ? '基準時点：' : '数据截至：'}{formatSnapshotTime(snapshot.snapshotTimeJst, lang, 'full')}
                </span>
              )}
            </div>
          </div>

          {/* Phenomenon & Action */}
          <div className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-4 space-y-3">
            <div>
              <span className="text-sm font-bold text-[var(--text-muted)]">{t('phenomenon')}:</span>
              <p className="mt-1 text-sm text-[var(--text-primary)] font-medium leading-relaxed">
                {isJa ? defect.phenomenonJa : defect.phenomenonZh}
              </p>
            </div>
            <div>
              <span className="text-sm font-bold text-[var(--text-muted)]">{t('reason')}:</span>
              <p className="mt-1 text-sm text-[var(--text-secondary)] leading-relaxed">
                {isJa ? defect.existingReasonJa : defect.existingReasonZh}
              </p>
            </div>
            <div>
              <span className="text-sm font-bold text-[var(--accent-working-text)]">{t('handlingAction')}:</span>
              <p className="mt-1 text-sm text-[var(--text-primary)] leading-relaxed">
                {isJa ? defect.handlingActionJa : defect.handlingActionZh}
              </p>
            </div>
          </div>

          {/* Downstream Affected Processes (explicit link or "下游影响待确认") */}
          <div className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-4">
            <div className="flex items-center space-x-2 text-sm font-bold text-[var(--accent-working-text)] mb-2">
              <GitBranch className="h-4 w-4" />
              <span>{isJa ? '影響を受ける下流工程' : '下游受影响工序'}</span>
            </div>
            {defect.affectedDownstreamProcesses && defect.affectedDownstreamProcesses.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {defect.affectedDownstreamProcesses.map(dp => (
                  <span
                    key={dp.processId}
                    className="inline-flex items-center space-x-1.5 rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1 text-sm font-medium text-[var(--text-primary)]"
                  >
                    <span className="font-mono text-[var(--accent-working-text)]">{dp.processId}</span>
                    <span>{isJa ? dp.processJa : dp.processZh}</span>
                  </span>
                ))}
              </div>
            ) : (
              <div className="text-sm font-medium text-[var(--text-secondary)]">
                {isJa ? '下流工程への影響要確認（明確な紐付け根拠なし）' : '下游影响待确认（暂无明确关联依据）'}
              </div>
            )}
          </div>

          {/* Responsibilities & Recovery Condition */}
          <div className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-4 grid grid-cols-2 gap-3 text-sm">
            <div>
              <span className="text-[var(--text-muted)]">{t('respDept')}: </span>
              <span className="text-[var(--text-primary)]">{isJa ? defect.responsibleDeptJa : defect.responsibleDeptZh}</span>
            </div>
            <div>
              <span className="text-[var(--text-muted)]">{t('respPerson')}: </span>
              <span className="text-[var(--text-primary)]">{defect.responsiblePerson}</span>
            </div>
            {defect.recoveryConditionZh && (
              <div className="col-span-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-sm">
                <div className="flex items-center space-x-1.5 text-[var(--accent-completed-text)] font-bold mb-1">
                  <ShieldCheck className="h-4 w-4" />
                  <span>{t('recoveryCondition')}:</span>
                </div>
                <p className="text-[var(--text-secondary)]">
                  {isJa ? defect.recoveryConditionJa : defect.recoveryConditionZh}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-[var(--border-default)] bg-[var(--bg-subtle)] p-4">
          <button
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

import React, { useEffect } from 'react';
import { useI18n } from '../i18n';
import { useTheme } from '../theme';
import { DataSnapshot, UnifiedIncident } from '../domain/types';
import { normalizeIncidentStatus } from '../domain/query';
import { formatTokyoDateTime } from '../domain/time';
import { getStatusColor } from '../theme/tokens';
import { X, AlertOctagon } from 'lucide-react';

interface IncidentDetailModalProps {
  incident: UnifiedIncident;
  snapshot?: DataSnapshot;
  onClose: () => void;
}

export const IncidentDetailModal: React.FC<IncidentDetailModalProps> = ({
  incident,
  snapshot,
  onClose
}) => {
  const { lang, t } = useI18n();
  const { theme } = useTheme();
  const isJa = lang === 'ja-JP';

  const displayStatus = normalizeIncidentStatus(incident.status);
  const statusColor = getStatusColor(displayStatus, theme);

  const boothObj = incident.boothId
    ? snapshot?.booths.find(b => b.boothId === incident.boothId) ||
      snapshot?.booths.find(b => b.regionBoothId === incident.boothId)
    : undefined;
  const procName = incident.processZh
    ? (isJa ? incident.processJa : incident.processZh)
    : undefined;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 select-none">
      <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden text-sm text-[var(--text-secondary)]">
        {/* Header */}
        <div className="flex h-14 items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-subtle)] px-5">
          <div className="flex items-center space-x-2.5">
            <AlertOctagon className="h-5 w-5 text-[var(--accent-working-text)]" />
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              {isJa ? '異常インシデント詳細' : '异常事件详情'}
            </h3>
            <span className="font-mono text-sm font-semibold text-[var(--accent-working-text)]">
              {incident.mesIncidentId || incident.incidentId}
            </span>
          </div>
          <button onClick={onClose} className="rounded p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
              <div>
                <span className="text-[var(--text-muted)]">{t('incidentId')}: </span>
                <span className="font-mono font-bold text-[var(--text-primary)]">
                  {incident.mesIncidentId || incident.incidentId}
                </span>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">{t('category')}: </span>
                <span className="font-semibold text-[var(--text-primary)]">{t(incident.category as any)}</span>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">{t('status')}: </span>
                <span
                  className="whitespace-nowrap rounded px-2.5 py-0.5 text-sm font-bold"
                  style={{ color: statusColor, backgroundColor: `${statusColor}20`, border: `1px solid ${statusColor}` }}
                >
                  {t(displayStatus as any)}
                </span>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">{t('occurredTime')}: </span>
                <span className="font-medium text-[var(--text-primary)]">
                  {formatTokyoDateTime(incident.occurrenceTime)}
                </span>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">{isJa ? '発生エリア／ブース' : '发生区域 / 工位'}: </span>
                <span className="font-medium text-[var(--text-primary)]">
                  {boothObj ? (isJa ? boothObj.nameJa : boothObj.nameZh) : t('unmapped')}
                </span>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">{isJa ? '発生工程' : '发生工序'}: </span>
                <span className="font-medium text-[var(--text-primary)]">
                  {procName ? `${incident.processId ? `${incident.processId} · ` : ''}${procName}` : '—'}
                </span>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">{t('respDept')}: </span>
                <span className="text-[var(--text-primary)]">
                  {isJa ? incident.responsibleDeptJa : incident.responsibleDeptZh}
                </span>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">{isJa ? '最終更新日時' : '更新时间'}: </span>
                <span className="text-[var(--text-primary)]">
                  {formatTokyoDateTime(incident.updatedAt)}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-4 space-y-2">
            <div className="text-sm font-bold text-[var(--text-muted)]">
              {isJa ? '概要・現象' : '事件摘要'}
            </div>
            <p className="text-sm text-[var(--text-primary)] leading-relaxed">
              {isJa ? incident.summaryJa : incident.summaryZh}
            </p>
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

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n';
import { useTheme } from '../theme';
import { DataSnapshot, UnifiedIncident } from '../domain/types';
import { ScopeFilter, getScopedData, isIncidentUnresolved, normalizeIncidentStatus, sortIncidentsForManager } from '../domain/query';
import { formatTokyoDateTime } from '../domain/time';
import { ShortageModal } from '../components/ShortageModal';
import { DefectModal } from '../components/DefectModal';
import { IncidentDetailModal } from '../components/IncidentDetailModal';
import { PaginationBar, paginateItems } from '../components/PaginationBar';
import { SelectField } from '../components/SelectField';
import { getStatusColor } from '../theme/tokens';
import { Target, ExternalLink, Filter, Search, RotateCcw, X } from 'lucide-react';

interface TruncatedSummaryCellProps {
  text: string;
  floatingShadow: string;
}

const TruncatedSummaryCell: React.FC<TruncatedSummaryCellProps> = ({ text, floatingShadow }) => {
  const textRef = useRef<HTMLDivElement>(null);
  const [popover, setPopover] = useState<{ top: number; left: number; placeAbove: boolean } | null>(null);

  const showPopoverIfTruncated = () => {
    const el = textRef.current;
    if (!el) return;
    if (el.scrollWidth <= el.clientWidth) {
      setPopover(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    const maxWidth = 420;
    const viewportPadding = 12;
    const left = Math.max(
      viewportPadding,
      Math.min(rect.left, window.innerWidth - maxWidth - viewportPadding)
    );
    const placeAbove = window.innerHeight - rect.bottom < 140 && rect.top > 140;
    const top = placeAbove ? rect.top - 8 : rect.bottom + 8;

    setPopover({ top, left, placeAbove });
  };

  useEffect(() => {
    if (!popover) return;
    const hide = () => setPopover(null);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [popover]);

  return (
    <>
      <div
        ref={textRef}
        tabIndex={0}
        onMouseEnter={showPopoverIfTruncated}
        onMouseLeave={() => setPopover(null)}
        onFocus={showPopoverIfTruncated}
        onBlur={() => setPopover(null)}
        className="max-w-[260px] xl:max-w-[360px] truncate whitespace-nowrap text-[var(--text-primary)] outline-none"
      >
        {text}
      </div>
      {popover &&
        createPortal(
          <div
            role="tooltip"
            className="pointer-events-none fixed z-50 max-w-[420px] whitespace-normal break-words rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--text-primary)]"
            style={{
              top: popover.top,
              left: popover.left,
              transform: popover.placeAbove ? 'translateY(-100%)' : 'none',
              boxShadow: floatingShadow
            }}
          >
            {text}
          </div>,
          document.body
        )}
    </>
  );
};

export interface IncidentViewState {
  categoryFilter: string;
  statusFilter: string;
  searchQuery: string;
  currentPage: number;
  pageSize: number;
}

export const INITIAL_INCIDENT_VIEW_STATE: IncidentViewState = {
  categoryFilter: '',
  statusFilter: '',
  searchQuery: '',
  currentPage: 1,
  pageSize: 10
};

interface IncidentPageProps {
  snapshot: DataSnapshot;
  scope: ScopeFilter;
  viewState?: IncidentViewState;
  onChangeViewState?: React.Dispatch<React.SetStateAction<IncidentViewState>>;
  onResetScope: () => void;
  onClearBoothFilter?: () => void;
  onLocateIn3D: (boothId: string, incidentId?: string) => void;
}

export const IncidentPage: React.FC<IncidentPageProps> = ({
  snapshot,
  scope,
  viewState,
  onChangeViewState,
  onResetScope,
  onClearBoothFilter,
  onLocateIn3D
}) => {
  const { lang, t } = useI18n();
  const { theme, tokens } = useTheme();
  const isJa = lang === 'ja-JP';

  const [localViewState, setLocalViewState] = useState<IncidentViewState>(INITIAL_INCIDENT_VIEW_STATE);
  const state = viewState ?? localViewState;
  const setState = onChangeViewState ?? setLocalViewState;

  const { categoryFilter, statusFilter, searchQuery, currentPage, pageSize } = state;
  const setCategoryFilter = (v: string) => setState(prev => ({ ...prev, categoryFilter: v, currentPage: 1 }));
  const setStatusFilter = (v: string) => setState(prev => ({ ...prev, statusFilter: v, currentPage: 1 }));
  const setSearchQuery = (v: string) => setState(prev => ({ ...prev, searchQuery: v, currentPage: 1 }));
  const setCurrentPage = (p: number) => setState(prev => ({ ...prev, currentPage: p }));
  const setPageSize = (s: number) => setState(prev => ({ ...prev, pageSize: s, currentPage: 1 }));

  const [activeShortageId, setActiveShortageId] = useState<string | null>(null);
  const [activeDefectId, setActiveDefectId] = useState<string | null>(null);
  const [activeGenericIncidentId, setActiveGenericIncidentId] = useState<string | null>(null);

  const prevBoothRef = useRef(scope.boothId);
  useEffect(() => {
    if (prevBoothRef.current !== scope.boothId) {
      prevBoothRef.current = scope.boothId;
      if (scope.boothId) {
        setState(prev => ({ ...prev, categoryFilter: '', statusFilter: '', searchQuery: '', currentPage: 1 }));
      }
    }
  }, [scope.boothId, setState]);

  const hasGlobalScope = !!(scope.zoneId || scope.boothId || scope.process || scope.status || scope.searchQuery);
  const baseIncidents = (hasGlobalScope ? getScopedData(snapshot, scope).incidents : snapshot.incidents).filter(
    inc => !inc.isCancelled
  );

  // Filter and sort: unresolved incidents first, then active MES alert, then newest occurrenceTime
  const filteredIncidents = sortIncidentsForManager(
    baseIncidents.filter(inc => {
      if (categoryFilter && inc.category !== categoryFilter) return false;
      if (statusFilter === 'UNRESOLVED_ONLY') {
        if (!isIncidentUnresolved(inc)) return false;
      } else if (statusFilter && normalizeIncidentStatus(inc.status) !== statusFilter) {
        return false;
      }
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matchId =
          inc.incidentId.toLowerCase().includes(q) ||
          (inc.mesIncidentId || '').toLowerCase().includes(q);
        const matchSummary = inc.summaryZh.toLowerCase().includes(q) || inc.summaryJa.toLowerCase().includes(q);
        const matchBooth = inc.boothId.toLowerCase().includes(q);
        const matchProc =
          (inc.processZh || '').toLowerCase().includes(q) ||
          (inc.processJa || '').toLowerCase().includes(q) ||
          (inc.processId || '').toLowerCase().includes(q);
        if (!matchId && !matchSummary && !matchBooth && !matchProc) return false;
      }
      return true;
    })
  );

  const pagedSlice = paginateItems(filteredIncidents, currentPage, pageSize);
  const unresolvedTotal = filteredIncidents.filter(isIncidentUnresolved).length;
  const activeShortage = snapshot.shortages.find(s => s.incidentId === activeShortageId);
  const activeDefect = snapshot.defects.find(d => d.incidentId === activeDefectId);
  const activeGenericIncident = snapshot.incidents.find(i => i.incidentId === activeGenericIncidentId);

  const handleOpenDetail = (inc: UnifiedIncident) => {
    if (inc.category === 'SHORTAGE' && snapshot.shortages.some(s => s.incidentId === inc.incidentId)) {
      setActiveShortageId(inc.incidentId);
      return;
    }
    if (inc.category === 'DEFECT' && snapshot.defects.some(d => d.incidentId === inc.incidentId)) {
      setActiveDefectId(inc.incidentId);
      return;
    }
    setActiveGenericIncidentId(inc.incidentId);
  };

  const activeZoneObj = scope.zoneId ? snapshot.zones.find(z => z.zoneId === scope.zoneId) : undefined;
  const activeBoothObj = scope.boothId
    ? snapshot.booths.find(b => b.boothId === scope.boothId) ||
      snapshot.booths.find(b => b.regionBoothId === scope.boothId)
    : undefined;

  const primaryActionBtnClass =
    'inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded border border-[var(--accent-working-border)] bg-[var(--accent-working-bg)] px-3 text-sm font-semibold leading-none text-[var(--accent-working-text)] hover:bg-[var(--accent-working)] hover:text-[var(--text-on-accent)] transition-colors';

  const disabledActionBtnClass =
    'inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--bg-disabled)] px-3 text-sm font-semibold leading-none text-[var(--text-disabled)] cursor-not-allowed';

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-page)] p-6 select-none text-sm text-[var(--text-secondary)]">
      {/* Page Title */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-default)] pb-3.5">
        <div>
          <h2 className="text-lg font-bold text-[var(--text-primary)]">
            {isJa ? '異常インシデント一覧（未解消優先）' : '统一异常事件清单（未解除优先）'}
          </h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {isJa
              ? '総覧の絞り込み条件を継承し、未解消インシデントを優先表示します。'
              : '继承总览筛选条件，优先展示未解除异常。'}
          </p>
        </div>
        <div className="flex items-center space-x-2 whitespace-nowrap">
          <div className="whitespace-nowrap rounded border border-[var(--accent-exception-border)] bg-[var(--accent-exception-bg)] px-3.5 py-1.5 font-mono text-sm font-bold text-[var(--accent-exception-text)]">
            {isJa ? '未解消: ' : '未解除: '}{unresolvedTotal} {isJa ? '件' : '件'}
          </div>
          <div className="whitespace-nowrap rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-1.5 font-mono text-sm text-[var(--text-secondary)]">
            {isJa ? '表示総数: ' : '当前范围总计: '}{filteredIncidents.length} {isJa ? '件' : '件'}
          </div>
        </div>
      </div>

      {/* Inherited Global Scope Notice */}
      {hasGlobalScope && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--accent-working-border)] bg-[var(--accent-working-bg)] px-3.5 py-2 text-sm">
          <div className="flex flex-wrap items-center gap-2 text-[var(--text-primary)]">
            <span className="font-bold text-[var(--accent-working-text)] whitespace-nowrap">
              {isJa ? '現在の絞り込み範囲:' : '当前查询筛选范围:'}
            </span>
            {scope.boothId && (
              <button
                type="button"
                data-testid="clear-booth-filter-btn"
                onClick={() => (onClearBoothFilter ? onClearBoothFilter() : onResetScope())}
                className="inline-flex min-h-[36px] items-center space-x-2 whitespace-nowrap rounded border border-[var(--accent-working)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-[15px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-exception)] hover:text-[var(--accent-exception-text)] transition-colors"
                title={isJa ? 'ブース絞り込みを解除' : '清除工位筛选'}
              >
                <span>
                  {isJa ? 'ブース：' : '工位：'}
                  {activeBoothObj ? (isJa ? activeBoothObj.nameJa : activeBoothObj.nameZh) : scope.boothId}
                </span>
                <X className="h-4 w-4 shrink-0" />
              </button>
            )}
            {scope.zoneId && (
              <span className="rounded bg-[var(--bg-surface)] px-2 py-0.5 border border-[var(--border-default)] font-medium">
                {activeZoneObj ? (isJa ? activeZoneObj.nameJa : activeZoneObj.nameZh) : scope.zoneId}
              </span>
            )}
            {scope.process && (
              <span className="rounded bg-[var(--bg-surface)] px-2 py-0.5 border border-[var(--border-default)] font-medium">
                {scope.process}
              </span>
            )}
            {scope.status && (
              <span className="rounded bg-[var(--bg-surface)] px-2 py-0.5 border border-[var(--border-default)] font-medium">
                {t(scope.status as any)}
              </span>
            )}
            {scope.searchQuery && (
              <span className="rounded bg-[var(--bg-surface)] px-2 py-0.5 border border-[var(--border-default)] font-mono">
                "{scope.searchQuery}"
              </span>
            )}
          </div>
          <button
            onClick={onResetScope}
            className="inline-flex min-h-[36px] items-center justify-center space-x-1.5 whitespace-nowrap shrink-0 rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-[15px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-working)] hover:text-[var(--accent-working-text)]"
          >
            <RotateCcw className="h-3 w-3 shrink-0" />
            <span>{t('resetFilters')}</span>
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div
        className="mb-4 flex flex-wrap items-center gap-3 rounded border border-[var(--border-default)] bg-[var(--bg-surface)] p-3"
        style={{ boxShadow: tokens.ui.cardShadow }}
      >
        <div className="flex items-center space-x-1.5 text-sm text-[var(--text-muted)]">
          <Filter className="h-4 w-4 text-[var(--accent-working-text)]" />
          <span>{isJa ? '絞り込み: ' : '快速筛选: '}</span>
        </div>

        {/* Category */}
        <SelectField
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          wrapperClassName="max-w-[180px]"
        >
          <option value="">{isJa ? '全異常分類' : '全部异常类别'}</option>
          <option value="SHORTAGE">{t('SHORTAGE')}</option>
          <option value="DEFECT">{t('DEFECT')}</option>
          <option value="OTHER">{t('OTHER')}</option>
        </SelectField>

        {/* Status */}
        <SelectField
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          wrapperClassName="max-w-[200px]"
        >
          <option value="">{isJa ? '全対応ステータス' : '全部处理状态'}</option>
          <option value="UNRESOLVED_ONLY">{isJa ? '未解消のみ' : '仅看未解除'}</option>
          <option value="OPEN">{t('OPEN')}</option>
          <option value="PROCESSING">{t('PROCESSING')}</option>
          <option value="CLOSED">{t('CLOSED')}</option>
        </SelectField>

        {/* Search */}
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isJa ? 'ID／工程／ブース／概要...' : '搜索ID / 工序 / 工位 / 摘要...'}
            className="w-60 rounded border border-[var(--border-default)] bg-[var(--bg-input)] pl-9 pr-3 py-1.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-working)] focus:outline-none"
          />
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
        </div>
      </div>

      {/* Table */}
      <div
        className="overflow-x-auto rounded border border-[var(--border-default)] bg-[var(--bg-surface)]"
        style={{ boxShadow: tokens.ui.cardShadow }}
      >
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--border-default)] bg-[var(--bg-subtle)] text-[15px] text-[var(--text-muted)] whitespace-nowrap">
              <th className="px-3.5 py-3 align-middle font-semibold leading-snug">{t('incidentId')}</th>
              <th className="px-3.5 py-3 align-middle font-semibold leading-snug">{t('category')}</th>
              <th className="px-3.5 py-3 align-middle font-semibold leading-snug">{isJa ? '発生エリア／ブース' : '发生区域 / 工位'}</th>
              <th className="px-3.5 py-3 align-middle font-semibold leading-snug">{isJa ? '発生工程' : '发生工序'}</th>
              <th className="px-3.5 py-3 align-middle font-sans font-semibold leading-snug text-[var(--text-primary)]">{t('occurredTime')}</th>
              <th className="px-3.5 py-3 align-middle font-semibold leading-snug">{isJa ? '概要・現象' : '事件摘要'}</th>
              <th className="px-3.5 py-3 align-middle font-semibold leading-snug">{t('status')}</th>
              <th className="px-3.5 py-3 align-middle font-semibold leading-snug text-right">{isJa ? 'アクション' : '操作联动'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {pagedSlice.items.length > 0 ? (
              pagedSlice.items.map(inc => {
                const unresolved = isIncidentUnresolved(inc);
                const displayStatus = normalizeIncidentStatus(inc.status);
                const statusColor = getStatusColor(displayStatus, theme);
                const hasBooth = !!inc.boothId;
                const boothObj = hasBooth
                  ? snapshot.booths.find(b => b.boothId === inc.boothId) ||
                    snapshot.booths.find(b => b.regionBoothId === inc.boothId)
                  : undefined;
                const taskObj = inc.taskId ? snapshot.tasks.find(tk => tk.taskId === inc.taskId) : undefined;
                const procName = inc.processZh
                  ? (isJa ? inc.processJa : inc.processZh)
                  : taskObj
                  ? (isJa ? taskObj.processJa : taskObj.processZh)
                  : null;
                const summaryText = isJa ? inc.summaryJa : inc.summaryZh;

                return (
                  <tr
                    key={inc.incidentId}
                    className={`hover:bg-[var(--bg-hover)] transition-colors ${
                      unresolved ? 'bg-[var(--accent-exception-bg)]/35' : ''
                    }`}
                  >
                    {/* Incident ID (plain primary/black text, no status coloring) */}
                    <td className="px-3.5 py-3 align-middle leading-snug whitespace-nowrap">
                      <span className="font-mono font-semibold text-[var(--text-primary)]">
                        {inc.mesIncidentId || '—'}
                      </span>
                    </td>

                    {/* Category (plain primary/black text, no badge or border) */}
                    <td className="px-3.5 py-3 align-middle leading-snug whitespace-nowrap">
                      <span className="font-medium text-[var(--text-primary)]">
                        {t(inc.category as any)}
                      </span>
                    </td>

                    {/* Zone / Booth */}
                    <td className="px-3.5 py-3 align-middle leading-snug whitespace-nowrap">
                      {hasBooth && boothObj ? (
                        <span className="font-semibold text-[var(--text-primary)]">
                          {isJa ? boothObj.nameJa : boothObj.nameZh}
                        </span>
                      ) : (
                        <span className="font-medium text-[var(--text-primary)]">
                          {t('unmapped')}
                        </span>
                      )}
                    </td>

                    {/* Process */}
                    <td className="px-3.5 py-3 align-middle leading-snug whitespace-nowrap">
                      {procName ? (
                        <span className="font-medium text-[var(--text-primary)]">{procName}</span>
                      ) : (
                        <span className="text-[var(--text-muted)]">—</span>
                      )}
                    </td>

                    {/* Report Time (Asia/Tokyo, minute precision, black, larger sans-serif) */}
                    <td className="px-3.5 py-3 align-middle leading-snug whitespace-nowrap font-sans text-[15px] font-medium text-[var(--text-primary)]">
                      {formatTokyoDateTime(inc.occurrenceTime)}
                    </td>

                    {/* Summary (single-line truncated with portal hover popover) */}
                    <td className="px-3.5 py-3 align-middle leading-snug">
                      <TruncatedSummaryCell text={summaryText} floatingShadow={tokens.ui.floatingShadow} />
                    </td>

                    {/* Status (solid dot + status text, no background/border) */}
                    <td className="px-3.5 py-3 align-middle leading-snug whitespace-nowrap">
                      <span
                        className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold"
                        style={{ color: statusColor }}
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: statusColor }}
                          aria-hidden="true"
                        />
                        <span>{t(displayStatus as any)}</span>
                      </span>
                    </td>

                    {/* Actions (both Locate & Detail on every row, icon on left) */}
                    <td className="px-3.5 py-3 align-middle leading-snug text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => hasBooth && onLocateIn3D(inc.boothId, inc.incidentId)}
                          disabled={!hasBooth}
                          className={hasBooth ? primaryActionBtnClass : disabledActionBtnClass}
                          title={hasBooth ? t('locateIn3D') : t('unmapped')}
                        >
                          <Target className="h-4 w-4 shrink-0" />
                          <span>{isJa ? '位置' : '定位'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenDetail(inc)}
                          className={primaryActionBtnClass}
                          title={t('viewDetail')}
                        >
                          <ExternalLink className="h-4 w-4 shrink-0" />
                          <span>{isJa ? '詳細' : '详情'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={8} className="p-8 text-center text-[var(--text-muted)]">
                  {t('none')}
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Reusable Bottom Pagination Bar */}
        <PaginationBar
          totalItems={filteredIncidents.length}
          currentPage={pagedSlice.currentPage}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
        />
      </div>

      {/* Modals */}
      {activeShortage && (
        <ShortageModal
          shortage={activeShortage}
          incident={snapshot.incidents.find(i => i.incidentId === activeShortageId)}
          interruptions={snapshot.interruptions}
          snapshot={snapshot}
          onClose={() => setActiveShortageId(null)}
        />
      )}

      {activeDefect && (
        <DefectModal
          defect={activeDefect}
          incident={snapshot.incidents.find(i => i.incidentId === activeDefectId)}
          snapshot={snapshot}
          onClose={() => setActiveDefectId(null)}
        />
      )}

      {activeGenericIncident && (
        <IncidentDetailModal
          incident={activeGenericIncident}
          snapshot={snapshot}
          onClose={() => setActiveGenericIncidentId(null)}
        />
      )}
    </div>
  );
};

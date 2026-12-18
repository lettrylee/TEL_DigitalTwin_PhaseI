import React from 'react';
import { useI18n } from '../i18n';
import { ScopeFilter, INITIAL_SCOPE, getScopedData } from '../domain/query';
import { DataSnapshot } from '../domain/types';
import { ASSEMBLY_GROUP_ZONE_ID, getZoneBooths } from '../scene/workZoneStats';
import { SelectField } from './SelectField';
import { Filter, Search, RotateCcw, Box, BarChart3, AlertOctagon } from 'lucide-react';

interface ScopeBarProps {
  activePage: 'OVERVIEW' | 'KPI' | 'INCIDENTS';
  onNavigate: (page: 'OVERVIEW' | 'KPI' | 'INCIDENTS') => void;
  scope: ScopeFilter;
  onUpdateScope: (updater: (prev: ScopeFilter) => ScopeFilter) => void;
  onResetScope: () => void;
  snapshot: DataSnapshot;
}

export const ScopeBar: React.FC<ScopeBarProps> = ({
  activePage,
  onNavigate,
  scope,
  onUpdateScope,
  onResetScope,
  snapshot
}) => {
  const { lang, t } = useI18n();
  const isJa = lang === 'ja-JP';

  // Extract available processes from Phase I business scope only (excluding background zones)
  const businessTasks = getScopedData(snapshot, INITIAL_SCOPE).tasks;
  const processes = Array.from(new Set(businessTasks.map(t => isJa ? t.processJa : t.processZh)));

  return (
    <div className="flex min-h-[56px] w-full shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-5 py-2 select-none text-sm">
      {/* Left: 3 Primary Navigation Entries */}
      <div className="flex items-center space-x-2">
        <button
          onClick={() => onNavigate('OVERVIEW')}
          className={`flex h-9 items-center space-x-2 whitespace-nowrap rounded px-4 text-[17px] font-semibold leading-none transition-colors ${
            activePage === 'OVERVIEW'
              ? 'bg-[var(--accent-working)] text-[var(--text-on-accent)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <Box className="h-4 w-4 shrink-0" />
          <span>{t('navOverview')}</span>
        </button>

        <button
          onClick={() => onNavigate('KPI')}
          className={`flex h-9 items-center space-x-2 whitespace-nowrap rounded px-4 text-[17px] font-semibold leading-none transition-colors ${
            activePage === 'KPI'
              ? 'bg-[var(--accent-working)] text-[var(--text-on-accent)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <BarChart3 className="h-4 w-4 shrink-0" />
          <span>{t('navKpi')}</span>
        </button>

        <button
          onClick={() => onNavigate('INCIDENTS')}
          className={`flex h-9 items-center space-x-2 whitespace-nowrap rounded px-4 text-[17px] font-semibold leading-none transition-colors ${
            activePage === 'INCIDENTS'
              ? 'bg-[var(--accent-working)] text-[var(--text-on-accent)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <AlertOctagon className="h-4 w-4 shrink-0" />
          <span>{t('navIncidents')}</span>
        </button>

      </div>

      {/* Right: Filters and Search */}
      <div className="flex items-center space-x-2.5">
        {/* Zone Filter */}
        <SelectField
          value={scope.zoneId}
          onChange={(e) => onUpdateScope(s => ({ ...s, zoneId: e.target.value, boothId: '' }))}
          wrapperClassName="max-w-[220px]"
        >
          <option value="">{t('allZones')}</option>
          <option value={ASSEMBLY_GROUP_ZONE_ID}>
            {isJa
              ? `2F · 組立エリア（全体・${getZoneBooths(ASSEMBLY_GROUP_ZONE_ID, snapshot.booths).length}）`
              : `2F · 装配区（全区・${getZoneBooths(ASSEMBLY_GROUP_ZONE_ID, snapshot.booths).length}）`}
          </option>
          {snapshot.zones.filter(z => !z.isBackground).map(z => (
            <option key={z.zoneId} value={z.zoneId}>
              {isJa ? z.nameJa : z.nameZh}
            </option>
          ))}
        </SelectField>

        {/* Process Filter */}
        <SelectField
          value={scope.process}
          onChange={(e) => onUpdateScope(s => ({ ...s, process: e.target.value }))}
          wrapperClassName="max-w-[180px]"
        >
          <option value="">{t('allProcesses')}</option>
          {processes.map(p => (
            <option key={p} value={p}>{p}</option>
          ))}
        </SelectField>

        {/* Status Filter */}
        <SelectField
          value={scope.status}
          onChange={(e) => onUpdateScope(s => ({ ...s, status: e.target.value }))}
          wrapperClassName="max-w-[160px]"
        >
          <option value="">{t('allStatuses')}</option>
          <option value="WORKING">{t('WORKING')}</option>
          <option value="WAITING">{t('WAITING')}</option>
          <option value="EXCEPTION">{t('EXCEPTION')}</option>
          <option value="IDLE">{t('IDLE')}</option>
        </SelectField>

        {/* Search */}
        <div className="relative">
          <input
            type="text"
            value={scope.searchQuery}
            onChange={(e) => onUpdateScope(s => ({ ...s, searchQuery: e.target.value }))}
            placeholder={t('searchPlaceholder')}
            className="w-44 md:w-56 rounded border border-[var(--border-default)] bg-[var(--bg-input)] pl-9 pr-3 py-1.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-working)] focus:outline-none"
          />
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
        </div>

        {/* Reset */}
        {(scope.zoneId || scope.boothId || scope.process || scope.status || scope.searchQuery) && (
          <button
            onClick={onResetScope}
            className="flex items-center space-x-1.5 whitespace-nowrap rounded border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-1.5 text-[15px] text-[var(--text-secondary)] hover:border-[var(--accent-working)] hover:text-[var(--accent-working-text)]"
            title={t('resetFilters')}
          >
            <RotateCcw className="h-4 w-4" />
            <span className="hidden sm:inline">{t('resetFilters')}</span>
          </button>
        )}
      </div>
    </div>
  );
};

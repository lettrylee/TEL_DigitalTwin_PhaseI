import React, { useState } from 'react';
import { useI18n } from '../i18n';
import { useTheme } from '../theme';
import { DataSnapshot } from '../domain/types';
import { ScopeFilter, getBoothDisplayStatus, isBoothInScope } from '../domain/query';
import { getStatusColor, getStatusTextColor } from '../theme/tokens';
import { ChevronRight, ChevronDown, ChevronLeft, Building2, Filter } from 'lucide-react';

interface AreaTreeProps {
  snapshot: DataSnapshot;
  scope: ScopeFilter;
  selectedBoothId: string | null;
  onSelectBooth: (boothId: string) => void;
  onFilterZone?: (zoneId: string) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export const AreaTree: React.FC<AreaTreeProps> = ({
  snapshot,
  scope,
  selectedBoothId,
  onSelectBooth,
  onFilterZone,
  collapsed,
  onToggleCollapse
}) => {
  const { lang, t } = useI18n();
  const { theme } = useTheme();
  const isJa = lang === 'ja-JP';

  const [expandedZones, setExpandedZones] = useState<Record<string, boolean>>({
    'Z-ADJ1': false,
    'Z-LO': true,
    'Z-ASM': false,
    'Z-CELL2': true,
    'Z-OS': true
  });

  const toggleZone = (zoneId: string) => {
    setExpandedZones(prev => ({ ...prev, [zoneId]: !prev[zoneId] }));
  };

  const sidebarTitle = t('workUnitsSidebarTitle');

  if (collapsed) {
    return (
      <button
        type="button"
        data-testid="sidebar-collapsed-toggle"
        onClick={onToggleCollapse}
        className="flex h-full w-9 flex-col items-center justify-center border-r border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors"
        title={isJa ? '作業ユニット一覧を展開' : '展开工作单元'}
      >
        <ChevronRight className="h-4 w-4 shrink-0" />
        <span
          data-testid="sidebar-collapsed-title"
          className="mt-2.5 text-sm leading-none [writing-mode:vertical-rl] font-medium tracking-wider whitespace-nowrap"
        >
          {sidebarTitle}
        </span>
      </button>
    );
  }

  const businessZones = snapshot.zones.filter(z => !z.isBackground);

  return (
    <aside className="flex h-full w-[300px] shrink-0 flex-col border-r border-[var(--border-default)] bg-[var(--bg-surface)] select-none text-sm">
      {/* Header */}
      <div className="flex h-11 items-center justify-between border-b border-[var(--border-default)] px-3.5 bg-[var(--bg-subtle)]">
        <div className="flex items-center space-x-2 text-[15px] font-bold text-[var(--text-primary)]">
          <Building2 className="h-4 w-4 text-[var(--accent-working-text)]" />
          <span data-testid="sidebar-expanded-title">{sidebarTitle}</span>
        </div>
        <button
          type="button"
          data-testid="sidebar-collapse-btn"
          onClick={onToggleCollapse}
          className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          title={isJa ? '作業ユニット一覧を格納' : '收起工作单元'}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>

      {/* Tree Content */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {businessZones.map(zone => {
          const zoneBooths = snapshot.booths.filter(b => b.zoneId === zone.zoneId);
          const isExpanded = !!expandedZones[zone.zoneId];
          const isZoneActive = scope.zoneId === zone.zoneId;

          return (
            <div
              key={zone.zoneId}
              className={`rounded ${
                isZoneActive
                  ? 'bg-[var(--accent-working-bg)] border border-[var(--accent-working-border)]'
                  : 'bg-[var(--bg-subtle)]/70'
              }`}
            >
              {/* Zone Row */}
              <div className="flex items-center justify-between px-2.5 py-2 text-[15px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] transition-colors rounded">
                <div
                  onClick={() => toggleZone(zone.zoneId)}
                  className="flex flex-1 cursor-pointer items-center space-x-1.5 font-semibold truncate"
                >
                  {isExpanded ? (
                    <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  ) : (
                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  )}
                  <span className="truncate text-[var(--text-primary)]">{isJa ? zone.nameJa : zone.nameZh}</span>
                </div>
                <div className="flex items-center space-x-1.5 shrink-0">
                  <span className="font-mono text-sm text-[var(--text-muted)]">
                    {zone.isRegionOnly ? (isJa ? 'エリア' : '区域') : `(${zoneBooths.length})`}
                  </span>
                  {onFilterZone && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onFilterZone(isZoneActive ? '' : zone.zoneId);
                      }}
                      className={`rounded p-1 transition-colors ${
                        isZoneActive
                          ? 'bg-[var(--accent-working)] text-[var(--text-on-accent)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--accent-working-text)]'
                      }`}
                      title={isJa ? 'このエリアで絞り込み' : '筛选查看该蓝区指标与明细'}
                    >
                      <Filter className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Booths / Region Object under Zone */}
              {isExpanded && (
                <div className="ml-3 border-l border-[var(--border-subtle)] pl-2 space-y-1 pb-2">
                  {zoneBooths.map(booth => {
                    const status = getBoothDisplayStatus(booth.boothId, snapshot);
                    const inScope = isBoothInScope(booth, scope, snapshot);
                    const isSelected = booth.boothId === selectedBoothId;
                    const statusColor = getStatusColor(status, theme);
                    const statusTextColor = getStatusTextColor(status, theme);
                    const codeColor =
                      status === 'WORKING' || status === 'WAITING' || status === 'EXCEPTION'
                        ? statusTextColor
                        : undefined;

                    return (
                      <div
                        key={booth.boothId}
                        onClick={() => onSelectBooth(booth.boothId)}
                        className={`flex cursor-pointer items-center justify-between rounded px-2.5 py-1.5 transition-all ${
                          isSelected
                            ? 'bg-[var(--accent-working-bg)] border border-[var(--accent-working)] text-[var(--text-primary)]'
                            : inScope
                            ? 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                            : 'opacity-65 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <div className="flex items-center space-x-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: statusColor }}
                          />
                          <span
                            className="truncate text-sm leading-snug font-medium text-[var(--text-primary)]"
                            style={codeColor ? { color: codeColor } : undefined}
                          >
                            {booth.displayCode || (isJa ? booth.nameJa : booth.nameZh)}
                          </span>
                        </div>
                        <span
                          className="text-sm font-medium shrink-0 ml-1"
                          style={{ color: statusTextColor }}
                        >
                          {t(status as any)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};

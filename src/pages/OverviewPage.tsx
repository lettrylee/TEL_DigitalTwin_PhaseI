import React, { useEffect, useRef, useState } from 'react';
import { DataSnapshot, FloorId } from '../domain/types';
import { ScopeFilter, resolveBoothTaskContext } from '../domain/query';
import { computeZoneBoundaryGeometry, getZoneBooths } from '../scene/workZoneStats';
import { formatSnapshotTime, isValidSnapshotTimestamp } from '../domain/time';
import { Canvas3D } from '../scene/Canvas3D';
import { AreaTree } from '../components/AreaTree';
import { BottomCharts } from '../components/BottomCharts';
import { ToolControls } from '../components/ToolControls';
import { StationDrawer } from '../components/StationDrawer';
import { WorkerDrawer } from '../components/WorkerDrawer';
import { ShortageModal } from '../components/ShortageModal';
import { DefectModal } from '../components/DefectModal';
import {
  K01Result,
  K04Summary,
  K06Summary
} from '../metrics/calculations';
import { useI18n } from '../i18n';

interface OverviewPageProps {
  snapshot: DataSnapshot;
  scope: ScopeFilter;
  activeFloor: FloorId;
  onChangeFloor: (floor: FloorId) => void;
  k01: K01Result;
  k04: K04Summary;
  k06: K06Summary;
  selectedBoothId: string | null;
  locatedIncidentId?: string | null;
  onReturnToIncidents?: () => void;
  onSelectBooth: (boothId: string | null) => void;
  onFilterZone: (zoneId: string) => void;
  onViewMoreIncidents?: (boothId: string) => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  snapshot,
  scope,
  activeFloor,
  onChangeFloor,
  k01,
  k04,
  k06,
  selectedBoothId,
  locatedIncidentId,
  onReturnToIncidents,
  onSelectBooth,
  onFilterZone,
  onViewMoreIncidents
}) => {
  const { lang, t } = useI18n();
  const isJa = lang === 'ja-JP';

  // Layout states
  const [treeCollapsed, setTreeCollapsed] = useState(false);
  const [chartsCollapsed, setChartsCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(!!selectedBoothId);

  // Modals & sub-drawers
  const [activeWorkerId, setActiveWorkerId] = useState<string | null>(null);
  const [activeShortageId, setActiveShortageId] = useState<string | null>(null);
  const [activeDefectId, setActiveDefectId] = useState<string | null>(null);

  // Camera commands
  const [viewCommand, setViewCommand] = useState<{
    seq: number;
    action: 'RESET' | 'FOCUS';
    target?: [number, number, number];
  }>({ seq: 0, action: 'RESET' });

  const findBooth = (id: string | null) =>
    id
      ? snapshot.booths.find(b => b.boothId === id) || snapshot.booths.find(b => b.regionBoothId === id)
      : undefined;

  // Auto-focus and open drawer when navigated here with a selectedBoothId (e.g. from IncidentPage "定位")
  const focusedMountRef = useRef<string | null>(null);
  useEffect(() => {
    if (selectedBoothId && focusedMountRef.current !== selectedBoothId) {
      focusedMountRef.current = selectedBoothId;
      const booth = findBooth(selectedBoothId);
      if (booth) {
        const targetFloor: FloorId = booth.floorId ?? '3-2F';
        if (targetFloor !== activeFloor) {
          onChangeFloor(targetFloor);
        }
        setDrawerOpen(true);
        setViewCommand(prev => ({
          seq: prev.seq + 1,
          action: 'FOCUS',
          target: booth.position
        }));
      }
    } else if (!selectedBoothId) {
      focusedMountRef.current = null;
    }
  }, [selectedBoothId]);

  // Handle station selection (auto-switches floor if target booth is on the other floor)
  const handleSelectBooth = (boothId: string) => {
    const booth = findBooth(boothId);
    if (booth) {
      const targetFloor: FloorId = booth.floorId ?? '3-2F';
      if (targetFloor !== activeFloor) {
        onChangeFloor(targetFloor);
      }
    }
    onSelectBooth(boothId);
    setDrawerOpen(true);
    focusedMountRef.current = boothId;

    if (booth) {
      setViewCommand(prev => ({
        seq: prev.seq + 1,
        action: 'FOCUS',
        target: booth.position
      }));
    }
  };

  const handleClearSelection = () => {
    onSelectBooth(null);
    setDrawerOpen(false);
  };

  const handleSelectFloor = (floor: FloorId) => {
    if (floor !== activeFloor) {
      onSelectBooth(null);
      setDrawerOpen(false);
      onChangeFloor(floor);
    }
    setViewCommand(prev => ({
      seq: prev.seq + 1,
      action: 'RESET'
    }));
  };

  const handleResetCamera = () => {
    setViewCommand(prev => ({
      seq: prev.seq + 1,
      action: 'RESET'
    }));
  };

  const handleFocusSelected = () => {
    const booth = findBooth(selectedBoothId);
    if (booth) {
      setViewCommand(prev => ({
        seq: prev.seq + 1,
        action: 'FOCUS',
        target: booth.position
      }));
    }
  };

  const handleFilterZoneFromScene = (zoneId: string) => {
    onFilterZone(zoneId);
    if (!zoneId) {
      handleResetCamera();
      return;
    }
    const zoneBooths = getZoneBooths(zoneId, snapshot.booths);
    if (zoneBooths.length > 0) {
      const targetFloor: FloorId = zoneBooths[0].floorId ?? '3-2F';
      if (targetFloor !== activeFloor) {
        onSelectBooth(null);
        setDrawerOpen(false);
        onChangeFloor(targetFloor);
      }
    }
    const boundary = computeZoneBoundaryGeometry(zoneBooths, 0.42);
    if (boundary.bounds) {
      const [minX, maxX, minZ, maxZ] = boundary.bounds;
      const cx = (minX + maxX) / 2;
      const cz = (minZ + maxZ) / 2;
      const span = Math.max(maxX - minX, maxZ - minZ);
      const dist = Math.max(24, span * 1.15);
      setViewCommand(prev => ({
        seq: prev.seq + 1,
        action: 'FOCUS',
        target: [cx, dist * 0.55, cz + dist * 0.48]
      }));
    }
  };

  const selectedBooth = findBooth(selectedBoothId);
  const activeWorker = snapshot.workers.find(w => w.workerId === activeWorkerId);
  const activeShortage = snapshot.shortages.find(s => s.incidentId === activeShortageId);
  const activeDefect = snapshot.defects.find(d => d.incidentId === activeDefectId);

  return (
    <div className="relative flex flex-1 w-full overflow-hidden select-none bg-[var(--bg-page)]">
      {/* 1. Left Collapsible Area Tree */}
      <AreaTree
        snapshot={snapshot}
        scope={scope}
        selectedBoothId={selectedBoothId}
        onSelectBooth={handleSelectBooth}
        onFilterZone={handleFilterZoneFromScene}
        collapsed={treeCollapsed}
        onToggleCollapse={() => setTreeCollapsed(!treeCollapsed)}
      />

      {/* 2. Main Middle Section: 3D Canvas + Bottom Charts */}
      <div className="relative flex flex-1 flex-col h-full min-w-0">
        {/* 3D Canvas Container */}
        <div className="relative flex-1 w-full min-h-0">
          <Canvas3D
            snapshot={snapshot}
            scope={scope}
            activeFloor={activeFloor}
            selectedBoothId={selectedBoothId}
            isDrawerOpen={drawerOpen && !!selectedBooth}
            onSelectBooth={handleSelectBooth}
            onSelectWorker={(wId) => setActiveWorkerId(wId)}
            onOpenDetails={() => setDrawerOpen(true)}
            onClearSelection={handleClearSelection}
            onFilterZone={handleFilterZoneFromScene}
            density="STANDARD"
            showWorkers={true}
            showBackgroundZones={true}
            viewCommand={viewCommand}
          />

          {/* Floating Floor Switcher (vertical equal-width buttons) */}
          <ToolControls
            activeFloor={activeFloor}
            onSelectFloor={handleSelectFloor}
          />

          {/* Lightweight View Floor & Metric Scope Indicator (Section 7.1) */}
          <div
            data-testid="overview-floor-scope-pill"
            className="pointer-events-none absolute right-3 top-3 z-10 flex items-center gap-2 rounded border border-[var(--border-default)] bg-[var(--bg-surface)]/92 px-3 py-1.5 text-xs shadow-sm backdrop-blur-sm"
          >
            <span className="text-[var(--text-muted)]">
              {isJa ? '表示フロア' : '当前观察楼层'}
              <strong className="ml-1 font-mono text-[var(--accent-working-text)]">
                {activeFloor === '3-3F' ? '3F' : '2F'}
              </strong>
            </span>
            <span className="text-[var(--border-strong)]">|</span>
            <span className="text-[var(--text-muted)]">
              {isJa ? '指標集計範囲' : '指标统计范围'}
              <strong className="ml-1 text-[var(--text-primary)]">
                {scope.zoneId
                  ? (() => {
                      const z = snapshot.zones.find(x => x.zoneId === scope.zoneId);
                      return z ? (isJa ? z.nameJa : z.nameZh) : scope.zoneId;
                    })()
                  : (isJa ? '2F＋3F 全エリア' : '2F＋3F 全部区域')}
              </strong>
            </span>
          </div>
        </div>

        {/* Bottom Charts Strip (Collapsible ~180-220px) */}
        <BottomCharts
          booths={snapshot.booths}
          k01={k01}
          k04={k04}
          k06={k06}
          collapsed={chartsCollapsed}
          onToggleCollapse={() => setChartsCollapsed(!chartsCollapsed)}
          onSelectStation={handleSelectBooth}
        />
      </div>

      {/* 3. Right Station Details Drawer (On Demand) */}
      {drawerOpen && selectedBooth && (
        <StationDrawer
          booth={selectedBooth}
          snapshot={snapshot}
          locatedIncidentId={locatedIncidentId}
          onReturnToIncidents={onReturnToIncidents}
          onClose={handleClearSelection}
          onOpenShortage={(incId) => setActiveShortageId(incId)}
          onOpenDefect={(incId) => setActiveDefectId(incId)}
          onOpenWorker={(wId) => setActiveWorkerId(wId)}
          onViewMoreIncidents={onViewMoreIncidents}
        />
      )}

      {/* 4. Level 3 Modals & Worker Profile Drawer */}
      {activeWorker && (() => {
        const activeTask = selectedBooth
          ? resolveBoothTaskContext(selectedBooth.boothId, snapshot.tasks, snapshot.booths).primaryTask
          : undefined;
        return (
          <WorkerDrawer
            worker={activeWorker}
            task={activeTask}
            requirement={snapshot.taskRequirements.find(r => r.taskId === activeTask?.taskId)}
            snapshot={snapshot}
            onClose={() => setActiveWorkerId(null)}
          />
        );
      })()}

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
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import { I18nProvider } from './i18n';
import { ThemeProvider } from './theme';
import { TopBar } from './components/TopBar';
import { ScopeBar } from './components/ScopeBar';
import { SummaryCards } from './components/SummaryCards';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { KpiPage } from './pages/KpiPage';
import { IncidentPage, IncidentViewState, INITIAL_INCIDENT_VIEW_STATE } from './pages/IncidentPage';
import { mockAuthProvider, mockDataProvider } from './data/providers';
import { DataSnapshot, FloorId } from './domain/types';
import { ScopeFilter, INITIAL_SCOPE, getScopedData, isBackgroundZoneBooth } from './domain/query';
import {
  calculateK01,
  calculateK02,
  calculateK03,
  calculateK04,
  calculateK06,
  calculateK08
} from './metrics/calculations';
import './index.css';

function AppContent() {
  const [session, setSession] = useState(() => mockAuthProvider.getSession());
  const [snapshot, setSnapshot] = useState<DataSnapshot | null>(null);
  const [activePage, setActivePage] = useState<'OVERVIEW' | 'KPI' | 'INCIDENTS'>('OVERVIEW');
  const [activeFloor, setActiveFloor] = useState<FloorId>('3-2F');
  const [scope, setScope] = useState<ScopeFilter>(INITIAL_SCOPE);
  const [selectedBoothId, setSelectedBoothId] = useState<string | null>(null);
  const [incidentViewState, setIncidentViewState] = useState<IncidentViewState>(INITIAL_INCIDENT_VIEW_STATE);
  const [locatedIncidentId, setLocatedIncidentId] = useState<string | null>(null);

  useEffect(() => {
    mockDataProvider.getSnapshot().then(data => {
      setSnapshot(data);
    });
  }, []);

  const handleLogout = async () => {
    await mockAuthProvider.logout();
    setSession(null);
    setSelectedBoothId(null);
  };

  const handleResetScope = () => {
    setScope(INITIAL_SCOPE);
    setSelectedBoothId(null);
  };

  if (!session) {
    return <LoginPage onLoginSuccess={() => setSession(mockAuthProvider.getSession())} />;
  }

  if (!snapshot) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[var(--bg-page)] text-[var(--text-muted)]">
        <div className="flex items-center space-x-2">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--accent-working)] border-t-transparent" />
          <span>正在加载藤井3号栋数字孪生数据模型...</span>
        </div>
      </div>
    );
  }

  // Calculate Deterministic Phase I KPIs based on active scope and Asia/Tokyo snapshot day
  const scoped = getScopedData(snapshot, scope);
  const k01 = calculateK01(scoped.tasks, snapshot.snapshotTimeJst);
  const k02 = calculateK02(scoped.tasks, snapshot.snapshotTimeJst);
  const k03 = calculateK03(scoped.tasks, scoped.laborBenchmarks, scoped.laborRecords);
  const k04 = calculateK04(scoped.resourceActivities, undefined, snapshot.snapshotTimeJst);
  const k06 = calculateK06(scoped.interruptions, snapshot.snapshotTimeJst);
  const k08 = calculateK08(scoped.incidents, snapshot.snapshotTimeJst);
  const unresolvedIncidentCount = k08.currentUnresolvedCount;
  const scopedOperationalUnits = snapshot.booths.filter(
    b => scoped.boothIds.includes(b.boothId) && !b.isNonBusinessBlue && !isBackgroundZoneBooth(b, snapshot)
  ).length;

  const activeLayerNameZh = '藤井事业所 3号栋';
  const activeLayerNameJa = '藤井事業所 3号棟';

  const handleLocateBooth = (boothId: string, incidentId?: string) => {
    const booth =
      snapshot.booths.find(b => b.boothId === boothId) ||
      snapshot.booths.find(b => b.regionBoothId === boothId);
    if (booth?.floorId && booth.floorId !== activeFloor) {
      setActiveFloor(booth.floorId);
    }
    setLocatedIncidentId(incidentId ?? null);
    setSelectedBoothId(boothId);
    setActivePage('OVERVIEW');
  };

  const handleReturnToIncidents = () => {
    setActivePage('INCIDENTS');
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[var(--bg-page)] text-[var(--text-secondary)]">
      {/* 1. Common TopBar (~64px) */}
      <TopBar
        username={session.username}
        layerNameZh={activeLayerNameZh}
        layerNameJa={activeLayerNameJa}
        snapshotTimeJst={snapshot.snapshotTimeJst}
        onLogout={handleLogout}
      />

      {/* 2. Common Scope Bar (~48px) */}
      <ScopeBar
        activePage={activePage}
        onNavigate={(p) => {
          if (p === 'INCIDENTS') {
            setIncidentViewState(prev => ({ ...prev, statusFilter: '', categoryFilter: '', currentPage: 1 }));
          }
          setActivePage(p);
        }}
        scope={scope}
        onUpdateScope={(updater) => {
          setScope(prev => {
            const next = updater(prev);
            if (next.zoneId && next.zoneId !== prev.zoneId) {
              const zone = snapshot.zones.find(z => z.zoneId === next.zoneId);
              if (zone?.floorId && zone.floorId !== activeFloor) {
                setActiveFloor(zone.floorId);
              }
            }
            return next;
          });
        }}
        onResetScope={handleResetScope}
        snapshot={snapshot}
      />

      {/* 3. KPI Summary Cards Strip (Overview only) */}
      {activePage === 'OVERVIEW' && (
        <SummaryCards
          k01={k01}
          k02={k02}
          k03={k03}
          k04={k04}
          k06={k06}
          k08={k08}
          totalOperationalUnits={scopedOperationalUnits}
          unresolvedIncidentCount={unresolvedIncidentCount}
          onCardClick={(kpiId) => {
            if (kpiId === 'K08' || kpiId === 'K09') {
              setIncidentViewState(prev => ({ ...prev, statusFilter: 'UNRESOLVED_ONLY', categoryFilter: '', currentPage: 1 }));
              setActivePage('INCIDENTS');
            } else {
              setActivePage('KPI');
            }
          }}
        />
      )}

      {/* 4. Active Page Content */}
      <main className="relative flex flex-1 min-h-0 overflow-hidden">
        {activePage === 'OVERVIEW' && (
          <OverviewPage
            snapshot={snapshot}
            scope={scope}
            activeFloor={activeFloor}
            onChangeFloor={setActiveFloor}
            k01={k01}
            k04={k04}
            k06={k06}
            selectedBoothId={selectedBoothId}
            locatedIncidentId={locatedIncidentId}
            onReturnToIncidents={locatedIncidentId ? handleReturnToIncidents : undefined}
            onSelectBooth={(id) => {
              if (!id) setLocatedIncidentId(null);
              setSelectedBoothId(id);
            }}
            onFilterZone={(zoneId) => setScope(s => ({ ...s, zoneId, boothId: '' }))}
            onViewMoreIncidents={(boothId) => {
              setScope({
                ...INITIAL_SCOPE,
                boothId
              });
              setIncidentViewState(INITIAL_INCIDENT_VIEW_STATE);
              setActivePage('INCIDENTS');
            }}
          />
        )}

        {activePage === 'KPI' && (
          <KpiPage
            snapshot={snapshot}
            scope={scope}
            k01={k01}
            k02={k02}
            k04={k04}
            k06={k06}
            k08={k08}
            onSelectStation={handleLocateBooth}
            onNavigateTo3D={() => setActivePage('OVERVIEW')}
          />
        )}

        {activePage === 'INCIDENTS' && (
          <IncidentPage
            snapshot={snapshot}
            scope={scope}
            viewState={incidentViewState}
            onChangeViewState={setIncidentViewState}
            onResetScope={handleResetScope}
            onClearBoothFilter={() => setScope(s => ({ ...s, boothId: '' }))}
            onLocateIn3D={handleLocateBooth}
          />
        )}
      </main>
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AppContent />
      </I18nProvider>
    </ThemeProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

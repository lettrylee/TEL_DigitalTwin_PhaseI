import React, { useMemo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import { DataSnapshot, BoothSpatial, FloorId } from '../domain/types';
import {
  ScopeFilter,
  getBoothDisplayStatus,
  isBoothInScope,
  getPrimaryTaskForBooth,
  getActiveBoothWorkers
} from '../domain/query';
import {
  ARCHITECTURE_LAYERS,
  CONTEXT_AREA_ANCHORS,
  FLOOR_WIDTH,
  FLOOR_DEPTH,
  RIGHT_WING_SD_ZONE_RULES,
  PHASE1_BACKGROUND_ZONE_IDS,
  ArchBox
} from '../data/floorPlan';
import {
  ARCHITECTURE_LAYERS_3F,
  CONTEXT_AREA_ANCHORS_3F,
  FLOOR_3F_WIDTH,
  FLOOR_3F_DEPTH,
  FLOOR_3F_CONTENT_YAW_OFFSET,
  ZONE_3F_PL_ID
} from '../data/floorPlan3F';
import {
  BoothMesh,
  InstancedStaticBoothsLayer,
  BoothHitVolumeBatch,
  StaticBoothRenderItem
} from './BoothMesh';
import { InstancedEquipmentLayer, InstancedEquipmentItem } from './EquipmentMesh';
import {
  computeZoneStatusCounts,
  computeZoneBoundaryGeometry,
  getZoneBooths,
  ASSEMBLY_GROUP_ZONE_ID,
  ZoneBoundaryData
} from './workZoneStats';
import { WorkerMesh } from './WorkerMesh';
import { FloatingBadge } from './FloatingBadge';
import { FloorCodeLayer, FloorCodeItem } from './FloorCodeLayer';
import { BoothHoverPreviewController, HoverPreviewState } from './boothHoverPreview';
import { useTheme } from '../theme';
import { useI18n } from '../i18n';

interface FactorySceneProps {
  snapshot: DataSnapshot;
  scope: ScopeFilter;
  activeFloor: FloorId;
  selectedBoothId: string | null;
  isDrawerOpen?: boolean;
  isInteracting?: boolean;
  onSelectBooth: (boothId: string) => void;
  onSelectWorker: (workerId: string) => void;
  onOpenDetails: () => void;
  onClearSelection?: () => void;
  onFilterZone?: (zoneId: string) => void;
  density: 'STANDARD' | 'COMPACT';
  showWorkers: boolean;
  showBackgroundZones: boolean;
}

const FLOOR_VERTEX_SHADER = `
  varying vec2 vWorldPos;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FLOOR_FRAGMENT_SHADER = `
  uniform vec3 uBaseColor;
  uniform vec3 uGridColor;
  uniform float uGridStrength;
  uniform float uVignetteMin;
  varying vec2 vWorldPos;

  float gridFactor(vec2 coord, float scale, float thickness) {
    vec2 p = coord / scale;
    vec2 grid = abs(fract(p - 0.5) - 0.5) / fwidth(p);
    float line = min(grid.x, grid.y);
    return 1.0 - min(line / thickness, 1.0);
  }

  void main() {
    float dist = length(vWorldPos * vec2(0.014, 0.016));
    float vignette = clamp(1.0 - dist * 0.55, uVignetteMin, 1.0);

    float minorGrid = gridFactor(vWorldPos, 2.0, 1.1) * 0.22 * uGridStrength;
    float majorGrid = gridFactor(vWorldPos, 10.0, 1.4) * 0.42 * uGridStrength;
    float gridStrength = max(minorGrid, majorGrid) * vignette;

    vec3 col = mix(uBaseColor * (0.85 + 0.15 * vignette), uGridColor, gridStrength);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

const ARCH_UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

const InstancedArchLayer: React.FC<{
  boxes: ArchBox[];
  color: string;
  castShadow?: boolean;
  isFloorSurface?: boolean;
  isLightTheme?: boolean;
}> = ({
  boxes,
  color,
  castShadow = false,
  isFloorSurface = false,
  isLightTheme = false
}) => {
  const ref = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh || boxes.length === 0) return;
    const dummy = new THREE.Object3D();
    boxes.forEach(([x, y, z, w, h, d], idx) => {
      dummy.position.set(x, y, z);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [boxes]);

  if (boxes.length === 0) return null;

  return (
    <instancedMesh
      ref={ref}
      args={[ARCH_UNIT_BOX, undefined, boxes.length]}
      receiveShadow
      castShadow={castShadow}
    >
      <meshStandardMaterial
        color={color}
        roughness={0.78}
        emissive={isLightTheme && isFloorSurface ? color : '#000000'}
        emissiveIntensity={isLightTheme && isFloorSurface ? 0.46 : 0}
      />
    </instancedMesh>
  );
};

const ZoneBoundaryOverlay: React.FC<{
  boundary: ZoneBoundaryData;
  color: string;
}> = ({ boundary, color }) => {
  const { fillGeo, outlineGeo } = useMemo(() => {
    const fillPositions: number[] = [];
    const fillY = 0.022;
    for (const [minX, minZ, maxX, maxZ] of boundary.fillRects) {
      fillPositions.push(
        minX, fillY, minZ,
        minX, fillY, maxZ,
        maxX, fillY, maxZ,
        minX, fillY, minZ,
        maxX, fillY, maxZ,
        maxX, fillY, minZ
      );
    }
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.Float32BufferAttribute(fillPositions, 3));

    const outlinePositions: number[] = [];
    const outY = 0.036;
    const halfW = 0.13;
    for (const [x1, z1, x2, z2] of boundary.outlineSegments) {
      if (Math.abs(z1 - z2) < 1e-4) {
        // Horizontal segment along X (extend by halfW at ends for clean mitered corners)
        const minX = Math.min(x1, x2) - halfW;
        const maxX = Math.max(x1, x2) + halfW;
        const minZ = z1 - halfW;
        const maxZ = z1 + halfW;
        outlinePositions.push(
          minX, outY, minZ,
          minX, outY, maxZ,
          maxX, outY, maxZ,
          minX, outY, minZ,
          maxX, outY, maxZ,
          maxX, outY, minZ
        );
      } else {
        // Vertical segment along Z
        const minX = x1 - halfW;
        const maxX = x1 + halfW;
        const minZ = Math.min(z1, z2) - halfW;
        const maxZ = Math.max(z1, z2) + halfW;
        outlinePositions.push(
          minX, outY, minZ,
          minX, outY, maxZ,
          maxX, outY, maxZ,
          minX, outY, minZ,
          maxX, outY, maxZ,
          maxX, outY, minZ
        );
      }
    }
    const oGeo = new THREE.BufferGeometry();
    oGeo.setAttribute('position', new THREE.Float32BufferAttribute(outlinePositions, 3));

    return { fillGeo: fGeo, outlineGeo: oGeo };
  }, [boundary]);

  useEffect(() => {
    return () => {
      fillGeo.dispose();
      outlineGeo.dispose();
    };
  }, [fillGeo, outlineGeo]);

  return (
    <group>
      <mesh geometry={fillGeo} renderOrder={2}>
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.075}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>
      <mesh geometry={outlineGeo} renderOrder={3}>
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.95}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>
    </group>
  );
};

function computeWorkerWorldPos(booth: BoothSpatial, indexInBooth: number): [number, number, number] {
  const [w, , d] = booth.size;
  const horizontal = w >= d;
  const longSpan = Math.max(w, d);
  const shortSpan = Math.min(w, d);
  const alongOffset = -longSpan / 2 + Math.min(0.55 + indexInBooth * 0.68, longSpan - 0.45);
  const crossOffset = shortSpan > 1.4 ? shortSpan * 0.34 : 0;

  let dx = horizontal ? alongOffset : crossOffset;
  let dz = horizontal ? crossOffset : -alongOffset;

  // Apply unified 3F clockwise 90° rotation around booth center so worker aligns with rotated equipment front (+Z)
  if (booth.floorId === '3-3F') {
    const cos = Math.cos(FLOOR_3F_CONTENT_YAW_OFFSET);
    const sin = Math.sin(FLOOR_3F_CONTENT_YAW_OFFSET);
    const rx = dx * cos + dz * sin;
    const rz = -dx * sin + dz * cos;
    dx = Math.max(-w * 0.38, Math.min(w * 0.38, rx));
    dz = Math.max(-d * 0.38, Math.min(d * 0.38, rz));
  }

  return [booth.position[0] + dx, 0.08, booth.position[2] + dz];
}

export const FactoryScene: React.FC<FactorySceneProps> = ({
  snapshot,
  scope,
  activeFloor,
  selectedBoothId,
  isDrawerOpen = false,
  isInteracting = false,
  onSelectBooth,
  onSelectWorker,
  onClearSelection,
  onFilterZone,
  density,
  showWorkers,
  showBackgroundZones
}) => {
  const { lang } = useI18n();
  const { theme, tokens } = useTheme();
  const s = tokens.scene;
  const isJa = lang === 'ja-JP';

  const [hoverState, setHoverState] = useState<HoverPreviewState>({
    hoveredBoothId: null,
    previewBoothId: null,
    paused: false
  });
  const hoverControllerRef = useRef<BoothHoverPreviewController | null>(null);
  if (!hoverControllerRef.current) {
    hoverControllerRef.current = new BoothHoverPreviewController(setHoverState);
  }
  const hoveredBoothId = hoverState.hoveredBoothId;

  const floorBooths = useMemo(
    () => snapshot.booths.filter(b => (b.floorId ?? '3-2F') === activeFloor),
    [snapshot.booths, activeFloor]
  );

  const selectedBooth =
    floorBooths.find(b => b.boothId === selectedBoothId) ||
    floorBooths.find(b => b.regionBoothId === selectedBoothId);

  const suppressedBoothId = isDrawerOpen ? (selectedBooth?.boothId ?? selectedBoothId) : null;

  useEffect(() => {
    hoverControllerRef.current?.setHoveredBooth(null);
  }, [activeFloor]);

  useEffect(() => {
    hoverControllerRef.current?.setPaused(isInteracting);
  }, [isInteracting]);

  useEffect(() => {
    hoverControllerRef.current?.setSuppressedBooth(suppressedBoothId);
  }, [suppressedBoothId]);

  useEffect(() => {
    return () => {
      hoverControllerRef.current?.dispose();
    };
  }, []);

  const previewBooth =
    !isInteracting && hoverState.previewBoothId && hoverState.previewBoothId !== suppressedBoothId
      ? floorBooths.find(b => b.boothId === hoverState.previewBoothId)
      : undefined;

  const previewPrimaryTask = previewBooth
    ? getPrimaryTaskForBooth(previewBooth.boothId, snapshot.tasks, snapshot.booths)
    : undefined;
  const previewStatus = previewBooth
    ? getBoothDisplayStatus(previewBooth.boothId, snapshot)
    : 'IDLE';

  const previewAssignedWorkers = useMemo(() => {
    if (!previewBooth) return [];
    return getActiveBoothWorkers(previewBooth.boothId, snapshot).map(item => item.worker);
  }, [previewBooth, snapshot]);

  const floorUniforms = useMemo(
    () => ({
      uBaseColor: { value: new THREE.Color(s.floorBase) },
      uGridColor: { value: new THREE.Color(s.floorGrid) },
      uGridStrength: { value: s.floorGridStrength },
      uVignetteMin: { value: s.floorVignetteMin }
    }),
    []
  );

  useEffect(() => {
    floorUniforms.uBaseColor.value.set(s.floorBase);
    floorUniforms.uGridColor.value.set(s.floorGrid);
    floorUniforms.uGridStrength.value = s.floorGridStrength;
    floorUniforms.uVignetteMin.value = s.floorVignetteMin;
  }, [floorUniforms, s]);

  const archColors = useMemo(
    () => [s.archWall, s.archRoom, s.archEval, s.archEval, s.archAisle, s.archStair],
    [s]
  );

  // Partition blueprint booths into:
  // 1) Explicit non-business auxiliary tooling/control/stock blocks (9 cells -> low solid tooling blocks only)
  // 2) Unconfirmed drawing mark in Z-R-TC (TC calibration) with zero Phase I business bindings -> static low placeholder
  // 3) Confirmed operational work cells (interactive 3D booths + hit volumes)
  const {
    auxToolingBoxes,
    backgroundZoneFloorBoxes,
    unconfirmedPlaceholderBoxes,
    padBooths,
    interactiveBooths
  } = useMemo(() => {
    const activeBusinessKeys = new Set<string>();
    for (const t of snapshot.tasks) activeBusinessKeys.add(t.boothId);
    for (const i of snapshot.incidents) activeBusinessKeys.add(i.boothId);
    for (const a of snapshot.assignments) activeBusinessKeys.add(a.boothId);

    const bgZoneIds = new Set<string>(PHASE1_BACKGROUND_ZONE_IDS);
    for (const z of snapshot.zones) {
      if (z.isBackground) bgZoneIds.add(z.zoneId);
    }

    const aux: ArchBox[] = [];
    const bgFloors: ArchBox[] = [];
    const unconfirmed: ArchBox[] = [];
    const pads: typeof snapshot.booths = [];
    const interactive: typeof snapshot.booths = [];

    for (const b of floorBooths) {
      if (bgZoneIds.has(b.zoneId)) {
        // Render background-only spatial context zones (e.g. 附件作业区) with the exact same floor surface as 拆解与包装区
        bgFloors.push([b.position[0], 0.065 / 2, b.position[2], b.size[0], 0.065, b.size[2]]);
        continue;
      }

      if (b.isNonBusinessBlue) {
        aux.push([b.position[0], 0.29 / 2, b.position[2], b.size[0], 0.29, b.size[2]]);
        continue;
      }

      const hasBinding =
        activeBusinessKeys.has(b.boothId) ||
        (b.regionBoothId ? activeBusinessKeys.has(b.regionBoothId) : false);

      if (b.zoneId === 'Z-R-TC' && !hasBinding) {
        pads.push(b);
        unconfirmed.push([b.position[0], 0.16 / 2 + 0.048, b.position[2], b.size[0], 0.16, b.size[2]]);
        continue;
      }

      pads.push(b);
      interactive.push(b);
    }

    return {
      auxToolingBoxes: aux,
      backgroundZoneFloorBoxes: bgFloors,
      unconfirmedPlaceholderBoxes: unconfirmed,
      padBooths: pads,
      interactiveBooths: interactive
    };
  }, [floorBooths, snapshot.zones, snapshot.tasks, snapshot.incidents, snapshot.assignments]);

  const bluePadBoxes = useMemo<ArchBox[]>(
    () =>
      padBooths.map(b => [
        b.position[0],
        0.048,
        b.position[2],
        b.size[0],
        0.08,
        b.size[2]
      ]),
    [padBooths]
  );

  // Precompute booth display status & scope membership once per snapshot/scope change
  const boothStates = useMemo(
    () =>
      interactiveBooths.map(booth => ({
        booth,
        status: getBoothDisplayStatus(booth.boothId, snapshot),
        inScope: isBoothInScope(booth, scope, snapshot)
      })),
    [interactiveBooths, snapshot, scope]
  );

  // Only non-IDLE booths render 3D equipment models; IDLE booths remain empty inside and display floor codes
  const equipmentItems = useMemo<InstancedEquipmentItem[]>(
    () =>
      boothStates
        .filter(bs => bs.status !== 'IDLE')
        .map(bs => ({ booth: bs.booth, isInScope: bs.inScope, status: bs.status })),
    [boothStates]
  );

  const idleFloorCodeItems = useMemo<FloorCodeItem[]>(
    () =>
      boothStates
        .filter(bs => bs.status === 'IDLE' && !!bs.booth.displayCode)
        .map(bs => ({ booth: bs.booth, inScope: bs.inScope })),
    [boothStates]
  );

  // Split booths into batched static layer vs. animated focus/alert booths (keeps ~1-3 animated meshes)
  const { staticBoothItems, activeBoothItems } = useMemo(() => {
    const primaryFocusId = selectedBooth?.boothId ?? null;

    const staticList: StaticBoothRenderItem[] = [];
    const activeList: {
      booth: BoothSpatial;
      status: ReturnType<typeof getBoothDisplayStatus>;
      inScope: boolean;
      isSelected: boolean;
      isHovered: boolean;
    }[] = [];

    for (const { booth, status, inScope } of boothStates) {
      const isPrimarySelected = booth.boothId === primaryFocusId;
      const isHovered = booth.boothId === hoveredBoothId;
      const isAlert = status === 'EXCEPTION' || status === 'WAITING';

      if (isPrimarySelected || isHovered || isAlert) {
        activeList.push({
          booth,
          status,
          inScope,
          isSelected: isPrimarySelected,
          isHovered
        });
      } else {
        staticList.push({
          booth,
          displayStatus: status,
          isRegionSelected: false,
          isInScope: inScope
        });
      }
    }

    return { staticBoothItems: staticList, activeBoothItems: activeList };
  }, [boothStates, selectedBooth, hoveredBoothId]);

  // Unit selection takes priority over whole-zone boundary; only draw ZoneBoundaryOverlay when a zone is selected on the active floor
  const zoneBoundary = useMemo(() => {
    if (selectedBooth || !scope.zoneId) return null;
    const zoneBooths = getZoneBooths(scope.zoneId, floorBooths);
    if (zoneBooths.length === 0) return null;
    return computeZoneBoundaryGeometry(zoneBooths, 0.42);
  }, [selectedBooth, scope.zoneId, floorBooths]);

  // Overview Work Zone Labels computed dynamically from physical blue cells on the active floor
  const workZoneLabels = useMemo(() => {
    const calcCenter = (list: BoothSpatial[]): [number, number] => {
      const minX = Math.min(...list.map(m => m.position[0] - m.size[0] / 2));
      const maxX = Math.max(...list.map(m => m.position[0] + m.size[0] / 2));
      const minZ = Math.min(...list.map(m => m.position[2] - m.size[2] / 2));
      const maxZ = Math.max(...list.map(m => m.position[2] + m.size[2] / 2));
      return [(minX + maxX) / 2, (minZ + maxZ) / 2];
    };

    const statusByBoothId = new Map<string, ReturnType<typeof getBoothDisplayStatus>>();
    const inScopeByBoothId = new Map<string, boolean>();
    for (const { booth, status, inScope } of boothStates) {
      statusByBoothId.set(booth.boothId, status);
      inScopeByBoothId.set(booth.boothId, inScope);
    }
    const hasNarrowFilter = !!(scope.process || scope.status || scope.searchQuery || scope.boothId);

    const rightWingLabelOffsets: Record<string, [number, number]> = {
      'Z-R-OS': [0, 0],
      'Z-R-LID': [-1.4, 2.8],
      'Z-R-EU': [0, -1.8],
      'Z-R-GS': [4.2, 2.4],
      'Z-R-GU': [0, 0],
      'Z-R-CU': [0, 0]
    };

    const defs =
      activeFloor === '3-3F'
        ? [
            {
              key: ZONE_3F_PL_ID,
              filterZoneId: ZONE_3F_PL_ID,
              cells: floorBooths.filter(b => b.zoneId === ZONE_3F_PL_ID),
              nameZh: 'PL装配区',
              nameJa: 'PL組立エリア',
              offset: [0, -0.8] as [number, number]
            }
          ]
        : [
            {
              key: 'Z-ADJ1',
              filterZoneId: 'Z-ADJ1',
              cells: floorBooths.filter(b => b.zoneId === 'Z-ADJ1'),
              nameZh: '调试区①',
              nameJa: '調整エリア①',
              offset: [0, 0] as [number, number]
            },
            {
              key: ASSEMBLY_GROUP_ZONE_ID,
              filterZoneId: ASSEMBLY_GROUP_ZONE_ID,
              cells: getZoneBooths(ASSEMBLY_GROUP_ZONE_ID, floorBooths),
              nameZh: '装配区',
              nameJa: '組立エリア',
              offset: [0, 0] as [number, number]
            },
            {
              key: 'Z-R-ASM',
              filterZoneId: 'Z-R-ASM',
              cells: floorBooths.filter(b => b.rawMark.startsWith('MAIN') || b.rawMark === 'AAA'),
              nameZh: 'MAIN',
              nameJa: 'MAIN',
              offset: [0, 0] as [number, number]
            },
            ...RIGHT_WING_SD_ZONE_RULES.map(rule => ({
              key: rule.zoneId,
              filterZoneId: rule.zoneId,
              cells: floorBooths.filter(b => b.zoneId === rule.zoneId),
              nameZh: rule.shortLabel,
              nameJa: rule.shortLabel,
              offset: rightWingLabelOffsets[rule.zoneId] ?? ([0, 0] as [number, number])
            }))
          ];

    return defs
      .filter(d => d.cells.length > 0)
      .filter(d => !scope.zoneId || scope.zoneId === d.filterZoneId)
      .map(d => {
        const [cx, cz] = calcCenter(d.cells);
        let anchorX = cx + d.offset[0];
        let anchorZ = cz + d.offset[1];
        if (d.key === 'Z-R-ASM') {
          const main5 = d.cells.find(b => b.rawMark.trim().toUpperCase() === 'MAIN5');
          if (main5) {
            anchorX = main5.position[0] + d.offset[0];
            anchorZ = main5.position[2] + d.offset[1];
          }
        }
        const countedCells = hasNarrowFilter
          ? d.cells.filter(c => inScopeByBoothId.get(c.boothId))
          : d.cells;
        const { workingCount, exceptionCount, totalCount } = computeZoneStatusCounts(
          countedCells,
          statusByBoothId
        );
        return {
          ...d,
          workingCount,
          exceptionCount,
          count: totalCount,
          position: [anchorX, 2.85, anchorZ] as [number, number, number]
        };
      });
  }, [activeFloor, floorBooths, boothStates, scope.zoneId, scope.process, scope.status, scope.searchQuery, scope.boothId]);

  const workerPlacements = useMemo(() => {
    const placements: {
      assignmentId: string;
      worker: DataSnapshot['workers'][number];
      role: 'PRIMARY' | 'SUPPORT';
      position: [number, number, number];
    }[] = [];

    for (const { booth, status } of boothStates) {
      if (status === 'IDLE') continue;
      const activeWorkers = getActiveBoothWorkers(booth.boothId, snapshot);
      activeWorkers.forEach((item, idx) => {
        placements.push({
          assignmentId: item.assignmentId,
          worker: item.worker,
          role: item.role,
          position: computeWorkerWorldPos(booth, idx)
        });
      });
    }

    return placements;
  }, [boothStates, snapshot]);

  const activeArchLayers = activeFloor === '3-3F' ? ARCHITECTURE_LAYERS_3F : ARCHITECTURE_LAYERS;
  const activeContextAnchors = activeFloor === '3-3F' ? CONTEXT_AREA_ANCHORS_3F : CONTEXT_AREA_ANCHORS;
  const activeFloorWidth = activeFloor === '3-3F' ? FLOOR_3F_WIDTH : FLOOR_WIDTH;
  const activeFloorDepth = activeFloor === '3-3F' ? FLOOR_3F_DEPTH : FLOOR_DEPTH;

  return (
    <group>
      {/* 1. Custom Shader Cleanroom Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[activeFloorWidth, activeFloorDepth]} />
        <shaderMaterial
          vertexShader={FLOOR_VERTEX_SHADER}
          fragmentShader={FLOOR_FRAGMENT_SHADER}
          uniforms={floorUniforms}
        />
      </mesh>

      {/* 2. 6-Layer Instanced Architectural Geometry (only walls cast shadows; interior floors lift near white in light mode) */}
      {activeArchLayers.map((boxes, layerIdx) => {
        const visible = layerIdx === 0 || layerIdx === 5 || showBackgroundZones;
        if (!visible) return null;
        return (
          <InstancedArchLayer
            key={`${activeFloor}-${layerIdx}`}
            boxes={boxes}
            color={archColors[layerIdx]}
            castShadow={layerIdx === 0}
            isFloorSurface={layerIdx === 1 || layerIdx === 4}
            isLightTheme={theme === 'light'}
          />
        );
      })}

      {/* 2.1 Background-only spatial zones (e.g. 附件作业区) rendered with identical floor surface as 拆解与包装区 */}
      {showBackgroundZones && backgroundZoneFloorBoxes.length > 0 && (
        <InstancedArchLayer
          boxes={backgroundZoneFloorBoxes}
          color={archColors[1]}
          isFloorSurface
          isLightTheme={theme === 'light'}
        />
      )}

      {/* 3. Blue Cell Base Pads */}
      <InstancedArchLayer
        boxes={bluePadBoxes}
        color={s.archPad}
        isFloorSurface
        isLightTheme={theme === 'light'}
      />

      {/* 3.1 Flat ground position codes inside IDLE operational booths */}
      <FloorCodeLayer items={idleFloorCodeItems} />

      {/* 3.2 Explicit non-business auxiliary tooling / control / stock blocks */}
      {auxToolingBoxes.length > 0 && (
        <InstancedArchLayer boxes={auxToolingBoxes} color={s.archEval} />
      )}

      {/* 3.3 Unconfirmed Z-R-TC drawing marks without Phase I business bindings */}
      {unconfirmedPlaceholderBoxes.length > 0 && (
        <InstancedArchLayer
          boxes={unconfirmedPlaceholderBoxes}
          color={s.boothColors.idle}
        />
      )}

      {/* 3.5 Active Zone Ground Boundary (continuous outline + subtle fill) */}
      {zoneBoundary && (
        <ZoneBoundaryOverlay boundary={zoneBoundary} color={tokens.ui.working} />
      )}

      {/* 4. Batched Static Booths (3 draw calls) + Single Hit-Volume Batch (1 draw call) */}
      <InstancedStaticBoothsLayer items={staticBoothItems} />
      <BoothHitVolumeBatch
        items={boothStates}
        onSelect={(boothId) => {
          hoverControllerRef.current?.handleBoothClick(boothId);
          onSelectBooth(boothId);
        }}
        onHoverChange={(boothId) => {
          hoverControllerRef.current?.setHoveredBooth(boothId);
        }}
      />

      {/* 5. Animated Focus / Alert Booths (only ~1-3 active booths) */}
      {activeBoothItems.map(item => (
        <BoothMesh
          key={item.booth.boothId}
          booth={item.booth}
          displayStatus={item.status}
          isSelected={item.isSelected}
          isHovered={item.isHovered}
          isInScope={item.inScope}
        />
      ))}

      {/* 6. Batched Instanced Equipment across all 125 cells (~7-9 draw calls) */}
      <InstancedEquipmentLayer items={equipmentItems} />

      {/* 7. Uniform World-Scale Operators inside Assigned Cells */}
      {showWorkers &&
        workerPlacements.map(wp => (
          <WorkerMesh
            key={wp.assignmentId}
            worker={wp.worker}
            position={wp.position}
            role={wp.role}
            onSelect={onSelectWorker}
          />
        ))}

      {/* 8. Independent Overview Zone Labels Layer (100% opaque solid surface, no blur) */}
      {workZoneLabels.map(lbl => {
        const isActive = scope.zoneId === lbl.filterZoneId;
        const zoneName = isJa ? lbl.nameJa : lbl.nameZh;
        const tooltipText = isJa
          ? `稼働中 ${lbl.workingCount} 件｜異常（中断待機含む）${lbl.exceptionCount} 件｜作業ユニット総数 ${lbl.count} 件`
          : `正常作业中 ${lbl.workingCount} 个｜异常（含中断等待）${lbl.exceptionCount} 个｜作业单元总数 ${lbl.count} 个`;
        return (
          <Html key={lbl.key} center position={lbl.position} zIndexRange={[20, 10]}>
            <button
              type="button"
              data-testid={`overview-zone-label-${lbl.key}`}
              title={tooltipText}
              aria-label={`${zoneName}：${tooltipText}`}
              onClick={(e) => {
                e.stopPropagation();
                hoverControllerRef.current?.setHoveredBooth(null);
                if (selectedBooth) {
                  onClearSelection?.();
                  if (onFilterZone && scope.zoneId !== lbl.filterZoneId) {
                    onFilterZone(lbl.filterZoneId);
                  }
                  return;
                }
                if (onFilterZone) {
                  onFilterZone(isActive ? '' : lbl.filterZoneId);
                } else {
                  onSelectBooth(lbl.cells[0].boothId);
                }
              }}
              style={{
                backgroundColor: tokens.ui.surfaceBg,
                borderColor: isActive ? tokens.ui.working : tokens.ui.border,
                boxShadow: isActive
                  ? `0 0 0 1px ${tokens.ui.working}, ${tokens.ui.cardShadow}`
                  : tokens.ui.cardShadow
              }}
              className="group relative pointer-events-auto whitespace-nowrap rounded border px-2.5 py-1 text-[15px] leading-snug font-semibold transition-colors hover:border-[var(--accent-working)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <span style={{ color: 'var(--text-secondary)' }}>{zoneName} · </span>
              <span style={{ color: 'var(--accent-working-text)' }}>{lbl.workingCount}</span>
              <span style={{ color: 'var(--text-secondary)' }}> / </span>
              <span style={{ color: 'var(--accent-exception-text)' }}>{lbl.exceptionCount}</span>
              <span style={{ color: 'var(--text-secondary)' }}> / </span>
              <span style={{ color: 'var(--text-primary)' }}>{lbl.count}</span>
              <span
                role="tooltip"
                style={{
                  backgroundColor: tokens.ui.surfaceBg,
                  borderColor: tokens.ui.border,
                  color: tokens.ui.textPrimary,
                  boxShadow: tokens.ui.cardShadow
                }}
                className="pointer-events-none absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded border px-2.5 py-1 text-[13px] font-medium opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                {tooltipText}
              </span>
            </button>
          </Html>
        );
      })}

      {/* Background Context Area Labels (100% opaque solid surface, regular weight, pointer-events-none) */}
      {showBackgroundZones &&
        density === 'STANDARD' &&
        activeContextAnchors.map(area => (
          <Html
            key={area.id}
            center
            position={[area.x, 0.45, area.z]}
            zIndexRange={[10, 5]}
          >
            <div
              data-testid={`overview-bg-label-${area.id}`}
              style={{
                backgroundColor: tokens.ui.surfaceBg,
                borderColor: tokens.ui.border,
                color: tokens.ui.textPrimary,
                boxShadow: tokens.ui.cardShadow
              }}
              className="pointer-events-none select-none whitespace-nowrap rounded border px-2.5 py-1 text-[13px] leading-snug font-normal"
            >
              {isJa ? area.nameJa : area.nameZh}
            </div>
          </Html>
        ))}

      {/* 9. 2-Second Continuous Hover Read-Only Summary Card (suppresses only currently open drawer booth) */}
      {previewBooth && (
        <FloatingBadge
          booth={previewBooth}
          primaryTask={previewPrimaryTask}
          status={previewStatus}
          assignedWorkers={previewAssignedWorkers}
          snapshotTimeJst={snapshot.snapshotTimeJst}
          isDrawerOpen={isDrawerOpen}
        />
      )}
    </group>
  );
};

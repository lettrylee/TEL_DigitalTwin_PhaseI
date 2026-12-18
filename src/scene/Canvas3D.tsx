import React, { Component, ReactNode, useRef, useEffect, useState, useCallback } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { FactoryScene } from './FactoryScene';
import { getZoneBooths } from './workZoneStats';
import { DataSnapshot, FloorId } from '../domain/types';
import { ScopeFilter } from '../domain/query';
import { useTheme } from '../theme';

class WebGLErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error: any) {
    console.error('WebGL Rendering Error:', error);
  }
  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

interface Canvas3DProps {
  snapshot: DataSnapshot;
  scope: ScopeFilter;
  activeFloor: FloorId;
  selectedBoothId: string | null;
  isDrawerOpen?: boolean;
  onSelectBooth: (boothId: string) => void;
  onSelectWorker: (workerId: string) => void;
  onOpenDetails: () => void;
  onClearSelection: () => void;
  onFilterZone?: (zoneId: string) => void;
  density: 'STANDARD' | 'COMPACT';
  showWorkers: boolean;
  showBackgroundZones: boolean;
  viewCommand: { seq: number; action: 'RESET' | 'FOCUS'; target?: [number, number, number] };
}

const DEFAULT_CAM_POS = new THREE.Vector3(0, 37, 16);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 0, -13);
const DEFAULT_3F_CAM_POS = new THREE.Vector3(2, 34, 24);
const DEFAULT_3F_CAM_TARGET = new THREE.Vector3(2, 0, -2);
const DEFAULT_CAM_DIR = DEFAULT_CAM_POS.clone().sub(DEFAULT_CAM_TARGET).normalize();
const TRANSITION_DURATION_MS = 600;

function getFloorDefaultCamera(floor: FloorId): { pos: THREE.Vector3; target: THREE.Vector3 } {
  return floor === '3-3F'
    ? { pos: DEFAULT_3F_CAM_POS, target: DEFAULT_3F_CAM_TARGET }
    : { pos: DEFAULT_CAM_POS, target: DEFAULT_CAM_TARGET };
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function CameraController({
  activeFloor,
  viewCommand,
  zoneId,
  selectedBoothId,
  booths,
  onInteractionChange
}: {
  activeFloor: FloorId;
  viewCommand: { seq: number; action: 'RESET' | 'FOCUS'; target?: [number, number, number] };
  zoneId: string;
  selectedBoothId: string | null;
  booths: DataSnapshot['booths'];
  onInteractionChange: (interacting: boolean) => void;
}) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const idleTimerRef = useRef<number | null>(null);
  const { camera, size } = useThree();
  const prevSeqRef = useRef<number>(viewCommand.seq);
  const prevFloorRef = useRef<FloorId>(activeFloor);
  const prevZoneIdRef = useRef<string>(zoneId);
  const prevSelectedBoothIdRef = useRef<string | null>(selectedBoothId);

  const animRef = useRef<{
    active: boolean;
    startTime: number;
    duration: number;
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
  }>({
    active: false,
    startTime: 0,
    duration: TRANSITION_DURATION_MS,
    fromPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    toTarget: new THREE.Vector3()
  });

  const startTransition = useCallback((toPos: THREE.Vector3, toTarget: THREE.Vector3) => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    animRef.current = {
      active: true,
      startTime: performance.now(),
      duration: TRANSITION_DURATION_MS,
      fromPos: ctrl.object.position.clone(),
      toPos: toPos.clone(),
      fromTarget: ctrl.target.clone(),
      toTarget: toTarget.clone()
    };
  }, []);

  // Handle explicit RESET / FOCUS viewCommand transitions or floor changes
  useEffect(() => {
    const seqChanged = viewCommand.seq !== prevSeqRef.current;
    const floorChanged = activeFloor !== prevFloorRef.current;
    prevSeqRef.current = viewCommand.seq;
    prevFloorRef.current = activeFloor;

    if (seqChanged) {
      if (viewCommand.action === 'RESET') {
        const def = getFloorDefaultCamera(activeFloor);
        startTransition(def.pos, def.target);
        return;
      } else if (viewCommand.action === 'FOCUS' && viewCommand.target) {
        const [tx, ty, tz] = viewCommand.target;
        startTransition(
          new THREE.Vector3(tx + 4, ty + 18, tz + 20),
          new THREE.Vector3(tx, ty, tz)
        );
        return;
      }
    }

    if (floorChanged) {
      const def = getFloorDefaultCamera(activeFloor);
      startTransition(def.pos, def.target);
    }
  }, [viewCommand, activeFloor, startTransition]);

  // Handle zone filter changes or returning from unit selection to active zone
  useEffect(() => {
    const zoneChanged = zoneId !== prevZoneIdRef.current;
    const returnedToZone = !!zoneId && !selectedBoothId && !!prevSelectedBoothIdRef.current;
    prevZoneIdRef.current = zoneId;
    prevSelectedBoothIdRef.current = selectedBoothId;

    if (!zoneChanged && !returnedToZone) return;

    if (!zoneId) {
      if (!selectedBoothId) {
        const def = getFloorDefaultCamera(activeFloor);
        startTransition(def.pos, def.target);
      }
      return;
    }

    const zoneBooths = getZoneBooths(zoneId, booths).filter(b => (b.floorId ?? '3-2F') === activeFloor);
    if (zoneBooths.length === 0) return;

    const minX = Math.min(...zoneBooths.map(b => b.position[0] - b.size[0] / 2));
    const maxX = Math.max(...zoneBooths.map(b => b.position[0] + b.size[0] / 2));
    const minZ = Math.min(...zoneBooths.map(b => b.position[2] - b.size[2] / 2));
    const maxZ = Math.max(...zoneBooths.map(b => b.position[2] + b.size[2] / 2));

    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const spanX = Math.max(maxX - minX, 8);
    const spanZ = Math.max(maxZ - minZ, 8);

    const persp = camera as THREE.PerspectiveCamera;
    const fovRad = ((persp.fov || 40) * Math.PI) / 180;
    const aspect = size.height > 0 ? size.width / size.height : 16 / 9;
    const tanV = Math.tan(fovRad / 2);
    const tanH = tanV * aspect;

    const padding = 1.32;
    const dX = (spanX * 0.5 * padding) / tanH;
    const dZ = ((spanZ * 0.5 * DEFAULT_CAM_DIR.y + 1.8) * padding) / tanV;
    const dist = Math.min(92, Math.max(24, Math.max(dX, dZ)));

    const toTarget = new THREE.Vector3(cx, 0.5, cz);
    const toPos = new THREE.Vector3(
      cx + DEFAULT_CAM_DIR.x * dist,
      0.5 + DEFAULT_CAM_DIR.y * dist,
      cz + DEFAULT_CAM_DIR.z * dist
    );
    startTransition(toPos, toTarget);
  }, [zoneId, selectedBoothId, booths, camera, size.width, size.height, startTransition]);

  useFrame(() => {
    const anim = animRef.current;
    const ctrl = controlsRef.current;
    if (!anim.active || !ctrl) return;

    const elapsed = performance.now() - anim.startTime;
    const rawT = Math.min(1, elapsed / anim.duration);
    const eased = easeInOutCubic(rawT);

    ctrl.object.position.lerpVectors(anim.fromPos, anim.toPos, eased);
    ctrl.target.lerpVectors(anim.fromTarget, anim.toTarget, eased);
    ctrl.update();

    if (rawT >= 1) {
      anim.active = false;
    }
  });

  useEffect(() => {
    return () => {
      if (idleTimerRef.current !== null) window.clearTimeout(idleTimerRef.current);
    };
  }, []);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      target={[DEFAULT_CAM_TARGET.x, DEFAULT_CAM_TARGET.y, DEFAULT_CAM_TARGET.z]}
      enableDamping
      dampingFactor={0.08}
      minDistance={8}
      maxDistance={130}
      maxPolarAngle={Math.PI / 2.1} // Prevent going below ground
      minPolarAngle={Math.PI / 6}
      onStart={() => {
        // Immediately yield camera control back to user on drag/zoom
        animRef.current.active = false;
        if (idleTimerRef.current !== null) {
          window.clearTimeout(idleTimerRef.current);
          idleTimerRef.current = null;
        }
        onInteractionChange(true);
      }}
      onEnd={() => {
        if (idleTimerRef.current !== null) window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = window.setTimeout(() => {
          onInteractionChange(false);
          idleTimerRef.current = null;
        }, 160);
      }}
    />
  );
}

export const Canvas3D: React.FC<Canvas3DProps> = ({
  snapshot,
  scope,
  activeFloor,
  selectedBoothId,
  isDrawerOpen = false,
  onSelectBooth,
  onSelectWorker,
  onOpenDetails,
  onClearSelection,
  onFilterZone,
  density,
  showWorkers,
  showBackgroundZones,
  viewCommand
}) => {
  const { tokens } = useTheme();
  const s = tokens.scene;
  const [isInteracting, setIsInteracting] = useState(false);

  return (
    <div className="relative isolate z-0 h-full w-full select-none overflow-hidden bg-[var(--bg-page)]">
      <WebGLErrorBoundary
        fallback={
          <div className="flex h-full w-full flex-col items-center justify-center p-6 text-[var(--text-muted)]">
            <p className="text-lg font-bold text-[var(--text-primary)]">WebGL 上下文异常或设备暂不支持</p>
            <p className="mt-2 text-sm">请检查浏览器硬件加速设置后刷新重试。</p>
          </div>
        }
      >
        <Canvas
          shadows
          dpr={isInteracting ? 1 : [1, 2]}
          camera={{
            position: [DEFAULT_CAM_POS.x, DEFAULT_CAM_POS.y, DEFAULT_CAM_POS.z],
            fov: 40,
            near: 1,
            far: 360
          }}
          onPointerMissed={() => {
            onClearSelection();
          }}
        >
          <color attach="background" args={[s.canvasBg]} />
          <fog attach="fog" args={[s.fogColor, 85, 175]} />

          {/* Cleanroom 3-Point Architectural Lighting */}
          <hemisphereLight args={[s.hemiSky, s.hemiGround, s.hemiIntensity]} />
          <directionalLight
            position={[22, 52, 28]}
            intensity={s.mainLightIntensity}
            color={s.mainLightColor}
            castShadow
            shadow-mapSize-width={1024}
            shadow-mapSize-height={1024}
            shadow-camera-near={10}
            shadow-camera-far={140}
            shadow-camera-left={-52}
            shadow-camera-right={52}
            shadow-camera-top={48}
            shadow-camera-bottom={-48}
            shadow-bias={-0.0005}
          />
          <directionalLight position={[-32, 26, -24]} intensity={s.rimLightIntensity} color={s.rimLightColor} />

          {/* Interactive Scene Elements */}
          <FactoryScene
            snapshot={snapshot}
            scope={scope}
            activeFloor={activeFloor}
            selectedBoothId={selectedBoothId}
            isDrawerOpen={isDrawerOpen}
            isInteracting={isInteracting}
            onSelectBooth={onSelectBooth}
            onSelectWorker={onSelectWorker}
            onOpenDetails={onOpenDetails}
            onClearSelection={onClearSelection}
            onFilterZone={onFilterZone}
            density={density}
            showWorkers={showWorkers}
            showBackgroundZones={showBackgroundZones}
          />

          {/* Smooth Camera Controller */}
          <CameraController
            activeFloor={activeFloor}
            viewCommand={viewCommand}
            zoneId={scope.zoneId}
            selectedBoothId={selectedBoothId}
            booths={snapshot.booths}
            onInteractionChange={setIsInteracting}
          />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
};

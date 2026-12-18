import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BoothSpatial, BoothDisplayStatus } from '../domain/types';
import { getStatusColor } from '../theme/tokens';
import { useTheme } from '../theme';

const UNIT_BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
const UNIT_PLANE_GEO = new THREE.PlaneGeometry(1, 1);
const INSTANCED_WALL_PLANE_GEO = new THREE.PlaneGeometry(1, 1);
const BEACON_GEO = new THREE.OctahedronGeometry(0.32, 0);

const GRADIENT_WALL_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GRADIENT_WALL_FRAGMENT = `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    float bottomGlow = pow(1.0 - vUv.y, 1.65) * 0.42;
    float topRim = pow(vUv.y, 10.0) * 0.05;
    float scan = 0.025 * sin(vUv.y * 10.0 - uTime * 2.2) * (1.0 - vUv.y);
    float alpha = clamp((bottomGlow + topRim + max(0.0, scan)) * uIntensity, 0.0, 0.65);
    gl_FragColor = vec4(uColor, alpha);
  }
`;

const SOFT_EDGE_GLOW_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SOFT_EDGE_GLOW_FRAGMENT = `
  uniform vec3 uColor;
  uniform float uGlowOpacity;
  varying vec2 vUv;

  void main() {
    float radial = abs(vUv.y - 0.5) * 2.0;
    float crossFalloff = pow(max(0.0, 1.0 - radial), 2.5);
    float tipFade = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x);
    float alpha = crossFalloff * tipFade * uGlowOpacity;
    if (alpha <= 0.002) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

const INWARD_RIPPLE_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const INWARD_RIPPLE_FRAGMENT = `
  uniform vec3 uColor;
  uniform vec2 uSize;
  uniform float uPhase;
  varying vec2 vUv;

  void main() {
    float distX = (0.5 - abs(vUv.x - 0.5)) * uSize.x;
    float distZ = (0.5 - abs(vUv.y - 0.5)) * uSize.y;
    float d = min(distX, distZ);

    float shortSide = min(uSize.x, uSize.y);
    float maxTravel = shortSide * 0.20;
    float front = uPhase * maxTravel;

    float leading = smoothstep(0.032, 0.0, d - front);
    float trailing = step(d, front + 0.032) * exp(-max(0.0, front - d) / 0.075);
    float band = min(leading, trailing);

    float cycleFade = smoothstep(1.0, 0.72, uPhase);
    float clipFade = smoothstep(maxTravel + 0.02, maxTravel - 0.04, d);

    float alpha = band * cycleFade * clipFade * 0.85;
    if (alpha <= 0.004) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

const RIPPLE_PERIOD_SEC = 1.6;

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  return reduced;
}

const INSTANCED_WALL_VERTEX = `
  attribute float aWallStrength;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vStrength;
  void main() {
    vUv = uv;
    vStrength = aWallStrength;
    #ifdef USE_INSTANCING_COLOR
      vColor = instanceColor;
    #else
      vColor = vec3(0.45, 0.52, 0.62);
    #endif
    vec4 mvPos = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      mvPos = instanceMatrix * mvPos;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * mvPos;
  }
`;

const INSTANCED_WALL_FRAGMENT = `
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vStrength;

  void main() {
    float bottomGlow = pow(1.0 - vUv.y, 1.65) * 0.42;
    float topRim = pow(vUv.y, 10.0) * 0.05;
    float alpha = clamp((bottomGlow + topRim) * vStrength, 0.0, 0.65);
    gl_FragColor = vec4(vColor, alpha);
  }
`;

export interface StaticBoothRenderItem {
  booth: BoothSpatial;
  displayStatus: BoothDisplayStatus;
  isRegionSelected: boolean;
  isInScope: boolean;
}

/**
 * Tunable height scale applied to IDLE booth 3D frames (relative to original booth.size[1]).
 * Adjust this single constant to compare different IDLE frame heights.
 */
export const IDLE_BOOTH_HEIGHT_SCALE = 0.5;

/**
 * Compute effective 3D frame display height from ground baseline (y = 0).
 * Only IDLE booths are lowered; WORKING / EXCEPTION / WAITING / MISSING_DATA keep original height.
 */
export function getBoothDisplayHeight(
  baseHeight: number,
  displayStatus: BoothDisplayStatus
): number {
  return displayStatus === 'IDLE' ? baseHeight * IDLE_BOOTH_HEIGHT_SCALE : baseHeight;
}

/**
 * Batched Instanced Renderer for all static/non-focused booths.
 * Draws edges, corner status strips, and translucent gradient walls in just 3 draw calls.
 */
export const InstancedStaticBoothsLayer: React.FC<{ items: StaticBoothRenderItem[] }> = ({ items }) => {
  const { theme, tokens } = useTheme();
  const s = tokens.scene;

  const edgeRef = useRef<THREE.InstancedMesh>(null);
  const stripRef = useRef<THREE.InstancedMesh>(null);
  const wallRef = useRef<THREE.InstancedMesh>(null);

  const blendingMode = s.boothBlending === 'additive' ? THREE.AdditiveBlending : THREE.NormalBlending;

  const edgeMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#FFFFFF',
        transparent: true,
        opacity: theme === 'light' ? 0.56 : 0.52,
        toneMapped: false
      }),
    [theme]
  );

  const stripMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#FFFFFF',
        toneMapped: false
      }),
    []
  );

  const wallMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: INSTANCED_WALL_VERTEX,
        fragmentShader: INSTANCED_WALL_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: blendingMode
      }),
    [blendingMode]
  );

  useEffect(() => {
    return () => {
      edgeMat.dispose();
      wallMat.dispose();
    };
  }, [edgeMat, wallMat]);

  useEffect(() => {
    return () => {
      stripMat.dispose();
    };
  }, [stripMat]);

  const edgeCount = items.length * 12;
  const stripCount = items.length;
  const wallCount = items.length * 4;

  useLayoutEffect(() => {
    const edgeMesh = edgeRef.current;
    const stripMesh = stripRef.current;
    const wallMesh = wallRef.current;
    if (!edgeMesh || !stripMesh || !wallMesh || items.length === 0) return;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const needsEdgeCompile = !edgeMesh.instanceColor;
    const needsStripCompile = !stripMesh.instanceColor;
    const needsWallCompile = !wallMesh.instanceColor;
    const wallStrengths = new Float32Array(wallCount);

    let eIdx = 0;
    let wIdx = 0;

    items.forEach((item, idx) => {
      const { booth, displayStatus, isInScope } = item;
      const [bx, by, bz] = booth.position;
      const [w, baseH, d] = booth.size;
      const h = getBoothDisplayHeight(baseH, displayStatus);
      const hw = w / 2;
      const hd = d / 2;
      const thickness = displayStatus === 'WORKING' ? 0.04 : 0.032;

      const glowHex = !isInScope
        ? s.boothColors.idle
        : displayStatus === 'WORKING'
        ? s.boothColors.working
        : displayStatus === 'EXCEPTION' || displayStatus === 'WAITING'
        ? s.boothColors.exception
        : s.boothColors.idle;
      color.set(glowHex);

      const wallStrength = !isInScope
        ? 0.24
        : displayStatus === 'WORKING' || displayStatus === 'EXCEPTION' || displayStatus === 'WAITING'
        ? (theme === 'light' ? 1.0 : 1.05)
        : (theme === 'light' ? 0.56 : 0.55);

      // 12 edges per booth
      const edgeDefs: [number, number, number, number, number, number][] = [
        [0, thickness / 2, -hd, w, thickness, thickness],
        [0, thickness / 2, hd, w, thickness, thickness],
        [-hw, thickness / 2, 0, thickness, thickness, d],
        [hw, thickness / 2, 0, thickness, thickness, d],
        [0, h, -hd, w + thickness, thickness, thickness],
        [0, h, hd, w + thickness, thickness, thickness],
        [-hw, h, 0, thickness, thickness, d + thickness],
        [hw, h, 0, thickness, thickness, d + thickness],
        [-hw, h / 2, -hd, thickness, h, thickness],
        [hw, h / 2, -hd, thickness, h, thickness],
        [-hw, h / 2, hd, thickness, h, thickness],
        [hw, h / 2, hd, thickness, h, thickness],
      ];

      for (const [ex, ey, ez, ew, eh, ed] of edgeDefs) {
        dummy.position.set(bx + ex, by + ey, bz + ez);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(ew, eh, ed);
        dummy.updateMatrix();
        edgeMesh.setMatrixAt(eIdx, dummy.matrix);
        edgeMesh.setColorAt(eIdx, color);
        eIdx++;
      }

      // 1 corner status strip per booth
      const stripLen = Math.min(1.4, w * 0.55);
      dummy.position.set(bx - hw + stripLen / 2 + 0.08, by + 0.03, bz + hd - 0.12);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(stripLen, 0.04, 0.14);
      dummy.updateMatrix();
      stripMesh.setMatrixAt(idx, dummy.matrix);
      stripMesh.setColorAt(idx, new THREE.Color(getStatusColor(displayStatus, theme)));

      // 4 walls per booth
      const wallColor = new THREE.Color(glowHex);
      const wallDefs: [number, number, number, number, number, number][] = [
        [0, h / 2, hd, w, h, 0],
        [0, h / 2, -hd, w, h, 0],
        [-hw, h / 2, 0, d, h, Math.PI / 2],
        [hw, h / 2, 0, d, h, Math.PI / 2],
      ];
      for (const [wx, wy, wz, ww, wh, ry] of wallDefs) {
        dummy.position.set(bx + wx, by + wy, bz + wz);
        dummy.rotation.set(0, ry, 0);
        dummy.scale.set(ww, wh, 1);
        dummy.updateMatrix();
        wallMesh.setMatrixAt(wIdx, dummy.matrix);
        wallMesh.setColorAt(wIdx, wallColor);
        wallStrengths[wIdx] = wallStrength;
        wIdx++;
      }
    });

    const strengthAttr = new THREE.InstancedBufferAttribute(wallStrengths, 1);
    INSTANCED_WALL_PLANE_GEO.setAttribute('aWallStrength', strengthAttr);
    strengthAttr.needsUpdate = true;

    edgeMesh.instanceMatrix.needsUpdate = true;
    if (edgeMesh.instanceColor) edgeMesh.instanceColor.needsUpdate = true;
    if (needsEdgeCompile) edgeMat.needsUpdate = true;
    edgeMesh.computeBoundingSphere();

    stripMesh.instanceMatrix.needsUpdate = true;
    if (stripMesh.instanceColor) stripMesh.instanceColor.needsUpdate = true;
    if (needsStripCompile) stripMat.needsUpdate = true;
    stripMesh.computeBoundingSphere();

    wallMesh.instanceMatrix.needsUpdate = true;
    if (wallMesh.instanceColor) wallMesh.instanceColor.needsUpdate = true;
    if (needsWallCompile) wallMat.needsUpdate = true;
    wallMesh.computeBoundingSphere();
  }, [items, s, theme, edgeMat, stripMat, wallMat]);

  if (items.length === 0) return null;

  return (
    <group position={[0, 0.08, 0]}>
      <instancedMesh
        key={`edges-${edgeCount}`}
        ref={edgeRef}
        args={[UNIT_BOX_GEO, edgeMat, edgeCount]}
        frustumCulled={false}
      />
      <instancedMesh
        key={`strips-${stripCount}`}
        ref={stripRef}
        args={[UNIT_BOX_GEO, stripMat, stripCount]}
        frustumCulled={false}
      />
      <instancedMesh
        key={`walls-${wallCount}-${theme}`}
        ref={wallRef}
        args={[INSTANCED_WALL_PLANE_GEO, wallMat, wallCount]}
        frustumCulled={false}
      />
    </group>
  );
};

export interface BoothHitVolumeItem {
  booth: BoothSpatial;
  status: BoothDisplayStatus;
}

/**
 * Single Instanced Hit-Volume Batch for all interactive booths (1 draw call for accurate raycasting).
 */
export const BoothHitVolumeBatch: React.FC<{
  items: BoothHitVolumeItem[];
  onSelect: (boothId: string) => void;
  onHoverChange: (boothId: string | null) => void;
}> = ({ items, onSelect, onHoverChange }) => {
  const ref = useRef<THREE.InstancedMesh>(null);

  const hitMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false
      }),
    []
  );

  useEffect(() => () => hitMat.dispose(), [hitMat]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh || items.length === 0) return;
    const dummy = new THREE.Object3D();
    items.forEach(({ booth: b, status }, i) => {
      const h = getBoothDisplayHeight(b.size[1], status);
      dummy.position.set(b.position[0], 0.08 + h / 2, b.position[2]);
      dummy.scale.set(b.size[0], h, b.size[2]);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.count = items.length;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);

  if (items.length === 0) return null;

  return (
    <instancedMesh
      key={`hits-${items.length}`}
      ref={ref}
      args={[UNIT_BOX_GEO, hitMat, items.length]}
      frustumCulled={false}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        if (e.instanceId !== undefined && items[e.instanceId]) {
          onSelect(items[e.instanceId].booth.boothId);
        }
      }}
      onPointerMove={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        if (e.instanceId !== undefined && items[e.instanceId]) {
          document.body.style.cursor = 'pointer';
          onHoverChange(items[e.instanceId].booth.boothId);
        }
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
        onHoverChange(null);
      }}
    />
  );
};

interface BoothMeshProps {
  booth: BoothSpatial;
  displayStatus: BoothDisplayStatus;
  isSelected: boolean;
  isHovered?: boolean;
  isInScope: boolean;
}

const GlowingBoxEdges: React.FC<{
  width: number;
  height: number;
  depth: number;
  color: string;
  opacity: number;
  thickness: number;
}> = ({ width, height, depth, color, opacity, thickness }) => {
  const hw = width / 2;
  const hd = depth / 2;

  const edges: { pos: [number, number, number]; scale: [number, number, number] }[] = useMemo(() => [
    { pos: [0, thickness / 2, -hd], scale: [width, thickness, thickness] },
    { pos: [0, thickness / 2, hd], scale: [width, thickness, thickness] },
    { pos: [-hw, thickness / 2, 0], scale: [thickness, thickness, depth] },
    { pos: [hw, thickness / 2, 0], scale: [thickness, thickness, depth] },
    { pos: [0, height, -hd], scale: [width + thickness, thickness, thickness] },
    { pos: [0, height, hd], scale: [width + thickness, thickness, thickness] },
    { pos: [-hw, height, 0], scale: [thickness, thickness, depth + thickness] },
    { pos: [hw, height, 0], scale: [thickness, thickness, depth + thickness] },
    { pos: [-hw, height / 2, -hd], scale: [thickness, height, thickness] },
    { pos: [hw, height / 2, -hd], scale: [thickness, height, thickness] },
    { pos: [-hw, height / 2, hd], scale: [thickness, height, thickness] },
    { pos: [hw, height / 2, hd], scale: [thickness, height, thickness] },
  ], [width, height, depth, hw, hd, thickness]);

  return (
    <group>
      {edges.map((e, idx) => (
        <mesh key={idx} position={e.pos} scale={e.scale} geometry={UNIT_BOX_GEO}>
          <meshBasicMaterial color={color} transparent opacity={opacity} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
};

/**
 * Soft outward-attenuating glow centered directly on the 12 original frame edges (no second outer contour).
 */
const SoftEdgeGlow: React.FC<{
  width: number;
  height: number;
  depth: number;
  spread: number;
  uniforms: { uColor: { value: THREE.Color }; uGlowOpacity: { value: number } };
  blending: THREE.Blending;
}> = ({ width, height, depth, spread, uniforms, blending }) => {
  const hw = width / 2;
  const hd = depth / 2;

  const planes = useMemo(() => {
    const result: { pos: [number, number, number]; rot: [number, number, number]; scale: [number, number, number] }[] = [];
    const addAxisEdges = (
      centers: [number, number, number][],
      len: number,
      rotA: [number, number, number],
      rotB: [number, number, number]
    ) => {
      const extLen = len + spread * 0.5;
      for (const pos of centers) {
        result.push({ pos, rot: rotA, scale: [extLen, spread, 1] });
        result.push({ pos, rot: rotB, scale: [extLen, spread, 1] });
      }
    };

    // 4 X-edges (bottom & top front/back)
    addAxisEdges(
      [
        [0, 0.02, -hd],
        [0, 0.02, hd],
        [0, height, -hd],
        [0, height, hd]
      ],
      width,
      [0, 0, 0],
      [Math.PI / 2, 0, 0]
    );

    // 4 Z-edges (bottom & top left/right)
    addAxisEdges(
      [
        [-hw, 0.02, 0],
        [hw, 0.02, 0],
        [-hw, height, 0],
        [hw, height, 0]
      ],
      depth,
      [0, Math.PI / 2, 0],
      [Math.PI / 2, 0, Math.PI / 2]
    );

    // 4 Y-edges (vertical corners)
    addAxisEdges(
      [
        [-hw, height / 2, -hd],
        [hw, height / 2, -hd],
        [-hw, height / 2, hd],
        [hw, height / 2, hd]
      ],
      height,
      [0, 0, Math.PI / 2],
      [0, Math.PI / 2, Math.PI / 2]
    );

    return result;
  }, [width, height, depth, hw, hd, spread]);

  return (
    <group>
      {planes.map((p, idx) => (
        <mesh key={idx} position={p.pos} rotation={p.rot} scale={p.scale} geometry={UNIT_PLANE_GEO}>
          <shaderMaterial
            vertexShader={SOFT_EDGE_GLOW_VERTEX}
            fragmentShader={SOFT_EDGE_GLOW_FRAGMENT}
            uniforms={uniforms}
            transparent
            depthWrite={false}
            side={THREE.DoubleSide}
            blending={blending}
          />
        </mesh>
      ))}
    </group>
  );
};

/**
 * Four horizontal L-shaped ground corner markers for the currently selected booth.
 * Fades in briefly on selection and stays steady without obscuring interior equipment/workers.
 */
const BottomCornerMarkers: React.FC<{
  width: number;
  depth: number;
  color: string;
}> = ({ width, depth, color }) => {
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0,
        toneMapped: false,
        depthWrite: false
      }),
    [color]
  );

  useEffect(() => {
    return () => {
      mat.dispose();
    };
  }, [mat]);

  const armLen = Math.min(0.65, Math.max(0.22, Math.min(width, depth) * 0.1));
  const barWidth = 0.085;
  const barHeight = 0.032;
  const y = 0.025;
  const hw = width / 2;
  const hd = depth / 2;

  const segments = useMemo(() => {
    const list: { pos: [number, number, number]; scale: [number, number, number] }[] = [];
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        list.push({
          pos: [sx * (hw - armLen / 2), y, sz * hd],
          scale: [armLen, barHeight, barWidth]
        });
        list.push({
          pos: [sx * hw, y, sz * (hd - armLen / 2)],
          scale: [barWidth, barHeight, armLen]
        });
      }
    }
    return list;
  }, [hw, hd, armLen]);

  useFrame((_, delta) => {
    if (mat.opacity < 0.95) {
      const damp = 1 - Math.exp(-Math.min(delta, 0.1) * 14);
      mat.opacity = THREE.MathUtils.lerp(mat.opacity, 0.95, damp);
    }
  });

  return (
    <group>
      {segments.map((seg, idx) => (
        <mesh
          key={idx}
          position={seg.pos}
          scale={seg.scale}
          geometry={UNIT_BOX_GEO}
          material={mat}
          renderOrder={4}
        />
      ))}
    </group>
  );
};

/**
 * Inward-converging rectangular floor ripple rendered strictly inside the selected booth footprint.
 * Resets phase to 0 on selection so the first bright band appears immediately at the outer edge.
 */
const SelectedFloorRipple: React.FC<{
  boothId: string;
  width: number;
  depth: number;
  color: string;
}> = ({ boothId, width, depth, color }) => {
  const elapsedRef = useRef(0);

  const uniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color(color) },
      uSize: { value: new THREE.Vector2(width, depth) },
      uPhase: { value: 0 }
    }),
    []
  );

  useEffect(() => {
    uniforms.uColor.value.set(color);
    uniforms.uSize.value.set(width, depth);
  }, [uniforms, color, width, depth]);

  useEffect(() => {
    elapsedRef.current = 0;
    uniforms.uPhase.value = 0;
  }, [boothId, uniforms]);

  useFrame((_, delta) => {
    elapsedRef.current += Math.min(delta, 0.1);
    uniforms.uPhase.value = (elapsedRef.current % RIPPLE_PERIOD_SEC) / RIPPLE_PERIOD_SEC;
  });

  return (
    <mesh
      position={[0, 0.018, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      scale={[width, depth, 1]}
      geometry={UNIT_PLANE_GEO}
      renderOrder={3}
    >
      <shaderMaterial
        vertexShader={INWARD_RIPPLE_VERTEX}
        fragmentShader={INWARD_RIPPLE_FRAGMENT}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
};

/**
 * High-detail animated holographic BoothMesh used ONLY for focused / hovered / alert booths.
 */
export const BoothMesh: React.FC<BoothMeshProps> = ({
  booth,
  displayStatus,
  isSelected,
  isHovered = false,
  isInScope
}) => {
  const { theme, tokens } = useTheme();
  const s = tokens.scene;
  const beaconRef = useRef<THREE.Mesh>(null);
  const floorHaloRef = useRef<THREE.Mesh>(null);
  const prefersReducedMotion = usePrefersReducedMotion();

  const [w, baseH, d] = booth.size;
  const h = getBoothDisplayHeight(baseH, displayStatus);
  const statusColor = getStatusColor(displayStatus, theme);
  const isAlert = displayStatus === 'EXCEPTION' || displayStatus === 'WAITING';

  // Inner box & walls ALWAYS express true business state (never turn IDLE/EXCEPTION booths blue on selection!)
  const businessColor = isAlert
    ? s.boothColors.exception
    : displayStatus === 'WORKING'
    ? s.boothColors.working
    : s.boothColors.idle;

  const blendingMode = s.boothBlending === 'additive' ? THREE.AdditiveBlending : THREE.NormalBlending;

  const shaderUniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color(businessColor) },
      uIntensity: { value: 1.0 },
      uTime: { value: 0 }
    }),
    []
  );

  const glowUniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color(businessColor) },
      uGlowOpacity: { value: 0 }
    }),
    []
  );

  const isIdle = displayStatus === 'IDLE' || displayStatus === 'MISSING_DATA';
  const targetGlowOpacity = !isInScope
    ? 0
    : isHovered
    ? isIdle
      ? 0.24
      : 0.42
    : 0;

  // Sync color & base intensity smoothly; selection keeps identical wall translucency to unselected
  useEffect(() => {
    shaderUniforms.uColor.value.set(businessColor);
    glowUniforms.uColor.value.set(businessColor);
    if (!isAlert) {
      const baseStrength = !isInScope ? 0.24 : isIdle ? 0.56 : 1.0;
      shaderUniforms.uIntensity.value = isHovered ? baseStrength * 1.28 : baseStrength;
    }
  }, [shaderUniforms, glowUniforms, businessColor, isAlert, isHovered, isInScope, isIdle]);

  // Smoothly animate hover edge glow, alert pulse, and selected octahedron rotation
  useFrame(({ clock }, delta) => {
    const damp = 1 - Math.exp(-Math.min(delta, 0.1) * 12);
    glowUniforms.uGlowOpacity.value = THREE.MathUtils.lerp(
      glowUniforms.uGlowOpacity.value,
      targetGlowOpacity,
      damp
    );

    const t = clock.getElapsedTime();
    if (isAlert) {
      shaderUniforms.uTime.value = t;
      shaderUniforms.uIntensity.value = 1.05 + 0.10 * Math.sin(t * 2.4);
    }

    if (beaconRef.current && isSelected && !prefersReducedMotion) {
      beaconRef.current.position.y = h + 0.42 + 0.03 * Math.sin(t * 1.8);
      beaconRef.current.rotation.y += Math.min(delta, 0.1) * 0.65;
    }
  });

  const edgeOpacity = !isInScope
    ? 0.18
    : isHovered
    ? 0.84
    : isAlert
    ? 0.76
    : 0.56;

  const edgeThickness = isHovered ? 0.048 : 0.036;

  return (
    <group position={[booth.position[0], booth.position[1] + 0.08, booth.position[2]]}>
      {/* 4 Vertical Gradient Holographic Walls */}
      <mesh position={[0, h / 2, d / 2]} scale={[w, h, 1]} geometry={UNIT_PLANE_GEO}>
        <shaderMaterial
          key={`front-${theme}`}
          vertexShader={GRADIENT_WALL_VERTEX}
          fragmentShader={GRADIENT_WALL_FRAGMENT}
          uniforms={shaderUniforms}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={blendingMode}
        />
      </mesh>
      <mesh position={[0, h / 2, -d / 2]} scale={[w, h, 1]} geometry={UNIT_PLANE_GEO}>
        <shaderMaterial
          key={`back-${theme}`}
          vertexShader={GRADIENT_WALL_VERTEX}
          fragmentShader={GRADIENT_WALL_FRAGMENT}
          uniforms={shaderUniforms}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={blendingMode}
        />
      </mesh>
      <mesh position={[-w / 2, h / 2, 0]} rotation={[0, Math.PI / 2, 0]} scale={[d, h, 1]} geometry={UNIT_PLANE_GEO}>
        <shaderMaterial
          key={`left-${theme}`}
          vertexShader={GRADIENT_WALL_VERTEX}
          fragmentShader={GRADIENT_WALL_FRAGMENT}
          uniforms={shaderUniforms}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={blendingMode}
        />
      </mesh>
      <mesh position={[w / 2, h / 2, 0]} rotation={[0, Math.PI / 2, 0]} scale={[d, h, 1]} geometry={UNIT_PLANE_GEO}>
        <shaderMaterial
          key={`right-${theme}`}
          vertexShader={GRADIENT_WALL_VERTEX}
          fragmentShader={GRADIENT_WALL_FRAGMENT}
          uniforms={shaderUniforms}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={blendingMode}
        />
      </mesh>

      {/* Crisp Glowing 3D Edge Bars (keep business state color) */}
      <GlowingBoxEdges
        width={w}
        height={h}
        depth={d}
        color={businessColor}
        opacity={edgeOpacity}
        thickness={edgeThickness}
      />

      {/* Soft Outward-Attenuating Glow Centered on Original Edges (hover only, single contour) */}
      {(isHovered || isAlert) && (
        <SoftEdgeGlow
          width={w}
          height={h}
          depth={d}
          spread={isIdle ? 0.22 : 0.28}
          uniforms={glowUniforms}
          blending={blendingMode}
        />
      )}

      {/* Floor Light Pool (hidden when selected so inward rectangular ripple stays crisp) */}
      {!isSelected && (
        <mesh ref={floorHaloRef} position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[w + 1.0, d + 1.0, 1]} geometry={UNIT_PLANE_GEO}>
          <meshBasicMaterial
            key={`halo-${theme}`}
            color={businessColor}
            transparent
            opacity={!isInScope ? 0.02 : isHovered ? 0.16 : isAlert ? 0.18 : 0.07}
            blending={blendingMode}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Corner Business Status Strip on Floor */}
      <mesh position={[-w / 2 + 0.8, 0.03, d / 2 - 0.12]} scale={[Math.min(1.4, w * 0.55), 0.04, 0.16]} geometry={UNIT_BOX_GEO}>
        <meshBasicMaterial color={statusColor} toneMapped={false} />
      </mesh>

      {/* Selected Booth Floor Indicator: Inward Rectangular Ripple (or Static Corner Markers if reduced motion) */}
      {isSelected && (
        prefersReducedMotion ? (
          <BottomCornerMarkers width={w} depth={d} color={businessColor} />
        ) : (
          <SelectedFloorRipple
            boothId={booth.boothId}
            width={w}
            depth={d}
            color={businessColor}
          />
        )
      )}

      {/* Faceted Selection Octahedron Beacon (lit flat-shading with businessColor) */}
      {isSelected && (
        <mesh
          ref={beaconRef}
          position={[0, h + 0.42, 0]}
          rotation={[0.28, 0.45, 0.18]}
          geometry={BEACON_GEO}
        >
          <meshStandardMaterial
            color={businessColor}
            flatShading
            metalness={0.15}
            roughness={0.48}
          />
        </mesh>
      )}
    </group>
  );
};

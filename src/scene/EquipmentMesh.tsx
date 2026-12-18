import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useTheme } from '../theme';
import { BoothDisplayStatus, BoothSpatial } from '../domain/types';
import { FLOOR_3F_CONTENT_YAW_OFFSET } from '../data/floorPlan3F';

interface EquipmentProps {
  position: [number, number, number];
  type: 'BENCH' | 'CABINET' | 'TEST_RACK' | 'MULTI_BAY';
  isInScope: boolean;
  status?: BoothDisplayStatus;
  cellWidth?: number;
  cellDepth?: number;
}

type NeutralRole = 'bodyIn' | 'bodyOut' | 'accentIn' | 'accentOut' | 'trim';

interface PartDef {
  role: 'body' | 'accent' | 'trim' | 'status';
  pos: [number, number, number];
  size: [number, number, number];
  rotX?: number;
  isPlane?: boolean;
}

interface StatusInstance {
  matrix: THREE.Matrix4;
  color: string;
}

const UNIT_BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
const UNIT_PLANE_GEO = new THREE.PlaneGeometry(1, 1);

function getVariantParts(type: 'BENCH' | 'CABINET' | 'TEST_RACK' | 'MULTI_BAY', isCompact: boolean): PartDef[] {
  if (isCompact) {
    return [
      { role: 'body', pos: [0, 0.45, 0], size: [3.4, 0.85, 1.4] },
      { role: 'accent', pos: [0, 0.92, 0], size: [3.5, 0.1, 1.5] },
      { role: 'trim', pos: [0, 0.08, 0], size: [3.5, 0.16, 1.5] },
      // Top-front wide status band clearly visible in top-down overview
      { role: 'status', pos: [0, 0.99, 0.36], size: [2.7, 0.07, 0.44] },
    ];
  }
  if (type === 'MULTI_BAY') {
    const parts: PartDef[] = [];
    for (const xOff of [-1.5, 1.5]) {
      parts.push(
        { role: 'trim', pos: [xOff, 0.1, 0], size: [2.1, 0.2, 2.8] },
        { role: 'body', pos: [xOff, 1.05, -0.15], size: [1.75, 1.7, 2.0] },
        { role: 'status', pos: [xOff, 1.3, 0.86], size: [0.65, 0.36, 1], isPlane: true },
        // Top-front status panel visible from top-down & oblique views
        { role: 'status', pos: [xOff, 1.94, 0.45], size: [1.5, 0.09, 0.55] }
      );
    }
    return parts;
  }
  if (type === 'CABINET') {
    return [
      { role: 'trim', pos: [0, 0.12, 0], size: [3.4, 0.24, 2.0] },
      { role: 'body', pos: [-0.75, 1.35, -0.1], size: [1.65, 2.25, 1.65] },
      { role: 'accent', pos: [-0.75, 2.52, -0.1], size: [1.55, 0.1, 1.55] },
      { role: 'body', pos: [0.9, 1.15, -0.1], size: [1.3, 1.85, 1.55] },
      { role: 'accent', pos: [-0.75, 1.25, 0.74], size: [1.25, 1.65, 0.04] },
      { role: 'trim', pos: [0.9, 1.48, 0.72], size: [0.7, 0.48, 0.08], rotX: -0.25 },
      { role: 'status', pos: [0.9, 1.48, 0.77], size: [0.58, 0.36, 1], rotX: -0.25, isPlane: true },
      // Top-front wide status band visible from full-floor overview
      { role: 'status', pos: [0.08, 2.6, 0.45], size: [2.5, 0.1, 0.52] },
    ];
  }
  if (type === 'TEST_RACK') {
    const parts: PartDef[] = [{ role: 'trim', pos: [0, 0.1, 0], size: [3.6, 0.2, 1.8] }];
    for (const xOffset of [-0.95, 0.95]) {
      parts.push(
        { role: 'body', pos: [xOffset, 1.3, -0.05], size: [1.45, 2.2, 1.4] },
        { role: 'trim', pos: [xOffset, 1.4, 0.66], size: [1.15, 1.5, 0.04] },
        { role: 'status', pos: [xOffset, 1.78, 0.69], size: [0.9, 0.45, 1], isPlane: true },
        { role: 'status', pos: [xOffset, 2.32, 0.66], size: [1.2, 0.08, 0.06] }
      );
    }
    parts.push(
      { role: 'accent', pos: [0, 2.48, -0.05], size: [3.4, 0.14, 0.8] },
      // Top-front wide status band
      { role: 'status', pos: [0, 2.58, 0.26], size: [3.1, 0.1, 0.46] }
    );
    return parts;
  }
  // BENCH
  return [
    { role: 'body', pos: [0, 0.92, 0.15], size: [3.6, 0.12, 1.45] },
    { role: 'accent', pos: [-1.0, 0.45, 0.15], size: [1.1, 0.82, 1.25] },
    { role: 'accent', pos: [1.0, 0.45, 0.15], size: [1.1, 0.82, 1.25] },
    { role: 'accent', pos: [0, 1.22, 0.15], size: [1.3, 0.48, 0.75] },
    // Top-front wide status band on workbench front edge
    { role: 'status', pos: [0, 1.0, 0.6], size: [2.8, 0.08, 0.38] },
  ];
}

function computeEquipTransform(booth: BoothSpatial): {
  pos: [number, number, number];
  rotY: number;
  scale: [number, number, number];
  isCompact: boolean;
} {
  const cellWidth = booth.size[0];
  const cellDepth = booth.size[2];
  const type = booth.equipmentType || 'CABINET';
  const isRotated = cellDepth > cellWidth;
  const baseRotY = isRotated ? Math.PI / 2 : 0;
  // 3F unit content models rotate clockwise 90° around Y-up axis so equipment front (+Z) faces the default camera
  const rotY = booth.floorId === '3-3F' ? baseRotY + FLOOR_3F_CONTENT_YAW_OFFSET : baseRotY;
  const facesAlongZ = Math.abs(Math.cos(rotY)) > 0.5;
  const spanAlongLocalX = facesAlongZ ? cellWidth : cellDepth;
  const spanAlongLocalZ = facesAlongZ ? cellDepth : cellWidth;
  const length = Math.max(cellWidth, cellDepth);
  const breadth = Math.min(cellWidth, cellDepth);
  const isCompact = breadth < 1.8 || length < 2.2;

  const baseSpanX = type === 'MULTI_BAY' ? 5.6 : 3.6;
  const baseSpanZ = type === 'MULTI_BAY' ? 3.2 : 2.0;
  const targetLen = isCompact ? Math.max(0.6, spanAlongLocalX * 0.78) : Math.max(1.2, spanAlongLocalX * 0.72);
  const targetWid = isCompact ? Math.max(0.24, spanAlongLocalZ * 0.72) : Math.max(0.9, spanAlongLocalZ * 0.62);

  const sx = Math.min(0.85, targetLen / baseSpanX);
  const sz = Math.min(0.85, targetWid / baseSpanZ);
  const sy = isCompact ? Math.min(0.62, Math.max(0.32, breadth * 0.45)) : 0.72;

  return {
    pos: [booth.position[0], 0.08, booth.position[2]],
    rotY,
    scale: [sx, sy, sz],
    isCompact
  };
}

const RoleInstancedBatch: React.FC<{
  matrices: THREE.Matrix4[];
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  castShadow?: boolean;
  receiveShadow?: boolean;
}> = ({ matrices, geometry, material, castShadow = false, receiveShadow = false }) => {
  const ref = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh || matrices.length === 0) return;
    for (let i = 0; i < matrices.length; i++) {
      mesh.setMatrixAt(i, matrices[i]);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [matrices]);

  if (matrices.length === 0) return null;

  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, matrices.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      frustumCulled={false}
    />
  );
};

const StatusColorInstancedBatch: React.FC<{
  instances: StatusInstance[];
  geometry: THREE.BufferGeometry;
  material: THREE.MeshBasicMaterial;
}> = ({ instances, geometry, material }) => {
  const ref = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh || instances.length === 0) return;
    const needsCompile = !mesh.instanceColor;
    const col = new THREE.Color();
    for (let i = 0; i < instances.length; i++) {
      mesh.setMatrixAt(i, instances[i].matrix);
      col.set(instances[i].color);
      mesh.setColorAt(i, col);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    if (needsCompile) material.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [instances, material]);

  if (instances.length === 0) return null;

  return (
    <instancedMesh
      key={`status-${instances.length}`}
      ref={ref}
      args={[geometry, material, instances.length]}
      frustumCulled={false}
    />
  );
};

export interface InstancedEquipmentItem {
  booth: BoothSpatial;
  isInScope: boolean;
  status: BoothDisplayStatus;
}

/**
 * Batched Instanced Equipment Renderer:
 * Renders all 125 equipment clusters with neutral bodies and per-instance status color blocks
 * (Blue = WORKING, Orange = EXCEPTION/WAITING, Neutral Gray = IDLE/MISSING_DATA).
 */
export const InstancedEquipmentLayer: React.FC<{ items: InstancedEquipmentItem[] }> = ({ items }) => {
  const { tokens } = useTheme();
  const s = tokens.scene;

  const materials = useMemo(
    () => ({
      bodyIn: new THREE.MeshStandardMaterial({ color: s.equipBodyInScope, roughness: 0.35, metalness: 0.16 }),
      bodyOut: new THREE.MeshStandardMaterial({ color: s.equipBodyOutScope, roughness: 0.4, metalness: 0.12 }),
      accentIn: new THREE.MeshStandardMaterial({ color: s.equipAccentInScope, roughness: 0.42, metalness: 0.2 }),
      accentOut: new THREE.MeshStandardMaterial({ color: s.equipAccentOutScope, roughness: 0.45, metalness: 0.15 }),
      trim: new THREE.MeshStandardMaterial({ color: s.equipTrim, roughness: 0.55, metalness: 0.25 }),
      status: new THREE.MeshBasicMaterial({ color: '#FFFFFF', toneMapped: false }),
    }),
    []
  );

  useEffect(() => {
    materials.bodyIn.color.set(s.equipBodyInScope);
    materials.bodyOut.color.set(s.equipBodyOutScope);
    materials.accentIn.color.set(s.equipAccentInScope);
    materials.accentOut.color.set(s.equipAccentOutScope);
    materials.trim.color.set(s.equipTrim);
  }, [materials, s]);

  useEffect(() => {
    return () => {
      Object.values(materials).forEach(m => m.dispose());
    };
  }, [materials]);

  const batches = useMemo(() => {
    const boxBuckets: Record<NeutralRole, THREE.Matrix4[]> = {
      bodyIn: [],
      bodyOut: [],
      accentIn: [],
      accentOut: [],
      trim: [],
    };
    const statusBoxes: StatusInstance[] = [];
    const statusPlanes: StatusInstance[] = [];

    const parentObj = new THREE.Object3D();
    const partObj = new THREE.Object3D();

    for (const { booth, isInScope, status } of items) {
      const { pos, rotY, scale, isCompact } = computeEquipTransform(booth);
      parentObj.position.set(pos[0], pos[1], pos[2]);
      parentObj.rotation.set(0, rotY, 0);
      parentObj.scale.set(scale[0], scale[1], scale[2]);
      parentObj.updateMatrix();

      // Status color strictly reflects business state (never turns blue on selection/hover)
      const statusHex =
        status === 'WORKING'
          ? s.boothColors.working
          : status === 'EXCEPTION' || status === 'WAITING'
          ? s.boothColors.exception
          : s.boothColors.idle;

      const parts = getVariantParts(booth.equipmentType || 'CABINET', isCompact);
      for (const p of parts) {
        partObj.position.set(p.pos[0], p.pos[1], p.pos[2]);
        partObj.rotation.set(p.rotX || 0, 0, 0);
        partObj.scale.set(p.size[0], p.size[1], p.size[2]);
        partObj.updateMatrix();

        const worldMat = new THREE.Matrix4().multiplyMatrices(parentObj.matrix, partObj.matrix);
        if (p.role === 'status') {
          if (p.isPlane) {
            statusPlanes.push({ matrix: worldMat, color: statusHex });
          } else {
            statusBoxes.push({ matrix: worldMat, color: statusHex });
          }
        } else {
          const roleKey: NeutralRole =
            p.role === 'trim'
              ? 'trim'
              : p.role === 'body'
              ? isInScope
                ? 'bodyIn'
                : 'bodyOut'
              : isInScope
              ? 'accentIn'
              : 'accentOut';
          boxBuckets[roleKey].push(worldMat);
        }
      }
    }

    return { boxBuckets, statusBoxes, statusPlanes };
  }, [items, s.boothColors]);

  return (
    <group>
      <RoleInstancedBatch matrices={batches.boxBuckets.bodyIn} geometry={UNIT_BOX_GEO} material={materials.bodyIn} castShadow receiveShadow />
      <RoleInstancedBatch matrices={batches.boxBuckets.bodyOut} geometry={UNIT_BOX_GEO} material={materials.bodyOut} castShadow receiveShadow />
      <RoleInstancedBatch matrices={batches.boxBuckets.accentIn} geometry={UNIT_BOX_GEO} material={materials.accentIn} receiveShadow />
      <RoleInstancedBatch matrices={batches.boxBuckets.accentOut} geometry={UNIT_BOX_GEO} material={materials.accentOut} receiveShadow />
      <RoleInstancedBatch matrices={batches.boxBuckets.trim} geometry={UNIT_BOX_GEO} material={materials.trim} />
      <StatusColorInstancedBatch instances={batches.statusBoxes} geometry={UNIT_BOX_GEO} material={materials.status} />
      <StatusColorInstancedBatch instances={batches.statusPlanes} geometry={UNIT_PLANE_GEO} material={materials.status} />
    </group>
  );
};

// Legacy single-booth wrapper kept for compatibility
export const EquipmentMesh: React.FC<EquipmentProps> = ({
  position,
  type,
  isInScope,
  status = 'IDLE',
  cellWidth = 4.2,
  cellDepth = 2.6
}) => {
  const dummyBooth: BoothSpatial = {
    boothId: 'SINGLE',
    physicalCellKey: 'PHY-000',
    rawMark: 'ASSY',
    zoneId: 'Z-ASM',
    nameZh: '',
    nameJa: '',
    position: [position[0], 0, position[2]],
    size: [cellWidth, 2.4, cellDepth],
    defaultProcessZh: '',
    defaultProcessJa: '',
    equipmentType: type
  };
  return <InstancedEquipmentLayer items={[{ booth: dummyBooth, isInScope, status }]} />;
};

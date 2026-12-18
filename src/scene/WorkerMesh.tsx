import React, { useState } from 'react';
import { ThreeEvent } from '@react-three/fiber';
import { useTheme } from '../theme';
import { WorkerProfile } from '../domain/types';

interface WorkerMeshProps {
  worker: WorkerProfile;
  position: [number, number, number];
  role?: 'PRIMARY' | 'SUPPORT';
  onSelect: (workerId: string) => void;
}

export function getWorkerVisualColors(
  s: { workerSuit: string; boothColors: { working: string }; workerVisor: string },
  hovered: boolean
) {
  const suitColor = s.workerSuit;
  const trimColor = s.boothColors.working;
  const visorColor = hovered ? s.boothColors.working : s.workerVisor;
  const ringColor = hovered ? s.boothColors.working : trimColor;
  return { suitColor, trimColor, visorColor, ringColor };
}

export const WorkerMesh: React.FC<WorkerMeshProps> = ({ worker, position, onSelect }) => {
  const { tokens } = useTheme();
  const s = tokens.scene;
  const [hovered, setHovered] = useState(false);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(worker.workerId);
  };

  const { suitColor, trimColor, visorColor, ringColor } = getWorkerVisualColors(s, hovered);

  return (
    <group
      position={position}
      onClick={handleClick}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Cleanroom Hooded Head */}
      <mesh position={[0, 1.56, 0]} castShadow>
        <capsuleGeometry args={[0.14, 0.08, 8, 12]} />
        <meshStandardMaterial color={suitColor} roughness={0.45} />
      </mesh>

      {/* Protective Visor */}
      <mesh position={[0, 1.57, 0.11]}>
        <boxGeometry args={[0.18, 0.09, 0.08]} />
        <meshStandardMaterial color={visorColor} roughness={0.2} metalness={0.5} />
      </mesh>

      {/* Upper Torso & Shoulders */}
      <mesh position={[0, 1.15, 0]} castShadow>
        <boxGeometry args={[0.42, 0.56, 0.24]} />
        <meshStandardMaterial color={suitColor} roughness={0.5} />
      </mesh>

      {/* Role Collar / Shoulder Accent */}
      <mesh position={[0, 1.38, 0]}>
        <boxGeometry args={[0.43, 0.06, 0.25]} />
        <meshStandardMaterial color={trimColor} roughness={0.35} />
      </mesh>

      {/* Left & Right Arms */}
      <mesh position={[-0.26, 1.12, 0.04]} rotation={[-0.2, 0, 0.08]} castShadow>
        <capsuleGeometry args={[0.065, 0.38, 6, 10]} />
        <meshStandardMaterial color={suitColor} roughness={0.5} />
      </mesh>
      <mesh position={[0.26, 1.12, 0.04]} rotation={[-0.2, 0, -0.08]} castShadow>
        <capsuleGeometry args={[0.065, 0.38, 6, 10]} />
        <meshStandardMaterial color={suitColor} roughness={0.5} />
      </mesh>

      {/* Legs & Cleanroom Boots */}
      <mesh position={[-0.1, 0.48, 0]} castShadow>
        <capsuleGeometry args={[0.08, 0.62, 6, 10]} />
        <meshStandardMaterial color={suitColor} roughness={0.5} />
      </mesh>
      <mesh position={[0.1, 0.48, 0]} castShadow>
        <capsuleGeometry args={[0.08, 0.62, 6, 10]} />
        <meshStandardMaterial color={suitColor} roughness={0.5} />
      </mesh>
      <mesh position={[-0.1, 0.06, 0.03]}>
        <boxGeometry args={[0.13, 0.12, 0.22]} />
        <meshStandardMaterial color={s.workerBoots} roughness={0.6} />
      </mesh>
      <mesh position={[0.1, 0.06, 0.03]}>
        <boxGeometry args={[0.13, 0.12, 0.22]} />
        <meshStandardMaterial color={s.workerBoots} roughness={0.6} />
      </mesh>

      {/* Subtle Ground Contact Ring */}
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.28, 0.36, 32]} />
        <meshBasicMaterial
          color={ringColor}
          transparent
          opacity={hovered ? 0.95 : s.workerRingOpacity}
          side={2}
        />
      </mesh>
    </group>
  );
};

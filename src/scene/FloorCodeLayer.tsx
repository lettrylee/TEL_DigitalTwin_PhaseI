import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { BoothSpatial } from '../domain/types';
import { useTheme } from '../theme';

const PLANE_GEO = new THREE.PlaneGeometry(1, 1);
const NOOP_RAYCAST = () => null;

const FONT_FAMILY = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif';

// Standard non-SD floor code texture settings
const TEX_WIDTH = 640;
const TEX_HEIGHT = 200;
const TEX_ASPECT = TEX_WIDTH / TEX_HEIGHT;

// Uniform world-space plane & texture settings for all SD* cells
// Sized so the widest SD code fits cleanly inside the narrowest SD booth (1.60m x 1.88m) with zero stretching
const SD_TEX_WIDTH = 512;
const SD_TEX_HEIGHT = 256;
const SD_PLANE_WIDTH = 1.44;
const SD_PLANE_HEIGHT = 0.72; // Matches 512:256 = 2:1 aspect ratio exactly (1:1 pixel ratio)

function computeUniformSdFontSize(sdCodes: string[]): number {
  const maxTextWidth = SD_TEX_WIDTH * 0.86;
  const maxFontByHeight = Math.floor(SD_TEX_HEIGHT * 0.68);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx || sdCodes.length === 0) return 120;

  const refSize = 100;
  ctx.font = `700 ${refSize}px ${FONT_FAMILY}`;
  let widestRef = 1;
  for (const code of sdCodes) {
    widestRef = Math.max(widestRef, ctx.measureText(code).width);
  }
  const fitByWidth = Math.floor((refSize * maxTextWidth) / widestRef);
  return Math.max(48, Math.min(maxFontByHeight, fitByWidth));
}

function createFloorCodeTexture(
  code: string,
  color: string,
  isSd: boolean,
  uniformSdFontSize: number
): THREE.CanvasTexture {
  const texW = isSd ? SD_TEX_WIDTH : TEX_WIDTH;
  const texH = isSd ? SD_TEX_HEIGHT : TEX_HEIGHT;
  const canvas = document.createElement('canvas');
  canvas.width = texW;
  canvas.height = texH;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, texW, texH);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (isSd) {
      ctx.font = `700 ${uniformSdFontSize}px ${FONT_FAMILY}`;
    } else {
      let fontSize = 96;
      ctx.font = `700 ${fontSize}px ${FONT_FAMILY}`;
      const measured = ctx.measureText(code).width;
      const maxTextWidth = texW * 0.84;
      if (measured > maxTextWidth && measured > 0) {
        fontSize = Math.max(40, Math.floor(fontSize * (maxTextWidth / measured)));
        ctx.font = `700 ${fontSize}px ${FONT_FAMILY}`;
      }
    }
    ctx.fillText(code, texW / 2, texH / 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

const FloorCodeLabelMesh: React.FC<{
  booth: BoothSpatial;
  code: string;
  color: string;
  opacity: number;
  uniformSdFontSize: number;
}> = ({ booth, code, color, opacity, uniformSdFontSize }) => {
  const isSd = code.startsWith('SD');
  const texture = useMemo(
    () => createFloorCodeTexture(code, color, isSd, uniformSdFontSize),
    [code, color, isSd, uniformSdFontSize]
  );

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  let planeW: number;
  let planeH: number;
  if (isSd) {
    // Fixed identical world-space dimensions across all SD booths so every SD label has identical 3D text height
    planeW = SD_PLANE_WIDTH;
    planeH = SD_PLANE_HEIGHT;
  } else {
    const maxW = booth.size[0] * 0.84;
    const maxD = booth.size[2] * 0.72;
    planeW = maxW;
    planeH = planeW / TEX_ASPECT;
    if (planeH > maxD) {
      planeH = maxD;
      planeW = planeH * TEX_ASPECT;
    }
  }

  return (
    <mesh
      position={[booth.position[0], 0.095, booth.position[2]]}
      rotation={[-Math.PI / 2, 0, 0]}
      scale={[planeW, planeH, 1]}
      geometry={PLANE_GEO}
      raycast={NOOP_RAYCAST}
      renderOrder={2}
    >
      <meshBasicMaterial
        map={texture}
        transparent
        opacity={opacity}
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-1}
        toneMapped={false}
      />
    </mesh>
  );
};

export interface FloorCodeItem {
  booth: BoothSpatial;
  inScope: boolean;
}

/**
 * Renders flat ground position codes centered inside IDLE operational booths.
 * Non-interactive (no raycast), naturally projected with the floor plane.
 */
export const FloorCodeLayer: React.FC<{ items: FloorCodeItem[] }> = ({ items }) => {
  const { theme } = useTheme();
  const textColor = theme === 'light' ? '#526071' : '#9CA3AF';

  const sdCodesKey = useMemo(
    () =>
      items
        .map(i => i.booth.displayCode || '')
        .filter(c => c.startsWith('SD'))
        .sort()
        .join('|'),
    [items]
  );

  const uniformSdFontSize = useMemo(
    () => computeUniformSdFontSize(sdCodesKey ? sdCodesKey.split('|') : []),
    [sdCodesKey]
  );

  if (items.length === 0) return null;

  return (
    <group>
      {items.map(({ booth, inScope }) =>
        booth.displayCode ? (
          <FloorCodeLabelMesh
            key={booth.boothId}
            booth={booth}
            code={booth.displayCode}
            color={textColor}
            opacity={inScope ? 0.92 : 0.35}
            uniformSdFontSize={uniformSdFontSize}
          />
        ) : null
      )}
    </group>
  );
};

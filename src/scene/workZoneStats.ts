import type { BoothSpatial, BoothDisplayStatus } from '../domain/types';

export interface ZoneStatusCounts {
  workingCount: number;
  exceptionCount: number;
  totalCount: number;
}

export interface ZoneBoundaryData {
  /** Non-overlapping [minX, minZ, maxX, maxZ] rectangles for subtle ground fill */
  fillRects: Array<[number, number, number, number]>;
  /** Merged outer boundary segments [x1, z1, x2, z2] */
  outlineSegments: Array<[number, number, number, number]>;
  /** Overall [minX, maxX, minZ, maxZ] for camera framing */
  bounds: [number, number, number, number] | null;
}

/**
 * Compute mutually exclusive WORKING / EXCEPTION(+WAITING) / total counts
 * for a list of booths in a work zone, deduplicated by boothId.
 */
export function computeZoneStatusCounts(
  cells: Pick<BoothSpatial, 'boothId'>[],
  statusByBoothId: ReadonlyMap<string, BoothDisplayStatus>
): ZoneStatusCounts {
  const seenBoothIds = new Set<string>();
  let workingCount = 0;
  let exceptionCount = 0;
  let totalCount = 0;

  for (const cell of cells) {
    if (seenBoothIds.has(cell.boothId)) continue;
    seenBoothIds.add(cell.boothId);
    totalCount += 1;

    const status = statusByBoothId.get(cell.boothId);
    if (status === 'WORKING') {
      workingCount += 1;
    } else if (status === 'EXCEPTION' || status === 'WAITING') {
      exceptionCount += 1;
    }
  }

  return { workingCount, exceptionCount, totalCount };
}

export const ASSEMBLY_SUB_ZONE_IDS = [
  'Z-ASM',
  'Z-CELL2',
  'Z-OS',
  'Z-GS',
  'Z-EU',
  'Z-CU',
  'Z-CS'
] as const;

export const ASSEMBLY_GROUP_ZONE_ID = 'Z-ASM-ALL';

/**
 * Resolve the overview parent zone ID for a booth (preserving Z-ATTACH merge and MAIN grouping).
 */
export function getOverviewParentZoneId(
  booth: Pick<BoothSpatial, 'zoneId' | 'rawMark'>
): string {
  if (booth.zoneId === 'Z-ATT-N' || booth.zoneId === 'Z-ATT-S') {
    return 'Z-ATTACH';
  }
  if (booth.rawMark.startsWith('MAIN') || booth.zoneId === 'Z-R-ASM') {
    return 'Z-R-ASM';
  }
  return booth.zoneId;
}

/**
 * Resolve the upper-level overview zone group ID including the 7 assembly sub-zones under Z-ASM-ALL.
 */
export function getAssemblyOverviewParentZoneId(
  booth: Pick<BoothSpatial, 'zoneId' | 'rawMark'>
): string {
  if ((ASSEMBLY_SUB_ZONE_IDS as readonly string[]).includes(booth.zoneId)) {
    return ASSEMBLY_GROUP_ZONE_ID;
  }
  return getOverviewParentZoneId(booth);
}

/**
 * Return all booths belonging to a zone from the full spatial snapshot (never shrunk by task/status filters).
 */
export function getZoneBooths<T extends Pick<BoothSpatial, 'zoneId' | 'rawMark'>>(
  zoneId: string,
  booths: T[]
): T[] {
  if (!zoneId) return [];
  if (zoneId === ASSEMBLY_GROUP_ZONE_ID) {
    return booths.filter(b => (ASSEMBLY_SUB_ZONE_IDS as readonly string[]).includes(b.zoneId));
  }
  if (zoneId === 'Z-ATTACH') {
    return booths.filter(b => b.zoneId === 'Z-ATT-N' || b.zoneId === 'Z-ATT-S');
  }
  if (zoneId === 'Z-R-ASM') {
    return booths.filter(b => b.zoneId === 'Z-R-ASM' || b.rawMark.startsWith('MAIN'));
  }
  return booths.filter(b => b.zoneId === zoneId);
}

/**
 * Compute exact rectilinear outer boundary segments and non-overlapping fill rectangles
 * for a zone's booths, keeping disconnected patches (e.g. Z-ATT-N & Z-ATT-S, MAIN1..9 & MAIN10) separate.
 */
export function computeZoneBoundaryGeometry(
  cells: Pick<BoothSpatial, 'position' | 'size'>[],
  padding = 0.42
): ZoneBoundaryData {
  if (cells.length === 0) {
    return { fillRects: [], outlineSegments: [], bounds: null };
  }

  const rects = cells.map(c => ({
    minX: c.position[0] - c.size[0] / 2 - padding,
    maxX: c.position[0] + c.size[0] / 2 + padding,
    minZ: c.position[2] - c.size[2] / 2 - padding,
    maxZ: c.position[2] + c.size[2] / 2 + padding
  }));

  let overallMinX = Infinity;
  let overallMaxX = -Infinity;
  let overallMinZ = Infinity;
  let overallMaxZ = -Infinity;

  const xSet = new Set<number>();
  const zSet = new Set<number>();
  for (const r of rects) {
    const minX = Math.round(r.minX * 1000) / 1000;
    const maxX = Math.round(r.maxX * 1000) / 1000;
    const minZ = Math.round(r.minZ * 1000) / 1000;
    const maxZ = Math.round(r.maxZ * 1000) / 1000;
    r.minX = minX;
    r.maxX = maxX;
    r.minZ = minZ;
    r.maxZ = maxZ;
    xSet.add(minX);
    xSet.add(maxX);
    zSet.add(minZ);
    zSet.add(maxZ);
    if (minX < overallMinX) overallMinX = minX;
    if (maxX > overallMaxX) overallMaxX = maxX;
    if (minZ < overallMinZ) overallMinZ = minZ;
    if (maxZ > overallMaxZ) overallMaxZ = maxZ;
  }

  const xs = Array.from(xSet).sort((a, b) => a - b);
  const zs = Array.from(zSet).sort((a, b) => a - b);
  const nx = xs.length - 1;
  const nz = zs.length - 1;

  const occupied: boolean[][] = Array.from({ length: nx }, () => new Array(nz).fill(false));
  const fillRects: Array<[number, number, number, number]> = [];

  for (let ix = 0; ix < nx; ix++) {
    const cx = (xs[ix] + xs[ix + 1]) / 2;
    for (let iz = 0; iz < nz; iz++) {
      const cz = (zs[iz] + zs[iz + 1]) / 2;
      for (const r of rects) {
        if (cx >= r.minX && cx <= r.maxX && cz >= r.minZ && cz <= r.maxZ) {
          occupied[ix][iz] = true;
          fillRects.push([xs[ix], zs[iz], xs[ix + 1], zs[iz + 1]]);
          break;
        }
      }
    }
  }

  const rawSegments: Array<[number, number, number, number]> = [];
  for (let ix = 0; ix < nx; ix++) {
    for (let iz = 0; iz < nz; iz++) {
      if (!occupied[ix][iz]) continue;
      if (iz === 0 || !occupied[ix][iz - 1]) {
        rawSegments.push([xs[ix], zs[iz], xs[ix + 1], zs[iz]]);
      }
      if (iz === nz - 1 || !occupied[ix][iz + 1]) {
        rawSegments.push([xs[ix], zs[iz + 1], xs[ix + 1], zs[iz + 1]]);
      }
      if (ix === 0 || !occupied[ix - 1][iz]) {
        rawSegments.push([xs[ix], zs[iz], xs[ix], zs[iz + 1]]);
      }
      if (ix === nx - 1 || !occupied[ix + 1][iz]) {
        rawSegments.push([xs[ix + 1], zs[iz], xs[ix + 1], zs[iz + 1]]);
      }
    }
  }

  // Merge collinear adjacent horizontal and vertical segments
  const hMap = new Map<number, Array<[number, number]>>();
  const vMap = new Map<number, Array<[number, number]>>();
  for (const [x1, z1, x2, z2] of rawSegments) {
    if (z1 === z2) {
      const a = Math.min(x1, x2);
      const b = Math.max(x1, x2);
      const arr = hMap.get(z1) || [];
      arr.push([a, b]);
      hMap.set(z1, arr);
    } else {
      const a = Math.min(z1, z2);
      const b = Math.max(z1, z2);
      const arr = vMap.get(x1) || [];
      arr.push([a, b]);
      vMap.set(x1, arr);
    }
  }

  const outlineSegments: Array<[number, number, number, number]> = [];
  for (const [z, intervals] of hMap.entries()) {
    intervals.sort((a, b) => a[0] - b[0]);
    let [curStart, curEnd] = intervals[0];
    for (let i = 1; i < intervals.length; i++) {
      if (Math.abs(intervals[i][0] - curEnd) < 1e-4) {
        curEnd = intervals[i][1];
      } else {
        outlineSegments.push([curStart, z, curEnd, z]);
        [curStart, curEnd] = intervals[i];
      }
    }
    outlineSegments.push([curStart, z, curEnd, z]);
  }
  for (const [x, intervals] of vMap.entries()) {
    intervals.sort((a, b) => a[0] - b[0]);
    let [curStart, curEnd] = intervals[0];
    for (let i = 1; i < intervals.length; i++) {
      if (Math.abs(intervals[i][0] - curEnd) < 1e-4) {
        curEnd = intervals[i][1];
      } else {
        outlineSegments.push([x, curStart, x, curEnd]);
        [curStart, curEnd] = intervals[i];
      }
    }
    outlineSegments.push([x, curStart, x, curEnd]);
  }

  return {
    fillRects,
    outlineSegments,
    bounds: [overallMinX, overallMaxX, overallMinZ, overallMaxZ]
  };
}

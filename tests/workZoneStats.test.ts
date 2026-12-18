import { describe, it, expect } from 'vitest';
import {
  computeZoneStatusCounts,
  getOverviewParentZoneId,
  getAssemblyOverviewParentZoneId,
  getZoneBooths,
  computeZoneBoundaryGeometry,
  ASSEMBLY_GROUP_ZONE_ID
} from '../src/scene/workZoneStats';
import { INITIAL_SNAPSHOT } from '../src/data/fixtures';
import { isBoothInScope, INITIAL_SCOPE } from '../src/domain/query';
import type { BoothDisplayStatus } from '../src/domain/types';

describe('computeZoneStatusCounts', () => {
  it('counts WORKING, EXCEPTION/WAITING, and total units accurately and updates when status changes', () => {
    const cells = Array.from({ length: 40 }, (_, i) => ({ boothId: `B-${i + 1}` }));
    const statusMap = new Map<string, BoothDisplayStatus>();
    for (let i = 1; i <= 18; i++) statusMap.set(`B-${i}`, 'WORKING');
    statusMap.set('B-19', 'EXCEPTION');
    statusMap.set('B-20', 'WAITING');
    statusMap.set('B-21', 'EXCEPTION');
    for (let i = 22; i <= 38; i++) statusMap.set(`B-${i}`, 'IDLE');
    statusMap.set('B-39', 'MISSING_DATA');
    // B-40 intentionally omitted (missing status)

    expect(computeZoneStatusCounts(cells, statusMap)).toEqual({
      workingCount: 18,
      exceptionCount: 3,
      totalCount: 40
    });

    // One WORKING unit transitions to EXCEPTION -> 17 / 4 / 40
    statusMap.set('B-1', 'EXCEPTION');
    expect(computeZoneStatusCounts(cells, statusMap)).toEqual({
      workingCount: 17,
      exceptionCount: 4,
      totalCount: 40
    });
  });

  it('deduplicates boothId within the same zone and returns 0 when counts are zero', () => {
    const cells = [
      { boothId: 'B-1' },
      { boothId: 'B-1' },
      { boothId: 'B-2' }
    ];
    const statusMap = new Map<string, BoothDisplayStatus>([
      ['B-1', 'IDLE'],
      ['B-2', 'MISSING_DATA']
    ]);

    expect(computeZoneStatusCounts(cells, statusMap)).toEqual({
      workingCount: 0,
      exceptionCount: 0,
      totalCount: 2
    });
  });
});

describe('zone parent mapping and boundary geometry', () => {
  it('maps Z-ATT-N/S to Z-ATTACH and MAIN* to Z-R-ASM', () => {
    expect(getOverviewParentZoneId({ zoneId: 'Z-ATT-N', rawMark: 'ATTACH' })).toBe('Z-ATTACH');
    expect(getOverviewParentZoneId({ zoneId: 'Z-ATT-S', rawMark: 'ATTACH' })).toBe('Z-ATTACH');
    expect(getOverviewParentZoneId({ zoneId: 'Z-R-ASM', rawMark: 'MAIN5' })).toBe('Z-R-ASM');
    expect(getOverviewParentZoneId({ zoneId: 'Z-ASM', rawMark: 'ASSY' })).toBe('Z-ASM');
  });

  it('gets all booths of a zone from the full spatial list without shrinking', () => {
    const booths = [
      { zoneId: 'Z-ATT-N', rawMark: 'ATTACH' },
      { zoneId: 'Z-ATT-S', rawMark: 'ATTACH' },
      { zoneId: 'Z-ASM', rawMark: 'ASSY' },
      { zoneId: 'Z-R-ASM', rawMark: 'MAIN5' },
      { zoneId: 'Z-R-ASM', rawMark: 'MAIN10' }
    ];
    expect(getZoneBooths('Z-ATTACH', booths)).toHaveLength(2);
    expect(getZoneBooths('Z-R-ASM', booths)).toHaveLength(2);
    expect(getZoneBooths('Z-ASM', booths)).toHaveLength(1);
  });

  it('computes separate outlines for disconnected North/South patches without swallowing aisles', () => {
    const cells = [
      // North patch around z = -10
      { position: [0, 0, -10] as [number, number, number], size: [4, 2, 4] as [number, number, number] },
      // South patch around z = +10 (20m apart)
      { position: [0, 0, 10] as [number, number, number], size: [4, 2, 4] as [number, number, number] }
    ];
    const boundary = computeZoneBoundaryGeometry(cells, 0.4);
    // Two separate rectangles -> 2 fillRects and 8 outline segments (4 per rectangle)
    expect(boundary.fillRects).toHaveLength(2);
    expect(boundary.outlineSegments).toHaveLength(8);
    expect(boundary.bounds).toEqual([-2.4, 2.4, -12.4, 12.4]);
  });

  it('groups Z-ASM + Z-CELL2 + OS/GS/EU/CU/CS into Z-ASM-ALL (42 cells) excluding LineOut & MAIN', () => {
    const groupMembers = getZoneBooths(ASSEMBLY_GROUP_ZONE_ID, INITIAL_SNAPSHOT.booths);
    expect(groupMembers).toHaveLength(42);
    expect(groupMembers.some(b => b.zoneId === 'Z-LO')).toBe(false);
    expect(groupMembers.some(b => b.zoneId === 'Z-R-ASM')).toBe(false);

    for (const sub of ['Z-ASM', 'Z-CELL2', 'Z-OS', 'Z-GS', 'Z-EU', 'Z-CU', 'Z-CS']) {
      expect(getAssemblyOverviewParentZoneId({ zoneId: sub, rawMark: sub })).toBe(ASSEMBLY_GROUP_ZONE_ID);
    }
    expect(getAssemblyOverviewParentZoneId({ zoneId: 'Z-LO', rawMark: 'LINEOUT' })).toBe('Z-LO');

    const scoped = INITIAL_SNAPSHOT.booths.filter(b =>
      isBoothInScope(b, { ...INITIAL_SCOPE, zoneId: ASSEMBLY_GROUP_ZONE_ID }, INITIAL_SNAPSHOT)
    );
    expect(scoped).toHaveLength(42);
  });
});

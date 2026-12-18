import { BoothSpatial, ZoneInfo } from '../domain/types';
import { ArchBox, BOOTH_FRAME_HEIGHT, ContextAreaAnchor, FLOOR_WIDTH, FLOOR_DEPTH } from './floorPlan';

/**
 * Fujii Plant Building 3, 3F (DSP 3-3F) Full-Floor Spatial Model
 * Reconstructed from:
 * - A-11~16_平面図.pdf (Page 5: Full 3F architectural envelope 104.2m x 91.4m, column grid 1..8 x A..G,
 *   west warehouse/mechanical/office wing, central logistics/elevator core, east cleanroom & bridge to Bldg 1)
 * - DSP 3-3F .pdf (3F business & functional layout: 4-row PL組立エリア 12.60/16.80/12.60/20.40㎡ + surrounding rooms)
 * - 「追加」3号棟3Fレイアウト.pdf (Right panel #3-3F LAYOUT: 16 SE work unit codes SE1..SE9-4)
 */

// Full Building 3 floor footprint matching 2F (98.4 x 88.4 world units)
export const FLOOR_3F_WIDTH = FLOOR_WIDTH;
export const FLOOR_3F_DEPTH = FLOOR_DEPTH;

export const ZONE_3F_PL_ID = 'Z-3F-PL';

/**
 * Unified 3F unit content orientation offset: clockwise 90° when viewed top-down (+Y looking down).
 * Applied strictly to 3F equipment & worker content layers; never affects 2F or accumulates across floor switches.
 */
export const FLOOR_3F_CONTENT_YAW_OFFSET = -Math.PI / 2;

// Regular structural column grid matching A-11~16 Page 5 (gridlines 1..8 x A..G)
const COLUMN_XS_3F = [-44.5, -31.5, -19.5, -7.5, 4.5, 16.5, 28.5, 44.5] as const;
const COLUMN_ZS_3F = [-38.5, -24.5, -10.5, 3.5, 17.5, 31.5, 39.5] as const;
const STRUCTURAL_COLUMNS_3F: ArchBox[] = COLUMN_XS_3F.flatMap(cx =>
  COLUMN_ZS_3F.map(cz => [cx, 0.9, cz, 0.85, 1.8, 0.85] as ArchBox)
);

// 6-layer architectural geometry matching 2F's ARCH_LAYER_HEIGHTS:
// [0] Outer walls, internal partitions (with doorway openings) & structural columns (h=1.8)
// [1] Interior room floor surfaces (h=0.065)
// [2] Utility / mechanical / jig blocks (h=0.29)
// [3] Low platforms / CR booth (h=0.12)
// [4] Main corridor aisles (h=0.048)
// [5] Stairs & elevator shafts (h=0.12)
export const ARCHITECTURE_LAYERS_3F: ArchBox[][] = [
  // Layer 0: Full-floor perimeter walls, interior partitions with openings & structural columns (h=1.8)
  [
    // Outer perimeter walls of Building 3 (3F)
    [0, 0.9, -40.5, 92.6, 1.8, 0.7],   // North outer wall
    [0, 0.9, 40.5, 92.6, 1.8, 0.7],    // South outer wall
    [-46.0, 0.9, 0, 0.7, 1.8, 81.7],   // West outer wall
    [46.0, 0.9, -15.5, 0.7, 1.8, 50.6],// East outer wall (north-mid segment)
    [46.0, 0.9, 26.5, 0.7, 1.8, 28.6], // East outer wall (south segment, leaving skybridge doorway at z=+11)

    // East connecting skybridge walls toward Building 1 (1号棟 既存)
    [47.6, 0.9, 8.2, 3.2, 1.8, 0.45],
    [47.6, 0.9, 14.0, 3.2, 1.8, 0.45],

    // West Wing (Warehouse 1 / 1A & Mechanical / Office core per A-11~16 page 5)
    [-21.0, 0.9, -24.5, 0.45, 1.8, 31.0], // Partition separating West Warehouse & Central Core (north)
    [-21.0, 0.9, 18.5, 0.45, 1.8, 26.0],  // Partition separating West Warehouse & KIT/ELV (south, doorway at z=-3..+5)
    [-33.5, 0.9, 3.5, 24.6, 1.8, 0.45],   // Divider between Warehouse 1 (north) and Warehouse 1A (south)
    [-33.5, 0.9, -24.5, 24.6, 1.8, 0.45], // NW mechanical/roof terrace divider

    // Central-north mechanical / changing / meeting rooms (between west wing & PL bay)
    [-19.5, 0.9, -31.5, 0.45, 1.8, 17.0],
    [-1.2, 0.9, -32.5, 0.45, 1.8, 15.0],
    [-10.4, 0.9, -26.2, 18.4, 1.8, 0.45], // North partition of 临时存放区 (with corridor gap on east)

    // Cleanroom partitions around A/L & Logistics block (openings preserved for corridors)
    [-19.5, 0.9, -11.5, 0.45, 1.8, 19.0],
    [-12.0, 0.9, 3.2, 15.0, 1.8, 0.45],   // South boundary of A/L OUT/IN (open on east for logistics flow)
    [-1.2, 0.9, -14.5, 0.45, 1.8, 18.0],  // Partition between Temp Stock/Logistics and PL aisle (doorway south of z=-5)

    // South corridor & freight elevator / stair core (z = +21..+40)
    [-22.2, 0.9, 22.0, 12.2, 1.8, 0.45],  // North wall of ELV3 core
    [-15.9, 0.9, 25.4, 0.45, 1.8, 6.8],   // East wall of ELV3 shaft
    [-12.5, 0.9, 25.4, 0.45, 1.8, 6.8],   // AD/EPS shaft wall
    [10.0, 0.9, 31.2, 42.0, 1.8, 0.45],   // South main corridor wall (WC2 / Stairs / Meeting rooms)
    [25.5, 0.9, 35.8, 0.45, 1.8, 9.2],    // SE elevator hall divider

    // East cleanroom wing divider (with wide open passages into East Zone B)
    [26.8, 0.9, -32.0, 0.45, 1.8, 16.0],
    [26.8, 0.9, 17.5, 0.45, 1.8, 15.0],

    ...STRUCTURAL_COLUMNS_3F
  ],

  // Layer 1: Background functional area floor surfaces (h=0.065)
  [
    // Existing 3F core functional areas (calibrated around the 16 PL units)
    [-16.2, 0.0325, -1.5, 6.0, 0.065, 8.4],   // A/L OUT
    [-9.8, 0.0325, -1.5, 6.0, 0.065, 8.4],    // A/L IN
    [-4.1, 0.0325, -2.5, 4.8, 0.065, 10.4],   // 制造物流
    [-10.4, 0.0325, -16.8, 17.4, 0.065, 18.2],// 临时存放区
    [-15.4, 0.0325, 11.4, 11.4, 0.065, 11.2], // KIT品临时存放区
    [-5.4, 0.0325, 11.4, 7.6, 0.065, 11.2],   // 最终开箱区
    [-11.8, 0.0325, 19.6, 16.4, 0.065, 3.6],  // 电梯前临时存放区
    [12.4, 0.0325, 17.8, 18.0, 0.065, 16.0],  // 治具

    // Full-floor 3F background wings (from A-11~16 page 5 & DSP 3-3F)
    [-33.5, 0.0325, -10.5, 24.0, 0.065, 27.0],// 西侧仓库1 (倉庫1)
    [-33.5, 0.0325, 21.5, 24.0, 0.065, 34.0], // 西侧仓库1A (倉庫1A)
    [-33.5, 0.0325, -32.5, 24.0, 0.065, 15.0],// 西北设备机械区 (機械室 / 屋上設備)
    [-10.4, 0.0325, -33.2, 17.4, 0.065, 13.0],// 北侧会议室 / 更衣室核心区
    [12.5, 0.0325, -33.2, 26.0, 0.065, 13.0], // 北侧洁净预留区 (製造エリア北)
    [36.4, 0.0325, -5.0, 17.6, 0.065, 68.0],  // 东侧洁净区 (ゾーンB / 製造エリア東)
    [14.0, 0.0325, 35.8, 52.0, 0.065, 8.2]    // 南侧走廊与核心服务区 (WC / 会議室 / 廊下)
  ],

  // Layer 2: Low solid utility / jig strips along column line (h=0.29)
  [
    [25.2, 0.145, -19.8, 1.8, 0.29, 4.6],
    [25.2, 0.145, -8.8, 1.8, 0.29, 11.2],
    [25.2, 0.145, 2.8, 1.8, 0.29, 7.5],
    [25.2, 0.145, 17.8, 1.8, 0.29, 16.0]
  ],

  // Layer 3: CR booth & mechanical pads (h=0.12)
  [
    [-4.0, 0.06, -12.0, 4.4, 0.12, 4.4],
    [-38.0, 0.06, -32.5, 8.0, 0.12, 8.0]
  ],

  // Layer 4: Continuous main logistics corridors (h=0.048)
  [
    [1.1, 0.024, -4.0, 3.6, 0.048, 68.0],   // North-south central aisle west of PL bay
    [2.0, 0.024, 5.2, 86.0, 0.048, 2.8],    // East-west main logistics corridor
    [0, 0.024, 29.0, 86.0, 0.048, 3.0],     // South perimeter main corridor
    [47.6, 0.024, 11.1, 3.4, 0.048, 5.2]    // East skybridge floor toward Bldg 1
  ],

  // Layer 5: Elevator shafts & staircases (h=0.12)
  [
    [-21.8, 0.06, 25.4, 11.2, 0.12, 6.2],   // Freight elevator ELV3 shaft
    [-14.2, 0.06, 25.4, 3.0, 0.12, 6.2],    // AD / EPS shaft
    [-43.0, 0.06, -36.5, 4.8, 0.12, 6.0],   // NW Staircase 5
    [-17.0, 0.06, -36.5, 5.2, 0.12, 6.0],   // North Staircase 4 + Emergency ELV
    [-19.5, 0.06, 35.8, 5.6, 0.12, 6.8],    // South-West Staircase 1
    [28.5, 0.06, 35.8, 6.4, 0.12, 6.8]      // South-East Passenger ELV & Staircase 6
  ]
];

export const CONTEXT_AREA_ANCHORS_3F: ContextAreaAnchor[] = [
  // Primary functional areas adjacent to the 16 PL units (visible in default 3F view)
  { id: '3f-al-out', x: -16.6, z: 0.2, nameZh: 'A/L OUT', nameJa: 'A/L OUT' },
  { id: '3f-al-in', x: -9.8, z: -2.4, nameZh: 'A/L IN', nameJa: 'A/L IN' },
  { id: '3f-logistics', x: -3.2, z: 0.2, nameZh: '制造物流', nameJa: '製造物流' },
  { id: '3f-temp-stock', x: -10.4, z: -16.8, nameZh: '临时存放区', nameJa: '仮STOCKエリア' },
  { id: '3f-kit-storage', x: -15.4, z: 11.4, nameZh: 'KIT品临时存放区', nameJa: 'KIT品 一時保管' },
  { id: '3f-unpack', x: -5.4, z: 11.4, nameZh: '最终开箱区', nameJa: '最終開梱エリア' },
  { id: '3f-elv-staging', x: -11.8, z: 19.6, nameZh: '电梯前临时存放区', nameJa: 'ELV前 一時保管' },
  { id: '3f-jig', x: 12.4, z: 17.8, nameZh: '治具', nameJa: '治具' },

  // Full-floor architectural background wing labels (visible when zoomed out)
  { id: '3f-warehouse-1', x: -33.5, z: -10.5, nameZh: '仓库 1', nameJa: '倉庫 1' },
  { id: '3f-warehouse-1a', x: -33.5, z: 21.5, nameZh: '仓库 1A', nameJa: '倉庫 1A' },
  { id: '3f-mech-north', x: -33.5, z: -32.5, nameZh: '机械室', nameJa: '機械室' },
  { id: '3f-east-zone-b', x: 36.4, z: -5.0, nameZh: '东侧制造区', nameJa: '製造エリア（東）' },
  { id: '3f-south-core', x: 14.0, z: 35.8, nameZh: '会议室 / 核心走廊', nameJa: '会議室・コア廊下' }
];

interface RowSpec3F {
  codes: readonly [string, string, string, string];
  z: number;
  depth: number;
  equipmentType: BoothSpatial['equipmentType'];
}

// 4 rows x 4 columns = 16 Phase I 3F operational units (exact drawing order & proportional depths:
// 12.60㎡ -> 4.6m, 16.80㎡ -> 6.2m, 12.60㎡ -> 4.6m, 20.40㎡ -> 7.5m; back-to-back Row 2 & Row 3)
const PL_ROWS_3F: readonly RowSpec3F[] = [
  { codes: ['SE1', 'SE1-2', 'SE1-3', 'SE1-4'], z: -19.8, depth: 4.6, equipmentType: 'CABINET' },
  { codes: ['SE2', 'SE2-2', 'SE2-3', 'SE2-4'], z: -11.5, depth: 6.2, equipmentType: 'CABINET' },
  { codes: ['SE3', 'SE3-2', 'SE3-3', 'SE3-4'], z: -5.9, depth: 4.6, equipmentType: 'BENCH' },
  { codes: ['SE9', 'SE9-2', 'SE9-3', 'SE9-4'], z: 2.8, depth: 7.5, equipmentType: 'TEST_RACK' }
];

const PL_COL_XS_3F = [5.8, 10.25, 14.7, 19.15] as const;
const PL_CELL_WIDTH_3F = 4.2;

const DEMO_MES_STATION_CODES_3F: Record<string, string> = {
  'INT-3F-SE1': 'HC3-3-SE01',
  'INT-3F-SE2': 'HC3-3-SE02',
  'INT-3F-SE3-2': 'HC3-3-SE32',
  'INT-3F-SE9-4': 'HC3-3-SE94'
};

export function buildFloor3FBooths(): BoothSpatial[] {
  const booths: BoothSpatial[] = [];
  let seq = 1;

  for (const row of PL_ROWS_3F) {
    row.codes.forEach((code, colIdx) => {
      const boothId = `INT-3F-${code}`;
      booths.push({
        boothId,
        floorId: '3-3F',
        physicalCellKey: `PHY-3F-${String(seq++).padStart(3, '0')}`,
        rawMark: code,
        zoneId: ZONE_3F_PL_ID,
        mesStationCode: DEMO_MES_STATION_CODES_3F[boothId],
        displayCode: code,
        displayCodeBasis: 'DRAWING',
        nameZh: `3F · PL装配区 · ${code}`,
        nameJa: `3F · PL組立エリア · ${code}`,
        position: [PL_COL_XS_3F[colIdx], 0, row.z],
        size: [PL_CELL_WIDTH_3F, BOOTH_FRAME_HEIGHT, row.depth],
        defaultProcessZh: 'PL装配',
        defaultProcessJa: 'PL組立',
        equipmentType: row.equipmentType
      });
    });
  }

  return booths;
}

export function buildFloor3FZones(booths3F: BoothSpatial[]): ZoneInfo[] {
  const members = booths3F.filter(b => b.zoneId === ZONE_3F_PL_ID);
  const minX = Math.min(...members.map(m => m.position[0] - m.size[0] / 2));
  const maxX = Math.max(...members.map(m => m.position[0] + m.size[0] / 2));
  const minZ = Math.min(...members.map(m => m.position[2] - m.size[2] / 2));
  const maxZ = Math.max(...members.map(m => m.position[2] + m.size[2] / 2));

  return [
    {
      zoneId: ZONE_3F_PL_ID,
      floorId: '3-3F',
      nameZh: '3F · PL装配区',
      nameJa: '3F · PL組立エリア',
      isBackground: false,
      isRegionOnly: false,
      identifiableUnitCount: members.length,
      bounds: {
        x: (minX + maxX) / 2,
        z: (minZ + maxZ) / 2,
        width: maxX - minX,
        depth: maxZ - minZ
      }
    }
  ];
}

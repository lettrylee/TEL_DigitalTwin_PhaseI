import blueCellsRaw from './blueCells.json';
import architectureRaw from './architecture.json';
import { BoothSpatial, FloorCodeBasis, ZoneInfo } from '../domain/types';

// Coordinates in the embedded 2460 x 2210 bitmap plan
export const PLAN_WIDTH_PX = 2460;
export const PLAN_DEPTH_PX = 2210;
export const PLAN_UNIT = 0.04;
export const FLOOR_WIDTH = PLAN_WIDTH_PX * PLAN_UNIT;   // 98.4
export const FLOOR_DEPTH = PLAN_DEPTH_PX * PLAN_UNIT;   // 88.4
export const BOOTH_FRAME_HEIGHT = 2.4;                  // Uniform booth frame height across floor

export const worldX = (pixel: number): number => (pixel - 1230) * PLAN_UNIT;
export const worldZ = (pixel: number): number => (pixel - 1105) * PLAN_UNIT;

export type ArchBox = [number, number, number, number, number, number]; // [x, y, z, w, h, d]

// 6 architecture layers matching Codex PlanGeometry.tsx; stairs (0.12) stay clearly below walls (1.8)
export const ARCH_LAYER_HEIGHTS = [1.8, 0.065, 0.29, 0.12, 0.048, 0.12] as const;

export const ARCHITECTURE_LAYERS: ArchBox[][] = (architectureRaw as number[][][]).map((layer, layerIdx) => {
  const h = ARCH_LAYER_HEIGHTS[layerIdx] ?? 0.1;
  return layer.map(([left, top, width, depth]) => [
    worldX(left + width / 2),
    h / 2,
    worldZ(top + depth / 2),
    width * PLAN_UNIT,
    h,
    depth * PLAN_UNIT
  ]);
});

export interface ContextAreaAnchor {
  id: string;
  x: number;
  z: number;
  nameZh: string;
  nameJa: string;
}

// Background area label anchors on the PDF bitmap (reused from Codex floorPlan.ts)
export const CONTEXT_AREA_ANCHORS: ContextAreaAnchor[] = [
  { id: 'office', x: worldX(790), z: worldZ(1790), nameZh: '办公室', nameJa: '事務所' },
  { id: 'lounge', x: worldX(305), z: worldZ(1890), nameZh: '休息室', nameJa: '休憩室' },
  { id: 'wash', x: worldX(2050), z: worldZ(1370), nameZh: '清洗区', nameJa: '洗浄エリア' },
  { id: 'packing', x: worldX(452), z: worldZ(963), nameZh: '拆解与包装区', nameJa: '分解・梱包エリア' },
  { id: 'evaluation', x: worldX(2060), z: worldZ(160), nameZh: '技术评估区', nameJa: '技術評価エリア' },
  { id: 'staging', x: worldX(1660), z: worldZ(1318), nameZh: '备料暂存／换载具区', nameJa: '配膳一時保管・台車載せ替えエリア' },
  { id: 'rack', x: worldX(310), z: worldZ(1500), nameZh: 'P-RACK 存放区', nameJa: 'P-RACK保管エリア' },
  { id: 'attach', x: worldX(578), z: worldZ(1460), nameZh: '附件作业区', nameJa: 'アタッチメント作業エリア' }
];

interface RawCell {
  rawIndex: number;
  mark: string;
  left: number;
  top: number;
  widthPx: number;
  depthPx: number;
  x: number;
  z: number;
  w: number;
  d: number;
}

function parseRawCells(): RawCell[] {
  return (blueCellsRaw as [string, number, number, number, number][]).map(([mark, left, top, widthPx, depthPx], rawIndex) => ({
    rawIndex,
    mark: String(mark),
    left: Number(left),
    top: Number(top),
    widthPx: Number(widthPx),
    depthPx: Number(depthPx),
    x: worldX(Number(left) + Number(widthPx) / 2),
    z: worldZ(Number(top) + Number(depthPx) / 2),
    w: Number(widthPx) * PLAN_UNIT,
    d: Number(depthPx) * PLAN_UNIT
  }));
}

function chooseEquipmentType(mark: string, w: number, d: number): BoothSpatial['equipmentType'] {
  if (Math.min(w, d) < 1.8) return 'BENCH';
  if (['LINEOUT', 'CU', 'CS', 'TC', 'CU1'].includes(mark) || mark.startsWith('SD1') || mark.startsWith('SD2')) return 'TEST_RACK';
  if (['CELL', 'EU', 'ATTACH', 'EU1', 'LID1'].includes(mark)) return 'BENCH';
  if (mark === 'TOOL' || mark === 'Stock' || mark === 'CONTROL') return 'BENCH';
  return 'CABINET';
}

export interface RightWingSdZoneRule {
  zoneId: 'Z-R-OS' | 'Z-R-LID' | 'Z-R-EU' | 'Z-R-GS' | 'Z-R-GU' | 'Z-R-CU';
  shortLabel: 'OS' | 'LID' | 'EU' | 'GS' | 'GU' | 'CU';
  nameZh: string;
  nameJa: string;
  procZh: string;
  procJa: string;
  sdCodes: readonly string[];
  /** Optional mapping notes for cross-boundary cells */
  notes?: string;
}

/**
 * Authoritative right-wing 3D spatial mapping (confirmed by overlaying legacy process blocks with current 23 SD cells).
 * - Cross-boundary note: SD5-2 and SD3-2 span LID / EU and are provisionally assigned to LID by maximum overlap area.
 * - Excluded 4 SD cells (retained at original positions/IDs under Z-R-SD, excluded from the 6 zone totals):
 *   SD9-4 (former MAIN10), SD7 (former CONTROL), SD2 (mainly former TOOL), SD9-2 (former TOOL / TC).
 */
export const RIGHT_WING_SD_ZONE_RULES: readonly RightWingSdZoneRule[] = [
  {
    zoneId: 'Z-R-OS',
    shortLabel: 'OS',
    nameZh: '2F · OS工序',
    nameJa: '2F · OS工程',
    procZh: 'OS工序（SD）',
    procJa: 'OS工程（SD）',
    sdCodes: ['SD7-2', 'SD8', 'SD8-2']
  },
  {
    zoneId: 'Z-R-LID',
    shortLabel: 'LID',
    nameZh: '2F · LID工序',
    nameJa: '2F · LID工程',
    procZh: 'LID工序',
    procJa: 'LID工程',
    sdCodes: ['SD5', 'SD5-2', 'SD3', 'SD3-2'],
    notes: 'SD5-2、SD3-2 横跨 LID/EU，按最大重叠面积暂归 LID'
  },
  {
    zoneId: 'Z-R-EU',
    shortLabel: 'EU',
    nameZh: '2F · EU工序',
    nameJa: '2F · EU工程',
    procZh: 'EU工序（SD）',
    procJa: 'EU工程（SD）',
    sdCodes: ['SD6', 'SD4']
  },
  {
    zoneId: 'Z-R-GS',
    shortLabel: 'GS',
    nameZh: '2F · GS工序',
    nameJa: '2F · GS工程',
    procZh: 'GS工序（SD）',
    procJa: 'GS工程（SD）',
    sdCodes: ['SD6-2', 'SD4-2']
  },
  {
    zoneId: 'Z-R-GU',
    shortLabel: 'GU',
    nameZh: '2F · GU工序',
    nameJa: '2F · GU工程',
    procZh: 'GU工序',
    procJa: 'GU工程',
    sdCodes: ['SD9-3', 'SD2-3', 'SD2-2']
  },
  {
    zoneId: 'Z-R-CU',
    shortLabel: 'CU',
    nameZh: '2F · CU工序',
    nameJa: '2F · CU工程',
    procZh: 'CU工序（SD）',
    procJa: 'CU工程（SD）',
    sdCodes: ['SD9', 'SD1', 'SD1-2', 'SD1-3', 'SD1-4']
  }
] as const;

export const RIGHT_WING_UNGROUPED_SD_NOTES: Readonly<Record<string, string>> = {
  'SD9-4': '位于原 MAIN10',
  'SD7': '位于原 CONTROL',
  'SD2': '主要位于原 TOOL',
  'SD9-2': '横跨原 TOOL / TC'
};

const RIGHT_WING_SD_CODE_TO_ZONE_ID: ReadonlyMap<string, RightWingSdZoneRule['zoneId']> = new Map(
  RIGHT_WING_SD_ZONE_RULES.flatMap(rule => rule.sdCodes.map(code => [code, rule.zoneId] as const))
);

const ZONE_META: Record<string, { nameZh: string; nameJa: string; procZh: string; procJa: string }> = {
  'Z-ADJ1': { nameZh: '2F · 调试区①', nameJa: '2F · 調整エリア①', procZh: '调试①', procJa: '調整①' },
  'Z-LO': { nameZh: '2F · 装配区 LineOut', nameJa: '2F · 組立エリア LineOut', procZh: 'LineOut 检出', procJa: 'LineOut 検収' },
  'Z-ASM': { nameZh: '2F · 装配区', nameJa: '2F · 組立エリア', procZh: '系统装配', procJa: 'システム組立' },
  'Z-CELL2': { nameZh: '2F · CELL装配区②', nameJa: '2F · セル組立エリア②', procZh: 'CELL装配', procJa: 'セル組立' },
  'Z-OS': { nameZh: '2F · 装配区 · OS工序', nameJa: '2F · 組立エリア · OS工程', procZh: 'OS工序', procJa: 'OS工程' },
  'Z-GS': { nameZh: '2F · 装配区 · GS工序', nameJa: '2F · 組立エリア · GS工程', procZh: 'GS工序', procJa: 'GS工程' },
  'Z-EU': { nameZh: '2F · 装配区 · EU工序', nameJa: '2F · 組立エリア · EU工程', procZh: 'EU工序', procJa: 'EU工程' },
  'Z-CU': { nameZh: '2F · 装配区 · CU工序', nameJa: '2F · 組立エリア · CU工程', procZh: 'CU工序', procJa: 'CU工程' },
  'Z-CS': { nameZh: '2F · 装配区 · CS工序', nameJa: '2F · 組立エリア · CS工程', procZh: 'CS工序', procJa: 'CS工程' },
  'Z-ATT-N': { nameZh: '2F · 附件作业区（北）', nameJa: '2F · アタッチメント作業（北）', procZh: '附件作业', procJa: 'アタッチメント作業' },
  'Z-ATT-S': { nameZh: '2F · 附件作业区（南）', nameJa: '2F · アタッチメント作業（南）', procZh: '附件作业', procJa: 'アタッチメント作業' },
  'Z-R-ASM': { nameZh: '2F · MAIN装配区', nameJa: '2F · MAIN組立エリア', procZh: 'MAIN装配', procJa: 'MAIN組立' },
  'Z-R-OS': { nameZh: '2F · OS工序', nameJa: '2F · OS工程', procZh: 'OS工序（SD）', procJa: 'OS工程（SD）' },
  'Z-R-LID': { nameZh: '2F · LID工序', nameJa: '2F · LID工程', procZh: 'LID工序', procJa: 'LID工程' },
  'Z-R-EU': { nameZh: '2F · EU工序', nameJa: '2F · EU工程', procZh: 'EU工序（SD）', procJa: 'EU工程（SD）' },
  'Z-R-GS': { nameZh: '2F · GS工序', nameJa: '2F · GS工程', procZh: 'GS工序（SD）', procJa: 'GS工程（SD）' },
  'Z-R-GU': { nameZh: '2F · GU工序', nameJa: '2F · GU工程', procZh: 'GU工序', procJa: 'GU工程' },
  'Z-R-CU': { nameZh: '2F · CU工序', nameJa: '2F · CU工程', procZh: 'CU工序（SD）', procJa: 'CU工程（SD）' },
  'Z-R-SD': { nameZh: '2F · 其他SD单元', nameJa: '2F · その他SDユニット', procZh: '其他SD', procJa: 'その他SD' },
  'Z-R-TC': { nameZh: '2F · 辅助区', nameJa: '2F · 補助エリア', procZh: '辅助区', procJa: '補助エリア' }
};

const DEMO_MES_STATION_CODES: Record<string, string> = {
  'INT-ADJ1-01': 'HC3-2-ADJ01',
  'INT-ADJ1-05': 'HC3-2-ADJ05',
  'INT-LO-01': 'HC3-2-LO01',
  'INT-ASM-08': 'HC3-2-ASM08',
  'INT-OS-01': 'HC3-2-OS01',
  'INT-CU-01': 'HC3-2-CU01'
};

export function buildFloorBooths(): BoothSpatial[] {
  const raw = parseRawCells();

  // Group cells by logical blueprint mark and sort deterministically (top, then left)
  const byKey = new Map<string, RawCell[]>();
  for (const cell of raw) {
    const groupKey =
      cell.mark.startsWith('MAIN') || cell.mark === 'AAA'
        ? 'MAIN'
        : cell.mark.startsWith('SD')
        ? 'RW_SD'
        : ['TOOL', 'Stock'].includes(cell.mark)
        ? `RW:${cell.mark}`
        : cell.mark;
    const list = byKey.get(groupKey) || [];
    list.push(cell);
    byKey.set(groupKey, list);
  }
  for (const list of byKey.values()) {
    list.sort((a, b) => a.top - b.top || a.left - b.left);
  }

  const booths: BoothSpatial[] = [];
  let phySeq = 1;
  const nextPhyKey = () => `PHY-${String(phySeq++).padStart(3, '0')}`;

  const pushGroup = (
    groupKey: string,
    zoneId: string,
    makeBoothId: (idx: number, cell: RawCell) => string,
    opts?: {
      isRegionOnly?: boolean;
      regionBoothId?: string;
      isNonBusinessBlue?: boolean;
      customName?: (idx: number, cell: RawCell) => { zh: string; ja: string };
    }
  ) => {
    const list = byKey.get(groupKey) || [];
    const meta = ZONE_META[zoneId];
    list.forEach((cell, idx) => {
      const num = String(idx + 1).padStart(2, '0');
      const names = opts?.customName
        ? opts.customName(idx, cell)
        : {
            zh: `${meta.nameZh} · 单元 ${num}`,
            ja: `${meta.nameJa} · ユニット ${num}`
          };
      const boothId = makeBoothId(idx, cell);
      booths.push({
        boothId,
        physicalCellKey: nextPhyKey(),
        rawMark: cell.mark,
        zoneId,
        regionBoothId: opts?.regionBoothId,
        isNonBusinessBlue: opts?.isNonBusinessBlue,
        mesStationCode: DEMO_MES_STATION_CODES[boothId],
        isRegionOnly: opts?.isRegionOnly,
        nameZh: names.zh,
        nameJa: names.ja,
        position: [cell.x, 0, cell.z],
        size: [cell.w, BOOTH_FRAME_HEIGHT, cell.d],
        defaultProcessZh: meta.procZh,
        defaultProcessJa: meta.procJa,
        equipmentType: chooseEquipmentType(cell.mark, cell.w, cell.d)
      });
    });
  };

  // 1. 调试区① (24) -> INT-ADJ1-01 .. INT-ADJ1-24
  pushGroup('ADJUST', 'Z-ADJ1', idx => `INT-ADJ1-${String(idx + 1).padStart(2, '0')}`);

  // 2. 装配区 LineOut (1) -> INT-LO-01
  pushGroup('LINEOUT', 'Z-LO', () => 'INT-LO-01', {
    customName: () => ({ zh: '装配区 LineOut', ja: '組立エリア LineOut' })
  });

  // 3. 装配区 (20 merged A-series cells: A45..A11) -> preserves INT-ASM-01 (A45) and INT-ASM-08 (A43)
  const makeMergedAssyBoothId = (idx: number) => {
    if (idx === 2) return 'INT-ASM-08'; // A43 (merged INT-ASM-03 + INT-ASM-08)
    if (idx === 7) return 'INT-ASM-03'; // A33
    return `INT-ASM-${String(idx + 1).padStart(2, '0')}`;
  };
  pushGroup('ASSY', 'Z-ASM', idx => makeMergedAssyBoothId(idx), {
    customName: idx => {
      const code = `A${4 - Math.floor(idx / 5)}${5 - (idx % 5)}`;
      return {
        zh: `装配区 · ${code}`,
        ja: `組立エリア · ${code}`
      };
    }
  });

  // 4. CELL 装配区② (4) -> INT-CELL2-01 .. INT-CELL2-04
  pushGroup('CELL', 'Z-CELL2', idx => `INT-CELL2-${String(idx + 1).padStart(2, '0')}`);

  // 5. OS / GS / EU (4 each) & CU / CS (3 each)
  pushGroup('OS', 'Z-OS', idx => `INT-OS-${String(idx + 1).padStart(2, '0')}`);
  pushGroup('GS', 'Z-GS', idx => `INT-GS-${String(idx + 1).padStart(2, '0')}`);
  pushGroup('EU', 'Z-EU', idx => `INT-EU-${String(idx + 1).padStart(2, '0')}`);
  pushGroup('CU', 'Z-CU', idx => `INT-CU-${String(idx + 1).padStart(2, '0')}`);
  pushGroup('CS', 'Z-CS', idx => `INT-CS-${String(idx + 1).padStart(2, '0')}`);

  // 6. 附件作业区 (2) -> Phase I background-only spatial context (excluded from Phase I business scope)
  const attachCells = byKey.get('ATTACH') || [];
  if (attachCells[0]) {
    const c = attachCells[0];
    booths.push({
      boothId: 'INT-ATT-N',
      physicalCellKey: nextPhyKey(),
      rawMark: c.mark,
      zoneId: 'Z-ATT-N',
      isRegionOnly: true,
      nameZh: '附件作业区（中通道北）',
      nameJa: 'アタッチメント作業エリア（北）',
      position: [c.x, 0, c.z],
      size: [c.w, BOOTH_FRAME_HEIGHT, c.d],
      defaultProcessZh: ZONE_META['Z-ATT-N'].procZh,
      defaultProcessJa: ZONE_META['Z-ATT-N'].procJa,
      equipmentType: 'BENCH'
    });
  }
  if (attachCells[1]) {
    const c = attachCells[1];
    booths.push({
      boothId: 'INT-ATT-S',
      physicalCellKey: nextPhyKey(),
      rawMark: c.mark,
      zoneId: 'Z-ATT-S',
      isRegionOnly: true,
      nameZh: '附件作业区（办公区北）',
      nameJa: 'アタッチメント作業エリア（南）',
      position: [c.x, 0, c.z],
      size: [c.w, BOOTH_FRAME_HEIGHT, c.d],
      defaultProcessZh: ZONE_META['Z-ATT-S'].procZh,
      defaultProcessJa: ZONE_META['Z-ATT-S'].procJa,
      equipmentType: 'MULTI_BAY'
    });
  }

  // 7. MAIN装配区 (AA1..AA9 + AAA = 10 independent operational units)
  pushGroup(
    'MAIN',
    'Z-R-ASM',
    (_idx, cell) =>
      cell.mark === 'AAA'
        ? 'INT-MAIN-10'
        : `INT-MAIN-${String(Number(cell.mark.replace('MAIN', ''))).padStart(2, '0')}`,
    {
      customName: (_idx, cell) => {
        const label = cell.mark === 'AAA' ? 'AAA' : `AA${cell.mark.replace('MAIN', '')}`;
        return {
          zh: `2F · MAIN装配区 · ${label}`,
          ja: `2F · MAIN組立エリア · ${label}`
        };
      }
    }
  );

  // 8. 右翼红框 SD 系列作业区 (23 cells: 19 mapped into 6 zones OS/LID/EU/GS/GU/CU + 4 retained in Z-R-SD)
  const rwSdCells = byKey.get('RW_SD') || [];
  rwSdCells.forEach(cell => {
    const mappedZoneId = RIGHT_WING_SD_CODE_TO_ZONE_ID.get(cell.mark) ?? 'Z-R-SD';
    const meta = ZONE_META[mappedZoneId];
    const boothId = `INT-RW-${cell.mark}`;
    booths.push({
      boothId,
      physicalCellKey: nextPhyKey(),
      rawMark: cell.mark,
      zoneId: mappedZoneId,
      regionBoothId: mappedZoneId === 'Z-R-SD' ? 'INT-R-SD' : undefined,
      mesStationCode: DEMO_MES_STATION_CODES[boothId],
      nameZh: `${meta.nameZh} · ${cell.mark}`,
      nameJa: `${meta.nameJa} · ${cell.mark}`,
      position: [cell.x, 0, cell.z],
      size: [cell.w, BOOTH_FRAME_HEIGHT, cell.d],
      defaultProcessZh: meta.procZh,
      defaultProcessJa: meta.procJa,
      equipmentType: chooseEquipmentType(cell.mark, cell.w, cell.d)
    });
  });

  // 9. 右翼蓝色范围内的非业务辅助图块 (TOOL 1 + Stock 1 = 2)
  const auxLabels: Record<string, { zh: string; ja: string }> = {
    TOOL: { zh: '工装（蓝色范围辅助图形）', ja: '治具（青色エリア内補助）' },
    Stock: { zh: '存放区 Stock（蓝色范围辅助图形）', ja: 'Stock（青色エリア内補助）' }
  };
  for (const mark of ['TOOL', 'Stock']) {
    pushGroup(`RW:${mark}`, 'Z-R-TC', idx => `INT-RW-${mark.toUpperCase()}-${String(idx + 1).padStart(2, '0')}`, {
      isNonBusinessBlue: true,
      customName: idx => ({
        zh: `${auxLabels[mark].zh} #${idx + 1}`,
        ja: `${auxLabels[mark].ja} #${idx + 1}`
      })
    });
  }

  assignFloorDisplayCodes(booths);
  booths.forEach(b => {
    b.floorId = '3-2F';
  });
  return booths;
}

/**
 * Assign deterministic floor display position codes by blueprint orientation & physical coordinates
 * (north-to-south z ascending, west-to-east x ascending), independent of array order or camera angle.
 */
function assignFloorDisplayCodes(booths: BoothSpatial[]): void {
  const setCode = (b: BoothSpatial, code: string, basis: FloorCodeBasis) => {
    b.displayCode = code;
    b.displayCodeBasis = basis;
  };

  const sortByNorthSouthWestEast = (a: BoothSpatial, b: BoothSpatial) =>
    Math.abs(a.position[2] - b.position[2]) > 0.3
      ? a.position[2] - b.position[2]
      : a.position[0] - b.position[0];

  // 1. Right-wing MAIN1..MAIN9 -> AA1..AA9; AAA -> AAA; SD* -> SD*
  for (const b of booths) {
    const mainMatch = /^MAIN([1-9])$/.exec(b.rawMark);
    if (mainMatch) {
      setCode(b, `AA${mainMatch[1]}`, 'DRAWING');
    } else if (b.rawMark === 'AAA') {
      setCode(b, 'AAA', 'DRAWING');
    } else if (b.rawMark.startsWith('SD') && !b.isNonBusinessBlue) {
      setCode(b, b.rawMark, 'DRAWING');
    }
  }

  // 2. Left CAR Adjustment (Z-ADJ1, 24 cells): group by actual Z rows, NOT blind 4x6 slicing
  const adjCells = booths.filter(b => b.zoneId === 'Z-ADJ1').sort(sortByNorthSouthWestEast);
  const adjRows: BoothSpatial[][] = [];
  for (const cell of adjCells) {
    const lastRow = adjRows[adjRows.length - 1];
    if (lastRow && Math.abs(cell.position[2] - lastRow[0].position[2]) <= 1.0) {
      lastRow.push(cell);
    } else {
      adjRows.push([cell]);
    }
  }
  const adjRowCodes: string[][] = [
    ['I85', 'I84', 'I83', 'I82', 'I81', 'I80'],
    ['I75', 'I74', 'I73', 'I72', 'I71', 'I70'],
    ['I65', 'I64', 'I63', 'I62', 'I61', 'I60'],
    ['I55', 'I54', 'I53', 'I52'],
    ['I91'],
    ['I92']
  ];
  adjRows.forEach((row, rIdx) => {
    row.sort((a, b) => a.position[0] - b.position[0]);
    const codes = adjRowCodes[rIdx] || [];
    row.forEach((b, cIdx) => {
      if (codes[cIdx]) {
        setCode(b, codes[cIdx], 'DRAWING');
      } else {
        setCode(b, `TMP-ADJ-${String(rIdx * 6 + cIdx + 1).padStart(2, '0')}`, 'TEMPORARY');
      }
    });
  });

  // 3. Central ASSY (20 merged cells): 4 logical A-rows (A4x..A1x, N->S) x 5 cols (x5..x1, W->E).
  const assy = booths.filter(b => b.zoneId === 'Z-ASM').sort((a, b) => a.position[2] - b.position[2]);
  for (let rowIdx = 0; rowIdx < 4; rowIdx++) {
    const rowSlice = assy
      .slice(rowIdx * 5, (rowIdx + 1) * 5)
      .sort((a, b) => a.position[0] - b.position[0]);
    const aRowNum = 4 - rowIdx; // 4, 3, 2, 1
    rowSlice.forEach((b, colIdx) => {
      const colNum = 5 - colIdx; // 5, 4, 3, 2, 1
      setCode(b, `A${aRowNum}${colNum}`, 'DRAWING');
    });
  }

  // 4. Lower assembly SE8..SE4 columns (OS, GS, EU, CU, CS)
  const seMap: Array<[string, string]> = [
    ['Z-OS', 'SE8'],
    ['Z-GS', 'SE7'],
    ['Z-EU', 'SE6'],
    ['Z-CU', 'SE5'],
    ['Z-CS', 'SE4']
  ];
  for (const [zoneId, prefix] of seMap) {
    const col = booths.filter(b => b.zoneId === zoneId).sort(sortByNorthSouthWestEast);
    col.forEach((b, idx) => {
      setCode(b, idx === 0 ? prefix : `${prefix}-${idx + 1}`, 'DRAWING');
    });
  }

  // 5. Temporary codes for remaining operational zones without confirmed drawing codes
  const tmpSeqGroups: Array<[string, string]> = [
    ['Z-CELL2', 'TMP-CELL'],
    ['Z-LO', 'TMP-LO']
  ];
  for (const [zoneId, prefix] of tmpSeqGroups) {
    const group = booths
      .filter(b => b.zoneId === zoneId && !b.isNonBusinessBlue)
      .sort(sortByNorthSouthWestEast);
    group.forEach((b, idx) => {
      setCode(b, `${prefix}-${String(idx + 1).padStart(2, '0')}`, 'TEMPORARY');
    });
  }

  // Note: Z-ATT-N / Z-ATT-S are background-only spatial context zones (no operational floor codes)
}

export const PHASE1_BACKGROUND_ZONE_IDS = new Set<string>(['Z-ATT-N', 'Z-ATT-S']);

export function buildFloorZones(booths: BoothSpatial[]): ZoneInfo[] {
  const zoneOrder = [
    'Z-ADJ1', 'Z-LO', 'Z-ASM', 'Z-CELL2',
    'Z-OS', 'Z-GS', 'Z-EU', 'Z-CU', 'Z-CS',
    'Z-ATT-N', 'Z-ATT-S', 'Z-R-ASM',
    'Z-R-OS', 'Z-R-LID', 'Z-R-EU', 'Z-R-GS', 'Z-R-GU', 'Z-R-CU',
    'Z-R-SD', 'Z-R-TC'
  ];

  return zoneOrder.map(zoneId => {
    const members = booths.filter(b => b.zoneId === zoneId);
    const meta = ZONE_META[zoneId];
    const minX = Math.min(...members.map(m => m.position[0] - m.size[0] / 2));
    const maxX = Math.max(...members.map(m => m.position[0] + m.size[0] / 2));
    const minZ = Math.min(...members.map(m => m.position[2] - m.size[2] / 2));
    const maxZ = Math.max(...members.map(m => m.position[2] + m.size[2] / 2));
    const isBackground = PHASE1_BACKGROUND_ZONE_IDS.has(zoneId);

    return {
      zoneId,
      floorId: '3-2F',
      nameZh: meta.nameZh,
      nameJa: meta.nameJa,
      isBackground,
      isRegionOnly: isBackground || zoneId === 'Z-R-TC',
      identifiableUnitCount: isBackground ? 0 : members.length,
      bounds: {
        x: (minX + maxX) / 2,
        z: (minZ + maxZ) / 2,
        width: maxX - minX,
        depth: maxZ - minZ
      }
    };
  });
}

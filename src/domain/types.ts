/**
 * D01 - D15 Data Field Whitelist and Domain Types
 * Strict adherence to Phase I specification (no Phase II / Reserve KPIs)
 */

export type TaskStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'INTERRUPTED' | 'COMPLETED' | 'CANCELLED';
export type BoothDisplayStatus = 'IDLE' | 'WORKING' | 'WAITING' | 'EXCEPTION' | 'MISSING_DATA';
export type IncidentCategory = 'SHORTAGE' | 'DEFECT' | 'OTHER';
export type IncidentStatus = 'OPEN' | 'PROCESSING' | 'RESOLVED' | 'CLOSED' | 'CANCELLED';
export type SkillMatchStatus = 'MEETS_REQUIREMENTS' | 'GAP_DETECTED' | 'DATA_PENDING';
export type FloorCodeBasis = 'DRAWING' | 'DRAWING_WITH_SUFFIX' | 'TEMPORARY';
export type FloorId = '3-2F' | '3-3F';

/** D01: 空间对象定义 */
export interface ZoneInfo {
  zoneId: string;
  floorId?: FloorId;
  nameZh: string;
  nameJa: string;
  isBackground: boolean;
  isRegionOnly?: boolean;
  identifiableUnitCount: number;
  bounds: { x: number; z: number; width: number; depth: number };
}

export interface BoothSpatial {
  boothId: string;           // Stable internal/business spatial ID (e.g. INT-ADJ1-01, INT-3F-SE1)
  floorId?: FloorId;         // Floor ownership ('3-2F' | '3-3F', defaults to '3-2F')
  physicalCellKey: string;   // Stable physical blueprint cell key (PHY-001 ..)
  rawMark: string;           // Raw mark from blueprint (e.g. ADJUST, ASSY, SE1)
  zoneId: string;
  regionBoothId?: string;    // Region-level business ID when records bind at region granularity (e.g. INT-R-ASM)
  isNonBusinessBlue?: boolean; // True for TOOL / CONTROL / Stock inside blue area
  mesStationCode?: string;   // Optional MES HC3-2 station code from T_LAYOUT_DISP_A/B
  displayCode?: string;      // Floor display position code (e.g. AA1, A45-a, SE8, TMP-ADJ-01)
  displayCodeBasis?: FloorCodeBasis; // Provenance of displayCode
  nameZh: string;
  nameJa: string;
  isRegionOnly?: boolean; // True when drawing only has region name, no individual unit IDs
  position: [number, number, number];
  size: [number, number, number];
  defaultProcessZh: string;
  defaultProcessJa: string;
  equipmentType?: 'BENCH' | 'CABINET' | 'TEST_RACK' | 'MULTI_BAY';
}

export interface NonBlueSpace {
  spaceId: string;
  nameZh: string;
  nameJa: string;
  category: 'TOOLING' | 'EVALUATION' | 'DISASSEMBLY' | 'CONTROL' | 'CLEANING' | 'OFFICE' | 'REST' | 'STORAGE' | 'UTILITY';
  position: [number, number, number];
  size: [number, number, number];
  color: string;
  noteZh?: string;
  noteJa?: string;
}

/** D02: 订单与作业任务 */
export interface ProductionTask {
  taskId: string;
  orderId: string;
  productModelZh: string; // e.g. "演示装置A", "デモ装置A"
  productModelJa: string;
  processId?: string;
  processZh: string;
  processJa: string;
  wbsCode?: string;
  serialNo?: string;
  isDemoSeed?: boolean;
  boothId: string;
  plannedStart: string;   // ISO 8601 Asia/Tokyo
  plannedEnd: string;
  actualStart?: string;
  actualEnd?: string;
  status: TaskStatus;
  isCancelled?: boolean;
  planVersion: string;
  updatedAt: string;
}

/** D03: 实际作业工数记录 */
export interface LaborRecord {
  recordId: string;
  taskId: string;
  workerId: string;
  workDate: string;
  actualHours: number;    // 人时 (person-hours)
  role: 'PRIMARY' | 'SUPPORT';
  isCancelled?: boolean;
}

/** D04: 计划与标准人工工数基准 */
export interface LaborBenchmark {
  taskId: string;
  processZh: string;
  plannedLaborHours: number;   // 计划人工工数
  standardLaborHours: number;  // 标准人工工数
  unit: 'person-hours';
}

/** D05: 资源作业与稼动区间 */
export interface ResourceActivity {
  resourceId: string;   // boothId
  date: string;
  standardAvailableMinutes: number; // e.g. 480 min
  activeIntervals: [number, number][]; // [startMin, endMin]
}

/** D06: 实际停止等待事件 */
export interface InterruptionEvent {
  interruptionId: string;
  taskId: string;
  boothId: string;
  start: string;
  recovery?: string;
  durationMinutes: number;
  reasonZh: string;
  reasonJa: string;
  isOngoing: boolean;
  associatedIncidentId?: string;
}

/** D07: 统一有效异常索引 */
export interface UnifiedIncident {
  incidentId: string;
  mesIncidentId?: string;
  qvicsIncidentId?: string;
  boothId: string;
  taskId?: string;
  processId?: string;
  processZh?: string;
  processJa?: string;
  category: IncidentCategory;
  summaryZh: string;
  summaryJa: string;
  occurrenceTime: string;
  status: IncidentStatus;
  mesAlertActive?: boolean;
  responsibleDeptZh: string;
  responsibleDeptJa: string;
  isCancelled?: boolean;
  updatedAt: string;
}

export interface DownstreamProcessLink {
  processId: string;
  processZh: string;
  processJa: string;
  isDemo?: boolean;
}

/** D08: Q-vics（经 EDOS）不具合明细 */
export interface DefectDetail {
  incidentId: string;
  qvicsId: string;
  processId?: string;
  processZh?: string;
  processJa?: string;
  mesAlertActive?: boolean;
  mesInitialActionAt?: string;
  mesInitialActionNoteZh?: string;
  mesInitialActionNoteJa?: string;
  affectedDownstreamProcesses?: DownstreamProcessLink[];
  phenomenonZh: string;
  phenomenonJa: string;
  existingReasonZh: string;
  existingReasonJa: string;
  handlingActionZh: string;
  handlingActionJa: string;
  responsiblePerson: string;
  responsibleDeptZh: string;
  responsibleDeptJa: string;
  occurredAt: string;
  acceptedAt?: string;
  processingStartedAt?: string;
  completedAt?: string;
  closedAt?: string;
  recoveryConditionZh?: string;
  recoveryConditionJa?: string;
  status: IncidentStatus;
}

/** D09 & D10: 缺料事实与到货详情 */
export interface ShortageDetail {
  incidentId: string;
  materialCode: string;
  materialNameZh: string;
  materialNameJa: string;
  shortageQuantity: number;
  unit: string;
  demandDate: string;
  occurredAt: string;
  resolvedAt?: string;
  status: IncidentStatus;
  responsibleDeptZh: string;
  responsibleDeptJa: string;
  // D10 到货追踪明细
  expectedArrival?: string;
  promisedArrival?: string;
  actualArrival?: string;
  fieldArrivalStatus: 'NOT_ARRIVED' | 'IN_TRANSIT' | 'ARRIVED_NOT_STAGED' | 'STAGED';
  isInterruptedWork: boolean;
  associatedDownstreamTasks?: string[];
}

/** D11: 人员技能档案 */
export interface SkillItem {
  skillCode: string;
  skillNameZh: string;
  skillNameJa: string;
  level: number;      // 0 - 5
  evaluatedAt: string;
}

export interface QualificationItem {
  certCode: string;
  certNameZh: string;
  certNameJa: string;
  validUntil: string; // ISO Date
  isValid: boolean;
}

export interface WorkerProfile {
  workerId: string;
  nameZh: string;
  nameJa: string;
  orgZh: string;
  orgJa: string;
  roleZh: string;
  roleJa: string;
  avatarSeed: string;
  skills: SkillItem[];
  qualifications: QualificationItem[];
  hasMissingProfile?: boolean; // 待补数据
  updatedAt: string;
}

/** D12: 任务所需技能与资格条件 */
export interface TaskSkillRequirement {
  taskId: string;
  processZh: string;
  isDemoSeed?: boolean;
  requiredSkills: {
    skillCode: string;
    skillNameZh: string;
    skillNameJa: string;
    minimumLevel: number;
  }[];
  requiredCertCodes: string[];
}

/** D13: 人员分配关系 */
export interface TaskAssignment {
  assignmentId: string;
  workerId: string;
  taskId: string;
  boothId: string;
  startTime: string;
  endTime?: string;
  role: 'PRIMARY' | 'SUPPORT';
}

/** D14: 逐项技能比对诊断结果 (K13b) */
export interface SkillComparisonRow {
  skillCode: string;
  skillNameZh: string;
  skillNameJa: string;
  requiredLevel: number;
  actualLevel: number | null; // null 表示资料缺失
  isMet: boolean;
  gapReasonZh: string;
  gapReasonJa: string;
}

export interface CertComparisonRow {
  certCode: string;
  certNameZh: string;
  certNameJa: string;
  isRequired: boolean;
  hasCert: boolean;
  validUntil?: string;
  isValid: boolean;
  gapReasonZh: string;
  gapReasonJa: string;
}

export interface WorkerDiagnosisResult {
  workerId: string;
  taskId: string;
  overallStatus: SkillMatchStatus;
  skillRows: SkillComparisonRow[];
  certRows: CertComparisonRow[];
  summaryZh: string;
  summaryJa: string;
  isDemoRule: boolean;
  ruleVersion: string;
}

/** D15: 数据快照封装契约 */
export interface DataSnapshot {
  snapshotTimeJst: string;
  layerId: string;
  layerNameZh: string;
  layerNameJa: string;
  zones: ZoneInfo[];
  booths: BoothSpatial[];
  nonBlueSpaces: NonBlueSpace[];
  tasks: ProductionTask[];
  laborRecords: LaborRecord[];
  laborBenchmarks: LaborBenchmark[];
  resourceActivities: ResourceActivity[];
  interruptions: InterruptionEvent[];
  incidents: UnifiedIncident[];
  defects: DefectDetail[];
  shortages: ShortageDetail[];
  workers: WorkerProfile[];
  taskRequirements: TaskSkillRequirement[];
  assignments: TaskAssignment[];
}

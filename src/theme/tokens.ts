/**
 * Unified Dual-Theme Semantic Color & Material Tokens (Light / Dark)
 * TEL Visual Identity System (VIS v4.0) + Dual-Theme Adaptation Standard:
 * - Working / Active / Selected  -> Blue (TEL Cyan family)
 * - Exception / Waiting / Gap    -> Orange
 * - Completed / Normal / Met     -> Green (TEL Green family)
 * - Other / Idle / Pending       -> Neutral Gray / White / Charcoal
 */

export type ThemeMode = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'tel_gemini_theme';

export interface SemanticThemeTokens {
  ui: {
    pageBg: string;
    surfaceBg: string;
    elevatedBg: string;
    subtleBg: string;
    inputBg: string;
    floatingBg: string;
    hoverBg: string;
    border: string;
    borderStrong: string;
    borderSubtle: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
    textPlaceholder: string;
    textOnAccent: string;
    working: string;
    workingText: string;
    workingBg: string;
    workingBorder: string;
    completed: string;
    completedText: string;
    completedBg: string;
    completedBorder: string;
    exception: string;
    exceptionText: string;
    exceptionBg: string;
    exceptionBorder: string;
    neutral: string;
    neutralText: string;
    neutralBg: string;
    focusRing: string;
    cardShadow: string;
    floatingShadow: string;
  };
  chart: {
    axisLine: string;
    gridLine: string;
    labelText: string;
    mutedText: string;
    tooltipBg: string;
    tooltipBorder: string;
    tooltipText: string;
    trackBg: string;
    working: string;
    completed: string;
    exception: string;
    neutral: string;
  };
  scene: {
    canvasBg: string;
    fogColor: string;
    floorBase: string;
    floorGrid: string;
    floorGridStrength: number;
    floorVignetteMin: number;
    zonePad: string;
    zonePadOpacity: number;
    corridor: string;
    corridorOpacity: number;
    wall: string;
    wallCap: string;
    midWall: string;
    southWall: string;
    nonBlueTall: string;
    nonBlueLow: string;
    nonBlueOpacityTall: number;
    nonBlueOpacityLow: number;
    archWall: string;
    archRoom: string;
    archTools: string;
    archEval: string;
    archAisle: string;
    archStair: string;
    archPad: string;
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
    mainLightColor: string;
    mainLightIntensity: number;
    rimLightColor: string;
    rimLightIntensity: number;
    equipBodyInScope: string;
    equipBodyOutScope: string;
    equipAccentInScope: string;
    equipAccentOutScope: string;
    equipTrim: string;
    equipScreenOutScope: string;
    workerSuit: string;
    workerSuitMissing: string;
    workerBoots: string;
    workerVisor: string;
    workerRingOpacity: number;
    boothBlending: 'normal' | 'additive';
    boothColors: {
      working: string;
      completed: string;
      exception: string;
      idle: string;
    };
    boothIntensityScale: number;
    boothEdgeOpacityMin: number;
  };
}

export const THEME_TOKENS: Record<ThemeMode, SemanticThemeTokens> = {
  light: {
    ui: {
      pageBg: '#F3F5F8',
      surfaceBg: '#FFFFFF',
      elevatedBg: '#FFFFFF',
      subtleBg: '#EAEFF5',
      inputBg: '#FFFFFF',
      floatingBg: 'rgba(255, 255, 255, 0.94)',
      hoverBg: '#E2E8F0',
      border: '#CBD5E1',
      borderStrong: '#94A3B8',
      borderSubtle: '#E2E8F0',
      textPrimary: '#1E293B',
      textSecondary: '#475569',
      textMuted: '#64748B',
      textPlaceholder: '#94A3B8',
      textOnAccent: '#FFFFFF',
      working: '#0088C6',
      workingText: '#0074AD',
      workingBg: 'rgba(0, 136, 198, 0.12)',
      workingBorder: 'rgba(0, 136, 198, 0.45)',
      completed: '#52A016',
      completedText: '#3F820D',
      completedBg: 'rgba(82, 160, 22, 0.12)',
      completedBorder: 'rgba(82, 160, 22, 0.45)',
      exception: '#E06000',
      exceptionText: '#C25100',
      exceptionBg: 'rgba(224, 96, 0, 0.12)',
      exceptionBorder: 'rgba(224, 96, 0, 0.45)',
      neutral: '#64748B',
      neutralText: '#475569',
      neutralBg: 'rgba(100, 116, 139, 0.12)',
      focusRing: 'rgba(0, 136, 198, 0.35)',
      cardShadow: '0 2px 8px rgba(15, 23, 42, 0.06)',
      floatingShadow: '0 12px 32px rgba(15, 23, 42, 0.16), 0 0 16px rgba(0, 136, 198, 0.14)',
    },
    chart: {
      axisLine: '#94A3B8',
      gridLine: '#CBD5E1',
      labelText: '#334155',
      mutedText: '#64748B',
      tooltipBg: '#FFFFFF',
      tooltipBorder: '#CBD5E1',
      tooltipText: '#1E293B',
      trackBg: '#E2E8F0',
      working: '#0088C6',
      completed: '#52A016',
      exception: '#E06000',
      neutral: '#64748B',
    },
    scene: {
      canvasBg: '#E8ECF1',
      fogColor: '#E8ECF1',
      floorBase: '#F4F6F9',
      floorGrid: '#D5DCE4',
      floorGridStrength: 0.30,
      floorVignetteMin: 0.97,
      zonePad: '#EFF1F4',
      zonePadOpacity: 0.35,
      corridor: '#EFF1F4',
      corridorOpacity: 0.42,
      wall: '#DCE2EA',
      wallCap: '#94A3B8',
      midWall: '#D4DCE6',
      southWall: '#94A3B8',
      nonBlueTall: '#CBD5E1',
      nonBlueLow: '#B8C2CF',
      nonBlueOpacityTall: 0.72,
      nonBlueOpacityLow: 0.62,
      archWall: '#DCE2EA',
      archRoom: '#F0F1F3',
      archTools: '#DCE6D5',
      archEval: '#DCE6D5',
      archAisle: '#EFF0F2',
      archStair: '#94A3B8',
      archPad: '#ECEEF1',
      hemiSky: '#FFFFFF',
      hemiGround: '#CBD5E1',
      hemiIntensity: 1.05,
      mainLightColor: '#FFFDF9',
      mainLightIntensity: 1.15,
      rimLightColor: '#93C5FD',
      rimLightIntensity: 0.35,
      equipBodyInScope: '#FFFFFF',
      equipBodyOutScope: '#CBD5E1',
      equipAccentInScope: '#CBD5E1',
      equipAccentOutScope: '#94A3B8',
      equipTrim: '#475569',
      equipScreenOutScope: '#94A3B8',
      workerSuit: '#FFFFFF',
      workerSuitMissing: '#94A3B8',
      workerBoots: '#64748B',
      workerVisor: '#334155',
      workerRingOpacity: 0.8,
      boothBlending: 'normal',
      boothColors: {
        working: '#0088C6',
        completed: '#52A016',
        exception: '#E06000',
        idle: '#8A8D93',
      },
      boothIntensityScale: 0.55,
      boothEdgeOpacityMin: 0.75,
    },
  },
  dark: {
    ui: {
      pageBg: '#2D2D2D',
      surfaceBg: '#222222',
      elevatedBg: '#2A2E37',
      subtleBg: '#1D232E',
      inputBg: '#2D2D2D',
      floatingBg: 'rgba(29, 36, 48, 0.92)',
      hoverBg: 'rgba(83, 86, 90, 0.4)',
      border: '#53565A',
      borderStrong: '#6E7278',
      borderSubtle: 'rgba(83, 86, 90, 0.6)',
      textPrimary: '#FFFFFF',
      textSecondary: '#D9D9D6',
      textMuted: '#A7A8AA',
      textPlaceholder: '#8C8E91',
      textOnAccent: '#FFFFFF',
      working: '#00A9E0',
      workingText: '#00A9E0',
      workingBg: 'rgba(0, 169, 224, 0.16)',
      workingBorder: 'rgba(0, 169, 224, 0.5)',
      completed: '#78BE20',
      completedText: '#78BE20',
      completedBg: 'rgba(120, 190, 32, 0.16)',
      completedBorder: 'rgba(120, 190, 32, 0.5)',
      exception: '#FF7A1A',
      exceptionText: '#FF8F3F',
      exceptionBg: 'rgba(255, 122, 26, 0.16)',
      exceptionBorder: 'rgba(255, 122, 26, 0.5)',
      neutral: '#A7A8AA',
      neutralText: '#D9D9D6',
      neutralBg: 'rgba(167, 168, 170, 0.15)',
      focusRing: 'rgba(0, 169, 224, 0.4)',
      cardShadow: '0 4px 16px rgba(0, 0, 0, 0.25)',
      floatingShadow: '0 12px 32px rgba(0, 0, 0, 0.55), 0 0 18px rgba(0, 169, 224, 0.22)',
    },
    chart: {
      axisLine: '#53565A',
      gridLine: '#53565A',
      labelText: '#D9D9D6',
      mutedText: '#A7A8AA',
      tooltipBg: '#222222',
      tooltipBorder: '#53565A',
      tooltipText: '#FFFFFF',
      trackBg: '#2D2D2D',
      working: '#00A9E0',
      completed: '#78BE20',
      exception: '#FF7A1A',
      neutral: '#A7A8AA',
    },
    scene: {
      canvasBg: '#141922',
      fogColor: '#141922',
      floorBase: '#181E28',
      floorGrid: '#00A9E0',
      floorGridStrength: 1.0,
      floorVignetteMin: 0.25,
      zonePad: '#25362D',
      zonePadOpacity: 0.32,
      corridor: '#2D4A3E',
      corridorOpacity: 0.35,
      wall: '#DCE0E6',
      wallCap: '#EEF1F5',
      midWall: '#C8CED6',
      southWall: '#8A929E',
      nonBlueTall: '#B6BCC4',
      nonBlueLow: '#7D8490',
      nonBlueOpacityTall: 0.55,
      nonBlueOpacityLow: 0.45,
      archWall: '#DCE0E6',
      archRoom: '#252C38',
      archTools: '#2E3F34',
      archEval: '#2E3F34',
      archAisle: '#25362D',
      archStair: '#7A8594',
      archPad: '#1D2736',
      hemiSky: '#E6EEF8',
      hemiGround: '#1C222D',
      hemiIntensity: 0.85,
      mainLightColor: '#FFFFFF',
      mainLightIntensity: 1.35,
      rimLightColor: '#00A9E0',
      rimLightIntensity: 0.45,
      equipBodyInScope: '#DFE1E5',
      equipBodyOutScope: '#4A4E54',
      equipAccentInScope: '#B8BEC7',
      equipAccentOutScope: '#3C4045',
      equipTrim: '#252A33',
      equipScreenOutScope: '#4A5568',
      workerSuit: '#ECEEEF',
      workerSuitMissing: '#9FA4AC',
      workerBoots: '#D0D4DA',
      workerVisor: '#1F2937',
      workerRingOpacity: 0.45,
      boothBlending: 'additive',
      boothColors: {
        working: '#00A9E0',
        completed: '#78BE20',
        exception: '#FF7A1A',
        idle: '#8C8E91',
      },
      boothIntensityScale: 1.0,
      boothEdgeOpacityMin: 0.32,
    },
  },
};

export const TEL_COLORS = {
  telCyan: '#00A9E0',
  telGreen: '#78BE20',
  telOrange: '#FF7A1A',
  telYellow: '#FF7A1A', // Alias kept for compatibility, mapped to semantic Orange
  telBlack: '#2D2D2D',
  telGray1: '#53565A',
  telGray2: '#A7A8AA',
  telGray3: '#D9D9D6',
  white: '#FFFFFF',
} as const;

export function getStatusColor(status: string, theme: ThemeMode = 'light'): string {
  const palette = THEME_TOKENS[theme].ui;
  switch (status) {
    case 'IN_PROGRESS':
    case 'WORKING':
      return palette.working;
    case 'INTERRUPTED':
    case 'WAITING':
    case 'EXCEPTION':
    case 'OPEN':
    case 'PROCESSING':
    case 'GAP_DETECTED':
      return palette.exception;
    case 'COMPLETED':
    case 'RESOLVED':
    case 'CLOSED':
    case 'MEETS_REQUIREMENTS':
      return palette.completed;
    default:
      return palette.neutral;
  }
}

export function getStatusTextColor(status: string, theme: ThemeMode = 'light'): string {
  const palette = THEME_TOKENS[theme].ui;
  switch (status) {
    case 'IN_PROGRESS':
    case 'WORKING':
      return palette.workingText;
    case 'INTERRUPTED':
    case 'WAITING':
    case 'EXCEPTION':
    case 'OPEN':
    case 'PROCESSING':
    case 'GAP_DETECTED':
      return palette.exceptionText;
    case 'COMPLETED':
    case 'RESOLVED':
    case 'CLOSED':
    case 'MEETS_REQUIREMENTS':
      return palette.completedText;
    default:
      return palette.neutralText;
  }
}

export const STATUS_COLORS: Record<string, string> = {
  NOT_STARTED: TEL_COLORS.telGray2,
  IN_PROGRESS: TEL_COLORS.telCyan,
  INTERRUPTED: TEL_COLORS.telOrange,
  COMPLETED: TEL_COLORS.telGreen,
  CANCELLED: TEL_COLORS.telGray1,

  // Booth Presentation States
  IDLE: TEL_COLORS.telGray2,
  WORKING: TEL_COLORS.telCyan,
  WAITING: TEL_COLORS.telOrange,
  EXCEPTION: TEL_COLORS.telOrange,
  MISSING_DATA: TEL_COLORS.telGray2,

  // Incident Statuses
  OPEN: TEL_COLORS.telOrange,
  PROCESSING: TEL_COLORS.telOrange,
  RESOLVED: TEL_COLORS.telGreen,
  CLOSED: TEL_COLORS.telGreen,

  // Skill Diagnostic States
  MEETS_REQUIREMENTS: TEL_COLORS.telGreen,
  GAP_DETECTED: TEL_COLORS.telOrange,
  DATA_PENDING: TEL_COLORS.telGray2,
};

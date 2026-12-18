import { DataSnapshot } from '../domain/types';
import { INITIAL_SNAPSHOT } from './fixtures';

export interface AuthSession {
  username: string;
  token: string;
  expiresAt: string;
}

export interface AuthProvider {
  login: (account: string, pass: string) => Promise<AuthSession>;
  logout: () => Promise<void>;
  getSession: () => AuthSession | null;
}

export interface DataProvider {
  getSnapshot: () => Promise<DataSnapshot>;
}

export type AnalysisTargetKpi =
  | 'K01'
  | 'K02'
  | 'K03'
  | 'K04'
  | 'K06'
  | 'K08'
  | 'K09'
  | 'K13b'
  | 'TASK'
  | 'BOOTH'
  | 'INCIDENT'
  | 'INTERRUPTION';

export interface AnalysisScopeSummaryItem {
  label: string;
  value: string;
}

export interface AnalysisEvidenceItem {
  id: string;
  label: string;
  kind?: 'TASK' | 'BOOTH' | 'WORKER' | 'INTERRUPTION' | 'INCIDENT';
  taskId?: string;
}

export interface AnalysisStructuredSections {
  currentSituation: string;
  basis: string;
  toCheck?: string;
}

export interface AnalysisRequest {
  objectId: string;     // e.g. 'INT-ASM-08', 'TASK-ASM-008', 'W04', 'Z-ADJ1'
  scope: string;
  targetKpi: AnalysisTargetKpi;
  lang: 'zh-CN' | 'ja-JP';
  snapshotTimeJst?: string;
  evidenceIds?: string[];
  evidenceItems?: AnalysisEvidenceItem[];
  scopeSummary?: AnalysisScopeSummaryItem[];
  structuredSections?: AnalysisStructuredSections;
  summaryContext?: string;
}

export interface AnalysisResponse {
  summary: string;
  evidenceIds: string[];
  evidenceItems?: AnalysisEvidenceItem[];
  scopeSummary?: AnalysisScopeSummaryItem[];
  structuredSections?: AnalysisStructuredSections;
  ruleVersion: string;
  isDemoExplanation: boolean;
  timestamp: string;
}

export interface AnalysisProvider {
  generateExplanation: (req: AnalysisRequest) => Promise<AnalysisResponse>;
}

// Mock Implementations

export const mockAuthProvider: AuthProvider = {
  login: async (account, pass) => {
    // Prototype check: demo / TELdemo2026!
    if (account === 'demo' && pass === 'TELdemo2026!') {
      const session: AuthSession = {
        username: 'TEL-Operator',
        token: 'mock-session-token-20261127',
        expiresAt: new Date(Date.now() + 8 * 3600 * 1000).toISOString()
      };
      sessionStorage.setItem('tel_session', JSON.stringify(session));
      return session;
    }
    throw new Error('INVALID_CREDENTIALS');
  },
  logout: async () => {
    sessionStorage.removeItem('tel_session');
  },
  getSession: () => {
    const raw = sessionStorage.getItem('tel_session');
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
};

export const mockDataProvider: DataProvider = {
  getSnapshot: async () => {
    // Fixed snapshot
    return JSON.parse(JSON.stringify(INITIAL_SNAPSHOT));
  }
};

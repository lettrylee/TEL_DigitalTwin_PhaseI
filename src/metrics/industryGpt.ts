import { AnalysisEvidenceItem, AnalysisProvider, AnalysisRequest, AnalysisResponse } from '../data/providers';

let analysisCallCount = 0;
let lastAnalysisRequest: AnalysisRequest | null = null;

function syncWindowCounter() {
  if (typeof window !== 'undefined') {
    (window as unknown as Record<string, unknown>).__TEL_AI_CALL_COUNT__ = analysisCallCount;
  }
}

export function getAnalysisCallCount(): number {
  return analysisCallCount;
}

export function resetAnalysisCallCount(): void {
  analysisCallCount = 0;
  lastAnalysisRequest = null;
  syncWindowCounter();
}

export function getLastAnalysisRequest(): AnalysisRequest | null {
  return lastAnalysisRequest;
}

const KPI_LABEL_ZH: Record<AnalysisRequest['targetKpi'], string> = {
  K01: '本日应执行任务完成率',
  K02: '工期偏差',
  K03: '工数偏差',
  K04: '作业区稼动率',
  K06: '作业中断与等待',
  K08: '有效异常件数',
  K09: '异常处理历时',
  K13b: '人员技能与资格核查',
  TASK: '任务详情',
  BOOTH: '工作单元详情',
  INCIDENT: '异常事件详情',
  INTERRUPTION: '停工等待记录'
};

const KPI_LABEL_JA: Record<AnalysisRequest['targetKpi'], string> = {
  K01: '本日タスク完了率',
  K02: '所要時間差異',
  K03: '工数差異',
  K04: '作業エリア稼働率',
  K06: '作業中断・待機',
  K08: '有効異常件数',
  K09: '異常対応時間',
  K13b: '作業者スキル・資格照合',
  TASK: 'タスク詳細',
  BOOTH: '作業ユニット詳細',
  INCIDENT: '異常詳細',
  INTERRUPTION: '待機記録詳細'
};

export const mockAnalysisProvider: AnalysisProvider = {
  generateExplanation: async (req: AnalysisRequest): Promise<AnalysisResponse> => {
    analysisCallCount += 1;
    lastAnalysisRequest = req;
    syncWindowCounter();

    const isJa = req.lang === 'ja-JP';
    const ts = req.snapshotTimeJst || '';
    const dedupIds = (req.evidenceIds && req.evidenceIds.length > 0)
      ? Array.from(new Set(req.evidenceIds))
      : [req.objectId];

    const evidenceItems: AnalysisEvidenceItem[] =
      req.evidenceItems && req.evidenceItems.length > 0
        ? Array.from(new Map(req.evidenceItems.map(item => [item.id, item])).values())
        : dedupIds.map(id => ({ id, label: id }));

    const label = isJa ? KPI_LABEL_JA[req.targetKpi] : KPI_LABEL_ZH[req.targetKpi];

    if (req.structuredSections) {
      return {
        summary: req.summaryContext || req.structuredSections.currentSituation,
        evidenceIds: evidenceItems.map(i => i.id),
        evidenceItems,
        scopeSummary: req.scopeSummary,
        structuredSections: req.structuredSections,
        ruleVersion: 'PHASE1_RULES_v1.0',
        isDemoExplanation: false,
        timestamp: ts
      };
    }

    if (req.summaryContext) {
      return {
        summary: req.summaryContext,
        evidenceIds: evidenceItems.map(i => i.id),
        evidenceItems,
        scopeSummary: req.scopeSummary,
        structuredSections: {
          currentSituation: req.summaryContext,
          basis: isJa
            ? `対象「${label}」の有効レコード ${evidenceItems.length} 件に基づき算出。`
            : `基于「${label}」当前范围内的 ${evidenceItems.length} 条有效记录核算。`
        },
        ruleVersion: 'PHASE1_RULES_v1.0',
        isDemoExplanation: false,
        timestamp: ts
      };
    }

    const fallback = isJa
      ? `${label}（対象：${req.objectId}）。有効レコード ${evidenceItems.length} 件に基づき集計結果を確認しました。`
      : `${label}（对象：${req.objectId}）。已基于当前范围内的 ${evidenceItems.length} 条有效记录完成核查。`;

    return {
      summary: fallback,
      evidenceIds: evidenceItems.map(i => i.id),
      evidenceItems,
      scopeSummary: req.scopeSummary,
      structuredSections: {
        currentSituation: fallback,
        basis: isJa ? `引用レコード数：${evidenceItems.length} 件` : `纳入核查记录数：${evidenceItems.length} 条`
      },
      ruleVersion: 'PHASE1_RULES_v1.0',
      isDemoExplanation: false,
      timestamp: ts
    };
  }
};

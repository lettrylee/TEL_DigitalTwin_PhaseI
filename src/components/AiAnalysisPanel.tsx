import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import {
  AnalysisEvidenceItem,
  AnalysisProvider,
  AnalysisResponse,
  AnalysisScopeSummaryItem,
  AnalysisStructuredSections,
  AnalysisTargetKpi
} from '../data/providers';
import { mockAnalysisProvider } from '../metrics/industryGpt';
import { Sparkles, RotateCcw, AlertCircle, ChevronDown, ChevronUp } from 'lucide-react';

interface AiAnalysisPanelProps {
  targetKpi: AnalysisTargetKpi;
  objectId: string;
  scopeKey: string;
  snapshotTimeJst: string;
  evidenceIds: string[];
  evidenceItems?: AnalysisEvidenceItem[];
  scopeSummary?: AnalysisScopeSummaryItem[];
  structuredSections?: AnalysisStructuredSections;
  summaryContext?: string;
  descriptionZh?: string;
  descriptionJa?: string;
  provider?: AnalysisProvider;
  compact?: boolean;
  onSelectEvidence?: (item: AnalysisEvidenceItem) => void;
}

/**
 * Unified manual-trigger IndustryGPT analysis panel.
 * - Strictly manual trigger: ONLY invokes provider when user clicks "开始分析 / 重新分析 / 重试".
 * - Context changes (targetKpi, objectId, scopeKey, snapshotTimeJst, lang) clear previous result
 *   and invalidate any in-flight stale request so old responses can never overwrite new context.
 * - Pagination/sorting changes are NOT part of scopeKey, so paging/sorting never invalidates results.
 */
export const AiAnalysisPanel: React.FC<AiAnalysisPanelProps> = ({
  targetKpi,
  objectId,
  scopeKey,
  snapshotTimeJst,
  evidenceIds,
  evidenceItems,
  scopeSummary,
  structuredSections,
  summaryContext,
  descriptionZh,
  descriptionJa,
  provider = mockAnalysisProvider,
  compact = false,
  onSelectEvidence
}) => {
  const { lang, t } = useI18n();
  const isJa = lang === 'ja-JP';

  const contextKey = `${targetKpi}::${objectId}::${scopeKey}::${snapshotTimeJst}::${lang}`;
  const activeContextRef = useRef(contextKey);
  const requestSeqRef = useRef(0);

  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showAllEvidence, setShowAllEvidence] = useState(false);

  // Immediately clear/isolate previous result whenever analysis scope/context changes
  useEffect(() => {
    activeContextRef.current = contextKey;
    requestSeqRef.current += 1;
    setResult(null);
    setLoading(false);
    setErrorMsg(null);
    setShowAllEvidence(false);
  }, [contextKey]);

  const handleAnalyze = async () => {
    if (loading) return;
    const reqContext = contextKey;
    const reqSeq = ++requestSeqRef.current;
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await provider.generateExplanation({
        objectId,
        scope: scopeKey,
        targetKpi,
        lang,
        snapshotTimeJst,
        evidenceIds,
        evidenceItems,
        scopeSummary,
        structuredSections,
        summaryContext
      });
      if (activeContextRef.current !== reqContext || requestSeqRef.current !== reqSeq) {
        return;
      }
      setResult(res);
    } catch (err) {
      if (activeContextRef.current !== reqContext || requestSeqRef.current !== reqSeq) {
        return;
      }
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(
        msg === 'TIMEOUT'
          ? (isJa ? '分析リクエストがタイムアウトしました。再試行してください。' : '分析请求超时，请点击重试。')
          : (isJa ? '分析サービスに接続できませんでした。再試行してください。' : '分析服务暂不可用，请点击重试。')
      );
    } finally {
      if (activeContextRef.current === reqContext && requestSeqRef.current === reqSeq) {
        setLoading(false);
      }
    }
  };

  const buttonLabel = loading
    ? (isJa ? '分析中...' : '分析中...')
    : errorMsg
    ? (isJa ? '再試行' : '重试')
    : result
    ? (isJa ? '再分析' : '重新分析')
    : (isJa ? '分析開始' : '开始分析');

  const allItems: AnalysisEvidenceItem[] = result?.evidenceItems?.length
    ? result.evidenceItems
    : (result?.evidenceIds ?? []).map(id => ({ id, label: id }));
  const visibleItems = showAllEvidence ? allItems : allItems.slice(0, 8);
  const hiddenCount = Math.max(0, allItems.length - visibleItems.length);

  return (
    <div
      data-testid="ai-analysis-panel"
      className={`rounded border border-[var(--border-default)] bg-[var(--bg-page)] ${compact ? 'p-3' : 'p-3.5'} space-y-2.5`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center space-x-2 text-sm font-bold text-[var(--accent-working-text)]">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{t('industryGptTitle')}</span>
        </div>
        <button
          type="button"
          data-testid="ai-analysis-trigger"
          onClick={handleAnalyze}
          disabled={loading}
          className="inline-flex min-h-[34px] items-center justify-center gap-1.5 whitespace-nowrap rounded bg-[var(--accent-working)] px-3.5 py-1 text-sm font-semibold text-[var(--text-on-accent)] hover:opacity-90 disabled:opacity-60 transition-opacity"
        >
          {(result || errorMsg) && !loading && <RotateCcw className="h-3.5 w-3.5" />}
          <span>{buttonLabel}</span>
        </button>
      </div>

      {/* Scope Summary preview (always reflects exact current target & scope) */}
      {scopeSummary && scopeSummary.length > 0 && (
        <div
          data-testid="ai-scope-summary"
          className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
        >
          {scopeSummary.map((item, idx) => (
            <div key={idx} className="flex items-baseline justify-between gap-2 min-w-0">
              <span className="text-[var(--text-muted)] shrink-0">{item.label}</span>
              <span className="font-mono font-semibold text-[var(--text-primary)] truncate" title={item.value}>
                {item.value}
              </span>
            </div>
          ))}
        </div>
      )}

      {!result && !errorMsg && (
        <div className="text-xs text-[var(--text-muted)]">
          {isJa
            ? (descriptionJa || '「分析開始」をクリックすると、現在の対象範囲と確定レコードに基づき分析します。')
            : (descriptionZh || '点击「开始分析」后，基于当前统计范围与实际纳入计算的记录生成分析结果。')}
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 rounded border border-[var(--accent-exception-border)] bg-[var(--accent-exception-bg)] px-3 py-2 text-xs text-[var(--accent-exception-text)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {result && (
        <div
          data-testid="ai-analysis-result"
          className="rounded border border-[var(--border-subtle)] border-l-2 border-l-[var(--accent-working)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--text-secondary)] leading-relaxed space-y-2.5"
        >
          {result.structuredSections ? (
            <div className="space-y-2">
              <div>
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  {isJa ? '現在の状況' : '当前情况'}
                </div>
                <div className="mt-0.5 text-sm text-[var(--text-secondary)]">
                  {result.structuredSections.currentSituation}
                </div>
              </div>
              <div>
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  {isJa ? '判断根拠' : '判断依据'}
                </div>
                <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  {result.structuredSections.basis}
                </div>
              </div>
              {result.structuredSections.toCheck && (
                <div>
                  <div className="text-xs font-bold text-[var(--accent-working-text)]">
                    {isJa ? '確認推奨項目' : '需要核查的内容'}
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {result.structuredSections.toCheck}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div>{result.summary}</div>
          )}

          {/* Clickable Evidence Records with full expand support */}
          <div className="border-t border-[var(--border-subtle)] pt-2 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span className="font-semibold">
                {isJa ? `関連業務レコード (${allItems.length} 件)` : `关联业务记录（共 ${allItems.length} 条）`}
              </span>
              {allItems.length > 8 && (
                <button
                  type="button"
                  data-testid="ai-evidence-toggle"
                  onClick={() => setShowAllEvidence(prev => !prev)}
                  className="inline-flex items-center gap-0.5 font-semibold text-[var(--accent-working-text)] hover:underline"
                >
                  {showAllEvidence ? (
                    <>
                      <span>{isJa ? '折りたたむ' : '收起'}</span>
                      <ChevronUp className="h-3.5 w-3.5" />
                    </>
                  ) : (
                    <>
                      <span>{isJa ? `すべて表示 (+${hiddenCount})` : `展开全部（+${hiddenCount}）`}</span>
                      <ChevronDown className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {visibleItems.map(item =>
                onSelectEvidence && item.kind ? (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectEvidence(item)}
                    className="rounded border border-[var(--accent-working-border)] bg-[var(--accent-working-bg)] px-2 py-0.5 text-xs font-medium text-[var(--accent-working-text)] hover:underline transition-colors"
                  >
                    {item.label}
                  </button>
                ) : (
                  <span
                    key={item.id}
                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-0.5 text-xs font-mono text-[var(--text-secondary)]"
                  >
                    {item.label}
                  </span>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

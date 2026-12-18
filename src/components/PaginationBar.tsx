import React from 'react';
import { useI18n } from '../i18n';
import { SelectField } from './SelectField';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export const DEFAULT_PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

export interface PaginatedSlice<T> {
  items: T[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
  startIndex: number; // 1-based (0 when empty)
  endIndex: number;   // 1-based (0 when empty)
}

export function paginateItems<T>(
  allItems: readonly T[],
  requestedPage: number,
  pageSize: number
): PaginatedSlice<T> {
  const safeSize = Math.max(1, pageSize);
  const totalItems = allItems.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const currentPage = Math.min(Math.max(1, requestedPage), totalPages);
  if (totalItems === 0) {
    return {
      items: [],
      totalItems: 0,
      totalPages: 1,
      currentPage: 1,
      startIndex: 0,
      endIndex: 0
    };
  }
  const offset = (currentPage - 1) * safeSize;
  const items = allItems.slice(offset, offset + safeSize);
  return {
    items,
    totalItems,
    totalPages,
    currentPage,
    startIndex: offset + 1,
    endIndex: offset + items.length
  };
}

export function buildPageTokens(currentPage: number, totalPages: number): Array<number | 'ELLIPSIS'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ELLIPSIS'> = [1];
  const left = Math.max(2, currentPage - 1);
  const right = Math.min(totalPages - 1, currentPage + 1);
  if (left > 2) pages.push('ELLIPSIS');
  for (let p = left; p <= right; p++) pages.push(p);
  if (right < totalPages - 1) pages.push('ELLIPSIS');
  pages.push(totalPages);
  return pages;
}

export interface PaginationBarProps {
  totalItems: number;
  currentPage: number;
  pageSize: number;
  pageSizeOptions?: readonly number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  totalItems,
  currentPage,
  pageSize,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  onPageChange,
  onPageSizeChange
}) => {
  const { lang } = useI18n();
  const isJa = lang === 'ja-JP';

  const safeSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startItem = totalItems === 0 ? 0 : (safePage - 1) * safeSize + 1;
  const endItem = totalItems === 0 ? 0 : Math.min(totalItems, safePage * safeSize);

  const isFirst = safePage <= 1;
  const isLast = safePage >= totalPages;
  const pageTokens = buildPageTokens(safePage, totalPages);

  return (
    <div
      data-testid="pagination-bar"
      className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-default)] bg-[var(--bg-subtle)] px-4 py-3 text-sm select-none"
    >
      {/* Left: Total count & page size selector */}
      <div className="flex flex-wrap items-center gap-3 whitespace-nowrap">
        <span data-testid="pagination-total" className="text-sm font-medium text-[var(--text-secondary)] whitespace-nowrap">
          {isJa ? (
            <>
              全 <strong className="font-mono font-bold text-[var(--text-primary)]">{totalItems}</strong> 件
              {totalItems > 0 && (
                <span className="ml-2 text-[var(--text-muted)]">
                  （{startItem}–{endItem} 件目）
                </span>
              )}
            </>
          ) : (
            <>
              共 <strong className="font-mono font-bold text-[var(--text-primary)]">{totalItems}</strong> 条
              {totalItems > 0 && (
                <span className="ml-2 text-[var(--text-muted)]">
                  （第 {startItem}–{endItem} 条）
                </span>
              )}
            </>
          )}
        </span>

        <label className="inline-flex items-center space-x-2 whitespace-nowrap">
          <span className="text-sm text-[var(--text-muted)]">{isJa ? '表示件数:' : '每页条数:'}</span>
          <SelectField
            data-testid="pagination-page-size"
            sizeVariant="pagination"
            value={safeSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
          >
            {pageSizeOptions.map(opt => (
              <option key={opt} value={opt}>
                {isJa ? `${opt} 件 / ページ` : `${opt} 条 / 页`}
              </option>
            ))}
          </SelectField>
        </label>
      </div>

      {/* Right: Prev / Page numbers / Next */}
      <div className="flex items-center space-x-1.5 whitespace-nowrap">
        <button
          type="button"
          data-testid="pagination-prev"
          disabled={isFirst}
          onClick={() => !isFirst && onPageChange(safePage - 1)}
          className={`inline-flex min-h-[36px] items-center justify-center space-x-1 whitespace-nowrap rounded border px-3.5 py-1.5 text-[15px] font-semibold transition-colors ${
            isFirst
              ? 'cursor-not-allowed border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-disabled)]'
              : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-working)] hover:text-[var(--accent-working-text)]'
          }`}
        >
          <ChevronLeft className="h-4 w-4 shrink-0" />
          <span>{isJa ? '前へ' : '上一页'}</span>
        </button>

        {pageTokens.map((tok, idx) =>
          tok === 'ELLIPSIS' ? (
            <span key={`ellipsis-${idx}`} className="px-2 text-sm text-[var(--text-muted)]">
              …
            </span>
          ) : (
            <button
              key={tok}
              type="button"
              data-testid={`pagination-page-${tok}`}
              aria-current={tok === safePage ? 'page' : undefined}
              onClick={() => onPageChange(tok)}
              className={`inline-flex min-h-[36px] min-w-[36px] items-center justify-center whitespace-nowrap rounded border px-3 py-1.5 font-mono text-[15px] font-semibold transition-colors ${
                tok === safePage
                  ? 'border-[var(--accent-working)] bg-[var(--accent-working)] text-[var(--text-on-accent)]'
                  : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-working)] hover:text-[var(--accent-working-text)]'
              }`}
            >
              {tok}
            </button>
          )
        )}

        <button
          type="button"
          data-testid="pagination-next"
          disabled={isLast}
          onClick={() => !isLast && onPageChange(safePage + 1)}
          className={`inline-flex min-h-[36px] items-center justify-center space-x-1 whitespace-nowrap rounded border px-3.5 py-1.5 text-[15px] font-semibold transition-colors ${
            isLast
              ? 'cursor-not-allowed border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-disabled)]'
              : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-working)] hover:text-[var(--accent-working-text)]'
          }`}
        >
          <span>{isJa ? '次へ' : '下一页'}</span>
          <ChevronRight className="h-4 w-4 shrink-0" />
        </button>
      </div>
    </div>
  );
};

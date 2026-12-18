import React from 'react';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { BoothSpatial, ProductionTask, BoothDisplayStatus, WorkerProfile } from '../domain/types';
import { getStatusColor } from '../theme/tokens';
import { useTheme } from '../theme';
import { useI18n } from '../i18n';
import { formatSnapshotTime } from '../domain/time';

interface FloatingBadgeProps {
  booth: BoothSpatial;
  primaryTask?: ProductionTask;
  status: BoothDisplayStatus;
  assignedWorkers: WorkerProfile[];
  snapshotTimeJst?: string;
  isDrawerOpen?: boolean;
}

const CARD_WIDTH_PX = 300;
const CARD_HEIGHT_ESTIMATE_PX = 216;
const VIEWPORT_PADDING_PX = 12;
const DRAWER_MAX_WIDTH_PX = 580;

const _projVec = new THREE.Vector3();

export function calculateSummaryCardScreenPos(
  projX: number,
  projY: number,
  viewportWidth: number,
  viewportHeight: number,
  isDrawerOpen: boolean
): [number, number] {
  const drawerReserved = isDrawerOpen
    ? Math.min(DRAWER_MAX_WIDTH_PX, Math.round(viewportWidth * 0.45))
    : 0;
  const visibleRightEdge = Math.max(
    VIEWPORT_PADDING_PX + CARD_WIDTH_PX,
    viewportWidth - drawerReserved - VIEWPORT_PADDING_PX
  );

  let rawX = projX + 14;
  let rawY = projY - CARD_HEIGHT_ESTIMATE_PX * 0.5;

  // If near the right edge or drawer edge, place the card to the left of the booth (or above if needed)
  if (rawX + CARD_WIDTH_PX > visibleRightEdge) {
    const leftX = projX - CARD_WIDTH_PX - 26;
    if (leftX >= VIEWPORT_PADDING_PX) {
      rawX = leftX;
    } else {
      rawX = visibleRightEdge - CARD_WIDTH_PX;
      rawY = projY - CARD_HEIGHT_ESTIMATE_PX - 20;
    }
  }

  const maxX = Math.max(VIEWPORT_PADDING_PX, visibleRightEdge - CARD_WIDTH_PX);
  const maxY = Math.max(VIEWPORT_PADDING_PX, viewportHeight - CARD_HEIGHT_ESTIMATE_PX - VIEWPORT_PADDING_PX);

  return [
    Math.min(Math.max(rawX, VIEWPORT_PADDING_PX), maxX),
    Math.min(Math.max(rawY, VIEWPORT_PADDING_PX), maxY)
  ];
}

export const FloatingBadge: React.FC<FloatingBadgeProps> = ({
  booth,
  primaryTask,
  status,
  assignedWorkers,
  snapshotTimeJst,
  isDrawerOpen = false
}) => {
  const { lang, t } = useI18n();
  const { theme, tokens } = useTheme();
  const isJa = lang === 'ja-JP';

  const [w, h] = booth.size;
  const anchorPos: [number, number, number] = [
    booth.position[0] + w / 2 + 0.35,
    booth.position[1] + h * 0.72,
    booth.position[2]
  ];

  const statusColor = getStatusColor(status, theme);
  const statusLabel = t(status as any);

  const currentProcess = primaryTask
    ? (isJa ? primaryTask.processJa : primaryTask.processZh)
    : (isJa ? booth.defaultProcessJa : booth.defaultProcessZh);

  const erpOrder = primaryTask?.orderId ?? (isJa ? 'なし' : '无');
  const workerNames =
    assignedWorkers.length > 0
      ? assignedWorkers.map(wItem => (isJa ? wItem.nameJa : wItem.nameZh)).join(isJa ? '・' : '、')
      : (isJa ? 'なし' : '无');
  const formattedTime = formatSnapshotTime(snapshotTimeJst, lang, 'time');

  return (
    <Html
      position={anchorPos}
      zIndexRange={[100, 0]}
      calculatePosition={(el, camera, size) => {
        _projVec.setFromMatrixPosition(el.matrixWorld);
        _projVec.project(camera);
        const projX = _projVec.x * (size.width / 2) + size.width / 2;
        const projY = -_projVec.y * (size.height / 2) + size.height / 2;
        return calculateSummaryCardScreenPos(projX, projY, size.width, size.height, isDrawerOpen);
      }}
      style={{ pointerEvents: 'none' }}
    >
      <div
        data-testid="booth-hover-summary-card"
        className="pointer-events-none select-none rounded-lg border p-3.5 text-sm leading-snug"
        style={{
          width: `${CARD_WIDTH_PX}px`,
          backgroundColor: tokens.ui.surfaceBg,
          borderColor: tokens.ui.border,
          color: tokens.ui.textPrimary,
          boxShadow: tokens.ui.floatingShadow
        }}
      >
        {/* Title: Full booth name + position code + status */}
        <div
          className="flex items-start justify-between gap-2 border-b pb-2"
          style={{ borderColor: tokens.ui.borderSubtle }}
        >
          <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
            <span className="text-[15px] font-bold leading-snug" style={{ color: tokens.ui.textPrimary }}>
              {isJa ? booth.nameJa : booth.nameZh}
            </span>
            {booth.displayCode && (
              <span
                className="rounded border px-1.5 py-0.5 font-mono text-xs font-semibold whitespace-nowrap"
                style={{
                  borderColor: tokens.ui.border,
                  color: tokens.ui.textSecondary
                }}
              >
                {booth.displayCode}
              </span>
            )}
          </div>
          <span
            className="shrink-0 whitespace-nowrap rounded px-2 py-0.5 text-sm font-bold"
            style={{
              backgroundColor: `${statusColor}20`,
              color: statusColor,
              border: `1px solid ${statusColor}`
            }}
          >
            {statusLabel}
          </span>
        </div>

        {/* Body: Current process, ERP order, assigned workers (plain text), data timestamp */}
        <div className="mt-2 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="shrink-0" style={{ color: tokens.ui.textMuted }}>
              {isJa ? '現在工程' : '当前工序'}
            </span>
            <span className="truncate font-semibold" style={{ color: tokens.ui.textPrimary }}>
              {currentProcess}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="shrink-0" style={{ color: tokens.ui.textMuted }}>
              {isJa ? '受注番号' : 'ERP 订单'}
            </span>
            <span className="truncate font-mono font-semibold" style={{ color: tokens.ui.textSecondary }}>
              {erpOrder}
            </span>
          </div>
          <div className="flex items-start justify-between gap-2">
            <span className="shrink-0" style={{ color: tokens.ui.textMuted }}>
              {isJa ? '担当作業者' : '分配人员'}
            </span>
            <span className="text-right font-medium" style={{ color: tokens.ui.textPrimary }}>
              {workerNames}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="shrink-0" style={{ color: tokens.ui.textMuted }}>
              {isJa ? 'データ時点' : '数据时点'}
            </span>
            <span className="font-mono" style={{ color: tokens.ui.textSecondary }}>
              {formattedTime}
            </span>
          </div>
        </div>
      </div>
    </Html>
  );
};

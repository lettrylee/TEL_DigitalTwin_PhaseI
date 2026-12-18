import React from 'react';
import { useTheme } from '../theme';
import { useI18n } from '../i18n';

export interface RadarAxis {
  key: string;
  name: string;
  actual: number | null;
  required: number;
  max: number; // usually 5
}

interface RadarChartProps {
  axes: RadarAxis[];
  size?: number;
}

export const RadarChart: React.FC<RadarChartProps> = ({ axes, size = 204 }) => {
  const { lang } = useI18n();
  const { tokens } = useTheme();
  const c = tokens.chart;
  const isJa = lang === 'ja-JP';

  // If less than 3 axes or missing data on all axes, do not render a closed polygon
  const validAxes = axes.filter(a => a.actual !== null);
  if (validAxes.length < 3) {
    return (
      <div className="flex h-40 w-full flex-col items-center justify-center rounded border border-[var(--border-default)] bg-[var(--bg-subtle)] p-3.5 text-center text-sm text-[var(--text-secondary)]">
        <p className="font-semibold text-[var(--text-primary)]">
          {isJa ? '多角形レーダー描画不可（データ不足）' : '无法生成闭合多边形（有效同尺度技能项不足）'}
        </p>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
          {isJa ? '照合表にて項目別保有レベルをご確認ください。' : '请参考下方逐项比对表格确认技能状态。'}
        </p>
      </div>
    );
  }

  // 1:1 CSS pixel SVG dimensions (no viewBox scaling) so fontSize="13" renders at exact 13 CSS px
  const svgH = size;
  const svgW = Math.round(size * 1.28);
  const cx = svgW / 2;
  const cy = svgH / 2;
  const radius = Math.max(46, cy - 38);
  const total = axes.length;
  const angleStep = (Math.PI * 2) / total;

  // Coordinate helper
  const getCoordinates = (value: number, index: number, max: number) => {
    const angle = index * angleStep - Math.PI / 2;
    const r = (Math.min(value, max) / max) * radius;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle)
    };
  };

  // Generate web rings (levels 1 to 5)
  const rings = [1, 2, 3, 4, 5];

  // Required polygon points (Green)
  const requiredPoints = axes
    .map((a, i) => {
      const p = getCoordinates(a.required, i, a.max);
      return `${p.x},${p.y}`;
    })
    .join(' ');

  // Actual polygon points (Blue)
  const actualPoints = axes
    .map((a, i) => {
      const val = a.actual ?? 0;
      const p = getCoordinates(val, i, a.max);
      return `${p.x},${p.y}`;
    })
    .join(' ');

  return (
    <div className="flex w-full items-center justify-between gap-3 select-none">
      {/* Left (~70%): Radar Chart */}
      <div className="w-[70%] flex items-center justify-center min-w-0">
        <svg
          width={svgW}
          height={svgH}
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="overflow-visible max-w-full h-auto"
        >
          {/* Background Web Rings */}
          {rings.map(lvl => {
            const rPoints = axes
              .map((_, i) => {
                const p = getCoordinates(lvl, i, 5);
                return `${p.x},${p.y}`;
              })
              .join(' ');
            return (
              <polygon
                key={`ring-${lvl}`}
                points={rPoints}
                fill="none"
                stroke={c.gridLine}
                strokeWidth="0.9"
                strokeDasharray={lvl === 5 ? 'none' : '2,2'}
              />
            );
          })}

          {/* Axis Spokes & Labels */}
          {axes.map((a, i) => {
            const outer = getCoordinates(5, i, 5);
            const labelCoord = getCoordinates(6.15, i, 5);

            return (
              <g key={a.key}>
                <line
                  x1={cx}
                  y1={cy}
                  x2={outer.x}
                  y2={outer.y}
                  stroke={c.axisLine}
                  strokeWidth="0.9"
                />
                <text
                  x={labelCoord.x}
                  y={labelCoord.y + 4}
                  textAnchor="middle"
                  fontSize="13"
                  fill={c.labelText}
                  className="font-sans"
                >
                  {a.name}
                </text>
              </g>
            );
          })}

          {/* Required Boundary (Green) */}
          <polygon
            points={requiredPoints}
            fill={c.completed}
            fillOpacity="0.14"
            stroke={c.completed}
            strokeWidth="1.8"
          />

          {/* Actual Held Skill (Blue) */}
          <polygon
            points={actualPoints}
            fill={c.working}
            fillOpacity="0.22"
            stroke={c.working}
            strokeWidth="2"
          />

          {/* Actual Skill Data Dots */}
          {axes.map((a, i) => {
            if (a.actual === null) return null;
            const p = getCoordinates(a.actual, i, a.max);
            return (
              <circle
                key={`dot-${a.key}`}
                cx={p.x}
                cy={p.y}
                r="3.2"
                fill={c.working}
                stroke="#FFFFFF"
                strokeWidth="1.2"
              />
            );
          })}
        </svg>
      </div>

      {/* Right (~30%): Vertical Legend centered alongside Radar Chart */}
      <div className="w-[30%] shrink-0 flex flex-col justify-center gap-2.5 text-sm">
        <div className="flex items-center space-x-2">
          <span className="h-2.5 w-3.5 shrink-0 rounded-sm" style={{ backgroundColor: c.working }} />
          <span className="font-medium text-[var(--text-primary)] whitespace-nowrap">
            {isJa ? '保有レベル' : '实有等级'}
          </span>
        </div>
        <div className="flex items-center space-x-2">
          <span className="h-2.5 w-3.5 shrink-0 rounded-sm" style={{ backgroundColor: c.completed }} />
          <span className="font-medium text-[var(--text-primary)] whitespace-nowrap">
            {isJa ? 'タスク要求' : '任务要求'}
          </span>
        </div>
      </div>
    </div>
  );
};

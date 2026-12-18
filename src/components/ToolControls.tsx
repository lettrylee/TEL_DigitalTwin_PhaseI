import React from 'react';
import { useI18n } from '../i18n';
import { FloorId } from '../domain/types';

export interface FloorOption {
  id: FloorId;
  label: string;
  titleZh: string;
  titleJa: string;
}

export const FLOOR_OPTIONS: readonly FloorOption[] = [
  {
    id: '3-2F',
    label: '2F',
    titleZh: '切换到 DSP 3-2F（3号栋 2层）',
    titleJa: 'DSP 3-2F（3号棟 2階）を表示'
  },
  {
    id: '3-3F',
    label: '3F',
    titleZh: '切换到 DSP 3-3F（3号栋 3层）',
    titleJa: 'DSP 3-3F（3号棟 3階）を表示'
  }
];

interface ToolControlsProps {
  activeFloor: FloorId;
  onSelectFloor: (floor: FloorId) => void;
  floors?: readonly FloorOption[];
}

export const ToolControls: React.FC<ToolControlsProps> = ({
  activeFloor,
  onSelectFloor,
  floors = FLOOR_OPTIONS
}) => {
  const { lang } = useI18n();
  const isJa = lang === 'ja-JP';

  return (
    <div
      data-testid="viewport-tool-controls"
      role="group"
      aria-label={isJa ? 'フロア切替' : '楼层切换'}
      className="absolute top-4 left-4 z-30 flex flex-col space-y-1 rounded border border-[var(--border-default)] bg-[var(--bg-floating)] p-1.5 shadow-lg backdrop-blur select-none"
    >
      {floors.map(floor => {
        const isActive = activeFloor === floor.id;
        return (
          <button
            key={floor.id}
            type="button"
            data-testid={`floor-switch-${floor.label.toLowerCase()}`}
            aria-pressed={isActive}
            onClick={() => onSelectFloor(floor.id)}
            title={isJa ? floor.titleJa : floor.titleZh}
            className={`flex w-12 items-center justify-center rounded px-2.5 py-1.5 text-sm font-semibold leading-none transition-colors whitespace-nowrap ${
              isActive
                ? 'bg-[var(--accent-working)] text-[var(--text-on-accent)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            {floor.label}
          </button>
        );
      })}
    </div>
  );
};

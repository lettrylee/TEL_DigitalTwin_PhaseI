import { describe, it, expect } from 'vitest';
import {
  THEME_STORAGE_KEY,
  THEME_TOKENS,
  getStatusColor,
  getStatusTextColor
} from '../src/theme/tokens';

describe('Dual-theme semantic configuration', () => {
  it('uses a Gemini-specific localStorage key', () => {
    expect(THEME_STORAGE_KEY).toBe('tel_gemini_theme');
  });

  it('defines complete light and dark palettes with matching semantic meanings', () => {
    for (const mode of ['light', 'dark'] as const) {
      const t = THEME_TOKENS[mode];
      expect(t.ui.working).toBeTruthy();
      expect(t.ui.exception).toBeTruthy();
      expect(t.ui.completed).toBeTruthy();
      expect(t.chart.axisLine).toBeTruthy();
      expect(t.chart.gridLine).toBeTruthy();
      expect(t.scene.canvasBg).toBeTruthy();
      expect(t.scene.floorBase).toBeTruthy();
      expect(t.scene.floorGrid).toBeTruthy();
    }

    // Light mode: bright near-white neutral light-gray floor for clear status contrast
    expect(THEME_TOKENS.light.scene.canvasBg).toBe('#E8ECF1');
    expect(THEME_TOKENS.light.scene.floorBase).toBe('#F4F6F9');
    expect(THEME_TOKENS.light.scene.boothBlending).toBe('normal');

    // Dark mode: preserves additive blending for holographic gradients
    expect(THEME_TOKENS.dark.scene.boothBlending).toBe('additive');
  });

  it('maps working -> blue, exception -> orange, completed -> green in both themes', () => {
    for (const mode of ['light', 'dark'] as const) {
      const palette = THEME_TOKENS[mode].ui;
      expect(getStatusColor('WORKING', mode)).toBe(palette.working);
      expect(getStatusColor('IN_PROGRESS', mode)).toBe(palette.working);

      expect(getStatusColor('EXCEPTION', mode)).toBe(palette.exception);
      expect(getStatusColor('WAITING', mode)).toBe(palette.exception);
      expect(getStatusColor('INTERRUPTED', mode)).toBe(palette.exception);

      expect(getStatusColor('COMPLETED', mode)).toBe(palette.completed);
      expect(getStatusColor('RESOLVED', mode)).toBe(palette.completed);

      expect(getStatusTextColor('WORKING', mode)).toBe(palette.workingText);
      expect(getStatusTextColor('EXCEPTION', mode)).toBe(palette.exceptionText);
      expect(getStatusTextColor('COMPLETED', mode)).toBe(palette.completedText);
    }
  });
});

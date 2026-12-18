import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  BoothHoverPreviewController,
  HOVER_PREVIEW_DELAY_MS,
  HoverPreviewState
} from '../src/scene/boothHoverPreview';
import { calculateSummaryCardScreenPos } from '../src/scene/FloatingBadge';

describe('BoothHoverPreviewController (2s hover summary & per-booth drawer suppression)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('1) Quick sweep across booths within <2s never shows a summary card', () => {
    const states: HoverPreviewState[] = [];
    const ctrl = new BoothHoverPreviewController(s => states.push(s));

    ctrl.setHoveredBooth('INT-EU-01');
    vi.advanceTimersByTime(800);
    ctrl.setHoveredBooth('INT-EU-02');
    vi.advanceTimersByTime(800);
    ctrl.setHoveredBooth(null);
    vi.advanceTimersByTime(5000);

    expect(states.every(s => s.previewBoothId === null)).toBe(true);
    ctrl.dispose();
  });

  it('2) Continuous hover for 2s shows single summary card; moving inside same booth preserves timer; moving to B resets timer', () => {
    let latest: HoverPreviewState = { hoveredBoothId: null, previewBoothId: null, paused: false };
    const ctrl = new BoothHoverPreviewController(s => {
      latest = s;
    });

    ctrl.setHoveredBooth('INT-EU-01');
    vi.advanceTimersByTime(1000);
    // Moving inside the same booth does not reset the 2s timer
    ctrl.setHoveredBooth('INT-EU-01');
    vi.advanceTimersByTime(1000);
    expect(latest.previewBoothId).toBe('INT-EU-01');

    // Moving to another booth B immediately hides A and starts a fresh 2s timer for B
    ctrl.setHoveredBooth('INT-EU-02');
    expect(latest.previewBoothId).toBeNull();
    expect(latest.hoveredBoothId).toBe('INT-EU-02');
    vi.advanceTimersByTime(1999);
    expect(latest.previewBoothId).toBeNull();
    vi.advanceTimersByTime(1);
    expect(latest.previewBoothId).toBe('INT-EU-02');

    ctrl.dispose();
  });

  it('3) Clicking before 2s cancels pending timer and suppresses clicked booth', () => {
    let latest: HoverPreviewState = { hoveredBoothId: null, previewBoothId: null, paused: false };
    const ctrl = new BoothHoverPreviewController(s => {
      latest = s;
    });

    ctrl.setHoveredBooth('INT-EU-01');
    vi.advanceTimersByTime(800);
    ctrl.handleBoothClick('INT-EU-01');
    ctrl.setSuppressedBooth('INT-EU-01');
    vi.advanceTimersByTime(HOVER_PREVIEW_DELAY_MS + 500);

    expect(latest.previewBoothId).toBeNull();
    ctrl.dispose();
  });

  it('4) Full path: open A -> hover A suppressed -> hover B 2s previews B -> click B hides B -> hover C 2s previews C', () => {
    let latest: HoverPreviewState = { hoveredBoothId: null, previewBoothId: null, paused: false };
    const ctrl = new BoothHoverPreviewController(s => {
      latest = s;
    });

    // Click A to open right drawer
    ctrl.handleBoothClick('INT-ASM-01');
    ctrl.setSuppressedBooth('INT-ASM-01');

    // Hover A: suppressed, no card
    ctrl.setHoveredBooth('INT-ASM-01');
    vi.advanceTimersByTime(HOVER_PREVIEW_DELAY_MS + 500);
    expect(latest.previewBoothId).toBeNull();

    // Hover B for 2s while A is open in drawer -> B summary appears
    ctrl.setHoveredBooth('INT-ASM-08');
    vi.advanceTimersByTime(HOVER_PREVIEW_DELAY_MS - 1);
    expect(latest.previewBoothId).toBeNull();
    vi.advanceTimersByTime(1);
    expect(latest.previewBoothId).toBe('INT-ASM-08');

    // Click B: B summary disappears immediately and B stays suppressed even if cursor remains on B
    ctrl.handleBoothClick('INT-ASM-08');
    ctrl.setSuppressedBooth('INT-ASM-08');
    expect(latest.previewBoothId).toBeNull();
    ctrl.setHoveredBooth('INT-ASM-08');
    vi.advanceTimersByTime(HOVER_PREVIEW_DELAY_MS + 500);
    expect(latest.previewBoothId).toBeNull();

    // Quick sweep B -> C -> only C (hovered full 2s) pops up
    ctrl.setHoveredBooth('INT-EU-01');
    vi.advanceTimersByTime(500);
    ctrl.setHoveredBooth('INT-CU-01');
    vi.advanceTimersByTime(HOVER_PREVIEW_DELAY_MS);
    expect(latest.previewBoothId).toBe('INT-CU-01');

    // Dragging/rotating cancels preview
    ctrl.setPaused(true);
    expect(latest.previewBoothId).toBeNull();

    ctrl.dispose();
  });

  it('5) Summary card flips left/above to stay clear of the right-hand drawer when open', () => {
    // 1620px canvas width, 580px drawer -> visibleRightEdge = 1620 - 580 - 12 = 1028
    const [x, y] = calculateSummaryCardScreenPos(900, 400, 1620, 900, true);
    expect(x + 300).toBeLessThanOrEqual(1028);
    expect(x).toBeLessThan(900); // Flipped to left of booth
    expect(y).toBeGreaterThanOrEqual(12);
  });
});

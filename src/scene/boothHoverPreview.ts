export const HOVER_PREVIEW_DELAY_MS = 2000;

export interface HoverPreviewState {
  hoveredBoothId: string | null;
  previewBoothId: string | null;
  paused: boolean;
}

/**
 * Manages the 2-second continuous hover summary card lifecycle for 3D booth wireframes.
 * While the detail drawer is open, only the currently inspected booth is suppressed;
 * hovering other booths for 2 seconds still shows their read-only summary card.
 */
export class BoothHoverPreviewController {
  private hoveredBoothId: string | null = null;
  private previewBoothId: string | null = null;
  private suppressedBoothId: string | null = null;
  private interactionPaused = false;
  private requireFreshHover = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly delayMs: number;
  private readonly onChange: (state: HoverPreviewState) => void;

  constructor(
    onChange: (state: HoverPreviewState) => void,
    delayMs = HOVER_PREVIEW_DELAY_MS
  ) {
    this.onChange = onChange;
    this.delayMs = delayMs;
  }

  private clearTimer() {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private emit() {
    this.onChange({
      hoveredBoothId: this.hoveredBoothId,
      previewBoothId: this.previewBoothId,
      paused: this.interactionPaused
    });
  }

  private startTimerFor(boothId: string) {
    this.clearTimer();
    this.timer = setTimeout(() => {
      this.timer = null;
      if (
        !this.interactionPaused &&
        this.hoveredBoothId === boothId &&
        this.suppressedBoothId !== boothId
      ) {
        this.previewBoothId = boothId;
        this.emit();
      }
    }, this.delayMs);
  }

  setHoveredBooth(boothId: string | null) {
    if (boothId === null) {
      this.clearTimer();
      const changed = this.hoveredBoothId !== null || this.previewBoothId !== null;
      this.hoveredBoothId = null;
      this.previewBoothId = null;
      this.requireFreshHover = false;
      if (changed) this.emit();
      return;
    }

    if (this.interactionPaused || boothId === this.suppressedBoothId) {
      this.clearTimer();
      const changed = this.hoveredBoothId !== boothId || this.previewBoothId !== null;
      this.hoveredBoothId = boothId;
      this.previewBoothId = null;
      if (changed) this.emit();
      return;
    }

    if (this.requireFreshHover) {
      if (boothId === this.hoveredBoothId) {
        return;
      }
      this.requireFreshHover = false;
    }

    // Moving within the same booth keeps the active timer or visible preview intact
    if (boothId === this.hoveredBoothId && (this.timer !== null || this.previewBoothId === boothId)) {
      return;
    }

    this.hoveredBoothId = boothId;
    this.previewBoothId = null;
    this.emit();
    this.startTimerFor(boothId);
  }

  handleBoothClick(clickedBoothId?: string) {
    this.clearTimer();
    if (clickedBoothId) {
      this.suppressedBoothId = clickedBoothId;
    }
    const changed = this.previewBoothId !== null;
    this.previewBoothId = null;
    this.requireFreshHover = true;
    if (changed) this.emit();
  }

  setSuppressedBooth(boothId: string | null) {
    if (this.suppressedBoothId === boothId) return;
    const prevSuppressed = this.suppressedBoothId;
    this.suppressedBoothId = boothId;

    if (boothId !== null && (this.hoveredBoothId === boothId || this.previewBoothId === boothId)) {
      this.clearTimer();
      const changed = this.previewBoothId !== null;
      this.previewBoothId = null;
      if (changed) this.emit();
    } else if (boothId === null && prevSuppressed !== null && this.hoveredBoothId === prevSuppressed) {
      // Require a fresh hover after closing the drawer before popping up on the same booth
      this.requireFreshHover = true;
    }
  }

  setPaused(isPaused: boolean) {
    if (this.interactionPaused === isPaused) return;
    this.interactionPaused = isPaused;
    if (isPaused) {
      this.clearTimer();
      const changed = this.previewBoothId !== null;
      this.previewBoothId = null;
      this.requireFreshHover = true;
      if (changed) this.emit();
    } else {
      this.emit();
    }
  }

  dispose() {
    this.clearTimer();
  }
}

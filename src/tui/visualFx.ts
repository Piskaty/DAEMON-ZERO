import { BG, FG } from './palette';
import { ATTR_BOLD, ATTR_DIM, ATTR_NONE, type AsciiFramebuffer } from './framebuffer';
import type { CellRect } from './grid';
import type { ActTitleCardSpec } from './portraits';

export type PacketPulseKind = 'ssh' | 'scan' | 'http' | 'verify' | 'alert';

export interface NetworkPacketPulse {
  readonly id: number;
  readonly fromHost: string;
  readonly toHost: string;
  readonly kind: PacketPulseKind;
  readonly startMs: number;
  readonly durationMs: number;
}

export type ActionFxKind =
  | 'verify_pass'
  | 'verify_fail'
  | 'ssh_connect'
  | 'scan_complete'
  | 'sieve_loaded'
  | 'trace_spike';

export interface ActionBannerFx {
  readonly kind: ActionFxKind;
  readonly label: string;
  readonly fg: number;
  readonly bg: number;
  readonly startMs: number;
  readonly durationMs: number;
}

export interface BorderSweepFx {
  readonly fg: number;
  readonly startMs: number;
  readonly durationMs: number;
}

interface PhosphorCell {
  col: number;
  row: number;
  startMs: number;
  fg: number;
}

const MAX_PHOSPHOR_CELLS = 180;
const PHOSPHOR_DECAY_MS = 340;

/**
 * Pure, allocation-light visual effects coordinator for DAEMON://ZERO:
 * 1. Live network packet pulses rendered on the Explorer mini-graph
 * 2. Tactile action feedback (phosphor border sweeps + floating ASCII status stamps)
 * 3. Real-CRT phosphor afterglow decay on newly mutated Editor/Shell cells
 * 4. Non-blocking cinematic Act / Mission title cards
 */
export class VisualFxController {
  private nextPulseId = 1;
  private pulses: NetworkPacketPulse[] = [];
  private banner: ActionBannerFx | null = null;
  private sweep: BorderSweepFx | null = null;
  private titleCard: ActTitleCardSpec | null = null;
  private phosphorCells: PhosphorCell[] = [];
  private prevCharSnap: Uint16Array | null = null;
  private prevCols = 0;
  private prevRows = 0;
  private reducedMotion = false;

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (reduced) {
      this.phosphorCells.length = 0;
      this.sweep = null;
      this.titleCard = null;
    }
  }

  emitPacketPulse(
    fromHost: string,
    toHost: string,
    kind: PacketPulseKind,
    nowMs = performance.now(),
  ): void {
    if (this.reducedMotion) return;
    const durationMs = kind === 'scan' ? 920 : kind === 'verify' ? 780 : 720;
    this.pulses.push({
      id: this.nextPulseId++,
      fromHost,
      toHost,
      kind,
      startMs: nowMs,
      durationMs,
    });
    if (this.pulses.length > 14) {
      this.pulses.splice(0, this.pulses.length - 14);
    }
  }

  getActivePulses(nowMs: number): readonly NetworkPacketPulse[] {
    this.pulses = this.pulses.filter((p) => nowMs - p.startMs < p.durationMs);
    return this.pulses;
  }

  triggerAction(kind: ActionFxKind, label: string, nowMs = performance.now()): void {
    let fg: number = FG.GREEN;
    let bg: number = BG.SURFACE;
    if (kind === 'verify_fail' || kind === 'trace_spike') {
      fg = FG.RED;
    } else if (kind === 'ssh_connect') {
      fg = FG.CYAN;
    } else if (kind === 'sieve_loaded') {
      fg = FG.MAGENTA;
    } else if (kind === 'scan_complete') {
      fg = FG.YELLOW;
    }

    this.banner = {
      kind,
      label,
      fg,
      bg,
      startMs: nowMs,
      durationMs: 1750,
    };
    if (!this.reducedMotion) {
      this.sweep = {
        fg,
        startMs: nowMs,
        durationMs: 760,
      };
    }
  }

  showTitleCard(spec: ActTitleCardSpec): void {
    if (this.reducedMotion) return;
    this.titleCard = spec;
  }

  dismissTitleCard(): void {
    this.titleCard = null;
  }

  hasActiveTitleCard(nowMs: number): boolean {
    if (!this.titleCard) return false;
    if (nowMs - this.titleCard.startMs >= this.titleCard.durationMs) {
      this.titleCard = null;
      return false;
    }
    return true;
  }

  hasActiveAnimations(nowMs: number): boolean {
    if (this.reducedMotion) {
      return Boolean(this.banner && nowMs - this.banner.startMs < this.banner.durationMs);
    }
    const hasPulses = this.getActivePulses(nowMs).length > 0;
    const hasBanner = Boolean(this.banner && nowMs - this.banner.startMs < this.banner.durationMs);
    const hasSweep = Boolean(this.sweep && nowMs - this.sweep.startMs < this.sweep.durationMs);
    const hasCard = this.hasActiveTitleCard(nowMs);
    this.phosphorCells = this.phosphorCells.filter((p) => nowMs - p.startMs < PHOSPHOR_DECAY_MS);
    return hasPulses || hasBanner || hasSweep || hasCard || this.phosphorCells.length > 0;
  }

  /**
   * Detects newly typed / updated characters inside the Editor & Shell interiors
   * and applies a subtle CRT P31/cyan phosphor persistence bloom.
   */
  applyPhosphorAfterglow(
    fb: AsciiFramebuffer,
    editorRect: CellRect | null,
    shellRect: CellRect,
    nowMs: number,
  ): void {
    if (this.reducedMotion) return;

    if (!this.prevCharSnap || this.prevCols !== fb.cols || this.prevRows !== fb.rows) {
      this.prevCharSnap = new Uint16Array(fb.charBuf);
      this.prevCols = fb.cols;
      this.prevRows = fb.rows;
      return;
    }

    const inInnerRect = (c: number, r: number, rect: CellRect | null): boolean => {
      if (!rect) return false;
      return (
        c > rect.col &&
        c < rect.col + rect.w - 2 &&
        r > rect.row + 1 &&
        r < rect.row + rect.h - 1
      );
    };

    // Detect localized mutations (skip full-pane scrolls where >65 cells changed at once)
    const fresh: PhosphorCell[] = [];
    for (let r = 2; r < fb.rows - 1; r++) {
      const base = r * fb.cols;
      for (let c = 1; c < fb.cols - 1; c++) {
        const idx = base + c;
        const ch = fb.charBuf[idx];
        const prev = this.prevCharSnap[idx];
        if (ch !== prev && ch > 32 && (inInnerRect(c, r, editorRect) || inInnerRect(c, r, shellRect))) {
          fresh.push({ col: c, row: r, startMs: nowMs, fg: fb.fgBuf[idx] });
        }
      }
    }

    // Update snapshot BEFORE applying bright phosphor highlight so we don't self-trigger
    this.prevCharSnap.set(fb.charBuf);

    if (fresh.length > 0 && fresh.length <= 72) {
      for (const cell of fresh) {
        this.phosphorCells.push(cell);
      }
      if (this.phosphorCells.length > MAX_PHOSPHOR_CELLS) {
        this.phosphorCells.splice(0, this.phosphorCells.length - MAX_PHOSPHOR_CELLS);
      }
    }

    // Apply decaying phosphor glow to active cells
    const remaining: PhosphorCell[] = [];
    for (let i = 0; i < this.phosphorCells.length; i++) {
      const p = this.phosphorCells[i];
      const age = nowMs - p.startMs;
      if (age >= PHOSPHOR_DECAY_MS) continue;
      remaining.push(p);

      if (p.col >= 0 && p.col < fb.cols && p.row >= 0 && p.row < fb.rows) {
        const idx = p.row * fb.cols + p.col;
        if (fb.charBuf[idx] > 32 && fb.bgBuf[idx] !== BG.ACCENT) {
          if (age < 130) {
            fb.fgBuf[idx] = FG.BRIGHT;
            fb.attrBuf[idx] = fb.attrBuf[idx] | ATTR_BOLD;
          } else if (age < 240) {
            fb.attrBuf[idx] = fb.attrBuf[idx] | ATTR_BOLD;
          }
        }
      }
    }
    this.phosphorCells = remaining;
  }

  /**
   * Renders tactile border sweep & floating ASCII status stamp over Editor/Shell.
   */
  renderActionOverlays(
    fb: AsciiFramebuffer,
    editorRect: CellRect | null,
    shellRect: CellRect,
    nowMs: number,
  ): void {
    // 1. Border Phosphor Sweep
    if (this.sweep) {
      const elapsed = nowMs - this.sweep.startMs;
      if (elapsed >= this.sweep.durationMs) {
        this.sweep = null;
      } else {
        const prog = elapsed / this.sweep.durationMs;
        const targets = editorRect ? [editorRect, shellRect] : [shellRect];
        for (const rect of targets) {
          const sweepX = rect.col + Math.floor(prog * (rect.w + 8)) - 4;
          for (let dx = -3; dx <= 3; dx++) {
            const c = sweepX + dx;
            if (c < rect.col || c >= rect.col + rect.w) continue;
            const fg = Math.abs(dx) <= 1 ? FG.BRIGHT : this.sweep.fg;
            for (const r of [rect.row, rect.row + rect.h - 1]) {
              if (r >= 0 && r < fb.rows) {
                const idx = r * fb.cols + c;
                fb.fgBuf[idx] = fg;
                fb.attrBuf[idx] = ATTR_BOLD;
              }
            }
          }
        }
      }
    }

    // 2. Floating ASCII Action Stamp Banner (non-blocking, pinned on Shell top border seam)
    if (this.banner) {
      const elapsed = nowMs - this.banner.startMs;
      if (elapsed >= this.banner.durationMs) {
        this.banner = null;
      } else {
        const anchor = shellRect;
        const stamp = ` ▸ ${this.banner.label} ◂ `;
        const maxW = Math.max(12, Math.floor(anchor.w * 0.62));
        const clipped = stamp.length > maxW ? stamp.slice(0, maxW - 1) + ' ' : stamp;
        const bx = anchor.col + Math.max(2, anchor.w - clipped.length - 2);
        const by = anchor.row;
        const fadeOut = elapsed > this.banner.durationMs - 340;
        const useAccentPlate = !fadeOut && (this.banner.kind === 'verify_pass' || this.banner.kind === 'verify_fail');
        fb.drawText(
          bx,
          by,
          clipped,
          fadeOut ? this.banner.fg : useAccentPlate ? FG.INVERT_FG : FG.BRIGHT,
          fadeOut ? BG.SURFACE : useAccentPlate ? BG.ACCENT : BG.ELEVATED,
          fadeOut ? ATTR_DIM : ATTR_BOLD,
          maxW,
        );
      }
    }
  }

  /**
   * Renders a brief, sleek cinematic Act / Operation title card wipe on mission start.
   */
  renderTitleCard(fb: AsciiFramebuffer, nowMs: number): void {
    if (!this.titleCard) return;
    const elapsed = nowMs - this.titleCard.startMs;
    if (elapsed >= this.titleCard.durationMs) {
      this.titleCard = null;
      return;
    }

    const card = this.titleCard;
    const w = Math.min(58, Math.max(36, fb.cols - 12));
    const h = 7;
    const col = Math.floor((fb.cols - w) / 2);
    const row = Math.max(3, Math.floor((fb.rows - h) / 2) - 2);

    const fadeOut = elapsed > card.durationMs - 380;
    const revealFrac = Math.min(1, elapsed / 420);

    fb.drawBox(
      col,
      row,
      w,
      h,
      fadeOut ? FG.DIM : card.accentFg,
      BG.SURFACE,
      'double',
      undefined,
      card.accentFg,
    );

    const kickerReveal = card.kicker.slice(0, Math.ceil(card.kicker.length * revealFrac));
    const codeReveal = card.codeName.slice(0, Math.ceil(card.codeName.length * Math.min(1, elapsed / 520)));
    const titleReveal = card.title.slice(0, Math.ceil(card.title.length * Math.min(1, Math.max(0, (elapsed - 160) / 520))));

    fb.drawAlignedText(
      col + 2,
      row + 1,
      w - 4,
      kickerReveal,
      'center',
      fadeOut ? FG.DIM : FG.MUTED,
      BG.SURFACE,
      ATTR_BOLD,
    );
    fb.drawAlignedText(
      col + 2,
      row + 3,
      w - 4,
      `▸ ${codeReveal} ◂`,
      'center',
      fadeOut ? FG.MUTED : card.accentFg,
      BG.SURFACE,
      ATTR_BOLD,
    );
    fb.drawAlignedText(
      col + 2,
      row + 4,
      w - 4,
      titleReveal,
      'center',
      fadeOut ? FG.DIM : FG.BRIGHT,
      BG.SURFACE,
      ATTR_NONE,
    );

    // Subtle progress bar along bottom inside frame
    const prog = Math.min(1, elapsed / card.durationMs);
    fb.drawProgressBar(col + 4, row + 5, w - 8, prog, fadeOut ? FG.DIM : card.accentFg, FG.GHOST, BG.SURFACE);
  }
}

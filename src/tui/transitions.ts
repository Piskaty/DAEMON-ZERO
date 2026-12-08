import { FG } from './palette';
import { ATTR_BOLD, type AsciiFramebuffer, type FramebufferSnapshot } from './framebuffer';

export type TransitionKind = 'raster' | 'dissolve' | 'rain' | 'glitch_tear';

const DECAY_GLYPHS = [0x2588, 0x2593, 0x2592, 0x2591, 0x00b7]; // █ ▓ ▒ ░ ·
const GLITCH_CHARS = '0123456789ABCDEF#$@%&*!:/\\';

function hashCell(c: number, r: number, seed: number): number {
  let h = (c * 374761393 + r * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export class TransitionController {
  private active = false;
  private kind: TransitionKind = 'raster';
  private startMs = 0;
  private durationMs = 360;
  private fromSnap: FramebufferSnapshot | null = null;
  private reducedMotion = false;
  private seed = 1;

  setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled;
    if (enabled) this.active = false;
  }

  isActive(): boolean {
    return this.active;
  }

  start(
    kind: TransitionKind,
    fromSnap: FramebufferSnapshot,
    nowMs: number,
    durationMs = 380,
  ): void {
    if (this.reducedMotion) {
      this.active = false;
      return;
    }
    this.kind = kind;
    this.fromSnap = fromSnap;
    this.startMs = nowMs;
    this.durationMs = Math.max(120, durationMs);
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    this.active = true;
  }

  apply(fb: AsciiFramebuffer, nowMs: number): boolean {
    if (!this.active || !this.fromSnap) return false;
    const elapsed = nowMs - this.startMs;
    const t = Math.max(0, Math.min(1, elapsed / this.durationMs));
    if (t >= 1) {
      this.active = false;
      this.fromSnap = null;
      return false;
    }

    const from = this.fromSnap;
    if (from.cols !== fb.cols || from.rows !== fb.rows) {
      this.active = false;
      this.fromSnap = null;
      return false;
    }

    const cols = fb.cols;
    const rows = fb.rows;

    if (this.kind === 'raster') {
      const scanRow = Math.floor(t * (rows + 2));
      for (let r = 0; r < rows; r++) {
        const base = r * cols;
        if (r > scanRow) {
          for (let c = 0; c < cols; c++) {
            const idx = base + c;
            fb.charBuf[idx] = from.charBuf[idx];
            fb.fgBuf[idx] = from.fgBuf[idx];
            fb.bgBuf[idx] = from.bgBuf[idx];
            fb.attrBuf[idx] = from.attrBuf[idx];
          }
        } else if (r === scanRow) {
          for (let c = 0; c < cols; c++) {
            const idx = base + c;
            fb.charBuf[idx] = 0x2501; // ━
            fb.fgBuf[idx] = FG.ACCENT;
            fb.attrBuf[idx] = ATTR_BOLD;
          }
        }
      }
    } else if (this.kind === 'dissolve') {
      for (let r = 0; r < rows; r++) {
        const base = r * cols;
        for (let c = 0; c < cols; c++) {
          const idx = base + c;
          const threshold = hashCell(c, r, this.seed);
          const diff = t - threshold;
          if (diff < -0.08) {
            fb.charBuf[idx] = from.charBuf[idx];
            fb.fgBuf[idx] = from.fgBuf[idx];
            fb.bgBuf[idx] = from.bgBuf[idx];
            fb.attrBuf[idx] = from.attrBuf[idx];
          } else if (diff < 0.08) {
            const step = Math.min(
              DECAY_GLYPHS.length - 1,
              Math.max(0, Math.floor(((diff + 0.08) / 0.16) * DECAY_GLYPHS.length)),
            );
            fb.charBuf[idx] = DECAY_GLYPHS[step];
            fb.fgBuf[idx] = step < 2 ? FG.ACCENT : FG.MUTED;
          }
        }
      }
    } else if (this.kind === 'rain') {
      for (let c = 0; c < cols; c++) {
        const delay = hashCell(c, 0, this.seed) * 0.4;
        const localT = Math.max(0, Math.min(1, (t - delay) / 0.6));
        const headRow = Math.floor(localT * (rows + 2));
        for (let r = 0; r < rows; r++) {
          const idx = r * cols + c;
          if (r > headRow) {
            fb.charBuf[idx] = from.charBuf[idx];
            fb.fgBuf[idx] = from.fgBuf[idx];
            fb.bgBuf[idx] = from.bgBuf[idx];
            fb.attrBuf[idx] = from.attrBuf[idx];
          } else if (r === headRow) {
            fb.charBuf[idx] = GLITCH_CHARS.charCodeAt((c + r + Math.floor(nowMs / 35)) % GLITCH_CHARS.length);
            fb.fgBuf[idx] = FG.GREEN;
            fb.attrBuf[idx] = ATTR_BOLD;
          }
        }
      }
    } else if (this.kind === 'glitch_tear') {
      const intensity = Math.sin(t * Math.PI);
      const tick = Math.floor(nowMs / 45);
      for (let r = 0; r < rows; r++) {
        const band = hashCell(0, r, this.seed + tick);
        if (band < intensity * 0.35) {
          const shift = Math.round((hashCell(1, r, this.seed + tick) - 0.5) * 14 * intensity);
          const base = r * cols;
          const rowCopyChar = fb.charBuf.slice(base, base + cols);
          const rowCopyFg = fb.fgBuf.slice(base, base + cols);
          for (let c = 0; c < cols; c++) {
            const srcC = (c - shift + cols) % cols;
            fb.charBuf[base + c] =
              hashCell(c, r, tick) < 0.14
                ? GLITCH_CHARS.charCodeAt((c + tick) % GLITCH_CHARS.length)
                : rowCopyChar[srcC];
            fb.fgBuf[base + c] = band < 0.08 ? FG.ACCENT : rowCopyFg[srcC];
          }
        }
      }
    }

    return true;
  }
}

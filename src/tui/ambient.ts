import type { CellRect } from './grid';
import { BG, FG } from './palette';
import { ATTR_DIM, type AsciiFramebuffer } from './framebuffer';
import type { LofiStyleId } from '../audio/lofiComposer';

interface Shockwave {
  col: number;
  row: number;
  startMs: number;
  durationMs: number;
}

const RAIN_GLYPHS = [0x00b7, 0x2506, 0x2219]; // '·', '┆', '∙'
const TAPE_GLYPHS = [0x00b7, 0x2500, 0x2591]; // '·', '─', '░'
const SIGNAL_GLYPHS = [0x00b7, 0x25cc, 0x2219, 0x0030, 0x0031, 0x0078]; // '·', '◌', '∙', '0', '1', 'x'

export class AmbientVoidField {
  private waves: Shockwave[] = [];
  private reducedMotion = false;
  private enabled = true;

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (reduced) this.waves.length = 0;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  isEnabled(): boolean {
    return this.enabled && !this.reducedMotion;
  }

  triggerRipple(col: number, row: number, nowMs: number): void {
    if (this.reducedMotion) return;
    this.waves.push({ col, row, startMs: nowMs, durationMs: 650 });
    if (this.waves.length > 6) this.waves.shift();
  }

  hasActiveRipples(nowMs: number): boolean {
    if (this.reducedMotion) return false;
    this.waves = this.waves.filter((w) => nowMs - w.startMs < w.durationMs);
    return this.waves.length > 0;
  }

  /**
   * Paints ultra-subtle, theme-matched ambient motion ONLY into genuinely empty
   * whitespace cells (with a 2-cell protective halo around all text) so code and
   * logs remain clear. Both particles and click ripples obey the pane exclusions.
   */
  render(
    fb: AsciiFramebuffer,
    nowMs: number,
    glitchPulse = 0,
    styleId: LofiStyleId = 'midnight-rain',
    beatPulse = 0,
    excludeRects: readonly CellRect[] = [],
  ): void {
    if (this.reducedMotion) return;
    const cols = fb.cols;
    const rows = fb.rows;
    this.waves = this.waves.filter((w) => nowMs - w.startMs < w.durationMs);

    const charBuf = fb.charBuf;
    const bgBuf = fb.bgBuf;
    const mask = fb.contentMask;

    const tSec = nowMs * 0.001;

    for (let r = 2; r < rows - 1; r++) {
      const base = r * cols;
      for (let c = 1; c < cols - 1; c++) {
        const idx = base + c;

        if (bgBuf[idx] !== BG.VOID || mask[idx] !== 0 || charBuf[idx] !== 32) continue;
        if (excludeRects.some(({ col, row, w, h }) => c >= col && c < col + w && r >= row && r < row + h)) continue;

        if (this.waves.length > 0) {
          let waveHit = false;
          for (let i = 0; i < this.waves.length; i++) {
            const w = this.waves[i];
            const age = (nowMs - w.startMs) / w.durationMs;
            const radius = age * 18;
            const dx = (c - w.col) * 0.65;
            const dy = r - w.row;
            const dist = Math.hypot(dx, dy);
            if (Math.abs(dist - radius) < 1.1) {
              charBuf[idx] = age < 0.5 ? 0x00b7 : 0x2219;
              fb.fgBuf[idx] = age < 0.35 ? FG.ACCENT : FG.DIM;
              fb.attrBuf[idx] = ATTR_DIM;
              waveHit = true;
              break;
            }
          }
          if (waveHit) continue;
        }

        if (!this.enabled) continue;

        // Protective 2-cell horizontal + 1-cell vertical halo around any drawn text/borders
        if (
          (c > 0 && charBuf[idx - 1] !== 32) ||
          (c > 1 && charBuf[idx - 2] !== 32) ||
          (c < cols - 1 && charBuf[idx + 1] !== 32) ||
          (c < cols - 2 && charBuf[idx + 2] !== 32) ||
          (r > 0 && charBuf[idx - cols] !== 32) ||
          (r < rows - 1 && charBuf[idx + cols] !== 32)
        ) {
          continue;
        }

        if (styleId === 'midnight-rain') {
          // Gentle diagonal falling rain streaks in ultra-low-contrast phosphor ghost
          const streamHash = ((c * 37 + 17) ^ (c * 13)) & 31;
          if (streamHash > 5) continue;
          const speed = 2.6 + (streamHash % 3) * 0.9;
          const yPhase = (r + Math.floor(tSec * speed) + c * 2) % 23;
          if (yPhase === 0) {
            charBuf[idx] = RAIN_GLYPHS[1]; // '┆'
            fb.fgBuf[idx] = beatPulse > 0.45 ? FG.DIM : FG.GHOST;
            fb.attrBuf[idx] = ATTR_DIM;
          } else if (yPhase === 1 || yPhase === 11) {
            charBuf[idx] = RAIN_GLYPHS[0]; // '·'
            fb.fgBuf[idx] = FG.GHOST;
            fb.attrBuf[idx] = ATTR_DIM;
          }
        } else if (styleId === 'tokyo-tape') {
          // Warm VHS horizontal shimmer band drifting slowly down empty regions
          const scanBand = ((r - tSec * 3.1) % 18 + 18) % 18;
          if (scanBand < 0.85 && (c + r) % 3 === 0) {
            charBuf[idx] = beatPulse > 0.4 && c % 6 === 0 ? TAPE_GLYPHS[1] : TAPE_GLYPHS[0];
            fb.fgBuf[idx] = beatPulse > 0.55 ? FG.DIM : FG.GHOST;
            fb.attrBuf[idx] = ATTR_DIM;
          } else {
            const shimmer = Math.sin(c * 0.14 + tSec * 0.8) * Math.cos(r * 0.22 - tSec * 0.5);
            if (shimmer > 0.91) {
              charBuf[idx] = TAPE_GLYPHS[0];
              fb.fgBuf[idx] = FG.GHOST;
              fb.attrBuf[idx] = ATTR_DIM;
            }
          }
        } else {
          // ghost-signal: slow dark radar sweep & faint signal interference dots
          const cx = cols * 0.52;
          const cy = rows * 0.48;
          const angle = Math.atan2((r - cy) * 1.85, c - cx);
          const sweepAngle = ((tSec * 0.55) % (Math.PI * 2)) - Math.PI;
          let diff = angle - sweepAngle;
          if (diff > Math.PI) diff -= Math.PI * 2;
          if (diff < -Math.PI) diff += Math.PI * 2;

          if (diff > -0.14 && diff < 0.04 && (c + r * 3) % 5 === 0) {
            const pick = ((c * 19 + r * 7 + Math.floor(tSec * 2)) & 7) === 0 ? SIGNAL_GLYPHS[1] : SIGNAL_GLYPHS[0];
            charBuf[idx] = pick;
            fb.fgBuf[idx] = glitchPulse > 0.3 || beatPulse > 0.5 ? FG.DIM : FG.GHOST;
            fb.attrBuf[idx] = ATTR_DIM;
          } else if (glitchPulse > 0.3 && ((c * 29 + r * 11 + Math.floor(tSec * 6)) & 63) === 0) {
            charBuf[idx] = SIGNAL_GLYPHS[3 + ((c + r) % 3)];
            fb.fgBuf[idx] = FG.GHOST;
            fb.attrBuf[idx] = ATTR_DIM;
          }
        }
      }
    }
  }
}

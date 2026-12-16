import { glState } from './glState';
import {
  SCENE_BG,
  ATTR_BOLD,
  ATTR_DIM,
  ATTR_UNDERLINE,
  type AsciiFramebuffer,
} from '../tui/framebuffer';
import { GlyphAtlas } from '../tui/atlas';
import type { DamageSpan, FrameDamage } from '../tui/damage';
import type { GridMetrics } from '../tui/grid';
import type { TuiTheme } from '../tui/palette';
import type { CrtSettings, HudFrame, Renderer, RenderStats } from './types';
import type { TerminalPass } from './crt';

export class Canvas2DRenderer implements Renderer {
  readonly name = 'canvas2d' as const;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private output: CanvasRenderingContext2D | null = null;
  private film?: WebGL2RenderingContext;
  private metrics: GridMetrics | null = null;
  private theme: TuiTheme | null = null;
  private atlas: GlyphAtlas | null = null;

  constructor(private readonly crt: TerminalPass) {}

  attach(canvas: HTMLCanvasElement, metrics: GridMetrics, theme: TuiTheme): boolean {
    this.output = canvas.getContext('2d', { alpha: false, desynchronized: true });
    // Keep an unmodified grid for incremental damage, including under menus.
    const ctx = document.createElement('canvas').getContext('2d', { alpha: false });
    if (!ctx || !this.output) return false;
    const fx = document.createElement('canvas').getContext('webgl2', { alpha: true, antialias: false, depth: false });
    if (fx && this.crt.attach(fx)) this.film = fx;
    this.canvas = canvas;
    this.ctx = ctx;
    this.theme = theme;
    this.resize(metrics);
    return true;
  }

  resize(metrics: GridMetrics): void {
    this.metrics = metrics;
    for (const surface of [this.canvas, this.ctx?.canvas, this.film?.canvas]) {
      if (!surface) continue;
      surface.width = metrics.pixelW;
      surface.height = metrics.pixelH;
    }
    this.atlas = new GlyphAtlas(metrics.cellW, metrics.cellH, metrics.dpr);
  }

  setTheme(theme: TuiTheme): void {
    this.theme = theme;
    this.atlas?.clearTintCache();
  }

  rebuildAtlas(): void {
    if (!this.metrics) return;
    this.atlas = new GlyphAtlas(this.metrics.cellW, this.metrics.cellH, this.metrics.dpr);
  }

  render(fb: AsciiFramebuffer, damage: FrameDamage): RenderStats {
    const t0 = performance.now();
    const ctx = this.ctx;
    const metrics = this.metrics;
    const theme = this.theme;
    const atlas = this.atlas;
    if (!ctx || !metrics || !theme || !atlas) {
      return { backend: 'canvas2d', drawCalls: 0, uploadedCells: 0, lastFrameMs: 0 };
    }

    const cols = fb.cols;
    const rows = fb.rows;
    const colPx = metrics.colPx;
    const rowPx = metrics.rowPx;

    let spans: readonly DamageSpan[];
    if (damage.full || fb.scene) {
      // Paint outer border margin in void bg
      ctx.fillStyle = theme.bg[0];
      ctx.fillRect(0, 0, metrics.pixelW, metrics.pixelH);
      const fullSpans: DamageSpan[] = [];
      for (let r = 0; r < rows; r++) {
        fullSpans.push({ row: r, startCol: 0, endCol: cols });
      }
      spans = fullSpans;
    } else {
      spans = damage.spans;
    }

    let drawOps = 0;
    const cellPxW = atlas.cellPxW;
    const cellPxH = atlas.cellPxH;
    const colsPerSheet = atlas.colsPerSheet;
    const regLut = atlas.tables.regLut;

    ctx.imageSmoothingEnabled = false;
    if (fb.scene) {
      ctx.drawImage(fb.scene, colPx[0]!, rowPx[0]!, colPx[cols]! - colPx[0]!, rowPx[rows]! - rowPx[0]!);
      drawOps++;
    }

    for (let s = 0; s < spans.length; s++) {
      const sp = spans[s];
      const r = sp.row;
      if (r < 0 || r >= rows) continue;
      const y0 = rowPx[r];
      const cellH = rowPx[r + 1] - y0;
      const rowBase = r * cols;

      // 1. Run-length batched background fills
      let c = sp.startCol;
      while (c < sp.endCol) {
        const bgIdx = fb.bgBuf[rowBase + c];
        let runEnd = c + 1;
        while (runEnd < sp.endCol && fb.bgBuf[rowBase + runEnd] === bgIdx) {
          runEnd++;
        }
        if (bgIdx === SCENE_BG && fb.scene) {
          c = runEnd;
          continue;
        }
        ctx.fillStyle = theme.bg[bgIdx] ?? theme.bg[0];
        ctx.fillRect(colPx[c], y0, colPx[runEnd] - colPx[c], cellH);
        drawOps++;
        c = runEnd;
      }

      // 2. Glyph blits
      for (let col = sp.startCol; col < sp.endCol; col++) {
        const idx = rowBase + col;
        const cp = fb.charBuf[idx];
        const attr = fb.attrBuf[idx];
        const fgIdx = fb.fgBuf[idx];
        const x0 = colPx[col];
        const cw = colPx[col + 1] - x0;

        if (cp !== 32) {
          const glyphIdx = regLut[cp];
          if (glyphIdx >= 0) {
            const isBold = (attr & ATTR_BOLD) !== 0;
            const hex = theme.fg[fgIdx] ?? theme.fg[2];
            const sheet = atlas.getTintedSheet(hex, isBold);
            const sx = (glyphIdx % colsPerSheet) * cellPxW;
            const sy = Math.floor(glyphIdx / colsPerSheet) * cellPxH;
            const isDim = (attr & ATTR_DIM) !== 0;
            if (isDim) ctx.globalAlpha = 0.58;
            ctx.drawImage(sheet, sx, sy, cellPxW, cellPxH, x0, y0, cw, cellH);
            if (isDim) ctx.globalAlpha = 1;
            drawOps++;
          }
        }

        if ((attr & ATTR_UNDERLINE) !== 0) {
          const ulH = Math.max(1, Math.round(metrics.dpr));
          ctx.fillStyle = theme.fg[fgIdx] ?? theme.fg[6];
          ctx.fillRect(x0, y0 + cellH - ulH, cw, ulH);
          drawOps++;
        }
      }
    }

    // 3. True-hex custom color swatches
    for (let i = 0; i < fb.customSwatches.length; i++) {
      const sw = fb.customSwatches[i];
      if (sw.row < 0 || sw.row >= rows || sw.col < 0 || sw.col >= cols) continue;
      const x0 = colPx[sw.col];
      const x1 = colPx[Math.min(cols, sw.col + sw.wCols)];
      const y0 = rowPx[sw.row];
      const y1 = rowPx[sw.row + 1];
      const pad = Math.max(1, Math.round(metrics.dpr * 2));
      ctx.fillStyle = sw.hex;
      ctx.fillRect(x0 + pad, y0 + pad, Math.max(2, x1 - x0 - pad * 2), Math.max(2, y1 - y0 - pad * 2));
      drawOps++;
    }

    return {
      backend: 'canvas2d',
      drawCalls: drawOps,
      uploadedCells: damage.changedCells,
      lastFrameMs: performance.now() - t0,
    };
  }

  present(settings: CrtSettings, now: number, trace: number, hud?: HudFrame) {
    if (!this.output || !this.ctx || !this.theme) return;
    this.output.drawImage(this.ctx.canvas, 0, 0);
    if (hud) this.output.drawImage(hud.pixels, 0, this.output.canvas.height - hud.pixels.height);
    const gl = this.film;
    if (!gl || !settings.enabled) return;
    glState(gl).viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    glState(gl).clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.crt.render(settings, this.theme, now, trace);
    this.output.drawImage(gl.canvas, 0, 0);
  }

  dispose(): void {
    this.film = undefined;
    this.output = null;
    this.atlas?.clearTintCache();
    this.atlas = null;
    this.ctx = null;
    this.canvas = null;
  }
}

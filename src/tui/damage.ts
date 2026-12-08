import type { AsciiFramebuffer, CustomColorSwatch } from './framebuffer';

export interface DamageSpan {
  readonly row: number;
  readonly startCol: number;
  readonly endCol: number;
}

export type FrameDamage =
  | { readonly full: true; readonly changedCells: number; readonly hasSwatches: boolean }
  | { readonly full: false; readonly spans: readonly DamageSpan[]; readonly changedCells: number; readonly hasSwatches: boolean };

const MAX_SPANS = 512;
const FULL_THRESHOLD_RATIO = 0.28;

export class FrameDamageTracker {
  private cols = 0;
  private rows = 0;
  private prevChar = new Uint16Array(0);
  private prevFg = new Uint8Array(0);
  private prevBg = new Uint8Array(0);
  private prevAttr = new Uint8Array(0);
  private prevSwatches: CustomColorSwatch[] = [];
  private hasBaseline = false;

  invalidate(): void {
    this.hasBaseline = false;
  }

  diff(fb: AsciiFramebuffer): FrameDamage {
    const total = fb.cols * fb.rows;
    const hasSwatches = fb.customSwatches.length > 0 || this.prevSwatches.length > 0;

    if (!this.hasBaseline || this.cols !== fb.cols || this.rows !== fb.rows) {
      this.captureBaseline(fb);
      return { full: true, changedCells: total, hasSwatches };
    }

    const cols = fb.cols;
    const rows = fb.rows;
    const maxChanged = Math.floor(total * FULL_THRESHOLD_RATIO);

    // Pre-mark rows affected by added/removed/moved custom swatches
    const swatchMarks = new Uint8Array(total);
    let swatchChanged = false;
    if (this.swatchesDiffer(this.prevSwatches, fb.customSwatches)) {
      swatchChanged = true;
      for (const s of this.prevSwatches) {
        this.markSwatch(swatchMarks, cols, rows, s);
      }
      for (const s of fb.customSwatches) {
        this.markSwatch(swatchMarks, cols, rows, s);
      }
    }

    // 32-bit word views for fast-skipping 4 byte-aligned cells (fg/bg/attr) + 2 u16 chars
    const curFg32 = new Uint32Array(fb.fgBuf.buffer, fb.fgBuf.byteOffset, total >> 2);
    const prevFg32 = new Uint32Array(this.prevFg.buffer, this.prevFg.byteOffset, total >> 2);
    const curBg32 = new Uint32Array(fb.bgBuf.buffer, fb.bgBuf.byteOffset, total >> 2);
    const prevBg32 = new Uint32Array(this.prevBg.buffer, this.prevBg.byteOffset, total >> 2);
    const curAttr32 = new Uint32Array(fb.attrBuf.buffer, fb.attrBuf.byteOffset, total >> 2);
    const prevAttr32 = new Uint32Array(this.prevAttr.buffer, this.prevAttr.byteOffset, total >> 2);
    const curChar32 = new Uint32Array(fb.charBuf.buffer, fb.charBuf.byteOffset, total >> 1);
    const prevChar32 = new Uint32Array(this.prevChar.buffer, this.prevChar.byteOffset, total >> 1);
    const sw32 = new Uint32Array(swatchMarks.buffer, swatchMarks.byteOffset, total >> 2);

    const spans: DamageSpan[] = [];
    let changedCells = 0;

    for (let r = 0; r < rows; r++) {
      const rowBase = r * cols;
      let c = 0;
      let spanStart = -1;

      while (c < cols) {
        const idx = rowBase + c;
        // Fast-skip 4 cells at a time when 4-aligned
        if ((idx & 3) === 0 && c + 4 <= cols) {
          const w4 = idx >> 2;
          const w2 = idx >> 1;
          if (
            curFg32[w4] === prevFg32[w4] &&
            curBg32[w4] === prevBg32[w4] &&
            curAttr32[w4] === prevAttr32[w4] &&
            curChar32[w2] === prevChar32[w2] &&
            curChar32[w2 + 1] === prevChar32[w2 + 1] &&
            (!swatchChanged || sw32[w4] === 0)
          ) {
            if (spanStart !== -1) {
              spans.push({ row: r, startCol: spanStart, endCol: c });
              spanStart = -1;
              if (spans.length > MAX_SPANS) {
                this.captureBaseline(fb);
                return { full: true, changedCells: total, hasSwatches };
              }
            }
            c += 4;
            continue;
          }
        }

        const dirty =
          fb.charBuf[idx] !== this.prevChar[idx] ||
          fb.fgBuf[idx] !== this.prevFg[idx] ||
          fb.bgBuf[idx] !== this.prevBg[idx] ||
          fb.attrBuf[idx] !== this.prevAttr[idx] ||
          (swatchChanged && swatchMarks[idx] !== 0);

        if (dirty) {
          if (spanStart === -1) spanStart = c;
          changedCells++;
          if (changedCells > maxChanged) {
            this.captureBaseline(fb);
            return { full: true, changedCells: total, hasSwatches };
          }
        } else if (spanStart !== -1) {
          spans.push({ row: r, startCol: spanStart, endCol: c });
          spanStart = -1;
          if (spans.length > MAX_SPANS) {
            this.captureBaseline(fb);
            return { full: true, changedCells: total, hasSwatches };
          }
        }
        c++;
      }

      if (spanStart !== -1) {
        spans.push({ row: r, startCol: spanStart, endCol: cols });
        if (spans.length > MAX_SPANS) {
          this.captureBaseline(fb);
          return { full: true, changedCells: total, hasSwatches };
        }
      }
    }

    this.captureBaseline(fb);
    return {
      full: false,
      spans,
      changedCells,
      hasSwatches: fb.customSwatches.length > 0,
    };
  }

  private captureBaseline(fb: AsciiFramebuffer): void {
    const total = fb.cols * fb.rows;
    if (this.cols !== fb.cols || this.rows !== fb.rows) {
      this.cols = fb.cols;
      this.rows = fb.rows;
      this.prevChar = new Uint16Array(total);
      this.prevFg = new Uint8Array(total);
      this.prevBg = new Uint8Array(total);
      this.prevAttr = new Uint8Array(total);
    }
    this.prevChar.set(fb.charBuf);
    this.prevFg.set(fb.fgBuf);
    this.prevBg.set(fb.bgBuf);
    this.prevAttr.set(fb.attrBuf);
    this.prevSwatches = fb.customSwatches.map((s) => ({ ...s }));
    this.hasBaseline = true;
  }

  private swatchesDiffer(
    a: readonly CustomColorSwatch[],
    b: readonly CustomColorSwatch[],
  ): boolean {
    if (a.length !== b.length) return true;
    for (let i = 0; i < a.length; i++) {
      if (
        a[i].col !== b[i].col ||
        a[i].row !== b[i].row ||
        a[i].wCols !== b[i].wCols ||
        a[i].hex !== b[i].hex
      ) {
        return true;
      }
    }
    return false;
  }

  private markSwatch(
    marks: Uint8Array,
    cols: number,
    rows: number,
    s: CustomColorSwatch,
  ): void {
    if (s.row < 0 || s.row >= rows) return;
    const c0 = Math.max(0, s.col);
    const c1 = Math.min(cols, s.col + s.wCols);
    const base = s.row * cols;
    for (let c = c0; c < c1; c++) {
      marks[base + c] = 1;
    }
  }
}

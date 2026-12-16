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

// A framebuffer replaces its planes on resize. Cache the exact view so
// switching between two framebuffers or subranges cannot alias a baseline.
const wordViews = new WeakMap<Uint8Array | Uint16Array, Uint32Array>();
function words(plane: Uint8Array | Uint16Array) {
  let view = wordViews.get(plane);
  if (!view) {
    view = new Uint32Array(plane.buffer, plane.byteOffset, plane.byteLength >>> 2);
    wordViews.set(plane, view);
  }
  return view;
}

export class FrameDamageTracker {
  private swatchMarks = new Uint8Array(0);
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
    const swatchMarks = this.swatchMarks;
    let swatchChanged = false;
    if (this.swatchesDiffer(this.prevSwatches, fb.customSwatches)) {
      swatchChanged = true;
      swatchMarks.fill(0);
      for (const s of this.prevSwatches) {
        this.markSwatch(swatchMarks, cols, rows, s);
      }
      for (const s of fb.customSwatches) {
        this.markSwatch(swatchMarks, cols, rows, s);
      }
    }

    // 32-bit word views for fast-skipping 4 byte-aligned cells (fg/bg/attr) + 2 u16 chars
    const curFg32 = words(fb.fgBuf);
    const prevFg32 = words(this.prevFg);
    const curBg32 = words(fb.bgBuf);
    const prevBg32 = words(this.prevBg);
    const curAttr32 = words(fb.attrBuf);
    const prevAttr32 = words(this.prevAttr);
    const curChar32 = words(fb.charBuf);
    const prevChar32 = words(this.prevChar);
    const sw32 = words(swatchMarks);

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

    if (changedCells || swatchChanged) this.captureBaseline(fb);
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
      this.swatchMarks = new Uint8Array(total);
      this.prevFg = new Uint8Array(total);
      this.prevBg = new Uint8Array(total);
      this.prevAttr = new Uint8Array(total);
    }
    this.prevChar.set(fb.charBuf);
    this.prevFg.set(fb.fgBuf);
    this.prevBg.set(fb.bgBuf);
    this.prevAttr.set(fb.attrBuf);
    // Swatches are immutable. The framebuffer only clears its list.
    this.prevSwatches.length = fb.customSwatches.length;
    for (let i = 0; i < fb.customSwatches.length; i++) this.prevSwatches[i] = fb.customSwatches[i]!;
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

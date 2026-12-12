import { BG, FG, type BgIndex, type FgIndex } from './palette';
import { truncateText, wrapText } from './grid';

// The first ten background keys index the theme. This key samples the scene texture
// underneath a cell, so normal glyphs and hit regions work over pixel art.
export const SCENE_BG = 10;

export const ATTR_NONE = 0;
export const ATTR_BOLD = 1;
export const ATTR_DIM = 2;
export const ATTR_UNDERLINE = 4;
export const ATTR_ITALIC_TINT = 8;

export type BoxStyle = 'single' | 'double' | 'rounded';

export interface CustomColorSwatch {
  readonly col: number;
  readonly row: number;
  readonly hex: string;
  readonly wCols: number;
}

export interface FramebufferSnapshot {
  readonly cols: number;
  readonly rows: number;
  readonly charBuf: Uint16Array;
  readonly fgBuf: Uint8Array;
  readonly bgBuf: Uint8Array;
  readonly attrBuf: Uint8Array;
  readonly contentMask: Uint8Array;
  readonly customSwatches: CustomColorSwatch[];
}

const BOX_GLYPHS: Record<
  BoxStyle,
  { tl: number; tr: number; bl: number; br: number; h: number; v: number }
> = {
  single: {
    tl: 0x250c, // ┌
    tr: 0x2510, // ┐
    bl: 0x2514, // └
    br: 0x2518, // ┘
    h: 0x2500,  // ─
    v: 0x2502,  // │
  },
  double: {
    tl: 0x2554, // ╔
    tr: 0x2557, // ╗
    bl: 0x255a, // ╚
    br: 0x255d, // ╝
    h: 0x2550,  // ═
    v: 0x2551,  // ║
  },
  rounded: {
    tl: 0x256d, // ╭
    tr: 0x256e, // ╮
    bl: 0x2570, // ╰
    br: 0x256f, // ╯
    h: 0x2500,  // ─
    v: 0x2502,  // │
  },
};

const FRAC_BLOCKS = [' ', '▏', '▎', '▍', '▌', '▋', '▊', '▉', '█'];

// Braille dot bitmasks for (dx in 0..1, dy in 0..3)
const BRAILLE_BITS: readonly (readonly [number, number])[] = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
];

export class AsciiFramebuffer {
  cols: number;
  rows: number;
  charBuf: Uint16Array;
  fgBuf: Uint8Array;
  bgBuf: Uint8Array;
  attrBuf: Uint8Array;
  contentMask: Uint8Array;
  customSwatches: CustomColorSwatch[] = [];
  scene: HTMLCanvasElement | null = null;

  constructor(cols: number, rows: number) {
    this.cols = Math.max(1, cols);
    this.rows = Math.max(1, rows);
    const len = this.cols * this.rows;
    this.charBuf = new Uint16Array(len);
    this.fgBuf = new Uint8Array(len);
    this.bgBuf = new Uint8Array(len);
    this.attrBuf = new Uint8Array(len);
    this.contentMask = new Uint8Array(len);
    this.clear();
  }

  get size(): number {
    return this.cols * this.rows;
  }

  resize(cols: number, rows: number): void {
    const nextCols = Math.max(1, cols);
    const nextRows = Math.max(1, rows);
    if (nextCols === this.cols && nextRows === this.rows) {
      this.clear();
      return;
    }
    this.cols = nextCols;
    this.rows = nextRows;
    const len = nextCols * nextRows;
    this.charBuf = new Uint16Array(len);
    this.fgBuf = new Uint8Array(len);
    this.bgBuf = new Uint8Array(len);
    this.attrBuf = new Uint8Array(len);
    this.contentMask = new Uint8Array(len);
    this.clear();
  }

  clear(bg: BgIndex = BG.VOID, fg: FgIndex = FG.BODY): void {
    this.charBuf.fill(32);
    this.fgBuf.fill(fg);
    this.bgBuf.fill(bg);
    this.attrBuf.fill(ATTR_NONE);
    this.contentMask.fill(0);
    this.customSwatches.length = 0;
    this.scene = null;
  }

  cloneSnapshot(): FramebufferSnapshot {
    return {
      cols: this.cols,
      rows: this.rows,
      charBuf: new Uint16Array(this.charBuf),
      fgBuf: new Uint8Array(this.fgBuf),
      // Transitions store cells only. Never sample a previous scene after a screen change.
      bgBuf: this.scene ? this.bgBuf.map(bg => bg === SCENE_BG ? BG.VOID : bg) : new Uint8Array(this.bgBuf),
      attrBuf: new Uint8Array(this.attrBuf),
      contentMask: new Uint8Array(this.contentMask),
      customSwatches: this.customSwatches.map((s) => ({ ...s })),
    };
  }

  copyFrom(snap: FramebufferSnapshot): void {
    if (snap.cols !== this.cols || snap.rows !== this.rows) {
      this.resize(snap.cols, snap.rows);
    }
    this.scene = null;
    this.charBuf.set(snap.charBuf);
    this.fgBuf.set(snap.fgBuf);
    this.bgBuf.set(snap.bgBuf);
    this.attrBuf.set(snap.attrBuf);
    this.contentMask.set(snap.contentMask);
    this.customSwatches = snap.customSwatches.map((s) => ({ ...s }));
  }

  setCell(
    col: number,
    row: number,
    code: number,
    fg: number,
    bg?: number,
    attr = ATTR_NONE,
    markContent = true,
  ): void {
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return;
    const idx = row * this.cols + col;
    this.charBuf[idx] = code;
    this.fgBuf[idx] = fg;
    if (bg !== undefined) this.bgBuf[idx] = bg;
    this.attrBuf[idx] = attr;
    if (markContent) this.contentMask[idx] = 1;
  }

  setChar(
    col: number,
    row: number,
    ch: string,
    fg: number,
    bg?: number,
    attr = ATTR_NONE,
    markContent = true,
  ): void {
    if (ch.length === 0) return;
    this.setCell(col, row, ch.charCodeAt(0), fg, bg, attr, markContent);
  }

  fillRect(
    col: number,
    row: number,
    w: number,
    h: number,
    bg: number,
    fg: number = FG.BODY,
    code = 32,
    markContent = true,
  ): void {
    const x0 = Math.max(0, col);
    const y0 = Math.max(0, row);
    const x1 = Math.min(this.cols, col + w);
    const y1 = Math.min(this.rows, row + h);
    if (x0 >= x1 || y0 >= y1) return;
    for (let r = y0; r < y1; r++) {
      let idx = r * this.cols + x0;
      for (let c = x0; c < x1; c++, idx++) {
        this.charBuf[idx] = code;
        this.fgBuf[idx] = fg;
        this.bgBuf[idx] = bg;
        this.attrBuf[idx] = ATTR_NONE;
        if (markContent) this.contentMask[idx] = 1;
      }
    }
  }

  drawText(
    col: number,
    row: number,
    text: string,
    fg: number,
    bg?: number,
    attr = ATTR_NONE,
    maxCols?: number,
  ): number {
    if (row < 0 || row >= this.rows) return 0;
    const normalized = text.includes('\t') ? text.replace(/\t/g, '  ') : text;
    const clipped = maxCols !== undefined ? truncateText(normalized, maxCols) : normalized;
    let written = 0;
    for (let i = 0; i < clipped.length; i++) {
      const c = col + i;
      if (c >= this.cols) break;
      if (c >= 0) {
        const idx = row * this.cols + c;
        this.charBuf[idx] = clipped.charCodeAt(i);
        this.fgBuf[idx] = fg;
        if (bg !== undefined) this.bgBuf[idx] = bg;
        this.attrBuf[idx] = attr;
        this.contentMask[idx] = 1;
        written++;
      }
    }
    return written;
  }

  drawAlignedText(
    col: number,
    row: number,
    width: number,
    text: string,
    align: 'left' | 'center' | 'right',
    fg: number,
    bg?: number,
    attr = ATTR_NONE,
  ): void {
    const clipped = truncateText(text, width);
    let startCol = col;
    if (align === 'center') {
      startCol = col + Math.floor((width - clipped.length) / 2);
    } else if (align === 'right') {
      startCol = col + Math.max(0, width - clipped.length);
    }
    this.drawText(startCol, row, clipped, fg, bg, attr);
  }

  drawWrappedText(
    col: number,
    row: number,
    maxWidth: number,
    maxRows: number,
    text: string,
    fg: number,
    bg?: number,
    attr = ATTR_NONE,
    align: 'left' | 'center' | 'right' = 'left',
  ): number {
    if (maxWidth <= 0 || maxRows <= 0) return 0;
    const lines = wrapText(text, maxWidth);
    const count = Math.min(lines.length, maxRows);
    for (let i = 0; i < count; i++) {
      this.drawAlignedText(col, row + i, maxWidth, lines[i], align, fg, bg, attr);
    }
    return count;
  }

  drawBox(
    col: number,
    row: number,
    w: number,
    h: number,
    borderFg: number = FG.BORDER,
    fillBg?: number,
    style: BoxStyle = 'single',
    title?: string,
    titleFg: number = FG.BRIGHT,
  ): void {
    if (w < 2 || h < 2) return;
    const g = BOX_GLYPHS[style];

    // Fill strictly the interior so border cells do not leave half-cell bg fringes
    if (fillBg !== undefined && w > 2 && h > 2) {
      this.fillRect(col + 1, row + 1, w - 2, h - 2, fillBg, FG.BODY, 32, true);
    }

    // Corners
    this.setCell(col, row, g.tl, borderFg, undefined, ATTR_NONE, true);
    this.setCell(col + w - 1, row, g.tr, borderFg, undefined, ATTR_NONE, true);
    this.setCell(col, row + h - 1, g.bl, borderFg, undefined, ATTR_NONE, true);
    this.setCell(col + w - 1, row + h - 1, g.br, borderFg, undefined, ATTR_NONE, true);

    // Top & bottom edges
    for (let c = col + 1; c < col + w - 1; c++) {
      this.setCell(c, row, g.h, borderFg, undefined, ATTR_NONE, true);
      this.setCell(c, row + h - 1, g.h, borderFg, undefined, ATTR_NONE, true);
    }

    // Left & right edges
    for (let r = row + 1; r < row + h - 1; r++) {
      this.setCell(col, r, g.v, borderFg, undefined, ATTR_NONE, true);
      this.setCell(col + w - 1, r, g.v, borderFg, undefined, ATTR_NONE, true);
    }

    if (title && w > 4) {
      const label = ` ${truncateText(title, w - 5)} `;
      this.drawText(col + 2, row, label, titleFg, undefined, ATTR_BOLD);
    }
  }

  drawRule(
    col: number,
    row: number,
    w: number,
    fg: number = FG.BORDER,
    code = 0x2500,
    bg?: number,
  ): void {
    for (let i = 0; i < w; i++) {
      this.setCell(col + i, row, code, fg, bg, ATTR_NONE, true);
    }
  }

  drawAccentBar(
    col: number,
    row: number,
    h: number,
    fg: number = FG.ACCENT,
    bg?: number,
  ): void {
    for (let i = 0; i < h; i++) {
      this.setCell(col, row + i, 0x258e, fg, bg, ATTR_NONE, true); // ▎
    }
  }

  drawInvertedPlate(
    col: number,
    row: number,
    label: string,
    plateBg: number = BG.ACCENT,
    plateFg: number = FG.INVERT_FG,
    bold = true,
    maxCols?: number,
  ): number {
    const innerLabel = maxCols !== undefined ? truncateText(label, Math.max(1, maxCols - 2)) : label;
    const padded = ` ${innerLabel} `;
    return this.drawText(col, row, padded, plateFg, plateBg, bold ? ATTR_BOLD : ATTR_NONE, maxCols);
  }

  drawProgressBar(
    col: number,
    row: number,
    w: number,
    ratio: number,
    fillFg: number,
    emptyFg: number = FG.GHOST,
    bg?: number,
  ): void {
    if (w <= 0) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    const exact = clamped * w;
    const fullCells = Math.floor(exact);
    const fracIndex = Math.round((exact - fullCells) * 8);

    for (let i = 0; i < w; i++) {
      if (i < fullCells) {
        this.setCell(col + i, row, 0x2588, fillFg, bg, ATTR_NONE, true); // █
      } else if (i === fullCells && fracIndex > 0) {
        this.setCell(
          col + i,
          row,
          FRAC_BLOCKS[Math.min(8, fracIndex)].charCodeAt(0),
          fillFg,
          bg,
          ATTR_NONE,
          true,
        );
      } else {
        this.setCell(col + i, row, 0x2591, emptyFg, bg, ATTR_NONE, true); // ░
      }
    }
  }

  drawBrailleChart(
    col: number,
    row: number,
    w: number,
    h: number,
    values: readonly number[],
    fg: number,
    bg?: number,
    maxVal?: number,
  ): void {
    if (w <= 0 || h <= 0) return;
    const subW = w * 2;
    const subH = h * 4;
    const peak = maxVal !== undefined
      ? Math.max(1e-6, maxVal)
      : Math.max(1e-6, ...values);

    const grid = new Uint8Array(w * h);
    const sampleCount = values.length;

    if (sampleCount > 0) {
      for (let sx = 0; sx < subW; sx++) {
        const valIdx = sampleCount === 1
          ? 0
          : Math.min(sampleCount - 1, Math.floor((sx / (subW - 1)) * (sampleCount - 1)));
        const norm = Math.max(0, Math.min(1, values[valIdx] / peak));
        const fillHeight = Math.round(norm * (subH - 1));
        const topY = subH - 1 - fillHeight;
        for (let sy = topY; sy < subH; sy++) {
          const cellX = sx >> 1;
          const cellY = sy >> 2;
          const dx = sx & 1;
          const dy = sy & 3;
          grid[cellY * w + cellX] |= BRAILLE_BITS[dy][dx];
        }
      }
    }

    for (let cy = 0; cy < h; cy++) {
      for (let cx = 0; cx < w; cx++) {
        const mask = grid[cy * w + cx];
        const code = mask === 0 ? 0x2800 : 0x2800 + mask;
        this.setCell(col + cx, row + cy, code, mask === 0 ? FG.GHOST : fg, bg, ATTR_NONE, true);
      }
    }
  }

  addSwatch(col: number, row: number, hex: string, wCols = 2): void {
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return;
    const clampedW = Math.min(wCols, this.cols - col);
    if (clampedW <= 0) return;
    this.customSwatches.push({ col, row, hex, wCols: clampedW });
    for (let c = col; c < col + clampedW; c++) {
      this.contentMask[row * this.cols + c] = 1;
    }
  }
}

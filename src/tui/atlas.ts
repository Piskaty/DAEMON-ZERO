import { ATTR_BOLD, type AsciiFramebuffer } from './framebuffer';

export const BOLD_SLOT_FLAG = 0x8000;
export const SLOT_INDEX_MASK = 0x7fff;

const EXTRA_GLYPHS =
  '·—–•✓✕✗↗↘↙↖←→↑↓↵↪■▪□○●◌◦◆◇◈❖★☆…▲▼◀▶▸◂▾◢◣◥◤⚡♪₿‘’“”«»×÷±°≠≤≥' +
  '┌─┐│└┘├┤┬┴┼═║╔╗╚╝╠╣╦╩╬╭╮╯╰━┃┆░▒▓█▀▄▌▐▎▔▁▕▏▍▋▊▉';

export function buildGlyphCharset(): number[] {
  const seen = new Set<number>();
  const codes: number[] = [];
  const push = (cp: number) => {
    if (cp === 32 || seen.has(cp)) return;
    seen.add(cp);
    codes.push(cp);
  };
  for (let cp = 33; cp <= 126; cp++) push(cp);
  for (const ch of EXTRA_GLYPHS) push(ch.charCodeAt(0));
  for (let cp = 0x2800; cp <= 0x28ff; cp++) push(cp);
  return codes;
}

export const ATLAS_CHARSET = buildGlyphCharset();

export interface GlyphSlotTables {
  readonly regular: Uint16Array;
  readonly bold: Uint16Array;
  readonly regLut: Int16Array;
  readonly boldLut: Int16Array;
  readonly glyphCount: number;
}

export function buildGlyphSlotTables(): GlyphSlotTables {
  const regular = new Uint16Array(65536);
  const bold = new Uint16Array(65536);
  const regLut = new Int16Array(65536);
  const boldLut = new Int16Array(65536);
  regLut.fill(-1);
  boldLut.fill(-1);

  for (let i = 0; i < ATLAS_CHARSET.length; i++) {
    const cp = ATLAS_CHARSET[i];
    const slot1 = i + 1;
    regular[cp] = slot1;
    bold[cp] = slot1 | BOLD_SLOT_FLAG;
    regLut[cp] = i;
    boldLut[cp] = i;
  }

  return {
    regular,
    bold,
    regLut,
    boldLut,
    glyphCount: ATLAS_CHARSET.length,
  };
}

export const SHARED_SLOT_TABLES = buildGlyphSlotTables();

export function packCells(
  fb: AsciiFramebuffer,
  out: Uint32Array,
  start = 0,
  end = fb.size,
  tables: GlyphSlotTables = SHARED_SLOT_TABLES,
): void {
  const charBuf = fb.charBuf;
  const fgBuf = fb.fgBuf;
  const bgBuf = fb.bgBuf;
  const attrBuf = fb.attrBuf;
  const reg = tables.regular;
  const bld = tables.bold;
  const clampedEnd = Math.min(end, fb.size, out.length);

  for (let i = Math.max(0, start); i < clampedEnd; i++) {
    const attr = attrBuf[i];
    const cp = charBuf[i];
    const slot = (attr & ATTR_BOLD) !== 0 ? bld[cp] : reg[cp];
    out[i] =
      slot |
      ((fgBuf[i] & 0x0f) << 16) |
      ((bgBuf[i] & 0x0f) << 20) |
      ((attr & 0xff) << 24);
  }
}

function drawProceduralGlyph(
  ctx: CanvasRenderingContext2D,
  cp: number,
  x: number,
  y: number,
  w: number,
  h: number,
  dpr: number,
): boolean {
  const stroke = Math.max(1, Math.round(dpr));
  const heavy = Math.max(2, Math.round(dpr * 2));
  const cx = x + Math.floor(w / 2);
  const cy = y + Math.floor(h / 2);
  const r = Math.max(2, Math.min(Math.floor(w * 0.45), Math.floor(h * 0.35)));

  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';

  // Full 256 Braille patterns U+2800..U+28FF
  if (cp >= 0x2800 && cp <= 0x28ff) {
    const bits = cp - 0x2800;
    if (bits === 0) return true;
    const dotW = Math.max(1, Math.floor(w * 0.34));
    const dotH = Math.max(1, Math.floor(h * 0.16));
    const colX = [
      x + Math.floor(w * 0.16),
      x + Math.floor(w * 0.56),
    ];
    const rowY = [
      y + Math.floor(h * 0.08),
      y + Math.floor(h * 0.32),
      y + Math.floor(h * 0.56),
      y + Math.floor(h * 0.80),
    ];
    const dotCoords: readonly [number, number, number][] = [
      [0x01, 0, 0],
      [0x02, 0, 1],
      [0x04, 0, 2],
      [0x08, 1, 0],
      [0x10, 1, 1],
      [0x20, 1, 2],
      [0x40, 0, 3],
      [0x80, 1, 3],
    ];
    for (const [mask, dc, dr] of dotCoords) {
      if ((bits & mask) !== 0) {
        ctx.fillRect(colX[dc], rowY[dr], dotW, dotH);
      }
    }
    return true;
  }

  // Block & fractional block elements
  switch (cp) {
    case 0x2588: // █
      ctx.fillRect(x, y, w, h);
      return true;
    case 0x2580: // ▀
      ctx.fillRect(x, y, w, Math.ceil(h / 2));
      return true;
    case 0x2584: // ▄
      ctx.fillRect(x, y + Math.floor(h / 2), w, Math.ceil(h / 2));
      return true;
    case 0x258c: // ▌
      ctx.fillRect(x, y, Math.ceil(w / 2), h);
      return true;
    case 0x2590: // ▐
      ctx.fillRect(x + Math.floor(w / 2), y, Math.ceil(w / 2), h);
      return true;
    case 0x258f: // ▏ 1/8
      ctx.fillRect(x, y, Math.max(1, Math.round((w * 1) / 8)), h);
      return true;
    case 0x258e: // ▎ 2/8 (accent bar)
      ctx.fillRect(x, y, Math.max(2, Math.round((w * 2) / 8)), h);
      return true;
    case 0x258d: // ▍ 3/8
      ctx.fillRect(x, y, Math.max(2, Math.round((w * 3) / 8)), h);
      return true;
    case 0x258b: // ▋ 5/8
      ctx.fillRect(x, y, Math.round((w * 5) / 8), h);
      return true;
    case 0x258a: // ▊ 6/8
      ctx.fillRect(x, y, Math.round((w * 6) / 8), h);
      return true;
    case 0x2589: // ▉ 7/8
      ctx.fillRect(x, y, Math.round((w * 7) / 8), h);
      return true;
    case 0x2594: // ▔
      ctx.fillRect(x, y, w, Math.max(1, Math.round(h / 8)));
      return true;
    case 0x2581: // ▁
      ctx.fillRect(x, y + h - Math.max(1, Math.round(h / 8)), w, Math.max(1, Math.round(h / 8)));
      return true;
    case 0x2595: // ▕
      ctx.fillRect(x + w - Math.max(1, Math.round(w / 8)), y, Math.max(1, Math.round(w / 8)), h);
      return true;
    case 0x2591: // ░ light shade
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x, y, w, h);
      return true;
    case 0x2592: // ▒ medium shade
      ctx.fillStyle = 'rgba(255,255,255,0.48)';
      ctx.fillRect(x, y, w, h);
      return true;
    case 0x2593: // ▓ dark shade
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(x, y, w, h);
      return true;
    case 0x2506: { // ┆ vertical triple dash (indent guide)
      const dashH = Math.max(2, Math.floor(h / 5));
      for (let d = 0; d < 3; d++) {
        ctx.fillRect(cx, y + Math.floor((d * h) / 3) + 1, stroke, dashH);
      }
      return true;
    }
    case 0x2501: // ━ heavy horizontal
      ctx.fillRect(x, cy - Math.floor(heavy / 2), w, heavy);
      return true;
    case 0x2503: // ┃ heavy vertical
      ctx.fillRect(cx - Math.floor(heavy / 2), y, heavy, h);
      return true;
    default:
      break;
  }

  // Single-line box drawing
  const singleMap: Record<number, { l?: boolean; r?: boolean; u?: boolean; d?: boolean }> = {
    0x2500: { l: true, r: true },             // ─
    0x2502: { u: true, d: true },             // │
    0x250c: { r: true, d: true },             // ┌
    0x2510: { l: true, d: true },             // ┐
    0x2514: { r: true, u: true },             // └
    0x2518: { l: true, u: true },             // ┘
    0x251c: { u: true, d: true, r: true },    // ├
    0x2524: { u: true, d: true, l: true },    // ┤
    0x252c: { l: true, r: true, d: true },    // ┬
    0x2534: { l: true, r: true, u: true },    // ┴
    0x253c: { l: true, r: true, u: true, d: true }, // ┼
  };
  const s = singleMap[cp];
  if (s) {
    const sx = cx - Math.floor(stroke / 2);
    const sy = cy - Math.floor(stroke / 2);
    if (s.l) ctx.fillRect(x, sy, sx - x + stroke, stroke);
    if (s.r) ctx.fillRect(sx, sy, x + w - sx, stroke);
    if (s.u) ctx.fillRect(sx, y, stroke, sy - y + stroke);
    if (s.d) ctx.fillRect(sx, sy, stroke, y + h - sy);
    return true;
  }

  // Rounded corners (╭ ╮ ╯ ╰) using crisp quadratic curves
  if (cp === 0x256d || cp === 0x256e || cp === 0x256f || cp === 0x2570) {
    ctx.lineWidth = stroke;
    const px = cx + (stroke % 2 === 1 ? 0.5 : 0);
    const py = cy + (stroke % 2 === 1 ? 0.5 : 0);
    ctx.beginPath();
    if (cp === 0x256d) {
      // ╭
      ctx.moveTo(x + w, py);
      ctx.lineTo(px + r, py);
      ctx.quadraticCurveTo(px, py, px, py + r);
      ctx.lineTo(px, y + h);
    } else if (cp === 0x256e) {
      // ╮
      ctx.moveTo(x, py);
      ctx.lineTo(px - r, py);
      ctx.quadraticCurveTo(px, py, px, py + r);
      ctx.lineTo(px, y + h);
    } else if (cp === 0x2570) {
      // ╰
      ctx.moveTo(px, y);
      ctx.lineTo(px, py - r);
      ctx.quadraticCurveTo(px, py, px + r, py);
      ctx.lineTo(x + w, py);
    } else {
      // ╯
      ctx.moveTo(px, y);
      ctx.lineTo(px, py - r);
      ctx.quadraticCurveTo(px, py, px - r, py);
      ctx.lineTo(x, py);
    }
    ctx.stroke();
    return true;
  }

  // Double-line box drawing
  const gap = Math.max(1, Math.round(dpr));
  const ox = Math.floor(stroke / 2) + gap;
  const oy = Math.floor(stroke / 2) + gap;
  const drawDouble = (arms: { l?: boolean; r?: boolean; u?: boolean; d?: boolean }) => {
    const xL = cx - ox;
    const xR = cx + ox - stroke + 1;
    const yT = cy - oy;
    const yB = cy + oy - stroke + 1;

    if (arms.l && arms.r && !arms.u && !arms.d) {
      ctx.fillRect(x, yT, w, stroke);
      ctx.fillRect(x, yB, w, stroke);
      return;
    }
    if (arms.u && arms.d && !arms.l && !arms.r) {
      ctx.fillRect(xL, y, stroke, h);
      ctx.fillRect(xR, y, stroke, h);
      return;
    }
    if (arms.l) {
      ctx.fillRect(x, yT, (arms.u ? xL : xR) - x + stroke, stroke);
      ctx.fillRect(x, yB, (arms.d ? xL : xR) - x + stroke, stroke);
    }
    if (arms.r) {
      const topStart = arms.u ? xR : xL;
      const botStart = arms.d ? xR : xL;
      ctx.fillRect(topStart, yT, x + w - topStart, stroke);
      ctx.fillRect(botStart, yB, x + w - botStart, stroke);
    }
    if (arms.u) {
      ctx.fillRect(xL, y, stroke, (arms.l ? yT : yB) - y + stroke);
      ctx.fillRect(xR, y, stroke, (arms.r ? yT : yB) - y + stroke);
    }
    if (arms.d) {
      const leftStart = arms.l ? yB : yT;
      const rightStart = arms.r ? yB : yT;
      ctx.fillRect(xL, leftStart, stroke, y + h - leftStart);
      ctx.fillRect(xR, rightStart, stroke, y + h - rightStart);
    }
  };

  const doubleMap: Record<number, { l?: boolean; r?: boolean; u?: boolean; d?: boolean }> = {
    0x2550: { l: true, r: true },
    0x2551: { u: true, d: true },
    0x2554: { r: true, d: true },
    0x2557: { l: true, d: true },
    0x255a: { r: true, u: true },
    0x255d: { l: true, u: true },
    0x2560: { u: true, d: true, r: true },
    0x2563: { u: true, d: true, l: true },
    0x2566: { l: true, r: true, d: true },
    0x2569: { l: true, r: true, u: true },
    0x256c: { l: true, r: true, u: true, d: true },
  };
  const d = doubleMap[cp];
  if (d) {
    drawDouble(d);
    return true;
  }

  return false;
}

export class GlyphAtlas {
  readonly cellPxW: number;
  readonly cellPxH: number;
  readonly dpr: number;
  readonly colsPerSheet = 32;
  readonly rowsPerSheet: number;
  readonly sheetPxW: number;
  readonly sheetPxH: number;
  readonly tables: GlyphSlotTables = SHARED_SLOT_TABLES;
  readonly regularMask: HTMLCanvasElement;
  readonly boldMask: HTMLCanvasElement;
  private tintedCache = new Map<string, HTMLCanvasElement>();
  private readonly maxTintCache = 64;

  constructor(cellW: number, cellH: number, dpr: number) {
    this.dpr = dpr;
    this.cellPxW = Math.max(4, Math.round(cellW * dpr));
    this.cellPxH = Math.max(8, Math.round(cellH * dpr));
    this.rowsPerSheet = Math.ceil(ATLAS_CHARSET.length / this.colsPerSheet);
    this.sheetPxW = this.colsPerSheet * this.cellPxW;
    this.sheetPxH = this.rowsPerSheet * this.cellPxH;

    this.regularMask = this.bakeMask(400);
    this.boldMask = this.bakeMask(700);
  }

  private bakeMask(weight: 400 | 700): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = this.sheetPxW;
    canvas.height = this.sheetPxH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    ctx.clearRect(0, 0, this.sheetPxW, this.sheetPxH);
    const fontSize = Math.max(9, Math.round(this.cellPxH * 0.72));
    ctx.font = `${weight} ${fontSize}px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';

    for (let i = 0; i < ATLAS_CHARSET.length; i++) {
      const cp = ATLAS_CHARSET[i];
      const gx = (i % this.colsPerSheet) * this.cellPxW;
      const gy = Math.floor(i / this.colsPerSheet) * this.cellPxH;

      const handled = drawProceduralGlyph(ctx, cp, gx, gy, this.cellPxW, this.cellPxH, this.dpr);
      if (!handled) {
        ctx.fillStyle = '#ffffff';
        ctx.fillText(
          String.fromCharCode(cp),
          gx + this.cellPxW / 2,
          gy + this.cellPxH * 0.53,
        );
      }
    }
    return canvas;
  }

  getTintedSheet(hex: string, bold: boolean): HTMLCanvasElement {
    const key = `${bold ? 'b' : 'r'}:${hex}`;
    const existing = this.tintedCache.get(key);
    if (existing) return existing;

    if (this.tintedCache.size >= this.maxTintCache) {
      const firstKey = this.tintedCache.keys().next().value;
      if (firstKey !== undefined) this.tintedCache.delete(firstKey);
    }

    const canvas = document.createElement('canvas');
    canvas.width = this.sheetPxW;
    canvas.height = this.sheetPxH;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(bold ? this.boldMask : this.regularMask, 0, 0);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, this.sheetPxW, this.sheetPxH);
      ctx.globalCompositeOperation = 'source-over';
    }
    this.tintedCache.set(key, canvas);
    return canvas;
  }

  clearTintCache(): void {
    this.tintedCache.clear();
  }
}

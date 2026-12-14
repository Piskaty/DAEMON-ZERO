export interface CellRect {
  readonly col: number;
  readonly row: number;
  readonly w: number;
  readonly h: number;
}

export const MIN_SCENE_COLS = 96;
export const MIN_SCENE_ROWS = 36;

export interface GridMetrics {
  readonly cols: number;
  readonly rows: number;
  readonly cellW: number;
  readonly cellH: number;
  readonly dpr: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly viewportW: number;
  readonly viewportH: number;
  readonly colPx: Int32Array;
  readonly rowPx: Int32Array;
  readonly pixelW: number;
  readonly pixelH: number;
}

export function computeGridMetrics(
  viewportW: number,
  viewportH: number,
  rawDpr = 1,
  dockHeight = 0,
): GridMetrics {
  return gridAtScale(viewportW, viewportH, Math.min(2, Math.max(1, rawDpr)), dockHeight);
}

// Offscreen targets can supersample independently of the display's DPR cap.
export function gridAtScale(
  viewportW: number,
  viewportH: number,
  dpr: number,
  dockHeight = 0,
): GridMetrics {
  const safeW = Math.max(dockHeight ? 280 : 320, Math.floor(viewportW));
  const safeH = Math.max(dockHeight ? 100 : 240, Math.floor(viewportH));
  // Keep the real drawing buffer size for 3D and only inset terminal cells.
  const contentH = safeH - dockHeight;

  let cellW: number;
  let cellH: number;
  if (safeW >= 1024) {
    cellW = 9;
    cellH = 18;
  } else if (safeW >= 640) {
    cellW = 8.5;
    cellH = 17;
  } else {
    cellW = Math.max(7, Math.floor(safeW / 60));
    cellH = Math.round(cellW * 1.92);
  }

  // Fit a full scene in compact windows while keeping glyphs legible.
  // Choose integral line heights so repeated rows stay on pixel boundaries.
  if (safeW >= 640) {
    const fit = Math.floor(Math.min(safeW * 2 / MIN_SCENE_COLS, safeH / MIN_SCENE_ROWS));
    cellH = Math.max(14, Math.min(cellH, fit));
    cellW = cellH / 2;
  }

  if (dockHeight) {
    cellH = contentH < 100 ? 12 : safeW < 360 || contentH < 350 ? 14 : safeW < 960 ? 16 : 18;
    cellW = cellH / 2;
  }
  const cols = Math.max(40, Math.floor(safeW / cellW));
  const rows = Math.max(dockHeight ? 4 : 18, Math.floor(contentH / cellH));
  const offsetX = Math.floor((safeW - cols * cellW) / 2);
  const offsetY = Math.floor((contentH - rows * cellH) / 2);

  const colPx = new Int32Array(cols + 1);
  for (let c = 0; c <= cols; c++) {
    colPx[c] = Math.round((offsetX + c * cellW) * dpr);
  }

  const rowPx = new Int32Array(rows + 1);
  for (let r = 0; r <= rows; r++) {
    rowPx[r] = Math.round((offsetY + r * cellH) * dpr);
  }

  return {
    cols,
    rows,
    cellW,
    cellH,
    dpr,
    offsetX,
    offsetY,
    viewportW: safeW,
    viewportH: safeH,
    colPx,
    rowPx,
    pixelW: Math.round(safeW * dpr),
    pixelH: Math.round(safeH * dpr),
  };
}

export function clientToCell(
  metrics: GridMetrics,
  clientX: number,
  clientY: number,
): { col: number; row: number } {
  const col = Math.floor((clientX - metrics.offsetX) / metrics.cellW);
  const row = Math.floor((clientY - metrics.offsetY) / metrics.cellH);
  return {
    col: Math.max(0, Math.min(metrics.cols - 1, col)),
    row: Math.max(0, Math.min(metrics.rows - 1, row)),
  };
}

export function truncateText(text: string, maxCols: number): string {
  if (maxCols <= 0) return '';
  if (text.length <= maxCols) return text;
  if (maxCols === 1) return '…';
  return text.slice(0, maxCols - 1) + '…';
}

export function wrapText(text: string, maxCols: number): string[] {
  const normalized = text.replace(/\t/g, '  ');
  if (maxCols <= 1) return normalized ? [normalized.slice(0, 1)] : [''];
  const result: string[] = [];
  const paragraphs = normalized.split('\n');
  for (const para of paragraphs) {
    if (para.length === 0) {
      result.push('');
      continue;
    }
    const words = para.split(/(\s+)/);
    let line = '';
    for (const token of words) {
      if (token.length === 0) continue;
      if (line.length + token.length <= maxCols) {
        line += token;
      } else if (token.trim().length === 0) {
        if (line.length > 0) {
          result.push(line);
          line = '';
        }
      } else if (token.length > maxCols) {
        if (line.trim().length > 0) {
          result.push(line.trimEnd());
          line = '';
        }
        let rem = token;
        while (rem.length > maxCols) {
          result.push(rem.slice(0, maxCols));
          rem = rem.slice(maxCols);
        }
        line = rem;
      } else {
        if (line.trim().length > 0) {
          result.push(line.trimEnd());
        }
        line = token.trimStart();
      }
    }
    if (line.length > 0) {
      result.push(line.trimEnd());
    }
  }
  return result.length > 0 ? result : [''];
}

export interface SoftWrapRow {
  readonly lineIdx: number;
  readonly startCol: number;
  readonly endCol: number;
  readonly isContinuation: boolean;
}

/**
 * Lossless soft-wrapping of logical code/log lines into visual rows of at most `maxCols`.
 * Preserves every character offset contiguously so cursor positioning, selection, syntax
 * highlighting, and click-to-column mapping stay 100% exact.
 */
export function buildSoftWrappedLines(
  lines: readonly string[],
  maxCols: number,
): SoftWrapRow[] {
  const width = Math.max(4, maxCols);
  const rows: SoftWrapRow[] = [];

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const line = lines[lineIdx];
    if (line.length <= width) {
      rows.push({
        lineIdx,
        startCol: 0,
        endCol: line.length,
        isContinuation: false,
      });
      continue;
    }

    let start = 0;
    let cont = false;
    while (start < line.length) {
      const remaining = line.length - start;
      if (remaining <= width) {
        rows.push({
          lineIdx,
          startCol: start,
          endCol: line.length,
          isContinuation: cont,
        });
        break;
      }

      // Prefer breaking cleanly after a space, comma, semicolon, or closing brace in the last 35% of the row
      let breakAt = start + width;
      const minBreak = start + Math.max(4, Math.floor(width * 0.65));
      for (let probe = start + width - 1; probe >= minBreak; probe--) {
        const ch = line[probe];
        if (ch === ' ' || ch === ',' || ch === ';' || ch === '}' || ch === ']' || ch === '/') {
          breakAt = probe + 1;
          break;
        }
      }

      rows.push({
        lineIdx,
        startCol: start,
        endCol: breakAt,
        isContinuation: cont,
      });
      start = breakAt;
      cont = true;
    }
  }

  return rows;
}


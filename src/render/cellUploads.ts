import type { FrameDamage } from '../tui/damage';
import type { GridMetrics } from '../tui/grid';

export interface UploadRange {
  start: number;
  end: number; // exclusive
}

const COALESCE_GAP = 32;
const MAX_RANGES = 4;

// Use a single scissor to preserve the instanced draw and its cell indices.
// GRID_VERT clips even bold and underlined glyphs to the rounded cell edges.
export function computeCellScissorInto(
  damage: FrameDamage,
  metrics: GridMetrics,
  out: [number, number, number, number],
): boolean {
  if (damage.full || damage.hasSwatches || !damage.changedCells) return false;
  let left = metrics.cols, right = 0, top = metrics.rows, bottom = 0;
  for (const span of damage.spans) {
    left = Math.min(left, span.startCol);
    right = Math.max(right, span.endCol);
    top = Math.min(top, span.row);
    bottom = Math.max(bottom, span.row + 1);
  }
  if (left >= right || top >= bottom) return false;
  // WebGL starts at bottom left. Cover one extra pixel for shader rounding.
  const { colPx, rowPx, pixelW, pixelH } = metrics;
  const x = Math.max(0, colPx[left]! - 1);
  const y = Math.max(0, pixelH - rowPx[bottom]! - 1);
  const w = Math.min(pixelW, colPx[right]! + 1) - x;
  const h = Math.min(pixelH, pixelH - rowPx[top]! + 1) - y;
  // Prefer a fast full clear for widely scattered changes.
  if (w <= 0 || h <= 0 || w * h >= pixelW * pixelH * 0.75) return false;
  out[0] = x;
  out[1] = y;
  out[2] = w;
  out[3] = h;
  return true;
}

export function computeUploadRanges(
  damage: FrameDamage,
  cols: number,
  totalCells: number,
): UploadRange[] {
  const ranges: UploadRange[] = [];
  ranges.length = computeUploadRangesInto(damage, cols, totalCells, ranges);
  return ranges;
}

// Only the first count entries are live. Retain the rest for future frames.
export function computeUploadRangesInto(
  damage: FrameDamage,
  cols: number,
  totalCells: number,
  ranges: UploadRange[],
): number {
  if (totalCells <= 0) return 0;
  if (damage.full) {
    const first = ranges[0] ??= { start: 0, end: 0 };
    first.start = 0;
    first.end = totalCells;
    return 1;
  }
  let count = 0;
  for (const sp of damage.spans) {
    const start = sp.row * cols + sp.startCol;
    const end = sp.row * cols + sp.endCol;
    if (start >= end) continue;
    const last = ranges[count - 1];
    if (last && (count > MAX_RANGES || start - last.end <= COALESCE_GAP)) {
      last.end = Math.max(last.end, end);
    } else {
      const range = ranges[count++] ??= { start: 0, end: 0 };
      range.start = start;
      range.end = end;
    }
  }
  if (count <= MAX_RANGES) return count;
  ranges[0]!.end = ranges[count - 1]!.end;
  return 1;
}

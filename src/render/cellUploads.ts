import type { FrameDamage } from '../tui/damage';

export interface UploadRange {
  start: number;
  end: number; // exclusive
}

const COALESCE_GAP = 32;
const MAX_RANGES = 4;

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

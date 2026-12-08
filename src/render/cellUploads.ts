import type { FrameDamage } from '../tui/damage';

export interface UploadRange {
  readonly start: number;
  readonly end: number; // exclusive
}

const COALESCE_GAP = 32;
const MAX_RANGES = 4;

export function computeUploadRanges(
  damage: FrameDamage,
  cols: number,
  totalCells: number,
): UploadRange[] {
  if (totalCells <= 0) return [];
  if (damage.full) {
    return [{ start: 0, end: totalCells }];
  }
  if (damage.spans.length === 0) return [];

  const merged: { start: number; end: number }[] = [];
  for (let i = 0; i < damage.spans.length; i++) {
    const sp = damage.spans[i];
    const start = sp.row * cols + sp.startCol;
    const end = sp.row * cols + sp.endCol;
    if (start >= end) continue;
    const last = merged[merged.length - 1];
    if (last && start - last.end <= COALESCE_GAP) {
      if (end > last.end) last.end = end;
    } else {
      merged.push({ start, end });
    }
  }

  if (merged.length <= MAX_RANGES) {
    return merged;
  }

  // Collapse into a single contiguous bounding range to cap GPU bufferSubData calls
  return [
    {
      start: merged[0].start,
      end: merged[merged.length - 1].end,
    },
  ];
}

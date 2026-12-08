export type HitCursor = 'default' | 'pointer' | 'text';

export interface HitRegion {
  readonly id: string;
  readonly col: number;
  readonly row: number;
  readonly wCols: number;
  readonly hRows: number;
  readonly zIndex: number;
  readonly cursor?: HitCursor;
  readonly onClick?: (col: number, row: number, shiftKey: boolean) => void;
  readonly onDoubleClick?: (col: number, row: number) => void;
  readonly onWheel?: (
    deltaY: number,
    col: number,
    row: number,
    deltaX?: number,
    shiftKey?: boolean,
  ) => void;
  readonly onHover?: (col: number, row: number) => void;
  readonly onDrag?: (col: number, row: number) => void;
}

export class HitTestRegistry {
  private regions: HitRegion[] = [];
  hoveredId: string | null = null;
  hoveredCol = -1;
  hoveredRow = -1;

  clear(): void {
    this.regions.length = 0;
  }

  register(region: HitRegion): void {
    this.regions.push(region);
  }

  hitAt(col: number, row: number): HitRegion | null {
    let best: HitRegion | null = null;
    for (let i = 0; i < this.regions.length; i++) {
      const r = this.regions[i];
      if (
        col >= r.col &&
        col < r.col + r.wCols &&
        row >= r.row &&
        row < r.row + r.hRows
      ) {
        if (!best || r.zIndex >= best.zIndex) {
          best = r;
        }
      }
    }
    return best;
  }

  hitWheelAt(col: number, row: number): HitRegion | null {
    let best: HitRegion | null = null;
    for (let i = 0; i < this.regions.length; i++) {
      const r = this.regions[i];
      if (
        r.onWheel &&
        col >= r.col &&
        col < r.col + r.wCols &&
        row >= r.row &&
        row < r.row + r.hRows
      ) {
        if (!best || r.zIndex >= best.zIndex) {
          best = r;
        }
      }
    }
    return best;
  }

  updateHover(col: number, row: number): { changed: boolean; cursor: HitCursor } {
    this.hoveredCol = col;
    this.hoveredRow = row;
    const hit = this.hitAt(col, row);
    const nextId = hit ? hit.id : null;
    const changed = nextId !== this.hoveredId;
    this.hoveredId = nextId;
    if (hit?.onHover) {
      hit.onHover(col, row);
    }
    return {
      changed,
      cursor: hit?.cursor ?? 'default',
    };
  }
}

import { BG, FG } from './palette';
import { ATTR_BOLD, ATTR_NONE, type AsciiFramebuffer } from './framebuffer';
import type { HitTestRegistry } from './hitTest';

export function drawScrollbar(
  fb: AsciiFramebuffer,
  col: number,
  row: number,
  height: number,
  scrollOffset: number,
  visibleCount: number,
  totalCount: number,
  bg?: number,
): void {
  if (height <= 0 || totalCount <= visibleCount) return;
  const maxScroll = Math.max(1, totalCount - visibleCount);
  const thumbH = Math.max(1, Math.round((visibleCount / totalCount) * height));
  const thumbTop = Math.min(
    height - thumbH,
    Math.round((scrollOffset / maxScroll) * (height - thumbH)),
  );

  for (let i = 0; i < height; i++) {
    const isThumb = i >= thumbTop && i < thumbTop + thumbH;
    fb.setCell(
      col,
      row + i,
      isThumb ? 0x2588 : 0x2502, // █ vs │
      isThumb ? FG.MUTED : FG.GHOST,
      bg,
      ATTR_NONE,
      true,
    );
  }
}

export function drawHorizontalScrollbar(
  fb: AsciiFramebuffer,
  hits: HitTestRegistry,
  id: string,
  col: number,
  row: number,
  width: number,
  scrollOffset: number,
  visibleCount: number,
  totalCount: number,
  onScroll: (nextOffset: number) => void,
  zIndex = 4,
  bg: number = BG.WELL,
): void {
  if (width <= 2 || totalCount <= visibleCount) return;
  const maxScroll = Math.max(1, totalCount - visibleCount);
  const clampedOffset = Math.max(0, Math.min(maxScroll, scrollOffset));
  const thumbW = Math.max(2, Math.round((visibleCount / totalCount) * width));
  const thumbLeft = Math.min(
    width - thumbW,
    Math.round((clampedOffset / maxScroll) * (width - thumbW)),
  );
  const isHover = hits.hoveredId === id;

  for (let i = 0; i < width; i++) {
    const isThumb = i >= thumbLeft && i < thumbLeft + thumbW;
    fb.setCell(
      col + i,
      row,
      isThumb ? 0x2501 : 0x2500, // ━ thumb vs ─ track
      isThumb ? (isHover ? FG.ACCENT : FG.MUTED) : FG.GHOST,
      bg,
      ATTR_NONE,
      true,
    );
  }

  const mapColToOffset = (targetCol: number): number => {
    const ratio = Math.max(0, Math.min(1, (targetCol - col) / Math.max(1, width - 1)));
    return Math.round(ratio * maxScroll);
  };

  hits.register({
    id,
    col,
    row,
    wCols: width,
    hRows: 1,
    zIndex,
    cursor: 'pointer',
    onClick: (clickCol) => onScroll(mapColToOffset(clickCol)),
    onDrag: (dragCol) => onScroll(mapColToOffset(dragCol)),
  });
}

export interface TabItem {
  readonly id: string;
  readonly label: string;
  readonly badge?: string;
}

export function drawTabBar(
  fb: AsciiFramebuffer,
  hits: HitTestRegistry,
  col: number,
  row: number,
  maxWidth: number,
  tabs: readonly TabItem[],
  activeId: string,
  onSelect: (id: string) => void,
  zIndex = 2,
  bg: number = BG.SURFACE,
): void {
  fb.fillRect(col, row, maxWidth, 1, bg, FG.MUTED);
  // Check if padded tabs fit; if tight, fall back to compact single-space separation
  const paddedTotal = tabs.reduce(
    (sum, t) => sum + (t.badge ? `${t.label}(${t.badge})` : t.label).length + 3,
    1,
  );
  const compact = paddedTotal > maxWidth;
  let cursor = col + (compact ? 0 : 1);
  for (const tab of tabs) {
    const text = tab.badge ? `${tab.label}(${tab.badge})` : tab.label;
    const plate = compact ? ` ${text}` : ` ${text} `;
    if (cursor + plate.length > col + maxWidth) break;
    const isActive = tab.id === activeId;
    const hitId = `tab:${tab.id}:${row}:${cursor}`;
    const isHover = hits.hoveredId === hitId;
    fb.drawText(
      cursor,
      row,
      plate,
      isActive ? FG.INVERT_FG : isHover ? FG.BRIGHT : FG.MUTED,
      isActive ? BG.ACCENT : isHover ? BG.ELEVATED : bg,
      isActive ? ATTR_BOLD : ATTR_NONE,
    );
    hits.register({
      id: hitId,
      col: cursor,
      row,
      wCols: plate.length,
      hRows: 1,
      zIndex,
      cursor: 'pointer',
      onClick: () => onSelect(tab.id),
    });
    cursor += plate.length + (compact ? 1 : 1);
  }
}

export function drawModalDimmer(fb: AsciiFramebuffer): void {
  const total = fb.size;
  for (let i = 0; i < total; i++) {
    fb.fgBuf[i] = FG.GHOST;
    fb.bgBuf[i] = BG.VOID;
    fb.attrBuf[i] = ATTR_NONE;
  }
  fb.customSwatches.length = 0;
}

export function drawSliderRow(
  fb: AsciiFramebuffer,
  hits: HitTestRegistry,
  id: string,
  col: number,
  row: number,
  width: number,
  label: string,
  value: number,
  min: number,
  max: number,
  unit: string,
  selected: boolean,
  onChange: (nextVal: number) => void,
  zIndex = 25,
): void {
  const bg = selected ? BG.ELEVATED : BG.SURFACE;
  fb.fillRect(col, row, width, 1, bg, FG.BODY);
  const labelW = 16;
  const valStr = `${Math.round(value)}${unit}`.padStart(6, ' ');
  const barW = Math.max(8, width - labelW - valStr.length - 5);
  const ratio = (value - min) / Math.max(1e-6, max - min);

  fb.drawText(
    col + 1,
    row,
    (selected ? '▸ ' : '  ') + label.padEnd(labelW - 2, ' '),
    selected ? FG.BRIGHT : FG.BODY,
    bg,
    selected ? ATTR_BOLD : ATTR_NONE,
  );
  const barCol = col + labelW + 1;
  fb.drawProgressBar(barCol, row, barW, ratio, selected ? FG.ACCENT : FG.CYAN, FG.GHOST, bg);
  fb.drawText(barCol + barW + 1, row, valStr, selected ? FG.ACCENT : FG.MUTED, bg, ATTR_NONE);

  hits.register({
    id: `slider:${id}`,
    col: barCol,
    row,
    wCols: barW,
    hRows: 1,
    zIndex,
    cursor: 'pointer',
    onClick: (clickCol) => {
      const r = Math.max(0, Math.min(1, (clickCol - barCol) / Math.max(1, barW - 1)));
      onChange(Math.round(min + r * (max - min)));
    },
    onDrag: (dragCol) => {
      const r = Math.max(0, Math.min(1, (dragCol - barCol) / Math.max(1, barW - 1)));
      onChange(Math.round(min + r * (max - min)));
    },
  });
}

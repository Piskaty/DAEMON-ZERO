import { BG, FG, type TuiTheme } from '../tui/palette';

type Pen = CanvasRenderingContext2D;
export const font = (size: number, bold = true) =>
  (bold ? '700 ' : '400 ') + size + 'px "JetBrains Mono", monospace';

// A single clipped corner, like the label recess on the workstation's drive.
export function panel(
  c: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  edge: string,
  cut = 7,
) {
  c.beginPath();
  c.moveTo(x + 0.5, y + 0.5);
  c.lineTo(x + w - 0.5, y + 0.5);
  c.lineTo(x + w - 0.5, y + h - cut - 0.5);
  c.lineTo(x + w - cut - 0.5, y + h - 0.5);
  c.lineTo(x + 0.5, y + h - 0.5);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.strokeStyle = edge;
  c.stroke();
}

// Headings grow down from the top edge. Dialogue and shortcuts stack
// upwards, returning the actual top edge for the next caption.
export function caption(
  c: Pen,
  text: string,
  middle: number,
  y: number,
  width: number,
  role: 'title' | 'speech' | 'keys',
  { fg, bg }: TuiTheme,
) {
  if (!text) return y;
  const title = role === 'title',
    keys = role === 'keys';
  c.font = font(title ? 12 : keys ? 13 : 14, title);
  const lines: string[] = [];
  for (const paragraph of text.trim().split('\n')) {
    let line = '';
    for (const word of paragraph.split(keys ? / / : /\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (line && c.measureText(next).width > width - 32) {
        lines.push(line.trimEnd());
        line = word;
      } else line = next;
    }
    lines.push(line.trimEnd());
  }
  const h = lines.length * 19 + 15,
    top = Math.round(title ? y : Math.max(4, y - h));
  const w = Math.min(width, Math.ceil(Math.max(...lines.map((l) => c.measureText(l).width))) + 32);
  const x = Math.round(middle - w / 2);
  panel(c, x, top, w, h, bg[BG.VOID] + 'e6', fg[FG.BODY] + '42');
  c.fillStyle = title ? fg[FG.CYAN] : fg[FG.ACCENT];
  if (!keys) c.fillRect(x, top, 3, h);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const [i, v] of lines.entries()) {
    const baseline = top + 17 + i * 19;
    c.fillStyle = title ? fg[FG.CYAN] : fg[FG.BRIGHT];
    if (!keys || c.measureText(v).width > w - 20) {
      c.fillText(v, middle, baseline, w - 20);
      continue;
    }
    // Keep multi-word actions together visually and tint just the bindings.
    let at = Math.round(middle - c.measureText(v).width / 2);
    c.textAlign = 'left';
    for (const part of v.split(/( {2,})/)) {
      c.fillStyle = /^(?:[A-Z0-9?]|F\d+|Right click(?: \/ F10)?|Z \/ X|WASD|Space|Drag|Enter)$/.test(part)
        ? fg[FG.ACCENT_ALT]
        : fg[FG.BRIGHT];
      c.fillText(part, at, baseline);
      at += c.measureText(part).width;
    }
    c.textAlign = 'center';
  }
  return top;
}

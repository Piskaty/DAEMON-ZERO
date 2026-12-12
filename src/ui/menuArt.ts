import { BG, FG, type TuiTheme } from '../tui/palette';
import { font, panel } from './hud';

type Pen = CanvasRenderingContext2D;
export type MenuId =
  | 'play'
  | 'settings'
  | 'full'
  | 'resume'
  | 'sound'
  | 'look'
  | 'fov'
  | 'capture'
  | 'motion'
  | 'dot'
  | 'quality'
  | 'instant';
export type MenuItem = { id: MenuId; label: string; value?: string; disabled?: boolean };
export type MenuButton = MenuItem & { x: number; y: number; w: number; h: number };

// A cut metal wordmark. Geometry stays sharp at a fractional device scale,
// and does not change while the body font is loading.
const paths: Record<string, string> = {
  D: 'M0 0H63L86 23V77L63 100H0ZM25 22V78H51L61 68V32L51 22Z',
  A: 'M0 100V21L21 0H65L86 21V100H61V68H25V100ZM25 46H61V28L54 21H32L25 28Z',
  E: 'M0 0H82V21H25V39H72V60H25V79H82V100H0Z',
  M: 'M0 100V0H24L46 36L68 0H92V100H68V44L46 78L24 44V100Z',
  O: 'M0 21L21 0H65L86 21V79L65 100H21L0 79ZM25 31V69L34 78H52L61 69V31L52 22H34Z',
  N: 'M0 100V0H23L61 55V0H86V100H63L25 45V100Z',
  Z: 'M0 0H86V19L34 78H86V100H0V81L52 22H0Z',
  R: 'M0 0H66L86 20V51L68 68L90 100H60L40 70H25V100H0ZM25 21V49H53L61 41V29L53 21Z',
  ':': 'M0 25H24V49H0ZM0 76H24V100H0Z',
  '/': 'M0 100L41 0H68L27 100Z',
};

function wordmark(c: Pen, x: number, y: number, width: number, color: string, accent: string) {
  c.save();
  c.translate(x, y);
  c.scale(width / 582, width / 582);
  for (const [text, top] of [
    ['DAEMON', 0],
    ['://ZERO', 113],
  ] as const) {
    let at = 0;
    for (const letter of text) {
      c.save();
      c.translate(at, top);
      c.fillStyle = letter === ':' || letter === '/' ? accent : color;
      c.fill(new Path2D(paths[letter]!), 'evenodd');
      c.restore();
      at += letter === ':' ? 32 : letter === '/' ? 85 : letter === 'M' ? 104 : 98;
    }
  }
  c.restore();
}

export function menuLayout(w: number, h: number, items: MenuItem[]) {
  const title = items[0]?.id === 'play';
  const compact = h < 548;
  const cols = !title && compact && w >= 460 ? 2 : 1;
  const rows = title ? items.length : Math.ceil((items.length - 1) / cols) + 1;
  const head = compact ? 48 : 68;
  const gap = title ? 6 : 3;
  const height = title
    ? Math.min(54, Math.floor(h * 0.157))
    : Math.floor(Math.min(51, (h - head - (compact ? 20 : 48)) / rows));
  const width = Math.round(
    title ? Math.min(338, w * (w >= 720 ? 0.39 : 0.82)) : Math.min(cols === 2 ? 760 : 466, w - 44),
  );
  const left = Math.round(title ? Math.min(w * 0.084, 132) : (w - width) / 2);
  const stack = rows * height;
  const first = Math.round(
    title ? Math.min(h - stack - 16, compact ? h * 0.55 : h * 0.545) : (h + head - stack) / 2,
  );
  const buttons = items.map((item, i) => {
    const wide = !title && i === items.length - 1;
    const bw = wide ? width : Math.floor((width - (cols - 1) * 9) / cols);
    const x = left + (wide ? 0 : (i % cols) * (bw + 9));
    const y = first + (wide ? rows - 1 : Math.floor(i / cols)) * height;
    return { ...item, x, y, w: bw, h: height - gap };
  });
  return { buttons, head, width, left, first, stack, compact, cols };
}

function icon(c: Pen, id: MenuId, x: number, y: number) {
  c.save();
  c.translate(x + 0.5, y + 0.5);
  c.strokeStyle = c.fillStyle;
  c.lineWidth = 1.6;
  c.beginPath();
  if (id === 'full') {
    for (let i = 0; i < 4; i++) {
      c.moveTo(-7, -2);
      c.lineTo(-7, -7);
      c.lineTo(-2, -7);
      c.rotate(Math.PI / 2);
    }
  } else if (id === 'settings') {
    for (let i = -1; i <= 1; i++) {
      const n = i === 0 ? -3 : 3;
      c.moveTo(-8, 5 * i);
      c.lineTo(n - 1.5, 5 * i);
      c.moveTo(n + 1.5, 5 * i);
      c.lineTo(8, 5 * i);
      c.fillRect(n - 1.5, 5 * i - 2, 3, 4);
    }
  } else {
    c.moveTo(-8, 0);
    c.lineTo(7, 0);
    c.moveTo(1, -6);
    c.lineTo(7, 0);
    c.lineTo(1, 6);
  }
  c.stroke();
  c.restore();
}

export function drawMenu(
  c: Pen,
  w: number,
  h: number,
  layout: ReturnType<typeof menuLayout>,
  theme: TuiTheme,
  selected: number,
  down: number,
  touch: boolean,
  detail: string,
  message: string,
) {
  const { fg, bg } = theme;
  const { buttons, head, width, left, first, stack, compact } = layout;
  const title = buttons[0]!.id === 'play';
  const ink = bg[BG.VOID],
    white = fg[FG.BRIGHT],
    accent = fg[FG.ACCENT];
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  if (title) {
    const shade = c.createLinearGradient(0, 0, w, 0);
    shade.addColorStop(0, ink + 'fc');
    shade.addColorStop(0.26, ink + 'cb');
    shade.addColorStop(0.67, ink + '26');
    shade.addColorStop(1, ink + '08');
    c.fillStyle = shade;
    c.fillRect(0, 0, w, h);
    const foot = c.createLinearGradient(0, 0, 0, h);
    foot.addColorStop(0, ink + '82');
    foot.addColorStop(0.45, ink + '00');
    foot.addColorStop(1, ink + 'd6');
    c.fillStyle = foot;
    c.fillRect(0, 0, w, h);
    const markW = Math.min(560, w * (w < 650 ? 0.82 : 0.399), h * (compact ? 0.87 : 0.69));
    const markY = Math.max(37, Math.round(first - markW * 0.37 - (compact ? 23 : Math.min(74, h * 0.087))));
    c.fillStyle = accent;
    for (let i = 0; i < 3; i++) c.fillRect(left + i * 6, markY - 27, 3, 11);
    c.font = font(12);
    c.fillStyle = white;
    c.fillText('APARTMENT 4B    /    METRO EAST', left + 27, markY - 21, w - left - 39);
    wordmark(c, left, markY, markW, white, accent);
    if (!compact) {
      c.font = font(12, false);
      c.fillStyle = white;
      c.fillText(detail, left, first - 27, Math.min(w - left * 2, markW + 52));
    }
    if (!compact && first + stack + 43 < h && !touch) {
      c.font = font(12, false);
      c.fillStyle = fg[FG.BODY];
      c.fillText('↑ ↓  Select      Enter  Confirm', left, h - 32, width);
    }
    if (w > 720) {
      c.font = font(12);
      c.fillStyle = fg[FG.BODY];
      c.textAlign = 'right';
      c.fillText('4B    /    NIGHT SHIFT', w - left, h - 32);
      c.fillStyle = accent;
      c.fillRect(w - left + 11, h - 36, 6, 6);
      c.textAlign = 'left';
    }
  } else {
    c.fillStyle = ink + 'a0';
    c.fillRect(0, 0, w, h);
    const pad = compact ? 8 : 14;
    panel(
      c,
      left - pad,
      first - head,
      width + pad * 2,
      head + stack + pad - 2,
      ink + 'f7',
      fg[FG.BODY] + '56',
      10,
    );
    c.fillStyle = accent;
    c.fillRect(left - pad, first - head, 43, 3);
    c.fillStyle = white;
    c.font = font(compact ? 18 : 22);
    c.fillText('SETTINGS', left + 6, first - head / 2);
    c.font = font(12);
    c.fillStyle = accent;
    c.textAlign = 'right';
    c.fillText(detail, left + width - 7, first - head / 2, width - 128);
    c.textAlign = 'left';
  }

  buttons.forEach((b, i) => {
    const { x, y, w: bw, h: bh, id, label, value, disabled } = b;
    const action = !value;
    const chosen = i === selected && !disabled;
    const primary = id === 'play' || id === 'resume';
    const hot = down === i && !disabled;
    const fill = hot
      ? white
      : primary
        ? accent
        : chosen
          ? bg[BG.ELEVATED]
          : title
            ? ink + 'd8'
            : bg[BG.SURFACE];
    const edge = hot
      ? white
      : chosen
        ? accent
        : primary
          ? accent
          : title
            ? fg[FG.BODY] + '70'
            : fg[FG.BORDER];
    const color = disabled ? fg[FG.MUTED] : primary || hot ? fg[FG.INVERT_FG] : white;
    const mid = Math.round(y + bh / 2);
    panel(c, x, y, bw, bh, fill, edge, action ? 7 : 2);
    if (chosen) {
      c.fillStyle = primary ? ink : accent;
      c.fillRect(x + 4, y + 5, 3, bh - 10);
    }
    c.fillStyle = color;
    c.font = font(action ? (compact ? 13 : 15) : bw < 260 ? 12 : 13, action || chosen);
    const inset = bw < 260 ? 12 : 17;
    if (action) {
      icon(c, id, x + inset + 6, mid);
      c.fillText(label.toUpperCase(), x + inset + 27, mid, bw - 2 * inset - 34);
      if (!touch && chosen) {
        c.textAlign = 'right';
        c.font = font(15);
        c.fillText('↵', x + bw - inset, mid);
        c.textAlign = 'left';
      }
    } else {
      const field = Math.min(128, bw * 0.4);
      c.fillText(label, x + inset, mid, bw - inset - field - 6);
      c.textAlign = 'center';
      c.fillStyle = hot || disabled ? color : chosen ? fg[FG.ACCENT_ALT] : fg[FG.BODY];
      c.font = font(12);
      c.fillText(value, x + bw - field / 2, mid, field - 38);
      if (!disabled) {
        c.font = font(17);
        c.fillText('‹', x + bw - field + 10, mid);
        c.fillText('›', x + bw - 12, mid);
      }
      c.textAlign = 'left';
    }
  });
  if (message) {
    c.fillStyle = ink;
    c.fillRect(0, 0, w, 30);
    c.fillStyle = white;
    c.font = font(12);
    c.textAlign = 'center';
    c.fillText(message, w / 2, 15, w - 16);
  }
}

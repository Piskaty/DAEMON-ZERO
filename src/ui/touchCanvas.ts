import type { HudFrame } from '../render/types';
import { BG, FG, type TuiTheme } from '../tui/palette';
import type { Button, Deck, Stick } from './touchLayout';
import { caption, font, panel } from './hud';

type Pen = CanvasRenderingContext2D;
const tau = Math.PI * 2;

function dial(c: Pen, stick: Stick, dx: number, dy: number, { fg, bg }: TuiTheme) {
  const { x, y, radius: r } = stick;
  const active = !!(dx || dy);
  const accent = fg[FG.ACCENT],
    white = fg[FG.BRIGHT],
    dark = bg[BG.VOID];
  c.save();
  c.translate(x, y);
  const arc = (radius: number, start = 0, end = tau) => {
    c.beginPath();
    c.arc(0, 0, radius, start, end);
  };
  arc(r + 2);
  c.fillStyle = dark + '99';
  c.fill();
  c.strokeStyle = white + '49';
  c.stroke();
  for (let i = 0; i < 48; i++) {
    const major = i % 12 === 0;
    c.fillStyle = major ? accent : i % 3 === 0 ? white + 'ba' : white + '63';
    c.fillRect(major ? -1.5 : -0.5, -r, major ? 3 : 1, major ? 8 : i % 3 === 0 ? 5 : 3);
    if (major) {
      c.beginPath();
      c.moveTo(-4, 16 - r);
      c.lineTo(0, 12 - r);
      c.lineTo(4, 16 - r);
      c.strokeStyle = white;
      c.stroke();
    }
    c.rotate(tau / 48);
  }
  c.setLineDash([2, 4]);
  c.strokeStyle = white + '62';
  arc(r * 0.57);
  c.stroke();
  c.setLineDash([]);
  if (active) {
    const angle = Math.atan2(dy, dx);
    c.lineWidth = 3;
    c.strokeStyle = accent;
    arc(r + 2, angle - 0.44, angle + 0.44);
    c.stroke();
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(dx * r, dy * r);
    c.stroke();
  }
  c.translate(dx * r * 0.71, dy * r * 0.71);
  arc(r * 0.35);
  c.fillStyle = active ? accent : dark + 'dc';
  c.fill();
  c.strokeStyle = active ? white : accent;
  c.lineWidth = 1.5;
  c.stroke();
  c.fillStyle = active ? dark : white;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) c.fillRect(i * 5 - 1, j * 5 - 1, 2, 2);
  c.restore();
}

// Small line symbols are drawn in device-independent units so they remain
// sharp on screens without the terminal font's optional icon glyphs.
function mark(c: Pen, key: string, x: number, y: number, color: string) {
  c.save();
  c.translate(Math.round(x) + 0.5, Math.round(y) + 0.5);
  c.lineWidth = 1.6;
  c.strokeStyle = c.fillStyle = color;
  c.beginPath();
  if (key === '@menu') {
    for (let i = -1; i <= 1; i++) c.fillRect(-6, 4 * i - 1, i === 1 ? 8 : 12, 1.5);
  } else if (key === 'j') {
    c.moveTo(-6, -3);
    c.lineTo(-3, -6);
    c.lineTo(0, -3);
    c.lineTo(-2, -1);
    c.lineTo(2, 3);
    c.lineTo(4, 1);
    c.lineTo(7, 4);
    c.lineTo(4, 7);
    c.quadraticCurveTo(-4, 4, -6, -3);
    c.closePath();
  } else if (key === 'F3') {
    c.rect(-8, -6, 16, 11);
    c.moveTo(-4, 8);
    c.lineTo(4, 8);
    c.moveTo(-4, -3);
    c.lineTo(-1, -1);
    c.lineTo(-4, 2);
    c.moveTo(0, 2);
    c.lineTo(4, 2);
  } else {
    c.moveTo(-4, -5);
    c.lineTo(1, 0);
    c.lineTo(-4, 5);
    c.moveTo(1, -5);
    c.lineTo(6, 0);
    c.lineTo(1, 5);
  }
  c.stroke();
  c.restore();
}

function keycap(c: Pen, b: Button, deck: Deck, down: boolean, theme: TuiTheme) {
  const [label, key, accent] = b.action;
  const { bg, fg } = theme;
  const x = Math.round(b.x),
    y = Math.round(b.y),
    w = Math.round(b.x + b.w) - x,
    h = Math.round(b.y + b.h) - y;
  const center = x + w / 2,
    mid = y + h / 2;
  const ink = bg[BG.VOID],
    primary = fg[FG.ACCENT],
    light = fg[FG.BRIGHT];
  const face = down ? light : primary;
  const text = label.length === 1 ? label : label.toUpperCase();
  const base = label.length === 1 ? 18 : deck.sheet ? 13 : deck.dock ? (w < 76 ? 12 : 13) : 14;
  c.font = font(base);
  if (deck.dock) {
    // Flush membrane keys with an illuminated tab on the selected pane.
    const tab = ['@editor', '@shell', '@explorer', '@context'].includes(key);
    const solid = down || (accent && !tab && key !== '@type');
    c.fillStyle = solid ? face : accent ? primary + '24' : bg[BG.SURFACE];
    c.fillRect(x + 1, y + 2, w - 2, h - 4);
    if (accent && !solid) {
      c.fillStyle = primary;
      c.fillRect(x + 1, y + 2, w - 2, 2);
    }
    c.fillStyle = solid ? fg[FG.INVERT_FG] : accent ? fg[FG.ACCENT_ALT] : light;
    c.fillText(text, center, mid, w - 6);
    return;
  }
  const compact = !!deck.sheet;
  const fill = down ? light : accent ? primary + 'f5' : compact ? bg[BG.SURFACE] + 'ee' : ink + 'd4';
  const edge = down || accent ? face : compact ? fg[FG.BORDER] : fg[FG.BODY] + '95';
  const color = down || accent ? fg[FG.INVERT_FG] : light;
  panel(c, x + 2, y + 3, w - 4, h - 6, fill, edge, compact ? 3 : 8);
  if (!compact) {
    c.fillStyle = down || accent ? color + '99' : primary;
    c.fillRect(x + 3, y + 4, 10, 2);
    c.fillRect(x + 3, y + 4, 2, 7);
  }
  const icon = !compact && (accent || key === '@menu' || key === 'F3') && w > c.measureText(text).width + 36;
  if (icon) mark(c, key, center - c.measureText(text).width / 2 - 4, mid, color);
  c.fillStyle = color;
  c.fillText(text, center + (icon ? 11 : 0), mid + 0.5, w - (icon ? 38 : 14));
}

function menu(c: Pen, deck: Deck, w: number, h: number, { fg, bg }: TuiTheme) {
  const first = deck.buttons[0]!,
    last = deck.buttons[deck.buttons.length - 1]!;
  const x = Math.round(first.x),
    y = Math.round(first.y) - 43,
    width = w - 2 * x;
  const bottom = Math.round(last.y + last.h);
  c.fillStyle = bg[BG.VOID] + 'be';
  c.fillRect(0, 0, w, h);
  panel(c, x - 4, y, width + 8, bottom - y + 5, bg[BG.VOID] + 'f2', fg[FG.ACCENT] + '99', 5);
  c.textAlign = 'left';
  c.font = font(14);
  c.fillStyle = fg[FG.ACCENT];
  c.fillText(deck.sheet!.toUpperCase(), x + 10, y + 22, width - 64);
  for (let i = 0; i < 4; i++) c.fillRect(x + width - 39 + i * 8, y + 16, 4, 11);
  c.textAlign = 'center';
  c.fillStyle = fg[FG.BORDER];
  c.fillRect(x, y + 40, width, 1);
}

// Never mounted in the DOM. The room samples this in its existing finish
// pass. The workstation uploads just the key strip unless a menu is open.
export class TouchCanvas {
  private pixels = document.createElement('canvas');
  private ctx = this.pixels.getContext('2d')!;
  private stamp = '';

  draw(
    w: number,
    h: number,
    dpr: number,
    deck: Deck,
    pressed: string[],
    dx: number,
    dy: number,
    theme: TuiTheme,
    base?: HTMLCanvasElement,
    baseChanged = false,
  ): HudFrame {
    const pixels = this.pixels,
      c = this.ctx;
    const stamp = JSON.stringify([
      deck,
      pressed,
      dx,
      dy,
      w,
      h,
      dpr,
      theme.id,
      !!base,
      document.fonts?.status,
    ]);
    if (!baseChanged && stamp === this.stamp) return { pixels, changed: false };
    this.stamp = stamp;
    const height = deck.dock ?? h,
      top = h - height;
    const pw = Math.round(w * dpr),
      ph = Math.round(height * dpr);
    if (pixels.width !== pw || pixels.height !== ph) {
      pixels.width = pw;
      pixels.height = ph;
    }
    c.setTransform(dpr, 0, 0, dpr, 0, -top * dpr);
    c.clearRect(0, top, w, height);
    if (base) c.drawImage(base, 0, 0, w, h);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if (deck.dock) {
      c.fillStyle = theme.bg[BG.VOID];
      c.fillRect(0, top, w, height);
      c.fillStyle = theme.fg[FG.BORDER];
      c.fillRect(0, top, w, 1);
    }
    if (deck.sheet) menu(c, deck, w, h, theme);
    if (deck.stick) dial(c, deck.stick, dx, dy, theme);
    if (deck.title) caption(c, deck.title, w / 2, deck.look ? 64 : 10, Math.min(w - 22, 670), 'title', theme);
    if (deck.message)
      caption(c, deck.message, w / 2, deck.messageBottom ?? h - 90, Math.min(w - 22, 640), 'speech', theme);
    for (const button of deck.buttons) keycap(c, button, deck, pressed.includes(button.action[1]), theme);
    return { pixels, changed: true };
  }
}

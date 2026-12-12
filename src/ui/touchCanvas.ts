import type { Deck } from './touchLayout';

const mint = '#99ecda';
const ink = '#091216';
const paper = '#eee9d9';
const glass = 'rgba(7,17,22,.80)';

function plate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  stroke?: string,
) {
  ctx.beginPath();
  ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, Math.min(8, h / 3));
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function caption(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  width: number,
  up: boolean,
) {
  ctx.font = up ? '500 15px system-ui, sans-serif' : 'bold 12px "JetBrains Mono", monospace';
  const lines: string[] = [];
  let line = '';
  for (const word of text.trim().split(/\s+/)) {
    const next = line ? line + ' ' + word : word;
    if (line && ctx.measureText(next).width > width - 26) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  lines.push(line);
  const height = lines.length * 20 + 16;
  const top = up ? Math.max(4, y - height) : y;
  const size = Math.min(width, 26 + Math.max(...lines.map((l) => ctx.measureText(l).width)));
  plate(ctx, x - size / 2, top, size, height, 'rgba(6,14,18,.91)');
  ctx.fillStyle = up ? paper : mint;
  lines.forEach((v, i) => ctx.fillText(v, x, top + 18 + i * 20, size - 16));
}

// Independent, transparent canvas. A stationary HUD costs no canvas draws,
// even while the 3D renderer is running or the CRT cursor is blinking.
export class TouchCanvas {
  readonly element = document.createElement('canvas');
  private ctx = this.element.getContext('2d')!;
  private stamp = '';
  constructor() {
    this.element.className = 'tui-touch';
    this.element.setAttribute('aria-hidden', 'true');
  }

  draw(w: number, h: number, dpr: number, deck: Deck, pressed: string[], dx: number, dy: number) {
    const stamp = JSON.stringify([deck, pressed, dx, dy, w, h, dpr]);
    if (stamp === this.stamp) return;
    this.stamp = stamp;
    const c = this.ctx,
      el = this.element;
    const width = Math.round(w * dpr),
      height = Math.round(h * dpr);
    if (el.width !== width || el.height !== height) {
      el.width = width;
      el.height = height;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    c.clearRect(0, 0, w, h);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if (deck.dock) {
      c.fillStyle = ink;
      c.fillRect(0, h - deck.dock, w, deck.dock);
      c.fillStyle = '#38605e';
      c.fillRect(0, h - deck.dock, w, 1);
    }
    if (deck.sheet) {
      c.fillStyle = 'rgba(2,8,12,.87)';
      c.fillRect(0, 0, w, h);
      const top = deck.buttons[0]!.y;
      c.font = 'bold 14px "JetBrains Mono", monospace';
      c.fillStyle = mint;
      c.fillText(deck.sheet.toUpperCase(), w / 2, top - 24);
    }
    if (deck.stick) {
      const { x, y, radius: r } = deck.stick;
      c.lineWidth = 1.5;
      c.fillStyle = 'rgba(6,16,20,0.42)';
      c.strokeStyle = 'rgba(209,242,231,.55)';
      c.beginPath();
      c.arc(x, y, r, 0, 2 * Math.PI);
      c.fill();
      c.stroke();
      c.save();
      c.translate(x, y);
      c.strokeStyle = paper;
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.moveTo(-5, 12 - r);
        c.lineTo(0, 7 - r);
        c.lineTo(5, 12 - r);
        c.stroke();
        c.rotate(Math.PI / 2);
      }
      c.restore();
      c.beginPath();
      c.arc(x + dx * r * 0.72, y + dy * r * 0.72, r * 0.39, 0, 2 * Math.PI);
      c.fillStyle = dx || dy ? mint : 'rgba(159,222,210,.43)';
      c.fill();
      c.strokeStyle = mint;
      c.stroke();
      c.lineWidth = 1;
    }
    if (deck.title) caption(c, deck.title, w / 2, deck.look ? 64 : 10, Math.min(w - 22, 670), false);
    if (deck.message)
      caption(c, deck.message, w / 2, deck.messageBottom ?? h - 90, Math.min(w - 22, 640), true);
    for (const {
      x,
      y,
      w: width,
      h: height,
      action: [label, key, accent],
    } of deck.buttons) {
      const down = pressed.includes(key);
      const fill = down ? paper : accent ? mint : deck.dock ? '#142329' : glass;
      const stroke = down ? paper : accent ? mint : deck.dock ? '#23393e' : 'rgba(172,212,204,.45)';
      plate(c, x + 2, y + 2, width - 4, height - 4, fill, stroke);
      const size = label.length === 1 ? 19 : deck.dock && width < 70 ? 12 : 14;
      c.fillStyle = down || accent ? ink : paper;
      c.font = '600 ' + size + 'px system-ui, sans-serif';
      c.fillText(label, x + width / 2, y + height / 2 + 0.5, width - 12);
    }
  }
}

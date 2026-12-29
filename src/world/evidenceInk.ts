import { random } from './space';

export type Paper = CanvasRenderingContext2D;
export const ink = '#202430', blue = '#16424f', pen = '#243f65', red = '#a32a1e';
export const mono = '"Courier New",monospace', hand = '"Bradley Hand","Segoe Print",cursive';

export function rect(c: Paper, color: string | CanvasGradient, x: number, y: number, w: number, h: number) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

export function print(c: Paper, text: string, x: number, y: number, font: string, color = ink, max?: number) {
  c.fillStyle = color;
  c.font = font;
  if (max === undefined) c.fillText(text, x, y);
  else c.fillText(text, x, y, max);
}

export function jot(c: Paper, text: string, x: number, y: number, size: number, angle: number, color = pen, max?: number) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  print(c, text, 0, 0, 'bold ' + size + 'px ' + hand, color, max);
  c.restore();
}

// Handle pasted terminal paths and dense user notes without squeezing a
// long title into a single line. The F6 read view retains the full text.
export function lines(text: string, width: number, limit: number, measure: (word: string) => number) {
  const out: string[] = [];
  let row = '';
  for (const word of text.trim().split(/\s+/)) {
    const next = row ? row + ' ' + word : word;
    if (measure(next) <= width) {
      row = next;
      continue;
    }
    if (row) out.push(row);
    row = '';
    if (out.length >= limit) break;
    for (const ch of word) {
      if (row && measure(row + ch) > width) {
        out.push(row);
        row = '';
        if (out.length >= limit) break;
      }
      row += ch;
    }
    if (out.length >= limit) break;
  }
  if (out.length < limit) {
    if (row) out.push(row);
  } else {
    const last = Array.from(out.at(-1)!);
    while (last.length && measure(last.join('') + '…') > width) last.pop();
    out[limit - 1] = last.join('') + '…';
  }
  return out;
}

export function paragraph(c: Paper, text: string, x: number, y: number, w: number, count: number,
  font: string, leading: number, color = ink) {
  c.font = font;
  c.fillStyle = color;
  const rows = lines(text, w, count, word => c.measureText(word).width);
  for (const row of rows) {
    c.fillText(row, x, y);
    y += leading;
  }
  return y;
}

// Keep short exhibit titles prominent but make room for a complete story
// title when a new note pushes it onto a narrower piece of stationery.
export function title(c: Paper, text: string, x: number, y: number, width: number, size: number,
  face: string, color: string) {
  for (; size > 15; size--) {
    c.font = 'bold ' + size + 'px ' + face;
    const rows = lines(text, width, 3, word => c.measureText(word).width);
    if (rows.length <= 2) break;
  }
  return paragraph(c, text, x, y, width, 2, 'bold ' + size + 'px ' + face, size + 2, color);
}

export function circle(c: Paper, x: number, y: number, w: number, h: number, color = red) {
  c.strokeStyle = color;
  c.lineWidth = 2.8;
  c.beginPath();
  c.ellipse(x, y, w, h, -.12, -.44, 5.97);
  c.ellipse(x + 2, y + 2, w - 3, h + 1, -.083, 5.97, 8.86);
  c.stroke();
}

export function barcode(c: Paper, x: number, y: number, w: number, h: number, color = ink) {
  const rnd = random(x + w * 31);
  for (let i = 0; i < w; i += 3 + Math.floor(rnd() * 4)) {
    rect(c, color, x + i, y, .9 + Math.floor(rnd() * 2.8), h);
  }
}

export function stamp(c: Paper, text: string, x: number, y: number, size: number, angle: number) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.globalAlpha = .78;
  const font = 'bold ' + size + 'px ' + mono;
  print(c, text, 0, 0, font, red);
  c.strokeStyle = red;
  c.lineWidth = 2.2;
  c.strokeRect(-6, -size, c.measureText(text).width + 12, size * 1.26);
  c.restore();
}

// A strip ripped by hand. Ragged ends, a hairline highlight on the two
// machine edges, translucence over paper and over the darker cork.
export function tape(c: Paper, x: number, y: number, w: number, angle: number) {
  const rnd = random(Math.round(x * 13 + y));
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  const adhesive = c.createLinearGradient(0, -13, 0, 13);
  adhesive.addColorStop(0, '#e2c47f9d');
  adhesive.addColorStop(.21, '#f3d9a276');
  adhesive.addColorStop(.94, '#debe8180');
  adhesive.addColorStop(1, '#3c2a2148');
  c.fillStyle = adhesive;
  c.beginPath();
  for (let j = 0; j < 15; j++) c.lineTo(rnd() * 4 - w / 2, j * 2 - 14);
  for (let j = 14; j >= 0; j--) c.lineTo(w / 2 - rnd() * 5, j * 2 - 14);
  c.closePath();
  c.fill();
  rect(c, '#f5e7bb66', -w / 2 + 3, -13, w - 6, 1);
  c.restore();
}

export type Negative = 'lobby' | 'clara' | 'team' | 'platform' | number;

// Two picture pairs rephotograph the game's sceneArt compositions. The
// nine frames on the third sheet are native captures from inside 4B.
export class Negatives {
  private people = new Image();
  private family = new Image();
  private metro = new Image();
  constructor() {
    this.people.src = new URL('./negatives.jpg', import.meta.url).href;
    this.family.src = new URL('./keptPrints.jpg', import.meta.url).href;
    this.metro.src = new URL('./metroProofs.jpg', import.meta.url).href;
  }
  get revision() {
    return Number(this.people.complete) + Number(this.family.complete) * 2 + Number(this.metro.complete) * 4;
  }
  expose(c: Paper, name: Negative, x: number, y: number, w: number, h: number) {
    const city = typeof name === 'number';
    const src = city ? this.metro : name === 'team' || name === 'platform' ? this.family : this.people;
    const frame = city ? name : name === 'lobby' || name === 'team' ? 0 : 1;
    const cols = city ? 3 : 1;
    const sw = src.naturalWidth / cols, sh = src.naturalHeight / (city ? 3 : 2);
    if (!sw || !sh || !src.complete) {
      rect(c, '#3e4345', x, y, w, h);
      return;
    }
    const ratio = Math.min((sw - 4) / w, (sh - 4) / h);
    const sx = (frame % cols + .5) * sw - w * ratio * .5;
    const sy = (Math.floor(frame / cols) + .5) * sh - h * ratio * .5;
    c.drawImage(src, sx, sy, w * ratio, h * ratio, x, y, w, h);
    rect(c, '#82573911', x, y, w, h);
  }
}

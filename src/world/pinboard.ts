import type { NightShift } from '../game/night';
import { ephemera, notebook, printPhoto } from './archivePrints';
import { exhibit } from './caseExhibits';
import { barcode, jot, mono, Negatives, print, rect, tape, type Paper } from './evidenceInk';
import { boardHeight, boardWidth, files, mounts, photograph, sheetHeight, type Mount } from './evidenceWall';
import { slots } from './filmAlbum';
import { paperY, printCenter } from './photoWall';
import { random } from './space';

// Bake the fine grain once. The cork is made from two scales of compressed
// chips; the same fine pattern, almost transparent, breaks up printed ink.
function stock() {
  const tile = document.createElement('canvas'), rnd = random(0x20bd);
  tile.width = tile.height = 256;
  const c = tile.getContext('2d')!, grain = c.createImageData(256, 256);
  for (let n = 0; n < grain.data.length; n += 4) {
    const value = 125 + 200 * (rnd() - .5);
    grain.data[n] = grain.data[n + 1] = grain.data[n + 2] = value;
    grain.data[n + 3] = 255;
  }
  c.putImageData(grain, 0, 0);
  return tile;
}

function cork(c: Paper, grain: HTMLCanvasElement) {
  const rng = random(610);
  const base = c.createLinearGradient(0, 0, 0, boardHeight);
  base.addColorStop(0, '#4d3023');
  base.addColorStop(.025, '#79513b');
  base.addColorStop(.69, '#83523b');
  base.addColorStop(1, '#714a35');
  rect(c, base, 0, 0, boardWidth, boardHeight);
  const pattern = c.createPattern(grain, 'repeat')!;
  c.save();
  c.globalAlpha = .21;
  c.fillStyle = pattern;
  c.fillRect(0, 0, boardWidth, boardHeight);
  c.globalAlpha = .17;
  c.scale(3.2, 3.2);
  c.fillRect(0, 0, boardWidth / 3.2, boardHeight / 3.2);
  c.restore();
  // Gouges, pinholes with a paler lower rim, and faded strips where a
  // photograph was removed and left the gum behind.
  for (let i = 0; i < 720; i++) {
    const x = rng() * boardWidth, y = rng() * boardHeight, r = .55 + rng() * 1.75;
    rect(c, '#eab57688', x - r, y - r + 1.4, r * 2, r * 2);
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = '#281708bd';
    c.fill();
  }
  c.save();
  c.globalAlpha = .26;
  tape(c, 712, 110, 93, -.34);
  tape(c, 38, 905, 68, 1.34);
  tape(c, 1369, 959, 91, -.26);
  tape(c, 1731, 347, 119, .23);
  c.restore();
  // Old prints have protected small patches of cork from the picture
  // light. The pinholes stay behind when a new photo replaces the old.
  for (let i = 0; i < slots; i++) {
    c.save();
    c.translate((.5 + printCenter(i) / 2.31) * boardWidth, (.5 + (1.904 - paperY) / 1.35) * boardHeight);
    c.rotate((rng() - .5) * .17);
    rect(c, '#3519071a', -44, -43, 89, 85);
    for (let j = 0; j < 5; j++) {
      const x = rng() * 24 - 12, y = rng() * 11 - 46;
      rect(c, '#d9976099', x - 1, y - .5, 2.5, 3.5);
      rect(c, '#301a10c4', x - 1, y - 1, 2.5, 2.5);
    }
    c.restore();
  }
}

// Paper edges break the light at the folds. A broader penumbra at the
// loose end sits below the narrow contact at the tack.
function curl(c: Paper, w: number, h: number, i: number) {
  const fade = c.createLinearGradient(0, h - 36, 0, h);
  fade.addColorStop(0, '#40301900');
  fade.addColorStop(.64, '#4e342319');
  fade.addColorStop(.95, '#ffefc124');
  fade.addColorStop(1, '#ffefd699');
  rect(c, fade, 0, h - 36, w, 36);
  const side = i % 2 ? 0 : w;
  const pad = c.createRadialGradient(side, h, 0, side, h, 116);
  pad.addColorStop(0, '#48270f3d');
  pad.addColorStop(1, '#5e371100');
  rect(c, pad, 0, 0, w, h);
  if ([0, 2, 4, 6, 8, 11].includes(i)) {
    const mid = Math.round(h * .48);
    const fold = c.createLinearGradient(0, mid - 13, 0, mid + 8);
    fold.addColorStop(0, '#46301900');
    fold.addColorStop(.55, '#49362427');
    fold.addColorStop(.66, '#fff1be69');
    fold.addColorStop(1, '#fff5c200');
    rect(c, fold, 0, mid - 13, w, 21);
  }
}

// A few pins hold more than one sheet. Only the margins of the older
// copies show. A bent clip catches the lamp along its left edge.
function copies(c: Paper, w: number, h: number, i: number) {
  c.save();
  c.translate(i === 6 ? -13 : 11, 5);
  c.rotate(i === 6 ? -.039 : .046);
  c.shadowBlur = 7;
  c.shadowColor = '#1c0c0780';
  c.shadowOffsetY = 5;
  rect(c, i === 6 ? '#a9a38c' : '#b5a679', 0, 0, w, h);
  c.shadowColor = 'transparent';
  rect(c, '#7e6555', 8, 10, w - 16, 1);
  for (let j = 14; j < w - 10; j += 13) rect(c, '#594d3e80', j, h - 9, 7, 1);
  c.restore();
}

function clip(c: Paper, w: number) {
  c.save();
  c.translate(w * .61, -6);
  c.rotate(-.083);
  c.lineCap = 'round';
  const wire = new Path2D('M-2 6 C-2 -3 10 -3 10 5 L10 36 C10 45 -5 45 -5 36 L-5 7');
  for (const [width, color, offset] of [
    [5.4, '#32200e6b', 2], [3.7, '#45403a', -2], [1.5, '#d6d2b2', -.8],
  ] as const) {
    c.translate(0, offset);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke(wire);
  }
  c.restore();
}

function mounted(c: Paper, m: Mount, i: number, draw: () => void) {
  const { x, y, w, h, tilt } = m;
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.translate(-w / 2, -h / 2);
  const stacked = i === 0 || i === 6 || i === 10;
  if (stacked) copies(c, w, h, i);
  c.shadowBlur = 12;
  c.shadowColor = '#1c0c07b8';
  c.shadowOffsetX = (x - 1024) * .006;
  c.shadowOffsetY = 10;
  rect(c, '#412516', 0, 1, w, h);
  c.shadowBlur = 2;
  c.shadowOffsetY = 4;
  rect(c, '#4e3727', 0, 0, w, h);
  c.shadowColor = 'transparent';
  c.save();
  c.beginPath();
  c.rect(0, 0, w, h);
  c.clip();
  draw();
  curl(c, w, h, i);
  c.restore();
  if (i === 0 || i === 10) clip(c, w);
  c.restore();
}

function thread(c: Paper, a: Mount, b: Mount) {
  const { pinX: x, pinY: y } = a, { pinX: u, pinY: v } = b;
  const sag = 7 + .021 * Math.abs(x - u);
  c.lineCap = 'round';
  for (const [dy, size, color] of [
    [6, 4.7, '#22110955'], [0, 4.8, '#651719'], [-.7, 3.2, '#c72f23'], [-1.4, .9, '#f58964'],
  ] as const) {
    c.strokeStyle = color;
    c.lineWidth = size;
    c.beginPath();
    c.moveTo(x, y + dy);
    c.quadraticCurveTo((x + u) / 2, (y + v) / 2 + sag + dy, u, v + dy);
    c.stroke();
  }
}

function pinnedPhoto(c: Paper, film: Negatives, op: number, seen: boolean) {
  const { w, h } = photograph;
  if (op === 3 && !seen) {
    // Maya has sent an uninspected print. The lobby is revealed only on
    // the same discovery as the F6 exhibit, also on a replayed operation.
    rect(c, '#cfc8ad', 0, 0, w, h);
    rect(c, '#333942', 24, 49, w - 48, 72);
    print(c, 'LOBBY    /    CAM 04', 41, 96, 'bold 29px ' + mono, '#c9cdc3');
    barcode(c, 28, 206, 132, 38);
    jot(c, 'turn over  — M', 166, 202, 34, -.074);
    return;
  }
  if (op === 3) printPhoto(c, film, 'lobby', 'VANGUARD    /    LOBBY', w, h);
  else if (op === 4) printPhoto(c, film, 'team', 'Vanguard  •  winter party', w, h);
  else printPhoto(c, film, 'platform', 'Clara + me   /   East platform', w, h);
}

function loose(c: Paper, film: Negatives, quiet: boolean) {
  c.save();
  c.translate(0, boardHeight);
  if (quiet) notebook(c, 512, 400);
  else printPhoto(c, film, 'clara', 'Clara', 512, 400);
  curl(c, 512, 400, 12);
  c.restore();
}

// The corkboard, bottom drawer and six instant prints share one mipmapped
// sampler. No work on the canvas between changes to the journal or film.
export class Pinboard {
  readonly sheet = document.createElement('canvas');
  private grain = stock();
  private film = new Negatives();
  private key = '';
  private printsChanged = true;

  constructor() {
    this.sheet.width = boardWidth;
    this.sheet.height = sheetHeight;
  }

  invalidate() {
    this.printsChanged = true;
  }

  update(n: NightShift, expose?: (c: Paper) => void) {
    const visible = n.visiblePins, pins = visible.slice(0, files.length);
    const { links, choices } = n.data, quiet = choices.signal === 'quiet';
    const seen = visible.some(p => p.id === 'still');
    const key = JSON.stringify([pins, links, quiet, choices.phone1, n.op, seen, this.film.revision]);
    if (this.key === key && !this.printsChanged) return false;
    const c = this.sheet.getContext('2d')!;
    if (this.key !== key) {
      this.key = key;
      cork(c, this.grain);
      mounts.forEach((m, i) => {
        const pin = pins[i];
        mounted(c, m, i, () => {
          if (pin) exhibit(c, this.film, pin, m.w, m.h, choices, n.op);
          else if (m === photograph) pinnedPhoto(c, this.film, n.op, seen);
          else ephemera(c, this.film, i, m.w, m.h);
        });
      });
      tape(c, 71, 108, 121, -.65);
      tape(c, 673, 679, 111, .14);
      tape(c, 1229, 165, 89, .93);
      tape(c, 801, 737, 99, .53);
      tape(c, 1576, 693, 83, -.72);
      tape(c, 1701, 340, 125, -.24);
      const positions = new Map(pins.map((pin, i) => [pin.id, files[i]!]));
      for (const [left, right] of links) {
        const a = positions.get(left), b = positions.get(right);
        if (a && b) thread(c, a, b);
      }
      for (const { pinX: x, pinY: y } of mounts) {
        const g = c.createRadialGradient(x, y + 6, 2, x, y + 8, 16);
        g.addColorStop(0, '#1a0804ab');
        g.addColorStop(1, '#18080400');
        rect(c, g, x - 16, y - 10, 32, 36);
      }
      if (n.op >= 9) loose(c, this.film, quiet);
      else rect(c, '#dacdae', 0, boardHeight, 512, 400);
      c.save();
      c.globalAlpha = .067;
      c.fillStyle = c.createPattern(this.grain, 'repeat')!;
      c.fillRect(0, 0, boardWidth, sheetHeight);
      c.restore();
    }
    this.printsChanged = false;
    c.save();
    rect(c, '#716e62', 512, boardHeight, boardWidth - 512, sheetHeight - boardHeight);
    expose?.(c);
    c.restore();
    return true;
  }
}

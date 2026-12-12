import type { NightShift } from '../game/night';
import { random } from './space';

// One sheet for the corkboard and the loose print in the drawer. Repaint on
// journal edits only. The ink and the string come from the same data as F6.
export class Pinboard {
  readonly sheet = document.createElement('canvas');
  private key = '';
  constructor() {
    this.sheet.width = 1536;
    this.sheet.height = 1200;
  }
  update(n: NightShift) {
    const pins = n.visiblePins.slice(0, 12),
      links = n.data.links,
      quiet = n.data.choices.signal === 'quiet';
    const key = JSON.stringify([pins, links, quiet, n.op]);
    if (this.key === key) return false;
    this.key = key;
    const c = this.sheet.getContext('2d')!,
      rng = random(612);
    c.fillStyle = '#956342';
    c.fillRect(0, 0, 1536, 1200);
    for (let i = 0; i < 46000; i++) {
      c.fillStyle = i % 2 ? '#3a1c0c3b' : '#f6bb871d';
      c.fillRect(rng() * 1536, rng() * 900, 2 + rng() * 6, rng() * 3);
    }
    function photo(x: number, y: number, doubles: boolean) {
      c.fillStyle = '#334242';
      c.fillRect(x, y, 243, 154);
      c.fillStyle = '#c6925c';
      for (let i = 0; i < 16; i++) {
        const h = rng() * 90;
        c.fillRect(x + i * 15, y + 116 - h, 12, h);
      }
      c.fillStyle = '#141e23';
      c.fillRect(x, y + 116, 243, 38);
      for (const i of doubles ? [76, 149] : [122]) {
        c.beginPath();
        c.arc(x + i, y + 66, 24, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.ellipse(x + i, y + 119, 45, 34, 0, Math.PI, 2 * Math.PI);
        c.fill();
      }
      c.fillStyle = '#edcb90';
      c.fillRect(x, y + 125, 243, 3);
    }
    const references = [
      'WASH     /     24 H',
      'RENT  •  4B',
      'EAST LINE',
      'Clara + K',
      'NOV    03',
      'MERCY',
      'N.  /  ROOM 14',
      'MIDNIGHT',
      '14 months',
      'RIVER',
      'VANGUARD',
      'MAYA',
    ];
    const xy = (i: number) => [192 + (i % 4) * 384, 150 + Math.floor(i / 4) * 300] as const;
    for (let i = 0; i <= 12; i++) {
      const [x, y] = xy(i),
        pin = pins[i],
        loose = i === 12;
      c.save();
      c.translate(x, y);
      if (!loose) c.rotate((rng() - 0.5) * 0.24);
      const print = loose ? !quiet : pin ? pin.photo : [3, 7, 9, 11].includes(i);
      const w = loose ? 372 : print ? 264 : 214 + rng() * 84;
      c.fillStyle = '#2c130b5f';
      c.fillRect(-w / 2 + 6, -111, w, 241);
      c.fillStyle = print ? '#eadcc0' : loose || i % 4 ? '#d8c99e' : '#c6cfc3';
      c.fillRect(-w / 2, -119, w, 237);
      if (print) photo(-121, -104, !loose);
      else {
        c.fillStyle = '#563729';
        c.font = 'bold 17px monospace';
        c.fillText(
          pin ? 'FILE   /   ' + String(pin.op).padStart(2, '0') : '4B    /    EAST',
          -w / 2 + 17,
          -75,
        );
        c.fillRect(-w / 2 + 17, -66, w - 34, 2);
        const words = pin?.body ?? (loose ? 'Start with daemon0.conf.   — K' : '');
        c.font = '16px monospace';
        for (let j = 0; j < 6; j++) {
          if (words) c.fillText(words.slice(j * 26, (j + 1) * 26), -w / 2 + 17, -40 + 18 * j, w - 36);
          else c.fillRect(-w / 2 + 17, -41 + 17 * j, (w - 37) * (0.54 + rng() * 0.46), 3);
        }
      }
      c.font = 'bold 21px monospace';
      c.fillStyle = '#703f28';
      c.fillText(
        loose ? (quiet ? '03:11' : 'CLARA   /   XIV') : (pin?.label ?? references[i]!),
        -w / 2 + 14,
        92,
        w - 26,
      );
      c.restore();
    }
    for (const ids of links) {
      const [a = -1, b = -1] = ids.map((id) => pins.findIndex((p) => p.id === id));
      if (a < 0 || b < 0) continue;
      const [x, y] = xy(a),
        [X, Y] = xy(b);
      c.strokeStyle = '#9c2018';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(x, y - 105);
      c.lineTo(X, Y - 105);
      c.stroke();
    }
    return true;
  }
}

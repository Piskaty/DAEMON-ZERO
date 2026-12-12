import { random } from './space';

// A two-colour rail poster. Draw in square print coordinates even though
// the last two rows of the decal sheet are wider than they are tall.
export function nightline(ctx: CanvasRenderingContext2D) {
  const rand = random(0xe451);
  const ink = '#102937',
    paper = '#edd8a3',
    red = '#c23f25';
  const rect = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  const arc = (x: number, y: number, r: number, c: string) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
  };
  const label = (title: string, size: number, x: number, y: number, colour: string) => {
    ctx.font = `900 ${size}px sans-serif`;
    ctx.fillStyle = colour;
    ctx.fillText(title, x, y);
  };
  ctx.save();
  ctx.translate(4, 1796);
  ctx.scale(1, 0.5);
  rect(0, 0, 504, 496, paper);
  rect(14, 14, 476, 468, ink);
  rect(23, 23, 458, 353, paper);
  arc(334, 175, 124, red);
  for (let i = 0; i < 11; i++) rect(26, 157 + 14 * i, 447, 1 + i * 0.36, paper);
  for (let j = 0; j < 2; j++) {
    let x = 23;
    while (x < 481) {
      const y = 159 + rand() * 123 + 56 * j - (63 * Math.abs(x - 302)) / 301;
      const w = Math.min(481 - x, 13 + rand() * 42);
      const c = j ? ink : '#335361';
      rect(x, y, w, 375 - y, c);
      rect(x + w * 0.16, y - 10, w * 0.48, 11, c);
      if (rand() > 0.36) rect(x + w * 0.31, y - 36, 2, 34, c);
      for (let v = y + 6; v < 343; v += 10)
        for (let u = x + 2; u < x + w - 4; u += 6) if (rand() > 0.68) rect(u, v, 3, 6, paper);
      x += w;
    }
  }
  // The elevated East line breaks through the bottom of the city.
  ctx.save();
  ctx.translate(23, 324);
  ctx.rotate(-0.128);
  rect(-1, 15, 456, 7, paper);
  rect(1, 2, 418, 8, red);
  rect(4, -21, 414, 23, paper);
  for (let x = 10; x < 405; x += 19) rect(x, -15, 14, 10, ink);
  for (let x = 83; x < 410; x += 95) rect(x, -22, 4, 36, ink);
  rect(406, -15, 12, 10, red);
  ctx.restore();
  label('NIGHTLINE', 71, 39, 443, paper);
  label('E A S T    /    W E S T                  02   –   14', 15, 44, 469, paper);
  label('04', 66, 41, 98, ink);
  label('METRO   /   EAST', 13, 45, 118, ink);
  arc(444, 411, 21, red);
  rect(432, 407, 23, 5, paper);
  ctx.globalAlpha = 0.16;
  for (let i = 0; i < 3800; i++) rect(rand() * 504, rand() * 496, 1 + rand() * 1.7, 1, i % 2 ? ink : paper);
  ctx.restore();
}

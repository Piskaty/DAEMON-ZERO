import { random } from './space';

// Each piece is printed once, into its own 248 × 120 atlas rectangle.
// The ticket and computer brands come from different print processes.
type Paper = CanvasRenderingContext2D;
const paper = '#f0dfb8', red = '#a33020', ink = '#1c3038', blue = '#164957';

function type(c: Paper, text: string, x: number, y: number, font: string, tint: string, width: number) {
  c.fillStyle = tint;
  c.font = font;
  c.fillText(text, x, y, width);
}

function base(c: Paper, tint: string) {
  c.fillStyle = tint;
  c.fillRect(0, 0, 248, 120);
}

function handling(c: Paper, seed: number) {
  const rng = random(seed);
  for (let i = 0; i < 215; i++) {
    const x = rng() * 248;
    const y = i < 120 ? (i % 2 ? 120 : 0) + (rng() - .5) * 8 : rng() * 120;
    c.fillStyle = i % 2 ? '#f2d89d4d' : '#6a3d301d';
    c.fillRect(x, y, .4 + rng() * 3, .5 + rng() * 1.1);
  }
}

function transfer(c: Paper) {
  base(c, paper);
  c.fillStyle = red;
  c.fillRect(0, 0, 30, 120);
  c.fillRect(35, 7, 147, 2);
  c.fillRect(35, 96, 147, 1);
  c.fillRect(188, 0, 2, 120);
  c.fillStyle = '#e6b37a';
  for (let j = 0; j < 11; j++) c.fillRect(192, 3 + j * 11, 55, 1.6);
  c.save();
  c.translate(21, 112);
  c.rotate(-Math.PI / 2);
  type(c, 'SINGLE RIDE', 0, 0, 'bold 16px monospace', paper, 106);
  c.restore();
  type(c, 'METRO EAST', 35, 42, '900 33px sans-serif', ink, 148);
  type(c, 'NIGHT    /    TRANSFER', 37, 59, 'bold 12px monospace', red, 144);
  type(c, '04', 194, 44, '900 41px sans-serif', ink, 49);
  type(c, 'KEEP', 196, 107, 'bold 15px monospace', red, 43);
  type(c, 'E  153087   •   ONE TRIP', 36, 111, 'bold 10px monospace', ink, 144);
  for (let j = 0; j < 6; j++) {
    const x = 35 + j * 25;
    c.strokeStyle = ink;
    c.strokeRect(x, 68, 20, 20);
    type(c, ['22', '23', '00', '01', '02', '03'][j]!, x + 1, 84, 'bold 14px monospace', ink, 18);
  }
  // The actual corner notch follows the printed stub on the mesh.
  c.strokeStyle = '#ab3520d9';
  c.lineWidth = 3.3;
  c.beginPath();
  c.ellipse(145, 78, 16, 13, -.2, 0, 6.28);
  c.stroke();
  c.fillStyle = '#75433894';
  for (let y = 0; y < 120; y += 6) c.fillRect(185, y, 1.4, 3.8);
  handling(c, 861);
}

function reminder(c: Paper) {
  const shade = c.createLinearGradient(0, 0, 16, 120);
  shade.addColorStop(0, '#cab063');
  shade.addColorStop(.15, '#ebd188');
  shade.addColorStop(.83, '#f4da91');
  shade.addColorStop(1, '#e1c277');
  c.fillStyle = shade;
  c.fillRect(0, 0, 248, 120);
  c.strokeStyle = '#51372d';
  c.lineJoin = c.lineCap = 'round';
  c.lineWidth = 6;
  c.beginPath();
  // 02:21, pencilled at a slant. Build the actual strokes so this
  // survives on machines without a handwriting font.
  c.moveTo(61, 30);
  c.bezierCurveTo(32, 13, 6, 74, 38, 72);
  c.bezierCurveTo(67, 75, 79, 20, 56, 26);
  for (const [x, y] of [[76, 30], [149, 24]] as const) {
    c.moveTo(x, y + 8);
    c.bezierCurveTo(x + 24, y - 18, x + 74, y, x - 5, y + 40);
    c.lineTo(x + 35, y + 37);
  }
  c.moveTo(130, 39);
  c.lineTo(131, 41);
  c.moveTo(125, 58);
  c.lineTo(126, 59);
  c.moveTo(199, 31);
  c.lineTo(222, 19);
  c.lineTo(207, 62);
  c.stroke();
  c.strokeStyle = red;
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(25, 82);
  c.quadraticCurveTo(92, 75, 220, 71);
  c.moveTo(135, 95);
  c.lineTo(204, 91);
  c.lineTo(188, 85);
  c.moveTo(204, 91);
  c.lineTo(189, 100);
  c.stroke();
  type(c, 'EAST', 35, 109, 'italic bold 27px sans-serif', red, 92);
  handling(c, 741);
}

function meridian(c: Paper) {
  base(c, '#183b44');
  c.fillStyle = '#c76b39';
  c.beginPath();
  c.ellipse(69, 34, 36, 22, 0, 0, 2 * Math.PI);
  c.fill();
  c.lineWidth = 1.1;
  for (let j = 0; j < 11; j++) {
    c.strokeStyle = j % 3 ? '#f2db9f77' : '#ecc477bc';
    c.beginPath();
    for (let x = 0; x <= 248; x += 2) {
      const z = x + j * 3.1;
      c.lineTo(x, 58 - j * 2.8 + 5.3 * Math.sin(z * .045) - 14 * Math.exp(-((z - 184) ** 2) / 610) +
        1.2 * Math.cos(z * .37) + 2.3 * Math.sin(z * .16));
    }
    c.stroke();
  }
  c.fillStyle = '#183b44';
  c.fillRect(0, 63, 248, 51);
  type(c, 'MERIDIAN', 11, 90, 'bold 33px serif', paper, 227);
  type(c, 'F I E L D   N O T E S', 15, 107, 'bold 14px monospace', paper, 218);
  c.fillStyle = '#d58149';
  c.fillRect(0, 115, 248, 4);
  handling(c, 554);
}

function phone(c: Paper) {
  base(c, '#10252a');
  c.scale(3.1, 1);
  type(c, '4B', 5, 14, 'bold 10px monospace', '#bfddd8', 17);
  c.strokeStyle = '#c4e0d8';
  c.strokeRect(56, 7, 16, 6);
  c.fillRect(58, 9, 8, 2);
  c.fillRect(73, 9, 1, 2);
  for (let j = 0; j < 4; j++) c.fillRect(24 + j * 3, 12 - j * 2, 2, 2 + j * 2);
  c.strokeStyle = '#e9ffff';
  c.lineWidth = 2.7;
  c.lineCap = 'round';
  for (const r of [12, 17]) {
    c.beginPath();
    c.arc(40, 43, r, 3.7, 5.72);
    c.stroke();
  }
  c.fillStyle = '#eaffe9';
  c.beginPath();
  c.moveTo(26, 42);
  c.quadraticCurveTo(40, 32, 54, 42);
  c.lineTo(55, 49);
  c.lineTo(48, 49);
  c.lineTo(46, 43);
  c.lineTo(34, 43);
  c.lineTo(32, 49);
  c.lineTo(25, 49);
  c.fill();
  type(c, 'CALL', 6, 79, 'bold 26px monospace', '#ffffff', 68);
  type(c, 'LINE  01', 11, 102, 'bold 12px monospace', '#b7eee5', 59);
  c.fillRect(8, 110, 63, 1.3);
}

export function deskInk(c: Paper, id: string) {
  const [title] = id.split('|');
  switch (title) {
    case '@REMINDER': reminder(c); break;
    case '@MERIDIAN': meridian(c); break;
    case 'EAST':
      if (id !== 'EAST|SINGLE    RIDE') return false;
      transfer(c);
      break;
    case 'CALL': phone(c); break;
    case 'LOCAL':
      base(c, '#e2d6ae');
      c.fillStyle = blue;
      c.fillRect(0, 0, 248, 29);
      type(c, 'DS/HD   1.44 MB', 11, 21, 'bold 18px monospace', paper, 222);
      c.fillStyle = '#3668757a';
      for (let j = 0; j < 3; j++) c.fillRect(10, 52 + j * 29, 228, 1.8);
      c.rotate(-.05);
      type(c, 'Local', 26, 81, 'italic bold 47px serif', ink, 177);
      type(c, 'BACKUP', 94, 115, 'bold 27px monospace', red, 144);
      handling(c, 387);
      break;
    case 'VALTEC':
      base(c, '#161b1f');
      c.fillStyle = '#fbddb2';
      c.beginPath();
      c.moveTo(7, 19); c.lineTo(18, 19); c.lineTo(30, 65);
      c.lineTo(43, 19); c.lineTo(53, 19); c.lineTo(35, 84); c.lineTo(24, 84);
      c.fill();
      type(c, 'ALTEC', 43, 84, 'italic 900 84px sans-serif', '#ffefd4', 194);
      type(c, 'MULTISYNC  •  28', 51, 108, 'bold 25px monospace', '#fdf8e8', 188);
      break;
    case 'K. VALE':
      base(c, '#1e2628');
      c.lineWidth = 2.6;
      c.strokeStyle = '#e3b46b';
      c.strokeRect(6, 6, 236, 108);
      type(c, 'K. VALE', 18, 70, 'bold 62px sans-serif', '#fff4da', 212);
      type(c, 'VANGUARD / 04', 22, 99, 'bold 22px monospace', '#ffe8bd', 210);
      handling(c, 984);
      break;
    case 'Nº  8':
      base(c, '#282723');
      c.strokeStyle = '#d6a467';
      c.lineWidth = 4;
      c.strokeRect(5, 6, 238, 108);
      type(c, 'Nº 8', 12, 82, 'italic bold 70px serif', '#efc887', 93);
      type(c, 'MORNING', 114, 55, 'bold 36px sans-serif', '#fff4db', 121);
      type(c, 'S T A R', 115, 94, 'bold 38px serif', '#fff4db', 118);
      break;
    case 'KOPI':
    case 'SUGAR': {
      const coffee = title === 'KOPI';
      const tint = coffee ? '#20352e' : '#782728';
      base(c, tint);
      c.fillStyle = '#e4a95c';
      c.fillRect(0, 6, 248, 4);
      c.fillRect(0, 110, 248, 4);
      c.textAlign = 'center';
      type(c, title, 124, 72, 'bold 61px serif', '#fbe9bf', 224);
      type(c, coffee ? 'EAST ROAST' : 'CANE • Nº 2', 124, 99, 'bold 20px monospace', '#ffcb88', 208);
      break;
    }
    default: return false;
  }
  return true;
}

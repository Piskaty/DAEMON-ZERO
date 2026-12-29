import { random } from './space';

// Three printed sheets in the shared label atlas. Each patch has a bleed
// margin, including between the two dials and around the end of the strap.
export const instrumentSheet = 'LUMEN / 80', stockSheet = 'LUMEN COLOR', trimSheet = 'LUMEN / TRIM';

type Pen = CanvasRenderingContext2D;
const dark = '#1c2123', silver = '#f6efdb', rust = '#e7502a', gold = '#ffb737', cyan = '#1c7378';
const tau = Math.PI * 2;

function instruments(c: Pen) {
  c.fillStyle = dark;
  c.fillRect(0, 0, 256, 128);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  // Two unrolled half-circles keep the lettering at the same resolution
  // all the way around the hood. No raster space is lost to the aperture.
  c.font = 'bold 14px Helvetica, sans-serif';
  for (const [i, label] of ['L U M E N    •    8 0  m m', '1 : 4.5    S E R I E S    II'].entries()) {
    const y = 15 + i * 28;
    c.fillStyle = silver;
    c.fillText(label, 128, y, 191);
    c.fillStyle = rust;
    c.fillRect(5, y - 3, 5, 6);
    c.fillRect(246, y - 3, 5, 6);
  }
  for (const [x, marks] of [[64, ['60', '125', '250', '500', 'B', '15', '30']], [192, ['0', '−1', '−2', '+2', '+1']]] as const) {
    c.save();
    c.translate(x, 91);
    c.scale(2.16, 1.18);
    c.font = 'bold 7px Helvetica, sans-serif';
    for (const mark of marks) {
      c.fillStyle = mark === '60' || mark === '0' ? gold : silver;
      c.fillRect(-.65, -26, 1.3, 3.2);
      c.fillText(mark, 0, -17.5);
      c.rotate(tau / marks.length);
    }
    c.restore();
  }
}

function cartridge(c: Pen) {
  c.fillStyle = '#ede3c3';
  c.fillRect(0, 0, 256, 128);
  c.fillStyle = dark;
  c.fillRect(0, 0, 128, 40);
  c.fillStyle = silver;
  c.font = 'bold 24px Helvetica, sans-serif';
  c.fillText('LUMEN', 10, 31, 98);
  c.fillStyle = gold;
  c.fillRect(105, 14, 11, 5);
  c.fillStyle = rust;
  c.fillRect(105, 19, 11, 5);
  c.fillStyle = cyan;
  c.fillRect(105, 24, 11, 5);
  c.save();
  c.beginPath();
  c.rect(0, 40, 128, 52);
  c.clip();
  for (const [i, colour] of [gold, rust, '#973427', cyan, dark].entries()) {
    c.fillStyle = colour;
    c.beginPath();
    c.arc(87, 100, 60 - 10 * i, 0, tau);
    c.fill();
  }
  c.restore();
  c.fillStyle = dark;
  c.font = 'bold 10px Helvetica, sans-serif';
  c.fillText('COLOR', 10, 55);
  c.font = 'bold 21px Helvetica, sans-serif';
  c.fillText('640', 9, 76);
  c.font = 'bold 12px Helvetica, sans-serif';
  c.fillText('INSTANT FILM', 10, 108, 89);
  c.font = 'bold 7px monospace';
  c.fillText('88 × 70    DAYLIGHT', 11, 117);
  c.fillStyle = rust;
  c.fillRect(103, 96, 16, 22);
  c.fillStyle = silver;
  c.font = 'bold 12px Helvetica, sans-serif';
  c.fillText('10', 104, 111);
  // The cut-out end of the carton slips into a thin holder on the back.
  c.fillStyle = dark;
  c.fillRect(128, 0, 128, 28);
  c.fillStyle = silver;
  c.font = 'bold 12px Helvetica, sans-serif';
  c.fillText('COLOR    /   ISO 640', 139, 21, 107);
  c.fillStyle = dark;
  c.font = 'bold 9px monospace';
  c.fillText('125         60', 143, 59);
  c.fillText('f/16     8     4.5', 141, 72, 101);
  for (let i = 0; i < 3; i++) {
    const x = 151 + i * 36;
    c.fillStyle = i === 2 ? dark : rust;
    c.beginPath();
    c.arc(x, 39, 5.3, 0, tau);
    c.fill();
    if (i) {
      c.fillStyle = cyan;
      c.beginPath();
      c.ellipse(x + 4, 43, 9.5, 3.5, 0, 0, tau);
      c.fill();
    }
  }
  c.fillStyle = dark;
  c.fillRect(128, 82, 128, 46);
  c.fillStyle = silver;
  c.font = 'bold 16px Helvetica, sans-serif';
  c.fillText('LUMEN', 139, 111, 58);
  c.fillStyle = gold;
  c.fillText('640', 208, 111);
  // The cut corners of the folding carton lose ink before the broad face.
  const rub = random(418);
  for (let i = 0; i < 128; i++) {
    const x = i % 2 ? 5 + 2 * rub() : 120 + 3 * rub();
    c.fillStyle = i % 3 ? '#ffebbf8c' : '#924c3562';
    c.fillRect(x, 5 + 114 * rub(), 2 * rub(), 5 * rub());
  }
}

function trim(c: Pen) {
  const leather = c.createLinearGradient(0, 0, 0, 43);
  for (const [t, s] of [[0, '#47211a'], [.13, '#d08a50'], [.21, '#7b3624'], [.5, '#ab5434'],
    [.8, '#743624'], [.88, '#cf854c'], [1, '#41231a']] as const) leather.addColorStop(t, s);
  c.fillStyle = leather;
  c.fillRect(0, 0, 128, 47);
  for (const y of [10, 32]) {
    for (let i = 0; i < 10; i++) {
      c.fillStyle = '#46211c';
      c.fillRect(6 + 12 * i, y, 11.5, 2.8);
      c.fillStyle = '#e1aa71';
      c.fillRect(8 + 12 * i, y, 8.5, 1.5);
    }
  }
  c.fillStyle = dark;
  c.fillRect(128, 0, 128, 47);
  c.fillRect(0, 47, 256, 81);
  c.textAlign = 'center';
  c.fillStyle = silver;
  c.font = 'bold 19px Helvetica, sans-serif';
  c.fillText('LUMEN', 171, 20, 75);
  c.font = 'italic bold 16px Georgia, serif';
  c.fillText('/ 80', 230, 20, 31);
  c.fillStyle = gold;
  c.font = 'bold 12px monospace';
  c.fillText('Nº 04-2718', 190, 41);
  c.font = 'bold 12px Helvetica, sans-serif';
  for (const [i, mark] of ['m', '0.8', '1', '1.2', '1.5', '2', '3', '5', '10', '∞'].entries()) {
    const x = 19 + 24 * i;
    c.fillStyle = i === 5 ? gold : silver;
    c.fillText(mark, x, 76);
    c.fillRect(x - .8, 56, 1.6, 6);
  }
  c.fillStyle = '#e5d7af';
  c.fillRect(0, 86, 256, 42);
  c.fillStyle = dark;
  c.font = 'italic bold 18px Georgia, serif';
  c.fillText('K. Vale', 74, 113);
  for (let i = 0; i < 31; i++) {
    c.fillStyle = i > 24 ? rust : dark;
    c.fillRect(130 + i * 3.6, 114, i % 5 ? 1 : 2, i % 5 ? -7 : -15);
  }
}

export function cameraDecals(c: Pen, ids: Map<string, number[]>) {
  const fleck = random(810);
  for (const [sheet, paint] of [[instrumentSheet, instruments], [stockSheet, cartridge], [trimSheet, trim]] as const) {
    const uv = ids.get(sheet);
    if (!uv) continue;
    c.save();
    c.translate(uv[0]! * 2048 - 5, uv[3]! * 2048 - 5);
    paint(c);
    for (let i = 0; i < 930; i++) {
      c.fillStyle = i % 2 ? '#f5e7cc25' : '#190e0c3c';
      c.fillRect(2 + fleck() * 251, 2 + fleck() * 124, .4 + 1.7 * fleck(), .8);
    }
    c.restore();
  }
}

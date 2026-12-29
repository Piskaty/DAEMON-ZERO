import { random } from './space';

import { keyPitch, switches } from './keyLayout';

// One slot per switch, including the two different Enter keys.
export const labelSlots = 9 * 8;
const keyWidth = 56, keyHeight = 42, across = 36;
const keysY = labelSlots / 8 * 128, photosY = keysY + 128, booksY = photosY + 256;
const region = (x: number, y: number, w: number, h: number, pad = 5) =>
  [(x + pad) / 2048, (y + h - pad) / 2048, (x + w - pad) / 2048, (y + pad) / 2048];
export function legendUV(key: string | number) {
  const i = typeof key === 'number' ? key : switches.findIndex(k => k.face === key);
  if (!switches[i]) throw new Error('Missing key legend ' + key);
  return region(i % across * keyWidth, keysY + Math.floor(i / across) * keyHeight, keyWidth, keyHeight, 3);
}
export const photoUV = (i: number) => region(i * 256, photosY, 256, 256);
export const spineUV = (i: number) => region(i % 4 * 256, booksY + Math.floor(i / 4) * 64, 256, 64);
export const sleeveUV = (i: number) => region(1024 + i * 512, photosY, 512, 512, 9);
const titles = [
  'EASTERN LINES', 'NOCTURNE', 'FIELD GUIDE', 'THE QUAY',
  'TIDAL ATLAS', 'MERIDIAN', 'ELECTRICS', 'SIGNALS',
  'SOUTH PIER', 'ORBITAL', 'AUGUST', 'FORM & LIGHT',
];
const covers = ['#225659', '#a34024', '#dbc393', '#253744', '#ad823e', '#743837'];
export const volumes = titles.length;

type Context = CanvasRenderingContext2D;
function photograph(c: Context, i: number) {
  const rng = random(63 + i);
  const shore = i % 2 === 0;
  const sunX = [148, 56, 103, 172][i]!;
  const sky = c.createLinearGradient(0, 0, 0, 205);
  sky.addColorStop(0, ['#385a7c', '#212543', '#85b3c5', '#6c4749'][i]!);
  sky.addColorStop(0.7, ['#ffb469', '#be5c59', '#ffedca', '#e99858'][i]!);
  sky.addColorStop(1, '#cc5737');
  c.fillStyle = '#f4e5c4';
  c.fillRect(0, 0, 256, 256);
  c.save();
  c.beginPath();
  c.rect(16, 15, 224, 194);
  c.clip();
  c.fillStyle = sky;
  c.fillRect(0, 0, 256, 256);
  c.fillStyle = '#ffe4aa';
  c.beginPath();
  c.arc(sunX, 102, i === 1 ? 18 : 37, 0, 2 * Math.PI);
  c.fill();
  for (let j = 0; j < 31; j++) {
    c.fillStyle = j % 4 ? '#fbdbba45' : '#572a401f';
    c.fillRect(rng() * 256 - 40, rng() * 113 + 18, rng() * 73, rng() * 3);
  }
  for (let j = 0; j < 3; j++) {
    c.fillStyle = ['#7657679d', '#374251bd', '#192c36'][j]!;
    if (shore) {
      c.beginPath();
      c.moveTo(0, 180);
      for (let x = 0; x < 265; x += 3)
        c.lineTo(x, 101 + 17 * j + Math.sin(x * 0.045 + i + j) * 12 + Math.cos(x * 0.023 + i) * 24 + rng() * 8);
      c.lineTo(265, 180);
      c.fill();
    } else for (let x = 1; x < 256; x += 15) {
      const y = rng() * 66 + 61 + j * 32;
      c.fillRect(x, y, 14 + rng() * 9, 170);
      c.fillRect(x + 5, y - 16, 1, 21);
      c.save();
      c.fillStyle = '#feae74';
      for (let k = 0; k < 15; k++)
        if (rng() > 0.48) c.fillRect(x + 2 + k % 3 * 4, y + 6 + Math.floor(k / 3) * 5, 2, 1.5);
      c.restore();
    }
  }
  if (shore) {
    c.fillStyle = '#36606d';
    c.fillRect(0, 149, 256, 60);
    for (let j = 0; j < 490; j++) {
      const x = rng() * 256;
      c.fillStyle = Math.abs(x - sunX) < rng() * 34 ? '#ffc584cf' : j % 2 ? '#0f253e97' : '#bbcfca56';
      c.fillRect(x, rng() * 60 + 149, 2 + rng() * 17, 1);
    }
  }
  c.fillStyle = '#101e26';
  const rail = i === 1 ? 137 : 189;
  for (let x = 0; x < 264; x += 26) c.fillRect(x, rail, 4, 75);
  c.fillRect(0, rail, 256, 3);
  if (i === 1) c.fillRect(0, rail + 12, 256, 11);
  for (let j = 0; j < 1300; j++) {
    c.fillStyle = j % 2 ? '#fff2bf27' : '#27182c27';
    c.fillRect(rng() * 256, rng() * 224, 1.4, 1.3);
  }
  c.restore();
  c.fillStyle = '#483838';
  c.font = 'italic 16px cursive';
  c.fillText(['Maya / south pier', 'from the 04', 'low tide', 'back home'][i]!, 23, 235);
  c.font = 'bold 12px monospace';
  c.fillText('08.1' + i, 187, 235);
}

function sleeve(c: Context, i: number) {
  const paper = i ? '#e5c695' : '#162f3c';
  const ink = i ? '#233542' : '#ecdbb7';
  c.fillStyle = paper;
  c.fillRect(0, 0, 512, 512);
  c.lineWidth = 6;
  for (let j = 0; j < 21; j++) {
    c.strokeStyle = j < 10 ? '#d94a24' : i ? '#285858' : '#de924c';
    c.beginPath();
    if (i) c.arc(276, 245, 16 + j * 8, 0, Math.PI * 2);
    else for (let x = 28; x < 490; x += 2)
      c.lineTo(x, 213 + 8.5 * j + Math.sin(x * 0.024 + j * 0.17) * 64);
    c.stroke();
  }
  c.fillStyle = ink;
  c.fillRect(24, 447, 463, 3);
  c.font = '900 64px sans-serif';
  c.fillText(i ? 'ORBITAL' : 'SLOW WAVE', 24, 83, 458);
  c.font = 'bold 21px monospace';
  c.fillText(i ? 'MONO  /  L-032' : 'SOUTH PIER    33⅓', 25, 480);
  c.fillText('SIDE A', 399, 480);
}

export function printShop(c: Context) {
  c.save();
  c.fillStyle = '#000';
  c.fillRect(0, keysY, 2048, 128);
  c.fillStyle = '#fff';
  c.textBaseline = 'middle';
  const upper: Record<string, string> = {
    '1': '!', '2': '@', '3': '#', '4': '$', '5': '%', '6': '^', '7': '&', '8': '*', '9': '(', '0': ')',
    '-': '_', '=': '+', '[': '{', ']': '}', '\\': '|', ';': ':', "'": '"', ',': '<', '.': '>', '/': '?', '~': '~',
  };
  const num: Record<string, string> = {
    '0': 'Ins', '1': 'End', '2': '↓', '3': 'PgDn', '4': '←', '6': '→', '7': 'Home', '8': '↑', '9': 'PgUp', '.': 'Del',
  };
  switches.forEach(({ face, width, height, left, row }, i) => {
    if (!face) return;
    const x = i % across * keyWidth;
    const y = keysY + Math.floor(i / across) * keyHeight;
    // Work in constant physical type sizes even on the long modifiers.
    const w = 36 * (width * keyPitch - .0057) / (keyPitch - .0057);
    const h = 36 * (height * keyPitch - .00556) / (keyPitch - .00556);
    c.save();
    c.translate(x + 3, y + 3);
    c.scale((keyWidth - 6) / w, (keyHeight - 6) / h);
    c.textAlign = 'left';
    const label = (text: string, cx: number, cy: number, size: number) => {
      c.font = 'bold ' + size + 'px Helvetica, sans-serif';
      c.fillText(text, cx, cy, w - 2 * cx);
    };
    if (left < 15 && upper[face]) {
      label(upper[face]!, 5, 9.5, 12);
      label(face === '~' ? '\u0060' : face, 5, 26.5, 13);
    } else if (left >= 19 && row > 1 && num[face]) {
      label(face, 5, 10, 13);
      label(num[face]!, 5, 26, 8);
    } else if (face.length === 1 && /^[A-Z]$/.test(face)) {
      label(face, 5, 12, 14);
    } else if (width > 1) {
      label(face === 'Back' ? '← Backspace' : face, 5, 14, 11);
    } else {
      c.textAlign = 'center';
      c.font = 'bold ' + (face.length === 1 ? 15 : 10) + 'px Helvetica, sans-serif';
      c.fillText(face, w / 2, h / 2, w - 6);
    }
    c.restore();
  });
  c.textBaseline = 'alphabetic';
  c.textAlign = 'left';
  for (let i = 0; i < 4; i++) {
    c.save();
    c.translate(i * 256, photosY);
    photograph(c, i);
    c.restore();
  }
  for (let i = 0; i < 16; i++) {
    c.save();
    c.translate(i % 4 * 256, booksY + Math.floor(i / 4) * 64);
    const spare = i - titles.length;
    const darkInk = i % 6 === 2 || i % 6 === 4 || spare === 0 || spare === 3;
    c.fillStyle = spare < 0 ? covers[i % 6]! : ['#ffc45c', '#26403e', '#a6371e', '#dfcba2'][spare]!;
    c.fillRect(0, 0, 256, 64);
    c.fillStyle = darkInk ? '#222733' : '#f9e1b5';
    for (const x of [13, 17, 221, 225]) c.fillRect(x, 7, 2, 50);
    c.font = i % 2 ? 'bold 23px Helvetica, sans-serif' : 'bold 25px Georgia, serif';
    c.fillText(titles[i] ?? ['EAST LINE', 'TYPE IV', 'INSPECTED', 'K. VALE'][spare]!, 26, 40, 183);
    c.font = 'bold 14px monospace';
    c.fillText(String(i + 1).padStart(2, '0'), 229, 37, 16);
    c.restore();
  }
  for (let i = 0; i < 2; i++) {
    c.save();
    c.translate(1024 + i * 512, photosY);
    sleeve(c, i);
    c.restore();
  }
  c.restore();
}

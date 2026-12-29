import type { Pin } from '../game/journal';
import { notebook, printPhoto } from './archivePrints';
import { barcode, blue, hand, ink, jot, mono, paragraph, pen, print, rect, stamp, title, type Negatives, type Paper } from './evidenceInk';

const ivory = '#e2ddc7';
const number = (p: Pin) => 'OP ' + String(p.op).padStart(2, '0');

function fanfold(c: Paper, w: number, h: number) {
  rect(c, '#bdcaba', 0, 0, w, h);
  for (let y = 13; y < h; y += 42) rect(c, '#628a7c31', 14, y, w - 28, 21);
  for (const x of [9, w - 9]) {
    rect(c, '#384f4f4a', x < 10 ? x + 6 : x - 6, 0, 1, h);
    for (let y = 10; y < h; y += 19) {
      c.beginPath();
      c.arc(x, y, 3.5, 0, Math.PI * 2);
      c.fillStyle = '#79523a';
      c.fill();
    }
  }
}

function event(c: Paper, p: Pin, w: number, h: number, fields: string[]) {
  // Keep the entire IP address, path and action together within each
  // record even on the narrowest mount. No conclusion or suggested pair.
  const [ip, path, action] = fields;
  const margin = 24, width = w - 48;
  fanfold(c, w, h);
  print(c, 'VANGUARD    /    SOC', margin, 37, 'bold 15px ' + mono, blue, width - 63);
  print(c, number(p), w - 76, 37, 'bold 14px ' + mono, blue, 52);
  rect(c, blue, margin, 46, width, 2);
  print(c, p.label, margin, 74, 'bold 24px sans-serif', ink, width);
  print(c, ip!, margin, 111, 'bold 31px ' + mono, ink, width);
  print(c, path!, margin, 136, 'bold 16px ' + mono, blue, width);
  rect(c, blue, margin, 152, width, 30);
  print(c, action!, margin + 7, 173, 'bold 18px ' + mono, ivory, width - 14);
  if (h > 229) {
    barcode(c, margin, h - 40, width * .44, 24);
    print(c, 'soc-alerts.log', w / 2, h - 19, 'bold 14px ' + mono, blue, width / 2);
  }
}

// A proof print with an excerpt from the actual debrief, only after the
// operation is filed. Select a location that belongs to that chapter.
const location = [0, 0, 1, 2, 3, 5, 6, 5, 4, 7, 4, 2, 8, 3, 5, 0, 4, 3, 2];
function filed(c: Paper, film: Negatives, p: Pin, w: number, h: number) {
  const edge = 12, imageH = Math.round(h * .36);
  rect(c, ivory, 0, 0, w, h);
  film.expose(c, location[p.op] ?? 2, edge, edge, w - 2 * edge, imageH);
  rect(c, '#141718b8', edge, edge + imageH - 26, w - 2 * edge, 26);
  print(c, '4B   /   ' + number(p), 21, imageH + 5, 'bold 15px ' + mono, ivory);
  print(c, p.label, 18, imageH + 41, 'bold 22px ' + mono, blue, w - 38);
  const available = h - imageH - 66;
  const size = available > 86 ? 17 : 15;
  paragraph(c, p.body, 18, imageH + 62, w - 36, Math.floor(available / (size + 3)) + 1,
    size + 'px Georgia,serif', size + 3);
}

const inks: Record<string, [string, string, string]> = {
  ticket: ['VANGUARD', '#c4d2cc', blue],
  audit: ['ACCESS LOG', '#c4d5ca', '#214741'],
  accusation: ['SECURITY', '#daa68b', '#76251e'],
  signatures: ['LAB REPORT', '#d2d2c2', '#1d4152'],
  still: ['CAM 04', '#a8bdc4', '#163349'],
  call: ['SHIFT LOG', '#d3b480', '#8c3220'],
  recording: ['TAPE LOG', '#a8b7b0', '#292d30'],
  clock: ['TIME SHEET', '#c0c6a9', '#543b32'],
};

export function exhibit(c: Paper, film: Negatives, p: Pin, w: number, h: number, choices: Record<string, string>, op: number) {
  if ((p.id === 'still' && op !== 3) || (p.id === 'drawer' && choices.signal !== 'quiet')) {
    printPhoto(c, film, p.id === 'still' ? 'lobby' : 'clara', p.label, w, h);
    return;
  }
  if (p.id === 'drawer') {
    notebook(c, w, h);
    print(c, p.label, 61, 31, 'bold 14px ' + mono, pen, w - 75);
    return;
  }
  if (p.id.startsWith('op:')) return filed(c, film, p, w, h);
  if (p.id === 'sync' || p.id === 'health' || p.id === 'shadow') {
    const fields = p.body.trim().split(/\s+/);
    if (fields.length === 3) return event(c, p, w, h, fields);
  }
  if (p.id === 'invite' || p.id === 'cron') {
    const reverse = p.id === 'invite';
    const color = reverse ? '#d9c99c' : ink;
    if (reverse) rect(c, '#162d39', 0, 0, w, h);
    else fanfold(c, w, h);
    const start = reverse ? 22 : 29;
    print(c, number(p), start, 41, 'bold 15px ' + mono, color);
    const y = title(c, p.label, start, 80, w - start * 2, 24, mono, color);
    paragraph(c, p.body, start, y + 9, w - start * 2, Math.max(2, Math.floor((h - y - 4) / 22)),
      reverse ? '19px Georgia,serif' : 'bold 17px ' + mono, 22, color);
    if (h > 266) {
      rect(c, reverse ? '#cc9748' : blue, start, h - 71, w - start * 2, 2);
      print(c, reverse ? '#null_collective' : 'edge-gw-01    /    cron', start, h - 38,
        'bold 19px ' + mono, color, w - start * 2);
    }
    return;
  }
  const clipped = p.id.startsWith('clip:'), personal = clipped && p.label.startsWith('Field note');
  const [heading, stock, accent] = inks[p.id] ?? (clipped
    ? ['FIELD COPY', personal ? '#dac477' : '#d7ceb6', pen]
    : ['NIGHT SHIFT', '#d9be98', ink]);
  rect(c, stock, 0, 0, w, h);
  const margin = 21, field = w - margin * 2;
  if (clipped || p.id === 'accusation' || p.id === 'call' || p.id === 'audit') {
    print(c, heading, margin, 42, 'bold 18px ' + mono, accent, field - 72);
    print(c, number(p), w - 79, 42, 'bold 14px ' + mono, accent, 58);
    rect(c, accent, margin, 50, field, 2);
  } else {
    rect(c, accent, 12, 19, w - 24, 34);
    print(c, heading, margin, 43, '900 20px sans-serif', ivory, field - 72);
    print(c, number(p), w - 79, 42, 'bold 15px ' + mono, ivory, 58);
  }
  const size = Math.round(Math.min(28, Math.max(17, field / 13)));
  const below = title(c, p.label, margin, 81, field, size, 'sans-serif', accent);
  const textSize = w < 320 ? 16 : 19;
  const leading = textSize + 4;
  const y = below + 6, room = Math.max(1, Math.floor((h - y - 20) / leading) + 1);
  if (personal || p.id === 'call' || p.id === 'audit') {
    for (let j = y; j < h - 13; j += leading) rect(c, '#3948554c', margin, j + 4, field, 1);
  }
  const font = personal ? 'bold ' + textSize + 'px ' + hand : clipped
    ? 'bold ' + (textSize - 1) + 'px ' + mono : textSize + 'px Georgia,serif';
  const bottom = paragraph(c, p.body, margin, y, field, room, font, leading);
  if (bottom < h - 44 && (p.id === 'accusation' || p.id === 'signatures')) {
    stamp(c, p.id === 'accusation' ? 'ON HOLD' : 'CHECKED', w - 158, h - 24, 26, -.12);
  } else if (bottom < h - 62 && p.id === 'ticket') {
    jot(c, choices.phone1 || 'call her back', margin, h - 58, 24, -.044, pen, field);
  }
  if (bottom < h - 26 && (p.id === 'ticket' || p.id === 'still' || p.id === 'recording')) {
    rect(c, '#374c516e', margin, h - 40, field, 1);
    print(c, p.id === 'ticket' ? 'INC-2026-0881' : 'K. VALE', margin, h - 16, 'bold 14px ' + mono);
    barcode(c, w - 105, h - 33, 80, 21);
  }
}

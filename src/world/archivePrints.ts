import { barcode, blue, circle, ink, jot, mono, paragraph, pen, print, rect, red, stamp, type Negatives, type Paper } from './evidenceInk';
import { nightMap } from './nightMap';

const ivory = '#e2ddc7';

function transit(c: Paper, w: number, h: number) {
  rect(c, '#dacaa2', 0, 0, w, h);
  rect(c, '#9d3624', 0, 0, 80, h);
  print(c, '04', 10, 78, '900 52px sans-serif', ivory);
  print(c, 'METRO EAST', 97, 39, '900 31px sans-serif');
  print(c, 'LOCAL    /    ONE RIDE', 98, 61, 'bold 14px ' + mono);
  rect(c, ink, 97, 68, 209, 2);
  print(c, 'EASTBOUND   •   CAR  06', 97, 86, 'bold 13px ' + mono);
  print(c, 'VOID AFTER TRANSFER', 97, 107, 'bold 11px ' + mono);
  for (let i = 0; i < h; i += 9) rect(c, '#63431c', 328, i, 1, 4);
  print(c, 'RIDER COPY', 348, 28, 'bold 16px ' + mono);
  barcode(c, 348, 36, 110, 39);
  print(c, '039 883 570', 348, 92, 'bold 14px ' + mono);
  stamp(c, 'USED', 230, 107, 24, -.25);
}

function newspaper(c: Paper, film: Negatives, w: number, h: number) {
  rect(c, '#c6c5b2', 0, 0, w, h);
  print(c, 'The East Side Ledger', 14, 43, 'bold 30px Georgia,serif', ink, w - 28);
  rect(c, ink, 13, 51, w - 26, 3);
  print(c, 'CITY DESK                                    75¢', 13, 66, 'bold 10px ' + mono, ink, w - 26);
  rect(c, ink, 13, 70, w - 26, 1);
  print(c, 'No sleep on the 04', 13, 101, 'bold 35px Georgia,serif', ink, w - 26);
  film.expose(c, 2, 13, 110, w - 26, 111);
  print(c, 'From a fourth-floor window, the late service heads east.', 13, 234, 'italic 11px serif', ink, w - 26);
  rect(c, '#4b4d48', 13, 240, w - 26, 1);
  const columns = [
    'By the time the train makes its last stop, the first shop lights are coming on under the tracks. The baker is already at work.',
    '“Once you’ve lived here a while,” she says, “you stop hearing the trains. You only wake up when one doesn’t come.”',
  ];
  columns.forEach((text, i) => paragraph(c, text, 14 + i * 139, 255, 131, 8, '12px Georgia,serif', 12.6));
}

function laundry(c: Paper, w: number, h: number) {
  rect(c, '#d0ccbd', 0, 0, w, h);
  print(c, 'EAST WASH', 21, 51, '900 38px sans-serif', blue, w - 42);
  print(c, 'S E L F   S E R V I C E', 20, 70, 'bold 13px ' + mono, blue);
  rect(c, blue, 20, 80, w - 40, 2);
  const rows = ['OPEN  24 H   /   7 DAYS', 'MACHINE    07     WARM', 'WASH                3.50', 'DRY    32 MIN       2.00', 'SOAP                0.75'];
  rows.forEach((s, i) => print(c, s, 20, 103 + i * 23, 'bold 15px ' + mono, ink, w - 40));
  rect(c, '#3844488c', 20, 209, w - 40, 1);
  print(c, 'CASH      $6.25', 20, 238, 'bold 23px ' + mono);
  barcode(c, 21, 259, w - 42, 34);
  print(c, 'THANK YOU   •   004291', 22, 317, 'bold 14px ' + mono);
  circle(c, 128, 121, 24, 14);
}

function stationery(c: Paper, i: number, w: number, h: number) {
  if (i === 1) {
    rect(c, '#d8bd69', 0, 0, w, h);
    for (let y = 55; y < h; y += 42) rect(c, '#68623e66', 0, y, w, 1);
    jot(c, 'after work', 24, 62, 33, -.076);
    jot(c, 'milk + filters', 39, 114, 28, -.037);
    jot(c, 'change for wash', 32, 154, 26, .009);
    jot(c, 'pick up film!', 27, 222, 34, -.061);
    c.strokeStyle = pen;
    c.lineWidth = 2.1;
    c.beginPath();
    c.moveTo(23, 102); c.lineTo(219, 94);
    c.moveTo(18, 234); c.quadraticCurveTo(93, 220, 218, 228);
    c.stroke();
  } else if (i === 2) {
    rect(c, '#8eaca4', 0, 0, w, h);
    rect(c, blue, 15, 20, w - 30, 43);
    print(c, 'RENT RECEIPT', 27, 51, 'bold 27px Georgia,serif', ivory);
    print(c, 'Nº 6147', 271, 49, 'bold 19px ' + mono, ivory);
    print(c, 'TENANT', 19, 105, 'bold 12px ' + mono);
    jot(c, 'Kieran Vale', 94, 105, 30, -.03);
    print(c, 'APT.', 291, 105, 'bold 12px ' + mono);
    jot(c, '4B', 333, 102, 27, -.05);
    rect(c, blue, 18, 110, w - 36, 1);
    print(c, 'ONE MONTH    /    NOVEMBER', 19, 141, 'bold 15px ' + mono);
    print(c, 'KEEP FOR YOUR RECORDS', 19, 187, 'bold 11px ' + mono, blue);
    stamp(c, 'PAID', 268, 181, 35, -.27);
  } else if (i === 8) {
    rect(c, '#234958', 0, 0, w, h);
    print(c, 'WNY', 20, 87, '900 78px sans-serif', ivory);
    print(c, 'FM', 224, 85, 'bold 34px sans-serif', '#d97542');
    for (let j = 0; j < 52; j++) {
      const l = j % 4 === 0 ? 22 : 10;
      rect(c, '#e5c181', 21 + j * 5.1, 118 - l, 1.5, l);
    }
    print(c, 'UPSTAIRS', 21, 156, 'bold 33px sans-serif', ivory);
    print(c, 'MIDNIGHT   –   DAWN', 21, 182, 'bold 18px ' + mono, ivory);
    print(c, 'The sound of the third shift', 21, 216, 'italic 19px Georgia,serif', ivory, w - 42);
  } else if (i === 10) {
    rect(c, '#c6ac87', 0, 0, w, h);
    for (let j = 0; j < 13; j++) rect(c, j % 2 ? red : pen, 24 * j, 2, 16, 5);
    rect(c, '#dfcda8', 218, 25, 56, 67);
    rect(c, red, 222, 29, 48, 59);
    print(c, '32', 226, 71, 'bold 36px serif', ivory);
    jot(c, 'K. Vale', 42, 135, 32, -.08);
    jot(c, 'Apt. 4B', 53, 176, 28, -.04);
    jot(c, 'above the wash', 47, 213, 24, -.084);
    stamp(c, 'NOV 03', 141, 63, 18, .16);
  } else {
    rect(c, '#cc8460', 0, 0, w, h);
    print(c, 'RIVER PHOTO', 15, 50, '900 31px sans-serif');
    print(c, 'DARKROOM  /  PICKUP SLIP', 17, 74, 'bold 16px ' + mono);
    rect(c, ink, 16, 84, w - 32, 2);
    print(c, '35 mm    36 EXP.   MATTE', 16, 109, 'bold 16px ' + mono);
    barcode(c, 16, 126, 117, 41);
    print(c, 'B 0836', 154, 161, 'bold 34px ' + mono);
  }
}

// A fixed layout of ordinary life stays behind the investigation. A new
// exhibit takes over a mount without rearranging the apartment geometry.
export function ephemera(c: Paper, film: Negatives, i: number, w: number, h: number) {
  if (i === 0) {
    rect(c, '#bdc9bc', 0, 0, w, h);
    print(c, 'VANGUARD', 22, 61, '900 38px sans-serif', blue);
    print(c, 'S E N T I N E L    /    O P E R A T I O N S', 24, 86, 'bold 13px ' + mono);
    rect(c, blue, 22, 100, w - 44, 3);
    print(c, 'KIERAN VALE', 23, 149, 'bold 32px ' + mono);
    print(c, 'THIRD SHIFT    /    SOC', 25, 178, 'bold 18px ' + mono);
    barcode(c, 24, 211, 171, 47);
    stamp(c, 'STAFF', 232, 249, 30, -.15);
  } else if (i === 5) {
    // Same worn pocket map and ballpoint annotation as the copy by the bed.
    c.save();
    c.scale(w / 504, h / 248);
    c.translate(-516, -1796);
    nightMap(c);
    c.restore();
  } else if (i === 4) laundry(c, w, h);
  else if (i === 6) newspaper(c, film, w, h);
  else if (i === 13) transit(c, w, h);
  else if (i === 9 || i === 14) {
    const cols = i === 9 ? 2 : 1, rows = 3;
    const dx = (w - 17) / cols, dy = (h - 21) / rows;
    rect(c, '#1b1919', 0, 0, w, h);
    for (let n = 0; n < cols * rows; n++) {
      const x = n % cols * dx + 13, y = Math.floor(n / cols) * dy + 17;
      film.expose(c, i === 9 ? n : 6 + n, x, y, dx - 10, dy - 15);
      print(c, '▸ ' + (18 + n + i), x + 3, y + dy - 5, 'bold 9px ' + mono, '#c18e4e');
    }
    if (i === 9) circle(c, w * .71, h * .49, 88, 52, '#c35128');
  } else if (i === 3 || i === 7) {
    rect(c, ivory, 0, 0, w, h);
    film.expose(c, i === 3 ? 0 : 1, 12, 12, w - 24, h - 54);
    jot(c, i === 3 ? 'last car east' : 'across the tracks', 21, h - 10, 24, -.022);
    print(c, i === 3 ? '08.12' : '08.15', w - 76, h - 14, 'bold 15px ' + mono);
  } else stationery(c, i, w, h);
}

export function printPhoto(c: Paper, film: Negatives, name: 'team' | 'platform' | 'clara' | 'lobby',
  label: string, w: number, h: number) {
  const edge = 12, lip = h > 330 ? 60 : 46;
  rect(c, ivory, 0, 0, w, h);
  film.expose(c, name, edge, edge, w - edge * 2, h - edge - lip);
  if (name === 'lobby') {
    rect(c, '#0b1528aa', edge, h - lip - 26, w - edge * 2, 26);
    print(c, 'CAM 04      02:10:04', 22, h - lip - 7, 'bold 17px ' + mono, '#d9e7d8', w - 48);
    print(c, label, 19, h - 15, 'bold 20px ' + mono, blue, w - 38);
  } else {
    jot(c, label, 21, h - 12, h > 330 ? 35 : 26, -.022, pen, w - 43);
  }
}

export function notebook(c: Paper, w: number, h: number) {
  rect(c, '#ded5b5', 0, 0, w, h);
  for (let y = 35; y < h; y += 44) rect(c, '#485f7257', 0, y, w, 1.5);
  rect(c, '#b4534666', 42, 0, 2, h);
  jot(c, 'Start with', 64, h * .34, 39, -.058);
  jot(c, 'daemon0.conf', 60, h * .55, 45, -.041, pen, w - 90);
  c.beginPath();
  c.moveTo(61, h * .59);
  c.quadraticCurveTo(w * .4, h * .6, w - 60, h * .55);
  c.strokeStyle = red;
  c.lineWidth = 2.4;
  c.stroke();
  jot(c, '— K', w - 151, h * .8, 39, -.13);
  print(c, '03:11', 63, h - 30, 'bold 17px ' + mono);
}

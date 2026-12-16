import { random } from './space';

// The last two columns beneath the labels hold the corner of the rug
// (mirrored at its centre) and the transfer on Vale's chipped station mug.
export function housewares(c: CanvasRenderingContext2D) {
  const rand = random(0xe4b),
    red = '#853c2d',
    ochre = '#b88651',
    cream = '#e0c393',
    lake = '#264648',
    navy = '#203038';
  c.save();
  c.beginPath();
  c.rect(1024, 1792, 512, 256);
  c.clip();
  c.translate(1032, 1800);
  c.scale(496 / 1020, 240 / 920);
  c.fillStyle = '#622e29';
  c.fillRect(-16, -32, 1052, 984);
  function path(color: string, points: number[], stroke = 0) {
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i]!, points[i + 1]!);
    c.closePath();
    if (stroke) {
      c.lineWidth = stroke;
      c.strokeStyle = color;
      c.stroke();
    } else {
      c.fillStyle = color;
      c.fill();
    }
  }
  function bloom(x: number, y: number, r: number, petal: string, heart: string) {
    c.save();
    c.translate(x, y);
    for (let j = 0; j < 8; j++) {
      c.rotate(Math.PI / 4);
      path(petal, [0, 0, r * 0.239, r * 0.61, 0, r, -r * 0.239, r * 0.61]);
    }
    path(heart, [0, -0.32 * r, 0.32 * r, 0, 0, 0.32 * r, -0.32 * r, 0]);
    c.restore();
  }
  // Alternating rosettes sit in a lattice of broken diamonds.
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 6; j++) {
      const x = i * 141,
        y = j * 121;
      path(ochre, [x - 141, y, x, y - 121, x + 141, y, x, y + 121], 3);
      bloom(x, y, 51, (i + j) % 2 ? ochre : lake, cream);
    }
  function star(r: number, color: string) {
    const points: number[] = [];
    for (let j = 0; j < 32; j++) {
      const a = (j * Math.PI) / 16,
        k = r * [1, 0.783, 0.81, 0.783][j % 4]!;
      points.push(k * Math.sin(a), k * Math.cos(a));
    }
    path(color, points);
  }
  function centre() {
    star(524, navy);
    star(499, cream);
    star(486, ochre);
    star(471, lake);
    star(389, navy);
    star(365, ochre);
    star(352, red);
    star(333, navy);
    for (let i = 0; i < 8; i++) {
      c.rotate(Math.PI / 4);
      bloom(0, 412, 45, ochre, red);
      path(cream, [0, 89, -27, 154, -18, 201, 0, 236, 18, 201, 27, 154], 9);
      path(red, [0, 141, 12, 164, 0, 202, -12, 164]);
      for (const side of [-1, 1]) path(lake, [side * 58, 111, side * 97, 169, side * 77, 203]);
      bloom(0, 274, 36, red, ochre);
    }
    star(132, ochre);
    star(111, red);
    bloom(0, 0, 87, cream, navy);
  }
  centre();
  c.save();
  c.translate(842, 746);
  c.scale(0.62, 0.62);
  centre();
  c.restore();
  for (const [w, color] of [
    [211, navy],
    [198, ochre],
    [188, red],
    [176, cream],
    [168, lake],
    [144, navy],
    [61, red],
    [52, ochre],
    [42, navy],
  ] as const) {
    c.fillStyle = color;
    c.fillRect(1020 - w, -22, w + 16, 980);
    c.fillRect(-25, 920 - w, 1070, w + 32);
  }
  for (let i = 0; i < 11; i++) {
    bloom(916, 82 * i, 43, i % 2 ? red : ochre, cream);
    bloom(83 * i, 817, 43, i % 2 ? ochre : red, cream);
  }
  for (let i = 0; i < 45; i++) {
    const color = i % 2 ? ochre : lake;
    path(color, [989, i * 21 - 9, 1001, i * 21, 989, i * 21 + 9, 977, i * 21]);
    path(color, [i * 23 - 10, 898, i * 23, 884, i * 23 + 10, 898, i * 23, 912]);
  }
  // Faded rows of pile catch different amounts of the dye.
  for (let y = 0; y < 920; y += 4) {
    c.fillStyle = rand() > 0.5 ? '#e4d7b9' : '#2d1517';
    c.globalAlpha = 0.04 + rand() * 0.16;
    c.fillRect(-11, y, 1040, 2.7);
  }
  c.restore();

  c.save();
  c.translate(1792, 1920);
  c.fillStyle = 'white';
  c.fillRect(-128, -128, 256, 256);
  for (const r of [109, 99, 66]) {
    c.strokeStyle = lake;
    c.lineWidth = r === 99 ? 3 : 6;
    c.beginPath();
    c.arc(0, 0, r, 0, 2 * Math.PI);
    c.stroke();
  }
  c.fillStyle = lake;
  c.font = '900 22px monospace';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const name = 'METRO EAST  •  LINE 04  •  ';
  for (let j = 0; j < name.length; j++) {
    c.save();
    c.rotate((j - 4.5) * ((2 * Math.PI) / name.length));
    c.fillText(name[j]!, 0, -82);
    c.restore();
  }
  path(lake, [-48, 26, 0, -49, 48, 26, 28, 26, 0, -17, -28, 26]);
  for (const x of [-21, 0, 21]) {
    c.fillStyle = red;
    c.fillRect(x - 8, 34, 16, 8);
  }
  c.restore();
}

// Two facing pages in a single decal. Leave a dark gutter under the wire binding.
export function fieldNotes(c: CanvasRenderingContext2D) {
  const rand = random(0x0402);
  const paper = c.createLinearGradient(0, 0, 248, 0);
  paper.addColorStop(0, '#d6c39c');
  paper.addColorStop(0.39, '#edddb8');
  paper.addColorStop(0.5, '#a3926e');
  paper.addColorStop(0.58, '#e5d7af');
  paper.addColorStop(1, '#e7dab9');
  c.fillStyle = paper;
  c.fillRect(0, 0, 248, 120);
  c.fillStyle = '#33597247';
  for (let y = 19; y < 114; y += 9) c.fillRect(2, y, 244, 0.65);
  c.fillStyle = '#ae503876';
  for (const x of [19, 145]) c.fillRect(x, 1, 0.75, 118);
  c.save();
  c.translate(21, 17);
  c.rotate(-0.027);
  c.font = 'italic bold 11px cursive';
  c.fillStyle = '#923526';
  c.fillText('East line    /    04', 0, 0, 89);
  c.fillText('night shift', 128, 2, 85);
  c.font = 'italic 9px cursive';
  c.fillStyle = '#34373e';
  const lines = ['last train  02.21', 'north platform', '', 'check signal', 'before sunrise', '', 'call back'];
  for (let i = 0; i < lines.length; i++) c.fillText(lines[i]!, 1 + rand() * 4, 17 + 9 * i + rand(), 83);
  c.strokeStyle = '#243c4a';
  c.lineWidth = 1.45;
  c.beginPath();
  c.moveTo(132, 76);
  c.lineTo(151, 59);
  c.lineTo(153, 27);
  c.lineTo(183, 27);
  c.lineTo(205, 43);
  c.lineTo(207, 87);
  c.stroke();
  for (const [x, y] of [[152, 59], [154, 28], [182, 27], [205, 46]] as const) {
    c.beginPath();
    c.arc(x, y, 3.2, 0, 6.29);
    c.fill();
  }
  c.strokeStyle = '#a03428';
  c.beginPath();
  c.ellipse(153, 60, 12, 9, -0.5, 0, 6.05);
  c.moveTo(3, 73);
  c.lineTo(44, 71);
  c.stroke();
  c.restore();
  c.strokeStyle = '#85481a40';
  c.lineWidth = 2.4;
  c.beginPath();
  c.arc(76, 126, 28, 3.27, 5.61);
  c.stroke();
}

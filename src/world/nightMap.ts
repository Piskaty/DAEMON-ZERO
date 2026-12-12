import { random } from './space';

// A creased network map shared by the wall above the nightstand and the
// folded copy on the desk. Use the spare wide strip on the decal sheet.
export function nightMap(c: CanvasRenderingContext2D) {
  const rand = random(0x33b1);
  const paper = '#dec599',
    ink = '#142c38',
    blue = '#257570',
    red = '#bb3d25';
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  const dot = (x: number, y: number, r: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  };
  const label = (title: string, size: number, x: number, y: number, color = ink) => {
    c.font = `bold ${size}px sans-serif`;
    c.fillStyle = color;
    c.fillText(title, x, y);
  };
  const path = (color: string, width: number, pts: number[][]) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    for (const [x, y] of pts) c.lineTo(x!, y!);
    c.stroke();
  };
  c.save();
  c.translate(516, 1796);
  c.scale(1, 0.5);
  rect(0, 0, 504, 496, paper);
  rect(11, 11, 482, 80, ink);
  dot(53, 50, 27, red);
  label('M', 34, 39, 62, paper);
  label('METRO EAST', 33, 93, 53, paper);
  label('N I G H T    S E R V I C E    /    2 3 . 0 0   –   0 5 . 0 0', 11, 96, 76, paper);
  label('04', 51, 410, 70, paper);
  c.save();
  c.beginPath();
  c.rect(12, 104, 480, 306);
  c.clip();
  for (let i = 0; i < 34; i++)
    for (let j = 0; j < 20; j++) {
      const x = 14 + i * 15,
        y = j * 16 + 106;
      rect(x, y, 11 + rand() * 2, 11 + rand() * 2, rand() > 0.51 ? '#c9b188' : '#d5bb90');
    }
  path('#7fa0a1', 37, [
    [322, 75],
    [322, 155],
    [223, 254],
    [223, 334],
    [126, 431],
  ]);
  path(ink, 8, [
    [39, 267],
    [39, 216],
    [112, 143],
    [184, 143],
    [252, 211],
    [439, 211],
    [481, 169],
  ]);
  path(blue, 9, [
    [53, 394],
    [145, 302],
    [145, 231],
    [210, 166],
    [269, 166],
    [380, 277],
    [380, 386],
  ]);
  path(red, 10, [
    [13, 327],
    [73, 327],
    [120, 280],
    [291, 280],
    [360, 211],
    [438, 211],
    [464, 237],
    [464, 386],
  ]);
  for (const [x, y] of [
    [39, 216],
    [112, 143],
    [184, 143],
    [297, 211],
    [438, 211],
    [71, 327],
    [324, 247],
    [380, 277],
    [464, 301],
    [380, 368],
    [145, 231],
    [212, 166],
    [252, 280],
  ] as const) {
    dot(x, y, 6, ink);
    dot(x, y, 3.8, paper);
  }
  for (const [x, y, name] of [
    [145, 280, 'LAUNDRY'],
    [325, 222, 'MERCY'],
    [304, 193, 'WEST HOUSE'],
    [249, 167, 'CENTRAL'],
    [90, 357, 'DOCKS'],
    [464, 375, 'VANGUARD'],
  ] as const) {
    dot(x, y, 10, ink);
    dot(x, y, 6, paper);
    const p = Math.min(x + 9, 485 - name.length * 8.6);
    rect(p, y - 21, name.length * 8.5 + 3, 17, paper);
    label(name, 13, p + 2, y - 8);
  }
  c.restore();
  rect(12, 422, 481, 62, ink);
  label('EASTBOUND   /   LAST TRAIN    02 21', 17, 24, 448, paper);
  label('KEEP YOUR TICKET   •   SHOW ON REQUEST', 11, 24, 469, paper);
  for (let i = 0; i < 39; i++) rect(360 + i * 3, 431, 0.4 + rand() * 2.2, 44, paper);
  // Clara circled the transfer in ballpoint. The second loop misses.
  c.strokeStyle = '#912814';
  c.lineWidth = 2;
  for (let i = 0; i < 2; i++) {
    c.beginPath();
    c.ellipse(171 + i * 5, 274, 58, 27, -0.32 + rand() * 0.1, 0, Math.PI * 1.95);
    c.stroke();
  }
  for (let i = 0; i < 2800; i++)
    rect(rand() * 504, rand() * 496, rand() * 3, 1, rand() < 0.49 ? '#30201530' : '#fff9cf32');
  for (let i = 1; i < 4; i++) {
    rect(i * 126 - 3, 0, 3, 496, '#422a1525');
    rect(i * 126, 0, 2, 496, '#fffddc67');
  }
  rect(0, 247, 504, 2, '#32171442');
  rect(0, 249, 504, 2, '#fffddc45');
  c.restore();
}

import { Fx, M, type Mesh } from './mesh';
import type { Vec } from './space';

// Atlas coordinates also locate the brass stems, the knots in the thread
// and the curled edges of the paper. Keep the central print under the
// existing "Turn photo over" target, and the bottom rail free for film.
export const boardWidth = 2048, boardHeight = 1200, sheetHeight = 1600;
export type Mount = {
  x: number; y: number; w: number; h: number; tilt: number;
  pinX: number; pinY: number; color: number;
};

const red = 0xa73b26, green = 0x205d57, bone = 0xe9c896, black = 0x322d2a;
function mount(x: number, y: number, w: number, h: number, tilt: number, bias: number, color: number): Mount {
  const u = w * bias, v = 13 - h / 2;
  const pinX = x + u * Math.cos(tilt) - v * Math.sin(tilt);
  const pinY = y + v * Math.cos(tilt) + u * Math.sin(tilt);
  return { x, y, w, h, tilt, pinX, pinY, color };
}
export const files = [
  mount(257, 490, 395, 285, -.052, .27, red),
  mount(607, 569, 293, 290, .064, -.12, black),
  mount(495, 813, 404, 211, -.042, .03, bone),
  mount(240, 178, 366, 246, .087, -.16, green),
  mount(578, 212, 248, 342, -.072, .07, red),
  mount(989, 241, 448, 379, -.029, -.27, bone),
  mount(1404, 240, 297, 360, .048, .17, red),
  mount(1792, 200, 354, 239, -.123, .06, black),
  mount(1426, 567, 306, 243, -.068, -.06, green),
  mount(1795, 545, 374, 332, .043, -.24, bone),
  mount(1813, 885, 300, 249, -.09, -.12, green),
  mount(1453, 821, 325, 198, .056, .15, red),
];
export const photograph = mount(1014, 612, 456, 286, -.065, .32, red);
export const ticket = mount(987, 865, 482, 125, .019, -.41, black);
export const strip = mount(163, 855, 171, 373, .118, .01, red);
export const mounts = [...files, photograph, ticket, strip];

const point = (x: number, y: number, z: number): Vec =>
  [(x / boardWidth - .5) * 2.31, 1.904 + (.5 - y / boardHeight) * 1.35, z];

// Raise the free lower edge a few millimetres. Project the ink from the
// common sheet so a thread crossing two sheets keeps its registration.
function paper(b: Mesh, m: Mount, i: number) {
  function corner(u: number, v: number, z: number) {
    const x = m.x + u * Math.cos(m.tilt) - v * Math.sin(m.tilt);
    const y = m.y + u * Math.sin(m.tilt) + v * Math.cos(m.tilt);
    return { position: point(x, y, z), uv: [x / boardWidth, y / sheetHeight] };
  }
  const span = m.w / 2 - 1, end = m.h / 2 - 1;
  function edge(u: number) {
    const t = u / span, lift = .002 + (i % 3) * .0014;
    return [
      corner(u, end, .101 + lift * (1 + t * (i % 2 ? .72 : -.72))),
      corner(u, end - 32, .101 + lift * .21),
      corner(u, -end, .101),
    ];
  }
  const left = edge(-span), right = edge(span);
  for (let k = 0; k < 2; k++) {
    const a = left[k]!, d = left[k + 1]!, e = right[k]!, f = right[k + 1]!;
    b.quad(a.position, e.position, f.position, d.position, 0xffffff, M.Board, Fx.None,
      [...a.uv, ...e.uv, ...f.uv, ...d.uv]);
  }
}

export function evidenceWall(b: Mesh) {
  b.box(0, 1.904, .048, 2.398, 1.431, .085, 0x5c4331, M.Wood, .018);
  b.box(0, 1.904, .092, 2.32, 1.362, .012, 0x93623c, M.Cloth);
  b.plate([0, 1.904, .1], 2.31, 1.35, 0xffffff, M.Board, Fx.None, [0, .75, 1, 0]);
  // Raised walnut lip with a narrow, discoloured metal rebate.
  for (const sign of [-1, 1]) {
    b.box(sign * 1.171, 1.904, .097, .032, 1.393, .022, 0x5f3d28, M.Wood);
    b.box(0, 1.904 + sign * .687, .097, 2.313, .024, .022, 0x67452e, M.Wood);
    b.box(sign * 1.157, 1.904, .109, .006, 1.358, .005, 0x996c39, M.Steel);
    b.box(0, 1.904 + sign * .677, .109, 2.308, .006, .005, 0x996c39, M.Steel);
  }
  mounts.forEach((m, i) => {
    paper(b, m, i);
    const p = point(m.pinX, m.pinY, .1);
    const end: Vec = [p[0] + .0015 * Math.sin(i), p[1] - .002, .113];
    b.rod(p, end, .0018, 0x9e7b54, M.Steel, 6);
    b.lathe([end[0], end[1], .11], [end[0], end[1], .126],
      [[0, 0], [.05, .0076], [.19, .0083], [.36, .0054], [.69, .0054],
        [.76, .0079], [.92, .0076], [1, 0]], m.color, M.Enamel, 8);
  });
}

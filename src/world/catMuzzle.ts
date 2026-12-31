import { Fx, type Mesh } from './mesh';
import { bell, skin, spline, type Grid } from './catSculpt';
import { clamp, lerp, range, type Vec } from './space';

// The nasal planum wraps sideways onto the two wings. Sections run from
// the philtrum to the hairy bridge. Dimensions are millimetres, in the
// skull frame, ordered as height, half-width, crest and outer return.
const leather = [
  [-37.04, .31, 63.18, 63.09], [-35.64, 2.14, 67.74, 64.37],
  [-33.7, 3.64, 70.24, 65.13], [-32.44, 4.59, 71.27, 65.91],
  [-31.6, 6.92, 72.36, 66.82], [-30.21, 8.36, 72.97, 66.43],
  [-28.69, 9.11, 73.45, 65.88], [-27.09, 9.32, 73.62, 65.69],
  [-25.88, 9.11, 73.19, 65.72], [-24.89, 8.77, 71.89, 65.47],
  [-24.31, 7.54, 70.12, 64.89], [-23.63, 6.2, 68.92, 64.19],
  [-23.21, 2.27, 67.09, 64.08],
] as const;
const mid = 24, inner = 4, outer = 18, low = 8, high = 16;
function opening(column: number, row: number) {
  const x = Math.abs(column + .5 - mid);
  return x > inner && x < outer && row >= low && row < high;
}

// A continuous ring rolls into the nostril from the perimeter of each
// cut. It narrows towards the lateral slit and curls under the alar rim.
// Colour marks this patch for wet mucosa and self-occlusion in depth.
function nostril(b: Mesh, sign: number, grid: Grid) {
  const at = (col: number, row: number) => grid[row]![mid + sign * col]!;
  const loop: Grid[number] = [];
  for (let i = inner; i < outer; i++) loop.push(at(i, low));
  for (let j = low; j < high; j++) loop.push(at(outer, j));
  for (let i = outer; i > inner; i--) loop.push(at(i, high));
  for (let j = high; j > low; j--) loop.push(at(inner, j));
  if (sign > 0) loop.reverse();
  loop.push(loop[0]!);
  const twist = .107 * sign;
  skin(b, loop.length - 1, 10, (s,t) => {
    const { p, n } = loop[Math.round(s * (loop.length - 1))]!;
    if (t === 1) return p;
    const dx = Math.abs(p[0]) - 5.26;
    const a = Math.atan2((p[1] + 28.76 - .28 * dx) / 2.89, dx / 3.14);
    const u = Math.cos(a), v = Math.sin(a);
    const x = 5.55 + 2.48 * u + .29 * v;
    const lip: Vec = [x * sign, -29.16 + .33 * (x - 5.41) + (1.02 - .29 * u) * v + twist,
      71.17 - .54 * (x - 5.41) + 1.31 * v + .17 * v * v];
    if (t < .50) {
      const wall = lerp([sign * 5.26, -28.35, 66.86], lip, Math.sin(Math.PI * t));
      wall[2] -= .86 * Math.sin(Math.PI * t * 2);
      return wall;
    }
    // Let the arc turn smoothly onto the surrounding plate. Match the
    // slope there, so a moving highlight crosses the join without two
    // vertical ridges appearing above the nostrils.
    const f = (t - .50) * 2, g = 1 - f;
    const crest = lerp(lip, p, f);
    const fall = (n[0] * (lip[0] - p[0]) + n[1] * (lip[1] - p[1])) / Math.max(.18, n[2]);
    crest[2] = lip[2] + (p[2] - lip[2]) * f * f * (3 - 2 * f) +
      (1.84 + .71 * v) * f * g * g - clamp(fall, -3, 3) * f * f * g;
    return crest;
  }, 0xdb6647, true, { border: loop });
}

export function nose(b: Mesh) {
  b.fx = Fx.CatFace;
  const grid = skin(b, mid * 2, (leather.length - 1) * 2, (s,t) => {
    const k = t * (leather.length - 1);
    const a = (s - .5) * Math.PI;
    const x = spline(leather, k, 1) * Math.sin(a);
    const split = .31 * bell(x / .79) * (1 - range(t, 0, .26));
    const y = spline(leather, k, 0) + split + .47 * bell((Math.abs(x) - 5.84) / 3.1) * range(t, .57, .81);
    const rear = spline(leather, k, 3), front = spline(leather, k, 2);
    const cleft = bell(x / .79) * (.146 + .77 * range(-y, 27, 34));
    return [x, y, rear + (front - rear) * Math.cos(a) - cleft];
  }, 0xdc8576, false, { cut: opening });
  nostril(b, -1, grid);
  nostril(b, 1, grid);
}

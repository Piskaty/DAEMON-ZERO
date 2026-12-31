import { Fx, type Mesh } from './mesh';
import { bell, skin, tau, type Grid } from './catSculpt';
import { lerp, mix, range } from './space';

// Two adjacent rings of the skull follow the upper and lower margins
// of the lips. Keep the surrounding muzzle and the whisker roots fixed.
const mouthRow = 33, first = 28, width = 16;
export function lipHeight(row: number, x: number, y: number, front: number) {
  if (row <= 31 || row >= 38 || x >= 25 || front <= .63) return y;
  const seam = -40 - 3.88 * bell((x - 11) / 9.5);
  const level = row <= mouthRow ? mix(-38.25, seam + .137, (row - 31) / 2)
    : row < mouthRow + 1 ? seam + .137 - .322 * (row - mouthRow)
    : mix(seam - .185, -47, (row - mouthRow - 1) / 4);
  return mix(level, y, range(x, 19, 25));
}

export function mouthCut(column: number, row: number) {
  return row === mouthRow && column >= first && column < first + width;
}

// CatFace uses green above .91 for whiskers. Below it the red channel
// identifies the oral lining, tongue and nose in increasing order.
export function mouth(b: Mesh, skull: Grid) {
  b.fx = Fx.CatFace;
  skin(b, width, 10, (s,t) => {
    const col = first + Math.round(s * width);
    const a = skull[mouthRow]![col]!.p, c = skull[mouthRow + 1]![col]!.p;
    if (t === 0) return a;
    if (t === 1) return c;
    const p = lerp(a, c, t);
    const corner = range(Math.min(s, 1 - s), .0, .28);
    p[2] -= 16 * corner * Math.sin(Math.PI * t) ** 2;
    return p;
  }, 0x00a0ff, false);

  // The tongue retracts behind the lips. Elliptical sections flatten
  // over the wrist, with a central groove and rounded leading edge.
  skin(b, 20, 19, (s,t) => {
    const angle = tau * (s - .5);
    const a = Math.sin(angle), h = Math.cos(angle);
    const roll = Math.max(0, (t - .781) / .219);
    const tip = Math.sqrt(Math.max(.0005, 1 - roll * roll));
    const trough = .69 * bell(a / .213) * Math.max(0, h);
    const wide = 5.91 + 1.72 * range(t, .21, .77);
    return [-a * wide * tip, -43 + tip * (h * (2.41 - .64 * t) - trough),
      41 + 13 * t];
  }, 0x50a0ff);
}

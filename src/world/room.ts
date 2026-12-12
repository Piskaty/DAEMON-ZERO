import { Mesh, M, Fx } from './mesh';
import { random, type Vec, add, sub, unit, cross } from './space';
const frame = 0x304341,
  base = 0x33302c;
function bay(b: Mesh, w: number, count: number) {
  b.box(0, 0.253, 0, w, 0.506, 0.16, 0x948778, M.Wall);
  b.box(0, 3.151, 0, w, 0.377, 0.225, 0x64645b, M.Wall);
  b.box(0, 0.519, 0.096, w, 0.102, 0.382, 0x895f43, M.Wood, 0.011);
  for (let i = 0; i <= count; i++) {
    const x = w * (i / count - 0.5);
    b.box(x, 1.796, 0, 0.074, 2.52, 0.184, frame, M.Steel, 0.005);
    b.box(x, 1.798, 0.105, 0.038, 2.52, 0.037, 0x505751, M.Steel);
    for (const y of [0.66, 2.453, 2.935]) b.rod([x, y, 0.11], [x, y, 0.133], 0.012, 0x999582);
  }
  for (const y of [0.604, 2.513, 2.975]) {
    b.box(0, y, 0, w, 0.077, 0.139, frame, M.Steel);
    b.box(0, y + 0.016, 0.074, w, 0.012, 0.03, 0x606465, M.Steel);
  }
  b.box(0, 2.929, 0.154, w, 0.108, 0.142, 0x594e43, M.Steel);
  for (let i = 0; i < 9; i++) {
    const y = 2.856 - i * 0.045;
    b.box(0, y, 0.163, w, 0.012, 0.071, 0x866f56, M.Wood, 0, Fx.Blind);
  }
  for (let i = 0; i < count; i++) {
    const x = w * ((i + 0.52) / count - 0.5);
    b.rod([x, 2.494, 0.19], [x, 2.931, 0.19], 0.004, 0xbbaf94);
  }
}
export function plant(b: Mesh, p: Vec, s: number) {
  const rng = random(112 + Math.round(s * 400));
  const pt = (x: number, y: number, z: number): Vec => add(p, [x * s, y * s, z * s]);
  b.lathe(
    p,
    pt(0, 0.204, 0),
    [
      [0, 0.079],
      [0.88, 0.112],
      [0.89, 0.121],
      [1, 0.121],
      [1, 0.095],
      [0.93, 0.095],
      [0.93, 0],
    ],
    0xb35e39,
    M.Enamel,
    20,
  );
  b.rod(pt(0, 0.189, 0), pt(0, 0.196, 0), s * 0.1, 0x382a1e, M.Floor, 16);
  b.lathe(
    p,
    pt(0, 0.033, 0),
    [
      [0, 0.106],
      [0.84, 0.132],
      [1, 0.132],
      [1, 0.102],
    ],
    0x774230,
    M.Enamel,
    24,
  );
  // Curled leaves, with an off-centre rib, a light edge and a few dry tips.
  for (let i = 0; i < 19; i++) {
    const a = i * 2.39,
      h = 0.16 + rng() * 0.49,
      x = Math.cos(a),
      z = Math.sin(a),
      l = (0.83 - h) * 0.56,
      width = 0.018 + rng() * 0.033;
    const tint = [0x43643c, 0x568040, 0x648741, 0x7d8c39][i % 4]!;
    const spine = (t: number, k: number) => {
      const d = l * (0.16 + 0.86 * t),
        u =
          0.023 * Math.sin(t * 5 + i) +
          k * width * (1 + 0.126 * Math.sin(t * 21 + i + k)) * Math.abs(Math.sin(Math.PI * t)) ** 0.78;
      return pt(
        x * d + z * u,
        0.2 +
          h * (0.38 + 0.66 * Math.sin(t * 2.04)) -
          0.21 * t * t * l -
          (0.013 * Math.abs(k) + 0.012 * k * Math.sin(i + t * 6)) * Math.sin(t * 3.14),
        z * d - x * u,
      );
    };
    b.rod(pt(x * 0.012, 0.187, z * 0.012), spine(0, 0), 0.0025 * s, 0x496138, M.Leaf, 4);
    // A continuous surface on either side of the folded midrib. Give
    // the whole blade a common UV for pigmentation and smaller veins.
    const normal = (t: number, k: number) =>
      unit(cross(sub(spine(t + 0.002, 0), spine(t - 0.002, 0)), sub(spine(t, k), spine(t, 0))));
    for (let j = 0; j < 11; j++) {
      const t = j / 11,
        r = (j + 1) / 11;
      for (const k of [-1, 1]) {
        const left = normal(Math.max(0.004, t), k),
          right = normal(Math.min(0.996, r), k);
        b.quad(
          spine(t, 0),
          spine(r, 0),
          spine(r, k),
          spine(t, k),
          tint,
          M.Leaf,
          Fx.None,
          [t, 0, r, k],
          [left, right, right, left],
        );
      }
    }
  }
}
export function room(b: Mesh) {
  b.box(0, -0.071, 0, 8.2, 0.142, 6.11, 0x84654c, M.Floor);
  b.box(0, 3.4, 0, 8.2, 0.15, 6.2, 0xa99c85, M.Wall);
  b.box(0, 1.65, 3.08, 8.1, 3.34, 0.16, 0xbda891, M.Wall);
  b.box(-4.08, 1.65, 0, 0.16, 3.34, 6.1, 0x948c79, M.Wall);
  b.box(4.08, 1.65, 0.935, 0.16, 3.34, 4.14, 0xa6a489, M.Wall);
  b.at([0, 0, -3]);
  bay(b, 8, 5);
  b.at([4, 0, -2.05], Math.PI / 2);
  bay(b, 1.9, 2);
  b.at([0, 0, 0]);
  b.fx = Fx.Cord;
  b.rod([0.896, 2.91, -2.717], [0.896, 1.51, -2.717], 0.005, 0xbeb394);
  b.rod([0.896, 1.444, -2.717], [0.896, 1.527, -2.717], 0.018, 0xbf8c54);
  b.fx = Fx.None;
  for (const x of [-3.88, -1.47, 1.58, 3.88]) b.box(x, 3.211, 0, 0.159, 0.235, 6.01, base, M.Wood);
  for (const y of [2.91, 3.08, 3.182]) {
    b.rod([-3.87, y, -2.98], [-3.87, y, 3], 0.043, 0x896046);
    b.rod([3.854, y, -1.161], [3.854, y, 3], 0.046, frame);
  }
  for (let i = 0; i < 22; i++)
    b.box(-2.123 + i * 0.073, 0.293, -2.73, 0.053, 0.432, 0.229, 0x867f70, M.Enamel, 0.021);
  for (const y of [0.12, 0.451]) b.rod([-2.29, y, -2.71], [-0.44, y, -2.71], 0.032, 0x918661);
  for (const x of [-2.215, -0.486]) {
    b.rod([x, 0.02, -2.709], [x, 0.196, -2.709], 0.023, 0x978774);
    b.rod([x, 0.016, -2.709], [x, 0.042, -2.709], 0.049, frame);
  }
  b.rod([-0.463, 0.45, -2.709], [-0.348, 0.45, -2.709], 0.043, frame);
  b.rod([-0.373, 0.45, -2.708], [-0.373, 0.524, -2.708], 0.015, frame);
  b.rod([-0.373, 0.499, -2.708], [-0.373, 0.52, -2.708], 0.051, 0x922b1e, M.Enamel, 9);
  plant(b, [-1.85, 0.573, -2.79], 1.22);
  plant(b, [3.64, 0.573, -2.79], 1.93);
  b.box(-2.89, 0.384, -2.14, 0.783, 0.274, 0.721, 0x68412a, M.Leather, 0.117);
  b.box(-2.89, 0.807, -2.447, 0.762, 0.674, 0.206, 0x643a2c, M.Leather, 0.091);
  b.box(-2.87, 0.543, -2.121, 0.565, 0.107, 0.547, 0x845431, M.Leather, 0.049);
  // Fringed throw over the back of the reading chair.
  for (let j = 0; j < 22; j++) {
    const x = -2.886 + j * 0.014,
      y = 1.162 + 0.006 * Math.cos(j * 2.4),
      c = j < 3 || j === 16 || j === 19 ? 0xb7aa86 : 0x426263;
    b.box(x, y, -2.445, 0.015, 0.029, 0.205, c, M.Cloth);
    b.box(x, y - 0.141, -2.335, 0.015, 0.308, 0.019, c, M.Cloth);
    b.rod([x, y - 0.287, -2.335], [x, y - 0.332 - 0.019 * Math.cos(j), -2.329], 0.002, 0xb7aa86, M.Cloth, 4);
  }
  for (const x of [-3.238, -2.543]) {
    b.box(x, 0.512, -2.147, 0.167, 0.416, 0.727, 0x603829, M.Leather, 0.073);
    for (const z of [-2.4, -1.88]) b.rod([x, 0.012, z], [x, 0.32, z], 0.045, base);
  }
}
export function glass(b: Mesh) {
  b.plate([0, 1.78, -3.012], 8, 2.42, 0xffffff, M.Glass);
  b.plate([4.01, 1.78, -2.04], 1.94, 2.42, 0xffffff, M.Glass, Fx.None, undefined, [0, 0, 1]);
}

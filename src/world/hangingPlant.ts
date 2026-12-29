import { Fx, M, type Mesh } from './mesh';
import { type Vec, add, sub, unit, cross, random } from './space';

// Adjacent facets reuse the same point and derivative samples. A single
// smooth UV chart spans the midrib, from the petiole to the drip tip.
export function leafGrid(b: Mesh, blade: (t: number, k: number) => Vec, steps: number,
  cols: number, color: number, fx: Fx) {
  const rows = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps, v = Math.max(.004, Math.min(.996, t));
    return Array.from({ length: cols + 1 }, (_, j) => {
      const k = 2 * j / cols - 1;
      const along = sub(blade(v + .002, k), blade(v - .002, k));
      const across = sub(blade(v, k + .002), blade(v, k - .002));
      return { t, k, p: blade(t, k), n: unit(cross(along, across)) };
    });
  });
  for (let i = 0; i < steps; i++) {
    const a = rows[i]!, c = rows[i + 1]!;
    for (let j = 0; j < cols; j++) {
      const left = a[j]!, right = c[j]!, far = c[j + 1]!, near = a[j + 1]!;
      b.quad(left.p, right.p, far.p, near.p, color, M.Leaf, fx,
        [left.t, left.k, far.t, far.k], [left.n, right.n, far.n, near.n]);
    }
  }
}

// A folded heart-shaped blade. The midrib runs down the UV seam. Each
// half curls towards the light and ends in a long, drooping drip tip.
export function pothos(b: Mesh, node: Vec, angle: number, size: number, color: number) {
  const x = Math.cos(angle), z = Math.sin(angle);
  const blade = (t: number, k: number): Vec => {
    const arc = Math.max(0, Math.sin(Math.PI * t ** 0.61)) ** 0.82;
    const curl = 1 + 0.139 * Math.sin(angle * 3 + t * 9) * k + 0.067 * Math.cos(t * 15 + k);
    const width = 0.42 * k * size * arc * curl;
    const lobe = Math.max(0, 1 - t * 2.1);
    const reach = size * (.30 + t * (.89 - .39 * t) + .13 * arc * k * k - .32 * arc * lobe * k * k);
    const fall = size * ((.79 + .089 * Math.cos(angle * 3)) * t ** 1.65 - .12 +
      k * arc * (.189 * Math.sin(angle * 4 + t * 2.1) - .11 * k));
    return add(node, [x * reach - z * width, -fall, z * reach + x * width]);
  };
  b.rod(node, blade(0, 0), 0.0016, 0x918042, M.Cloth, 4);
  leafGrid(b, blade, 9, size > .106 ? 4 : 2, color, Fx.Vine);
}

export function hangingPlant(b: Mesh) {
  const rng = random(804), brass = 0xb38347, twine = 0xc3ac78;
  b.at([3.435, 2.19, -1.636]);
  // Cantilever from the timber beam and a three-way knotted sling.
  b.box(0.421, 0.909, 0, 0.094, 0.036, 0.089, brass, M.Steel, 0.005);
  b.rod([0.432, 0.895, 0], [0.26, 0.8, 0], 0.009, brass);
  b.wire([[0.424, 0.906, 0], [0.424, 0.8, 0], [0, 0.8, 0], [-0.019, 0.779, 0],
    [0, 0.748, 0], [0.021, 0.764, 0]], 0.009, brass, M.Steel, 7);
  b.lathe([0, 0, 0], [0, 0.188, 0],
    [[0, 0], [0, 0.086], [0.04, 0.093], [0.79, 0.126], [0.81, 0.137],
      [0.95, 0.139], [1, 0.136], [1, 0.121], [0.83, 0.113]], 0xb05734, M.Plaster, 22);
  b.rod([0, 0.153, 0], [0, 0.17, 0], 0.119, 0x301f13, M.Plaster, 20);
  for (const y of [0.081, 0.09, 0.133])
    b.rod([0, y, 0], [0, y + 0.005, 0], 0.095 + 0.227 * y, brass, M.Steel, 22);
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3;
    const r = (w: number, y: number): Vec => [w * Math.cos(a), y, w * Math.sin(a)];
    b.wire([r(0, 0.755), r(0.142, 0.19), r(0.142, 0.15), r(0.098, 0.005), r(0, -0.035)],
      0.005, twine, M.Cloth, 6);
    b.rod(r(0.101, 0.358), r(0.092, 0.393), 0.012, brass, M.Wood, 7);
    b.rod(r(0, -0.032), r(0.016, -0.118 - 0.065 * rng()), 0.007, twine, M.Cloth, 5);
  }
  for (const y of [0.683, -0.047]) b.rod([0, y, 0], [0, y + 0.031, 0], 0.019, twine, M.Cloth, 7);
  const palette = [0x53752e, 0x376545, 0x7d8b30, 0x31582c, 0x688439];
  const tint = () => palette[Math.floor(palette.length * rng())]!;
  b.fx = Fx.Vine;
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4, r = rng() * 0.098;
    const top: Vec = [r * Math.cos(a), 0.23 + rng() * 0.1, r * Math.sin(a)];
    b.rod([0, 0.16, 0], top, 0.003, 0x74713c, M.Cloth, 5);
    pothos(b, top, a, 0.104 + rng() * 0.069, tint());
  }
  for (const [a, count] of [[0.56, 6], [1.73, 4], [2.77, 9], [4.23, 5], [5.51, 3]] as const) {
    const stem: Vec[] = [[0, 0.161, 0], [0.11 * Math.cos(a), 0.264, 0.11 * Math.sin(a)]];
    for (let j = 0; j < count; j++) {
      const sway = a + 0.19 * Math.sin(1.41 * j + a);
      const r = 0.172 + rng() * 0.029;
      const node: Vec = [r * Math.cos(sway), 0.216 - j * 0.087, r * Math.sin(sway)];
      stem.push(node);
      pothos(b, node, a + (j % 2 ? 1 : -1) * (0.58 + rng()), 0.14 + rng() * 0.02 - 0.071 * j / count, tint());
    }
    b.wire(stem, 0.0035, 0x667133, M.Cloth, 5);
  }
  b.fx = Fx.None;
  b.at([0, 0, 0]);
}

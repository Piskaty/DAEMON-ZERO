import { Fx, M, type Mesh } from './mesh';
import { type Vec, add, sub, unit, cross, random } from './space';

// A folded heart-shaped blade. The midrib runs down the UV seam. Each
// half curls towards the light and ends in a long, drooping drip tip.
export function pothos(b: Mesh, node: Vec, angle: number, size: number, color: number) {
  const x = Math.cos(angle), z = Math.sin(angle);
  const blade = (t: number, k: number): Vec => {
    const arc = Math.max(0, Math.sin(Math.PI * t ** 0.63)) ** 0.73;
    const curl = 1 + 0.099 * Math.sin(angle * 3 + t * 9) * k + 0.052 * Math.cos(t * 15 + k);
    const width = 0.42 * k * size * arc * curl;
    const reach = size * (0.32 + t * (0.89 - 0.39 * t) + 0.13 * arc * k * k);
    const fall = size * (0.79 * t ** 1.65 - 0.12 + k * arc * (0.12 * Math.sin(angle * 4 + t * 2.1) - 0.14 * k));
    return add(node, [x * reach - z * width, -fall, z * reach + x * width]);
  };
  const normal = (t: number, k: number) => {
    t = Math.max(0.005, Math.min(0.995, t));
    return unit(cross(sub(blade(t + 0.002, k), blade(t - 0.002, k)), sub(blade(t, k + 0.01), blade(t, k - 0.01))));
  };
  b.rod(node, blade(0, 0), 0.0016, 0x918042, M.Cloth, 4);
  for (let i = 0; i < 6; i++) for (const k of [-1, 0]) {
    const t = i / 6, e = (i + 1) / 6;
    b.quad(blade(t, k), blade(e, k), blade(e, k + 1), blade(t, k + 1), color, M.Leaf,
      Fx.Vine, [t, k, e, k + 1], [normal(t, k), normal(e, k), normal(e, k + 1), normal(t, k + 1)]);
  }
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

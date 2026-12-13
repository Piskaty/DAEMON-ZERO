import { Mesh, M, Fx } from './mesh';
import { type Vec, random, add, lantern, filament } from './space';

const brass = 0xb48142,
  ink = 0x1d2829,
  bone = 0xddc69f;

// Wire ribs pressed into washi, turned ends and the short braided flex.
function bedside(b: Mesh) {
  b.at(lantern);
  b.rod([0, 0.16, 0], [0, 1.467, 0], 0.006, ink);
  b.rod([0, 1.442, 0], [0, 1.49, 0], 0.073, brass);
  const radius = (t: number) => 0.067 + 0.154 * Math.pow(Math.sin(Math.PI * t), 0.59);
  const profile: [number, number][] = [];
  for (let i = 0; i <= 24; i++) profile.push([i / 24, radius(i / 24)]);
  b.lathe([0, -0.224, 0], [0, 0.224, 0], profile, bone, M.Shade, 36, Fx.Bedside);
  for (let j = 1; j < 24; j++) {
    const y = (0.448 * j) / 24 - 0.224,
      r = radius(j / 24) + 0.001;
    b.lathe(
      [0, y - 0.00086, 0],
      [0, y + 0.00086, 0],
      [
        [0, r],
        [1, r],
      ],
      0x895430,
      M.Wood,
      36,
    );
  }
  for (const s of [-1, 1]) {
    b.rod([0, 0.22 * s, 0], [0, 0.233 * s, 0], 0.077, ink, M.Wood, 24);
    b.rod([0, 0.233 * s, 0], [0, 0.239 * s, 0], 0.061, brass, M.Steel, 24);
  }
  b.rod([0, 0.198, 0], [0, 0.298, 0], 0.024, ink);
  b.rod([0, -0.24, 0], [0, -0.406, 0], 0.0017, ink);
  b.rod([0, -0.405, 0], [0, -0.449, 0], 0.008, brass);
  b.at([0, 0, 0]);
}

// A length of salvage bulbs clipped under the top rail. Cables are anchored
// to the mullions. Leave the story windows and blind control unobstructed.
export function tungsten(b: Mesh, halos = false) {
  const point = (x: number, t: number): Vec => [
    x + t * 1.6,
    2.795 - 0.149 * 4 * t * (1 - t),
    -2.721 + 0.046 * Math.sin(Math.PI * t),
  ];
  for (let i = 0; i < 5; i++) {
    const x = -4 + i * 1.6;
    if (!halos) {
      b.curve(point(x, 0), [x + 0.8, 2.497, -2.628], point(x, 1), 0.0052, ink, M.Leather, 12);
      b.rod([x, 2.795, -2.914], [x, 2.795, -2.7], 0.009, brass, M.Steel, 6);
    }
    for (const socket of [0, 1]) {
      const t = (filament.first + (i * 2 + socket) * filament.step - x) / 1.6;
      const [x0, y, z] = point(x, t);
      if (halos) {
        b.plate([x0, y - 0.077, z + 0.032], 0.55, 0.55, 0xff8631, M.Halo, Fx.String);
        continue;
      }
      b.rod([x0, y + 0.004, z], [x0, y - 0.048, z], 0.012, ink, M.Enamel, 8);
      b.rod([x0, y - 0.032, z], [x0, y - 0.049, z], 0.014, brass, M.Steel, 8);
      b.lathe(
        [x0, y - 0.103, z],
        [x0, y - 0.046, z],
        [
          [0, 0.003],
          [0.12, 0.015],
          [0.33, 0.021],
          [0.55, 0.021],
          [1, 0.009],
        ],
        0xff9c42,
        M.Light,
        12,
        Fx.String,
      );
    }
  }
}

function creeper(b: Mesh) {
  const rng = random(0xc147);
  b.at([-2.627, 2.046, -2.617]);
  b.lathe(
    [0, 0, 0],
    [0, 0.229, 0],
    [
      [0, 0],
      [0, 0.098],
      [0.88, 0.141],
      [0.91, 0.158],
      [1, 0.158],
      [1, 0.131],
      [0.91, 0],
    ],
    0xa85638,
    M.Enamel,
    20,
  );
  for (const h of [0.176, 0.19, 0.211]) b.rod([0, h, 0], [0, h + 0.005, 0], 0.143, bone, M.Enamel, 20);
  for (let i = 0; i < 4; i++) {
    const a = 1.57 * i;
    const start: Vec = [0.108 * Math.cos(a), 0.018, 0.108 * Math.sin(a)];
    const rim: Vec = [0.157 * Math.cos(a), 0.216, 0.157 * Math.sin(a)];
    b.wire([[0, -0.02, 0], start, rim, [0, 0.868, 0]], 0.0048, bone, M.Cloth, 5);
  }
  b.rod([0, 0.848, 0], [0, 1.25, 0], 0.009, ink);
  b.rod([0, 0.845, 0], [0, 0.894, 0], 0.017, brass, M.Steel, 8);
  for (let i = 0; i < 11; i++) {
    const a = i * 2.39,
      x = Math.cos(a),
      z = Math.sin(a);
    const length = 0.28 + rng() * 0.78;
    let prev: Vec = [0, 0.222, 0];
    for (let j = 0; j <= 11; j++) {
      const t = j / 11;
      const reach = 0.22 + 0.121 * Math.sin(t * 3 + i * 8) + 0.089 * rng();
      const p: Vec = [x * reach, 0.236 + Math.sin((t + 0.093) * 5) * 0.117 - t * length, z * reach * 0.66];
      if (j === 0) b.curve(prev, [p[0] * 0.78, 0.601, p[2] * 0.74], p, 0.0028, 0x405e25, M.Leaf, 6);
      else b.rod(prev, p, 0.0029, 0x506334, M.Leaf, 4);
      prev = p;
      const k = (j % 2 ? 1 : -1) * (0.034 + rng() * 0.044);
      const vein: Vec = [p[0] + x * 0.032 + z * k, p[1] - 0.026, p[2] + z * 0.032 - x * k];
      const tip: Vec = [vein[0] + z * k * 0.56, vein[1] - 0.08, vein[2] - x * k * 0.56];
      const colour = [0x697f30, 0x719038, 0x335939, 0x406c31][(i + j) % 4]!;
      for (const sign of [-1, 1]) {
        const mid = add(vein, [sign * 0.042 * x, 0.005, sign * 0.042 * z]);
        b.quad(p, add(mid, [0, 0.021, 0]), mid, vein, colour, M.Leaf);
        b.quad(vein, mid, add(tip, [x * 0.004, 0, z * 0.004]), tip, colour, M.Leaf);
      }
    }
  }
  b.at([0, 0, 0]);
}
export function practicals(b: Mesh) {
  bedside(b);
  tungsten(b);
  creeper(b);
  // Conduit and a half-height green painted rail meet the old moulding.
  for (const [x, z, width, angle] of [
    [0, 3, 8, Math.PI],
    [-4, 0, 6, -Math.PI / 2],
    [4, 0.937, 4.114, Math.PI / 2],
  ] as const) {
    b.at([x, 0, z], angle);
    b.box(0, 0.068, 0.025, width, 0.136, 0.049, 0x463126, M.Wood, 0.007);
    b.box(0, 0.143, 0.019, width, 0.026, 0.043, 0x634434, M.Wood, 0.006);
    b.box(0, 3.073, 0.022, width, 0.061, 0.071, 0x4f4137, M.Wood);
    b.rod([-width * 0.5, 2.922, 0.044], [width * 0.5, 2.922, 0.044], 0.018, 0x845d41);
    for (let i = 0.18; i < width; i += 1.38)
      b.box(i - width * 0.5, 2.921, 0.03, 0.039, 0.08, 0.092, 0x453526, M.Steel);
  }
  b.at([0, 0, 0]);
}

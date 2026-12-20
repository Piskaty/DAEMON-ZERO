import { catBed, catHead } from './catMotion';
import { Fx, M, type Mesh } from './mesh';
import { add, cross, lerp, mix, random, range, scale, sub, unit, type Vec } from './space';

type Point = { p: Vec; u: number; v: number };
type Surface = (s: number, t: number) => Point;
const tau = Math.PI * 2;
const coat = 0xffffff;
const sq = (x: number) => x * x;
const bell = (x: number) => Math.exp(-x * x);

// Sample each patch once. Use adjacent positions to follow the changing
// curvature, including the ridge of the nose and the tucked hind leg.
function patch(b: Mesh, cols: number, rows: number, surface: Surface, colour = coat, loop = false) {
  const grid = Array.from({ length: rows + 1 }, (_, j) =>
    Array.from({ length: cols + 1 }, (_, i) => surface(i / cols, j / rows)),
  );
  const normals = grid.map((row, j) =>
    row.map((_, i) => {
      const l = i ? i - 1 : loop ? cols - 1 : 0,
        r = i < cols ? i + 1 : loop ? 1 : cols;
      let dx = sub(row[r]!.p, row[l]!.p);
      if (Math.hypot(...dx) < 1e-8) {
        const nearby = grid[j > 0 ? j - 1 : 1]!;
        dx = sub(nearby[r]!.p, nearby[l]!.p);
      }
      const dy = sub(grid[Math.min(rows, j + 1)]![i]!.p, grid[Math.max(0, j - 1)]![i]!.p);
      return unit(cross(dx, dy));
    }),
  );
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = grid[j]![i]!,
        k = grid[j]![i + 1]!,
        c = grid[j + 1]![i + 1]!,
        d = grid[j + 1]![i]!;
      b.quad(
        a.p,
        k.p,
        c.p,
        d.p,
        colour,
        M.Fur,
        b.fx,
        [a.u, a.v, k.u, k.v, c.u, c.v, d.u, d.v],
        [normals[j]![i]!, normals[j]![i + 1]!, normals[j + 1]![i + 1]!, normals[j + 1]![i]!],
      );
    }
}

// Cubic sections through pelvis, ribs, shoulders and neck. The visible
// haunch rolls forward over the flank, with a crease above the hock.
const trunk = [
  [-0.256, 0.069, -0.001, 0.002, 0.001],
  [-0.239, 0.084, 0.002, 0.058, 0.068],
  [-0.2, 0.092, 0.006, 0.097, 0.097],
  [-0.145, 0.096, 0.008, 0.114, 0.104],
  [-0.084, 0.097, 0.002, 0.116, 0.103],
  [-0.024, 0.091, -0.008, 0.109, 0.098],
  [0.015, 0.084, -0.014, 0.091, 0.088],
  [0.055, 0.08, -0.012, 0.082, 0.084],
  [0.093, 0.077, -0.008, 0.076, 0.078],
  [0.128, 0.076, 0.009, 0.063, 0.06],
  [0.148, 0.088, 0.015, 0.039, 0.043],
  [0.157, 0.081, 0.017, 0.002, 0.002],
] as const;
function section(t: number, k: number) {
  const f = t * (trunk.length - 1),
    i = Math.min(Math.floor(f), trunk.length - 2),
    u = f - i;
  const a = trunk[i]![k]!,
    b = trunk[i + 1]![k]!;
  const l = trunk[Math.max(0, i - 1)]![k]!,
    r = trunk[Math.min(trunk.length - 1, i + 2)]![k]!;
  return a + (b - a) * u * u * (3 - 2 * u) + 0.5 * u * (1 - u) * ((b - l) * (1 - u) - (r - a) * u);
}
function torso(s: number, t: number): Point {
  const a = tau * s,
    x = section(t, 0),
    up = Math.cos(a),
    side = Math.sin(a);
  const thigh = bell((x + 0.145) / 0.075) * bell((up + 0.22) / 0.63) * Math.max(0, side);
  const crease = bell((x + 0.065 + 0.041 * up) / 0.017) * bell((up + 0.28) / 0.68) * Math.max(0, side);
  const y = section(t, 1) + section(t, 3) * up;
  const z = section(t, 2) + section(t, 4) * side + 0.046 * thigh - 0.023 * crease;
  const u = (x + 0.274) / 0.48 + 0.034 * side - 0.043 * thigh;
  const v = 0.077 + (0.835 * Math.acos(up)) / Math.PI + 0.062 * thigh;
  return { p: [x, Math.max(0.001, y), z], u: 0.5 + 0.5 * u, v };
}

function foreleg(b: Mesh, side: number) {
  b.fx = Fx.CatPaw;
  patch(
    b,
    24,
    16,
    (s, t) => {
      const a = tau * s,
        y = Math.cos(a),
        x = Math.sin(a);
      const reach = Math.sin(t * Math.PI * 0.5);
      const toes = range(reach, 0.62, 0.9);
      const r = Math.sqrt(1 - reach ** 5);
      const crease = toes * bell((Math.abs(x * r) - 0.214) / 0.093) * r;
      const width = 0.04 - 0.011 * bell((reach - 0.51) / 0.22) + toes * 0.015;
      const height = 0.036 + 0.018 * (1 - reach) - 0.006 * toes;
      const px = 0.091 + side * 0.036 + (0.061 - side * 0.004) * reach + width * r * x;
      const py = 0.031 + 0.022 * (1 - reach) ** 3 - 0.004 * toes + height * y * r - 0.011 * crease;
      const z = -0.021 + 0.137 * reach - side * 0.011 - 0.011 * crease - 0.012 * toes * r * x * x;
      return { p: [px, Math.max(0.001, py), z], u: 0.625 + 0.041 * x + 0.081 * side, v: 0.39 + 0.48 * reach };
    },
    0xfff8ee,
    true,
  );
  // Four overlapping toes pushed slightly apart by the weight of the chin.
  for (let toe = 0; toe < 4; toe++) {
    const dx = (toe - 1.5) * 0.015;
    const length = 0.022 - 0.004 * Math.abs(toe - 1.5);
    patch(
      b,
      10,
      7,
      (s, t) => {
        const a = s * tau,
          h = (t - 0.5) * Math.PI,
          r = Math.cos(h);
        const px = 0.152 + side * 0.032 + dx * (1 + 0.11 * t) + 0.012 * Math.sin(a) * r;
        const py = 0.0175 - 0.002 * Math.abs(toe - 1.5) + 0.014 * Math.cos(a) * r;
        const pz = 0.1 - side * 0.011 + length * Math.sin(h) - 0.003 * Math.abs(toe - 1.5);
        return { p: [px, Math.max(0.0007, py), pz], u: 0.81 + dx + 0.016 * Math.sin(a), v: 0.805 + t * 0.165 };
      },
      0xfff8ee,
      true,
    );
  }
}

// Positions in the left half of the coat atlas measured from the bridge.
// A transverse section specifies the width, front and back of the skull.
const skull = [
  [161, 0, -3, -3],
  [171, 124, 20, -28],
  [203, 221, 36, -49],
  [252, 297, 47, -64],
  [310, 349, 56, -72],
  [382, 376, 62, -76],
  [437, 390, 63, -76],
  [464, 398, 63, -75],
  [496, 404, 65, -73],
  [541, 407, 67, -69],
  [575, 403, 67, -65],
  [599, 395, 68, -62],
  [625, 379, 68, -57],
  [650, 347, 68, -53],
  [671, 314, 66, -48],
  [698, 266, 69, -40],
  [720, 211, 67, -32],
  [741, 174, 63, -21],
  [776, 132, 54, -10],
  [797, 93, 43, 0],
  [811, 0, 20, 20],
] as const;
const mm = 0.0002;
function facePoint(row: number, a: number): Point {
  const [v, w, front, back] = skull[row]!;
  const x = Math.sin(a) * w;
  const y = (460 - v) * mm;
  const m = Math.cos(a);
  const base = (front + back + (front - back) * m) * 0.5;
  // Bridge, nose leather, paired whisker pads, lids and cheekbones.
  const dx = Math.abs(x);
  const nose = bell(x / 76) * bell((v - 611) / 58) * 8;
  const bridge = bell(x / 96) * bell((v - 556) / 113) * 10;
  const muzzle = bell((dx - 85) / 108) * bell((v - 660) / 68) * 21;
  const lid = bell((dx - 151) / 79) * bell((v - 450) / 49) * 4;
  const cheek = bell((dx - 254) / 104) * bell((v - 547) / 86) * 6;
  const z = (base + (nose + bridge + muzzle + lid + cheek) * range(m, 0, 0.68)) * 0.00091;
  const tx = x * (x < 0 ? 0.984 : 0.944);
  return { p: [x * mm, y, z], u: (454 + tx) / 1774, v: v / 887 };
}

function ears(b: Mesh, side: number) {
  b.fx = Fx.CatEar;
  // The pinna is a cupped shell with a rounded helix. The two sides
  // have different UVs and share their leading edge.
  const shell = (s: number, t: number, front: boolean): Point => {
    const f = s * 2 - 1;
    const spread = (1 - t) ** 0.54;
    const x = side * (281 + 112 * t + f * 111 * spread);
    const y = 258 - t * 235 + (63 * f + 19) * spread;
    const z = 0.02 - 0.032 * t + (0.014 * f * f - 0.012 * f - 0.008 - (front ? 0 : 0.048 * (1 - f * f))) * spread;
    const u = front ? (side > 0 ? 448 + x : 445 + x) / 1774 : 0.75 + 0.092 * f;
    return { p: [x * mm, (460 - y) * mm + 0.012 * t - 0.008 * spread, z], u, v: front ? y / 887 : 0.35 + 0.27 * t };
  };
  patch(b, 9, 10, (s, t) => shell(s, t, true));
  patch(b, 9, 10, (s, t) => shell(s, t, false), 0xe2c6ae);
}

function eyes(b: Mesh, side: number) {
  b.fx = Fx.CatEye;
  patch(b, 16, 6, (s, t) => {
    const x = side * (0.0189 + s * 0.0214);
    const shape = 4 * s * (1 - s);
    const y = (t - 0.5) * 0.012 * shape;
    const z = (0.0679 - 0.0109 * s + 0.0032 * shape - 0.0009 * sq(2 * t - 1) * shape) * 0.91;
    return { p: [x, 0.006 * s - 0.002 + y, z], u: s, v: t };
  });
}

function whiskers(b: Mesh, side: number) {
  b.fx = Fx.CatFace;
  for (let j = 0; j < 8; j++) {
    const k = j / 7;
    const root: Vec = [side * (0.017 + 0.007 * Math.sin(j * 4)), -0.041 + k * 0.013, 0.076 - 0.003 * Math.cos(j)];
    const whisker = (s: number, t: number): Point => {
      const l = t * (0.084 + 0.039 * Math.cos(j * 2.7));
      return {
        p: add(root, [
          side * l,
          t * (k - 0.32) * 0.044 - 0.038 * t * t + 0.00046 * (s - 0.5) * (1 - t),
          0.018 * t - 0.048 * t * t - 0.009 * t * k,
        ]),
        u: 0,
        v: 0,
      };
    };
    patch(b, 1, 6, whisker, 0xf7e4c4);
  }
}

// Tapered guard hairs soften the outline at the nape, the spine and
// the cheeks. Attach both ends to the same moving part in rest space.
function tufts(b: Mesh, surface: Surface, count: number, seed: number) {
  const rng = random(seed);
  for (let i = 0; i < count; i++) {
    const s = rng(),
      t = 0.06 + 0.88 * rng();
    const a = surface(s, t),
      k = surface(s + 0.002, t),
      d = surface(s, t + 0.003);
    if (b.fx === Fx.CatHead && a.p[2] > 0.036) continue;
    if (b.fx === Fx.CatBody && a.p[1] < 0.04) continue;
    const n = scale(unit(cross(sub(k.p, a.p), sub(d.p, a.p))), b.fx === Fx.CatHead ? -1 : 1);
    const height = 0.0014 + 0.0038 * rng();
    const tangent = scale(unit(sub(d.p, a.p)), b.fx === Fx.CatBody ? -0.005 : 0.003);
    const tip = add(lerp(a.p, k.p, 0.5), add(scale(n, height), tangent));
    b.quad(a.p, k.p, tip, tip, coat, M.Fur, b.fx, [a.u, a.v, k.u, k.v, d.u, d.v, d.u, d.v], [n, n, n, n]);
  }
}

export function sleepingCat(b: Mesh) {
  b.at(catBed);
  b.fx = Fx.CatBody;
  patch(b, 24, 31, torso, coat, true);
  tufts(b, torso, 460, 43);
  foreleg(b, 1);
  foreleg(b, -1);
  tail(b);
  b.at(add(catBed, catHead));
  b.fx = Fx.CatHead;
  const skullPoint: Surface = (s, t) => {
    const at = t * (skull.length - 1),
      i = Math.min(Math.floor(at), skull.length - 2),
      a = (s - 0.5) * tau;
    const l = facePoint(i, a),
      r = facePoint(i + 1, a);
    return { p: lerp(l.p, r.p, at - i), u: mix(l.u, r.u, at - i), v: mix(l.v, r.v, at - i) };
  };
  patch(b, 40, skull.length - 1, skullPoint, coat, true);
  tufts(b, skullPoint, 350, 706);
  for (const side of [-1, 1]) {
    ears(b, side);
    eyes(b, side);
    whiskers(b, side);
  }
  b.fx = Fx.None;
  b.at([0, 0, 0]);
}
function tail(b: Mesh) {
  b.fx = Fx.CatTail;
  const path: Vec[] = [
    [-0.207, 0.087, 0.022],
    [-0.231, 0.056, 0.057],
    [-0.207, 0.035, 0.084],
    [-0.139, 0.034, 0.119],
    [-0.052, 0.031, 0.115],
    [0.012, 0.029, 0.101],
    [0.058, 0.026, 0.102],
    [0.094, 0.012, 0.124],
    [0.121, -0.033, 0.143],
    [0.15, -0.074, 0.145],
    [0.174, -0.085, 0.14],
  ];
  const subdivisions = 4;
  const steps = (path.length - 1) * subdivisions;
  function spine(t: number): Vec {
    const i = Math.min(Math.floor(t), path.length - 2),
      f = t - i;
    const a = path[i]!,
      c = path[i + 1]!,
      s = 1 - f;
    const l = sub(c, path[Math.max(0, i - 1)]!),
      r = sub(path[Math.min(path.length - 1, i + 2)]!, a);
    return add(
      add(a, scale(sub(c, a), f * f * (3 - 2 * f))),
      add(scale(l, 0.5 * f * s * s), scale(r, -0.5 * f * f * s)),
    );
  }
  function ring(i: number) {
    const t = i / steps,
      p = spine(i / subdivisions);
    const tangent = unit(
      sub(spine(Math.min(i + 0.1, steps) / subdivisions), spine(Math.max(0, i - 0.1) / subdivisions)),
    );
    const u = unit(cross(tangent, [0, 0, 1])),
      v = cross(tangent, u);

    const radius = (0.032 - 0.013 * t) * Math.sqrt(1 - t ** 15);
    return (s: number) => {
      const n = add(scale(u, Math.cos(s * tau)), scale(v, Math.sin(s * tau)));
      return { p: add(p, scale(n, radius)), u: s, v: t };
    };
  }
  const rings = Array.from({ length: steps + 1 }, (_, i) => ring(i));
  patch(b, 12, steps, (s, t) => rings[Math.round(t * steps)]!(s), coat, true);
}

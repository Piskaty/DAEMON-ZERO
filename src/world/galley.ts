import { Mesh, M, Fx } from './mesh';
import { type Vec, cross, sub, unit } from './space';

// Counter in kitchen-local coordinates. A cutout accepts the rolled rim
// of the pressed basin. The cabinet, drain and rack all share this recess.
export function sink(b: Mesh) {
  const laminate = 0xcbba9e,
    steel = 0x9e9c91;
  const left = 0.057,
    right = 0.657;
  for (const [x, r, z, f] of [
    [-1.193, left, 0, 0.77],
    [right, 0.817, 0, 0.77],
    [left, right, 0, 0.204],
    [left, right, 0.612, 0.77],
  ] as const)
    b.box((x + r) / 2, 0.91, (z + f) / 2, r - x, 0.058, f - z, laminate, M.Enamel);
  b.box(-0.188, 0.903, 0.773, 2.01, 0.018, 0.009, 0xb19c7a, M.Steel);
  b.box(-0.188, 0.919, 0.774, 2.01, 0.004, 0.006, 0x684a34, M.Wood);
  const lip = [
    [0.938, 0.337, 0.242, 0.051],
    [0.947, 0.335, 0.24, 0.051],
    [0.952, 0.33, 0.236, 0.05],
    [0.952, 0.303, 0.21, 0.057],
    [0.943, 0.294, 0.202, 0.064],
    [0.932, 0.288, 0.196, 0.067],
    [0.818, 0.278, 0.183, 0.074],
    [0.794, 0.261, 0.168, 0.081],
    [0.787, 0.242, 0.15, 0.084],
  ] as const;
  const rim = (ring: number, side: number, j: number): Vec => {
    const [y, w, d, r] = lip[ring]!;
    const a = (side * Math.PI) / 2 + (j * Math.PI) / 10;
    return [
      0.357 + (side === 1 || side === 2 ? r - w : w - r) + Math.cos(a) * r,
      y,
      0.408 + (side < 2 ? d - r : r - d) + Math.sin(a) * r,
    ];
  };
  // The press die rounds over the lip and into the basin. Match the
  // normals at each ring, including both ends of the long straight sides.
  function normal(ring: number, side: number, j: number): Vec {
    const a = side * Math.PI / 2 + j * Math.PI / 10;
    const around: Vec = [-Math.sin(a), 0, Math.cos(a)];
    const section = sub(rim(Math.min(ring + 1, lip.length - 1), side, j), rim(Math.max(0, ring - 1), side, j));
    return unit(cross(around, section));
  }
  for (let n = 1; n < lip.length; n++)
    for (let s = 0; s < 4; s++) {
      for (let i = 0; i < 6; i++) {
        const t = i === 5 ? (s + 1) % 4 : s,
          k = (i + 1) % 6;
        b.quad(rim(n - 1, s, i), rim(n - 1, t, k), rim(n, t, k), rim(n, s, i), steel, M.Steel, b.fx,
          undefined, [normal(n - 1, s, i), normal(n - 1, t, k), normal(n, t, k), normal(n, s, i)]);
      }
    }
  b.box(0.357, 0.783, 0.408, 0.537, 0.008, 0.343, 0x747775, M.Steel);
  b.lathe(
    [0.345, 0.787, 0.344],
    [0.345, 0.795, 0.344],
    [
      [0, 0.047],
      [1, 0.043],
      [1, 0.036],
      [0.35, 0.032],
    ],
    steel,
    M.Steel,
    24,
  );
  b.rod([0.345, 0.787, 0.344], [0.345, 0.789, 0.344], 0.034, 0x151c1c, M.Steel, 22);
  for (let i = -2; i <= 2; i++) {
    const r = Math.sqrt(0.033 ** 2 - (i * 0.011) ** 2);
    b.box(0.345, 0.79, 0.344 + 0.011 * i, r * 2, 0.002, 0.003, steel, M.Steel);
  }
  for (const z of [0.413, 0.635]) b.rod([0.025, 0.98, z], [0.687, 0.98, z], 0.005, steel);
  for (const x of [0.031, 0.682])
    for (const z of [0.413, 0.635]) b.rod([x, 0.95, z], [x, 0.986, z], 0.007, 0x303130, M.Enamel, 7);
  for (const x of [0.337, 0.21, 0.47]) {
    b.lathe(
      [x, 0.939, 0.119],
      [x, 0.963, 0.119],
      [
        [0, 0.033],
        [0.41, 0.033],
        [0.58, 0.026],
        [1, 0.021],
      ],
      steel,
      M.Steel,
      16,
    );
  }
}

export function stoveDetails(b: Mesh) {
  rail(b);
  const steel = 0xa49778;
  // Lid with a rolled metal edge, Bakelite grip and crimped spout.
  b.lathe(
    [-0.163, 1.116, 0.226],
    [-0.163, 1.173, 0.226],
    [
      [0, 0.084],
      [0.087, 0.086],
      [0.14, 0.083],
      [0.45, 0.017],
      [0.59, 0.014],
      [0.67, 0.022],
      [0.92, 0.025],
      [1, 0.017],
      [1, 0],
    ],
    0x292422,
    M.Enamel,
    27,
  );
  b.lathe(
    [-0.163, 1.115, 0.226],
    [-0.163, 1.126, 0.226],
    [
      [0, 0.085],
      [0.35, 0.087],
      [0.58, 0.086],
      [1, 0.074],
    ],
    steel,
    M.Steel,
    27,
  );
  b.lathe(
    [-0.163, 0.944, 0.226],
    [-0.163, 0.961, 0.226],
    [
      [0, 0.111],
      [0.41, 0.125],
      [1, 0.125],
    ],
    0x43403d,
    M.Steel,
    26,
  );
  b.rod([0.014, 1.119, 0.224], [0.016, 1.122, 0.224], 0.0145, 0x13181a, M.Enamel, 16);
  for (const x of [-0.54, -0.414]) {
    // Wrap the old roaster's labels around the cylinders.
    const [u, v, r, t] = b.atlas.tile(x < -0.5 ? 'KOPI|EAST   •   04' : 'SUGAR|RATION  02') as [
      number,
      number,
      number,
      number,
    ];
    const point = (i: number, y: number): Vec => [
      x + 0.059 * Math.sin((i - 6) * 0.164),
      y,
      0.133 + 0.059 * Math.cos((i - 6) * 0.164),
    ];
    for (let i = 0; i < 12; i++)
      b.quad(
        point(i, 0.991),
        point(i + 1, 0.991),
        point(i + 1, 1.044),
        point(i, 1.044),
        0xe9d5a5,
        M.Print,
        undefined,
        [u + ((r - u) * i) / 12, v, u + ((r - u) * (i + 1)) / 12, t],
      );
    for (const y of [0.949, 1.076])
      b.lathe(
        [x, y, 0.133],
        [x, y + 0.003, 0.133],
        [
          [0, 0.058],
          [0.44, 0.059],
          [1, 0.058],
        ],
        steel,
        M.Steel,
        18,
      );
  }
  // Cotton hanging over the drawer pull. Consistent folding normals let
  // the threads catch the warm tube light at grazing angles.
  const cloth = (i: number, j: number): Vec => {
    const x = i / 22,
      y = j / 13;
    return [
      0.437 + x * 0.178 + 0.011 * Math.sin(y * 4 + x) * y,
      0.722 - y * 0.388 + 0.012 * y * Math.cos(x * 13) + 0.009 * Math.sin(x * 5),
      0.82 +
        Math.sin(19 * x + y * 1.6) * (0.008 + 0.007 * y) +
        0.011 * Math.cos(x * 8 - y * 3) * y -
        0.028 * Math.exp(-y * 24),
    ];
  };
  const n = (i: number, j: number) =>
    unit(cross(sub(cloth(i, j + 0.1), cloth(i, j - 0.1)), sub(cloth(i + 0.1, j), cloth(i - 0.1, j))));
  for (let i = 0; i < 22; i++)
    for (let j = 0; j < 13; j++)
      b.quad(
        cloth(i, j),
        cloth(i, j + 1),
        cloth(i + 1, j + 1),
        cloth(i + 1, j),
        i === 1 || i === 3 || i === 19 || j === 11 ? 0x345551 : 0xc2b190,
        M.Cloth,
        undefined,
        undefined,
        [n(i, j), n(i, j + 1), n(i + 1, j + 1), n(i + 1, j)],
      );
}

// A rail hung in front of the tiled return. All five hooks and their
// utensils clear the kettle bail, moving carafe and the gooseneck tap.
function rail(b: Mesh) {
  const brass = 0xbd9054, steel = 0xc3bba4, walnut = 0x844328;
  for (const x of [-0.596, 0.657]) {
    b.rod([x, 1.568, 0.021], [x, 1.568, 0.038], 0.033, brass, M.Steel, 18);
    b.rod([x, 1.568, 0.038], [x, 1.568, 0.099], 0.012, brass, M.Steel, 10);
    b.rod([x, 1.568, 0.098], [x, 1.568, 0.109], 0.018, 0x484138, M.Steel, 7);
  }
  b.rod([-0.633, 1.568, 0.089], [0.694, 1.568, 0.089], 0.011, brass, M.Steel, 12);
  for (const [j, x] of [-0.493, -0.348, -0.234, 0.077, 0.502].entries()) {
    b.wire([[x, 1.553, 0.075], [x, 1.577, 0.074], [x, 1.585, 0.087],
      [x, 1.581, 0.101], [x, 1.531, 0.107], [x, 1.519, 0.119],
      [x, 1.525, 0.134], [x, 1.54, 0.135]], 0.0032, steel, M.Steel, 6);
    if (j === 3) continue;
    const y = [1.291, 1.258, 1.298, 0, 1.289][j]!;
    b.lathe([x, 1.399, 0.121], [x, 1.537, 0.121],
      [[0, 0.009], [0.12, 0.013], [0.64, 0.011], [0.85, 0.014], [1, 0.009], [1, 0]],
      j === 4 ? 0x37534b : walnut, j === 4 ? M.Enamel : M.Wood, 10);
    b.rod([x, 1.398, 0.121], [x, 1.417, 0.121], 0.013, brass, M.Steel, 10);
    b.rod([x, 1.522, 0.134], [x, 1.522, 0.136], 0.005, brass, M.Steel, 8);
    b.rod([x, y + 0.027, 0.121], [x, 1.404, 0.121], 0.005, steel, M.Steel, 7);
    if (j === 0) {
      // Rolled rim and polished inside of the soup ladle.
      b.lathe([x, y, 0.072], [x, y, 0.148],
        [[0, 0], [0.16, 0.028], [0.37, 0.043], [0.82, 0.055], [1, 0.056],
          [1, 0.052], [0.76, 0.051], [0.4, 0.039], [0.09, 0]], steel, M.Steel, 24);
    } else if (j === 1) {
      for (const dir of [-1, 1]) b.box(x, y + dir * 0.044, 0.121, 0.078, 0.018, 0.008, walnut, M.Wood, 0.002);
      for (let k = 0; k < 4; k++)
        b.box(x + (k - 1.5) * 0.021, y, 0.121, 0.015, 0.074, 0.008, walnut, M.Wood, 0.002);
    } else if (j === 4) {
      b.lathe([x, y, 0.114], [x, y, 0.159],
        [[0, 0.091], [0.09, 0.091], [0.87, 0.08], [1, 0.072], [1, 0]],
        0xb15b30, M.Steel, 26);
      b.rod([x, y, 0.159], [x, y, 0.161], 0.065, steel, M.Steel, 26);
      b.rod([x, y, 0.161], [x, y, 0.162], 0.057, 0x564738, M.Steel, 26);
    } else {
      // Steel loops around a common axis, ending at the brass ferrule.
      for (let k = 0; k < 4; k++) {
        const a = k * 0.7854;
        const loop: Vec[] = [];
        for (let l = 0; l <= 16; l++) {
          const t = l * Math.PI / 8;
          const r = 0.029 * Math.sin(t) * (1 - 0.35 * Math.cos(t));
          loop.push([x + r * Math.cos(a), y + 0.059 * Math.cos(t), 0.121 + r * Math.sin(a)]);
        }
        b.wire(loop, 0.0016, steel, M.Steel, 4);
      }
    }
  }
}

// Both shells rotate around the same pouring lip. Only the liquid writes
// depth, leaving a clear neck and a thin air gap around the meniscus.
export function coffeePot(b: Mesh, glass: boolean) {
  const centre: Vec = [-0.866, 0.982, 0.449];
  if (glass) {
    b.lathe(centre, [-0.866, 1.18, 0.449], [
      [0, 0.109], [0.09, 0.12], [0.36, 0.129], [0.84, 0.086],
      [0.88, 0.098], [0.994, 0.098], [1, 0.094], [0.965, 0.093],
    ], 0xb9d1c9, M.Glass, 52, Fx.Carafe);
  } else {
    b.lathe(centre, [-0.866, 1.114, 0.449], [
      [0, 0], [0, 0.104], [0.135, 0.115], [0.54, 0.124],
      [1, 0.096], [0.975, 0.092], [0.968, 0.083], [0.968, 0],
    ], 0x351b0e, M.Water, 52, Fx.Carafe);
  }
}

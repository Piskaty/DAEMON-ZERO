import { Fx, M, type Mesh } from './mesh';
import { type Vec, add, sub, unit, cross, deskAngle, headsetOrigin, headsetAngle, origin } from './space';

const graphite = 0x24292a,
  steel = 0x555854,
  hide = 0x322d27;
const rubber = 0x171a1b,
  brass = 0xc28b4d,
  welt = 0xa07849;
const tau = Math.PI * 2;

// Connect consecutive sections of a padded surface. Average unit tangents
// so a very short bevel gets the same weight as a wide panel beside it.
function loft(b: Mesh, rings: Vec[][], finish: (i: number) => [number, M]) {
  const count = rings[0]!.length;
  const tangent = (a: Vec, p: Vec, c: Vec) => add(unit(sub(p, a)), unit(sub(c, p)));
  const normals = rings.map((row, i) =>
    row.map((p, j) => {
      const around = tangent(row[(j + count - 1) % count]!, p, row[(j + 1) % count]!);
      const along = tangent(rings[i - 1]?.[j] ?? p, p, rings[i + 1]?.[j] ?? p);
      return unit(cross(along, around));
    }),
  );
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1]!,
      c = rings[i]!,
      n = normals[i - 1]!,
      m = normals[i]!;
    const [colour, material] = finish(i);
    for (let j = 0; j < count; j++) {
      const k = (j + 1) % count;
      b.quad(a[j]!, c[j]!, c[k]!, a[k]!, colour, material, b.fx, undefined, [n[j]!, m[j]!, m[k]!, n[k]!]);
    }
  }
}

function cushion(
  b: Mesh,
  w: number,
  h: number,
  radius: number,
  shape: (x: number, y: number, depth: number) => Vec,
  profile: [number, number][],
) {
  // A rounded perimeter with extra samples down the straight runs for
  // the lumbar hollow and the shallow dish under the player's weight.
  const path: [number, number][] = [];
  for (let i = 0; i < 4; i++) {
    const x = (w - radius) * (i === 0 || i === 3 ? 1 : -1);
    const y = (h - radius) * (i < 2 ? 1 : -1);
    for (let j = 0; j <= 4; j++) {
      const a = ((i * 4 + j) * tau) / 16;
      path.push([x + radius * Math.cos(a), y + radius * Math.sin(a)]);
    }
    for (const t of [0.5, 0, -0.5]) path.push(i % 2 ? [Math.sign(x) * w, y * t] : [x * t, Math.sign(y) * h]);
  }
  const rings = profile.map(([s, d]) => path.map(([x, y]) => shape(x * s, y * s, d)));
  const fabric = 0x625e51;
  loft(b, rings, (i) => (i < 7 ? [graphite, M.Enamel] : i < 10 ? [hide, M.Leather] : [fabric, M.Cloth]));
  for (const i of [0, rings.length - 1]) {
    const row = rings[i]!,
      centre = shape(0, 0, profile[i]![1]);
    for (let j = 0; j < row.length; j += 2) {
      const a = row[j]!,
        c = row[(j + 2) % row.length]!;
      b.quad(centre, i ? c : a, row[j + 1]!, i ? a : c, i ? fabric : graphite, i ? M.Cloth : M.Enamel);
    }
  }
  const seam = rings[9]!;
  b.wire([...seam, seam[0]!], 0.0028, welt, M.Leather, 5);
}

// Both the moulded shell and its fittings follow the same recline and
// wrap. The front pad swells forward just above the belt line.
function back(x: number, y: number, depth: number): Vec {
  const waist = Math.exp(-((y + 0.103) ** 2) / 0.009);
  return [
    x * (1 - 0.07 * waist),
    0.823 + y,
    1.153 + 0.185 * y - 0.032 * (x / 0.249) ** 2 - 0.018 * waist + depth,
  ];
}

function upholstery(b: Mesh) {
  cushion(b, 0.25, 0.277, 0.073, back, [
    [0.22, 0.036],
    [0.59, 0.036],
    [0.86, 0.036],
    [0.953, 0.035],
    [0.988, 0.029],
    [1, 0.021],
    [1, 0.011],
    [0.992, 0.003],
    [0.981, 0.001],
    [0.985, -0.008],
    [0.98, -0.025],
    [0.954, -0.043],
    [0.89, -0.056],
    [0.72, -0.065],
    [0.43, -0.065],
    [0.21, -0.063],
  ]);
  cushion(
    b,
    0.262,
    0.244,
    0.079,
    (x, y, d) => [
      x * (1 - 0.054 * (y / 0.244)),
      0.46 - d - 0.013 * (1 - (x / 0.262) ** 2) - 0.011 * (y / 0.244),
      0.915 + y,
    ],
    [
      [0.22, 0.05],
      [0.57, 0.049],
      [0.8, 0.045],
      [0.89, 0.04],
      [0.934, 0.032],
      [0.949, 0.021],
      [0.949, 0.015],
      [0.973, 0.012],
      [0.99, 0.003],
      [1, -0.01],
      [0.996, -0.026],
      [0.963, -0.046],
      [0.903, -0.057],
      [0.77, -0.063],
      [0.49, -0.06],
      [0.22, -0.057],
    ],
  );
  // Recesses moulded into the curved back. The lower lip catches the window.
  for (let row = 0; row < 7; row++) {
    const y = -0.055 + row * 0.029,
      w = 0.1 + row * 0.003;
    for (let i = -2; i < 2; i++) {
      const a = (w * i) / 2,
        c = (w * (i + 1)) / 2;
      const low = (x: number) => back(x, y, 0.0368);
      b.quad(back(a, y - 0.002, 0.0366), back(c, y - 0.002, 0.0366), low(c), low(a), steel, M.Enamel);
      b.quad(low(a), low(c), back(c, y + 0.011, 0.037), back(a, y + 0.011, 0.037), 0x0e1011, M.Leather);
    }
  }
  const tag = back(0, -0.16, 0.037);
  b.box(...tag, 0.138, 0.041, 0.008, brass, M.Steel, 0.003);
  b.label(add(tag, [0, 0, 0.0043]), 0.112, 0.036, 'CITY RAIL|PROPERTY    /    4', 0xe6d4ad);
  for (const x of [-0.062, 0.062])
    b.rod(add(tag, [x, 0, 0.004]), add(tag, [x, 0, 0.005]), 0.003, steel, M.Steel, 8);
}

function frame(b: Mesh) {
  b.box(0, 0.384, 0.92, 0.216, 0.05, 0.234, graphite, M.Enamel, 0.012);
  // Bent stays return under the seat. Two bolts pin each to the shell.
  for (const s of [-1, 1]) {
    const x = 0.157 * s;
    b.wire(
      [
        [x, 0.399, 0.916],
        [x, 0.388, 1.094],
        [x, 0.397, 1.131],
        [x, 0.422, 1.155],
        [x, 0.466, 1.158],
        back(x, -0.257, 0.052),
        back(x, -0.193, 0.051),
        back(x, -0.13, 0.051),
        back(x, -0.064, 0.051),
        back(x, -0.025, 0.051),
      ],
      0.018,
      steel,
      M.Steel,
      8,
    );
    for (const y of [-0.193, -0.025]) {
      const axle = (d: number) => back(x, y, d);
      b.rod(axle(0.029), axle(0.071), 0.024, graphite, M.Enamel, 12);
      b.rod(axle(0.071), axle(0.074), 0.012, brass, M.Steel, 10);
      b.rod(axle(0.074), axle(0.075), 0.005, rubber, M.Steel, 6);
    }
    b.wire(
      [
        [0.087 * s, 0.384, 0.948],
        [0.223 * s, 0.383, 0.948],
        [0.258 * s, 0.391, 0.948],
        [0.279 * s, 0.418, 0.948],
        [0.284 * s, 0.46, 0.948],
        [0.284 * s, 0.615, 0.919],
      ],
      0.014,
      steel,
      M.Steel,
      8,
    );
    b.rod([0.284 * s, 0.534, 0.934], [0.284 * s, 0.617, 0.919], 0.019, graphite, M.Enamel);
    b.box(s * 0.284, 0.619, 0.91, 0.061, 0.022, 0.291, graphite, M.Enamel, 0.01);
    b.box(s * 0.284, 0.641, 0.91, 0.075, 0.04, 0.327, hide, M.Leather, 0.019);
  }
  // Height adjustment lever just below the rolled front edge.
  b.rod([0.09, 0.382, 0.896], [0.24, 0.353, 0.8], 0.006, steel);
  b.box(0.239, 0.354, 0.8, 0.044, 0.018, 0.078, graphite, M.Enamel, 0.008);
}

function base(b: Mesh) {
  const post = (y: number): Vec => [0, y, 0.915];
  b.rod(post(0.119), post(0.3), 0.043, graphite, M.Enamel, 16);
  b.rod(post(0.294), post(0.368), 0.026, 0xbaa98c, M.Steel, 16);
  b.rod(post(0.29), post(0.302), 0.045, rubber, M.Leather, 16);
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5;
    const x = 0.293 * Math.sin(a),
      z = 0.915 + 0.293 * Math.cos(a);
    b.wire(
      [post(0.16), [x * 0.63, 0.144, 0.915 + (z - 0.915) * 0.63], [x, 0.112, z], [x, 0.081, z]],
      0.019,
      graphite,
      M.Enamel,
      7,
    );
    // Each caster rides on the 16 mm rug pile and swivels about its own fork.
    const yaw = 0.32 * Math.sin(i * 5);
    const hub = (d: number): Vec => [x + d * Math.cos(yaw), 0.052, z + d * Math.sin(yaw)];
    b.lathe(
      hub(-0.027),
      hub(0.027),
      [
        [0, 0.014],
        [0, 0.032],
        [0.09, 0.036],
        [0.91, 0.036],
        [1, 0.032],
        [1, 0.014],
      ],
      rubber,
      M.Leather,
      12,
    );
    b.rod(hub(-0.028), hub(0.028), 0.014, steel, M.Steel, 10);
  }
}

// Local X runs ear to ear. Each cup is built from the acoustic fabric
// outwards, so the two soft rings face each other across the chair.
function driver(b: Mesh, side: number) {
  const axis = (d: number): Vec => [side * d, 0, 0];
  const shell = 0x343b3c;
  b.rod(axis(0.085), axis(0.098), 0.044, rubber, M.Cloth, 20);
  b.lathe(
    axis(0.07),
    axis(0.096),
    [
      [0.85, 0.028],
      [0.37, 0.027],
      [0.09, 0.03],
      [0, 0.036],
      [0.04, 0.045],
      [0.24, 0.051],
      [0.6, 0.053],
      [0.86, 0.051],
      [1, 0.046],
      [1, 0.032],
    ],
    0x282421,
    M.Leather,
    24,
  );
  b.lathe(
    axis(0.094),
    axis(0.121),
    [
      [0, 0.043],
      [0.04, 0.051],
      [0.23, 0.051],
      [0.31, 0.048],
      [0.6, 0.048],
      [0.84, 0.045],
      [1, 0.039],
      [1, 0.031],
    ],
    shell,
    M.Enamel,
    24,
  );
  b.rod(axis(0.1), axis(0.103), 0.049, brass, M.Steel, 24);
  b.rod(axis(0.119), axis(0.122), 0.036, rubber, M.Leather, 24);
  b.lathe(
    axis(0.122),
    axis(0.125),
    [
      [0, 0.034],
      [0.53, 0.034],
      [1, 0.031],
      [1, 0],
    ],
    0xd39b59,
    M.Steel,
    24,
  );
  for (let k = -2; k <= 2; k++)
    b.box(side * 0.125, k * 0.0044, 0, 0.001, 0.0019, 0.028 - Math.abs(k) * 0.004, graphite);

  // The fork swivels on two brass pins. A short jumper runs from the
  // sliding headband to a socket on the cup, clear of the upholstery.
  const x = 0.106 * side;
  b.box(x, 0.068, 0, 0.014, 0.031, 0.026, shell, M.Enamel, 0.004);
  b.box(0.101 * side, 0.081, 0, 0.025, 0.014, 0.044, graphite, M.Enamel, 0.003);
  b.box(0.114 * side, 0.081, 0, 0.002, 0.004, 0.038, brass, M.Steel);
  for (const s of [-1, 1]) {
    b.wire(
      [
        [x, 0.059, 0],
        [x, 0.056, s * 0.023],
        [x, 0.05, s * 0.039],
        [x, 0.039, s * 0.049],
        [x, 0.022, s * 0.054],
        [x, 0, s * 0.054],
      ],
      0.0035,
      0x908571,
      M.Steel,
      6,
    );
    b.rod([x, 0, s * 0.046], [x, 0, s * 0.058], 0.007, shell, M.Enamel, 10);
    b.rod([x, 0, s * 0.058], [x, 0, s * 0.059], 0.004, brass, M.Steel, 8);
  }
  b.curve([x, 0.07, 0.011], [x, 0.096, 0.062], [x, 0.032, 0.033], 0.0018, rubber, M.Leather, 8);
}

function headphones(b: Mesh) {
  b.at(headsetOrigin, deskAngle + headsetAngle);
  const arc = (i: number, radius: number, z: number): Vec => {
    const angle = (i / 20 - 0.5) * 2.73;
    const r = 0.106 + radius;
    return [r * Math.sin(angle), 0.058 + r * Math.cos(angle), z];
  };
  // The band rests on its padded underside. Rolled edges pick up light
  // from the brass lamp on one side and the window on the other.
  const section = [
    [0.005, 0.016],
    [0.005, -0.016],
    [0.003, -0.02],
    [-0.004, -0.02],
    [-0.01, -0.015],
    [-0.012, 0],
    [-0.01, 0.015],
    [-0.004, 0.02],
    [0.003, 0.02],
  ] as const;
  const rings = Array.from({ length: 21 }, (_, i) => section.map(([r, z]) => arc(i, r, z)));
  loft(b, rings, () => [0x282422, M.Leather]);
  for (const s of [-1, 1]) {
    b.wire(
      rings.map((_, i) => arc(i, 0.002, s * 0.019)),
      0.0013,
      welt,
      M.Leather,
      5,
    );
    driver(b, s);
  }
}

export function taskChair(b: Mesh) {
  b.at(origin, deskAngle);
  b.fx = Fx.ChairBase;
  base(b);
  b.fx = Fx.Chair;
  frame(b);
  upholstery(b);
  b.fx = Fx.Headphones;
  headphones(b);
  b.fx = Fx.None;
  b.at([0, 0, 0]);
}

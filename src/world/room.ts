import { Mesh, M, Fx } from './mesh';
import { leafGrid } from './hangingPlant';
import { random, type Vec, add, pilot, blinds } from './space';
const frame = 0x263336,
  base = 0x33302c;
function bay(b: Mesh, w: number, count: number) {
  b.box(0, 0.253, 0, w, 0.506, 0.16, 0x948778, M.Wall);
  b.box(0, 3.151, 0, w, 0.377, 0.225, 0x64645b, M.Wall);
  b.box(0, 0.519, 0.145, w, 0.102, 0.48, 0x62412b, M.Wood, 0.008);
  b.box(0, 0.472, 0.294, w, 0.014, 0.159, 0x493729, M.Wood, 0.004);
  b.box(0, 0.056, 0.092, w, 0.112, 0.076, 0x4d3526, M.Wood, 0.008);
  b.box(0, 0.111, 0.105, w, 0.012, 0.061, 0x806248, M.Wood);
  for (let i = 0; i <= count; i++) {
    const x = w * (i / count - 0.5);
    b.box(x, 1.796, 0, 0.074, 2.52, 0.184, frame, M.Steel, 0.005);
    b.box(x, 1.798, 0.105, 0.038, 2.52, 0.037, 0x414644, M.Steel);
    for (const dir of [-1, 1]) {
      b.box(x + dir * 0.021, 1.795, 0.104, 0.004, 2.48, 0.012, 0x9e7756, M.Steel);
    }
    for (const y of [0.66, 2.637, 2.935]) b.rod([x, y, 0.11], [x, y, 0.133], 0.012, 0x999582);
  }
  for (const y of [0.604, 2.858, 2.975]) {
    b.box(0, y, 0, w, 0.077, 0.139, frame, M.Steel);
    b.box(0, y + 0.016, 0.074, w, 0.012, 0.03, 0x606465, M.Steel);
  }
  b.box(0, 2.929, 0.154, w, 0.108, 0.142, 0x594e43, M.Steel);
  const group = count === 2 ? Fx.SideBlind : Fx.Blind;
  for (let i = 0; i < blinds.count; i++) {
    const y = blinds.top - i * blinds.spacing;
    b.box(0, y, blinds.drop, w, 0.005, 0.096, i % 3 ? 0x624027 : 0x533627, M.Wood, 0, group);
  }
  // The tapes span the first and last slats. Both ends are driven by
  // the same transform as the wood, including in the shadow pass.
  const length = (blinds.count - 1) * blinds.spacing;
  for (let i = 0; i < count; i++) {
    for (const k of [0.17, 0.83]) {
      const x = w * ((i + k) / count - 0.5);
      b.box(
        x,
        blinds.top - length / 2,
        blinds.drop + 0.048,
        0.009,
        length,
        0.003,
        0x746855,
        M.Cloth,
        0,
        group,
      );
    }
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
    0xaa5e3d,
    M.Plaster,
    26,
  );
  b.rod(pt(0, 0.189, 0), pt(0, 0.196, 0), s * 0.1, 0x382a1e, M.Floor, 16);
  // Pale mineral crust below the lip, irregular fired clay and perlite.
  b.lathe(pt(0, .166, 0), pt(0, .177, 0),
    [[0, .111 * s], [.27, .112 * s], [.59, .112 * s], [1, .111 * s]], 0xc48157, M.Plaster, 22);
  const grit = random(713 + Math.round(500 * s));
  for (let j = 0; j < 17; j++) {
    const x = .083 * Math.sqrt(grit()) * Math.cos(j * 2.4);
    const z = .083 * Math.sqrt(grit()) * Math.sin(j * 2.4);
    const r = .003 + grit() * .009;
    b.rod(pt(x, .193, z), pt(x + r * .27, .196 + .53 * r, z), s * r,
      j % 4 ? 0x573321 : 0xb69970, M.Plaster, 5);
  }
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
  // Three canes branch towards the light. The sill plants have room
  // to spread over the desk, the ones on the shelves grow more upright.
  const window = p[2] < -2.5;
  for (const side of window ? [-1, 0, 1, -0.58, 0.6] : [-1, 0, 1]) {
    const count = side ? 5 : 7;
    const rise = side ? 0.22 + 0.201 * rng() : 0.52;
    const lean = side * (window ? 0.151 : 0.074) + 0.061 * (rng() - 0.5);
    const cane = (t: number) =>
      pt(
        lean * (0.2 + 0.8 * t) + 0.021 * Math.sin(t * 4 + side),
        0.19 + t * rise,
        0.026 + (0.061 - 0.025 * side) * t + 0.015 * Math.sin(t * 7),
      );
    b.wire(
      Array.from({ length: 10 }, (_, j) => cane(j / 9)),
      (side ? .0047 : .0065) * s,
      0x746238,
      M.Plaster,
      5,
    );
    const spin = rng() * Math.PI;
    // At the growing end, a narrow copper sheath still encloses the
    // next leaf. Older stems only carry a short dried stipule.
    if (window && (side === 0 || side === -.58 || side === .6)) {
      const joint = cane(1);
      const height = side === 0 ? .104 : .061;
      const end = add(joint, [.023 * s * Math.cos(spin), s * height, .025 * s]);
      b.lathe(joint, end, [[0, .004 * s], [.28, .009 * s], [.63, .007 * s],
        [.84, .004 * s], [1, .0003 * s]], side ? 0x824832 : 0xb25e3d, M.Plaster, 7);
    }
    for (let i = 0; i < count; i++) {
      const t0 = 0.28 + (0.72 * i) / (count - 1);
      // The new growth at the tip reaches past the older pair.
      const azimuth = !side && window && i >= count - 2 ? (i === count - 1 ? 0.8 : 2.74) : spin + i * 2.4;
      const x = Math.cos(azimuth),
        z = Math.sin(azimuth);
      const length = (window ? 0.242 : 0.163) * (1.36 - 0.66 * t0 + rng() * 0.26);
      const width = length * (.206 + rng() * .103) * (1.18 - .21 * t0);
      const lift = (.026 + rng() * .056) * (.59 + .43 * t0);
      const fall = (window ? .178 : .12) * (1.16 - t0) * (1 + .26 * Math.cos(i * 5 + side));
      // Old leaves sag under their own weight. Newer growth still points
      // toward the window, with one side of the blade curled inwards.
      const reach = (window ? .086 : .046) * (t0 - .28) * (.51 + .49 * Math.cos(azimuth + side));
      const roll = .93 * Math.sin(azimuth + side) + .25 * Math.cos(4 * i);
      const shade = Math.floor(rng() * 4);
      const tint = i === count - 1 ? 0x617b34 : [0x324d2f, 0x405c34, 0x255038, 0x365538][shade]!;
      const joint = cane(t0);
      // The centre fold, rippled margin and hooked tip share a continuous
      // UV parameterisation so that each lateral vein follows the curl.
      const blade = (t: number, k: number): Vec => {
        const d = 0.045 + length * t * (1 - 0.037 * k * k * Math.sin(t * Math.PI));
        const arc = Math.max(0, Math.sin(Math.PI * t ** 1.104));
        const notch = i % 4 === 1 ? Math.max(0, 1 - 19 * Math.abs(t - .5714)) * Math.max(0, k) : 0;
        const across = width * k * arc ** .55 * (1.022 - .141 * t + .031 * Math.sin(21 * t + i + k)
          + .056 * Math.cos(7 * t + k * 1.92 + side) - .21 * notch);
        const angle = roll * (.36 + .64 * t) + .31 * Math.cos(t * 3.17 + i * 1.28);
        const u = across * Math.cos(angle) + length * arc * .047 * Math.sin(azimuth + side + t);
        const y =
          .034 + across * Math.sin(angle) + reach * t +
          lift * Math.sin(t * 2.64) -
          fall * t * t * (.66 + .34 * t) -
          width * arc * k * k * (.206 + .075 * Math.cos(24 * t + side + i));
        const depth = z * d - x * u;
        // Shoots by the corner bend towards the room, clear of the blinds.
        const lateral = s * (x * d + z * u);
        const clearance = 3.772 - joint[0];
        const dx = window && lateral > 0 && p[0] > 0 ? clearance * Math.tanh(lateral / clearance) : lateral;
        return add(joint, [dx, s * y, s * depth * (window ? (depth < 0 ? 0.23 : 0.64) : 1)]);
      };
      b.rod(joint, blade(0, 0), .0026 * s, 0x716537, M.Plaster, 4);
      leafGrid(b, blade, window ? 14 : 10, window ? 4 : 2, tint, Fx.None);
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
  for (let i = 0; i < 22; i++) {
    const x = -2.123 + i * 0.073;
    b.box(x, 0.293, -2.73, 0.053, 0.432, 0.229, 0x655f50, M.Enamel, 0.021);
    b.box(x, 0.293, -2.617, 0.028, 0.364, 0.022, 0x544e41, M.Steel, 0.01);
  }
  for (const y of [0.12, 0.451]) b.rod([-2.29, y, -2.71], [-0.44, y, -2.71], 0.032, 0x918661);
  for (const x of [-2.215, -0.486]) {
    b.rod([x, 0.02, -2.709], [x, 0.196, -2.709], 0.023, 0x978774);
    b.rod([x, 0.016, -2.709], [x, 0.042, -2.709], 0.049, frame);
  }
  b.rod([-0.463, 0.45, -2.709], [-0.348, 0.45, -2.709], 0.043, frame);
  b.rod([-0.373, 0.45, -2.627], [-0.373, 0.524, -2.627], 0.015, frame);
  b.rod([-0.373, 0.45, -2.729], [-0.373, 0.45, -2.627], 0.038, 0x93633d, M.Steel, 8);
  b.rod([-0.373, 0.485, -2.627], [-0.373, 0.501, -2.627], 0.024, 0xb18648, M.Steel, 6);
  b.lathe(
    [-0.373, 0.5, -2.627],
    [-0.373, 0.53, -2.627],
    [
      [0, 0.031],
      [0.12, 0.048],
      [0.8, 0.052],
      [1, 0.048],
      [1, 0],
    ],
    0xa43122,
    M.Enamel,
    14,
  );
  b.rod([-0.373, 0.53, -2.627], [-0.373, 0.537, -2.627], 0.014, 0xc1aa84, M.Steel, 6);
  for (let i = 0; i < 7; i++) {
    const a = (2 * i * Math.PI) / 7;
    const x = -0.373 + 0.048 * Math.cos(a),
      z = -2.627 + 0.048 * Math.sin(a);
    b.rod([x, 0.505, z], [x, 0.526, z], 0.009, 0x92281b, M.Enamel, 6);
  }
  // Radiator unions and a shielded amber pilot under the window return.
  for (const x of [-2.215, -0.486]) {
    for (const y of [0.054, 0.101, 0.184])
      b.rod([x, y, -2.709], [x, y + 0.021, -2.709], 0.036, 0x997045, M.Steel, 6);
  }
  b.box(pilot[0], pilot[1] + 0.022, pilot[2], 0.203, 0.041, 0.066, 0x47372a, M.Steel, 0.006);
  b.box(...pilot, 0.103, 0.009, 0.032, 0xff9842, M.Light, 0, Fx.String);
  // Deeper ends of the window seat support the clay saucers.
  for (const [x, width, scale] of [
    [-2.028, .976, 1.28],
    [3.376, 0.69, 2.08],
  ] as const) {
    b.box(x, 0.536, -2.493, width, 0.068, 0.45, 0x62412b, M.Wood, 0.008);
    for (const dir of [-1, 1]) {
      const cx = x + dir * width * 0.39;
      b.box(cx, 0.489, -2.523, 0.028, 0.027, 0.452, 0x806248, M.Steel);
      b.rod([cx, 0.185, -2.842], [cx, 0.48, -2.34], 0.014, 0x725335, M.Steel, 7);
    }
    plant(b, [x < 0 ? -2.281 : x, 0.573, -2.572], scale);
  }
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

import { type Mesh, M, Fx } from './mesh';
import { type Vec, desk, deskAngle, origin, random } from './space';

const rubber = 0x1b201e,
  paint = 0x405253,
  bronze = 0xad7940,
  alloy = 0x9e9c85,
  paper = 0xe6d4ad;
const right: Vec = [1, 0, 0],
  flat: Vec = [0, 0, -1];

function tickets(b: Mesh) {
  b.at(desk(0.108, 0.8, 0.133), deskAngle - 0.081);
  // A folded copy beside the keyboard, with the same marked transfer.
  b.box(0, 0.001, 0, 0.151, 0.002, 0.148, paper, M.Cloth);
  b.label([0, 0.0021, 0], 0.146, 0.146, '@NIGHTMAP', 0xffffff, M.Print, Fx.None, right, flat);
  b.at(desk(-0.453, 0.8, 0.19), deskAngle - 0.15);
  for (let i = 0; i < 2; i++) {
    const x = 0.034 * i,
      y = 0.0014 * i;
    b.box(x, y + 0.00062, -x * 0.5, 0.123, 0.0012, 0.069, i ? paper : 0xbda280, M.Cloth);
  }
  b.label(
    [0.035, 0.0029, -0.028],
    0.1,
    0.035,
    '04    E   /   01|02  21     EAST',
    0x773323,
    M.Keys,
    Fx.None,
    right,
    flat,
  );
  for (let i = 0; i < 28; i++)
    b.box(-0.017 + 0.003 * i, 0.0029, 0.003, 0.001 + 0.0015 * Math.sin(i * 9) ** 2, 0.0002, 0.011, rubber);
  // Folded night service leaflet on top of a yellow carbon copy.
  b.at(desk(-0.706, 0.8, 0.357), deskAngle + 0.105);
  b.box(-0.004, 0.0007, 0.008, 0.158, 0.0014, 0.194, 0xc29557, M.Cloth);
  const [u0, v0, u1, v1] = b.atlas.tile('@NIGHTMAP') as [number, number, number, number];
  for (let i = 0; i < 4; i++) {
    const fold = (j: number, side: number): Vec => [-0.08 + j * 0.04, 0.002 + (j % 2) * 0.003, side * 0.089];
    const du = (u1 - u0) / 4;
    b.quad(fold(i, 1), fold(i + 1, 1), fold(i + 1, -1), fold(i, -1), 0xf6eac9, M.Print, Fx.None, [
      u0 + du * i,
      v0,
      u0 + du * (i + 1),
      v1,
    ]);
  }
  b.at(origin, deskAngle);
  // A spring clip and a brass propelling pencil.
  b.wire(
    [
      [-0.011, 0.805, 0.151],
      [-0.016, 0.806, 0.148],
      [-0.049, 0.806, 0.126],
      [-0.051, 0.806, 0.121],
      [-0.048, 0.806, 0.117],
      [-0.043, 0.806, 0.117],
      [-0.009, 0.806, 0.139],
      [-0.007, 0.806, 0.143],
      [-0.01, 0.806, 0.145],
      [-0.033, 0.806, 0.13],
    ],
    0.001,
    alloy,
    M.Steel,
    5,
  );
  const a: Vec = [-0.231, 0.805, 0.128],
    tip: Vec = [-0.102, 0.805, 0.16];
  b.lathe(
    a,
    tip,
    [
      [0, 0.003],
      [0.02, 0.004],
      [0.17, 0.004],
      [0.19, 0.0046],
      [0.81, 0.0046],
      [0.85, 0.004],
      [0.98, 0.0011],
      [1, 0.0002],
    ],
    bronze,
    M.Steel,
    9,
  );
  b.rod([-0.207, 0.805, 0.134], [-0.128, 0.805, 0.154], 0.0048, 0x245349, M.Enamel, 9);
  b.rod([-0.224, 0.81, 0.13], [-0.19, 0.811, 0.139], 0.0012, bronze, M.Steel, 6);
  // Dirt and thread along the hem of the mouse mat.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 33; i++)
      b.box(0.467 + s * 0.123, 0.8097, 0.142 + 0.0092 * i, 0.0014, 0.0005, 0.0058, 0x927c54, M.Cloth);
    for (let i = 0; i < 27; i++)
      b.box(0.347 + 0.0092 * i, 0.8097, 0.29 + s * 0.154, 0.006, 0.0005, 0.0013, 0x927c54, M.Cloth);
  }
  b.box(0.441, 0.852, 0.265, 0.0016, 0.006, 0.023, rubber);
  // Headset adjustment rails and the maker's medallion. Move with the chair.
  b.fx = Fx.Chair;
  for (const x of [-0.303, -0.147]) {
    const z = x < -0.2 ? 1.128 : 1.248;
    b.lathe(
      [x - 0.039, 0.91, z],
      [x - 0.046, 0.91, z],
      [
        [0, 0.052],
        [0.4, 0.051],
        [0.47, 0.046],
        [0.88, 0.045],
        [1, 0.042],
        [1, 0],
      ],
      rubber,
      M.Leather,
      24,
    );
    b.rod([x - 0.044, 0.91, z], [x - 0.047, 0.91, z], 0.024, bronze, M.Steel, 16);
    for (let i = 0; i < 4; i++) b.box(x - 0.047, 0.899 + 0.007 * i, z, 0.002, 0.003, 0.024, rubber);
  }
  b.box(0.029, 0.649, 1.228, 0.114, 0.037, 0.005, rubber, M.Enamel);
  b.label([0.029, 0.649, 1.231], 0.108, 0.033, 'CITY RAIL|PROPERTY    /    4', paper, M.Print, b.fx);
  b.wire(
    [
      [-0.229, 0.617, 1.217],
      [-0.229, 1.04, 1.217],
      [-0.215, 1.065, 1.222],
      [-0.198, 1.075, 1.221],
      [0.198, 1.075, 1.221],
      [0.215, 1.065, 1.222],
      [0.229, 1.04, 1.217],
      [0.229, 0.617, 1.217],
    ],
    0.0033,
    0x97683c,
    M.Leather,
    6,
  );
  b.fx = Fx.None;
}

function alcove(b: Mesh) {
  b.at([-0.77, 1.803, 2.978], Math.PI);
  const [u, v, r, t] = b.atlas.tile('@NIGHTMAP') as [number, number, number, number];
  const corner = (x: number, y: number): Vec => [
    (x - 2) * 0.189 + 0.004 * y,
    (y - 1) * 0.369 - x * 0.004,
    0.009 * (x % 2) + 0.012 * (1 - y) + 0.007 * Math.sin(x * 5 + y),
  ];
  for (let x = 0; x < 4; x++)
    for (let y = 0; y < 2; y++) {
      const du = (r - u) / 4,
        dv = (t - v) / 2;
      b.quad(
        corner(x, y),
        corner(x + 1, y),
        corner(x + 1, y + 1),
        corner(x, y + 1),
        0xffffff,
        M.Print,
        Fx.None,
        [u + x * du, v + y * dv, u + (x + 1) * du, v + (y + 1) * dv],
      );
    }
  for (const s of [-1, 1]) {
    b.rod(
      [s * 0.334, 0.331, -0.021],
      [s * 0.334, 0.331, 0.017],
      0.013,
      s === 1 ? bronze : 0xa62c1e,
      M.Enamel,
      8,
    );
  }
  // Old radio cassettes next to the alarm. Wound tape seen through the
  // window and winding teeth around each of the two recessed hubs.
  b.at([-1.26, 1.135, 2.363], Math.PI * 0.87);
  for (let i = 0; i < 3; i++) {
    b.box(i * 0.006, i * 0.018 + 0.009, 0, 0.141, 0.017, 0.089, i === 2 ? paint : 0x49332b, M.Enamel, 0.002);
    b.box(i * 0.006, i * 0.018 + 0.009, 0.045, 0.112, 0.012, 0.002, i ? paper : 0xa94a2a, M.Cloth);
  }
  b.box(0.012, 0.054, 0, 0.103, 0.002, 0.041, rubber, M.Enamel);
  for (const x of [-0.012, 0.036]) {
    b.lathe(
      [x, 0.055, 0],
      [x, 0.057, 0],
      [
        [0, 0.014],
        [0.7, 0.014],
        [1, 0.011],
        [1, 0.006],
        [0, 0.006],
      ],
      paper,
      M.Enamel,
      14,
    );
  }
  b.label([0.012, 0.055, -0.03], 0.112, 0.012, 'SIDE  B    /    MAYA', paper, M.Print, Fx.None, right, flat);
  b.at([0, 0, 0]);
  // Raised seams and piping catch the light on the pillow and bed base.
  b.wire(
    [
      [-3.72, 0.704, 1.765],
      [-3.683, 0.704, 1.746],
      [-3.36, 0.704, 1.746],
      [-3.303, 0.704, 1.774],
      [-3.277, 0.704, 1.82],
      [-3.277, 0.704, 2.62],
      [-3.311, 0.704, 2.681],
      [-3.36, 0.704, 2.706],
      [-3.64, 0.704, 2.706],
    ],
    0.005,
    0xb8a782,
    M.Cloth,
    6,
  );
  for (const x of [-3.685, -2.62, -1.603]) {
    b.rod([x, 0.303, 1.526], [x, 0.303, 1.51], 0.017, bronze, M.Steel, 10);
    b.box(x, 0.303, 1.509, 0.02, 0.003, 0.003, 0x382216, M.Steel);
  }
  b.box(-2.656, 0.138, 1.512, 2.274, 0.019, 0.016, 0x472e22, M.Wood);
  // The short cable and plug behind the alarm terminate at the skirting.
  b.box(-1.264, 0.401, 2.967, 0.176, 0.139, 0.043, 0xc0ad83, M.Enamel, 0.012);
  b.rod([-1.306, 0.403, 2.95], [-1.306, 0.403, 2.884], 0.041, rubber, M.Leather);
  b.wire(
    [
      [-1.306, 0.403, 2.884],
      [-1.347, 0.345, 2.856],
      [-1.447, 0.269, 2.818],
      [-1.493, 0.253, 2.728],
      [-1.509, 0.421, 2.662],
      [-1.468, 1.057, 2.597],
      [-1.405, 1.208, 2.573],
      [-1.366, 1.208, 2.572],
    ],
    0.007,
    rubber,
    M.Leather,
    7,
  );
}

function fittings(b: Mesh) {
  // The gaskets run down both sides of each steel mullion. Handles are
  // fixed at the lower rail to keep the sightlines to the platform clear.
  b.at([0, 0, -3]);
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 1.6;
    for (const s of [-1, 1]) {
      b.box(x + 0.758 * s, 1.672, 0.023, 0.013, 2.065, 0.035, rubber, M.Leather);
      b.box(x + 0.743 * s, 1.672, 0.013, 0.017, 2.065, 0.033, alloy, M.Steel);
    }
    const a = x + 0.21;
    b.box(a, 0.618, 0.099, 0.211, 0.059, 0.028, paint, M.Steel, 0.005);
    for (const s of [-1, 1]) {
      b.rod([a + 0.083 * s, 0.618, 0.113], [a + 0.083 * s, 0.618, 0.119], 0.0078, bronze, M.Steel, 8);
      b.box(a + 0.083 * s, 0.618, 0.119, 0.011, 0.002, 0.001, rubber, M.Steel);
    }
    b.rod([a - 0.037, 0.618, 0.113], [a - 0.037, 0.618, 0.172], 0.021, bronze, M.Steel, 12);
    b.wire(
      [
        [a - 0.037, 0.618, 0.17],
        [a - 0.027, 0.63, 0.184],
        [a, 0.637, 0.185],
        [a + 0.102, 0.637, 0.185],
      ],
      0.012,
      alloy,
      M.Steel,
      9,
    );
    b.rod([a + 0.008, 0.637, 0.185], [a + 0.102, 0.637, 0.185], 0.015, 0x4f3121, M.Wood, 10);
    b.box(x, 0.64, 0.039, 1.515, 0.01, 0.04, rubber, M.Leather);
  }
  b.at([0, 0, 0]);
  // The metal tags and valve union below the centre pane.
  for (const x of [-0.475, -0.43, -0.338])
    b.rod([x, 0.45, -2.709], [x + 0.017, 0.45, -2.709], 0.049, bronze, M.Steel, 6);
  b.box(-0.724, 0.329, -2.61, 0.189, 0.089, 0.015, rubber, M.Enamel);
  b.label([-0.724, 0.329, -2.6], 0.174, 0.072, 'STEAM   /   04|DO NOT COVER', paper);
  for (const x of [-1.77, -1.258, -0.896]) {
    b.box(x, 0.266, -2.62, 0.011, 0.383, 0.017, 0x65584d, M.Steel);
    b.rod([x, 0.427, -2.63], [x, 0.427, -2.602], 0.013, bronze, M.Steel, 6);
  }
  // Mouldings and two anchors for the sagging chain on the front door.
  b.at([2.814, 0, 2.974], Math.PI);
  for (const x of [0.414, 0.711]) {
    b.box(x, 1.366, 0.122, 0.069, 0.136, 0.039, paint, M.Steel, 0.005);
    for (const s of [-1, 1])
      b.rod([x, 1.366 + s * 0.046, 0.138], [x, 1.366 + s * 0.046, 0.149], 0.0083, alloy, M.Steel, 7);
    b.rod([x, 1.366, 0.099], [x, 1.366, 0.187], 0.015, bronze, M.Steel, 9);
  }
  b.rod([0.467, 1.057, 0.172], [0.467, 1.057, 0.252], 0.032, alloy, M.Steel, 12);
  for (const y of [0.469, 1.736]) {
    for (const s of [-1, 1]) {
      b.box(s * 0.469, y, 0.134, 0.015, 0.672, 0.01, 0x253436, M.Enamel);
      b.box(0, y + 0.326 * s, 0.134, 0.952, 0.014, 0.011, 0x253436, M.Enamel);
      for (const x of [-0.44, 0.44])
        b.rod([x, y + s * 0.294, 0.131], [x, y + s * 0.294, 0.136], 0.009, alloy, M.Steel, 7);
    }
  }
  b.at([-4, 0, 0], -Math.PI / 2);
  // Ground coffee spilled beside the carafe and ceramic canister labels.
  const rand = random(0xd00c);
  for (let i = 0; i < 69; i++) {
    const x = -0.644 + rand() * 0.106,
      z = 0.373 + rand() * 0.233;
    const r = rand() * 0.0015 + 0.0004;
    b.plate(
      [x, 0.9393, z],
      r * 2,
      r * 1.6,
      i % 2 ? 0x603916 : 0x4a2e16,
      M.Wood,
      Fx.None,
      undefined,
      right,
      flat,
    );
  }
  b.at([0, 0, 0]);
}

export function details(b: Mesh) {
  tickets(b);
  alcove(b);
  fittings(b);
}

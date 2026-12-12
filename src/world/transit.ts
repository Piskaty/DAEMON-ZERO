import { Mesh, M, Fx } from './mesh';
import { type Vec, random } from './space';

const steel = 0x284753,
  coal = 0x141d2a,
  silver = 0x8c9c98,
  brass = 0xb17b3d;
export function eastLine(b: Mesh) {
  const rng = random(0xe4a7);
  b.fx = Fx.East;
  // Cantilevered catenary. The staggered returns dip from one mast to
  // the next. Keep the centre bay clear of the service display.
  for (const x of [-21.5, -8.5, 4.5, 17.5, 30.5]) {
    b.box(x, 0.365, -9.98, 0.158, 6.41, 0.2, steel, M.Steel);
    for (const y of [-2.66, -2.36, 2.83, 3.54]) b.box(x, y, -9.98, 0.299, 0.12, 0.34, silver, M.Steel);
    b.box(x, 3.18, -10.84, 0.151, 0.117, 2.69, steel, M.Steel);
    b.rod([x, 2.2, -9.97], [x, 3.21, -11.07], 0.041, steel);
    b.rod([x, 3.53, -9.98], [x, 3.57, -9.98], 0.082, 0xff6531, M.Light);
    for (const y of [2.91, 3.01, 3.11]) b.rod([x, y, -11.6], [x, y + 0.065, -11.6], 0.109, silver, M.Enamel);
    if (x >= 30) continue;
    for (const [z, y, dip] of [
      [-11.6, 2.86, 0.3765],
      [-9.96, 3.41, 1.08],
      [-9.89, 3.49, 0.97],
    ] as const)
      b.curve([x, y, z], [x + 6.5, y - dip, z + 0.07], [x + 13, y, z], 0.014, coal, M.Steel, 9);
    for (let i = 1; i <= 5; i++) {
      const t = i / 6,
        px = x + t * 13;
      b.rod([px, 2.86 - 0.753 * t * (1 - t), -11.57], [px, 2.597, -11.57], 0.011, steel, M.Steel, 4);
    }
    b.box(x + 6.5, 2.597, -11.57, 13, 0.024, 0.024, coal);
    b.box(x + 6.5, -2.354, -9.88, 13, 0.06, 0.087, silver, M.Steel);
    for (let i = 0; i < 14; i++) b.box(x + i * 0.93, -2.56, -9.88, 0.047, 0.489, 0.061, steel, M.Steel);
  }
  // Soffits, runs of fluorescent tubes, route boards and the empty seats
  // on the platform. Thin shadow lines keep the canopy readable in fog.
  for (let i = 0; i < 7; i++) {
    const x = i * 4 - 10;
    b.box(x, 1.715, -13.216, 3.72, 0.083, 0.452, silver, M.Steel);
    b.box(x, 1.443, -13.063, 3.52, 0.234, 0.204, coal, M.Steel);
    b.box(x, 1.36, -12.95, 2.96, 0.053, 0.061, 0xa2f9fa, M.Light);
    b.box(x, -1.778, -13.24, 4, 0.037, 0.24, brass, M.Enamel);
    b.box(x, -0.048, -14.85, 0.337, 3.1, 0.307, steel, M.Steel);
    for (const d of [-1, 1]) {
      b.rod([x, 1.389, -14.85], [x + d * 0.903, 1.009, -14.85], 0.042, silver, M.Steel, 6);
      b.box(x + d * 1.72, 1.6, -13.14, 0.074, 0.447, 0.174, brass, M.Steel);
    }
    // Anchor the pillars in the platform, with a ceramic plinth and
    // anti-slip edging. Feed the light from the conduit over each bay.
    b.box(x, -1.69, -14.85, 0.428, 0.442, 0.404, steel, M.Steel);
    b.box(x, -1.48, -14.85, 0.452, 0.057, 0.434, brass, M.Enamel);
    b.box(x, -1.842, -13.278, 4, 0.119, 0.205, coal, M.Steel);
    b.box(x, 1.19, -14.011, 0.125, 0.129, 1.961, steel, M.Steel);
    b.box(x, 1.274, -13.025, 0.155, 0.132, 0.148, steel, M.Steel);
    for (const dir of [-1, 1]) {
      b.box(x + dir * 1.603, 1.365, -12.941, 0.091, 0.092, 0.087, brass, M.Steel);
      b.box(x + dir * 1.604, 1.365, -12.878, 0.03, 0.044, 0.058, 0xff6826, M.Light);
    }
    if (i === 2) {
      // The line board hangs from the roof, with the old outbound
      // arrows still visible underneath it.
      for (const dx of [-1.34, 1.34]) b.box(-3 + dx, 1.134, -14.54, 0.038, 0.78, 0.045, silver, M.Steel);
      b.box(-3, 0.42, -14.603, 3.664, 1.006, 0.189, coal, M.Steel);
      b.box(-3, -0.245, -14.61, 3.57, 0.289, 0.158, steel, M.Steel);
      b.label(
        [-3, -0.241, -14.522],
        2.96,
        0.218,
        '←   WEST   /   11       •       04   /   QUAY   →',
        0x9de8e6,
        M.Sign,
      );
      continue;
    }
    b.box(x + 0.96, -1.405, -14.361, 1.711, 0.115, 0.412, 0x964328, M.Enamel);
    b.box(x + 0.96, -1.164, -14.594, 1.711, 0.413, 0.094, 0x964328, M.Enamel);
    for (const d of [0.41, 1, 1.54]) b.box(x + d, -1.659, -14.373, 0.062, 0.486, 0.362, steel, M.Steel);
    if (i % 2 !== 0) {
      b.box(x, 0.11, -14.161, 0.744, 1.92, 0.38, coal, M.Steel);
      b.label([x, 0.32, -13.96], 0.666, 0.759, 'E|04', 0xfed48c, M.Sign);
      for (let j = 0; j < 4; j++) b.box(x, -0.212 - j * 0.101, -13.96, 0.594, 0.04, 0.05, silver);
    }
  }
  // Louvered housings, the dead perimeter of the LED board and the two
  // roof drains silhouetted against the spill from the service display.
  for (const x of [-0.399, 4.079]) {
    b.box(x, 2.117, -12.907, 0.064, 1.034, 0.118, coal, M.Steel);
    for (let i = 0; i < 5; i++) b.box(x, 1.779 + i * 0.169, -12.843, 0.026, 0.067, 0.023, silver, M.Steel);
  }
  for (const y of [1.633, 2.591]) b.box(1.84, y, -12.911, 4.516, 0.044, 0.116, coal, M.Steel);
  for (const x of [-5.64, 6.21]) {
    b.box(x, -0.11, -13.82, 0.14, 3.36, 0.134, silver, M.Steel);
    for (const y of [-1.56, -0.39, 0.73, 1.39]) b.box(x, y, -13.82, 0.192, 0.075, 0.178, steel, M.Steel);
    b.box(x, -0.42, -13.719, 0.398, 0.76, 0.147, coal, M.Steel);
    b.label([x, -0.42, -13.637], 0.342, 0.631, '04|↓', 0xfab350, M.Sign);
  }
  b.box(6.874, -0.674, -14.551, 1.101, 2.442, 0.651, 0x77352d, M.Enamel);
  b.box(6.874, -0.413, -14.202, 0.944, 1.456, 0.061, coal, M.Steel);
  b.label([6.874, 0.198, -14.16], 0.803, 0.169, 'TICKETS   /   24', 0xffc991, M.Sign);
  for (let i = 0; i < 3; i++)
    b.box(6.87, -0.307 - i * 0.083, -14.152, 0.627, 0.019, 0.015, 0x97e4dd, M.Light);
  b.box(6.87, -0.981, -14.134, 0.571, 0.116, 0.13, silver, M.Steel);
  // Condenser boxes, vertical risers and patched balconies on the tenements.
  b.fx = Fx.Home;
  for (const [x, z, height] of [
    [-13.7, -19.94, 6.4],
    [11.3, -23.94, 10.4],
  ] as const) {
    for (const dx of [-5.03, 4.52, 4.77]) {
      b.rod([x + dx, -13, z], [x + dx, height + 0.26, z], 0.083, steel, M.Steel, 7);
      for (let j = 0; j < 6; j++) b.box(x + dx, height - 3.2 * j - 1.04, z, 0.246, 0.075, 0.216, silver);
    }
    for (let i = 0; i < 6; i++) {
      const px = x + 2.56 + rng() * 0.91,
        y = height - 3.2 * i - 2.67;
      b.box(px, y, z + 0.217, 1.46, 0.651, 0.58, 0x626e70, M.Steel);
      for (let j = 0; j < 6; j++) b.box(px, y - 0.21 + j * 0.082, z + 0.521, 1.214, 0.038, 0.057, coal);
      b.box(px + 0.52, y + 0.16, z + 0.58, 0.052, 0.041, 0.039, 0xff6345, M.Light);
      b.box(x - 1, height + 0.37 + i * 0.67, z - 3.74, 3.26, 0.084, 0.257, steel, M.Steel);
    }
    for (const dx of [-5.18, 5.18]) {
      const a: Vec = [x + dx, height, z - 1.8];
      b.rod(a, [a[0], height + 3, z - 1.8], 0.041, silver);
      for (let j = 0; j < 4; j++)
        b.box(a[0], height + 2 + j * 0.24, z - 1.8, 0.93 - 0.14 * j, 0.035, 0.04, silver);
    }
  }
  b.fx = Fx.None;
}

export function carriage(b: Mesh, x: number, i: number) {
  // Roof vents, pantograph base, stainless trim, coupling and rubber bellows.
  for (const s of [-1, 1]) {
    b.box(x + s * 2.39, -0.068, -11.54, 1.94, 0.224, 1.57, steel, M.Steel, 0.034);
    for (let j = 0; j < 10; j++)
      b.box(x + s * 2.39 - 0.79 + 0.17 * j, 0.046, -11.54, 0.088, 0.021, 1.26, silver, M.Steel);
    b.box(x + s * 2.38, -0.059, -10.74, 1.31, 0.062, 0.034, coal);
    b.box(x + s * 2, -0.234, -10.337, 0.143, 0.047, 0.025, 0xfe6629, M.Light);
    for (const j of [1.52, 2.48]) b.box(x + s * j, -1.17, -10.294, 0.047, 1.99, 0.052, silver, M.Steel);
  }
  if (i < 3) {
    b.box(x + 3.99, -1.28, -11.56, 0.37, 1.96, 1.98, coal, M.Leather);
    for (let k = 0; k < 4; k++)
      b.box(x + 3.847 + 0.09 * k, -1.28, -10.55, 0.05, 1.95, 0.11, steel, M.Leather);
  }
  for (const y of [-2.143, -2.032, -1.53, -0.351]) {
    b.box(x, y, -10.37, 7.53, 0.042, 0.03, silver, M.Steel);
  }
  b.label([x, -1.52, -10.321], 0.613, 0.199, '04   /   E', 0xededcf);
  for (const j of [-3, -1, 0, 1, 3]) {
    b.box(x + j, -0.622, -10.316, 0.806, 0.026, 0.043, coal);
    b.box(x + j + 0.28, -0.85, -10.314, 0.024, 0.748, 0.038, steel);
    if ((i + j) % 3 === 0) {
      // A hanging strap silhouetted in the empty windows.
      const rail = x + j - 0.239;
      b.wire(
        [
          [rail, -0.51, -10.297],
          [rail, -0.755, -10.297],
          [rail - 0.047, -0.813, -10.297],
          [rail - 0.04, -0.83, -10.297],
          [rail + 0.04, -0.83, -10.297],
          [rail + 0.047, -0.813, -10.297],
          [rail, -0.755, -10.297],
        ],
        0.009,
        steel,
        M.Leather,
        5,
      );
    }
    if ((i * 3 + j + 6) % 4 === 0) continue;
    const variant = Math.cos(76 * i + 13 * j);
    const px = x + j + 0.159 * Math.sin(j + 12 * i),
      y = -0.91 + variant * 0.073;
    const lean = variant * 0.055;
    if (variant > 0.72) continue;
    const face = px + lean;
    const direction = (i + j) % 2 === 0 ? 1 : -1;
    // Collar and hair change the silhouettes against the interior strip.
    b.lathe(
      [px, -1.23, -10.294],
      [face, y + 0.036, -10.294],
      [
        [0, 0.184],
        [0.38, 0.191],
        [0.69, 0.176],
        [0.8, 0.127],
        [0.86, 0.107],
        [1, 0.09],
      ],
      coal,
      M.Cloth,
      8,
    );
    if (variant > 0.38) {
      b.lathe(
        [face - 0.041, y - 0.112, -10.305],
        [face - 0.023, y + 0.227, -10.305],
        [
          [0, 0.126],
          [0.72, 0.133],
          [0.91, 0.094],
          [1, 0.014],
        ],
        0x101419,
        M.Cloth,
        9,
      );
    } else if (variant > -0.47) {
      const x0 = face + direction * 0.108;
      b.wire(
        [
          [x0, y - 0.078, -10.219],
          [x0 + 0.071 * direction, y - 0.112, -10.211],
          [x0 + 0.109 * direction, y - 0.045, -10.218],
        ],
        0.035,
        coal,
        M.Cloth,
        6,
      );
      b.box(x0 + 0.108 * direction, y - 0.007, -10.229, 0.063, 0.12, 0.028, coal, M.Enamel);
      b.box(x0 + 0.079 * direction, y + 0.012, -10.222, 0.009, 0.071, 0.02, 0x469092, M.Light);
    }
    if (variant < -0.62) {
      b.rod(
        [px + lean - 0.023, y + 0.156, -10.31],
        [px + lean - 0.023, y + 0.203, -10.31],
        0.133,
        coal,
        M.Cloth,
        10,
      );
    }
    b.lathe(
      [px, -1.253, -10.31],
      [px + lean, y + 0.093, -10.31],
      [
        [0, 0.163],
        [0.49, 0.14],
        [0.68, 0.112],
        [0.81, 0.049],
        [1, 0.044],
      ],
      coal,
      M.Cloth,
      7,
    );
    b.lathe(
      [px + lean, y - 0.028, -10.308],
      [px + lean - 0.018, y + 0.206, -10.308],
      [
        [0, 0.038],
        [0.23, 0.085],
        [0.6, 0.105],
        [0.83, 0.083],
        [1, 0.035],
      ],
      coal,
      M.Cloth,
      7,
    );
  }
}

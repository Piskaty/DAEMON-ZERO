import { type Mesh, Fx, M } from './mesh';
import { random } from './space';

const iron = 0x30414d,
  slate = 0x22303d,
  red = 0xff4a21,
  brass = 0xb47434,
  white = 0x90d5db;

// The exchanger plant sits between Helion and West House. The mouth of
// each shaft is also the origin of a backlit plume in the atmosphere pass.
export const vents = [
  [3.31, 7.92, -32.8],
  [5.41, 6.1, -32.8],
  [-15.46, 12, -21.6],
] as const;
export function district(b: Mesh) {
  b.fx = Fx.Helion;
  b.box(4.21, -4.24, -33, 6.28, 15.77, 5.23, iron, M.Steel);
  b.box(4.22, 3.717, -32.6, 6.12, 0.21, 5.07, 0x54636c, M.Steel);
  for (const [x, y, z] of vents) {
    b.lathe(
      [x, y - 5.8, z],
      [x, y, z],
      [
        [0, 1.08],
        [0.09, 1.06],
        [0.72, 0.677],
        [0.958, 0.677],
        [0.966, 0.793],
        [1, 0.795],
        [1, 0.625],
        [0.92, 0.625],
      ],
      0x625754,
      M.Steel,
      16,
    );
    for (const dy of [0.4, 1.12, 2.1])
      b.rod(
        [x, y - dy - 0.109, z],
        [x, y - dy, z],
        0.795,
        dy === 0.4 ? red : iron,
        dy === 0.4 ? M.Light : M.Steel,
        16,
      );
    for (const s of [-1, 1])
      b.rod([x + s * 0.21, y - 4, z + 0.89], [x + s * 0.21, y + 0.41, z + 0.89], 0.035, slate, M.Steel, 5);
    for (let i = 0; i < 13; i++) b.box(x, y + 0.22 - i * 0.29, z + 0.89, 0.48, 0.034, 0.052, iron, M.Steel);
    b.box(x + 0.2, y + 0.46, z + 0.89, 0.14, 0.109, 0.143, red, M.Light, 0, Fx.Beacon);
  }
  for (let i = 0; i < 16; i++) {
    const z = -30.25,
      x = 1.36 + i * 0.38;
    b.box(x, 1.36, z, 0.161, 4.32, 0.27, slate, M.Steel);
    b.box(x, 2.94, z + 0.15, 0.085, i % 3 ? 0.47 : 0.87, 0.07, 0xf19548, M.Light);
  }

  // A glazed ambulance bridge into Mercy, with illuminated expansion
  // joints, lower cable trays and an open truss casting a broken silhouette.
  b.fx = Fx.Mercy;
  b.box(22.32, 6.43, -26.91, 12.95, 2.6, 2.24, iron, M.Steel);
  for (const y of [4.78, 5.05, 7.82]) b.box(22.24, y, -26.77, 13.04, 0.216, 2.64, slate, M.Steel);
  for (let i = 0; i < 15; i++) {
    const x = 16.54 + i * 0.829;
    b.box(
      x,
      6.38,
      -25.72,
      0.756,
      1.68,
      0.112,
      i % 5 === 1 ? iron : 0x58a7ae,
      i % 5 === 1 ? M.Steel : M.Light,
    );
    b.box(x, 6.79, -25.644, 0.829, 0.111, 0.066, slate, M.Steel);
    b.rod(
      [x - 0.414, i % 2 ? 7.77 : 5.11, -25.5],
      [x + 0.414, i % 2 ? 5.11 : 7.77, -25.5],
      0.082,
      iron,
      M.Steel,
      5,
    );
    if (!(i % 3)) b.box(x, 4.73, -25.43, 0.27, 0.11, 0.08, white, M.Light);
  }
  for (let i = 0; i < 4; i++)
    b.box(26.084 + i * 0.123, 3.267, -25.09, 0.076, 4.13, 0.14, i % 2 ? slate : iron, M.Steel);

  // The tenements have mismatched compressor housings, drain stacks,
  // concrete patch repairs and externally rerouted cable bundles.
  b.fx = Fx.Home;
  const rng = random(0xd656);
  for (const [x, z, y] of [
    [11.3, -23.48, 10.4],
    [-13.7, -19.49, 6.4],
  ] as const) {
    for (let i = 0; i < 17; i++) {
      const X = x - 5.04 + i * 0.62;
      b.box(X, y + 0.533, z - 0.12, 0.039, 0.962, 0.056, iron, M.Steel);
      if (i % 4 === 0) b.box(X, y + 1, z - 0.106, 0.087, 0.089, 0.092, 0xff6539, M.Light);
    }
    for (const Y of [y + 0.12, y + 0.61, y + 1.01]) b.box(x, Y, z - 0.11, 10.68, 0.055, 0.064, iron, M.Steel);
    for (const dx of [-4.18, 2.18, 4.81]) {
      b.box(x + dx, y - 9.451, z, 0.162, 19.87, 0.203, 0x1e313a, M.Steel);
      b.box(x + dx + 0.14, y - 9.68, z, 0.033, 19.62, 0.12, 0x91674e, M.Steel);
      for (let j = 0; j < 7; j++)
        b.box(x + dx, y - 0.57 - j * 3.2, z + 0.111, 0.34, 0.096, 0.06, slate, M.Steel);
    }
    for (let i = 0; i < 6; i++)
      for (const dx of [-2.7, 0.98, 3.723]) {
        const Y = y - 1.11 - i * 3.2,
          X = x + dx;
        if (rng() < 0.24 || (dx === 0.98 && i < 2)) continue;
        b.box(X, Y, z, 0.998, 0.663, 0.77, 0x746e60, M.Steel);
        b.box(X, Y, z + 0.389, 0.852, 0.529, 0.03, slate, M.Steel);
        for (let k = 0; k < 5; k++)
          b.box(X, Y - 0.218 + k * 0.103, z + 0.416, 0.857, 0.024, 0.021, 0x7d8786, M.Steel);
        b.box(
          X + 0.29,
          Y + 0.202,
          z + 0.438,
          0.088,
          0.055,
          0.029,
          i % 2 ? 0x424442 : 0xf99243,
          i % 2 ? M.Steel : M.Light,
        );
        b.curve(
          [X + 0.49, Y - 0.208, z + 0.042],
          [X + 0.98, Y - 1.29, z + 0.16],
          [X + 0.69, Y - 0.62, z - 0.5],
          0.036,
          slate,
          M.Steel,
          4,
        );
      }
    // Red obstruction lights and a rooftop sector antenna.
    b.rod([x + 3.68, y, z - 1.84], [x + 3.68, y + 6.58, z - 1.84], 0.074, iron);
    for (const s of [-1, 1]) {
      b.rod([x + 3.68, y + 4.897, z - 1.84], [x + 3.68 + s * 1.52, y, z - 1.84], 0.018, iron, M.Steel, 4);
      b.box(x + 3.68 + s * 0.42, y + 4.18, z - 1.84, 0.181, 1.892, 0.194, 0x94948c, M.Enamel);
    }
    b.box(x + 3.68, y + 6.69, z - 1.84, 0.198, 0.22, 0.185, red, M.Light, 0, Fx.Beacon);
  }
  // Old elevated conduit running from the station roof to the east
  // substation. Loose lengths of insulation hang between the short uprights.
  b.fx = Fx.East;
  for (const [x, y, z] of [
    [-8.28, 4.35, -12.1],
    [6.68, 4.017, -14.27],
    [18.88, 5.364, -11.6],
  ] as const) {
    b.box(x, y - 1.565, z, 0.123, 3.34, 0.154, iron, M.Steel);
    b.box(x, y, z, 1.08, 0.109, 0.156, iron, M.Steel);
    for (const s of [-1, 1]) b.box(x + 0.38 * s, y + 0.103, z, 0.079, 0.186, 0.115, brass, M.Enamel);
  }
  for (const s of [-1, 1]) {
    b.curve(
      [-8.28 + s * 0.38, 4.5, -12.1],
      [-1.85, 2.49 + s * 0.23, -13.1],
      [6.68 + s * 0.38, 4.12, -14.27],
      0.021,
      slate,
      M.Steel,
      12,
    );
    b.curve(
      [6.68 + s * 0.38, 4.12, -14.27],
      [13, 2.48 + s * 0.24, -12.2],
      [18.88 + s * 0.38, 5.49, -11.6],
      0.023,
      slate,
      M.Steel,
      12,
    );
  }
  // An inspection cradle and illuminated curfew notice. The orange
  // emitters share the commercial circuit with the tower.
  b.fx = Fx.Helion;
  b.box(19.14, 0.36, -18.73, 2.28, 14.7, 0.639, slate, M.Steel);
  for (const x of [18.014, 20.266]) b.box(x, 0.21, -18.336, 0.068, 14.54, 0.063, red, M.Light);
  for (let i = 0; i < 6; i++) {
    const y = 6.602 - i * 2.159;
    b.label([19.14, y, -18.386], 1.998, 1.961, 'CURFEW'[i]!, red, M.Sign);
    b.box(19.14, y - 1.04, -18.294, 2.403, 0.062, 0.243, iron, M.Steel);
  }
  for (const x of [18.42, 19.8]) {
    b.rod([x, -12, -19.48], [x, 8, -19.48], 0.132, iron, M.Steel, 6);
    b.box(x, 7.776, -19.48, 0.615, 0.15, 0.65, brass, M.Steel);
  }
  b.box(19.1, -6.685, -18.371, 3.91, 0.191, 1.72, iron, M.Steel);
  for (let i = 0; i < 8; i++) b.box(17.25 + i * 0.522, -6.172, -17.535, 0.061, 1.004, 0.048, brass, M.Steel);
  b.box(19.1, -5.649, -17.553, 3.918, 0.062, 0.083, brass, M.Steel);
  b.fx = Fx.None;
}

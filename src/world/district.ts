import { type Mesh, Fx, M } from './mesh';
import { frontage } from './frontage';
import { bridge } from './mercy';
import { cafe, random, type Vec } from './space';

const iron = 0x30414d,
  slate = 0x22303d,
  red = 0xff4a21,
  brass = 0xb47434,
  white = 0x90d5db;

// Low houses between the platforms and the towers across the river. Each
// roofline fits below a story landmark when seen from the centre window.
export const blocks = [
  // x, front, width, parapet, depth
  [-3.23, -22.5, 8.18, 5.79, 6.24],
  [5.82, -19.1, 4.33, 3.64, 3.61],
  [31.4, -15.96, 7.79, 0.57, 3.64],
] as const;
function roofline(b: Mesh) {
  const rng = random(0xb4a1);
  b.fx = Fx.Home;
  for (const [i, [x, z, w, top, depth]] of blocks.entries()) {
    const height = top + 13,
      centre = top - height / 2;
    frontage(b, x, centre, z - depth / 2, w, height, depth, 0x464044);
    b.box(x, top, z - depth / 2, w + 0.19, 0.24, depth + 0.25, iron, M.Steel);
    // Wet lintels and downpipes. The floor heights match the window shader.
    for (let y = top - 3.2; y > -12.9; y -= 3.2) {
      b.box(x, y, z + 0.1, w + 0.08, 0.172, 0.39, slate, M.Plaster);
      b.box(x, y + 0.085, z + 0.29, w + 0.11, 0.047, 0.035, iron, M.Steel);
    }
    for (const s of [-1, 1]) {
      const end = x + s * (w * 0.5 - 0.09);
      b.box(end, centre, z + 0.08, 0.24, height, 0.22, iron, M.Steel);
      b.rod([end, -13, z + 0.26], [end, top, z + 0.26], 0.072, slate, M.Steel, 6);
      for (let y = top - 0.4; y > -6; y -= 3.2) b.box(end, y, z + 0.26, 0.21, 0.069, 0.22, 0x757169, M.Steel);
      // Sagging feeds, attached at both ends.
      b.curve(
        [end, top + 0.63, z - 0.1],
        [end + s * 0.55, top - 1.7, z + 1.13],
        [end, top - 2.62, z + 0.26],
        0.018,
        slate,
        M.Steel,
        6,
      );
    }
    const posts = Math.ceil(w / 0.88);
    for (let j = 0; j <= posts; j++)
      b.box(x + (j / posts - 0.5) * w, top + 0.48, z - 0.1, 0.044, 0.84, 0.052, slate, M.Steel);
    for (const dy of [0.46, 0.89]) b.box(x, top + dy, z - 0.1, w, 0.042, 0.042, slate, M.Steel);
    const stair = x - (i === 0 ? 0.25 : 0.22) * w;
    const h = top + (i === 1 ? 0.63 : 1.57);
    b.box(stair, (top + h) / 2, z - 1.65, 1.89, h - top, 2.48, slate, M.Plaster);
    b.box(stair, h, z - 1.65, 2.12, 0.134, 2.67, iron, M.Steel);
    for (let j = 0; j < 5; j++) {
      const cx = x + (rng() - 0.5) * (w - 0.94);
      const y = top + 0.51 + rng() * 0.86;
      const back = z - depth * 0.58 - rng() * 0.68;
      b.box(cx, (top + y) / 2, back, 0.56, y - top, 0.72, iron, M.Steel);
      b.box(cx, y, back, 0.72, 0.122, 0.86, slate, M.Steel);
    }
    if (i !== 1) {
      b.box(stair, h - 0.68, z - 0.39, 1.34, 0.52, 0.026, 0xffba70, M.Light);
      for (let j = -2; j <= 2; j++)
        b.box(stair + 0.276 * j, h - 0.68, z - 0.356, 0.049, 0.57, 0.06, iron, M.Steel);
    }
    // Broken Yagi aerials and a warning lamp on the rooftop mast.
    for (let j = 0; j < 3; j++) {
      const px = x - w * 0.36 + j * 0.31 * w - (i === 0 && j === 1 ? 1.21 : 0);
      const height = 1.22 + rng() * 2.46;
      const y = top + (i === 0 && j === 2 ? 0.618 : height);
      b.rod([px, top, z - 1.12], [px, y, z - 1.12], 0.031, iron, M.Steel, 5);
      if (j === 0) {
        b.rod([px, y - 0.57, z - 1.12], [px + 1.19, top, z - 1.12], 0.017, iron, M.Steel, 4);
        b.box(px, y + 0.042, z - 1.12, 0.111, 0.126, 0.111, 0xff3d24, M.Light, 0, Fx.Beacon);
      } else {
        for (const dy of [0.06, 0.44, 0.83])
          b.box(px, y - dy, z - 1.12, rng() + 0.41, 0.036, 0.049, slate, M.Steel);
      }
    }
  }
}

// Bent glass over a pressed steel shield at the walk-up opposite 4B.
// Tubes stand proud of their backing, with unlit electrodes at each end.
function nightCafe(b: Mesh) {
  b.at(cafe);
  b.fx = Fx.Cafe;
  const enamel = 0x18272b, frame = 0x774838;
  for (const x of [-0.86, 0.86]) {
    b.box(x, 0, -0.59, 0.086, 3.19, 0.065, frame, M.Steel);
    for (const y of [-0.91, 0.91]) {
      b.box(x, y, -0.352, 0.091, 0.091, 0.66, iron, M.Steel);
      b.rod([x, y, -0.05], [x, y - 0.43, -0.56], 0.037, frame, M.Steel, 5);
    }
  }
  b.rod([0, 0, -0.18], [0, 0, -0.066], 1.476, enamel, M.Enamel, 48);
  b.lathe([0, 0, -0.182], [0, 0, 0], [[0, 1.489], [1, 1.489], [1, 1.434]], frame, M.Steel, 48);
  const tube = (points: Vec[], tint: number, radius = 0.031) => {
    b.wire(points, radius, tint, M.Light, 6);
    for (const p of [points[0]!, points[points.length - 1]!])
      b.rod([p[0], p[1], -0.08], p, radius * 1.14, iron, M.Steel, 6);
  };
  const arc = (cx: number, cy: number, rx: number, ry: number, a: number, end: number, n: number, z = 0.043) =>
    Array.from({ length: n + 1 }, (_, i): Vec => {
      const t = a + (end - a) * i / n;
      return [cx + rx * Math.cos(t), cy + ry * Math.sin(t), z];
    });
  const hot = 0xff4029, cool = 0x52efff;
  tube(arc(0, 0, 1.35, 1.35, -0.322, 3.74, 52), hot, 0.035);
  tube(arc(0, 0, 1.35, 1.35, 3.85, 5.79, 24), hot);
  tube(arc(-0.097, 0.018, 0.69, 0.69, Math.PI, 2 * Math.PI, 24), cool);
  tube(arc(-0.097, 0.071, 0.69, 0.086, 0.06, 6.21, 28, 0.094), cool, 0.027);
  tube(arc(0.61, -0.137, 0.343, 0.236, 1.42, -1.96, 15), cool);
  tube(arc(-0.078, -0.71, 0.949, 0.14, Math.PI + 0.09, 6.21, 22), cool);
  for (let j = -1; j <= 1; j++) {
    const plume: Vec[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      plume.push([-0.089 + j * 0.298 + 0.097 * Math.sin(t * 5.99), 0.274 + t * (j ? 0.59 : 0.83), 0.073]);
    }
    tube(plume, 0xff7832, 0.029);
  }
  b.wire([[1.4, -0.2, -0.11], [1.73, -0.46, -0.255], [1.82, -0.91, -0.31],
    [1.87, -2.12, -0.41], [2.28, -2.79, -0.49], [3.15, -2.88, -0.56]], 0.028, slate, M.Steel, 5);
  b.at([0, 0, 0]);
  b.fx = Fx.None;
}

// The exchanger plant sits between Helion and West House. The mouth of
// each shaft is also the origin of a backlit plume in the atmosphere pass.
export const vents = [
  [3.31, 14.76, -32.8],
  [5.41, 12.93, -32.8],
  [-15.46, 12, -21.6],
] as const;

// The old exchanger gained a control room above its intake bank. A pair
// of steel knees carry the cantilever at its western end. The face is
// sixteen by ten cast glass blocks with a 350 mm pitch, UVs from the sill.
function exchangeOffice(b: Mesh) {
  const x = 3.04, y = 9.57, z = -29.84;
  b.fx = Fx.Exchange;
  b.box(x, y, z - 1.064, 6.26, 4.65, 1.98, 0x645448, M.Plaster);
  b.box(x, 5.615, z - 1.058, 6.25, 3.37, 1.95, slate, M.Steel);
  b.box(4.21, 6.59, -33.06, 5.75, 5.635, 2.834, iron, M.Steel);
  for (const dx of [-1.471, 1.471]) {
    b.box(x + dx, 5.864, z - 0.076, 2.536, 1.831, 0.119, 0x302c22, M.Steel);
    for (let i = 0; i < 9; i++)
      b.box(x + dx, 5.04 + 0.208 * i, z + 0.051, 2.57, 0.116, 0.206, 0x855446, M.Steel);
    b.box(x + dx, 4.649, z + 0.104, 0.942, 0.076, 0.07, 0x98482c, M.Light);
  }
  b.box(x, 3.96, z - 0.816, 6.51, 0.284, 2.565, iron, M.Steel);
  b.box(x, 7.28, z - 0.861, 6.39, 0.137, 2.473, iron, M.Steel);
  b.box(x, y + 2.282, z - 0.861, 6.53, 0.191, 2.612, slate, M.Steel);
  b.box(x, y + 2.37, z - 0.87, 6.61, 0.061, 2.7, 0x967965, M.Steel);
  b.box(5.61, 12.081, -29.566, 0.433, 0.354, 0.421, iron, M.Steel);
  b.box(5.61, 12.269, -29.566, 0.332, 0.051, 0.292, 0xbaf1ee, M.Light);
  for (const dz of [-0.61, -1.55]) {
    b.rod([1.13, 2.47, z + dz], [0.087, 3.886, z + dz], 0.127, iron, M.Steel, 5);
  }
  for (const dy of [-1.815, 1.815])
    b.box(x, y + dy, z + 0.035, 5.86, 0.13, 0.397, iron, M.Steel);
  for (const s of [-1, 1]) {
    b.box(x + s * 2.859, y, z + 0.018, 0.118, 3.54, 0.278, slate, M.Steel);
    b.box(x + s * 3.07, 7.9, z + 0.071, 0.17, 7.83, 0.27, iron, M.Steel);
  }
  b.plate([x, y, z], 5.6, 3.5, 0x629398, M.Glass);
  b.rod([6.267, -13.1, z + 0.08], [6.267, y + 2.286, z + 0.08], 0.091, 0x885444, M.Steel, 6);
  for (const h of [1.32, 4.08, 6.209, 8.257, 11.519])
    b.box(6.205, h, z + 0.06, 0.37, 0.117, 0.248, iron, M.Steel);
  // The gutter carries a run of conduit, returning through the side wall.
  b.box(x, y + 2.151, z + 0.329, 6.397, 0.102, 0.13, 0x80563c, M.Steel);
  b.curve([5.71, y + 2.16, z + 0.297], [6.57, y + 1.94, z + 0.62], [6.16, y + 1.29, z - 0.37], 0.035, slate, M.Steel, 6);
}

export function district(b: Mesh) {
  roofline(b);
  nightCafe(b);
  exchangeOffice(b);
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

  // A glazed bridge into Mercy. The interior crosses the full span
  // behind the mullions, truss bays and low protective rail.
  b.fx = Fx.Mercy;
  const floor = bridge.floor;
  b.box(21.737, floor + 1.272, -26.91, 11.784, 2.6, 2.24, iron, M.Steel);
  for (const y of [floor - .378, floor - .108, floor + 2.662])
    b.box(21.735, y, -26.77, 11.867, 0.216, 2.64, slate, M.Steel);
  b.plate([bridge.x, bridge.y, bridge.z], 14 * bridge.pitch, bridge.height, 0x58a7ae,
    M.Windows, b.fx, [0, 0, 7, bridge.height / 3.2]);
  b.box(bridge.x, floor + .479, -25.644, 11.59, .047, .066, slate, M.Steel);
  for (let i = 0; i <= 14; i++) {
    const edge = bridge.x + (i - 7) * bridge.pitch;
    b.box(edge, bridge.y, bridge.z, .032, bridge.height, .183, iron, M.Steel);
    if (i === 14 || i % 2 !== 0) continue;
    const x = edge + bridge.pitch / 2;
    b.rod(
      [edge, floor + (i % 4 ? 2.612 : -.048), -25.5],
      [edge + 2 * bridge.pitch, floor + (i % 4 ? -.048 : 2.612), -25.5],
      .048,
      iron,
      M.Steel,
      5,
    );
    b.box(x, floor - .428, -25.43, .23, .052, .08, white, M.Light);
  }
  for (let i = 0; i < 4; i++)
    b.box(26.084 + i * 0.123, floor - 1.891, -25.09, 0.076, 4.13, 0.14, i % 2 ? slate : iron, M.Steel);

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
        // The deep credit sign takes up the last two bays on this wall.
        if (rng() < 0.24 || (dx === 0.98 && i < 2) || (x < 0 && X > -11.2)) continue;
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
    [10.26, 5.678, -13.825],
    [18.88, 5.364, -11.6],
  ] as const) {
    b.box(x, y - 1.565, z, 0.123, 3.34, 0.154, iron, M.Steel);
    b.box(x, y, z, 1.08, 0.109, 0.156, iron, M.Steel);
    for (const s of [-1, 1]) b.box(x + 0.38 * s, y + 0.103, z, 0.079, 0.186, 0.115, brass, M.Enamel);
  }
  b.box(10.26, 2.918, -13.825, 0.136, 2.601, 0.161, iron, M.Steel);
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
      [8.44, 4.007 + s * 0.162, -14.117],
      [10.26 + s * 0.38, 5.79, -13.825],
      0.023,
      slate,
      M.Steel,
      6,
    );
    b.curve(
      [10.26 + s * 0.38, 5.79, -13.825],
      [14.57, 4.386 + s * 0.24, -12.2],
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
  b.at([0, 0, -3.12]);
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
  b.at([0, 0, 0]);
  b.fx = Fx.None;
}

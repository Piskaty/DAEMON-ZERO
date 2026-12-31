import { sleepingCat } from './cat';
import { brassVane, fanRadius, telltale, vaneSweep, vaneWidth } from './ventilatorMesh';
import { bladeCount } from './ventilator';
import { magicLantern } from './magicLantern';
import { snapshots } from './keepsakes';
import { Fx, M, type Mesh } from './mesh';
import { add, cross, fan, fanAngle, shade, sub, unit, type Vec } from './space';

const brass = 0xc79a57, dark = 0x1d2829, jade = 0x34615b, linen = 0xccbc91;
const tau = Math.PI * 2;

// The motor, wire guard and brass badge stay fixed. Only the four
// pitched vanes use the rotor transform.
function ventilator(b: Mesh) {
  b.at(fan, fanAngle);
  const base = 0.57 - fan[1];
  b.lathe([0, base, -0.014], [0, base + 0.047, -0.014],
    [[0, 0.094], [0.18, 0.096], [0.28, 0.095], [0.42, 0.09], [0.86, 0.066], [1, 0.031], [1, 0]],
    jade, M.Enamel, 26);
  b.rod([0, base + 0.004, -0.014], [0, base + 0.008, -0.014], 0.096, brass, M.Steel, 24);
  b.rod([0, base + 0.031, -0.02], [0, 0, -0.077], 0.024, jade, M.Enamel, 14);
  b.rod([0, base + 0.08, -0.032], [0, base + 0.09, -0.034], 0.028, brass, M.Steel, 14);
  b.rod([0, base + .026, .067], [0, base + .038, .067], .018, brass, M.Steel, 18);
  b.fx = Fx.FanSwitch;
  b.rod([0, base + .034, .067], [0, base + .053, .067], .013, dark, M.Enamel, 16);
  b.box(0, base + .053, .071, .0022, .001, .009, linen);
  b.fx = Fx.None;
  b.lathe([0, 0, -0.104], [0, 0, -0.009],
    [[0, 0], [0, 0.031], [0.13, 0.053], [0.31, 0.063], [0.79, 0.064], [0.97, 0.048], [1, 0]],
    jade, M.Enamel, 22);
  b.rod([0, 0, -0.06], [0, 0, -0.056], 0.065, brass, M.Steel, 24);
  b.rod([0, 0, -0.026], [0, 0, 0.031], 0.023, brass, M.Steel, 14);
  const polar = (a: number, r: number, z: number): Vec => [r * Math.cos(a), r * Math.sin(a), z];
  // The split metal casing vents on either side of the retaining band.
  // Each punched opening follows both the taper and the flat of the bell.
  for (let j = 0; j < 20; j++) {
    const a = tau * (j + .5) / 20;
    const slot = (u: number, r: number, z: number, w: number) => polar(a + u * w, r, z);
    for (const [r0, z0, w0, r1, z1, w1] of [
      [.034, -.1033, .075, .0537, -.0926, .085],
      [.0537, -.0926, .085, .062, -.0792, .073],
      [.0646, -.052, .069, .0648, -.034, .065],
    ] as const) {
      b.quad(slot(-1, r0, z0, w0), slot(1, r0, z0, w0), slot(1, r1, z1, w1),
        slot(-1, r1, z1, w1), 0x070b0b);
      b.quad(slot(-1.22, r0, z0, w0), slot(-1, r0, z0, w0), slot(-1, r1, z1, w1),
        slot(-1.22, r1, z1, w1), 0x49726b, M.Enamel);
    }
  }
  b.rod([0, 0, -.103], [0, 0, -.106], .018, dark, M.Enamel, 16);
  b.rod([0, 0, -.105], [0, 0, -.111], .011, brass, M.Steel, 12);
  b.rod([0, .061, -.07], [0, .073, -.07], .007, dark, M.Enamel, 10);
  b.rod([0, .071, -.07], [0, .076, -.07], .01, brass, M.Steel, 12);
  for (const side of [-1, 1]) {
    const cap = (x: number): Vec => [side * x, -.034, -.074];
    b.rod(cap(.038), cap(.057), .015, jade, M.Enamel, 12);
    b.rod(cap(.057), cap(.059), .013, dark, M.Steel, 12);
    b.rod(cap(.059), cap(.065), .009, brass, M.Steel, 10);
    b.box(.065 * side, -.034, -.074, .001, .016, .002, 0x241709);
  }
  for (let i = 0; i < bladeCount; i++) {
    // A broad swept blade with a rolled leading edge and a rounded tip.
    const blade = (t: number, side: number) => {
      const width = vaneWidth(t);
      const a = tau * i / bladeCount + vaneSweep(t);
      const r = fanRadius(t);
      return add(polar(a, r, 0.007), polar(a + Math.PI / 2, side * width, width * (side * 0.36 - side * side * 0.13)));
    };
    const normal = (t: number, k: number) => {
      const u = Math.min(t, 0.997);
      return unit(cross(sub(blade(u + 0.001, k), blade(u - 0.001, k)), sub(blade(u, k + 0.01), blade(u, k - 0.01))));
    };
    for (let j = 0; j < 12; j++) for (const k of [-1, 0]) {
      const t = j / 12, e = (j + 1) / 12;
      b.quad(blade(t, k), blade(e, k), blade(e, k + 1), blade(t, k + 1), brassVane, M.Steel,
        Fx.Fan, [t, k, e, k + 1], [normal(t, k), normal(e, k), normal(e, k + 1), normal(t, k + 1)]);
    }
    const a = (i + 0.5) * Math.PI / 2;
    b.rod(polar(a, 0.047, -0.044), polar(a, 0.161, -0.022), 0.0033, dark, M.Steel, 6);
    b.rod(polar(a, 0.166, -0.024), polar(a, 0.166, 0.034), 0.0058, brass, M.Steel, 6);
  }
  for (const [radius, z, gauge] of [
    [0.164, -0.024, 0.003], [0.168, 0, 0.0032], [0.164, 0.032, 0.003],
    [0.128, 0.051, 0.0015], [0.083, 0.064, 0.0014],
  ] as const) {
    b.wire(Array.from({ length: 41 }, (_, i) => polar(tau * i / 40, radius, z)),
      gauge, gauge > 0.003 ? brass : dark, M.Steel, 5);
  }
  for (let i = 0; i < 24; i++) {
    const a = tau * i / 24;
    b.wire([polar(a, 0.032, 0.067), polar(a + 0.11, 0.084, 0.064), polar(a + 0.18, 0.127, 0.051),
      polar(a + 0.24, 0.164, 0.032), polar(a + 0.24, 0.168, 0), polar(a + 0.24, 0.164, -0.024)],
      0.00164, 0x666054, M.Steel, 5);
  }
  b.lathe([0, 0, 0.058], [0, 0, 0.081],
    [[0, 0.038], [0.69, 0.039], [0.87, 0.037], [1, 0.031], [1, 0]], brass, M.Steel, 24);
  b.rod([0, 0, 0.08], [0, 0, 0.082], 0.029, jade, M.Enamel, 24);
  for (const side of [-1, 1]) for (let j = 0; j < 3; j++)
    b.rod([0, -0.01 + j * 0.006, 0.083], [side * (0.012 + j * 0.004), j * 0.006, 0.083], 0.0012, linen, M.Steel, 4);
  telltale(b);
  b.at([0, 0, 0]);
  // Keep the drop in the notch beside the projector stand. A moulded
  // collar takes the strain where the flex leaves the fan's round base.
  b.rod([-1.292, .589, -2.737], [-1.339, .579, -2.747], .008, dark, M.Leather, 9);
  b.wire([[-1.33, .581, -2.745], [-1.372, .575, -2.751], [-1.407, .575, -2.741],
    [-1.444, .575, -2.707], [-1.462, .575, -2.654], [-1.468, .574, -2.624],
    [-1.471, .565, -2.608], [-1.478, .53, -2.594], [-1.49, .425, -2.578],
    [-1.498, .217, -2.564], [-1.526, .092, -2.563], [-1.56, .038, -2.565],
    [-1.621, .011, -2.571], [-1.717, .005, -2.592], [-2.094, .005, -2.659],
    [-2.242, .005, -2.587], [-2.355, .005, -2.604], [-2.463, .007, -2.698],
    [-2.507, .024, -2.73], [-2.537, .07, -2.742], [-2.547, .127, -2.764],
    [-2.548, .154, -2.789], [-2.548, .164, -2.819]], .0042, dark, M.Leather, 6);
  // An old double socket just above the skirting behind the reading chair.
  // The left flex serves the IRIS, the right one returns to the fan.
  b.at([-2.58, .164, -2.92]);
  b.box(0, 0, .009, .156, .083, .021, 0x645843, M.Enamel, .004);
  b.box(0, 0, .021, .151, .08, .01, linen, M.Enamel, .004);
  for (const sign of [-1, 1]) {
    const x = .032 * sign, color = sign < 0 ? 0x56372a : dark;
    b.rod([x, 0, .025], [x, 0, .029], .026, 0x554331, M.Enamel, 16);
    b.rod([x, 0, .028], [x, 0, .049], .022, color, M.Enamel, 12);
    b.rod([x, 0, .048], [x, 0, .062], .017, color, M.Enamel, 12);
    b.rod([x, 0, .061], [x, 0, .102], .007, color, M.Leather, 8);
    for (let j = 0; j < 3; j++)
      b.rod([x, 0, .066 + j * .007], [x, 0, .07 + j * .007], .009, color, M.Leather, 8);
    b.rod([sign * .065, 0, .025], [sign * .065, 0, .028], .0036, brass, M.Steel, 7);
    b.box(sign * .065, 0, .028, .001, .005, .0006, dark);
  }
  b.at([0, 0, 0]);
}

// Three differently bound paperbacks under a little fluted opal light.
function books(b: Mesh) {
  const x = shade[0], z = shade[2];
  let base = 0.57;
  const stack = [
    [-0.023, 0.056, 0.303, 0.043, 0.187, 0x204745],
    [-0.006, -0.116, 0.288, 0.035, 0.173, 0x995032],
    [0.009, -0.032, 0.254, 0.03, 0.17, 0x624933],
  ] as const;
  for (const [i, [dx, angle, w, h, d, color]] of stack.entries()) {
    b.at([x + dx, base, z], angle);
    b.box(0, h / 2, 0, w - 0.009, h - 0.004, d - 0.008, linen, M.Cloth);
    for (const y of [0.0015, h - 0.0015]) b.box(0, y, 0, w, 0.003, d, color, M.Leather);
    b.box(0, h / 2, d / 2, w, h, 0.008, color, M.Leather, 0.0038);
    for (const s of [-1, 1]) for (const edge of [0.006, 0.012])
      b.box(s * (w * 0.5 - edge), h / 2, d / 2 + 0.004, 0.0016, h * 0.84, 0.001, brass, M.Steel);
    const title = ['VALTEC   •   04', 'MERIDIAN', 'EAST'][i]!;
    b.label([0, h / 2, d / 2 + 0.0045], w * 0.53, h * 0.68, title, 0xffde9d);
    base += h;
  }
  b.at([x, base, z]);
  b.lathe([0, 0, 0], [0, 0.075, 0],
    [[0, 0.068], [0.12, 0.069], [0.18, 0.066], [0.22, 0.039], [0.31, 0.024],
      [0.43, 0.016], [0.79, 0.016], [0.98, 0.029], [1, 0.024]], brass, M.Steel, 24);
  b.rod([0, 0.003, 0], [0, 0.007, 0], 0.07, dark, M.Enamel, 28);
  b.lathe([0, 0.071, 0], [0, 0.208, 0],
    [[0, 0.021], [0.031, 0.042], [0.13, 0.069], [0.31, 0.089], [0.51, 0.095],
      [0.71, 0.089], [0.85, 0.068], [0.96, 0.042], [1, 0.015], [1, 0]],
    0xffb255, M.Shade, 36, Fx.Opal);
  b.rod([0, 0.205, 0], [0, 0.212, 0], 0.02, brass, M.Steel, 14);
  b.wire([[0, 0.009, -0.054], [0.058, 0.003, -0.076], [0.125, 0.003, -0.077],
    [0.148, -0.032, -0.074], [0.155, -0.104, -0.061], [0.148, -0.104, 0.049],
    [0.111, -0.104, 0.121], [0.09, -0.119, 0.142], [0.056, -0.254, 0.162],
    [-0.022, -0.61, 0.144], [-0.058, -0.673, 0.076], [-0.046, -0.673, -0.172]],
    0.0032, dark, M.Leather, 5);
  b.at([0, 0, 0]);
}

export function windowSeat(b: Mesh) {
  snapshots(b);
  ventilator(b);
  magicLantern(b);
  books(b);
  sleepingCat(b);
}

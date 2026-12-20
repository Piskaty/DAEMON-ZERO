import { sleepingCat } from './cat';
import { snapshots } from './keepsakes';
import { Fx, M, type Mesh } from './mesh';
import { add, cross, fan, fanAngle, shade, sub, unit, type Vec } from './space';

const brass = 0xc79a57, dark = 0x1d2829, jade = 0x34615b, linen = 0xccbc91;
const tau = Math.PI * 2;

// The motor, wire guard and brass badge stay fixed. Only the four
// pitched vanes and their rivets use the rotor transform.
function ventilator(b: Mesh) {
  b.at(fan, fanAngle);
  const base = 0.57 - fan[1];
  b.lathe([0, base, -0.014], [0, base + 0.047, -0.014],
    [[0, 0.094], [0.18, 0.096], [0.28, 0.095], [0.42, 0.09], [0.86, 0.066], [1, 0.031], [1, 0]],
    jade, M.Enamel, 26);
  b.rod([0, base + 0.004, -0.014], [0, base + 0.008, -0.014], 0.096, brass, M.Steel, 24);
  b.rod([0, base + 0.031, -0.02], [0, 0, -0.077], 0.024, jade, M.Enamel, 14);
  b.rod([0, base + 0.08, -0.032], [0, base + 0.09, -0.034], 0.028, brass, M.Steel, 14);
  b.rod([0, base + 0.014, 0.06], [0, base + 0.044, 0.06], 0.012, dark, M.Enamel, 12);
  b.box(0, base + 0.044, 0.066, 0.002, 0.001, 0.008, linen);
  b.lathe([0, 0, -0.104], [0, 0, -0.009],
    [[0, 0], [0, 0.031], [0.13, 0.053], [0.31, 0.063], [0.79, 0.064], [0.97, 0.048], [1, 0]],
    jade, M.Enamel, 22);
  b.rod([0, 0, -0.06], [0, 0, -0.056], 0.065, brass, M.Steel, 24);
  b.rod([0, 0, -0.026], [0, 0, 0.031], 0.023, brass, M.Steel, 14);
  b.rod([-0.05, -0.036, -0.078], [0.05, -0.036, -0.078], 0.015, brass, M.Steel, 10);
  const polar = (a: number, r: number, z: number): Vec => [r * Math.cos(a), r * Math.sin(a), z];
  for (let i = 0; i < 4; i++) {
    // A broad swept blade with a rolled leading edge and a rounded tip.
    const blade = (t: number, side: number) => {
      const width = (0.008 + 0.058 * t) * Math.sqrt(1 - t ** 6);
      const a = i * Math.PI / 2 + t * 0.48;
      const r = 0.014 + t * 0.136;
      return add(polar(a, r, 0.007), polar(a + Math.PI / 2, side * width, width * (side * 0.36 - side * side * 0.13)));
    };
    const normal = (t: number, k: number) => {
      const u = Math.min(t, 0.997);
      return unit(cross(sub(blade(u + 0.001, k), blade(u - 0.001, k)), sub(blade(u, k + 0.01), blade(u, k - 0.01))));
    };
    for (let j = 0; j < 12; j++) for (const k of [-1, 0]) {
      const t = j / 12, e = (j + 1) / 12;
      b.quad(blade(t, k), blade(e, k), blade(e, k + 1), blade(t, k + 1), 0x947040, M.Steel,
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
  b.at([0, 0, 0]);
  b.wire([[-1.25, 0.59, -2.72], [-1.483, 0.574, -2.763], [-1.55, 0.574, -2.645],
    [-1.594, 0.572, -2.612], [-1.623, 0.532, -2.599], [-1.68, 0.037, -2.557],
    [-1.767, 0.008, -2.593], [-2.204, 0.01, -2.692], [-2.56, 0.01, -2.91]], 0.0042, dark, M.Leather, 6);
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
  books(b);
  sleepingCat(b);
}

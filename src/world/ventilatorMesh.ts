import { Fx, M, type Mesh } from './mesh';
import { type Vec, desk, fan, fanAngle, random } from './space';
import { aperture, throwPose } from './projector';
import { bladeCount } from './ventilator';

// The slow, solid blades and their swept envelope share one profile.
export const fanRadius = (t: number) => .014 + .136 * t;
export const vaneWidth = (t: number) => (.008 + .058 * t) * Math.sqrt(1 - t ** 6);
export const vaneSweep = (t: number) => t * .48;
export const brassVane = 0x947040;

// Sweep a complete rotation of the rolled edges. UVs hold the half-width
// and angle in units of one blade passage. Interpolating the unwrapped
// angle on a polar mesh avoids atan discontinuities at the back seam.
export function rotorExposure(b: Mesh) {
  b.at(fan, fanAngle);
  const steps = 52, rows = 15, period = 2 * Math.PI / bladeCount;
  const ring = (row: number) => {
    const t = Math.sin(row / rows * Math.PI / 2);
    const centre = fanRadius(t), width = vaneWidth(t);
    const radius = Math.hypot(centre, width);
    const half = Math.atan2(width, centre) / period;
    return Array.from({ length: steps + 1 }, (_, j) => {
      const a = 2 * Math.PI * j / steps;
      const p: Vec = [radius * Math.cos(a), radius * Math.sin(a), .007 - width * .043];
      return { p, u: half, v: (a - vaneSweep(t)) / period };
    });
  };
  let prev = ring(0);
  for (let i = 1; i <= rows; i++) {
    const next = ring(i);
    for (let j = 0; j < steps; j++) {
      const a = prev[j]!, p = next[j]!, c = next[j + 1]!, d = prev[j + 1]!;
      b.quad(a.p, p.p, c.p, d.p, brassVane, M.Halo, Fx.Fan, [a.u, a.v, p.u, p.v, c.u, c.v, d.u, d.v]);
    }
    prev = next;
  }
  b.at([0, 0, 0]);
}

// A narrow cotton telltale knotted to the second wire from the hub.
// The vertices carry their arc length down the strip, in metres. The
// rest position already hangs vertically if the motor is off.
export function telltale(b: Mesh) {
  const x = .083 * Math.cos(Math.PI / 6), y = .0415, z = .069;
  const thread = 0xb54832, hem = 0xd17c55;
  b.wire([[x - .008, y, z], [x, y + .002, z + .001], [x + .003, y, z - .007],
    [x, y - .005, z - .004], [x, y - .004, z + .002]], .0033, thread, M.Cloth, 6);
  const n = 26;
  const point = (row: number, edge: number) => {
    const t = row / n, d = t * (.166 + edge * .0036);
    const w = edge * (.0064 - .0031 * Math.exp(-t * 29));
    return { p: [x + w, y - d, z] as Vec, uv: [d, w] };
  };
  for (let j = 0; j < n; j++) for (const [left, right] of [[-1, .77], [.77, 1]] as const) {
    const a = point(j, left), c = point(j + 1, left);
    const d = point(j + 1, right), e = point(j, right);
    b.quad(a.p, c.p, d.p, e.p, left > 0 || j === n - 2 ? hem : thread, M.Cloth,
      Fx.FanRibbon, [...a.uv, ...c.uv, ...d.uv, ...e.uv]);
  }
}

// Signed widths in the UVs let particles face the lens from any direction
// without a second vertex buffer. Reconstruct the centre before advection.
export function airborneDust(b: Mesh) {
  const randomUnit = random(0xd057);
  const mote = (at: Vec, d: number, color: number, fx = Fx.None) =>
    b.plate(at, d, d, color, M.Motes, fx, [-d, -d, d, d]);
  for (let i = 0; i < 88; i++) {
    const size = .0027 + randomUnit() * .0021;
    mote(desk(-.93 + randomUnit() * .534, .87 + randomUnit() * .49, .04 + randomUnit() * .36), size, 0xffdb94);
  }
  for (let i = 0; i < 204; i++) {
    const size = .0019 + .0021 * randomUnit();
    mote([randomUnit() * 6.7 - 3.42, .65 + randomUnit() * 1.64, -2.72 + randomUnit() * 2.8], size, 0xd4e8ff);
  }
  // Sample the cone of the projector. The light is fetched per fragment,
  // so a fleck crossing the image takes on the colour of the passing train.
  const dx = Math.sin(throwPose.yaw), dz = -Math.cos(throwPose.yaw);
  for (let i = 0; i < 438; i++) {
    const distance = .29 + 4.51 * Math.sqrt(randomUnit());
    const span = (randomUnit() - .5) * 1.34 * distance;
    const h = Math.tan(throwPose.pitch) + .66 * (randomUnit() - .5);
    const p: Vec = [aperture[0] + distance * dx + span * dz, aperture[1] + distance * h,
      aperture[2] + distance * dz - span * dx];
    if (p[1] > .32 && p[1] < 2.77 && p[2] < 2.85) mote(p, .0028 + .0044 * randomUnit(), 0xf2e5ce, Fx.FanDust);
  }
  // Negative y tags the moving stream. The three seeds encode travel
  // phase, radial distance and spin, independent of the current camera.
  for (let i = 0; i < 188; i++)
    mote([(i + randomUnit()) / 188, -.09 - .86 * Math.sqrt(randomUnit()), randomUnit()],
      .0027 + .0036 * randomUnit(), 0xe9d9c4, Fx.FanDust);
}

// Condensing vapour comes off two points on the warm drink. Encode each
// parcel's emission phase and source in local z. Reconstruct the path and
// camera-facing footprint after applying grip and fan motion in the shader.
export const steamParcels = 18;
export function coffeeSteam(b: Mesh) {
  for (const source of [-1, 1]) for (let i = 0; i < steamParcels; i++) {
    const age = (i + .5 + source * .19) / steamParcels;
    b.plate([0, .117, source * age], .044, .044, 0xe5e8e1, M.Steam, Fx.Cup, [0, 0, 1, 1]);
  }
}

import {
  blockers,
  bounds,
  clamp,
  deskAngle,
  desk,
  mix,
  range,
  type Pose,
  type Vec,
  origin,
} from './space';
import { locations, type Flat } from './state';

// Integrate a first-order response to the movement of the shoulder. The
// limits keep rapid mouse flicks from swinging the mug out of the hand.
export class CarryMotion {
  private lag: Vec = [0, 0, 0];

  advance(from: Pose, pose: Pose, dt: number, active: boolean): Vec {
    if (!active) return this.lag.fill(0);
    if (dt <= 0) return this.lag;
    const sn = Math.sin(pose.yaw), cs = Math.cos(pose.yaw);
    const x = from.eye[0] - pose.eye[0], z = from.eye[2] - pose.eye[2];
    const tau = 0.085;
    const drive = -Math.expm1(-dt / tau), weight = drive * tau / dt;
    const sideways = 0.113 * (x * cs + z * sn) + 0.127 * Math.sin(from.yaw - pose.yaw);
    const vertical = 0.74 * (from.eye[1] - pose.eye[1]) + 0.117 * (from.pitch - pose.pitch);
    this.lag[0] = clamp(this.lag[0] * (1 - drive) + sideways * weight, -0.033, 0.033);
    this.lag[1] = clamp(this.lag[1] * (1 - drive) + vertical * weight, -0.026, 0.026);
    this.lag[2] = clamp(this.lag[2] * (1 - drive) + 0.109 * (z * cs - x * sn) * weight, -0.021, 0.021);
    return this.lag;
  }
}

// Keep the near rim just below the mouth, pitching more as the cup empties.
// The inner wall rises from r=41 mm at the foot to 48 mm below the lip.
export function sipAngle(tip: number, servings: number) {
  return tip * Math.atan2(0.108 - 0.022 * servings, 0.048);
}

// The lip clears the full cup by 168 mm. Use the same launch speed,
// contraction and flight time in the mesh, shader, sound and fill curve.
// Integrated smoothstep(t)^2 over the shaped ends of the jet is 13/35.
const span = 1.24, launch = 1.2, onset = .058, tail = .098;
const flowTime = span - (onset + tail) * 22 / 35;
const fallTime = (height: number) => (Math.sqrt(launch * launch + 19.62 * height) - launch) / 9.81;
export const pourJet = {
  span, launch, onset, tail,
  radius: Math.sqrt(.000532 / (Math.PI * launch * flowTime)),
} as const;
const start = .768;
export const coffeeTiming = {
  grab: .284, start, first: start + fallTime(.256), stop: start + span,
  last: start + span + fallTime(.168), seat: 2.511, release: 2.803,
} as const;

// Integrate the jet cross-section. The rising surface shortens the
// flight of each successive drop, so arrival and emission differ.
function rampVolume(t: number) {
  return t ** 5 * (1.8 + t * (-2 + t * 4 / 7));
}
export function transferred(elapsed: number, arrival = false) {
  const { first, last } = coffeeTiming;
  const t = arrival ? (elapsed - first) * span / (last - first) : elapsed - start;
  if (t <= 0) return 0;
  if (t >= span) return 1;
  if (t < onset) return onset * rampVolume(t / onset) / flowTime;
  if (t > span - tail) return 1 - tail * rampVolume((span - t) / tail) / flowTime;
  return (t - onset * 22 / 35) / flowTime;
}

// The vertex path eases the individual grasp, horizontal travel and
// hinge rotation. Reserve time at each end for the fingers alone.
export function carafePose(t: number) {
  const { grab, start, stop, seat, release } = coffeeTiming;
  if (t <= 0 || t >= release) return 0;
  if (t < grab) return 0.13 * t / grab;
  if (t < start) return 0.13 + 0.87 * (t - grab) / (start - grab);
  if (t <= stop) return 1;
  if (t < seat) return 1 - 0.87 * (t - stop) / (seat - stop);
  return 0.13 * (release - t) / (release - seat);
}

// Draw the carafe forward until the back edge clears the filter housing.
// The final lift takes the broad glass heel over the cup before tipping.
// The caster, liquid and hand all follow this one spout trajectory.
export function carafeTravel(data: Float32Array, i: number, pose: number) {
  const across = range(pose, .31, .91);
  const clearFilter = range(pose, .23, .433) * (1 - range(pose, .606, .847));
  const clearRim = range(pose, .618, .827) * (1 - range(pose, .833, .982));
  data[i] = .236 * range(pose, .12, .45) - .099 * across + .069 * clearFilter;
  data[i + 1] = .034 * across + .218 * Math.sin(across * Math.PI) + .041 * clearRim;
  data[i + 2] = -.56 * across;
  data[i + 3] = range(pose, 0, .13);
}

// The carafe turns farther as it drains. At these angles the horizontal
// plane crosses the spout inlet (84 mm from the axis, 1.161 m up). Fit
// the surface height to the tapered vessel's cross sections through the
// approach and recovery. The 532 ml in four servings lowers it by 12 mm.
export function potInto(data: Float32Array, i: number, pose: number, elapsed: number, brewed: number, drawn = 1) {
  const transfer = Math.min(drawn, transferred(elapsed));
  const tipped = range(pose, 0.72, 1);
  const angle = tipped * (0.756 + 0.087 * transfer);
  const upright = 1.059 + 0.012 * (brewed - transfer);
  const level = upright + angle * angle * (0.021 - 0.008 * transfer);
  data[i] = Math.cos(angle);
  data[i + 1] = Math.sin(angle);
  data[i + 2] = data[i + 1]! / data[i]!;
  data[i + 3] = level;
}

// First lateral mode of a cylindrical free surface. A change of speed
// excites a damped wave. Once the hand stops the coffee can keep moving.
// Keep the two axes in world space so turning the wrist doesn't rotate it.
export class LiquidMotion {
  private active = false;
  private x = 0;
  private z = 0;
  private vx = 0;
  private vz = 0;
  private sx = 0;
  private sz = 0;
  private dx = 0;
  private dz = 0;
  private drift = 0;

  // The animation is limited at the ceramic rim. Retain the unrestricted
  // first-mode wave and velocity for sound and the overflow threshold.
  get wave() { return Math.hypot(this.sx, this.sz); }
  get waveX() { return this.sx; }
  get waveZ() { return this.sz; }
  get speedX() { return this.vx; }
  get speedZ() { return this.vz; }

  advance(out: Vec, mug: Vec, turn: number, servings: number, dt: number, moving: boolean) {
    const mx = mug[0] - this.x, mz = mug[2] - this.z;
    this.x = mug[0]; this.z = mug[2];
    if (!moving || !this.active || dt > 0.15 || Math.hypot(mx, mz) > 0.36) {
      this.active = moving;
      this.vx = this.vz = this.sx = this.sz = this.dx = this.dz = this.drift = 0;
    } else if (dt > 0) {
      const vx = mx / dt, vz = mz / dt;
      const ax = clamp((vx - this.vx) / dt, -5, 5);
      const az = clamp((vz - this.vz) / dt, -5, 5);
      this.vx = vx; this.vz = vz;
      const k = 1.841 / (0.041 + 0.0015 * servings);
      const omega2 = 9.81 * k * Math.tanh(k * Math.max(0.004, 0.022 * servings));
      const count = Math.ceil(240 * dt), h = dt / count;
      for (let i = 0; i < count; i++) {
        this.dx -= h * (omega2 * (this.sx + ax / 9.81) + 8.3 * this.dx);
        this.dz -= h * (omega2 * (this.sz + az / 9.81) + 8.3 * this.dz);
        this.sx = clamp(this.sx + this.dx * h, -.79, .79);
        this.sz = clamp(this.sz + this.dz * h, -.79, .79);
      }
      const wake = -0.135 * (vx * Math.cos(turn) + vz * Math.sin(turn));
      this.drift += (clamp(wake, -0.144, 0.144) - this.drift) * -Math.expm1(-dt / 0.11);
    }
    const scale = 1 / Math.max(1, Math.hypot(this.sx, this.sz) / 0.35);
    out[0] = (this.sx * Math.cos(turn) + this.sz * Math.sin(turn)) * scale;
    out[1] = this.drift; // sideways advection of the plume, in metres
    out[2] = (this.sz * Math.cos(turn) - this.sx * Math.sin(turn)) * scale;
  }
}

const cabinet = bounds(desk(0, 1.18, 0), [0.83, 0.69, 0.47], deskAngle);
const obstacles = [cabinet, ...blockers.filter((b) => b.size[1] > 1.24)];

// The hand and handle project farther toward a wall than the enamel. Solve
// for the furthest point in that direction before constraining the base.
function envelope(right: number, back: number, pitch: number) {
  return Math.max(0.065 + 0.126 * Math.max(0, back * Math.sin(pitch)),
    0.149 * right + 0.065 * back + 0.038,
    0.115 * right - 0.021 * back + 0.022);
}

function clearance(mug: Vec, elbow: Vec, turn: number, pitch: number, slats: number) {
  const sn = Math.sin(turn), cs = Math.cos(turn);
  for (const b of obstacles) {
    if (mug[1] > b.center[1] + b.size[1] / 2 || mug[1] + 0.16 < b.center[1] - b.size[1] / 2) continue;
    const x = mug[0] - b.center[0], z = mug[2] - b.center[2];
    const c = Math.cos(b.angle), s = Math.sin(b.angle);
    const u = x * c + z * s, v = z * c - x * s;
    const du = b.size[0] / 2 + 0.075 - Math.abs(u), dv = b.size[2] / 2 + 0.075 - Math.abs(v);
    if (du <= 0 || dv <= 0) continue;
    const dx = du < dv ? du * Math.sign(u || 1) : 0;
    const dz = du < dv ? 0 : dv * Math.sign(v || 1);
    mug[0] += dx * c - dz * s;
    mug[2] += dx * s + dz * c;
  }
  const shutter = range(slats, 0.4, 0.93) * 0.155;
  mug[0] = clamp(mug[0], -4 + envelope(-cs, sn, pitch), 4 - shutter - envelope(cs, -sn, pitch));
  mug[2] = clamp(mug[2], -3 + shutter + envelope(-sn, -cs, pitch), 3 - envelope(sn, cs, pitch));
  elbow[0] = clamp(elbow[0], -3.906, 3.906 - shutter);
  elbow[2] = clamp(elbow[2], -2.906 + shutter, 2.906);
}

const idle: Vec = [0, 0, 0];
type Carried = { elbow: Vec; mug: Vec; turn: number; reach: number; lag: Vec };

export function carry(pose: Pose, s: Flat, grip: number, tip: number, chairTime: number, lower: number, still: boolean, inertia = idle) {
  const out: Carried = { elbow: [0, 0, 0], mug: [0, 0, 0], lag: [0, 0, 0], turn: 0, reach: 0 };
  return carryInto(out, pose, s, grip, tip, chairTime, lower, still, inertia);
}

export function carryInto(
  out: Carried,
  pose: Pose,
  s: Flat,
  grip: number,
  tip: number,
  chairTime: number,
  lower: number,
  still: boolean,
  inertia = idle,
  servings = s.sips,
  slats = s.blinds,
) {
  const at = s.cup === 'hand' ? s.ring : s.cup;
  const rest = at === 'counter' ? -Math.PI / 2 : at === 'desk' ? deskAngle : 0;
  // Get the fingers onto the handle first. Reverse this trajectory on release.
  const lift = range(grip, 0.32, 1);
  const reach = range(grip, 0, 0.31);
  const { lag, elbow, mug } = out;
  const strength = still ? 0 : (1 - tip) * lift;
  for (let i = 0; i < 3; i++) lag[i] = inertia[i]! * strength;
  const sway = still ? 0 : (1 - tip) * 0.0042 * Math.sin(s.time * 1.94);
  const lap = range(chairTime, 0.32, 1.08);
  // The head can turn independently of a mug resting in the lap. Bring
  // the cup round to the mouth only for the last part of the sip.
  const delta = pose.yaw - deskAngle;
  const twist = Math.atan2(Math.sin(delta), Math.cos(delta));
  const heading = pose.yaw - lap * (1 - tip) * (twist - .28 * clamp(twist, -1.1, 1.1));
  const sn = Math.sin(heading), cs = Math.cos(heading);
  elbow[0] = pose.eye[0] + .316 * cs - .071 * sn;
  elbow[1] = pose.eye[1] - .427;
  elbow[2] = pose.eye[2] + .071 * cs + .316 * sn;
  const pitch = sipAngle(tip, servings);
  const forward = .465 - .337 * lap - lag[2];
  const right = .142 - .13 * tip - .098 * lap * (1 - tip) + sway + lag[0];
  const up = mix(-.24, .752 - pose.eye[1], lap) + sway + lag[1] - .391 * lower;
  const gaze = clamp(pose.pitch, -.66, .52) * (1 - lap);
  const mouth = clamp(pose.pitch, -0.34, 0.37);
  const lip = 0.126 * Math.sin(pitch) + 0.048 * Math.cos(pitch);
  const rim = 0.126 * Math.cos(pitch) - 0.048 * Math.sin(pitch);
  // Kneeling at the bay puts the regular grip below the board and among
  // the paws. Tuck the hot cup back at the chest while the free hand
  // reaches forward. Sipping still brings the near rim to the mouth.
  const cradle = (1 - range(pose.eye[1], .974, 1.34)) * (1 - range(pose.eye[2], -2.153, -1.823)) *
    (1 - range(Math.abs(pose.eye[0] + .17), .56, .87));
  const distance = mix(mix(forward * Math.cos(gaze) - up * Math.sin(gaze), .164, cradle),
    0.105 * Math.cos(mouth) + 0.083 * Math.sin(mouth) + lip, tip);
  const height = mix(mix(forward * Math.sin(gaze) + up * Math.cos(gaze), -.329, cradle),
    0.105 * Math.sin(mouth) - 0.083 * Math.cos(mouth) - rim, tip);
  const start = locations[at];
  mug[0] = mix(start[0], pose.eye[0] + distance * sn + right * cs, lift);
  mug[1] = mix(start[1], pose.eye[1] + height, lift) + 0.119 * Math.sin(Math.PI * lift);
  mug[2] = mix(start[2], pose.eye[2] - distance * cs + right * sn, lift);
  if (!lower && lift > 0) {
    // Reserve room for the foot of the cup. Lift *before* crossing an edge
    // so a sharp turn at low eye height never punches through the surface.
    const [mx, , mz] = mug;
    if (mx < -3.07 && mz > -.89 && mz < 1.32) {
      const top = .943 + .012 * lift;
      mug[1] = Math.max(mug[1], top - Math.max(0, mx + 3.18) * 1.87);
    }
    if (mx < -1.26 && mz > 1.364) {
      const edge = Math.max(0, mx + 1.4, 1.464 - mz);
      const pillow = range(-mx, 3.09, 3.26);
      const chest = Math.exp(-((mx + 2.87) ** 2 * 2.19 + (mz - 2.036) ** 2 * 8.3));
      const knee = Math.exp(-((mx + 2.047) ** 2 * 5.8 + (mz - 2.112) ** 2 * 12.8));
      mug[1] = Math.max(mug[1], .773 + .058 * pillow + .168 * chest + .135 * knee - edge * 1.44);
    }
    const x = mug[0] - origin[0], z = mug[2] - origin[2];
    const u = x * Math.cos(deskAngle) + z * Math.sin(deskAngle);
    const v = z * Math.cos(deskAngle) - x * Math.sin(deskAngle);
    if (u > -1.28 && u < 1.52 && Math.abs(v) < .658)
      mug[1] = Math.max(mug[1], .803 + .028 * lift - Math.max(0, Math.abs(v) - .568) * 1.45);
    if (mz < -2.467) mug[1] = Math.max(mug[1], .573 + .021 * lift);
  }
  const angle = heading + 0.092 + lag[0] * 1.8 - rest;
  out.turn = rest + Math.atan2(Math.sin(angle), Math.cos(angle)) * lift;
  if (lift > 0) {
    clearance(mug, elbow, out.turn, pitch, slats);
    if (mug[2] < -2.27 && mug[1] < .91) {
      // Include the knuckles on the handle. On pickup from the sill the
      // grip clears the board before it crosses in front of the animal.
      const pad = range(mug[0], -.659, -.547) * (1 - range(mug[0], .24, .45)) *
        (1 - range(mug[1], .806, .91));
      const near = -2.529 + envelope(-Math.sin(out.turn), -Math.cos(out.turn), pitch);
      mug[2] += pad * Math.max(0, near - mug[2]);
    }
  }
  out.reach = clamp(reach);
  return out;
}

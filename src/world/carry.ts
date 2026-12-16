import {
  clamp,
  deskAngle,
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
  const sn = Math.sin(pose.yaw), cs = Math.cos(pose.yaw);
  elbow[0] = pose.eye[0] + 0.337 * cs - 0.04 * sn;
  elbow[1] = pose.eye[1] - 0.44;
  elbow[2] = pose.eye[2] + 0.04 * cs + 0.337 * sn;
  const lap = range(chairTime, 0.32, 1.08);
  const forward = 0.489 - 0.248 * tip - 0.229 * lap - lag[2];
  const right = 0.142 - 0.13 * tip + sway + lag[0];
  const up = -0.221 + 0.039 * tip + sway + lag[1] - 0.47 * lap - 0.46 * lower;
  const distance = forward * Math.cos(pose.pitch) - up * Math.sin(pose.pitch);
  const height = forward * Math.sin(pose.pitch) + up * Math.cos(pose.pitch);
  const start = locations[at];
  mug[0] = mix(start[0], pose.eye[0] + distance * sn + right * cs, lift);
  mug[1] = mix(start[1], pose.eye[1] + height, lift) + 0.119 * Math.sin(Math.PI * lift);
  mug[2] = mix(start[2], pose.eye[2] - distance * cs + right * sn, lift);
  if (!lower && chairTime < 0.32) {
    // Avoid burying the mug in the counter or the desk while looking down.
    if (mug[0] < -3.18 && mug[2] > -0.89 && mug[2] < 1.32) mug[1] = Math.max(0.943, mug[1]);
    const x = mug[0] - origin[0], z = mug[2] - origin[2];
    const u = x * Math.cos(deskAngle) + z * Math.sin(deskAngle);
    const v = z * Math.cos(deskAngle) - x * Math.sin(deskAngle);
    if (u > -1.19 && u < 1.46 && Math.abs(v) < 0.52) mug[1] = Math.max(0.803, mug[1]);
  }
  const angle = pose.yaw + 0.092 + lag[0] * 1.8 - rest;
  out.turn = rest + Math.atan2(Math.sin(angle), Math.cos(angle)) * lift;
  out.reach = clamp(reach);
  return out;
}

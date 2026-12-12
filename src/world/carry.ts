import {
  add,
  clamp,
  cross,
  deskAngle,
  forward,
  lerp,
  range,
  rotate,
  scale,
  sub,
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
    if (!active) return (this.lag = [0, 0, 0]);
    if (dt <= 0) return this.lag;
    const move = rotate(sub(from.eye, pose.eye), -pose.yaw);
    const tau = 0.085,
      drive = -Math.expm1(-dt / tau);
    const step = (lag: number, change: number, cap: number) =>
      clamp(lag * (1 - drive) + (change * drive * tau) / dt, -cap, cap);
    this.lag = [
      step(this.lag[0], 0.113 * move[0] + 0.127 * Math.sin(from.yaw - pose.yaw), 0.033),
      step(this.lag[1], 0.74 * move[1] + 0.117 * (from.pitch - pose.pitch), 0.026),
      step(this.lag[2], 0.109 * move[2], 0.021),
    ];
    return this.lag;
  }
}

export function carry(
  pose: Pose,
  s: Flat,
  grip: number,
  tip: number,
  chairTime: number,
  lower: number,
  still: boolean,
  inertia: Vec = [0, 0, 0],
) {
  const at = s.cup === 'hand' ? s.ring : s.cup;
  const rest = at === 'counter' ? -Math.PI / 2 : at === 'desk' ? deskAngle : 0;
  // Get the fingers onto the handle first. Reverse this trajectory on release.
  const lift = range(grip, 0.32, 1);
  const reach = range(grip, 0, 0.31);
  const lag = scale(inertia, still ? 0 : (1 - tip) * lift);
  const sway = still ? 0 : (1 - tip) * 0.0042 * Math.sin(s.time * 1.94);
  const look = forward(pose),
    right = rotate([1, 0, 0], pose.yaw),
    up = cross(right, look);
  const elbow = add(pose.eye, rotate([0.337, -0.44, 0.04], pose.yaw));
  const lap = range(chairTime, 0.32, 1.08);
  const held = add(
    pose.eye,
    add(
      scale(look, 0.489 - 0.248 * tip - 0.229 * lap - lag[2]),
      add(
        scale(right, 0.142 - 0.13 * tip + sway + lag[0]),
        scale(up, -0.221 + 0.039 * tip + sway + lag[1] - 0.47 * lap - 0.46 * lower),
      ),
    ),
  );
  const mug = lerp(locations[at], held, lift);
  mug[1] += 0.119 * Math.sin(Math.PI * lift);
  const local = rotate(sub(mug, origin), -deskAngle);
  if (!lower && chairTime < 0.32) {
    // Avoid burying the mug in the counter or the desk while looking down.
    if (mug[0] < -3.18 && mug[2] > -0.89 && mug[2] < 1.32) mug[1] = Math.max(0.943, mug[1]);
    if (local[0] > -1.19 && local[0] < 1.46 && Math.abs(local[2]) < 0.52) mug[1] = Math.max(0.803, mug[1]);
  }
  const angle = pose.yaw + 0.092 + lag[0] * 1.8 - rest;
  const turn = rest + Math.atan2(Math.sin(angle), Math.cos(angle)) * lift;
  return { elbow, mug, turn, reach: clamp(reach), lag };
}

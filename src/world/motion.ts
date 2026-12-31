import { clamp, collide, type Pose, type Vec } from './space';

export interface Movement {
  strafe: number;
  forward: number;
  turn: number;
  tilt: number;
  hurry: boolean;
}
export type Footfall = (at: Vec, side: number, speed: number) => void;

// Keep travel and interaction times in step through a frame as slow as
// 8 Hz. Cap a long stall at 15 collision substeps (31 cm at full speed).
export const maxWalkDelta = .125;

// Place the sole a little ahead of the pelvis. The lead contracts for short
// steps. Use the actual travel direction, including sideways and reverse.
export function plant(eye: Vec, yaw: number, side: number, vx: number, vz: number): Vec {
  const lead = Math.min(0.116, 0.225 / (Math.hypot(vx, vz) || 1));
  return [
    clamp(eye[0] + side * 0.106 * Math.cos(yaw) + vx * lead, -3.88, 3.88),
    0.025,
    clamp(eye[2] + side * 0.106 * Math.sin(yaw) + vz * lead, -2.91, 2.91),
  ];
}

// Integrate the velocity curve, not just its end sample. A key held for the
// same time should cover the same distance at 30, 60 and 144 frames/s.
export class WalkMotion {
  private vx = 0;
  private vz = 0;
  private yaw = 0;
  private pitch = 0;
  private turn = 0;
  private tilt = 0;
  private stride = 0;
  private lift = 0;
  private sway = 0;
  private foot = -1;
  private contact = false;

  // One phase for the visible legs, camera suspension and impact sample.
  // The floor crossing is at .24 of the distance interval.
  get stepPhase() {
    return this.stride < .24 ? this.stride + .76 : this.stride - .24;
  }
  get support() {
    return this.contact ? this.foot : -this.foot;
  }

  reset() {
    this.vx = this.vz = this.yaw = this.pitch = this.turn = this.tilt = 0;
    this.stride = this.lift = this.sway = 0;
    this.foot = -1;
    this.contact = false;
  }

  look(yaw: number, pitch: number) {
    this.yaw += yaw;
    this.pitch += pitch;
  }

  // Keep the pelvis on the collision path. The head shifts toward each
  // supporting foot and the eyes counter-rotate toward a stable fixation.
  eyes(pose: Pose): Pose {
    if (!this.lift && !this.sway) return pose;
    const [x, y, z] = pose.eye;
    return {
      eye: [x + this.sway * Math.cos(pose.yaw), y, z + this.sway * Math.sin(pose.yaw)],
      pitch: pose.pitch - 0.205 * this.lift,
      yaw: pose.yaw - 0.179 * this.sway,
    };
  }

  advance(
    pose: Pose,
    input: Movement,
    seconds: number,
    walk: boolean,
    reduced: boolean,
    step: Footfall,
  ): Pose {
    if (seconds <= 0) return pose;
    const { strafe, forward, turn, tilt, hurry } = input;
    const magnitude = Math.hypot(strafe, forward);
    if (
      !magnitude &&
      !turn &&
      !tilt &&
      !this.lift &&
      !this.sway &&
      Math.abs(this.vx) +
        Math.abs(this.vz) +
        Math.abs(this.turn) +
        Math.abs(this.tilt) +
        Math.abs(this.yaw) +
        Math.abs(this.pitch) <
        1e-8 &&
      (!walk || Math.abs(pose.eye[1] - 1.52) < 1e-6)
    )
      return pose;
    const speed = (hurry ? 2.45 : 1.55) / Math.max(1, magnitude);
    const length = Math.min(maxWalkDelta, seconds);
    const count = Math.ceil(length * 120);
    const dt = length / count;
    const tau = magnitude ? 0.085 : 0.052;
    const drive = -Math.expm1(-dt / tau);
    const steering = -Math.expm1(-dt / 0.068);
    const pointer = reduced ? 1 : -Math.expm1(-dt / 0.014);
    let { eye, yaw, pitch } = pose;
    const ground = eye[1] - this.lift;
    for (let i = 0; i < count; i++) {
      // Pointer motion is a distance, arrow motion is a speed. The residual
      // is spent once, even when several events arrive in one video frame.
      const dtTurn = (turn * 1.72 - this.turn) * steering;
      const dtTilt = (tilt * 1.38 - this.tilt) * steering;
      yaw += this.yaw * pointer + turn * 1.72 * dt - dtTurn * 0.068;
      pitch = clamp(pitch + this.pitch * pointer + tilt * 1.38 * dt - dtTilt * 0.068, -1.42, 1.38);
      this.turn += dtTurn;
      this.tilt += dtTilt;
      this.yaw *= 1 - pointer;
      this.pitch *= 1 - pointer;
      if (!walk) continue;
      const sin = Math.sin(yaw),
        cos = Math.cos(yaw);
      const tx = speed * (strafe * cos + forward * sin);
      const tz = speed * (strafe * sin - forward * cos);
      const ax = (tx - this.vx) * drive,
        az = (tz - this.vz) * drive;
      this.vx += ax;
      this.vz += az;
      const dx = tx * dt - ax * tau,
        dz = tz * dt - az * tau;
      if (Math.abs(dx) + Math.abs(dz) < 1e-8 && !this.lift && !this.sway && Math.abs(ground - 1.52) < 1e-6) continue;
      const next = collide([eye[0] + dx, eye[1], eye[2] + dz]);
      const x = next[0] - eye[0],
        z = next[2] - eye[2];
      // Discard the blocked velocity without losing the tangent along a wall.
      const nx = x - dx,
        nz = z - dz;
      const blocked = nx * nx + nz * nz;
      if (blocked > 1e-12) {
        const into = Math.min(0, (this.vx * nx + this.vz * nz) / blocked);
        this.vx -= nx * into;
        this.vz -= nz * into;
      }
      const travelled = Math.hypot(x, z);
      const velocity = travelled / dt;
      const pace = Math.min(1.3, velocity / 1.55);
      this.stride += travelled / (hurry ? 0.89 : 0.73);
      if (this.stride >= 1) {
        this.stride %= 1;
        this.foot = -this.foot;
        this.contact = false;
      }
      if (!this.contact && this.stride >= 0.24 && travelled > 0) {
        this.contact = true;
        step(plant(next, yaw, this.foot, x / dt, z / dt), this.foot, velocity);
      }
      // One low point per step at double support, one lateral cycle per
      // stride. Phase lead anticipates the inertial response of the neck.
      const phase = (this.stride - 0.24) * Math.PI;
      const lift = -0.013 * pace * (Math.cos(2 * phase + 0.30) + 0.11 * Math.cos(4 * phase + 0.51));
      const sway = this.foot * 0.0145 * pace * Math.sin(phase + 0.29);
      const follow = reduced ? 1 : -Math.expm1(-dt / 0.034);
      this.lift += ((reduced ? 0 : lift) - this.lift) * follow;
      this.sway += ((reduced ? 0 : sway) - this.sway) * follow;
      if (Math.abs(this.lift) < 1e-6) this.lift = 0;
      if (Math.abs(this.sway) < 1e-6) this.sway = 0;
      // Standing up from the chair starts a little above walking height.
      next[1] = 1.52 + (ground - 1.52) * Math.exp(-((i + 1) * dt) / 0.24) + this.lift;
      eye = next;
    }
    return { eye, yaw, pitch };
  }
}

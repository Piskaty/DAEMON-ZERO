import { clamp, collide, type Pose } from './space';

export interface Movement {
  strafe: number;
  forward: number;
  turn: number;
  tilt: number;
  hurry: boolean;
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
  private contact = false;

  reset() {
    this.vx = this.vz = this.yaw = this.pitch = this.turn = this.tilt = 0;
    this.stride = this.lift = 0;
    this.contact = false;
  }

  look(yaw: number, pitch: number) {
    this.yaw += yaw;
    this.pitch += pitch;
  }

  advance(
    pose: Pose,
    input: Movement,
    seconds: number,
    walk: boolean,
    reduced: boolean,
    step: () => void,
  ): Pose {
    if (seconds <= 0) return pose;
    const { strafe, forward, turn, tilt, hurry } = input;
    const magnitude = Math.hypot(strafe, forward);
    if (
      !magnitude &&
      !turn &&
      !tilt &&
      !this.lift &&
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
    const length = Math.min(0.08, seconds);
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
      if (Math.abs(dx) + Math.abs(dz) < 1e-8 && !this.lift && Math.abs(ground - 1.52) < 1e-6) continue;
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
      const pace = Math.min(1, travelled / (dt * 1.55));
      this.stride += travelled / (hurry ? 0.89 : 0.73);
      if (this.stride >= 1) {
        this.stride %= 1;
        this.contact = false;
      }
      if (!this.contact && this.stride >= 0.24 && travelled > 0) {
        this.contact = true;
        step();
      }
      const lift = reduced ? 0 : 0.009 * pace * Math.sin(this.stride * Math.PI * 2);
      this.lift += (lift - this.lift) * -Math.expm1(-dt / 0.045);
      if (Math.abs(this.lift) < 1e-6) this.lift = 0;
      // Standing up from the chair starts a little above walking height.
      next[1] = 1.52 + (ground - 1.52) * Math.exp(-((i + 1) * dt) / 0.24) + this.lift;
      eye = next;
    }
    return { eye, yaw, pitch };
  }
}

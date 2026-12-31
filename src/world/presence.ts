import { clamp, range, type Pose } from './space';

// The pelvis and aim remain the controller's responsibility. The neck absorbs
// a fraction of each change in velocity. Integrate the critically damped
// response exactly so a stop never produces an extra kick at low frame rates.
class Neck {
  private last = 0;
  private velocity = 0;
  shift = 0;

  reset() {
    this.last = this.velocity = this.shift = 0;
  }

  advance(speed: number, dt: number) {
    const omega = 19;
    this.velocity -= .213 * (speed - this.last);
    this.last = speed;
    const impulse = this.velocity + omega * this.shift;
    const decay = Math.exp(-omega * dt);
    this.shift = (this.shift + impulse * dt) * decay;
    this.velocity = (this.velocity - omega * impulse * dt) * decay;
    return this.shift;
  }
}

// Use one respiratory clock for chest excursion and close Foley. Quiet
// balance moves the eye by millimetres. Gaze counter-rotates a little more
// when sitting close to a subject. No drift enters collision or mouse input.
export class Presence {
  private x = new Neck();
  private z = new Neck();
  private y = new Neck();
  private turn = new Neck();
  private previous?: Pose;
  private time = 0;
  private phase = .56;
  get exhale() { return range(this.phase, .37, .54) * (1 - range(this.phase, .64, .89)); }
  private settled = 0;
  effort = 0;
  cycle = 4.7;
  inhale = false;

  reset() {
    this.previous = undefined;
    this.phase = .56;
    this.cycle = 4.7;
    this.time = this.effort = this.settled = 0;
    this.inhale = false;
    this.x.reset();
    this.z.reset();
    this.y.reset();
    this.turn.reset();
  }

  advance(pose: Pose, dt: number, state: 'stand' | 'rest' | 'steady', reduced: boolean): Pose {
    this.inhale = false;
    const prior = this.previous;
    this.previous = pose;
    if (dt <= 0 || !prior || dt > .18 || state === 'steady') {
      this.x.reset();
      this.z.reset();
      this.y.reset();
      this.turn.reset();
      this.settled = 0;
      return pose;
    }
    const dx = (pose.eye[0] - prior.eye[0]) / dt, dz = (pose.eye[2] - prior.eye[2]) / dt;
    const speed = Math.hypot(dx, dz);
    const rest = state === 'rest';
    const load = rest ? 0 : range(speed, 0, 2.4);
    this.effort += (load - this.effort) * (1 - Math.exp(-dt * (load > this.effort ? .89 : .29)));
    this.time += dt;
    const t = this.time;
    this.phase += dt / this.cycle;
    if (this.phase >= 1) {
      this.phase -= 1;
      this.cycle = 4.68 - 1.79 * this.effort + .31 * Math.sin(.427 * t) + .19 * Math.sin(1.37 * t);
      this.inhale = true;
    }
    if (reduced) {
      this.x.reset();
      this.z.reset();
      this.y.reset();
      this.turn.reset();
      this.settled = 0;
      return pose;
    }
    const cos = Math.cos(pose.yaw), sin = Math.sin(pose.yaw);
    const inertialX = this.x.advance(clamp(dx, -2.6, 2.6), dt);
    const inertialZ = this.z.advance(clamp(dz, -2.6, 2.6), dt);
    // Let the vestibular response absorb the heel strike and the shift
    // of the eyes around the neck. Neither term delays a change in aim.
    const dy = (pose.eye[1] - prior.eye[1]) / dt;
    const yaw = pose.yaw - prior.yaw;
    const angular = clamp(Math.atan2(Math.sin(yaw), Math.cos(yaw)) / dt, -4, 4);
    const pivot = this.turn.advance(.112 * angular, dt);
    const vertical = this.y.advance(clamp(dy, -1.6, 1.6), dt);
    const chest = range(this.phase, 0, .38) - range(this.phase, .39, .923) - .42;
    this.settled += (1 - this.settled) * (1 - Math.exp(-dt * 5.2));
    const weight = this.settled * (rest ? .45 : 1 - .67 * load);
    const lateral = weight * (.00165 * Math.sin(.97 * t) + .00049 * Math.sin(2.24 * t + .53)) + pivot;
    const reach = weight * (.00132 * Math.sin(1.29 * t + .76) + .00175 * chest);
    const lift = weight * (.00318 * chest + .00033 * Math.sin(.62 * t)) + vertical;
    const tracking = rest ? 1.28 : .34;
    // Keep voluntary changes in aim one-to-one with the controls.
    return {
      eye: [
        pose.eye[0] + lateral * cos + reach * sin + inertialX,
        pose.eye[1] + lift,
        pose.eye[2] + lateral * sin - reach * cos + inertialZ,
      ],
      yaw: pose.yaw - tracking * lateral - .191 * (inertialX * cos + inertialZ * sin),
      pitch: pose.pitch - tracking * lift - .251 * (inertialX * sin - inertialZ * cos),
    };
  }
}

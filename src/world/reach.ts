import { carafePose, coffeeTiming, pourJet, transferred } from './carry';
import { WalkRoute } from './route';
import { clamp, desk, deskAngle, range, tween, type Pose } from './space';
import { type Flat, type Place } from './state';

export type Landing = Exclude<Place, 'hand'>;
type ReachTarget = Landing | 'basin';

// The use ray is long enough to find a small handle. It is not the reach of
// an arm. Step in first and yield to directional input up to finger contact.
export class Reach {
  readonly route?: WalkRoute;
  readonly duration: number;
  readonly target: Pose;
  progress = 0;
  private elapsed = 0;

  constructor(readonly from: Pose, readonly at: ReachTarget, resting: boolean) {
    const target = this.target = stance(at, resting);
    if (!resting) this.route = new WalkRoute(from, target);
    const { eye: [x, y, z] } = from;
    const distance = this.route?.length ?? Math.hypot(x - target.eye[0], z - target.eye[2]);
    const arc = from.yaw - target.yaw;
    const turn = Math.abs(Math.atan2(Math.sin(arc), Math.cos(arc)));
    this.duration = Math.max(.19, distance / 1.53, Math.abs(y - target.eye[1]) * 1.19, turn * .47,
      Math.abs(target.pitch - from.pitch) * .51);
    if (distance + Math.abs(y - target.eye[1]) < .061 && turn < .3) this.duration = 0;
  }

  advance(dt: number, current?: Pose) {
    const last = tween(this.from, this.target, this.progress);
    this.elapsed += dt;
    this.progress = this.duration ? range(this.elapsed, 0, this.duration) : 1;
    const pose = tween(this.from, this.target, this.progress);
    this.route?.place(pose, this.progress);
    if (current) {
      pose.yaw += current.yaw - last.yaw;
      pose.pitch = clamp(pose.pitch + current.pitch - last.pitch, -1.42, 1.38);
    }
    return pose;
  }
}

// Shift the right shoulder toward the handle. When seated twist from the
// waist instead of trying to walk through the chair or the window ledge.
export function stance(at: ReachTarget, resting: boolean): Pose {
  if (at === 'counter') return { eye: [-2.896, 1.458, .475], yaw: -1.386, pitch: -.525 };
  if (at === 'basin') return { eye: [-2.917, 1.472, -.21], yaw: -1.321, pitch: -.671 };
  if (at === 'desk') return resting
    ? { eye: desk(-.349, 1.173, .705), yaw: deskAngle - .795, pitch: -.435 }
    : { eye: desk(-.788, 1.312, .695), yaw: deskAngle + .105, pitch: -.64 };
  return resting
    ? { eye: [-.522, .936, -2.296], yaw: -.401, pitch: -.482 }
    : { eye: [-.677, 1.141, -2.388], yaw: .034, pitch: -.764 };
}

// Keep acquisition, flow and contact in simulation time. A quick turn to
// leave reverses the lift over the same track and keeps the amount already
// drawn. No queued clink, phantom serving or arm left at the machine.
export class PourMotion {
  private started = -Infinity;
  private previous = -300;
  private cancelled = Infinity;
  private seatTime = 0;
  private freeTime = 0;
  private back = 0;
  private last = 0;
  private hit = false;
  active = false;

  matches(time: number) {
    return this.started === time;
  }

  begin(time: number, previous: number, instant = false) {
    this.started = time;
    this.previous = previous;
    this.active = !instant;
    this.cancelled = Infinity;
    this.last = 0;
    this.hit = false;
  }

  cancel(s: Flat) {
    if (!this.active || this.cancelled !== Infinity) return false;
    const elapsed = s.time - this.started;
    this.cancelled = s.time;
    this.back = carafePose(elapsed);
    this.seatTime = Math.max(0, this.back - .13) * .5;
    this.freeTime = this.seatTime + .282 * Math.min(1, this.back / .13);
    const volume = transferred(elapsed);
    if (volume < .01) {
      s.sips = s.shortfall = 0;
      s.poured = this.previous;
    } else {
      s.drawn = volume;
      s.sips = Math.ceil(volume * 4);
      s.shortfall = s.sips - volume * 4;
    }
    return true;
  }

  pose(time: number) {
    if (!this.active) return 0;
    if (this.cancelled === Infinity) return carafePose(time - this.started);
    const t = time - this.cancelled;
    // Ease onto the hotplate and leave a brief interval for the hand only.
    if (t <= 0) return this.back;
    if (t >= this.freeTime) return 0;
    if (t < this.seatTime) return this.back - 2 * t;
    return Math.min(.13, this.back) * (this.freeTime - t) / (this.freeTime - this.seatTime);
  }

  // The foot can move immediately. Keep some weight on it until the
  // pot is on the plate and the hand is free to follow the body.
  mobility(time: number) {
    if (this.cancelled === Infinity || !this.active) return 1;
    return .108 + .892 * range(time - this.cancelled, this.seatTime - .092, this.seatTime + .144);
  }

  stream(time: number) {
    if (!this.active) return 0;
    const elapsed = time - this.started;
    if (elapsed < coffeeTiming.start || elapsed >= coffeeTiming.last) return 0;
    if (this.cancelled === Infinity) return elapsed - coffeeTiming.start;
    // Detach the trailing end even when the wrist turns back early.
    if (this.cancelled - this.started < coffeeTiming.start + .033) return 0;
    const age = time - this.cancelled;
    return age < coffeeTiming.first - coffeeTiming.start ? pourJet.span + age : 0;
  }

  advance(time: number, sound: (cue: 'lift' | 'pour' | 'pot') => void) {
    if (!this.active) return;
    const elapsed = time - this.started;
    const { grab, first, seat, release } = coffeeTiming;
    if (this.cancelled === Infinity) {
      if (this.last < grab - .093 && elapsed >= grab - .093) sound('lift');
      if (this.last < first && elapsed >= first) sound('pour');
    }
    const returning = time - this.cancelled;
    if (!this.hit && (this.cancelled === Infinity ? elapsed >= seat - .009 : returning >= this.seatTime - .009)) {
      if (this.cancelled === Infinity || this.back > .13) sound('pot');
      this.hit = true;
    }
    this.last = elapsed;
    if (this.cancelled === Infinity ? elapsed >= release : returning >= this.freeTime) this.active = false;
  }
}

export function visibleServings(s: Flat, drink: number) {
  return clamp(s.sips + drink - s.shortfall, 0, 4);
}

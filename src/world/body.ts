import { floorAt } from './acoustics';
import { offset } from './frameUniforms';
import { clamp, collide, deskAngle, mix, origin, range, type Pose, type Vec, type Vec4 } from './space';

const arc = (delta: number) => Math.atan2(Math.sin(delta), Math.cos(delta));
export function floorHeight(at: Vec) {
  const surface = floorAt(at);
  return surface === 'wood' ? .001 : surface === 'rug' ? .016 : .021;
}

// Sole transforms are in apartment coordinates. A planted foot must not
// drift with the viewpoint or with a change of heading between two steps.
class Sole {
  readonly point: Vec4 = [0, 0, 0, 0];
  private anchor: Vec4 = [0, 0, 0, 0];
  private target: Vec = [0, 0, 0];
  private stepping = 0;
  constructor(private side: number) {}

  plant(at: Vec, yaw: number) {
    this.stepping = 0;
    const p = this.anchor, foot = this.point;
    p[0] = foot[0] = at[0];
    p[1] = foot[1] = floorHeight(at);
    p[2] = foot[2] = at[2];
    p[3] = foot[3] = yaw + this.side * .103;
  }

  swing(x: number, z: number, yaw: number, progress: number, lift: number) {
    this.stepping = 0;
    const p = this.anchor, foot = this.point, target = this.target;
    target[0] = x + this.side * .106 * Math.cos(yaw);
    target[2] = z + this.side * .106 * Math.sin(yaw);
    const end = collide(target);
    const u = range(progress, .105, 1);
    const bow = Math.sin(Math.PI * u);
    foot[0] = mix(p[0], end[0], u) + this.side * .021 * Math.cos(yaw) * bow;
    foot[1] = mix(p[1], floorHeight(end), u) + lift * bow;
    foot[2] = mix(p[2], end[2], u) + this.side * .021 * Math.sin(yaw) * bow;
    foot[3] = p[3] + arc(yaw + this.side * .103 - p[3]) * u;
  }

  // On braking or turning in place, gather the trailing foot first.
  // Keep the other planted until weight can be transferred onto it.
  rest(x: number, z: number, yaw: number, dt: number, snap: boolean) {
    const foot = this.point, p = this.anchor, target = this.target;
    const toe = .039 + this.side * .023;
    target[0] = x + this.side * .113 * Math.cos(yaw) + toe * Math.sin(yaw);
    target[2] = z + this.side * .113 * Math.sin(yaw) - toe * Math.cos(yaw);
    if (snap) {
      this.plant(collide(target), yaw);
      return false;
    }
    if (!this.stepping) {
      if (Math.hypot(target[0] - foot[0], target[2] - foot[2]) < .16 &&
          Math.abs(arc(yaw + this.side * .103 - foot[3])) < .49 &&
          Math.abs(foot[1] - floorHeight(target)) < .003) return false;
      p[0] = foot[0]; p[1] = foot[1]; p[2] = foot[2]; p[3] = foot[3];
    }
    this.stepping += dt;
    const end = collide(target), u = range(this.stepping, 0, .224);
    foot[0] = mix(p[0], end[0], u);
    foot[2] = mix(p[2], end[2], u);
    foot[1] = mix(p[1], floorHeight(end), u) + .037 * Math.sin(Math.PI * u);
    foot[3] = p[3] + arc(yaw + this.side * .103 - p[3]) * u;
    if (u === 1) this.plant(end, yaw);
    return u < 1;
  }

  chair(blend: number, x: number, z: number, yaw: number) {
    const foot = this.point;
    const depth = mix(.173, .447 - .047 * this.side, blend);
    const width = this.side * mix(.109, .17, blend);
    foot[0] = x + depth * Math.sin(yaw) + width * Math.cos(yaw);
    foot[1] = .016 + .017 * Math.sin(Math.PI * blend);
    foot[2] = z - depth * Math.cos(yaw) + width * Math.sin(yaw);
    foot[3] += arc(yaw + this.side * .181 - foot[3]) * blend;
  }
}

export class Body {
  readonly base: Vec4 = [0, 0, 0, 0];
  readonly gait: Vec4 = [0, 0, 0, 0];
  private leftFoot = new Sole(-1);
  private rightFoot = new Sole(1);
  readonly left = this.leftFoot.point;
  readonly right = this.rightFoot.point;
  private previous?: Pose;
  private seating = false;
  private trailing = -1;
  private travelling = 0;

  plant(at: Vec, side: number) {
    (side < 0 ? this.leftFoot : this.rightFoot).plant(collide(at), this.base[3]);
    this.trailing = -side;
  }

  advance(pose: Pose, dt: number, chairTime: number, phase: number, support: number, reduced: boolean,
          carafe = 0) {
    const { eye: [x, y, z], yaw } = pose;
    const last = this.previous;
    this.previous = pose;
    const dx = last ? x - last.eye[0] : 0, dz = last ? z - last.eye[2] : 0;
    const moved = Math.hypot(dx, dz);
    const snap = !last || moved > .46 || dt > .18;
    const speed = dt > 0 && !snap ? Math.min(3, moved / dt) : 0;
    const chair = range(chairTime, .406, 1.023);
    const hip = this.base, shoulder = this.gait;
    let heading = snap ? yaw : hip[3];
    const turn = arc(yaw - heading);
    const loose = .374 * (1 - range(speed, .02, .87));
    const free = turn - clamp(turn, -loose, loose);
    heading += free * (reduced ? 1 : -Math.expm1(-dt * 9));
    heading += arc(deskAngle - heading) * chair;
    const sin = Math.sin(heading), cos = Math.cos(heading);
    const seatedX = origin[0] - .936 * Math.sin(deskAngle);
    const seatedZ = origin[2] + .936 * Math.cos(deskAngle);
    const crouch = 1 - range(y, .82, 1.48);
    const depth = .175 + .059 * crouch;
    const sway = !reduced && speed > .1 ? .014 * support * Math.sin(Math.PI * phase) : 0;
    hip[0] = mix(x - depth * sin + sway * cos, seatedX, chair);
    const standing = .897 - .047 * range(speed, .18, 1.29);
    hip[1] = mix(Math.max(.289, y - 1.52 + standing + .089 * crouch), .557, chair);
    hip[2] = mix(z + depth * cos + sway * sin, seatedZ, chair);
    hip[3] = heading;

    // The pelvis follows the legs. The shoulders can still twist to the
    // handle while seated, or brace against a turn during the pour.
    const upper = carafe ? -Math.PI / 2 : heading + clamp(arc(yaw - heading), -1.32, 1.32) * .79;
    const reach = carafe ? mix(.066, -.061, range(carafe, .14, .67)) : -.068;
    shoulder[0] = x + .194 * Math.cos(upper) + reach * Math.sin(upper);
    shoulder[1] = y - .177;
    shoulder[2] = z + .194 * Math.sin(upper) - reach * Math.cos(upper);
    shoulder[3] = 0;
    const seat = range(chairTime, .476, .903);
    if (seat > 0) {
      shoulder[3] = 3 + seat;
      this.leftFoot.chair(seat, hip[0], hip[2], heading);
      this.rightFoot.chair(seat, hip[0], hip[2], heading);
      this.seating = true;
      return;
    }

    // Extrapolate the next heel strike from the current velocity. The
    // landing itself is set by the collision-tested footfall callback.
    const reset = snap || this.seating;
    this.seating = false;
    if (!reset && speed > .146) {
      this.travelling = Math.min(1, this.travelling + moved / .197);
      const step = mix(.73, .89, range(speed, 1.61, 2.32));
      const lead = (Math.min(.225, .116 * speed) + (1 - phase) * step) * range(speed, 0, 1.1) / moved;
      const swing = support === 1 ? this.leftFoot : this.rightFoot;
      const u = phase * this.travelling;
      swing.swing(x + dx * lead, z + dz * lead, heading, u, reduced ? 0 : .041 + .011 * speed);
      shoulder[3] = -support * (1 + u);
    } else {
      this.travelling = 0;
      const first = this.trailing < 0 ? this.leftFoot : this.rightFoot;
      const next = this.trailing < 0 ? this.rightFoot : this.leftFoot;
      if (!first.rest(hip[0], hip[2], heading, dt, reset))
        next.rest(hip[0], hip[2], heading, dt, reset);
    }
  }

  write(data: Float32Array, pose: Pose) {
    // A render-only cut (album, test rig, capture, or optical view) can
    // use a different camera from the pose that owns the skeleton.
    const last = this.previous;
    if (!last || Math.abs(arc(pose.yaw - last.yaw)) > .2 ||
        Math.hypot(pose.eye[0] - last.eye[0], pose.eye[1] - last.eye[1], pose.eye[2] - last.eye[2]) > .09) {
      data.fill(0, offset.bodyBase, offset.soleRight + 4);
      return;
    }
    data.set(this.base, offset.bodyBase);
    data.set(this.gait, offset.bodyGait);
    data.set(this.left, offset.soleLeft);
    data.set(this.right, offset.soleRight);
  }
}

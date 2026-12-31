import { catBed, catHead, headTravel } from './catMotion';
import { clamp, mix, range, type Pose, type Vec } from './space';

// Keep the side the viewer approached from. The lens ends in front of
// the board, clear of the handle, fan, books, glass and the moving tail.
export function watchCat(from: Vec, aspect = 1): Pose {
  // Portrait displays crop the horizontal field of view. Bias the
  // landing towards the face and lifted paw before the kneel begins.
  const narrow = 1 - range(aspect, .48, 1.07);
  const centre = catBed[0] + .04, z = catBed[2] + .03;
  const yaw = clamp(Math.atan2(centre - from[0], Math.max(.19, from[2] - z)), -.74 + .444 * narrow, .67);
  const x = centre + narrow * (.068 - .026 * range(-yaw, 0, .3));
  // Give the hanging tail room below the front edge of the sill.
  const radius = .478 + .039 * narrow;
  return {
    eye: [x - radius * Math.sin(yaw), .824, z + radius * Math.cos(yaw)],
    pitch: -.349 + .054 * narrow, yaw,
  };
}

// Shift from the knees and then lean from the hips. Move the point the
// arc runs around from the ribs to the face, preserving free look as an
// angular offset. Releasing the controls holds the resulting pose.
export class SillLean {
  moved = false;
  private reach = 0;
  private forward = 0;
  private angle: number;
  private shoulder: number;
  private yaw: number;
  private pitch: number;
  private readonly narrow: number;
  private readonly restPitch: number;
  private readonly x: number;
  private readonly radius: number;

  constructor(landing: Pose, aspect: number) {
    this.narrow = 1 - range(aspect, .48, 1.07);
    this.yaw = this.shoulder = this.angle = landing.yaw;
    this.pitch = this.restPitch = landing.pitch;
    this.radius = (landing.eye[2] - catBed[2] - .03) / Math.cos(landing.yaw);
    this.x = landing.eye[0] + this.radius * Math.sin(landing.yaw);
  }

  advance(pose: Pose, forward: number, strafe: number, seconds: number, reduced: boolean, hand = 0, offer = 0) {
    const dt = clamp(seconds, 0, .1);
    const step = dt / Math.max(1, Math.hypot(forward, strafe));
    if (step > 0 && Math.hypot(forward, strafe) > .21) this.moved = true;
    this.reach = clamp(this.reach + 1.16 * step * forward);
    this.shoulder = clamp(this.shoulder - .92 * step * strafe, -.8 + .46 * this.narrow, .67);
    // Make room for the wrist at full reach. On a narrow display the
    // fingertip otherwise leaves the frame just before the cat taps it.
    // Preserve the player's chosen distance and free look throughout.
    const give = reduced ? 0 : hand * (.136 + .108 * this.narrow + offer * (.31 + .316 * this.narrow));
    const distance = this.reach * (1 - give);
    if (distance === this.forward && this.shoulder === this.angle) return pose;
    const blend = reduced ? 1 : -Math.expm1(-dt / .065);
    const follow = (at: number, goal: number) => Math.abs(at - goal) < .00004 ? goal : mix(at, goal, blend);
    const t = this.forward = follow(this.forward, distance);
    this.angle = follow(this.angle, this.shoulder);
    const x = mix(this.x, catBed[0] + catHead[0] - .004, t);
    const z = catBed[2] + .03 - .009 * t;
    const radius = mix(this.radius, .252 + .054 * this.narrow, t);
    const yaw = this.angle - t * (.214 + .102 * this.angle);
    const pitch = mix(this.restPitch, -.32, t);
    const eye: Vec = [x - radius * Math.sin(yaw), .824 - .045 * t, z + radius * Math.cos(yaw)];
    const aimed = {
      eye,
      yaw: pose.yaw + (yaw - this.yaw),
      pitch: clamp(pose.pitch + (pitch - this.pitch), -1.42, 1.38),
    };
    this.yaw = yaw;
    this.pitch = pitch;
    return aimed;
  }
}

// Reciprocal axial distance to the head, biased slightly towards the
// shoulders so the ears stay sharp. The same smooth falloff applies to
// regular play and to the seated view. Looking outside clears focus.
export function catFocus(from: Vec, look: Vec, lift: number) {
  const x = catBed[0] + catHead[0] + headTravel[0] * lift - from[0];
  const y = catBed[1] + catHead[1] + headTravel[1] * lift - from[1];
  const z = catBed[2] + catHead[2] + headTravel[2] * lift - from[2];
  const depth = x * look[0] + y * look[1] + z * look[2];
  const distance = Math.sqrt(x * x + y * y + z * z);
  if (depth <= .09 || distance >= 1.24) return 0;
  return range(depth / distance, .68, .94) * (1 - range(distance, .66, 1.24)) /
    Math.max(.34, depth + .026);
}

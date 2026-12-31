import { blockers, bounds, clamp, desk, deskAngle, ease, mix, rayScalar, type Pose, type Vec4 } from './space';
import { projectorBox } from './projector';

// Sweep a palm-sized envelope in front of the player. The fingertip can
// stand 18 cm above the wrist and the sleeve brushes a little below it.
const furniture = [
  ...blockers, projectorBox, bounds(desk(0, 1.18, 0), [.83, .69, .47], deskAngle),
].map(({ center: [x, y, z], size: [w, h, d], angle }) =>
  bounds([x, y - .056, z], [w + .185, h + .258, d + .185], angle));

function clearance({ eye }: Pose, dx: number, dy: number, dz: number) {
  let t = Math.min(1, ((dx > 0 ? 3.78 : -3.88) - eye[0]) / (dx || -.00001),
    ((dz > 0 ? 2.85 : -2.72) - eye[2]) / (dz || -.00001));
  for (const b of furniture) t = Math.min(t, rayScalar(eye, dx, dy, dz, b));
  return clamp(t);
}

// Keep the shadow-play hand transient. Moving into another interaction
// always gives the camera, glass or chair immediate ownership of this arm.
export class BeamHand {
  readonly wrist: Vec4 = [0, 0, 0, 0];
  readonly gesture: Vec4 = [0, 0, 0, 0];
  available = false;
  raised = false;
  touch?: number;
  private lift = 0;
  private curl = 0;
  private previousYaw = 0;
  private previousPitch = 0;
  private space = 1;
  private framedCurl?: number;
  private framing = 0;

  // The right hand operates the camera. Hold the left-hand shape when
  // the player releases its controls to reach the shutter. This also
  // allows a second finger to open the viewfinder on a touch screen.
  get framed() { return this.framedCurl !== undefined; }
  frame() {
    if (this.raised) this.framedCurl = this.touch ?? this.curl;
  }
  unframe() {
    this.framedCurl = undefined;
  }

  advance(pose: Pose, now: number, dt: number, aspect: number, reduced: boolean,
          free: boolean, projecting: boolean, held: boolean, ears: boolean, fov = 60) {
    const { wrist, gesture } = this;
    if (!free || (!projecting && !this.lift)) {
      this.raised = this.available = false;
      this.touch = undefined;
      this.unframe();
      this.framing = this.lift = this.curl = wrist[3] = 0;
      this.space = 1;
      return;
    }

    // Swing up from the hip. The elbow leads on the way out and the
    // wrist leads on the return. When looking around, the arm follows
    // the eyes with a little lag, without crossing the face on a turn.
    const { yaw, pitch, eye } = pose;
    const snap = reduced || !this.lift;
    const delta = yaw - this.previousYaw;
    const lag = snap ? 0 : Math.exp(-dt * 13);
    const heading = yaw - clamp(Math.atan2(Math.sin(delta), Math.cos(delta)) * lag, -.28, .28);
    const gaze = pitch - clamp((pitch - this.previousPitch) * lag, -.17, .17);
    this.previousYaw = heading;
    this.previousPitch = gaze;
    const sn = Math.sin(heading), cs = Math.cos(heading);
    const elevation = clamp(gaze, -.86, .51);
    this.framing = reduced ? Number(this.framed) : clamp(this.framing + (this.framed ? 2.5 : -2.5) * dt);
    const inset = ease(this.framing);
    // At eye level the hand clears the shoulder in the projection. Keep
    // all five fingers inside a narrow or portrait field of view, too.
    const halfHeight = Math.tan(fov * Math.PI / 360);
    const breadth = clamp(aspect * halfHeight * .42 - .061, .016, mix(.273, .168, inset));
    const depth = .419 + .069 * (1 - breadth / .273);
    const distance = depth * Math.cos(elevation);
    const rim = Math.min(-.027 - .051 * inset, depth * halfHeight - .213);
    const level = rim + (depth - .027) * Math.sin(elevation);
    // At arm's length from a wall the wrist can yield, but the arm must
    // never fold back through the eye. Use hysteresis while walking past
    // obstacles so the control stays steady through the player's sway.
    const room = clearance(pose, distance * sn - breadth * cs, level, -distance * cs - breadth * sn);
    const margin = this.available ? .06 : 0;
    this.available = projecting && room > .72 - margin && pitch > -.818 - margin && pitch < .67 + margin;
    this.raised = this.available && (held || this.framed || this.touch !== undefined);
    if (!this.available) {
      this.touch = undefined;
      this.unframe();
    }
    if (!this.raised && !this.lift) return;
    this.lift = reduced ? Number(this.raised) : clamp(this.lift + dt * (this.raised ? 2.07 : -2.56));
    const t = ease(this.lift), swing = 4 * t * (1 - t);
    const sway = reduced ? 0 : .0031 * Math.sin(now * 2.31) + .0013 * Math.sin(now * 4.12);
    const side = mix(-.255, -breadth + sway, t) - .028 * swing;
    const reach = mix(.038, distance, t) + .088 * swing;
    const height = mix(-.731, level + sway * .62, t);
    const dx = side * cs + reach * sn, dz = side * sn - reach * cs;
    // Yield immediately at a wall, then let the arm extend again gently.
    const limit = clearance(pose, dx, height, dz);
    this.space = Math.min(limit, this.space + dt * 2.17);
    wrist[0] = eye[0] + dx * this.space;
    wrist[1] = eye[1] + height - .112 * (1 - this.space);
    wrist[2] = eye[2] + dz * this.space;
    wrist[3] = t;

    const close = this.raised ? this.framedCurl ?? this.touch ?? Number(ears) : 0;
    this.curl = reduced ? close : clamp(close, this.curl - dt * 3.93, this.curl + dt * 3.01);
    gesture[0] = ease(this.curl);
    gesture[1] = heading - yaw - .053 + .124 * gesture[0] + .079 * swing;
    gesture[2] = mix(2.94, .041 - .72 * elevation, ease(clamp(this.lift * 1.11))) + sway * 3.3;
    gesture[3] = mix(-.43, .012, t) + .077 * gesture[0] + sway * 2;
  }
}

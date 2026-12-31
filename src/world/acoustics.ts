import { renderAmbience } from '../audio/renderAmbience';
import type { DeckSpace } from '../audio/deskSpeakers';
import { blockers, clamp, desk, deskAngle, origin, range, rayScalar, type Pose, type Vec } from './space';

// Coordinates follow the rug in desk.ts and the woven mat in interior.ts.
export function floorAt([x, , z]: Vec) {
  if (Math.abs(x - 2.675) < 0.765 && Math.abs(z - 2.269) < 0.3715) return 'mat';
  const c = Math.cos(deskAngle), s = Math.sin(deskAngle);
  const dx = x - origin[0], dz = z - origin[2];
  return Math.abs(dx * c + dz * s + 0.022) < 1.02 && Math.abs(dz * c - dx * s - 0.978) < 0.92
    ? 'rug' : 'wood';
}

// Express the incidence angle relative to the ear axis. A foot landing
// almost directly below the head has very little left/right separation.
function lateral(x: number, z: number, yaw: number, length: number) {
  return clamp((x * Math.cos(yaw) + z * Math.sin(yaw)) / Math.max(.095, length), -1, 1);
}

// Most paths stay above the furniture or entirely on one side of it.
// Cull against the outer bounds before testing a rotated silhouette.
const shells = blockers.map(b => {
  const c = Math.abs(Math.cos(b.angle)), s = Math.abs(Math.sin(b.angle));
  const hx = .5 * (b.size[0] * c + b.size[2] * s);
  const hz = .5 * (b.size[0] * s + b.size[2] * c);
  return {
    b, x0: b.center[0] - hx, x1: b.center[0] + hx,
    y0: b.center[1] - .5 * b.size[1], y1: b.center[1] + .5 * b.size[1],
    z0: b.center[2] - hz, z1: b.center[2] + hz,
  };
});

// The ray has unit parameter at the emitter. Exclude both endpoint contacts
// so a click on the face of a cabinet isn't masked by the cabinet itself.
function shadow(eye: Vec, dx: number, dy: number, dz: number, distance: number) {
  const x = eye[0], y = eye[1], z = eye[2];
  const minX = Math.min(x, x + dx), maxX = Math.max(x, x + dx);
  const minY = Math.min(y, y + dy), maxY = Math.max(y, y + dy);
  const minZ = Math.min(z, z + dz), maxZ = Math.max(z, z + dz);
  for (const box of shells) {
    if (box.y1 < minY || box.y0 > maxY || box.x1 < minX || box.x0 > maxX || box.z1 < minZ || box.z0 > maxZ)
      continue;
    const hit = rayScalar(eye, dx, dy, dz, box.b);
    if (hit * distance > .04 && (1 - hit) * distance > .22) return 1;
  }
  return 0;
}

export function soundPath(pose: Pose, source: Vec, blinds = 0) {
  const [x, y, z] = pose.eye;
  let dx = source[0] - x, dy = source[1] - y, dz = source[2] - z;
  let distance = Math.hypot(dx, dy, dz);
  let length = distance, pane = 1, transmission = 14400;
  if (source[2] < -3.08 && z > -3) {
    // Listen through the nearest point of the bay. Below the sill, a cab
    // should travel along the window instead of passing under the chair.
    const ratio = (-3 - z) / dz;
    dx = clamp(x + ratio * dx, -3.91, 3.91) - x;
    dy = clamp(y + ratio * dy, .625, 2.865) - y;
    dz = -3 - z;
    length = Math.hypot(dx, dy, dz);
    const viaGlass = length + Math.hypot(source[0] - x - dx, source[1] - y - dy, source[2] + 3);
    const extra = Math.max(0, viaGlass - distance);
    pane = (1 - .18 * blinds) / (1 + .26 * extra);
    transmission = (2640 - 910 * blinds) / (1 + .72 * extra);
    distance = viaGlass;
  }
  const ahead = dx * Math.sin(pose.yaw) - dz * Math.cos(pose.yaw);
  const rear = Math.max(0, -ahead * Math.cos(pose.pitch) - dy * Math.sin(pose.pitch)) / (length || 1);
  const pan = lateral(dx, dz, pose.yaw, length);
  const blocked = shadow(pose.eye, dx, dy, dz, length);
  // A small angular spread smooths the change in timbre as an emitter
  // disappears behind a seat, worktop or bookcase.
  let occlusion = blocked;
  if (length > .36) {
    const spread = .047 + .026 * Math.min(length, 4);
    const factor = spread / (Math.hypot(dx, dz) || 1);
    const sx = dz * factor, sz = -dx * factor;
    occlusion = (2 * blocked +
      shadow(pose.eye, dx + sx, dy, dz + sz, length) +
      shadow(pose.eye, dx - sx, dy, dz - sz, length) +
      shadow(pose.eye, dx, dy + spread, dz, length) +
      shadow(pose.eye, dx, dy - spread, dz, length)) / 6;
  }
  const direct = (1 - .117 * rear) * (1 - .41 * occlusion);
  const room = pane / (1 + distance * .18);
  // Combine the glass and furniture as two independent low-pass paths.
  // Multiplying their cutoffs would let the cabinet below the window
  // remove nearly every detail of the train from the starting view.
  const obstacle = 14400 / (1 + occlusion * (1.1 + 8.6 * occlusion));
  const cutoff = transmission === 14400 ? obstacle : 1 / Math.hypot(1 / transmission, 1 / obstacle);
  return {
    pan, distance, occlusion, blocked: !!blocked, room, transmission,
    cutoff: cutoff * (1 - .63 * rear),
    gain: room * direct,
  };
}

// A spherical head gives a straight path to the near ear and an arc to
// the far ear. Use Woodworth's time difference and a separate high shelf
// for the head shadow. The low end still reaches both ears.
export function earDelay(pan: number) {
  return .0875 / 343 * (Math.asin(pan) + pan);
}

// Positions of the two Valtec cabinets in desk.ts. Their distance and
// shadow differ considerably when the listener is at either end of 4B.
const leftCabinet = desk(-.482, .951, .099), rightCabinet = desk(1.085, .951, .099);
function cabinet(pose: Pose, at: Vec, side: number) {
  const direct = soundPath(pose, at);
  const [x, y, z] = pose.eye;
  const dx = side * 8 - at[0] - x, dy = at[1] - y, dz = at[2] - z;
  const reflected = Math.hypot(dx, dy, dz);
  return {
    power: direct.gain ** 2, pan: direct.pan, cutoff: direct.cutoff,
    returnPan: lateral(dx, dz, pose.yaw, reflected),
    returnDelay: (reflected - direct.distance) / 343,
    returnGain: .288 * (1 + .18 * direct.distance) / (1 + .18 * reflected),
  };
}

export function deckSpace(pose: Pose, seal: number): DeckSpace {
  const left = cabinet(pose, leftCabinet, -1), right = cabinet(pose, rightCabinet, 1);
  const power = left.power + right.power;
  const room = 1 - seal;
  return {
    pan: room * (left.pan * left.power + right.pan * right.power) / power,
    gain: room * Math.sqrt(power * .5), room, speakers: [left, right],
  };
}

function adjust(param: AudioParam, value: number, now?: number, time = .027) {
  if (now === undefined) param.value = value;
  else param.setTargetAtTime(value, now, time);
}

export class EarPair {
  private output: ChannelMergerNode;
  private lastPan = NaN;
  private ears: { delay: DelayNode; shelf: BiquadFilterNode; level: GainNode; side: number }[] = [];

  constructor(ctx: AudioContext, input: AudioNode, output: AudioNode) {
    this.output = ctx.createChannelMerger(2);
    for (let ear = 0; ear < 2; ear++) {
      const delay = ctx.createDelay(.002), shelf = ctx.createBiquadFilter();
      shelf.type = 'highshelf';
      shelf.frequency.value = 1370;
      const level = ctx.createGain();
      level.gain.value = Math.SQRT1_2;
      input.connect(delay).connect(shelf).connect(level).connect(this.output, 0, ear);
      this.ears.push({ delay, shelf, level, side: ear ? 1 : -1 });
    }
    this.output.connect(output);
  }

  update(pan: number, now?: number) {
    if (pan === this.lastPan) return;
    this.lastPan = pan;
    const dt = earDelay(pan);
    for (const { delay, shelf, level, side } of this.ears) {
      adjust(delay.delayTime, Math.max(0, -side * dt), now);
      const near = side * pan;
      adjust(level.gain, Math.sqrt(.5 + .166 * near), now);
      adjust(shelf.gain, near * (near > 0 ? 1.21 : 9.91), now);
    }
  }

  dispose() {
    this.output.disconnect();
    for (const { delay, shelf, level } of this.ears) {
      delay.disconnect();
      shelf.disconnect();
      level.disconnect();
    }
  }
}

// Retain each reflecting plane for the voice's whole life. Re-ranking
// mid-syllable would jump between two unrelated delay lengths.
class ImageSource {
  pan = 0;
  delay = 0;
  gain = 0;
  cutoff = 0;
  private bounce: Vec = [0, 0, 0];

  constructor(private point: Vec, private axis: 0 | 1 | 2, private plane: number) {}

  follow(pose: Pose, direct: number, blinds = 0) {
    const axis = this.axis, p = this.point, b = this.bounce;
    const [x, y, z] = pose.eye;
    const mirrored = 2 * (this.plane - p[axis]);
    const dx = p[0] - x + (axis === 0 ? mirrored : 0);
    const dy = p[1] - y + (axis === 1 ? mirrored : 0);
    const dz = p[2] - z + (axis === 2 ? mirrored : 0);
    const length = Math.hypot(dx, dy, dz);
    const r = (this.plane - pose.eye[axis]) / (p[axis] + mirrored - pose.eye[axis] || 1);
    b[0] = x + r * dx;
    b[1] = y + r * dy;
    b[2] = z + r * dz;
    // The footprint of the reflection determines which surface takes
    // the treble out. The listener and the source can both be off the rug.
    const glass = axis === 2 && this.plane < 0 || axis === 0 && this.plane > 0 && b[2] < -1.1;
    const floor = axis === 1 && this.plane === 0;
    const tile = axis === 0 && this.plane < 0 && Math.abs(b[2]) < 1.14 && b[1] < 1.86;
    const soft = floor && floorAt(b) !== 'wood' || axis === 2 && this.plane > 0 && b[0] < -1.5;
    const pressure = glass ? .34 - .14 * blinds : tile ? .32 : soft ? .134 : floor ? .305 : .244;
    const blocked = shadow(pose.eye, b[0] - x, b[1] - y, b[2] - z, length * r) ||
      shadow(b, p[0] - b[0], p[1] - b[1], p[2] - b[2], length * (1 - r));
    this.cutoff = blocked ? 1580 : soft ? 2120 : tile ? 11600 : glass ? 10300 - 6400 * blinds : 6870;
    this.delay = Math.max(0, (length - direct) / 343);
    this.pan = lateral(dx, dz, pose.yaw, length);
    this.gain = pressure * (.89 + direct) / (.89 + length) * range(this.delay, .0001, .00055) *
      (blocked ? .54 : 1);
  }
}

// Two strongest first-order returns. The dense tail handles later arrivals.
export function reflections(pose: Pose, source: Vec) {
  const [x, y, z] = source;
  const [ex, ey, ez] = pose.eye;
  const direct = Math.hypot(x - ex, y - ey, z - ez);
  const candidates: ImageSource[] = [];
  function image(axis: 0 | 1 | 2, plane: number) {
    const echo = new ImageSource(source, axis, plane);
    echo.follow(pose, direct);
    if (echo.delay >= .00055) candidates.push(echo);
  }
  image(0, -4);
  image(0, 4);
  image(2, -3);
  image(2, 3);
  image(1, 0);
  image(1, 3.325);
  return candidates.sort((a, b) => b.gain - a.gain).slice(0, 2);
}

export function roomTail(ctx: AudioContext) {
  const tail = ctx.createConvolver();
  tail.normalize = false;
  // Direct sound and wall returns are already live. The late field can
  // open as soon as the worker finishes, without blocking the first key.
  void renderAmbience(ctx, 'room').then(impulse => {
    if (ctx.state !== 'closed') tail.buffer = impulse;
  });
  return tail;
}

export class SoundSource {
  private filter: BiquadFilterNode;
  private level: GainNode;
  private room: GainNode;
  private ears: EarPair;
  private located: Vec = [NaN, NaN, NaN];
  private echoes: {
    image: ImageSource; delay: DelayNode; bounce: GainNode; pan: StereoPannerNode; surface: BiquadFilterNode;
  }[] = [];

  constructor(
    ctx: AudioContext, input: AudioNode, output: AudioNode, tail: AudioNode,
    pose: Pose, private point: Vec, private dialogue: boolean | 'phone' = false,
  ) {
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.Q.value = -3;
    this.level = ctx.createGain();
    input.connect(this.filter).connect(this.level);
    this.ears = new EarPair(ctx, this.level, output);
    this.room = ctx.createGain();
    // Occlusion and the direction of the face apply to the direct sound,
    // not to a reflection which arrives from a different direction.
    const inside = point[2] >= -3.08;
    (inside ? input : this.filter).connect(this.room).connect(tail);
    if (inside) for (const image of reflections(pose, point)) {
      const delay = ctx.createDelay(.08), bounce = ctx.createGain(), pan = ctx.createStereoPanner();
      const surface = ctx.createBiquadFilter();
      surface.Q.value = -3;
      this.room.connect(delay).connect(surface).connect(bounce).connect(pan).connect(output);
      this.echoes.push({ image, delay, bounce, pan, surface });
    }
  }

  update(pose: Pose, blinds: number, now?: number, moved = true) {
    const p = this.point, last = this.located;
    if (!moved && p[0] === last[0] && p[1] === last[1] && p[2] === last[2]) return;
    last[0] = p[0];
    last[1] = p[1];
    last[2] = p[2];
    const path = soundPath(pose, this.point, blinds);
    const direct = this.dialogue ? 1.04 + .26 * path.gain : path.gain;
    adjust(this.filter.frequency, this.dialogue ? Math.max(3100, path.cutoff) : path.cutoff, now);
    adjust(this.level.gain, direct, now);
    adjust(this.room.gain, this.dialogue ? direct * .87 : path.room, now);
    this.ears.update(path.pan * (this.dialogue === 'phone' ? .388 : this.dialogue ? .71 : 1), now);
    for (const { image, delay, bounce, pan, surface } of this.echoes) {
      image.follow(pose, path.distance, blinds);
      adjust(delay.delayTime, image.delay, now);
      adjust(bounce.gain, image.gain, now);
      adjust(pan.pan, image.pan, now);
      adjust(surface.frequency, image.cutoff, now);
    }
  }

  dispose() {
    this.filter.disconnect();
    this.level.disconnect();
    this.ears.dispose();
    this.room.disconnect();
    for (const { delay, bounce, pan, surface } of this.echoes) {
      delay.disconnect();
      bounce.disconnect();
      pan.disconnect();
      surface.disconnect();
    }
  }
}

// Body, hand and camera noise travel with the listener. Keep their direct
// signal close even after a turn, with a quieter send to the room.
export class PersonalSound {
  private direct: StereoPannerNode;
  private send: GainNode;

  constructor(ctx: AudioContext, input: AudioNode, output: AudioNode, tail: AudioNode, pan: number) {
    this.direct = ctx.createStereoPanner();
    this.direct.pan.value = pan;
    this.send = ctx.createGain();
    this.send.gain.value = .39;
    input.connect(this.direct).connect(output);
    input.connect(this.send).connect(tail);
  }

  dispose() {
    this.direct.disconnect();
    this.send.disconnect();
  }
}

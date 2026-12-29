import { blockers, clamp, deskAngle, origin, random, range, rayScalar, type Pose, type Vec } from './space';

// Coordinates follow the rug in desk.ts and the woven mat in interior.ts.
export function floorAt([x, , z]: Vec) {
  if (Math.abs(x - 2.675) < 0.765 && Math.abs(z - 2.269) < 0.3715) return 'mat';
  const c = Math.cos(deskAngle), s = Math.sin(deskAngle);
  const dx = x - origin[0], dz = z - origin[2];
  return Math.abs(dx * c + dz * s + 0.022) < 1.02 && Math.abs(dz * c - dx * s - 0.978) < 0.92
    ? 'rug' : 'wood';
}

function azimuth(x: number, z: number, yaw: number) {
  return clamp((x * Math.cos(yaw) + z * Math.sin(yaw)) / (Math.hypot(x, z) + 0.27), -0.927, 0.927);
}

export function soundPath(pose: Pose, source: Vec, blinds = 0) {
  const [x, y, z] = pose.eye;
  const dx = source[0] - x, dy = source[1] - y, dz = source[2] - z;
  const distance = Math.hypot(dx, dy, dz);
  const rear = Math.max(0, dz * Math.cos(pose.yaw) - dx * Math.sin(pose.yaw)) / (distance || 1);
  const pan = azimuth(dx, dz, pose.yaw);
  const outside = source[2] < -3.08;
  let blocked = false;
  // An unnormalised ray parameter of 1 reaches the emitter. Exclude both
  // endpoint contacts so the source cabinet doesn't muffle its own sound.
  for (const b of blockers) {
    const hit = rayScalar(pose.eye, dx, dy, dz, b);
    if (hit * distance > 0.04 && (1 - hit) * distance > 0.22) {
      blocked = true;
      break;
    }
  }
  const cutoff = outside ? 2430 - 720 * blinds : 14400;
  const gain = (1 - 0.117 * rear) * (blocked ? 0.65 : 1) * (outside ? 1 - 0.14 * blinds : 1);
  return {
    pan,
    distance,
    blocked,
    cutoff: Math.min(blocked ? 1320 : 18300, cutoff * (1 - 0.71 * rear)),
    gain: gain / (1 + distance * 0.18),
  };
}

// Retain the identity of each reflecting plane for the voice's whole life.
// Re-ranking mid-syllable would jump between two unrelated delay lengths.
class ImageSource {
  pan = 0;
  delay = 0;
  gain = 0;

  constructor(private x: number, private y: number, private z: number, private pressure: number) {}

  follow(pose: Pose, direct: number) {
    const dx = this.x - pose.eye[0], dy = this.y - pose.eye[1], dz = this.z - pose.eye[2];
    const length = Math.hypot(dx, dy, dz);
    this.delay = Math.max(0, (length - direct) / 343);
    this.pan = azimuth(dx, dz, pose.yaw);
    this.gain = this.pressure * (0.89 + direct) / (0.89 + length) * range(this.delay, .0001, .00055);
  }
}

// Two strongest first-order returns. The dense tail handles later arrivals.
export function reflections(pose: Pose, source: Vec) {
  const [x, y, z] = source;
  const [ex, ey, ez] = pose.eye;
  const direct = Math.hypot(x - ex, y - ey, z - ez);
  const candidates: ImageSource[] = [];
  function image(px: number, py: number, pz: number, reflection: number) {
    const echo = new ImageSource(px, py, pz, reflection);
    echo.follow(pose, direct);
    if (echo.delay >= .00055) candidates.push(echo);
  }
  image(-8 - x, y, z, 0.235);
  image(8 - x, y, z, 0.213);
  image(x, y, -6 - z, 0.35);
  image(x, y, 6 - z, 0.237);
  image(x, -y, z, floorAt(source) === 'wood' ? 0.31 : 0.14);
  image(x, 6.65 - y, z, 0.266);
  return candidates.sort((a, b) => b.gain - a.gain).slice(0, 2);
}

export function roomTail(ctx: AudioContext) {
  const impulse = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * 0.44), ctx.sampleRate);
  const rand = random(407);
  for (let ear = 0; ear < 2; ear++) {
    const data = impulse.getChannelData(ear);
    let low = 0, power = 0;
    // Soft furnishings attenuate the top earlier than the body of the sound.
    for (let i = Math.floor(ctx.sampleRate * (0.018 + ear * 0.00081)); i < data.length; i++) {
      const t = i / ctx.sampleRate;
      const noise = rand() * 2 - 1;
      low += (noise - low) * 0.22;
      const value = low * Math.exp(-16.1 * t) + 0.36 * (noise - low) * Math.exp(-31.5 * t);
      data[i] = value;
      power += value * value;
    }
    const scale = 0.107 / Math.sqrt(power);
    for (let i = 0; i < data.length; i++) data[i]! *= scale;
  }
  const tail = ctx.createConvolver();
  tail.normalize = false;
  tail.buffer = impulse;
  return tail;
}

export class SoundSource {
  private filter: BiquadFilterNode;
  private level: GainNode;
  private pan: StereoPannerNode;
  private echoes: { image: ImageSource; delay: DelayNode; bounce: GainNode; pan: StereoPannerNode }[] = [];

  constructor(
    ctx: AudioContext, input: AudioNode, output: AudioNode, tail: AudioNode,
    pose: Pose, private point: Vec, private dialogue = false,
  ) {
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.Q.value = -3;
    this.level = ctx.createGain();
    this.pan = ctx.createStereoPanner();
    input.connect(this.filter).connect(this.level).connect(this.pan).connect(output);
    this.level.connect(tail);
    if (point[2] >= -3.08) for (const echo of reflections(pose, point)) {
      const delay = ctx.createDelay(0.08), bounce = ctx.createGain(), pan = ctx.createStereoPanner();
      delay.delayTime.value = echo.delay;
      bounce.gain.value = echo.gain;
      pan.pan.value = echo.pan;
      this.level.connect(delay).connect(bounce).connect(pan).connect(output);
      this.echoes.push({ image: echo, delay, bounce, pan });
    }
  }

  update(pose: Pose, blinds: number, now?: number) {
    const path = soundPath(pose, this.point, blinds);
    const adjust = (param: AudioParam, value: number) => {
      if (now === undefined) param.value = value;
      else param.setTargetAtTime(value, now, 0.047);
    };
    adjust(this.filter.frequency, this.dialogue ? Math.max(3100, path.cutoff) : path.cutoff);
    adjust(this.level.gain, this.dialogue ? 1.04 + 0.26 * path.gain : path.gain);
    adjust(this.pan.pan, path.pan * (this.dialogue ? 0.71 : 1));
    if (now !== undefined) for (const { image, delay, bounce, pan } of this.echoes) {
      image.follow(pose, path.distance);
      adjust(delay.delayTime, image.delay);
      adjust(bounce.gain, image.gain);
      adjust(pan.pan, image.pan);
    }
  }

  dispose() {
    this.filter.disconnect();
    this.level.disconnect();
    this.pan.disconnect();
    for (const { delay, bounce, pan } of this.echoes) {
      delay.disconnect();
      bounce.disconnect();
      pan.disconnect();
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

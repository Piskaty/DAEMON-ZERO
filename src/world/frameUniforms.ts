import { climateInto } from './state';
import { blinds, nextRandomSeed, range, type Vec4 } from './space';

// One source of truth for the shader declarations and float offsets. vec3
// members are followed by 16-byte aligned members, never by scalar tails.
const vectors = ['cameraEye', 'cameraLook', 'cameraRight', 'cameraUp', 'lamp', 'tube', 'mug', 'clearSpot', 'ringPos', 'otherRing', 'elbow'] as const;
const quads = [
  'lag', // xyz travel of the drink and steam, w free-surface intercept when tipping
  'mechanism', 'power', 'weather', 'displayTime', 'headsetPose', 'tubeInk',
  'catPose', 'catTurn', 'catAim', 'catRig', 'catMuscle', 'catTouch', 'storm', 'blindPose',
  'windowTint', 'taskLight', 'paneSource', 'coffee', 'plumbing', 'finder', 'rollers',
  'paneHand', 'relayImage', 'projector', 'catReach', 'catOffer', 'ventilator',
  'catPoise', 'catPinna', 'catWhisker', 'catMouth', 'catWash',
  'bodyBase', 'bodyGait', 'soleLeft', 'soleRight', 'spillStart', 'spillEnd', 'potTravel',
  'lanternTiltXY', 'lanternPitch', 'beamWrist', 'beamGesture', 'mugDrain', 'basinWash',
] as const;
const pairs = ['lens', 'view', 'tubeRect', 'tubeRaster'] as const;
const scalars = [
  'time', 'turn', 'reach', 'grip', 'tip', 'cord', 'fillCup', 'carafe', 'detail', 'stream',
  'brewing', 'calm', 'wetRing', 'missingRing', 'doors', 'late', 'amber', 'beat', 'news', 'recorded',
  'dark', 'focus', 'peek', 'pullIn', 'visitor', 'slide', 'swivel', 'worn', 'drawer', 'cable',
  'slats', 'blanket', 'switched', 'roomLight', 'alert', 'off', 'train', 'railTime', 'bus', 'lease',
  'dawn', 'office', 'fixedSign', 'ringing', 'op', 'wipe', 'night', 'watch', 'bulletin', 'heat',
] as const;

const fields = [...vectors, ...quads, ...pairs, ...scalars];
export const offset = {} as Record<(typeof fields)[number], number>;
let size = 0;
for (const name of vectors) { offset[name] = size; size += 4; }
for (const name of quads) { offset[name] = size; size += 4; }
for (const name of pairs) { offset[name] = size; size += 2; }
for (const name of scalars) offset[name] = size++;
export const jitter = size;
export const frameFloats = size + 2;
export const frameBlock = `
layout(std140) uniform FrameUniforms {
  vec3 ${vectors.join(',')};
  vec4 ${quads.join(',')};
  vec2 ${pairs.join(',')};
  float ${scalars.join(',')};
  vec2 sampleOffset;
};
`;

// One event clock for illumination, water and acoustics. A slot contains a
// complete flash and its echo, so a save restore needs no pending timers.
export const stormPeriod = 37;
const randomUnit = (x: number) => nextRandomSeed(x) / 4294967296;
function stroke(t: number) {
  return t >= 0 && t < .18 ? Math.exp(-t * 29) : 0;
}

export class Storm {
  readonly weather: Vec4 = [0, 0, 0, 0];
  private climate: Vec4 = [0, 0, 0, 0];
  private slot = -1;
  private seed = -1;
  time = 0;
  strike = 0;
  distance = 0;
  azimuth = 0;
  intensity = 0;
  fork = false;
  triple = false;
  flash = 0;
  glow = 0;
  gust = 0;
  get arrival() { return this.strike + this.distance / 343; }

  advance(seed: number, time: number, calm: boolean) {
    this.time = time;
    const slot = Math.floor(time / stormPeriod);
    if (slot !== this.slot || seed !== this.seed) {
      this.slot = slot;
      this.seed = seed;
      const key = nextRandomSeed(seed ^ Math.imul(slot + 1, 0x7f4a7c15));
      this.strike = slot * stormPeriod + 7 + 17 * randomUnit(key);
      this.distance = 390 + 1460 * randomUnit(key ^ 0x39ac7);
      this.azimuth = randomUnit(key ^ 0xae867) * 1.36 - .52;
      this.fork = randomUnit(key ^ 0x51b237) < .33;
      this.triple = randomUnit(key ^ 0x4de09) < .52;
      const rain = climateInto(this.climate, seed, this.strike)[0];
      this.intensity = range(rain, .47, .83) * (this.fork ? 1.4 : .79) / (1 + this.distance * .00056);
    }
    const age = time - this.strike;
    this.flash = this.glow = 0;
    if (age >= 0 && age < 1.8 && this.intensity > 0) {
      if (calm) {
        this.glow = .08 * this.intensity * range(age, 0, .54) * (1 - range(age, .54, 1.8));
      } else {
        this.flash = this.intensity * (stroke(age) + .71 * stroke(age - .126) +
          (this.triple ? .46 * stroke(age - .267) : 0));
        this.glow = this.intensity * .36 * Math.exp(-age * 3.65);
      }
    }
    climateInto(this.weather, seed, time);
    this.gust = calm ? 0 : (.026 + .082 * range(Math.sin(time * .57 + seed), -.2, 1)) *
      Math.sin(time * 1.72 + .52 * Math.cos(time * .41));
    this.weather[2] += this.gust;
    return this;
  }

  write(data: Float32Array, slats: number) {
    data.set(this.weather, offset.weather);
    writeLighting(data);
    const i = offset.storm;
    data[i] = this.flash;
    data[i + 1] = this.glow;
    data[i + 2] = this.azimuth;
    data[i + 3] = this.fork ? this.flash : 0;
    const pane = offset.paneSource;
    const night = 1 - data[offset.dawn]!;
    data[pane] = trainSweep(data[offset.railTime]!, data[offset.train]!) * data[offset.power]! * night;
    data[pane + 1] = this.weather[0] * (1 - .86 * slats);
    data[pane + 2] = (this.time * .59 % 1) * (1 - data[offset.calm]!);
    data[pane + 3] = 2.2 * this.flash + .34 * this.glow;
    const angle = .28 + .93 * slats;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const b = offset.blindPose;
    data[b] = cos;
    data[b + 1] = sin;
    data[b + 2] = blinds.spacing + (blinds.extended - blinds.spacing) * slats;
    data[b + 3] = .048 * Math.abs(sin - .514 * cos) + .0025 * (cos + .514 * sin);
  }
}

// The two stretches of moving track have different acceleration curves.
// Leave the steady carriage glow to platformLight while the doors are open.
export function trainSweep(rail: number, x: number) {
  const phase = rail % 63;
  const speed = phase < 7 ? 8 * (1 - phase / 7) : Math.max(0, 1.08 * (phase - 14));
  return range(speed, .08, 1.42) * (1 - range(Math.abs(x), 16, 23));
}

// Precombine the frame-wide sky and task lamp terms used in each room
// and reflection sample. Power, dawn, alert and switched are already set.
function writeLighting(data: Float32Array) {
  const power = offset.power;
  const yard = data[power]! * .25 + data[power + 1]! * .25 + data[power + 2]! * .22 + data[power + 3]! * .28;
  const dawn = data[offset.dawn]!, tint = offset.windowTint;
  data[tint] = (.031 + .795 * dawn) * yard + .034 + .95 * dawn;
  data[tint + 1] = (.125 + .365 * dawn) * yard + .12 + .57 * dawn;
  data[tint + 2] = (.134 + .086 * dawn) * yard + .19 + .29 * dawn;
  data[tint + 3] = yard;
  const task = offset.taskLight, alert = data[offset.alert]!;
  data[task] = 1;
  data[task + 1] = .566 - .409 * alert;
  data[task + 2] = .277 - .262 * alert;
  data[task + 3] = data[offset.switched]! * data[power + 3]!;
}

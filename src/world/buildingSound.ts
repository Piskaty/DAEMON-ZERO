import { soundPath } from './acoustics';
import { clamp, range, type Pose, type Vec } from './space';
import type { Flat } from './state';

export const beds = ['gutter', 'drum', 'railbed'] as const;
type Bed = typeof beds[number];
const wall: Vec = [-1.17, -1.7, -.83];
const left: Vec = [-2.32, .82, -3.067];
const right: Vec = [2.78, .67, -3.066];

export function washerRunning(s: Flat) {
  return s.pending !== 6 && (s.pending !== 18 || s.morning !== 'phase-zero');
}

// The railcars form a line source. The nearest length of moving rail
// dominates, switching to the end truck after the last car clears 4B.
export function railBed(p: Pose, train: number, speed: number) {
  const dx = train - p.eye[0];
  const nearest = Math.sign(dx) * Math.max(0, Math.abs(dx) - 13.7);
  const bearing = nearest * .72 + dx * .28;
  const dz = -11.57 - p.eye[2];
  const radial = -speed * bearing / Math.hypot(bearing, dz);
  const doppler = 343 / (343 - radial);
  const rolling = range(speed, .04, 1.77) * (.79 + .21 * range(speed, 1.77, 7.4));
  return {
    x: p.eye[0] + bearing,
    level: (1 - range(Math.abs(nearest), 13, 42)) * rolling,
    rate: (.71 + .053 * speed) * doppler,
  };
}

// Loop only the continuous textures. Wheel strikes, the pantograph and
// individual drops keep their own positions and clocks in Soundscape.
class Loop {
  private source: AudioBufferSourceNode;
  private level: GainNode;
  private filter: BiquadFilterNode;
  private pan: StereoPannerNode;
  constructor(ctx: AudioContext, bus: AudioNode, tail: AudioNode, buffer: AudioBuffer, offset: number) {
    const source = this.source = ctx.createBufferSource();
    const level = this.level = ctx.createGain();
    const filter = this.filter = ctx.createBiquadFilter();
    const pan = this.pan = ctx.createStereoPanner();
    source.buffer = buffer;
    source.loop = true;
    level.gain.value = 0;
    filter.type = 'lowpass';
    filter.Q.value = -2.35;
    source.connect(filter).connect(level).connect(pan).connect(bus);
    level.connect(tail);
    source.start(ctx.currentTime, offset % buffer.duration);
  }
  update(now: number, p: Pose, blinds: number, point: Vec, gain: number, hz: number, rate: number, width: number) {
    const path = soundPath(p, point, blinds);
    this.level.gain.setTargetAtTime(gain * path.gain, now, .096);
    this.pan.pan.setTargetAtTime(width * path.pan, now, .084);
    this.filter.frequency.setTargetAtTime(Math.min(hz, path.cutoff), now, .12);
    this.source.playbackRate.setTargetAtTime(rate, now, .18);
  }
  dispose() {
    this.source.stop();
    this.level.disconnect();
    this.pan.disconnect();
  }
}

export class BuildingSound {
  private loops: (Loop | undefined)[] = [];
  private motor: Vec = [0, -1.74, -11.57];
  constructor(private ctx: AudioContext, private bus: AudioNode, private tail: AudioNode) {}

  update(samples: Map<string, AudioBuffer>, now: number, t: number, pose: Pose, s: Flat,
         out: number, rain: number, wind: number, block: number, train: number, speed: number, rail: number) {
    const loop = (i: number, name: Bed, offset: number) => {
      if (this.loops[i]) return this.loops[i];
      const sample = samples.get(name);
      if (sample) return this.loops[i] = new Loop(this.ctx, this.bus, this.tail, sample, t + offset);
      return undefined;
    };
    const drops = clamp(rain * 1.31) * out * (1 - .24 * s.blinds);
    const tint = 8670 - 3790 * s.blinds;
    // Two sections of metal return. Decorrelate them without a short
    // widening delay, which would cancel the treble on mono speakers.
    loop(0, 'gutter', 1.3)?.update(now, pose, s.blinds, left, drops * (.214 - .082 * wind), tint, .966, 1);
    loop(1, 'gutter', 8.93)?.update(now, pose, s.blinds, right, drops * (.172 + .11 * wind), tint * .74, 1.053, 1);
    // The bad bearing is conducted through the subfloor. Its direction is
    // much broader than the two exposed sections of sill.
    const drum = washerRunning(s) ? block * (.41 + .59 * out) : 0;
    loop(2, 'drum', 3.75)?.update(now, pose, s.blinds, wall, .142 * drum, 534, 1, .61);
    const bogie = railBed(pose, train, speed);
    this.motor[0] = bogie.x;
    loop(3, 'railbed', 3.4)?.update(now, pose, s.blinds, this.motor, .571 * out * rail * bogie.level,
      1014 + speed * 151, bogie.rate, .86);
  }
  dispose() {
    for (const layer of this.loops) layer?.dispose();
    this.loops.length = 0;
  }
}

import { loopEnd } from '../audio/seam';
import { EarPair, soundPath } from './acoustics';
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

// Between each spin the drum slows, waits for the load to settle and
// takes it up again. Keep time across short power failures.
export function washerSpin(t: number) {
  const phase = (t + 8.3 + .8 * Math.sin(t * .13)) % 38.6;
  return range(phase, 1.7, 5.1) * (1 - range(phase, 28.7, 35));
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
  private ears: EarPair;
  constructor(ctx: AudioContext, bus: AudioNode, tail: AudioNode, buffer: AudioBuffer, offset: number) {
    const source = this.source = ctx.createBufferSource();
    const level = this.level = ctx.createGain();
    const filter = this.filter = ctx.createBiquadFilter();
    source.loopEnd = loopEnd(buffer);
    source.buffer = buffer;
    source.loop = true;
    level.gain.value = 0;
    filter.type = 'lowpass';
    filter.Q.value = -2.35;
    source.connect(filter).connect(level);
    this.ears = new EarPair(ctx, level, bus);
    level.connect(tail);
    source.start(ctx.currentTime, offset % source.loopEnd);
  }
  update(now: number, p: Pose, blinds: number, point: Vec, gain: number, hz: number, rate: number, width: number) {
    const path = soundPath(p, point, blinds);
    this.level.gain.setTargetAtTime(gain * path.gain, now, .096);
    this.ears.update(width * path.pan, now);
    this.filter.frequency.setTargetAtTime(Math.min(hz, path.cutoff), now, .12);
    this.source.playbackRate.setTargetAtTime(rate, now, .18);
  }
  dispose() {
    this.source.stop();
    this.level.disconnect();
    this.ears.dispose();
  }
}

export class BuildingSound {
  private loops: (Loop | undefined)[] = [];
  private motor: Vec = [0, -1.74, -11.57];
  constructor(private ctx: AudioContext, private bus: AudioNode, private tail: AudioNode) {}

  update(samples: Map<string, AudioBuffer>, now: number, t: number, pose: Pose, s: Flat,
         out: number, rain: number, wind: number, block: number, train: number, speed: number, rail: number,
         contact = 0) {
    const loop = (i: number, name: Bed, offset: number) => {
      if (this.loops[i]) return this.loops[i];
      const sample = samples.get(name);
      if (sample) return this.loops[i] = new Loop(this.ctx, this.bus, this.tail, sample, t + offset);
      return undefined;
    };
    const near = 1 - range(pose.eye[2], -2.35, 1.66);
    // Let the wet scratch through the bright metal wash only while
    // the fingertip is moving. Leave traffic and the room untouched.
    const drops = clamp(rain * 1.31) * out * (1 - .31 * s.blinds) * (.8 + .25 * near) * (1 - .18 * contact);
    const tint = (5220 + 3630 * near) * (1 - .52 * s.blinds) * (1 - .34 * contact);
    const gust = .014 * Math.sin(t * .62) + .017 * wind;
    // Two sections of metal return. Decorrelate them without a short
    // widening delay, which would cancel the treble on mono speakers.
    loop(0, 'gutter', 1.3)?.update(now, pose, s.blinds, left, drops * (.214 - .082 * wind), tint, .966 + gust, 1);
    loop(1, 'gutter', 8.93)?.update(now, pose, s.blinds, right, drops * (.172 + .11 * wind), tint * .74, 1.053 - gust, 1);
    // The bad bearing is conducted through the subfloor. Its direction is
    // much broader than the two exposed sections of sill.
    const spin = washerSpin(t);
    const drum = washerRunning(s) ? block * (.41 + .59 * out) * spin : 0;
    loop(2, 'drum', 3.75)?.update(now, pose, s.blinds, wall, .142 * drum, 534, .43 + .57 * spin, .61);
    const bogie = railBed(pose, train, speed);
    this.motor[0] = bogie.x;
    loop(3, 'railbed', 3.4)?.update(now, pose, s.blinds, this.motor, .975 * out * rail * bogie.level,
      1490 + speed * 187, bogie.rate, 1);
  }
  dispose() {
    for (const layer of this.loops) layer?.dispose();
    this.loops.length = 0;
  }
}

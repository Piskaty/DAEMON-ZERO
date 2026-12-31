import { floorHeight } from './body';
import type { LiquidMotion } from './carry';
import { offset } from './frameUniforms';
import { blockers, clamp, deskAngle, origin, rayScalar, type Vec } from './space';
import { locations, type CoffeeSpill, type Flat } from './state';

// Drag is negligible during the first half second. The launch elevation
// depends on the escaping volume. The shader follows this same parabola.
export const rise = .118;
export const momentum = .0065;
export function flight(height: number, ml: number) {
  const vy = rise + momentum * ml;
  return (vy + Math.sqrt(vy * vy + 19.62 * height)) / 9.81;
}

// Test raised surfaces before the floor. Keep the footprint clear of the
// sink, appliances, radiator, cat, keyboard, hard edges and upholstered
// furniture. A ray crossing a cupboard cannot hit the floor behind it.
export function landing(from: Vec, vx: number, vz: number, ml: number): Vec | undefined {
  const at = (height: number): Vec => {
    const t = flight(from[1] - height, ml);
    return [from[0] + t * vx, height, from[2] + t * vz];
  };
  if (from[1] > locations.counter[1]) {
    const p = at(locations.counter[1]);
    if (p[0] > -3.58 && p[0] < -3.337 && p[2] > .122 && p[2] < .638) return p;
  }
  if (from[1] > locations.desk[1]) {
    const p = at(locations.desk[1]);
    const c = Math.cos(deskAngle), s = Math.sin(deskAngle);
    const u = (p[0] - origin[0]) * c + (p[2] - origin[2]) * s;
    const v = (p[2] - origin[2]) * c - (p[0] - origin[0]) * s;
    if (u > -.81 && u < -.465 && v > .083 && v < .389) return p;
  }
  if (from[1] > locations.sill[1]) {
    const p = at(locations.sill[1]);
    if (p[0] > -1.164 && p[0] < -.625 && p[2] > -2.877 && p[2] < -2.677) return p;
  }
  const p = at(floorHeight(at(0)));
  if (Math.abs(p[0]) > 3.88 || Math.abs(p[2]) > 2.88 || p[1] !== floorHeight(p)) return;
  const dx = p[0] - from[0], dy = p[1] - from[1], dz = p[2] - from[2];
  for (const obstacle of blockers) if (rayScalar(from, dx, dy, dz, obstacle) < 1) return;
  return p;
}

type Movement = Pick<LiquidMotion, 'waveX' | 'waveZ' | 'wave' | 'speedX' | 'speedZ'>;
type Cue = (name: 'slosh' | 'spill', at: Vec, pitch: number, gain: number) => void;

export class SpillMotion {
  private lastCrest = -10;
  private quiet = true;
  private lastFastStep = -10;
  private due?: CoffeeSpill;

  advance(s: Flat, motion: Movement, mug: Vec, speed: number, free: boolean, cue: Cue) {
    const { time } = s;
    // A reloaded mark is already part of the room. Never replay a
    // historical impact, even on the first frame after a long pause.
    if (this.due && this.due !== s.spill) this.due = undefined;
    if (this.due) {
      const { at, from, to, ml } = this.due;
      if (time - at >= flight(from[1] - to[1], ml)) {
        this.due = undefined;
        cue('spill', to, 1.16 - .014 * ml, .82 + ml * .023);
      }
    }
    if (!free || s.cup !== 'hand' || !s.sips) {
      this.lastFastStep = -10;
      this.quiet = false;
      return false;
    }
    if (speed >= 1.77 && speed < 3.1) this.lastFastStep = time;
    const level = s.sips - s.shortfall;
    const crest = motion.wave;
    if (crest < .264) this.quiet = true;
    const audible = time - this.lastFastStep < .44 || (crest > .55 && speed < .6);
    if (this.quiet && audible && crest > .405 && time - this.lastCrest > .413 && level > .73) {
      this.lastCrest = time;
      this.quiet = false;
      cue('slosh', mug, 1.17 - level * .053, clamp(.376 * level * crest, .31, .87));
    }
    // A new full cup has 23 mm of headroom at a 47.7 mm inner radius.
    // A fast approach plus a crest travelling outwards can clear it.
    // Once that happens the character compensates for this cup.
    if (time - this.lastFastStep > .31 || level < 3.64 || (s.spill && s.spill.at >= s.poured)) return false;
    const excess = crest * (.042 + .001428 * level) - (.111 - .022 * level);
    if (excess < .0019 || crest < .001) return false;
    const x = motion.waveX / crest, z = motion.waveZ / crest;
    const forward = x * motion.speedX + z * motion.speedZ;
    if (forward < -.16 || forward > 3.5) return false;
    const ml = clamp(2.4 + excess * 760, 3.9, 16);
    const from: Vec = [mug[0] + .052 * x, mug[1] + .127, mug[2] + .052 * z];
    const waveSpeed = Math.sqrt(19.62 * excess) + .38;
    const to = landing(from, motion.speedX * .79 + x * waveSpeed, motion.speedZ * .79 + z * waveSpeed, ml);
    if (!to) return false;
    this.due = s.spill = { at: time, ml, from, to };
    s.shortfall += ml / 133;
    return true;
  }

  write(data: Float32Array, s: Flat) {
    const i = offset.spillStart, j = offset.spillEnd;
    const spill = s.spill;
    if (!spill || s.time < spill.at || s.time - spill.at > 256) {
      data[j + 3] = 0;
      return;
    }
    data.set(spill.from, i);
    data.set(spill.to, j);
    data[i + 3] = s.time - spill.at;
    data[j + 3] = spill.ml;
  }
}

import { offset } from './frameUniforms';
import { gravity, strike } from './sink';
import { clamp, mix, range, type Vec } from './space';
import type { Flat } from './state';

// The wrist rolls inward around its long axis. Keep the low edge of the
// lip fixed while tipping so parcels already in the air keep their paths.
const lip: Vec = [-3.584, 1.122, -.411];
const dx = lip[0] - strike[0], dz = lip[2] - strike[2];
const heading = Math.atan2(dz, dx);
const launch = .385;
const flight = (Math.sqrt(launch ** 2 + 2 * gravity * (lip[1] - strike[1])) - launch) / gravity;
const horizontal = Math.hypot(dx, dz) / flight;
const rise = .086, tail = .156, lead = .61;
export const basinJet = { lip, heading, launch, horizontal, flight, rise, tail, lead } as const;

// Volume below a horizontal plane through the low edge of the tilted
// tapered cup. Each horizontal slice in cup space is a circular segment.
// Invert this small, monotonic table instead of clipping the liquid at
// the lip or computing the integral for every vertex.
const levels = 96, slices = 32;
let capacity: Float32Array | undefined;

function servingsBelow(level: number, tangent: number) {
  let sum = 0;
  for (let j = 0; j < slices; j++) {
    const h = (j + .5) / slices;
    const radius = .041 + .007 * h;
    const edge = (level - .112 * h) / (radius * tangent);
    if (edge >= 1) sum += Math.PI * radius * radius;
    else if (edge > -1) sum += radius * radius * (Math.acos(-edge) + edge * Math.sqrt(1 - edge * edge));
  }
  // One serving is 133 mL, consistent with the carafe's 532 mL draw.
  return sum * .112 / (slices * .000133);
}

function capacities() {
  const table = new Float32Array(levels + 1);
  for (let i = 0; i < levels; i++) {
    const tangent = Math.tan(i * Math.PI / (2 * levels));
    table[i] = servingsBelow(.112 - .048 * tangent, tangent);
  }
  return table;
}

// Before the jet separates and while reversing an interrupted roll, the
// plane falls below the lip. Solve once for the whole mesh, preserving
// the amount still in the cup through the change of orientation.
function freeLevel(dose: number, roll: number, flowing: boolean) {
  if (!dose || roll < .001 || roll > 1.507) return 0;
  const tangent = Math.tan(roll);
  let lo = -.041 * tangent, hi = .112 - .048 * tangent;
  if (flowing) return hi;
  for (let i = 0; i < 10; i++) {
    const middle = (lo + hi) / 2;
    if (servingsBelow(middle, tangent) > dose) hi = middle;
    else lo = middle;
  }
  return mix(.002 + .022 * dose, (lo + hi) / 2, range(roll, 0, .13));
}

export function drainAngle(servings: number) {
  const table = capacity ??= capacities();
  let lo = 0, hi = levels;
  while (hi > lo + 1) {
    const mid = (lo + hi) >> 1;
    if (table[mid]! >= servings) lo = mid;
    else hi = mid;
  }
  const portion = (table[lo]! - servings) / Math.max(1e-8, table[lo]! - table[hi]!);
  return (lo + clamp(portion)) * Math.PI / (2 * levels);
}

// Integrate the smoothed flow, including a partial leading or trailing
// edge. A frame crossing the last drop must still transfer its volume.
const integrated = (x: number) => x * x * x * (1 - .5 * x);
export function drained(time: number, span: number) {
  const total = span - .5 * (rise + tail);
  if (time <= 0) return 0;
  if (time >= span) return 1;
  if (time < rise) return rise * integrated(time / rise) / total;
  if (time > span - tail) return 1 - tail * integrated((span - time) / tail) / total;
  return (time - .5 * rise) / total;
}

type Contact = (event: 'tip' | 'stop' | 'wash', duration: number, strength: number, water: number) => void;
type Grip = { mug: Vec; turn: number };

export class MugDrain {
  active = false;
  roll = 0;
  private started = -Infinity;
  private release = Infinity;
  private recovery = 0;
  private dose = 0;
  private span = 0;
  private end = 0;
  private landed = 0;
  private impact = 0;
  private washing = false;
  private falling = false;
  private rate = 0;
  private instant = false;
  private level = 0;

  get airborne() { return this.falling || this.impact > .003; }

  begin(s: Flat, reduced: boolean) {
    if (this.active || this.falling || s.cup !== 'hand' || s.sips <= s.shortfall) return false;
    this.dose = s.sips - s.shortfall;
    this.span = .38 + .84 * (this.dose / 4) ** .72;
    this.rate = this.dose * .000133 / (this.span - .5 * (rise + tail));
    this.end = this.span;
    this.landed = 0;
    this.active = true;
    this.level = 0;
    this.instant = reduced;
    this.started = reduced ? s.time - (lead + this.span + .8) : s.time;
    this.release = Infinity;
    this.recovery = .476;
    return true;
  }

  cancel(s: Flat) {
    if (!this.active || this.release < Infinity) return;
    const age = Math.max(0, s.time - this.started);
    if (age >= lead + this.span + .12) return;
    this.end = clamp(age - lead, 0, this.span);
    this.release = s.time;
    // Let movement resume immediately. The elbow keeps drawing back
    // while the first step unloads the arm, so a full extension doesn't
    // snap to the chest as soon as the last parcel separates.
    this.recovery = .011 + .307 * range(age, 0, .35);
  }

  advance(s: Flat, dt: number, water: number, sound: Contact) {
    if (!this.active && !this.falling && !s.basinFilm && !this.impact) return false;
    const time = s.time;
    const age = time - this.started - lead;
    const arrival = age - flight;
    let persist = false;
    let added = 0;
    if (this.active || this.falling) {
      const emitted = this.dose * drained(Math.min(age, this.end), this.span);
      const remaining = this.dose - emitted;
      if (this.active) {
        s.sips = Math.ceil(remaining);
        s.shortfall = s.sips - remaining;
        const returning = time - Math.min(this.release, this.started + lead + this.span + .12);
        if (returning >= this.recovery) {
          this.active = false;
          this.roll = this.level = 0;
          persist = true;
        }
      }
      const landed = this.dose * drained(Math.min(arrival, this.end), this.span);
      added = Math.max(0, landed - this.landed);
      if (landed > 0 && !this.landed) {
        sound('tip', this.end, clamp(.2 + this.rate * 1620), water);
        s.basinAt = time;
      }
      if (this.falling && arrival >= this.end && this.end < this.span && landed > 0)
        sound('stop', 0, 0, water);
      this.landed = landed;
      this.falling = age > 0 && this.end > 0 && arrival < this.end;
    }
    // Water striking a fresh puddle scatters the coffee. A later wash
    // can dissolve the residue even after the basin has dried or reloaded.
    if (water > .03 && !this.washing && s.basinFilm > .003 && !added)
      sound('wash', 0, s.basinFilm, water);
    this.washing = water > .03;
    const before = s.basinFilm;
    // Expose each part of the incoming stream only to the wash after
    // its arrival. Applying a whole frame of wash to the last parcel
    // would leave much less pigment on a slow machine.
    const wash = 3.64 * water * dt;
    const retained = wash > 0 ? -Math.expm1(-wash) / wash : 1;
    s.basinFilm = clamp(before * Math.exp(-wash) + added * 1.68 * retained);
    if (s.basinFilm < .002 && !added) {
      if (before) persist = true;
      s.basinFilm = 0;
    }
    this.impact = this.instant ? 0 :
      Math.max(this.impact * Math.exp(-dt * 19), clamp(added * .26 / Math.max(dt, .001)));
    if (this.impact < .003) this.impact = 0;
    return persist;
  }

  pose(out: Grip, s: Flat) {
    if (!this.active || this.instant) return;
    const t = Math.min(s.time, this.release) - this.started;
    const returning = s.time - Math.min(this.release, this.started + lead + this.span + .12);
    const outOfBowl = range(returning, 0, this.recovery);
    const lift = range(t, 0, .396) * (1 - outOfBowl);
    const remaining = Math.max(0, s.sips - s.shortfall);
    const finish = .21 * range(t - lead, this.span, this.span + .12);
    this.roll = (drainAngle(remaining) + finish) * range(t, .228, lead) *
      (1 - range(returning, 0, this.recovery * .85));
    this.level = freeLevel(remaining, this.roll, t >= lead && returning <= 0);
    const c = Math.cos(this.roll), sn = Math.sin(this.roll);
    const reach = .048 * c + .126 * sn;
    // Approach from above the inverted dish on the draining rack. Meet
    // the fixed launch point only as the first coffee reaches the lip.
    const overRack = .024 * (1 - range(t, .433, lead));
    const y = lip[1] - .126 * c + .048 * sn + overRack;
    const p = out.mug;
    p[0] = mix(p[0], lip[0] + Math.cos(heading) * reach, lift);
    p[1] = mix(p[1], y, lift) + .072 * Math.sin(Math.PI * lift);
    p[2] = mix(p[2], lip[2] + Math.sin(heading) * reach, lift);
    out.turn += Math.atan2(Math.sin(heading - out.turn), Math.cos(heading - out.turn)) * lift;
  }

  write(data: Float32Array, s: Flat) {
    const i = offset.mugDrain, j = offset.basinWash;
    data[offset.lag + 3] = this.level;
    data[i] = this.roll;
    data[i + 1] = this.falling ? s.time - this.started - lead : -1;
    data[i + 2] = this.end;
    data[i + 3] = this.rate;
    data[j] = s.basinFilm;
    data[j + 1] = clamp(s.time - s.basinAt, 0, 40);
    data[j + 2] = this.impact;
    data[j + 3] = this.span;
  }
}

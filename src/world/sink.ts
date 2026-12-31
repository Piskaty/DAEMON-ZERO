import { clamp, ease, type Target, type Vec } from './space';

// Galley coordinates are (right, up, out from the backsplash).
export const basin = {
  x: .337, z: .385, nozzle: 1.168, drainX: .199, drainZ: .408,
  hot: .21, cold: .47, back: .119, floor: .785, slope: .022,
} as const;
export const outlet: Vec = [basin.z - 4, basin.nozzle, -basin.x];
export const strike: Vec = [outlet[0], basin.floor + (basin.x - basin.drainX) * basin.slope, outlet[2]];
export const waste: Vec = [basin.drainZ - 4, basin.floor, -basin.drainX];
const hot: Vec = [basin.back - 4, 1.03, -basin.hot];
const cold: Vec = [basin.back - 4, 1.03, -basin.cold];

// Keep the stem aimable without the spout stealing either handle. The
// bottom target ends at the lip so looking down over the counter works.
export const sinkTargets: Target[] = [
  { id: 'hot', center: hot, size: [.212, .172, .206], reach: 1.66, angle: 0 },
  { id: 'cold', center: cold, size: [.212, .172, .206], reach: 1.66, angle: 0 },
  { id: 'tap', center: [-3.879, 1.123, -basin.x], size: [.08, .268, .069], reach: 1.67, angle: 0 },
  { id: 'tap', center: [-3.75, 1.286, -basin.x], size: [.337, .123, .086], reach: 1.67, angle: 0 },
  { id: 'tap', center: [outlet[0], 1.183, -basin.x], size: [.069, .131, .069], reach: 1.67, angle: 0 },
  { id: 'tap', center: [outlet[0], 1.066, -basin.x], size: [.064, .119, .061], reach: 1.67, angle: 0 },
  { id: 'tap', center: [-3.59, .925, -basin.x], size: [.434, .206, .49], reach: 1.55, angle: 0 },
];
export const basinTarget = sinkTargets[sinkTargets.length - 1]!;

// The aerator supplies up to 5.7 L/min. A parcel's age determines its
// vertical speed, distance and section. Pressure changes travel with it.
export const gravity = 9.81, exitSpeed = .89, litresPerMinute = 5.7;
const height = outlet[1] - strike[1];
function flight(speed: number) {
  return (Math.sqrt(speed * speed + 2 * gravity * height) - speed) / gravity;
}
export const travelTime = flight(exitSpeed);
export const dripSpeed = .09, dripTime = flight(dripSpeed);
export const parcels = 24;
const interval = travelTime / (parcels - 1);
const releases = [.177, .639, 1.58];

// The valves are local to the current session, independent of mains power.
// Integrate on the room clock so pause, F10 and low frame rates never
// advance the splash ahead of its sound or cut off the jet in mid-air.
export class Sink {
  // The second half retains impact pressures for droplets already
  // airborne above the bowl, independently of flow through the waste.
  readonly history = new Float32Array(parcels * 2);
  private wantHot = false;
  private wantCold = false;
  private openingHot = 0;
  private openingCold = 0;
  private last = 0;
  private remainder = 0;
  private residual = Infinity;
  private charged = false;
  private inFlight = 0;
  hot = 0;
  cold = 0;
  flow = 0;
  impact = 0;
  drain = 0;
  wet = 0;
  warmth = 0;
  dropAge = 1;
  ringAge = 1;
  drip = 0;
  get on() { return this.wantCold || this.wantHot; }
  get airborne() { return this.inFlight > 0 || this.dropAge < dripTime || this.ringAge < .12; }
  get visible() { return this.on || this.inFlight > 0 || this.wet > 0 || this.residual < 2 || this.drain > 0; }

  hint(id: string) {
    if (id === 'hot') return this.wantHot ? 'Turn off hot water' : 'Turn on hot water';
    if (id === 'cold') return this.wantCold ? 'Turn off cold water' : 'Turn on cold water';
    if (id === 'tap') return this.on ? 'Turn off tap' : 'Turn on tap';
    return '';
  }

  toggle(id: 'hot' | 'cold' | 'tap', now: number) {
    if (!this.visible) this.last = now;
    const at = id === 'hot' || (id === 'tap' && this.wantHot && !this.wantCold) ? hot : cold;
    if (id === 'hot') this.wantHot = !this.wantHot;
    else if (id === 'cold') this.wantCold = !this.wantCold;
    else {
      this.wantCold = !this.on;
      this.wantHot = false;
    }
    return at;
  }

  advance(now: number, reduced: boolean) {
    this.drip = 0;
    if (!this.visible || now <= this.last) return;
    const elapsed = now - this.last;
    this.remainder += Math.min(20, elapsed);
    this.last = now;
    while (this.remainder >= interval) {
      this.remainder -= interval;
      this.step(reduced);
    }
    if (elapsed > .25) this.drip = 0;
  }

  private step(reduced: boolean) {
    const turn = reduced ? 1 : interval / .225;
    this.openingHot = clamp(this.openingHot + (this.wantHot ? turn : -turn));
    this.openingCold = clamp(this.openingCold + (this.wantCold ? turn : -turn));
    this.hot = ease(this.openingHot);
    this.cold = ease(this.openingCold);
    const demand = this.hot + this.cold;
    const supply = Math.min(1, .84 * demand);
    this.flow += (supply - this.flow) * .263;
    if (!supply && this.flow < .006) this.flow = 0;
    this.history.copyWithin(1, 0, this.history.length - 1);
    this.history[0] = this.flow;
    this.inFlight = this.flow ? this.history.length : Math.max(0, this.inFlight - 1);
    this.impact = this.history[parcels - 1]!;
    this.drain += (this.impact - this.drain) * (this.impact > this.drain ? .038 : .019);
    if (!this.impact && this.drain < .001) this.drain = 0;
    const heat = demand > 0 ? this.hot / demand : 0;
    this.warmth += (heat - this.warmth) * interval * (heat > this.warmth ? .64 : 1.3);
    this.wet = clamp(this.wet + interval * (this.impact > .005 ? 4.7 * this.impact : -.086));

    // Let the wire gauze empty after closing. A newly opened valve catches
    // the hanging drop, without replaying the old drip on the next close.
    if (this.flow > .07) {
      this.charged = true;
      this.residual = Infinity;
    } else if (this.charged && !this.flow) {
      this.charged = false;
      this.residual = 0;
    }
    this.dropAge = 1;
    this.ringAge = Math.min(1, this.ringAge + interval);
    if (reduced) this.residual = Infinity;
    if (this.residual > 2) return;
    this.residual += interval;
    for (let i = 0; i < releases.length; i++) {
      const age = this.residual - releases[i]!;
      if (age >= -.172 && age < dripTime) this.dropAge = age;
      else if (age >= dripTime && age < dripTime + interval) {
        this.ringAge = age - dripTime;
        this.drip = 1 - .19 * i;
        this.wet = Math.max(.22, this.wet);
      }
    }
  }
}

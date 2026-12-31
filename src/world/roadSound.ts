import { busPosition } from './railEvents';
import { range, type Vec } from './space';

type TyreNoise = (cue: 'spray' | 'pressure', at: Vec, pitch: number, gain: number) => void;

// Keep the same point alive for the life of each sound. The splash
// travels with the wheel through the bay and recedes round the corner.
export class RoadSound {
  cab: Vec = [0, -12.86, -8.22];
  bus: Vec = [0, -12.52, -6.257];
  load = 0;
  private last = -1;

  update(t: number, rain: number, emit: TyreNoise) {
    const last = this.last;
    this.last = t;
    const prevCab = this.cab[0], prevBus = this.bus[0];
    // Same path as cabPosition in streets.ts. Both vehicles turn around
    // outside the block, well beyond audible range.
    const cab = this.cab[0] = 96 - ((t * 5.2 + 48) % 192);
    const bus = this.bus[0] = busPosition(t);
    const phase = t % 49;
    this.load = (1 - range(Math.abs(bus), 9, 32)) *
      (.37 + .31 * range(15 - phase, 0, 4) + .63 * range(phase - 23, 0, 2.4));
    if (last < 0 || last >= t || t - last > .2) return;
    const spray = range(rain, .09, .83);
    if (spray) {
      if (prevCab > 6.72 && cab <= 6.72) emit('spray', this.cab, 1.04, 1.82 * spray);
      if (prevBus < -12.73 && bus >= -12.73) emit('spray', this.bus, .83, 1.52 * spray);
      if (prevBus < 3.75 && bus >= 3.75) emit('spray', this.bus, .94, 1.27 * spray);
    }
    const a = last % 49;
    if (a < 14.93 && phase >= 14.93) emit('pressure', this.bus, .82, 1.31);
    if (a < 22.88 && phase >= 22.88) emit('pressure', this.bus, 1.14, 1.13);
  }
}

import { range, type Vec } from './space';

// A quiet approach within whisker range earns one inspection. Standing
// still or hovering on the threshold shouldn't keep waking the animal.
export class CatScent {
  private near = false;
  private start = -Infinity;
  private ready = -Infinity;
  private release = Infinity;
  private heard = 0;
  ears = 0;
  eyes = 0;
  head = 0;
  reach = 0;
  inhale = 0;
  blink = 0;
  sound = 0;
  readonly nose: Vec = [0, 0, 0];

  get inspecting() {
    return this.start !== -Infinity;
  }

  reset() {
    this.near = false;
    this.start = this.ready = -Infinity;
    this.release = Infinity;
    this.heard = this.sound = 0;
    this.ears = this.eyes = this.head = this.reach = this.inhale = this.blink = 0;
  }

  advance(time: number, age: number, distance2: number, facing: boolean, busy: boolean) {
    this.sound = 0;
    if (!facing || distance2 > .397 ** 2) this.near = false;
    if (!this.near && facing && distance2 < .33 ** 2 && age > 3.04 && time > this.ready) {
      this.near = true;
      if (!busy) {
        this.start = time;
        this.ready = time + 5.8;
        this.release = Infinity;
        this.heard = 0;
      }
    }
    if (this.start === -Infinity) return;
    if (!this.near || busy) this.release = Math.min(this.release, time);
    const t = Math.min(this.release, time) - this.start;
    const stay = 1 - range(time - this.release, .0, .312);
    this.ears = (range(t, .034, .16) - range(t, .86, 1.57)) * stay;
    this.eyes = (range(t, .105, .29) - range(t, 1.91, 2.57)) * stay;
    this.head = (range(t, .174, .618) - range(t, 1.73, 2.67)) * stay;
    this.reach = (range(t, .231, .689) - range(t, 1.09, 1.67)) * stay;
    this.blink = .86 * (range(t, 1.21, 1.49) - range(t, 1.65, 2.16)) * stay;
    // Two short, unequal draws through the nose. Cue each separately
    // so retreating or offering a hand can interrupt the second one.
    const a = t - .527, b = t - .844;
    this.inhale = (range(a, .0, .091) - range(a, .091, .249) +
      .78 * (range(b, .0, .079) - range(b, .079, .213))) * stay;
    const phase = b >= 0 ? 2 : a >= 0 ? 1 : 0;
    if (phase > this.heard && this.release === Infinity) this.heard = this.sound = phase;
    if (t >= 2.67 || stay === 0) this.start = -Infinity;
  }
}

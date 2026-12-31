import type { CatTouch } from './catTouch';
import { clamp, range, type Vec } from './space';

// A complete exchange leaves the cat ready to wash the fur the visitor
// disturbed. A quiet visitor can see a longer, sleepier version. Start
// at most one spontaneous pass per visit and never resume an old one
// after a camera cut. Input always takes priority over grooming.
export class CatRest {
  private visitor = Infinity;
  private finished = -Infinity;
  private waiting = true;
  private start = -Infinity;
  private release = Infinity;
  private pace = 1;
  private repeat = false;
  private licked = -Infinity;
  private brushed = -Infinity;
  private tucked = -Infinity;
  private bearing = 0;
  private turned = -Infinity;
  private side = 0;
  nest = 0;
  dip = 0;
  ear = 0;
  peek = 0;
  stir = 0;
  wrist = 0;
  jaw = 0;
  tongue = 0;
  draw = 0;
  alternate = 0;
  lick = false;
  damp = 0;
  streak = 0;
  trail = 0;
  brush = false;
  land = false;
  weight = 0;
  lift = 0;
  cover = 0;
  contact = 0;
  bend = 0;
  brace = 0;
  fold = 0;
  readonly pad: Vec = [0, 0, 0];

  reset(time: number) {
    this.visitor = Infinity;
    this.finished = time;
    this.start = -Infinity;
    this.release = Infinity;
    this.waiting = true;
    this.licked = this.brushed = this.tucked = -Infinity;
    this.turned = -Infinity;
    this.side = this.ear = this.peek = this.stir = 0;
    this.nest = this.dip = 0;
    this.brush = this.land = this.lick = this.repeat = false;
    this.wrist = this.jaw = this.tongue = this.draw = this.alternate = 0;
    this.damp = this.streak = this.trail = 0;
    this.weight = this.lift = this.cover = this.contact = this.bend = this.brace = this.fold = 0;
  }

  // A visitor shifting sideways within whisker range can earn one
  // drowsy glance. Ignore small drift and don't repeat the greeting.
  nearby(time: number, dt: number, bearing: number, quiet: boolean) {
    if (!quiet) this.bearing = bearing;
    if (dt > 0) {
      const shift = bearing - this.bearing;
      this.bearing += shift * (1 - Math.exp(-dt * 3.42));
      if (Math.abs(shift) > .132 && time - this.turned > 6.7) {
        this.turned = time;
        this.side = Math.sign(shift);
      }
    }
    const t = time - this.turned;
    this.ear = this.side * .292 * (range(t, .037, .149) - range(t, .243, .849));
    this.peek = .434 * (range(t, .145, .341) - range(t, .729, 1.32));
    this.stir = .152 * (range(t, .236, .48) - range(t, .794, 1.57));
  }

  advance(time: number, seen: number, facing: boolean, alarm: boolean, touch?: CatTouch) {
    this.brush = this.land = this.lick = false;
    // Let the coat dry on the room clock, including after an interruption.
    this.damp = range(time - this.licked, .0, .17) - range(time - this.licked, .66, 13.27);
    this.streak = range(time - this.brushed, .0, .14) - range(time - this.brushed, .36, 8.53);
    // Nestle the chin into the freshly washed paw. A little rebound
    // before settling, then a slow return to a neutral sleeping pose.
    const settled = time - this.tucked;
    this.nest = range(settled, .054, 1.12) - range(settled, 33.26, 40.64)
      + .058 * (range(settled, .769, 1.23) - range(settled, 1.24, 1.94));
    if (this.visitor !== seen) {
      this.visitor = seen;
      this.waiting = true;
    }
    const last = touch?.completed ?? -Infinity;
    const fresh = last > this.finished && last <= time && time - last < .33;
    if (touch?.active || fresh) this.waiting = false;
    if (fresh) this.finished = last;
    const spontaneous = this.waiting && time - seen > 8.36 && time - this.turned > 1.7;
    if (alarm || touch?.active) {
      this.release = Math.min(this.release, time);
    } else if (facing && !this.weight && (fresh || spontaneous)) {
      this.waiting = false;
      this.start = time;
      this.repeat = fresh && !!touch?.returned;
      this.release = Infinity;
      this.pace = fresh ? 1 : 1.13;
    }
    if (this.start === -Infinity) return;
    const t = (Math.min(this.release, time) - this.start) / this.pace;
    const stop = time - this.release;
    const returnHome = 1 - range(stop, .0, .318);
    // Bring the wrist under the tongue and draw it towards the chin.
    // Even on an interruption the tongue returns before the jaw closes.
    this.wrist = (range(t, .307, .721) - range(t, 1.091, 1.304)) * returnHome;
    this.dip = (range(t, .61, .937) - range(t, .951, 1.287)) * returnHome;
    this.jaw = .164 * (range(t, .602, .821) - range(t, 1.154, 1.333)) * (1 - range(stop, .071, .192));
    this.tongue = (range(t, .768, .929) - range(t, 1.076, 1.202)) * (1 - range(stop, .0, .109));
    this.draw = range(t, .912, 1.101) * this.tongue;
    if (t >= .912 && this.release === Infinity && this.licked < this.start) {
      this.licked = time;
      this.lick = true;
    }

    // After batting the visitor's finger, take a second, shorter swipe.
    // Plant the toes just once, after both passes across the cheek.
    const wash = t - .509;
    const another = this.repeat && wash >= 2.18;
    const pass = another ? .675 + (wash - 2.18) * 1.254 : wash;
    const finish = this.repeat && !another ? 0 : pass;
    this.alternate = this.repeat ? range(wash, 1.912, 2.493) - range(wash, 3.124, 3.569) : 0;
    const beat = range(t, .0, .518) - range(finish, 2.237, 2.927);
    this.weight = beat * returnHome;
    // Unload the elbow before raising the paw. Bend the head into the
    // short upward sweep, dwell, then slide down across the cheek.
    this.brace = (range(t, .041, .399) - range(finish, 2.045, 2.642)) * returnHome;
    const before = this.lift, load = this.contact;
    this.lift = (range(t, .215, .817) - range(finish, 1.925, 2.486)) * returnHome;
    this.cover = range(pass, .785, 1.28) - range(pass, 1.489, 2.075);
    this.bend = range(pass, .677, 1.437) - range(pass, 1.651, 2.177);
    this.contact = (range(pass, .86, 1.201) - range(pass, 1.786, 2.014)) * returnHome;
    this.fold = (range(pass, .914, 1.277) - range(pass, 1.646, 2.073)) * returnHome;
    if (this.contact > .03 && load <= .03 && this.release === Infinity) {
      this.brush = true;
      if (this.streak < .035) this.trail = 0;
      this.brushed = time - .14 * this.streak;
    }
    if (this.brushed >= this.start && this.contact > .03)
      this.trail = Math.max(this.trail, this.cover);
    this.land = before >= .027 && this.lift < .027;
    if (this.land && this.release === Infinity && this.brushed >= this.start) this.tucked = time;
    if (!returnHome || finish >= 2.927) {
      this.start = -Infinity;
      this.bend = this.cover = this.alternate = 0;
    }
  }
}

// A short inspiration followed by a longer, quieter expiration. The
// underlying phase is independent of head lift, so waking changes depth
// without interrupting the breath already in progress.
export function breathing(time: number) {
  const turns = time * .311 + .047 * Math.sin(time * .724) + .029 * Math.sin(time * 1.117);
  const phase = turns - Math.floor(turns);
  const fill = range(phase, 0, .386) - range(phase, .393, .958);
  const size = .895 + .066 * Math.sin(.512 * time) - .036 * Math.sin(.227 * time);
  return clamp(fill * size);
}

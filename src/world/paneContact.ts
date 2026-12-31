import { Condensation, type TracePoint } from './condensation';
import { paneZ, throughGlass } from './sight';
import { blinds, clamp, mix, range, type Pose, type Vec, type Vec4 } from './space';

// Offsets on the splayed hand relative to windowAnchor(0). The thumb
// barely grazes the glass. The heel of the palm stays off it.
const pads = [
  [.026, .004, .0093], [.007, .01, .0096], [-.012, .002, .0093],
  [-.031, -.014, .0081], [.069, -.08, .0085],
] as const;
const nearestBay = (x: number) => 1.6 * Math.round(x / 1.6);
const top = (slats: number) =>
  blinds.top - (blinds.count - 1) * mix(blinds.spacing, blinds.extended, slats) - .126;

export function withinReach(p: Pose, q: Vec, slats: number) {
  if (p.eye[2] > -2.175 || q[1] < 1.105 || q[1] > Math.min(top(slats), 2.035)) return false;
  const dx = q[0] - p.eye[0] + .103 * Math.cos(p.yaw);
  const dy = q[1] - p.eye[1] + .082;
  const dz = paneZ - p.eye[2] + .103 * Math.sin(p.yaw);
  return Math.abs(q[0] - nearestBay(q[0])) < .696 && dx * dx + dy * dy + dz * dz < .833 ** 2;
}

// One set of world-space samples drives the vertex rig, pressure,
// friction, the exposed glass and the signal out on the elevated line.
export class PaneContact {
  readonly field = new Condensation();
  readonly pad: Vec = [0, 0, paneZ + .0045];
  readonly hand: Vec4 = [0, 0, 0, 0];
  readonly signal: Vec4 = [0, 0, 0, 0];
  private path: TracePoint[] = [];
  private bay = 0;
  private began = -1;
  private lift = Infinity;
  private reply = Infinity;
  private duration = 1;
  private fogAt = -1;
  private choose = false;
  private traced = false;
  private touching = false;
  private initialX = 0;
  private initialY = 0;
  private wetAt = 0;
  private travel = 0;
  private elapsed = 0;
  private exitReach = 0;
  contactSound = false;
  answerSound = false;
  rubbing = 0;
  dryness = 0;

  get active() { return this.began >= 0; }
  get drawing() { return this.traced && this.active && this.lift === Infinity; }
  get responding() { return this.signal[0] > .1; }
  get replySeconds() { return this.duration; }
  get travelLength() { return this.travel; }

  reset() {
    this.cancel();
    this.field.reset();
    this.reply = Infinity;
    this.elapsed = 0;
    this.fogAt = -1;
    this.signal.fill(0);
    this.answerSound = false;
  }
  cancel() {
    this.began = -1;
    this.choose = this.traced = this.touching = this.contactSound = false;
    this.rubbing = this.dryness = this.travel = 0;
    this.hand.fill(0);
    this.path.length = 0;
  }
  begin(now: number, p: Pose, q: Vec, slats: number) {
    if (this.active || !withinReach(p, q, slats)) return false;
    this.bay = nearestBay(q[0]);
    this.initialX = this.pad[0] = q[0];
    this.initialY = this.pad[1] = q[1];
    this.began = now;
    this.lift = Infinity;
    this.choose = true;
    return true;
  }

  private leave(now: number, allowEcho: boolean) {
    if (this.lift !== Infinity) return;
    this.lift = now;
    this.exitReach = this.hand[0];
    this.touching = false;
    if (allowEcho && this.traced && this.travel > .112 && this.field.remember(this.path)) {
      this.reply = now + .78;
      this.duration = clamp((this.path.at(-1)!.t - this.path[0]!.t) * .79, .84, 3.2);
      this.signal.fill(0);
    }
  }

  private answer(now: number, powered: boolean, still: boolean) {
    this.answerSound = false;
    if (!Number.isFinite(this.reply)) return;
    const age = now - this.reply, settle = age - this.duration;
    if (!powered || settle >= 8.5) {
      this.reply = Infinity;
      this.signal.fill(0);
      return;
    }
    this.answerSound = age >= 0 && this.elapsed < this.reply;
    this.signal[0] = range(age, 0, still ? .49 : .19) * (1 - range(settle, 7.98, 8.5));
    this.signal[1] = still ? 1 : clamp((age - .25) / this.duration);
    this.signal[2] = Math.max(0, age);
    this.signal[3] = range(settle, .48, .98);
  }

  advance(now: number, p: Pose, slats: number, held: boolean, free: boolean, still: boolean,
          powered: boolean, exhale: number) {
    if (now < this.elapsed) this.reset();
    const dt = clamp(now - this.elapsed, 0, .13);
    this.field.advance(now);
    this.answer(now, powered, still);
    this.elapsed = now;
    this.contactSound = false;
    this.rubbing = 0;
    const close = p.eye[2] - paneZ;
    const q = free && close < .95 ? throughGlass(p, slats) : undefined;
    // The cone of warm air intersects the glass slightly below eye level.
    // Fog is deposited on the pane, so it remains there after turning away.
    if (q && exhale > 0 && close < .646 && now >= this.fogAt && Math.abs(q[0] - p.eye[0]) < .46) {
      const strength = exhale * (1 - range(close, .36, .646));
      const scatter = .102 + close * .19;
      this.field.fog(q[0], q[1] - .092, scatter, scatter * .74, strength * .76);
      this.fogAt = now + .112;
    }
    if (!this.active) return;
    const age = now - this.began;
    if (age < 0 || !free) return this.cancel();
    const [oldX, oldY] = this.pad;
    const oldAngle = this.hand[2];
    if (!q || !withinReach(p, q, slats) || Math.abs(q[0] - this.bay) > .71 ||
        (!held && this.traced) || age >= 15) this.leave(now, powered);
    if (this.lift < Infinity || !q) {
      this.hand[0] = this.exitReach * (1 - range(now - this.lift, 0, .376));
      if (still || this.hand[0] < .002) this.cancel();
      return;
    }

    // A tap makes one pass with all four fingers. A sustained press
    // leaves just the index pad extended by the time it meets the glass.
    const reach = still ? .19 : .363;
    if (this.choose && (!held || age >= .183)) {
      this.choose = false;
      this.traced = held;
      this.field.fog(q[0], q[1] - .038, .355, .291, .92);
    }
    this.hand[0] = still ? 0 : range(age, 0, reach);
    this.hand[1] = this.traced ? range(age, .177, reach) : .15 * (1 - this.hand[0]);
    let x = this.initialX, y = this.initialY;
    const progress = range(age, reach, reach + .615);
    if (this.traced) {
      const dx = q[0] - oldX, dy = q[1] - oldY;
      const weight = Math.min(1 - Math.exp(-dt * 36), 1.19 * dt / Math.max(.001, Math.hypot(dx, dy)));
      x = oldX + weight * dx;
      y = oldY + weight * dy;
    } else if (!this.choose) {
      const half = .153, center = clamp(this.initialX, this.bay - .49, this.bay + .49);
      x = center + half * (progress * 2 - 1);
      y += .042 * Math.sin(Math.PI * progress) - .024 * progress;
    }
    this.pad[0] = x;
    this.pad[1] = Math.min(y, top(slats));
    const angle = -.183 - .32 * (x - p.eye[0]) + (this.traced ? .0 : .38 * (.5 - progress));
    this.hand[2] = angle;
    if (age < reach || this.choose) return;
    const initial = !this.touching;
    const ax = initial ? x : oldX, ay = initial ? this.pad[1] : oldY;
    const dist = Math.hypot(ax - x, ay - this.pad[1]), speed = dist / Math.max(.001, dt);
    this.hand[3] = .66 + .34 * (1 - range(speed, .17, .81));
    this.touching = true;
    this.contactSound = initial;
    if (initial) this.wetAt = now;
    if (this.traced) {
      if (initial || dist > .0001) {
        // Sample just ahead of the contact patch. The point underneath
        // the pad is already dry even when moving onto untouched glass.
        const lead = .012 / Math.max(.0001, dist);
        this.dryness = this.field.exposed(x + (x - ax) * lead, this.pad[1] + (this.pad[1] - ay) * lead);
        this.field.drag(ax, ay, x, this.pad[1], .00965 * this.hand[3]);
        this.travel += dist;
        const last = this.path.at(-1);
        if (!last || Math.hypot(x - last.x, this.pad[1] - last.y) > .0026)
          this.path.push({ x, y: this.pad[1], t: now });
      }
      if (this.travel > .02 && now - this.wetAt > .089) {
        this.field.fog(x, this.pad[1], .187, .17, .8);
        this.wetAt = now;
      }
      this.rubbing = range(speed, .034, .39);
    } else {
      const c = Math.cos(angle), s = Math.sin(angle), c0 = Math.cos(oldAngle), s0 = Math.sin(oldAngle);
      for (const [u, v, r] of pads) {
        this.field.drag(ax + c0 * u - s0 * v, ay + s0 * u + c0 * v,
          x + c * u - s * v, this.pad[1] + s * u + c * v, r, u > .05 ? .38 : .97);
      }
      if (progress === 1) this.leave(now, false);
    }
  }
}

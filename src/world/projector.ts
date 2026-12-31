import { cameraBasis } from './visibility';
import { bounds, clamp, mix, range, rotate, scale, add, forward, type Pose, type Vec } from './space';

// A paired lens on a window clamp. A relay prism rights the image before
// it reaches the room. Both objectives clear the moving blind.
export const lanternStand: Vec = [-1.697, 1.034, -2.58];
export const lanternYaw = -.263;
export const lanternTilt = .053;
export const projectorBox = bounds(lanternStand, [.329, .299, .43], lanternYaw);
const mount: Pose = { eye: add(lanternStand, rotate([-.017, 0, -.151], lanternYaw)), yaw: .26, pitch: -.07 };
export const pickupOrigin = mount.eye;
export const pickup: Pose = { ...mount, eye: add(mount.eye, scale(forward(mount), .051)) };
export const aperture = add(lanternStand, rotate([0, .0093, .214], lanternYaw));
export const throwPose: Pose = { eye: aperture, yaw: Math.PI + lanternYaw, pitch: lanternTilt };

function opticalBasis(p: Pose, halfHeight: number, aspect: number) {
  const look: Vec = [0, 0, 0], right: Vec = [0, 0, 0], up: Vec = [0, 0, 0];
  cameraBasis(p, look, right, up);
  return new Float32Array([
    ...p.eye, 1, ...look, 0, ...scale(right, 1 / (aspect * halfHeight)), 0, ...scale(up, 1 / halfHeight), 0,
  ]);
}

export const outsideCamera = opticalBasis(pickup, Math.tan(Math.PI / 10), 1.97);
export const throwCamera = opticalBasis(throwPose, .354, 1.97);
const magnification = [ .62, .78, 1, 1.18 ] as const;

// Off-axis projection. The lens carriage slides across the gate like
// a view camera's front standard. Shift changes the principal point,
// keeping straight lines straight and the light's near plane parallel.
export class LensShift {
  readonly camera = throwCamera.slice();
  readonly framing = new Float32Array([0, 0, 1, 1]);
  readonly offset = new Float32Array(4);
  adjusting = false;
  private last = -Infinity;
  private x = 0;
  private y = 0;
  private size = 1;
  private changed = false;
  constructor(readonly setting: Vec = [0, 0, 1]) {
    this.move(0, 0);
    this.update(0, true);
  }
  move(dx: number, dy: number) {
    this.setting[0] = clamp(this.setting[0] + dx, -.409, .409);
    this.setting[1] = clamp(this.setting[1] + dy, -.54, .54);
    this.changed = true;
  }
  zoom(step: number) {
    const at = magnification.findIndex(size => size >= this.setting[2] - .001);
    this.setting[2] = magnification[clamp(at + step, 0, magnification.length - 1)]!;
    this.changed = true;
  }
  reset() {
    this.setting[0] = this.setting[1] = 0;
    this.setting[2] = 1;
    this.changed = true;
  }
  update(now: number, instant: boolean) {
    const dt = now - this.last;
    this.last = now;
    if (!this.changed) return;
    const [x, y, size] = this.setting;
    const snap = instant || dt < 0 ||
      Math.abs(this.x - x) + Math.abs(this.y - y) + Math.abs(this.size - size) < .00004;
    const k = snap ? 1 : -Math.expm1(-dt * 18);
    this.x = mix(this.x, x, k);
    this.y = mix(this.y, y, k);
    this.size = mix(this.size, size, k);
    this.changed = !snap;
    const { framing, camera, offset } = this;
    framing[0] = this.x;
    framing[1] = this.y;
    framing[2] = 1 / this.size;
    // Account for flux density and transmission loss in the zoom group.
    framing[3] = 1 / (.35 + .65 * this.size * this.size);
    for (let i = 0; i < 3; i++) {
      const axis = throwCamera[4 + i]!, horizontal = throwCamera[8 + i]!, vertical = throwCamera[12 + i]!;
      offset[i] = .039 * (.69738 ** 2 * horizontal * this.x + .354 ** 2 * vertical * this.y)
        + axis * .025 * (1 - this.size);
      camera[i] = throwCamera[i]! + offset[i]!;
      camera[8 + i] = (horizontal - axis * this.x) / this.size;
      camera[12 + i] = (vertical - axis * this.y) / this.size;
    }
  }
}
type Glass = HTMLImageElement | HTMLCanvasElement;
type Edge = 'load' | 'unload';

// The projectionist can be interrupted at any point. Keep the actual paper
// in the gate until the shutter has closed, including if power drops.
export class Projector {
  readonly lens: LensShift;
  constructor(setting?: Vec) { this.lens = new LensShift(setting); }
  private start = 0;
  private source = 0;
  private fading = 0;
  private change = -Infinity;
  private prior = 0;
  carrier = 0;
  private requested?: Glass;
  private cue?: Edge;
  running = false;
  slide?: Glass;
  chime?: string;
  iris = 0;
  dim = 0;
  motor = 0;
  get onFilm() { return this.running && !!this.requested; }
  get moving() { return this.change > -Infinity; }

  // Pulling the live lever with print stock in the gate ejects that
  // print first. A second pull shuts down, leaving the room switches alone.
  toggle(now: number, slide?: Glass, chime?: string) {
    this.lens.adjusting = false;
    const running = !!slide || !this.running || !!this.requested;
    if (slide !== this.requested) {
      this.change = now;
      this.prior = this.carrier;
      this.cue = slide ? 'load' : 'unload';
      this.requested = slide;
      this.chime = slide ? chime : undefined;
    }
    if (this.running === running) return;
    this.start = now;
    this.source = this.iris;
    this.fading = this.dim;
    this.running = running;
  }

  advance(now: number, power: boolean, still: boolean): Edge | undefined {
    this.lens.update(now, still || !power);
    if (!power) {
      this.lens.adjusting = false;
      this.running = false;
      this.source = this.iris = this.dim = this.fading = this.motor = this.carrier = 0;
      this.requested = this.slide = this.cue = undefined;
      this.chime = undefined;
      this.change = -Infinity;
      return;
    }
    const age = Math.max(0, now - this.start);
    const swap = now - this.change;
    const conduct = this.running ? range(age, .381, still ? .908 : .62) : 1 - range(age, .042, still ? .51 : .159);
    const mechanical = this.running ? range(age, .103, .71) : 1 - range(age, 0, 1.24);
    const travel = still ? .61 : .474;
    // The pawl lifts the carriage clear of the guide, catches the copy
    // at 286 ms and drops to the viewing height as the shutter opens.
    const height = this.requested ? .064 : 0;
    const clear = this.requested ? .107 : .082;
    if (this.moving && !still) {
      const raised = mix(this.prior, clear, range(swap, .045, this.requested ? .354 : .121));
      this.carrier = mix(raised, height, range(swap, this.requested ? .398 : .122, this.requested ? .679 : .31));
    } else this.carrier = height;
    if (swap >= .286) this.slide = this.requested;
    if (swap > travel + .25) this.change = -Infinity;
    const closed = this.moving ? range(swap, .021, .22) * (1 - range(swap, .387, travel + .15)) : 0;
    this.iris = (this.running ? mix(this.source, 1, conduct) : this.source * conduct) * (1 - closed);
    this.dim = this.running ? mix(this.fading, 1, range(age, .06, .62)) : this.fading * (1 - range(age, .13, .91));
    this.motor = this.running ? mechanical : mechanical * this.fading;
    const edge = this.cue;
    this.cue = undefined;
    return edge;
  }
}

import { fan, fanAngle, range, type Vec } from './space';
import type { Flat } from './state';

const tau = 2 * Math.PI;
const shaft = -Math.sin(fanAngle), forward = Math.cos(fanAngle);
export const airPeriod = 16;
// Low setting on a 12-inch desk fan. The 72.67 Hz four-blade passage
// is integrated over the shutter by the renderer and at audio rate by sound.
export const fanRPM = 1090;
export const bladeCount = 4;
export const shaftExposure = 1 / 76;
export const jetRadius = .154, spread = .164;

// Fraction of centreline flow at the liquid. The jet entrains still air,
// widening as it goes. Its centre speed falls inversely with the radius.
export function breezeAt(mug: Vec) {
  const x = mug[0] - fan[0], z = mug[2] - fan[2];
  const along = x * shaft + z * forward;
  if (along <= 0) return 0;
  const across = x * forward - z * shaft, height = mug[1] + .117 - fan[1];
  const radius = jetRadius + spread * along;
  const squared = (across * across + height * height) / (radius * radius);
  return range(along, 0, .084) * jetRadius / radius * Math.exp(-.78 * squared);
}

export class Ventilator {
  speed: number;
  angle = 0;
  travel = 0;
  button: number;
  constructor(public on = true, powered = true) {
    this.speed = Number(on && powered);
    this.button = Number(on);
  }

  advance(dt: number, powered: boolean) {
    if (!(dt > 0)) return;
    const goal = Number(this.on && powered);
    const inertia = goal ? .41 : 1.28;
    // Integrate speed and angle together. A switch reversal halfway into
    // a coast must carry the remaining angular momentum into the restart.
    const gain = 1 - Math.exp(-dt / inertia);
    const turn = goal * dt + (this.speed - goal) * inertia * gain;
    this.speed += (goal - this.speed) * gain;
    this.angle = (this.angle - turn * fanRPM / 60 * tau) % tau;
    this.travel = (this.travel + turn) % airPeriod;
    this.button += (Number(this.on) - this.button) * (1 - Math.exp(-dt * 42));
  }

  cool(dt: number, s: Flat, mug: Vec) {
    if (!s.sips || s.cold || s.time - s.poured + s.windChill > 110 || dt <= 0 || this.speed < .001) return;
    // Accumulate equivalent seconds of forced cooling, preserving the
    // pour clock used by the hand, spill and brewing animations.
    const flow = this.speed * breezeAt(mug);
    if (flow < .001) return;
    s.windChill = Math.min(110, s.windChill + .83 * dt * Math.sqrt(flow));
  }
}

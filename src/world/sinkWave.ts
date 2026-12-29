import { foleyRate } from '../audio/foley';
import { random } from './space';

export const layers = [['jet', 1.813], ['bowl', 3.407], ['waste', 4.231]] as const;
type Layer = (typeof layers)[number][0];
let wave: Float32Array | undefined;

// Different loop periods for the aerator, steel resonance and the air
// entrained as the drain gulps. Wrap each short oscillation through the
// seam. Only the quieter band-limited noise needs a short crossfade.
export function runningWater(kind: Layer, seconds: number) {
  const n = Math.round(foleyRate * seconds);
  const data = new Float32Array(n);
  const randomUnit = random(n);
  const tau = 2 * Math.PI / foleyRate;
  const pipe = kind === 'waste', nozzle = kind === 'jet';
  const hi = 1 - Math.exp(-tau * (pipe ? 1370 : nozzle ? 6900 : 4900));
  const lo = 1 - Math.exp(-tau * (pipe ? 135 : nozzle ? 2510 : 450));
  let low = 0, high = 0, pulse = 1, target = 1;
  for (let i = 0; i < n; i++) {
    if (i % 131 === 0) target = .64 + .72 * randomUnit();
    pulse += (target - pulse) * .029;
    const noise = randomUnit() * 2 - 1;
    low += lo * (noise - low);
    high += hi * (noise - high);
    data[i] = (high - low) * pulse * (nozzle ? .079 : pipe ? .029 : .061) * Math.min(1, i / 98, (n - i) / 98);
  }
  if (nozzle) return data;
  const table = wave ??= Float32Array.from({ length: 2048 }, (_, i) => Math.sin(i * Math.PI / 1024));
  // The bubble pitch rises as the air escapes. The body of the bowl
  // and pipe have fixed modes, so excite each resonator just once with
  // the summed impulses instead of synthesising every long tail.
  function bubble(at: number, hz: number, gain: number, decay: number, glide: number) {
    let phase = 0, envelope = 1;
    const step = 2048 * hz / foleyRate;
    const rate = Math.exp(-1 / (decay * foleyRate));
    for (let i = 0; envelope > .005; i++) {
      phase += step * (1 - glide * envelope);
      data[at]! += gain * envelope * Math.min(1, i / 18) * table[phase & 2047]!;
      if (++at === n) at = 0;
      envelope *= rate;
    }
  }
  const first = new Float32Array(n), second = pipe ? first : new Float32Array(n);
  function excite(impulses: Float32Array, hz: number, decay: number) {
    const r = Math.exp(-1 / (foleyRate * decay));
    const a = 2 * r * Math.cos(tau * hz), b = r * r, c = Math.sin(tau * hz);
    let prev = 0, older = 0;
    const tail = Math.min(n, Math.ceil(6 * decay * foleyRate));
    for (let i = -tail; i < n; i++) {
      const sample = a * prev - b * older + c * impulses[i < 0 ? i + n : i]!;
      if (i >= 0) data[i]! += sample;
      older = prev;
      prev = sample;
    }
  }
  for (let i = 0; i < seconds * (pipe ? 17 : 227); i++) {
    const at = Math.floor(randomUnit() * n);
    const strength = randomUnit() ** 2;
    if (pipe) {
      bubble(at, 164 + randomUnit() * 550, .047 * strength, .009 + .037 * randomUnit(), .29);
      first[at]! += .019 * strength;
    } else {
      bubble(at, 840 + randomUnit() ** 2 * 4620, .027 * strength, .004 + .009 * randomUnit(), .18);
      (i % 2 ? first : second)[at]! += .008 * strength;
    }
  }
  if (pipe) excite(first, 174, .048);
  else {
    excite(first, 427, .022);
    excite(second, 673, .022);
  }
  return data;
}

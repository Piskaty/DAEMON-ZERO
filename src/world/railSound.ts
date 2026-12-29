import { railArcPoint, railArcTimes } from './railEvents';
import type { Vec } from './space';
import type { Foley } from '../audio/foley';

type Contact = { time: number; cue: Foley; at: Vec; pitch: number; gain: number };
const events: Contact[] = [];
function mark(time: number, cue: Foley, at: Vec, gain = 1, pitch = 1) {
  events.push({ time, cue, at, gain, pitch });
}

// Invert trains() once at each fixed expansion joint. The gap between
// axles stretches under braking, closes under traction, then disappears.
for (const joint of [-4.47, 6.16]) {
  for (let car = 0; car < 4; car++) {
    for (const bogie of [-2.7, 2.7]) for (const axle of [-0.62, 0.62]) {
      const x = joint - (car - 1.5) * 7.96 - bogie - axle;
      const t = x < 0 ? 7 * (1 - Math.sqrt(-x / 28)) : 14 + Math.sqrt(x / 0.54);
      const speed = x < 0 ? (7 - t) * 8 / 7 : (t - 14) * 1.08;
      mark(t, 'wheel', [joint, -2.38, -11.57], Math.min(1, speed / 6) * 0.9, 0.84 + 0.03 * speed);
    }
  }
}
for (const time of railArcTimes) mark(time, 'arc', railArcPoint);
mark(5.58, 'brake', [-2.7, -1.84, -11.49], 1.27);
mark(13.71, 'brake', [1.71, -1.84, -11.49], 0.83, 0.88);
for (const side of [-1, 1]) {
  const door: Vec = [side * 1.98, -0.58, -10.16];
  mark(7.21 + 0.018 * side, 'doors', door, 0.91, 0.89);
  mark(12.41 + 0.014 * side, 'doors', door, 0.87, 0.98);
}
for (const t of [11.46, 11.861, 12.262]) mark(t, 'warning', [0, 0.427, -10.17], 0.728);
events.sort((a, b) => a.time - b.time);

export function railSpeed(time: number) {
  const t = time % 63;
  if (t >= 58) return 8;
  return t < 7 ? (7 - t) * 8 / 7 : t > 14 && t < 25.22 ? (t - 14) * 1.08 : 0;
}

export function railCrossings(previous: number, time: number, emit: (contact: Contact) => void) {
  if (previous < 0 || time <= previous || time - previous > 0.32 || previous > 22) return;
  for (const event of events) {
    if (event.time > time) break;
    if (event.time > previous) emit(event);
  }
}

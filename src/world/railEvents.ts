import { range, trackHeight, type Vec } from './space';

export const lineCentre = -11.57;
export const platformHeight = trackHeight - 2.106;
export const platformEdge = -10.086;
export const runningSurface = -2.795 + 0.095 + trackHeight;
export const railHeadWidth = 0.072;
// Gauge is measured between the inner faces of the two rail heads.
export const halfTrack = (1.435 + railHeadWidth) / 2;

// The night bus waits beneath the station from second 15 to 23. Integrate
// a smooth speed ramp for the last 4.5 s of braking and first 4.5 s away.
// The service changes over under cover, halfway between successive stops.
export function busPosition(time: number) {
  const phase = ((time + 5.5) % 49) - 5.5;
  const t = phase < 15 ? 15 - phase : Math.max(0, phase - 23);
  const speed = 96 / (20.5 - 2.25);
  const q = t / 4.5;
  const d = t >= 4.5 ? t - 2.25 : 4.5 * q * q * q * (1 - 0.5 * q);
  return (phase < 15 ? -speed : speed) * d;
}

// Each motor car has a collector 62 cm ahead of the roof centre. Both
// shoes cross the same worn splice, once on braking, once under traction.
export const collectorOffset = 0.62;
export const railArcPoint: Vec = [-1.04, 2.585, lineCentre];
// Invert trains() at the joint. Arrival and departure use different ramps.
export const railArcTimes = [
  7 * (1 - Math.sqrt((3.98 + collectorOffset - railArcPoint[0]) / 28)),
  14 + Math.sqrt((railArcPoint[0] + 3.98 - collectorOffset) / 0.54),
] as const;
export const railArcSpeeds = [8 * (1 - railArcTimes[0] / 7), 1.08 * (railArcTimes[1] - 14)] as const;

// The shoe briefly lifts, skitters along the joint and makes contact.
// The hot fragments live longer than the arc. Time here is the train
// clock, so a held service cannot keep flashing in the blackout.
export function railArc(railTime: number) {
  const t = (railTime % 63) - railArcTimes[railTime % 63 < 7 ? 0 : 1];
  if (t <= 0 || t >= 0.204) return 0;
  return range(t, 0, 0.014) * (1 - range(t, 0.032, 0.118)) +
    0.36 * range(t, 0.094, 0.122) * (1 - range(t, 0.122, 0.204));
}

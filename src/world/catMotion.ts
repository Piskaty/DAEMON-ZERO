import { offset } from './frameUniforms';
import { range, type Vec } from './space';

export const catBed: Vec = [-0.21, 0.57, -2.708];
export const catHead: Vec = [0.148, 0.104, 0.038];

// Stateless so a restored game, preview and live train agree, including
// the emergency stop. The eyes open after the lift and close before the chin settles.
export function catPoseInto(
  data: Float32Array,
  time: number,
  rail: number,
  train: number,
  power: number,
  calm: boolean,
) {
  const attention = calm ? 0 : power;
  const approach = range(train, -18, -8) * (1 - range(rail, 4.6, 6.9)) * attention;
  const departure = range(rail, 14.15, 15.65) * (1 - range(train, 15, 35)) * attention;
  // Head and eyes react a beat after the first ear movement. Follow the
  // train with the gaze, then turn back before lowering onto the paws.
  const lift = approach * 0.84 + departure;
  const startle = range(rail, 13.98, 14.19) - range(rail, 14.19, 14.52);
  const blink = 1 - range(rail, 16.25, 16.37) + range(rail, 16.37, 16.59);
  const yaw =
    0.178 + approach * (1.08 - 0.46 * range(train, -7, 0))
    - departure * (1.22 + 1.09 * range(train, 1, 16)) * (1 - 0.44 * range(train, 17, 26));
  const pitch = -0.056 - lift * 0.107;
  const i = offset.catPose,
    j = offset.catTurn;
  data[i] = calm ? 0 : (0.5 + 0.5 * Math.sin(time * 1.91)) * (1 - lift);
  data[i + 1] = lift;
  data[i + 2] = range(lift, 0.12, 0.84) * blink;
  data[i + 3] = attention * startle
    + (lift ? lift * Math.sin(rail * 5.2) * (1 - range(rail, 16.9, 19.2)) : 0);
  data[j] = Math.cos(yaw);
  data[j + 1] = Math.sin(yaw);
  data[j + 2] = Math.cos(pitch);
  data[j + 3] = Math.sin(pitch);
}

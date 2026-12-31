import type { Vec } from './space';

export const catBed: Vec = [-.21, .57, -2.708];
// Atlas joint and the vertical excursion of the nape, in metres.
export const catHead: Vec = [.138, .086, .017];
export const headTravel: Vec = [.003, .102, -.009];

export function joint(section: readonly [number, number, number, number, number]): Vec {
  return [section[0] * .001, section[1] * .001, section[2] * .001];
}

// Bind coordinates in millimetres from the window seat. Keep the elbow,
// wrist, toes and tip pivots in the same frame as the surface rings.
// Each section stores the centre, dorsal height and transverse radius.
export const forelegSections = [
  [
    [18, 87, 16, 22, 22], [28, 62, 33, 34, 32], [40, 43, 48, 34, 31],
    [56, 29, 57, 29, 27], [78, 22, 61, 23.5, 24], [102, 20, 63, 19, 20],
    [121, 18, 65, 17.6, 20], [136, 16, 67, 16.9, 22.8], [149, 14, 68, 15, 23.5],
    [158, 13, 69, 12.1, 23], [163, 12.8, 69.5, 7.2, 22.3], [165, 12.8, 69.7, 0, 21],
  ],
  [
    [99, 82, -19, 21, 21], [119, 54, -24, 32, 29], [133, 34, -22, 28, 27],
    [146, 23, -16, 25, 24], [153, 20, -8, 21, 21], [159, 19, 2, 18, 19],
    [165, 18, 13, 17.8, 20], [174, 16, 24, 16.9, 22.8], [183, 14, 33, 15, 23.5],
    [189, 13, 39, 12.1, 23], [193, 12.8, 43, 7.2, 22.3], [195, 12.8, 45, 0, 21],
  ],
] as const;

export const tailSections = [
  [-199, 83, -35, 13, 14], [-231, 58, 8, 22.8, 22],
  [-225, 32, 45, 22.6, 21.4], [-186, 22, 68, 21.7, 21],
  [-136, 18, 79, 19.5, 20.5], [-87, 16, 77, 18.4, 19.7],
  [-41, 18, 66, 18.6, 19.3], [-1, 21, 76, 17.9, 18.2],
  [24, 15, 104, 16.9, 17.3], [44, -9, 123, 16.2, 16.1],
  [59, -41, 133, 15.1, 15.4], [71, -75, 141, 13.9, 14.25],
  [91, -101, 144, 12.8, 12.9], [112, -111, 141, 10.1, 10.4], [125, -109, 137, .4, .4],
] as const;

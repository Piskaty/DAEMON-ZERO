import { catBed, catHead, headTravel } from './catMotion';
import { clamp, range, type Pose, type Vec } from './space';

// Keep the side the viewer approached from. The lens ends in front of
// the board, clear of the handle, fan, books, glass and the moving tail.
export function watchCat(from: Vec, aspect = 1): Pose {
  // Portrait displays crop the horizontal field of view. Bias the
  // landing towards the face and lifted paw before the kneel begins.
  const narrow = 1 - range(aspect, .44, .78);
  const centre = catBed[0] + .04, z = catBed[2] + .03;
  const yaw = clamp(Math.atan2(centre - from[0], Math.max(.19, from[2] - z)), -.74 + .444 * narrow, .67);
  const x = centre + narrow * (.068 - .026 * range(-yaw, 0, .3));
  const radius = .45 + .067 * narrow;
  return {
    eye: [x - radius * Math.sin(yaw), .824, z + radius * Math.cos(yaw)],
    pitch: -.295, yaw,
  };
}

// Reciprocal axial distance to the head, biased slightly towards the
// shoulders so the ears stay sharp. The same smooth falloff applies to
// regular play and to the seated view. Looking outside clears focus.
export function catFocus(from: Vec, look: Vec, lift: number) {
  const x = catBed[0] + catHead[0] + headTravel[0] * lift - from[0];
  const y = catBed[1] + catHead[1] + headTravel[1] * lift - from[1];
  const z = catBed[2] + catHead[2] + headTravel[2] * lift - from[2];
  const depth = x * look[0] + y * look[1] + z * look[2];
  const distance = Math.sqrt(x * x + y * y + z * z);
  if (depth <= .09 || distance >= 1.24) return 0;
  return range(depth / distance, .68, .94) * (1 - range(distance, .66, 1.24)) /
    Math.max(.34, depth + .026);
}

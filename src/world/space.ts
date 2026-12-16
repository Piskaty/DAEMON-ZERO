export type Vec4 = [number, number, number, number];
export type Vec = [number, number, number];
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec, s: number): Vec => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const unit = (a: Vec): Vec => scale(a, 1 / (Math.hypot(...a) || 1));
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const clamp = (a: number, l = 0, h = 1) => Math.max(l, Math.min(h, a));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerp = (a: Vec, b: Vec, t: number) => add(scale(a, 1 - t), scale(b, t));
export function ease(t: number) {
  t = clamp(t);
  return t * t * (3 - 2 * t);
}
export const range = (t: number, a: number, b: number) => ease((t - a) / (b - a));
export const rotate = ([x, y, z]: Vec, a: number): Vec => [
  x * Math.cos(a) - z * Math.sin(a),
  y,
  z * Math.cos(a) + x * Math.sin(a),
];
export const deskAngle = 0.51;
export const origin: Vec = [1.83, 0, -1.84];
export const desk = (x: number, y: number, z: number) => add(origin, rotate([x, y, z], deskAngle));
export const tv = desk(0, 1.165, 0);
export const tubeSize = { width: 0.665, height: 0.432 };
export const lantern: Vec = [-1.78, 1.84, 2.52];
export const lamp = desk(-0.608, 1.376, 0.253);
// Sleeper and rail height from the viaduct to the carriage wheels.
export const trackHeight = 0.32;
export const cafe: Vec = [-4.48, 4.12, -21.76];
export const fan: Vec = [-1.213, 0.836, -2.702];
export const shade: Vec = [0.526, 0.818, -2.712];
export const fanAngle = -0.37;
export const pilot: Vec = [-0.197, 0.432, -2.79];
// The lamp cord dips between mullions. Sample the two sockets per bay
// at their mean height for the diffuse and specular light estimates.
export const filament = { first: -3.648, step: 0.8, height: 2.608, z: -2.685 };
export const blinds = { top: 2.89, spacing: 0.0195, extended: 0.114, count: 20, drop: 0.165 };
export type Pose = { eye: Vec; yaw: number; pitch: number };
// Keep the full service board between the two middle mullions at spawn.
// In portrait the lamp and the live CRT fit within the narrow view.
export const start = (aspect = 16 / 9): Pose => ({
  eye: [-0.695, 1.52, 0.607],
  yaw: mix(0.744, 0.41, range(aspect, 0.57, 1.35)),
  pitch: -0.055,
});
// Points in the same coordinates as the city meshes. The network view uses
// these for sight lines only. A host need not live in a particular building.
export const bearings: { name: string; point: Vec; detail: string }[] = [
  { name: 'Laundry', point: [-1.87, -3.11, -5.84], detail: 'From the centre pane, look down to the left.' },
  {
    name: 'Metro East',
    point: [1.84, 2.112, -13.12],
    detail: 'Above the track. Compare the sign with the doors.',
  },
  {
    name: 'West House',
    point: [10.73, 6.737, -23.54],
    detail: 'The brick tower with the iron fire escapes.',
  },
  { name: 'Mercy', point: [34, 7.44, -25.9], detail: 'White letters above the right edge of the desk.' },
  { name: 'Helion', point: [-5, 18.3, -63.32], detail: 'Above the river. Look for three red fins.' },
];
export function direction(p: Pose, point: Vec) {
  const [x, y, z] = sub(point, p.eye);
  const delta = Math.atan2(x, -z) - p.yaw;
  const yaw = Math.atan2(Math.sin(delta), Math.cos(delta));
  const pitch = Math.atan2(y, Math.hypot(x, z)) - p.pitch;
  const turn = Math.abs(yaw) < 0.095 ? '' : yaw > 0 ? 'Right' : 'Left';
  const tilt = Math.abs(pitch) < 0.085 ? '' : pitch > 0 ? 'Up' : 'Down';
  // Does this sight line cross the sill or the stack of raised slats?
  const atPane = p.eye[1] + (y * (-3 - p.eye[2])) / z;
  if (atPane < 0.66 || atPane > 2.45) {
    return point[1] < 0 ? 'Walk to the centre pane' : 'Step closer to the glass';
  }
  return [turn, tilt].filter(Boolean).join(' · ');
}
export const chairPivot = desk(0, 0.42, 0.915);
export const chairAngle = -0.61;
export const restingChair = (x: number, y: number, z: number) =>
  add(chairPivot, rotate([x, y - 0.42, z - 0.915], deskAngle + chairAngle));
// Straddle the backrest front to back, just inside the rounded left corner.
export const headset: Vec = [-0.18, 0.96, 1.159];
export const headsetAngle = Math.PI / 2;
export const headsetOrigin = desk(...headset);
export const chairSlide = rotate([0, 0, 1], deskAngle);

// Pose of the rigid headset in every camera, including the cached reflections.
// Lift off the left shoulder along the rake of the back before turning the
// drivers towards the ears. Reversing the same track puts it back on the welt.
export function headsetPose(p: Pose, wear: number, swivel: number, slide: number): [number, number, number, number] {
  return headsetPoseInto([0, 0, 0, 0], p, wear, swivel, slide);
}
export function headsetPoseInto(out: Vec4, p: Pose, wear: number, swivel: number, slide: number) {
  const tilt = chairAngle * (1 - swivel);
  const lift = range(wear, 0, 0.44);
  const travel = range(wear, 0.32, 1);
  const x = headsetOrigin[0] - chairPivot[0], z = headsetOrigin[2] - chairPivot[2];
  const restX = chairPivot[0] + x * Math.cos(tilt) - z * Math.sin(tilt) -
    0.054 * lift * Math.sin(deskAngle + tilt) + chairSlide[0] * slide;
  const restZ = chairPivot[2] + z * Math.cos(tilt) + x * Math.sin(tilt) +
    0.054 * lift * Math.cos(deskAngle + tilt) + chairSlide[2] * slide;
  out[0] = mix(restX, p.eye[0] - 0.076 * Math.sin(p.yaw), travel);
  out[1] = mix(headsetOrigin[1] + 0.29 * lift, p.eye[1] + 0.014, travel) + 0.18 * Math.sin(Math.PI * travel);
  out[2] = mix(restZ, p.eye[2] + 0.076 * Math.cos(p.yaw), travel);
  const delta = p.yaw - (deskAngle + headsetAngle + tilt);
  out[3] = tilt + Math.atan2(Math.sin(delta), Math.cos(delta)) * travel;
  return out;
}
export const chair = (): Pose => ({ eye: desk(-0.44, 1.58, 1.37), yaw: deskAngle + 0.19, pitch: -0.26 });
export const seat = (): Pose => ({ eye: desk(0, 1.235, 0.803), yaw: deskAngle, pitch: -0.135 });
export const focus = (): Pose => ({ eye: desk(0, 1.165, 0.366), yaw: deskAngle, pitch: 0 });
// The return jack faces the space between the telemetry screen and the right cabinet.
export const speakerJack: Vec = [1.006, 0.85, 0.026];
export const speakerTravel = rotate([-0.029, -0.0408, 0], deskAngle);
export const speaker = (): Pose => ({ eye: desk(0.766, 1.064, 0.438), yaw: deskAngle + 0.51, pitch: -0.44 });
// The visible portion of the curved tube has to project to the native grid at the end of the move.
export function tubeRect(aspect: number) {
  const r = aspect / (tubeSize.width / tubeSize.height);
  return [Math.min(1, r), Math.min(1, 1 / r)];
}
export const forward = (p: Pose) => rotate([0, Math.sin(p.pitch), -Math.cos(p.pitch)], p.yaw);
export function tween(a: Pose, b: Pose, t: number): Pose {
  const d = b.yaw - a.yaw;
  return {
    eye: lerp(a.eye, b.eye, t),
    yaw: a.yaw + Math.atan2(Math.sin(d), Math.cos(d)) * t,
    pitch: mix(a.pitch, b.pitch, t),
  };
}
export function approach(from: Pose, t: number) {
  // Stay on the near side of the glass when approaching from the window,
  // and travel around the chair back from the right instead of through it.
  const local = rotate(sub(from.eye, origin), -deskAngle);
  const right = local[0] > 0.25;
  const path = tween(from, chair(), range(t, 0, 0.48));
  const lift = Math.sin(Math.PI * range(t, 0, 0.48));
  const last = {
    ...path,
    eye: add(
      path.eye,
      rotate([0, 0.034 * lift, lift * (right ? 0.52 : local[2] < 0.6 ? 0.19 : 0)], deskAngle),
    ),
  };
  // Shift weight to the left armrest, compress the cushion and let the
  // gaze catch up. The last part of the track pulls along the tube normal.
  if (t === 0) return from;
  const s = tween(last, seat(), range(t, 0.34, 1.04));
  const shift = Math.sin(Math.PI * range(t, 0.28, 1.08));
  const compression = Math.sin(Math.PI * range(t, 0.73, 1.18));
  s.eye = add(s.eye, rotate([-0.085 * shift, -0.054 * compression, 0.059 * shift], deskAngle));
  s.pitch += 0.041 * compression - 0.092 * shift;
  s.yaw += 0.056 * shift;
  if (t >= 1.2 && t <= 1.26) return seat();
  if (t >= 2.05) return focus();
  const lean = range(t, 1.26, 2.05);
  const close = tween(s, focus(), lean * (0.66 + 0.34 * lean));
  const reach = 4 * lean * (1 - lean);
  close.eye = add(close.eye, rotate([0.018 * reach, 0.024 * reach, 0], deskAngle));
  close.pitch -= 0.025 * reach;
  return close;
}
export type Bounds = { center: Vec; size: Vec; angle: number };
export const bounds = (center: Vec, size: Vec, angle = 0): Bounds => ({ center, size, angle });
// Both picking and collision use the same silhouette. The back is thinner
// than the seat so a ray can pass over an arm to the headphones or the CRT.
export const chairSeat = bounds(restingChair(0, 0.337, 0.948), [0.624, 0.674, 0.61], deskAngle + chairAngle);
export const chairBack = bounds(restingChair(0, 0.814, 1.143), [0.49, 0.572, 0.17], deskAngle + chairAngle);
export const blockers = [
  // The picking ray must pass above the tabletop to reach the side jack.
  bounds(desk(0.13, 0.4, 0.014), [2.62, 0.8, 0.95], deskAngle),
  chairSeat,
  chairBack,
  bounds([-3.64, 0.52, 0.52], [0.76, 1.04, 3.35]),
  bounds([-2.63, 0.37, 2.24], [2.43, 0.74, 1.41]),
  bounds([-1.26, 0.55, 2.39], [0.31, 1.1, 1.21]),
  bounds([3.68, 0.56, 0.47], [0.64, 1.12, 2.55]),
  bounds([-2.89, 0.63, -2.14], [0.84, 1.26, 0.81]),
  bounds([1.62, 1, 2.66], [0.65, 2, 0.7]),
  bounds([-2.047, 0.99, -2.58], [0.46, 1.7, 0.43]),
  bounds([3.376, 1.09, -2.57], [0.63, 2.13, 0.62]),
  bounds([-1.3, 0.4, -2.78], [1.84, 0.8, 0.39]),
];
export function collide(pos: Vec) {
  for (const b of blockers) {
    const local = rotate(sub(pos, b.center), -b.angle);
    const dx = b.size[0] / 2 + 0.185 - Math.abs(local[0]),
      dz = b.size[2] / 2 + 0.185 - Math.abs(local[2]);
    if (dx > 0 && dz > 0) {
      const k = dx < dz ? 0 : 2;
      local[k] += (Math.sign(local[k]) || 1) * Math.min(dx, dz);
      pos = add(b.center, rotate(local, b.angle));
    }
  }
  return [clamp(pos[0], -3.78, 3.78), pos[1], clamp(pos[2], -2.67, 2.75)] as Vec;
}
export function ray(eye: Vec, dir: Vec, b: Bounds) {
  return rayScalar(eye, dir[0], dir[1], dir[2], b);
}
export function rayScalar(eye: Vec, dx: number, dy: number, dz: number, b: Bounds) {
  const x = eye[0] - b.center[0], z = eye[2] - b.center[2];
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  let near = 0, far = Infinity;
  for (let i = 0; i < 3; i++) {
    const p = i === 0 ? x * c + z * s : i === 1 ? eye[1] - b.center[1] : z * c - x * s;
    const d = i === 0 ? dx * c + dz * s : i === 1 ? dy : dz * c - dx * s;
    const h = b.size[i]! / 2;
    const inv = 1 / (d || 0.0000001);
    const lo = (-h - p) * inv, hi = (h - p) * inv;
    near = Math.max(near, Math.min(lo, hi));
    far = Math.min(far, Math.max(lo, hi));
    if (near > far) return Infinity;
  }
  return near;
}
export type Target = Bounds & { id: string; reach: number };
export function pick(p: Pose, targets: Target[]) {
  const horizontal = Math.cos(p.pitch);
  const dx = Math.sin(p.yaw) * horizontal, dy = Math.sin(p.pitch), dz = -Math.cos(p.yaw) * horizontal;
  let near = Infinity, hit = '';
  for (const b of blockers) near = Math.min(near, rayScalar(p.eye, dx, dy, dz, b));
  near += 0.14;
  for (const target of targets) {
    const t = rayScalar(p.eye, dx, dy, dz, target);
    if (t < near && t <= target.reach) {
      near = t;
      hit = target.id;
    }
  }
  return hit;
}
export function nextRandomSeed(seed: number) {
  return (Math.imul(seed, 1664525) + 1013904223) >>> 0;
}
export function random(seed: number) {
  return () => (seed = nextRandomSeed(seed)) / 4294967296;
}

// Start the acceleration just before the glass fills the field of view.
// Both sides of the editor handoff must be free of lens effects.
export function tubePull(t: number) {
  return range(t, 1.31, 1.84) * (1 - range(t, 1.84, 2.05));
}

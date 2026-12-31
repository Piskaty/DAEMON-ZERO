import { type Vec, type Pose, desk, clamp } from './space';

export type Rect = [number, number, number, number];
const worktop = [
  desk(-1.15, 0.8, -0.462),
  desk(1.39, 0.8, -0.462),
  desk(1.39, 0.8, 0.5),
  desk(-1.15, 0.8, 0.5),
];
const front: Vec[] = [
  [-4, 0.57, -3.012],
  [4, 0.57, -3.012],
  [4, 2.99, -3.012],
  [-4, 2.99, -3.012],
];
const side: Vec[] = [
  [4.01, 0.57, -3.01],
  [4.01, 0.57, -1.07],
  [4.01, 2.99, -1.07],
  [4.01, 2.99, -3.01],
];

export function cameraBasis(p: Pose, look: Vec, right: Vec, up: Vec) {
  const x = Math.sin(p.yaw), z = Math.cos(p.yaw), y = Math.sin(p.pitch), h = Math.cos(p.pitch);
  look[0] = x * h;
  look[1] = y;
  look[2] = -z * h;
  right[0] = z;
  right[1] = 0;
  right[2] = x;
  up[0] = -x * y;
  up[1] = h;
  up[2] = z * y;
}

export class WindowProjection {
  readonly look: Vec = [0, 0, 0];
  readonly right: Vec = [0, 0, 0];
  readonly up: Vec = [0, 0, 0];
  readonly front: Rect = [0, 0, 0, 0];
  readonly side: Rect = [0, 0, 0, 0];
  readonly table: Rect = [0, 0, 0, 0];
  readonly union: Rect = [0, 0, 0, 0];
  main: Rect | null = null;
  either: Rect | null = null;
  top: Rect | null = null;
}

// Two disjoint work areas bookend each room batch. Dynamic props and
// anything crossing a boundary are always submitted in the middle.
export const galleyBox = [-4.25, -0.25, -3.25, -1.6, 3.25, 3.25] as const;
export const studioBox = [0.61, -0.25, -3.25, 4.25, 3.25, 3.25] as const;
// Includes raised ears, extended whiskers and the full tail sweep.
export const catBox = [-.61, .325, -2.943, .168, 1.029, -2.361] as const;
export const sillBox = [-.62, .567, -2.974, .26, .573, -2.608] as const;
export type Sector = readonly [number, number, number, number, number, number];

// Test the support vertex of the box against the near and side planes. A guard
// band accommodates jitter, the near plane and roundoff in the shader.
export function seesSector(box: Sector, p: WindowProjection, eye: Vec, focal: number, aspect: number) {
  for (let i = 0; i < 5; i++) {
    const axis = i < 2 ? p.right : p.up;
    const k = i === 4 ? 0 : (i % 2 ? 1 : -1) * focal / (i < 2 ? aspect : 1);
    const x = p.look[0] + k * axis[0], y = p.look[1] + k * axis[1], z = p.look[2] + k * axis[2];
    const d = x * (box[x > 0 ? 3 : 0] - eye[0]) + y * (box[y > 0 ? 4 : 1] - eye[1]) +
      z * (box[z > 0 ? 5 : 2] - eye[2]);
    if (d < -0.06) return false;
  }
  return true;
}

function include(r: Rect, x: number, y: number, d: number) {
  const u = 0.5 + (0.5 * x) / d, v = 0.5 + (0.5 * y) / d;
  r[0] = Math.min(r[0], u);
  r[1] = Math.min(r[1], v);
  r[2] = Math.max(r[2], u);
  r[3] = Math.max(r[3], v);
}

// Clip each window to the near plane before dividing by depth. The last
// corner is visited twice to intersect the closing edge without a point list.
function bounds(out: Rect, corners: Vec[], eye: Vec, focal: number, aspect: number, basis: WindowProjection) {
  const { look, right, up } = basis;
  const near = 0.03;
  out[0] = out[1] = 1;
  out[2] = out[3] = 0;
  let X = 0, Y = 0, Z = 0;
  for (let i = 0; i <= 4; i++) {
    const p = corners[i & 3]!;
    const a = p[0] - eye[0], b = p[1] - eye[1], c = p[2] - eye[2];
    const x = ((a * right[0] + c * right[2]) * focal) / aspect;
    const y = (a * up[0] + b * up[1] + c * up[2]) * focal;
    const z = a * look[0] + b * look[1] + c * look[2];
    if (z >= near) include(out, x, y, z);
    if (i && (z >= near) !== (Z >= near)) {
      const t = (near - Z) / (z - Z);
      include(out, X + (x - X) * t, Y + (y - Y) * t, near);
    }
    X = x;
    Y = y;
    Z = z;
  }
  if (out[0] >= out[2] || out[1] >= out[3] || out[0] >= 1 || out[1] >= 1 || out[2] <= 0 || out[3] <= 0) return null;
  out[0] = clamp(out[0] - 0.021);
  out[1] = clamp(out[1] - 0.029);
  out[2] = clamp(out[2] + 0.021);
  out[3] = clamp(out[3] + 0.029);
  return out;
}

export function windowRectsInto(out: WindowProjection, pose: Pose, focal: number, aspect: number) {
  cameraBasis(pose, out.look, out.right, out.up);
  const main = out.main = bounds(out.front, front, pose.eye, focal, aspect, out);
  const wrap = bounds(out.side, side, pose.eye, focal, aspect, out);
  out.top = pose.eye[1] > 0.8 ? bounds(out.table, worktop, pose.eye, focal, aspect, out) : null;
  if (main && wrap) {
    out.either = out.union;
    out.union[0] = Math.min(main[0], wrap[0]);
    out.union[1] = Math.min(main[1], wrap[1]);
    out.union[2] = Math.max(main[2], wrap[2]);
    out.union[3] = Math.max(main[3], wrap[3]);
  } else out.either = main ?? wrap;
  return out;
}

export function windowRects(pose: Pose, focal: number, aspect: number) {
  const { main, either, top } = windowRectsInto(new WindowProjection(), pose, focal, aspect);
  return { main, either, top };
}
export function pixelsInto(out: Rect, r: Rect, w: number, h: number) {
  out[0] = Math.floor(w * r[0]);
  out[1] = Math.floor(h * r[1]);
  out[2] = Math.ceil(w * r[2]) - out[0];
  out[3] = Math.ceil(h * r[3]) - out[1];
  return out;
}
export function pixels(r: Rect, w: number, h: number) {
  return pixelsInto([0, 0, 0, 0], r, w, h);
}

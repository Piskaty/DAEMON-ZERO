import { type Vec, type Pose, desk, sub, dot, clamp, forward, rotate, cross } from './space';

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

// Clip each window to the near plane before dividing by depth. This keeps
// culling conservative even while leaning against a jamb. The extra margin
// covers the largest distortion of a raindrop and the filter footprint.
export function windowRects(pose: Pose, focal: number, aspect: number) {
  const look = forward(pose),
    right = rotate([1, 0, 0], pose.yaw),
    up = cross(right, look);
  function bounds(corners: Vec[]): Rect | null {
    const points = corners.map((v) => {
      const q = sub(v, pose.eye);
      return [(dot(q, right) * focal) / aspect, dot(q, up) * focal, dot(q, look)] as Vec;
    });
    let l = 1,
      r = 0,
      b = 1,
      t = 0;
    const near = 0.03;
    function include(x: number, y: number, d: number) {
      const u = 0.5 + (0.5 * x) / d,
        v = 0.5 + (0.5 * y) / d;
      l = Math.min(l, u);
      r = Math.max(r, u);
      b = Math.min(b, v);
      t = Math.max(t, v);
    }
    for (let i = 0; i < 4; i++) {
      const [x, y, z] = points[i]!,
        [X, Y, Z] = points[(i + 1) % 4]!;
      if (z >= near) include(x, y, z);
      if (z >= near !== Z >= near) {
        const f = (near - z) / (Z - z);
        include(x + (X - x) * f, y + (Y - y) * f, near);
      }
    }
    if (l >= r || b >= t || l >= 1 || b >= 1 || r <= 0 || t <= 0) return null;
    return [clamp(l - 0.021), clamp(b - 0.029), clamp(r + 0.021), clamp(t + 0.029)];
  }
  const main = bounds(front),
    wrap = bounds(side);
  const either: Rect | null =
    main && wrap
      ? [
          Math.min(main[0], wrap[0]),
          Math.min(main[1], wrap[1]),
          Math.max(main[2], wrap[2]),
          Math.max(main[3], wrap[3]),
        ]
      : (main ?? wrap);
  return { main, either, top: pose.eye[1] > 0.8 ? bounds(worktop) : null };
}
export function pixels([x, y, r, t]: Rect, w: number, h: number): Rect {
  const l = Math.floor(w * x),
    b = Math.floor(h * y);
  return [l, b, Math.ceil(w * r) - l, Math.ceil(h * t) - b];
}

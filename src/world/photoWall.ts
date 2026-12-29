import { slots, tile } from './filmAlbum';
import { type Mesh, Fx, M } from './mesh';
import { forward, type Pose, type Vec } from './space';

export const printCenter = (index: number) => -.39 + index * .186;
const roll = [-.046, .022, -.079, -.013, .058, -.033] as const;
export const paperY = 1.414;

export function printSlot(p: Pose, count: number) {
  const d = forward(p);
  const t = (3.883 - p.eye[0]) / d[0];
  if (!(t > 0 && t < 2)) return -1;
  const x = p.eye[2] + t * d[2] - .484;
  const i = Math.floor((x + .39) / .186 + .5);
  return i >= 0 && i < count && Math.abs(x - printCenter(i)) < .082 &&
    Math.abs(p.eye[1] + t * d[1] - paperY) < .078 ? i : -1;
}

// The same film stock as the sheet that emerged from the rollers. A pin
// holds the top, the lower corners spring back from the cork independently.
export function photoWall(b: Mesh) {
  b.fx = Fx.PhotoWall;
  for (let i = 0; i < slots; i++) {
    const { uv } = tile(i);
    const a = roll[i]!, ca = Math.cos(a), sa = Math.sin(a);
    const point = (u: number, v: number, z: number): Vec => {
      const x = .1 * (u - .5), y = .096 * (.5 - v);
      return [printCenter(i) + ca*x - sa*y, paperY + sa*x + ca*y, .116 + z];
    };
    for (let k = 0; k < 4; k++) {
      const t = k / 4, u = (k + 1) / 4;
      const v = (s: number) => uv[3]! + (uv[1]! - uv[3]!) * s;
      const edge = (x: number, y: number) => point(x, y, (.002 + x * .004) * y * y);
      b.quad(edge(0, u), edge(1, u), edge(1, t), edge(0, t), 0xffffff,
        M.Board, b.fx, [uv[0]!, v(u), uv[2]!, v(t)]);
    }
    const u = .5 + Math.sin(i * 42) * .052;
    b.rod(point(u, .027, -.016), point(u, .027, .005), .0015, 0x826145, M.Steel, 6);
    b.rod(point(u, .027, .004), point(u, .027, .009), .0049, i % 2 ? 0xb58541 : 0x90423b, M.Enamel, 10);
  }
  b.fx = Fx.None;
}

import { Fx, M, type Mesh } from './mesh';
import { add, clamp, cross, dot, lerp, mix, range, scale, sub, unit, type Vec } from './space';

type Section = [x: number, y: number, z: number, height: number, width?: number];
type Nail = readonly [cuticle: number, freeEdge: number];

// The two texture coordinates belong to the joints. On a digit the three
// pigment bytes instead trace a cylinder around the phalanx, with the
// third byte measuring distance along the nail. Cosine and sine keep the
// field continuous as the skin curls around to the underside. No separate
// plate can poke through a finger or lift off its bed when the joint bends.
function nailMap(j: number, sides: number, along: number) {
  const phase = j * 2 * Math.PI / sides;
  return (Math.round(127.5 + 127.5 * Math.sin(phase)) << 16) |
    (Math.round(127.5 + 127.5 * Math.cos(phase)) << 8) |
    Math.round(255 * clamp(.2 + .6 * along));
}

// Index zero on each ring is the back of the finger. Use arc length along
// its centreline, so extra sections at a knuckle do not stretch the nail.
export function skin(rows: Vec[][], digit = 0, nail?: Nail, pressure?: readonly number[]) {
  const count = rows[0]!.length;
  const centre = rows.map(row => scale(row.reduce(add, [0, 0, 0] as Vec), 1 / count));
  const dist = [0];
  for (let i = 1; i < centre.length; i++) {
    dist.push(dist[i - 1]! + Math.hypot(...sub(centre[i]!, centre[i - 1]!)));
  }
  const station = dist.map((s, i) => digit ? pressure?.[i] ?? s / dist[dist.length - 1]! : 0);
  const at = (i: number) => mix(dist[Math.floor(i)]!, dist[Math.ceil(i)]!, i - Math.floor(i));
  const start = nail ? at(nail[0]) : 0;
  const span = nail ? at(nail[1]) - start : 1;
  const colors = rows.map((row, i) => row.map((_, j) =>
    digit ? nailMap(j, count, nail ? (dist[i]! - start) / span : -1) : 0xbc8060));
  const normals = rows.map((row, i) => row.map((p, j) => {
    const around = sub(row[(j + 1) % count]!, row[(j + count - 1) % count]!);
    const along = sub(rows[Math.min(rows.length - 1, i + 1)]![j]!, rows[Math.max(0, i - 1)]![j]!);
    const normal = unit(cross(around, along));
    const radial = unit(sub(p, centre[i]!));
    // At a tight bend the inner two rings can overlap inside the joint.
    // Keep an outward normal on the inner surface through that inversion.
    return dot(normal, radial) < 0 ? radial : normal;
  }));
  return { rows, normals, colors, station, digit };
}

type Surface = ReturnType<typeof skin>;

// Transport the section frame between knuckles. The nail normal is anchored
// to the distal phalanx. A tiny flattening across its arch and a raised skin
// fold at its root give the varnish and cuticle different silhouettes.
export function loft(sections: Section[], count: number, axis: Vec = [0, 1, 0], digit = 0,
  nail?: Nail, pressure?: readonly number[]) {
  const p = sections.map(([x, y, z]): Vec => [x, y, z]);
  const rows: Vec[][] = [];
  for (let order = 0; order < p.length; order++) {
    const i = nail ? p.length - 1 - order : order;
    const before = sub(p[i]!, p[Math.max(0, i - 1)]!);
    const after = sub(p[Math.min(p.length - 1, i + 1)]!, p[i]!);
    const tangent = unit(add(unit(before), unit(after)));
    axis = unit(sub(axis, scale(tangent, dot(tangent, axis))));
    const side = cross(tangent, axis);
    const [, , , h, w = h] = sections[i]!;
    const bed = nail ? range(i, nail[0] - 1.3, nail[0]) * (1 - range(i, nail[1], nail[1] + 1)) : 0;
    rows[i] = Array.from({ length: count }, (_, j) => {
      const a = j * 2 * Math.PI / count;
      const u = Math.cos(a), v = Math.sin(a);
      const flatten = .057 * bed * range(u, .7, 1);
      return add(p[i]!, add(scale(axis, h * (u - flatten)), scale(side, w * v)));
    });
  }
  return skin(rows, digit, nail, pressure);
}

// Share the local normal field across intersecting skin patches while
// preserving their separate joints. Only the proximal rows participate.
// These weights are evaluated once, during construction in the worker.
function join(palm: Surface, finger: Surface, baseRows: number, radius: number) {
  type Point = { p: Vec; n: Vec; row: Vec[]; j: number };
  const points = (s: Surface, rows: number) => {
    const out: Point[] = [];
    for (let i = 0; i < rows; i++) {
      const row = s.normals[i]!;
      s.rows[i]!.forEach((p, j) => out.push({ p, n: row[j]!, row, j }));
    }
    return out;
  };
  const b = points(finger, baseRows);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const { p } of b) for (let i = 0; i < 3; i++) {
    lo[i] = Math.min(lo[i]!, p[i]! - radius);
    hi[i] = Math.max(hi[i]!, p[i]! + radius);
  }
  const a = points(palm, palm.rows.length).filter(({ p }) => p.every((v, k) => v >= lo[k]! && v <= hi[k]!));
  function soften(from: Point[], to: Point[]) {
    for (const { p, n, row, j } of from) {
      let x = 0, y = 0, z = 0, weight = 0, nearest = 0;
      for (const other of to) {
        const dx = p[0] - other.p[0], dy = p[1] - other.p[1], dz = p[2] - other.p[2];
        const distance = 1 - (dx * dx + dy * dy + dz * dz) / (radius * radius);
        if (distance <= 0 || dot(n, other.n) < -.48) continue;
        const w = distance * distance;
        nearest = Math.max(nearest, distance);
        x += other.n[0] * w;
        y += other.n[1] * w;
        z += other.n[2] * w;
        weight += w;
      }
      // Use distance to the other surface, independent of how many
      // rings sample it. Both patches converge on a common tangent.
      if (weight > 0) row[j] = unit(lerp(n, unit([x, y, z]), .5 * range(nearest, .06, .82)));
    }
  }
  soften(a, b);
  soften(b, a);
}

export function sculptHand(b: Mesh, palm: Surface, thumb: Surface, fingers: Surface[]) {
  join(palm, thumb, Math.min(6, thumb.rows.length), .018);
  for (const finger of fingers) join(palm, finger, 3, .0115);
  for (const { rows, normals, station, colors, digit } of [palm, thumb, ...fingers]) {
    const count = rows[0]!.length;
    const binding = (i: number) => {
      if (b.fx === Fx.WindowHand) return 0;
      return station[i]!;
    };
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1]!, c = rows[i]!;
      const na = normals[i - 1]!, nc = normals[i]!;
      const ca = colors[i - 1]!, cc = colors[i]!;
      const uv = [digit, binding(i - 1), digit, binding(i)];
      for (let j = 0; j < count; j++) {
        const k = (j + 1) % count;
        b.quad(a[j]!, a[k]!, c[k]!, c[j]!, ca[j]!, M.Skin, b.fx, uv,
          [na[j]!, na[k]!, nc[k]!, nc[j]!], [ca[j]!, ca[k]!, cc[k]!, cc[j]!]);
      }
    }
  }
}

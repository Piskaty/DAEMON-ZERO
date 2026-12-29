import { Fx, M, type Mesh } from './mesh';
import { add, cross, dot, lerp, scale, sub, unit, type Vec } from './space';

type Section = [number, number, number, number, number?];
type Ring = { rim: Vec[]; dirs: Vec[]; station: number };

// Fit the nail to the actual loft, including the bent distal joint. The
// root and corners taper into the cuticle and the free edge clears it.
function thumbnail(b: Mesh, rings: Ring[], start: number, end: number) {
  const across = 10;
  const bands = [
    [0, .45, .05, 0xb9765e],
    [.023, .69, .16, 0xbc765d],
    [.062, .88, .33, 0xd89579],
    [.142, .96, .39, 0xd1947c],
    [.36, 1, .46, 0xd89782],
    [.62, 1, .5, 0xd8947f],
    [.825, .97, .54, 0xd4917c],
    [.875, .955, .55, 0xdfa98e],
    [.929, .9, .56, 0xe7b699],
    [.988, .64, .48, 0xdfad91],
    [1, .34, .25, 0xd4957e],
  ] as const;
  const rows = bands.map(([t, width, lift, color]) => {
    const along = start + t * (end - start);
    const lo = Math.floor(along), high = along - lo;
    const a = rings[lo]!, c = rings[lo + 1]!, count = a.rim.length;
    const v = a.station + (c.station - a.station) * high;
    return Array.from({ length: across + 1 }, (_, j) => {
      const u = 2 * j / across - 1;
      const angle = count * (1 + u * width * .099);
      const i = Math.floor(angle), s = angle - i;
      const at = (p: Vec[]) => lerp(p[i % count]!, p[(i + 1) % count]!, s);
      const n = unit(lerp(at(a.dirs), at(c.dirs), high));
      const skin = lerp(at(a.rim), at(c.rim), high);
      const p = add(skin, scale(n, lift * (.0011 - .00065 * u * u)));
      // The half moon at the base is most visible through the centre.
      const tint = t > .04 && t + u * u * .25 < .245 ? 0xdda88d : color;
      return { p, n, v, tint };
    });
  });
  for (let i = 1; i < rows.length; i++) {
    for (let j = 0; j < across; j++) {
      const a = rows[i - 1]![j]!, c = rows[i - 1]![j + 1]!;
      const d = rows[i]![j + 1]!, e = rows[i]![j]!;
      b.quad(a.p, c.p, d.p, e.p, a.tint, M.Skin, b.fx,
        [1, a.v, 1, e.v], [a.n, c.n, d.n, e.n], [a.tint, c.tint, d.tint, e.tint]);
    }
  }
}
// Parallel-transport the section frame between knuckles. Elliptical sections
// let the broad metacarpals blend into a much flatter wrist.
export function loft(b: Mesh, sections: Section[], color: number, sides = 14, axis: Vec = [0, 1, 0], finger = 0,
  pressure?: readonly number[], nail?: readonly [number, number]) {
  const points = sections.map(([x, y, z]) => [x, y, z] as Vec);
  // Every copy of a shared vertex needs the same control coordinates.
  // The palms are neutral. Camera fingers follow normalised arc length,
  // except for the index, where a pressure curve drives the shutter.
  const stations: number[] = [0];
  if (finger && !pressure && (b.fx === Fx.CameraGrip || b.fx === Fx.PrintGrip)) {
    let length = 0;
    for (let i = 1; i < points.length; i++) {
      length += Math.hypot(...sub(points[i]!, points[i - 1]!));
      stations.push(length);
    }
    for (let i = 1; i < points.length; i++) stations[i] = stations[i]! / length;
  }
  const station = (i: number) => finger ? (pressure?.[i] ?? stations[i] ?? i) : 0;
  const rings: Ring[] = [];
  let prev: Vec[] = [],
    normals: Vec[] = [];
  for (const [i, p] of points.entries()) {
    const last = Math.max(0, i - 1),
      next = Math.min(i + 1, points.length - 1);
    const tangent = unit(sub(points[next]!, points[last]!));
    axis = unit(sub(axis, scale(tangent, dot(tangent, axis))));
    const side = cross(tangent, axis);
    const [, , , h, w = h] = sections[i]!;
    const length = Math.hypot(...sub(points[next]!, points[last]!));
    const heightSlope = (sections[next]![3] - sections[last]![3]) / length;
    const widthSlope = ((sections[next]![4] ?? sections[next]![3]) -
      (sections[last]![4] ?? sections[last]![3])) / length;
    const rim: Vec[] = [],
      dirs: Vec[] = [];
    for (let j = 0; j < sides; j++) {
      const a = (j * 2 * Math.PI) / sides,
        u = Math.cos(a),
        v = Math.sin(a);
      rim.push(add(p, add(scale(axis, h * u), scale(side, w * v))));
      const slope = heightSlope * u * u + widthSlope * v * v * h / w;
      dirs.push(unit(add(add(scale(axis, u), scale(side, (v * h) / w)), scale(tangent, -slope))));
    }
    // On the shutter release a short motion transfers from pad to nail.
    const uv = [finger, station(last), finger, station(i)];
    if (nail) rings.push({ rim, dirs, station: station(i) });
    if (i)
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides;
        b.quad(
          prev[j]!,
          prev[k]!,
          rim[k]!,
          rim[j]!,
          color,
          M.Skin,
          b.fx,
          uv,
          [normals[j]!, normals[k]!, dirs[k]!, dirs[j]!],
        );
      }
    prev = rim;
    normals = dirs;
  }
  if (nail) thumbnail(b, rings, nail[0], nail[1]);
}

export function hand(b: Mesh, pot: boolean) {
  b.fx = pot ? Fx.PourHand : Fx.Hand;
  const skin = 0xbc8060;
  // Palm. Fingers close around the far side of the loop, with the index
  // and middle finger tucked inside and the little finger supporting it.
  loft(
    b,
    [
      [0.118, 0.066, -0.016, 0.005, 0.004],
      [0.121, 0.064, -0.012, 0.03, 0.012],
      [0.123, 0.062, 0.003, 0.041, 0.018],
      [0.122, 0.061, 0.022, 0.042, 0.021],
      [0.125, 0.059, 0.033, 0.041, 0.021],
      [0.128, 0.058, 0.041, 0.038, 0.022],
      [0.132, 0.056, 0.052, 0.034, 0.021],
      [0.137, 0.054, 0.062, 0.031, 0.023],
      [0.14, 0.051, 0.081, 0.029, 0.022],
      [0.145, 0.05, 0.101, 0.031, 0.023],
    ],
    skin,
    20,
  );
  for (let i = 0; i < 4; i++) {
    const y = 0.091 - i * 0.0189,
      r = [0.0102, 0.0105, 0.0096, 0.0085][i]!;
    const x = 0.074 + (pot ? -0.005 : 0) + [0.002, -0.002, 0.002, 0.009][i]!;
    const z = (pot ? -0.009 : 0) + [0.001, -0.003, -0.001, 0.004][i]!;
    loft(
      b,
      [
        [0.126, y, 0.019, r * 0.89],
        [0.128, y, 0.006, r * 1.06, r * 1.23],
        [0.126, y, -0.004, r * 1.16, r * 1.32],
        [0.122, y, -0.009, r * 1.14],
        [0.117, y, -0.021 + z, r],
        [0.11, y, -0.03 + z, r * 1.09],
        [0.101, y, -0.032 + z, r],
        [0.086, y, -0.029 + z, r * 0.93],
        [x + 0.003, y, -0.02 + z, r],
        [x, y, -0.008 + z, r * 0.89],
        [x + 0.001, y + 0.001, 0.005, r * 0.89, r * 0.96],
        [x + 0.005, y + 0.002, 0.011, r * 0.71],
        [x + 0.009, y + 0.002, 0.013, 0.0001],
      ],
      i === 3 ? 0xab6951 : 0xc58565,
      12,
      [0, 1, 0],
      i + 2,
    );
  }
  // Opposed thumb crosses the near rim of the handle. Nail, cuticle and
  // two folds under the joint have their own surface response.
  loft(
    b,
    [
      [0.139, 0.053, 0.063, 0.017],
      [0.122, 0.068, 0.054, 0.021],
      [0.109, 0.079, 0.047, 0.021],
      [0.101, 0.091, 0.037, 0.016],
      [0.096, 0.098, 0.029, 0.0156],
      [0.093, 0.101, 0.024, 0.0141],
      [0.088, 0.105, 0.017, 0.0146],
      [0.081, 0.109, 0.008, 0.0133],
      [0.077, 0.11, 0.001, 0.012],
      [0.075, 0.11, -0.005, 0.009],
      [0.074, 0.109, -0.01, 0.003],
      [0.074, 0.109, -0.011, 0.0001],
    ],
    0xc98b67,
    18,
  );
  loft(
    b,
    [
      [0.089, 0.115, 0.019, 0.0004, 0.002],
      [0.087, 0.116, 0.016, 0.0018, 0.0068],
      [0.081, 0.12, 0.007, 0.0022, 0.0076],
      [0.078, 0.121, 0.002, 0.0016, 0.0065],
      [0.077, 0.121, 0, 0.0001, 0.004],
    ],
    0xe4ac8c,
    10,
    [0.42, 0.84, 0.12],
  );
  for (let i = 0; i < 2; i++) {
    const d = i * 0.003;
    b.curve(
      [0.088 + d, 0.111 - d, 0.03 + d],
      [0.096 + d, 0.115 - d, 0.024 + d],
      [0.103 + d, 0.11 - d, 0.022 + d],
      0.00041,
      0x965941,
      M.Skin,
      5,
    );
  }
  cuff(b, pot ? Fx.PourSleeve : Fx.Sleeve);
}

// Sleeve rings are skinned along a curved wrist-to-elbow centreline in
// every pass. z encodes distance along the forearm, independent of reach.
export function cuff(b: Mesh, group: Fx) {
  b.fx = group;
  b.at([0, 0, 0]);
  const sleeve = (rings: [number, number][], color: number) =>
    b.lathe([0, 0, 0], [0, 0, 1], rings, color, M.Cloth, 20);
  sleeve(
    [
      [0, 0],
      [0, 0.033],
      [0.012, 0.037],
      [0.035, 0.04],
      [0.096, 0.042],
      [0.132, 0.044],
      [0.14, 0.041],
    ],
    0x262727,
  );
  sleeve(
    [
      [0.046, 0.041],
      [0.052, 0.042],
      [0.063, 0.0415],
      [0.069, 0.041],
    ],
    0x866347,
  );
  sleeve(
    [
      [0.122, 0.039],
      [0.128, 0.053],
      [0.151, 0.056],
      [0.2, 0.06],
      [0.24, 0.056],
      [0.266, 0.057],
      [0.308, 0.067],
      [0.371, 0.07],
      [0.411, 0.063],
      [0.443, 0.062],
      [0.47, 0.07],
      [0.54, 0.074],
      [0.586, 0.07],
      [0.629, 0.064],
      [0.656, 0.074],
      [0.692, 0.077],
      [0.74, 0.071],
      [0.82, 0.074],
      [1, 0.084],
    ],
    0x345551,
  );
  b.fx = Fx.None;
}

import { Fx, M, type Mesh } from './mesh';
import { type Vec, cross, lerp, random, range, sub, unit } from './space';

const { abs, sin, cos, exp } = Math;
const bell = (v: number) => exp(-v * v);
const dye = 0x844035;
const warp = 38, weft = 26;

// Desk coordinates. Preserve the 16 mm pile under the chair's moving base.
// The warp has pulled tight at the front left corner and the binding has
// risen slightly where feet catch it on the way back from the window.
function yarn(u: number, v: number): Vec {
  const x = 2 * u - 1, z = 2 * v - 1;
  const edge = range(Math.max(abs(x), abs(z)), .66, 1);
  const twist = bell((x + 1) * 7.1) * bell((z - 1) * 10);
  const kicked = bell((x + .596 + .41 * (1 - z)) * 18) * bell((1 - z) * 8.3);
  const ripple = .0013 * sin(18 * x - 4 * z) + .0008 * sin(35 * z + 6 * x);
  const lift = .0086 * twist + .0065 * kicked;
  return [
    -.022 + x * 1.016 + edge * (.0041 * sin(12 * z) + .0021 * cos(29 * z + x) + .014 * twist),
    .016 + edge * (ripple + lift),
    .978 + z * .917 + edge * (.0037 * sin(7 * x - z) + .0013 * cos(41 * x) - .017 * twist - .006 * kicked),
  ];
}

const curve = (i: number, n: number) => .5 - .5 * cos(i * Math.PI / n);

// Three sections around the folded selvedge share each corner, with
// separate yarn and jute colours below the decorated face.
function binding(b: Mesh, edge: Vec[]) {
  const bound = edge.map(p => {
    const x = p[0], z = p[2];
    const dx = x < -.98 ? -.004 : x > .975 ? .004 : 0;
    const dz = z < .084 ? -.004 : z > 1.86 ? .004 : 0;
    const y = Math.max(.001, p[1] - .015);
    return [p, [x + dx, p[1] - .003, z + dz], [x + dx, y + .003, z + dz], [x, y, z]] as Vec[];
  });
  const colors = [0x9b6242, 0x604133, 0x443329];
  for (let i = 0; i < edge.length; i++) {
    const a = bound[i]!, c = bound[(i + 1) % edge.length]!;
    for (let j = 0; j < 3; j++)
      b.quad(a[j]!, a[j + 1]!, c[j + 1]!, c[j]!, colors[j]!, M.Cloth);
  }
}

// Cotton warp ends emerge from below the binding. Groups are tied in
// pairs then diverge on the boards. Short broken ends cluster in the path.
function fringe(b: Mesh, side: -1 | 1) {
  const rng = random(1024 + side);
  const n = side > 0 ? 173 : 131;
  const at = (p: Vec, d: number): Vec => [p[0] + d, p[1], p[2]];
  const ribbon = (a: Vec, c: Vec, d: Vec, e: Vec, tint: number, dir: number) => {
    if (dir * side > 0) b.quad(a, c, d, e, tint, M.Cloth);
    else b.quad(e, d, c, a, tint, M.Cloth);
  };
  for (let i = 0; i < n; i++) {
    const u = .006 + .988 * (i + rng() * .28) / n;
    const wear = side > 0 ? bell((u - .263) * 8) : 0;
    if (rng() < .027 + .31 * wear) continue;
    const root = yarn(u, side > 0 ? 1 : 0);
    const height = Math.max(.003, root[1] - .010);
    const width = (.0033 + .0015 * rng()) * 173 / n;
    const length = (.034 + .028 * rng()) * (1 - .68 * wear * rng());
    const brush = length * (.32 * sin(41 * u) - .21 * cos(13 * u) - .23 * wear);
    const tint = [0xcaad7f, 0xad8a62, 0xb9a382, 0xa48969, 0x92755b][Math.floor(rng() * 5)]!;
    const knot: Vec = [root[0] + .1 * brush, height + .0005, root[2] + side * .008];
    root[1] = height;
    ribbon(at(root, -width), at(knot, -width * .71), at(knot, width * .71), at(root, width), tint, 1);
    for (const dir of [-1, 1]) {
      const tip: Vec = [root[0] + brush + dir * (.002 + rng() * .007), .0007 + .0018 * rng(),
        root[2] + side * length * (.82 + .23 * rng())];
      const knee = lerp(knot, tip, .47);
      knee[0] += .005 * (rng() - .5);
      knee[1] = .0011 + .0023 * rng();
      ribbon(knot, knee, at(knee, width * dir), at(knot, width * dir * .74), tint, dir);
      ribbon(knee, tip, at(tip, width * dir * .61), at(knee, width * dir), tint, dir);
    }
  }
}

export function rug(b: Mesh) {
  const grid = Array.from({ length: weft + 1 }, (_, j) =>
    Array.from({ length: warp + 1 }, (_, i) => yarn(curve(i, warp), curve(j, weft))));
  const normals = grid.map((row, j) => row.map((p, i) => {
    const across = sub(row[i + 1] ?? p, row[i - 1] ?? p);
    const along = sub(grid[j + 1]?.[i] ?? p, grid[j - 1]?.[i] ?? p);
    return unit(cross(along, across));
  }));
  // Move UVs above one so the finishing pass can tell the hand-knotted
  // face apart from the binding and exposed cotton in the same batch.
  for (let j = 0; j < weft; j++) for (let i = 0; i < warp; i++) {
    const a = grid[j]!, c = grid[j + 1]!, na = normals[j]!, nc = normals[j + 1]!;
    b.quad(a[i]!, c[i]!, c[i + 1]!, a[i + 1]!, dye, M.Cloth, Fx.None,
      [2 + curve(j, weft), curve(i, warp), 2 + curve(j + 1, weft), curve(i + 1, warp)],
      [na[i]!, nc[i]!, nc[i + 1]!, na[i + 1]!]);
  }
  const edge = grid[0]!.slice(0, -1);
  for (let j = 0; j < weft; j++) edge.push(grid[j]![warp]!);
  for (let i = warp; i > 0; i--) edge.push(grid[weft]![i]!);
  for (let j = weft; j > 0; j--) edge.push(grid[j]![0]!);
  binding(b, edge);
  fringe(b, -1);
  fringe(b, 1);
}

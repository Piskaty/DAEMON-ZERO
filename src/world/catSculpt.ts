import { Fx, M, type Mesh } from './mesh';
import { add, clamp, cross, lerp, random, scale, sub, unit, type Vec } from './space';

// Sculpt in millimetres. Use a single conversion to metres at the mesh
// boundary so a lip profile, a whisker and the whole spine share a frame.
export const tau = 2 * Math.PI;
export const bell = (x: number) => Math.exp(-x * x);
export const mm = (p: Vec) => scale(p, 0.001);
export type Sections = readonly (readonly number[])[];
export function spline(rows: Sections, at: number, k: number) {
  const i = Math.min(rows.length - 2, Math.floor(at));
  const t = at - i, u = 1 - t;
  const prev = rows[Math.max(0, i - 1)]![k]!, a = rows[i]![k]!, b = rows[i + 1]![k]!;
  const next = rows[Math.min(rows.length - 1, i + 2)]![k]!;
  return a + (b - a) * t * t * (3 - 2 * t) + 0.5 * t * u * ((b - prev) * u - (next - a) * t);
}

type Brush = (s: number, t: number) => Vec;
type Corner = { p: Vec; n: Vec };
export type Grid = Corner[][];
type Seams = {
  cut?: (column: number, row: number) => boolean;
  border?: readonly Corner[];
  foldEnd?: boolean;
};
export const ivory = 0xffffff;

// The control loops are also the groom's roots. Interpolated loop normals
// are shared at seams, including the wrap under the animal and the ear rims.
export function skin(b: Mesh, cols: number, rows: number, point: Brush, tint = ivory, loop = true, seams?: Seams) {
  const grid: Grid = [];
  for (let j = 0; j <= rows; j++) {
    const line: Corner[] = [];
    for (let i = 0; i <= cols; i++) {
      if (i === cols && loop) line.push(line[0]!);
      else line.push({ p: point(i / cols, j / rows), n: [0, 0, 0] });
    }
    grid.push(line);
  }
  for (let j = 0; j <= rows; j++) {
    const line = grid[j]!;
    for (let i = 0; i <= cols; i++) {
      if (i === cols && loop) continue;
      const left = i ? i - 1 : loop ? cols - 1 : 0;
      const right = i < cols ? i + 1 : loop ? 1 : cols;
      let across = sub(line[right]!.p, line[left]!.p);
      if (Math.abs(across[0]) + Math.abs(across[1]) + Math.abs(across[2]) < 0.0001) {
        const adjacent = grid[j ? j - 1 : 1]!;
        across = sub(adjacent[right]!.p, adjacent[left]!.p);
      }
      const before = grid[Math.max(0, j - 1)]!, after = grid[Math.min(rows, j + 1)]!;
      let along = sub(after[i]!.p, before[i]!.p);
      if (j === rows && seams?.foldEnd) {
        // The last dorsal row meets the sole at the ends of the toes.
        // Continue across the join for a common normal on both surfaces.
        const opposite = (cols * 1.5 - i) % cols;
        if (opposite !== i) along = sub(before[opposite]!.p, before[i]!.p);
      }
      if (Math.abs(along[0]) + Math.abs(along[1]) + Math.abs(along[2]) < 0.0001) {
        const k = i ? i - 1 : 1;
        along = sub(after[k]!.p, before[k]!.p);
      }
      const n = unit(cross(across, along));
      if (seams?.border && j === rows) line[i]!.n = seams.border[i]!.n;
      else line[i]!.n = seams?.border && n[2] < 0 ? scale(n, -1) : n;
    }
  }
  for (let j = 0; j < rows; j++) {
    const row = grid[j]!, next = grid[j + 1]!;
    for (let i = 0; i < cols; i++) {
      if (seams?.cut?.(i,j)) continue;
      const a = row[i]!, k = row[i + 1]!, c = next[i + 1]!, d = next[i]!;
      b.quad(mm(a.p), mm(k.p), mm(c.p), mm(d.p), tint, M.Fur, b.fx,
        [i / cols, j / rows, (i + 1) / cols, (j + 1) / rows], [a.n, k.n, c.n, d.n]);
    }
  }
  return grid;
}

type Comb = (p: Vec, u: number, v: number) => Vec | undefined;

// Pointed cards, cut to the clump silhouette in geometry. No discard or
// alpha-to-coverage in the Z pass. Each card follows its root on the rig,
// even at the tips of the tail and ears. Preserve the underlying UVs.
export function groom(b: Mesh, grid: Grid, count: number, seed: number, comb: Comb, length: number, loft: number,
  width: number, tint = 0xfffcf4) {
  const rng = random(seed), cols = grid[0]!.length - 1, rows = grid.length - 1;
  for (let k = 0; k < count; k++) {
    const u = rng(), v = rng();
    const i = Math.floor(u * cols), j = Math.floor(v * rows);
    const a = grid[j]![i]!, c = grid[j + 1]![i + 1]!;
    const b0 = grid[j]![i + 1]!, d = grid[j + 1]![i]!;
    const x = u * cols - i, y = v * rows - j;
    const p = lerp(lerp(a.p, b0.p, x), lerp(d.p, c.p, x), y);
    const delta = comb(p, u, v);
    if (!delta) continue;
    const n = unit(lerp(lerp(a.n, b0.n, x), lerp(d.n, c.n, x), y));
    let across = unit(cross(n, delta));
    const tangent = cross(across, n);
    const h = 0.39 + 0.76 * rng() ** 2;
    const s = width * (0.24 + 0.77 * rng());
    const axis = add(scale(tangent, h * length), scale(across, (rng() - 0.5) * 0.42 * length));
    const root = add(p, scale(n, -0.36));
    const end = add(add(p, axis), scale(n, h * loft));
    if (b.fx <= Fx.CatPaw && end[2] < 95) end[1] = Math.max(0.35, end[1]);
    // Some clumps present their narrow edge to the camera. Cant them to
    // catch highlights even when viewed straight along the tangent.
    across = add(across, scale(n, (rng() - 0.5) * 1.24));
    const tipNormal = unit(add(n, scale(tangent, 0.19)));
    const du = Math.min(0.002, u, 1 - u), tv = clamp(v + 0.003);
    // Keep a strand's melanin variation fixed along its length, even
    // when the comb and skin end up facing different lights.
    const pigment = (tint & 0xffff00) | Math.round(205 * h - 17);
    b.quad(mm(sub(root, scale(across, s))), mm(add(root, scale(across, s))), mm(end), mm(end),
      pigment, M.Fur, b.fx, [u - du, v, u + du, v, u, tv, u, tv], [n, n, tipNormal, tipNormal]);
  }
}

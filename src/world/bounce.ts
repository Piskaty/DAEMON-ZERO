import { voxels, probes, probeSpacing as spacing } from './mesh';
import { lamp, lantern, shade, filament, pilot } from './space';
import { bounceSlices } from './indirect';

const { x: w, y: h, z: d, density } = voxels;
const slice = w * h;
const plane = probes.x * probes.y * probes.z * 4;
export const probeBytes = plane * bounceSlices;
type Sources = {
  bedside: boolean; reading: boolean; galley: boolean; globe: boolean;
  pilot: boolean; string: boolean; picture: boolean; windows: boolean;
};

// Index zero is air. One terminates a ray on a black surface, two admits
// daylight through either window, and each higher index owns one surfel.
const blocked = 1, exterior = 2;
const colours = 7; // fixed RGB, desk luminance, window RGB

// Quantise the mean normal of each static patch to a lattice direction.
// The high byte doubles as occupancy, even for completely black paint.
export function normalCode(nx: number, ny: number, nz: number) {
  const scale = 1 / (Math.max(Math.abs(nx), Math.abs(ny), Math.abs(nz)) || 1);
  return (14 + Math.round(nx * scale) + 3 * Math.round(ny * scale) + 9 * Math.round(nz * scale)) << 24;
}
const orientation = Array.from({ length: 28 }, (_, i) => {
  const x = (i - 1) % 3 - 1, y = Math.floor((i - 1) / 3) % 3 - 1, z = Math.floor((i - 1) / 9) - 1;
  const scale = 1 / (Math.hypot(x, y, z) || 1);
  return { x: x * scale, y: y * scale, z: z * scale, sx: x, sy: y, sz: z, offset: x + y * w + z * slice };
});

// Every ray begins at a cell centre. Precompute exact grid crossings once
// for the entire bake. Even one-voxel boards stop oblique paths. The black
// guard shell and the two apertures terminate every walk inside the field.
function directions(count: number, reach: number) {
  return Array.from({ length: count }, (_, i) => {
    const y = 2 * (i + .5) / count - 1, r = Math.sqrt(1 - y * y), angle = i * 2.39996323;
    const x = r * Math.cos(angle), z = r * Math.sin(angle);
    const dx = Math.abs(1 / x), dy = Math.abs(1 / y), dz = Math.abs(1 / z);
    const offsets: number[] = [], distances: number[] = [];
    let ix = .5 * dx, iy = .5 * dy, iz = .5 * dz, index = 0;
    for (;;) {
      const t = Math.min(ix, iy, iz);
      if (t > reach) break;
      if (ix === t) { ix += dx; index += Math.sign(x); }
      if (iy === t) { iy += dy; index += Math.sign(y) * w; }
      if (iz === t) { iz += dz; index += Math.sign(z) * slice; }
      offsets.push(index);
      distances.push(t);
    }
    return { x, y, z, offsets: Int32Array.from(offsets), distances: Float32Array.from(distances) };
  });
}

// Work on exposed patches only. The lamp, room circuit and window remain
// independent all the way through both diffuse transfers and the GPU lookup.
function surfaces(solid: Uint32Array, lights: Sources) {
  const grid = new Uint32Array(solid.length);
  const patches = [0, 0, 0];
  for (let z = 0, i = 0; z < d; z++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    if (!x || !y || !z || x === w - 1 || y === h - 1 || z === d - 1) {
      const glazing = y >= 14 && y <= 60 && ((z === 0 && x > 2 && x < w - 3) || (x === w - 1 && z > 2 && z < 40));
      grid[i] = lights.windows && glazing ? exterior : blocked;
      continue;
    }
    const shade = solid[i]!;
    if (!shade) continue;
    const normal = orientation[shade >>> 24]!;
    if (solid[i + normal.offset] || !(shade & 0xffffff)) {
      grid[i] = blocked;
      continue;
    }
    grid[i] = patches.length;
    patches.push(i);
  }
  return { grid, patches };
}

// Inject the lamps into diffuse albedo once. The last part of the ray
// lies inside the actual shade, so stop just short of each diffuser.
function lamps(
  patches: number[], grid: Uint32Array, solid: Uint32Array, lights: Sources,
) {
  const direct = new Float32Array(colours * patches.length);
  function incident(
    cell: number, normal: typeof orientation[number],
    dx: number, dy: number, dz: number, radius: number,
  ) {
    const d2 = dx * dx + dy * dy + dz * dz;
    const cosine = normal.x * dx + normal.y * dy + normal.z * dz;
    if (cosine <= 0 || d2 > 12) return 0;
    // Trace from the exposed neighbour to the diffuser. Walk every grid
    // crossing, including short segments touching the side of a thin shelf.
    let start = cell + normal.offset;
    dx = dx * density - normal.sx;
    dy = dy * density - normal.sy;
    dz = dz * density - normal.sz;
    const limit = 1 - radius / Math.sqrt(dx * dx + dy * dy + dz * dz);
    const tx = Math.abs(1 / dx), ty = Math.abs(1 / dy), tz = Math.abs(1 / dz);
    let ix = .5 * tx, iy = .5 * ty, iz = .5 * tz;
    for (;;) {
      const t = Math.min(ix, iy, iz);
      if (t >= limit) break;
      if (ix === t) { ix += tx; start += Math.sign(dx); }
      if (iy === t) { iy += ty; start += Math.sign(dy) * w; }
      if (iz === t) { iz += tz; start += Math.sign(dz) * slice; }
      if (grid[start]) return 0;
    }
    return cosine / (Math.sqrt(d2) * (.135 + d2));
  }
  for (let j = 3; j < patches.length; j++) {
    const i = patches[j]!, paint = solid[i]!, n = orientation[paint >>> 24]!;
    const x = i % w + .5, y = Math.floor(i / w) % h + .5, z = Math.floor(i / slice) + .5;
    const X = (x - w * .5) / density, Y = (y - 2) / density, Z = (z - d * .5) / density;
    let amber = 0, tube = 0, paper = 0, task = 0;
    if (lights.bedside && Z > -1 && X < 1.68)
      paper = incident(i, n, lantern[0] - X, lantern[1] - Y, lantern[2] - Z, 5.2);
    if (lights.reading && X < -2.35 && Z > 1.18 && Y < 1.435) {
      const dx = -3.915 - X, dy = 1.435 - Y;
      for (const anchor of [2.012, 2.492]) {
        const dz = anchor - Z;
        const cone = dy / Math.sqrt(.005 + dx * dx + dy * dy + dz * dz);
        amber += .32 * Math.max(0, Math.min(1, (cone - .71) * 4)) * incident(i, n, dx, dy, dz, 1.1);
      }
    }
    if (lights.galley && Y < 1.73 && X < -1.32) {
      for (const anchor of [-.365, .785]) {
        const dz = anchor - Z;
        tube += .48 * incident(i, n, -3.71 - X, 1.726 - Y, dz - Math.max(-.274, Math.min(.274, dz)), 1.7);
      }
    }
    if (lights.picture && X > 2.56 && Y < 2.62 && Z > -.95 && Z < 1.9)
      tube += .41 * incident(i, n, 3.683 - X, 2.628 - Y, Math.max(-.29, Math.min(1.268, Z)) - Z, 1.7);
    if (lights.globe && Z < -1.45 && Math.abs(X - shade[0]) < 1.29)
      amber += .72 * incident(i, n, shade[0] - X, shade[1] - Y, shade[2] - Z, 2.7);
    if (lights.pilot && Z < -2.04 && Y < pilot[1])
      amber += .12 * incident(i, n, pilot[0] - X, pilot[1] - Y, pilot[2] - Z, 1.1);
    if (lights.string && Z < -1.22 && Y > 1.21) {
      const target = filament.first + filament.step * Math.max(0, Math.min(9, Math.round((X - filament.first) / filament.step)));
      amber += .143 * incident(i, n, target - X, filament.height - Y, filament.z - Z, 1.3);
    }
    if (Y < lamp[1]) {
      const dx = lamp[0] - X, dy = lamp[1] - Y, dz = lamp[2] - Z;
      const cosine = (-.07428 * dx + .92848 * dy - .35839 * dz) / Math.sqrt(dx * dx + dy * dy + dz * dz);
      task = Math.min(1, Math.max(0, (cosine - .27) * 2)) * incident(i, n, dx, dy, dz, 3.1);
    }
    const r = ((paint & 255) / 255) ** 2, g = (((paint >>> 8) & 255) / 255) ** 2, b = (((paint >>> 16) & 255) / 255) ** 2;
    const p = j * colours;
    direct[p] = r * (.84 * paper + tube + amber);
    direct[p + 1] = g * (.344 * paper + .68 * tube + .38 * amber);
    direct[p + 2] = b * (.129 * paper + .39 * tube + .102 * amber);
    direct[p + 3] = task * (.49 * r + .39 * g + .12 * b);
  }
  return direct;
}

// One cosine-weighted hemisphere gather per patch. Reusing the exact same
// visibility links for pass two prevents light from tunnelling through the
// desk or a closed cabinet. Only the albedo of the new hit is applied here.
function radiosity(solid: Uint32Array, lights: Sources, count: number) {
  const { grid, patches } = surfaces(solid, lights);
  const direct = lamps(patches, grid, solid, lights);
  const paths = directions(count, 7 * density);
  const links = new Uint32Array(count * patches.length);
  const weights = orientation.map(n => {
    let total = 0;
    const values = paths.map(ray => {
      const weight = Math.max(0, n.x * ray.x + n.y * ray.y + n.z * ray.z);
      total += weight;
      return weight;
    });
    return Float32Array.from(values, v => v / (total || 1));
  });
  const result = new Float32Array(direct.length);
  for (let j = 3; j < patches.length; j++) {
    const i = patches[j]!, paint = solid[i]!, code = paint >>> 24;
    const start = i + orientation[code]!.offset;
    const kernel = weights[code]!;
    let sky = 0;
    if (!grid[start]) for (let k = 0; k < count; k++) {
      const weight = kernel[k]!;
      if (!weight) continue;
      const offsets = paths[k]!.offsets;
      let hit = 0;
      for (let l = 0; l < offsets.length; l++) {
        hit = grid[start + offsets[l]!]!;
        if (hit) break;
      }
      if (hit === exterior) sky += weight;
      if (hit <= exterior) continue;
      const ray = paths[k]!, n = orientation[solid[patches[hit]!]! >>> 24]!;
      if (n.x * ray.x + n.y * ray.y + n.z * ray.z < 0) links[j * count + k] = hit * colours;
    }
    const p = j * colours;
    direct[p + 4] = sky * ((paint & 255) / 255) ** 2;
    direct[p + 5] = sky * (((paint >>> 8) & 255) / 255) ** 2;
    direct[p + 6] = sky * (((paint >>> 16) & 255) / 255) ** 2;
  }
  result.set(direct);
  for (let j = 3; j < patches.length; j++) {
    const paint = solid[patches[j]!]!, kernel = weights[paint >>> 24]!;
    const r = ((paint & 255) / 255) ** 2, g = (((paint >>> 8) & 255) / 255) ** 2, b = (((paint >>> 16) & 255) / 255) ** 2;
    const p = j * colours;
    for (let k = 0; k < count; k++) {
      const hit = links[j * count + k]!;
      if (!hit) continue;
      const a = kernel[k]!;
      result[p]! += a * r * direct[hit]!;
      result[p + 1]! += a * g * direct[hit + 1]!;
      result[p + 2]! += a * b * direct[hit + 2]!;
      result[p + 3]! += a * (.49 * r + .39 * g + .12 * b) * direct[hit + 3]!;
      result[p + 4]! += a * r * direct[hit + 4]!;
      result[p + 5]! += a * g * direct[hit + 5]!;
      result[p + 6]! += a * b * direct[hit + 6]!;
    }
  }
  return { grid, patches, result };
}

const energy = (x: number) => Math.min(255, Math.round(255 * Math.sqrt(x)));
const moment = (first: number, total: number) => 128 + Math.round(127 * first / (total + .0007));

export function bounceLight(solid: Uint32Array, out: Uint8Array, rays: number, lights: Sources) {
  const dense = rays > 100;
  const { grid, patches, result } = radiosity(solid, lights, dense ? 80 : 24);
  const reach = 6.4 * density;
  const sphere = directions(rays, reach);
  const { x: nx, y: ny, z: nz } = probes;
  const field = new Float32Array(plane * bounceSlices);
  const size = nx * ny * nz;
  const centres = new Int32Array(size);
  const channels = 12;
  let probe = 0;
  for (let z = spacing / 2; z < d; z += spacing)
    for (let y = spacing / 2; y < h; y += spacing)
      for (let x = spacing / 2; x < w; x += spacing, probe++) {
        let start = x + w * y + slice * z;
        // Move boundary samples into the apartment and move probes falling
        // inside a surface one cell out along its normal. Never step through
        // a second surface to find a replacement.
        if (x === 2) start++;
        if (x === w - 2) start--;
        if (y === 2) start += w;
        if (z === 2) start += slice;
        if (z === d - 2) start -= slice;
        if (grid[start]) start += orientation[solid[start]! >>> 24]!.offset;
        if (grid[start]) continue;
        centres[probe] = start;
        const p = probe * channels;
        for (const ray of sphere) {
          const offsets = ray.offsets;
          let hit = 0, k = 0;
          for (; k < offsets.length; k++) {
            hit = grid[start + offsets[k]!]!;
            if (hit) break;
          }
          if (hit <= exterior) continue;
          const n = orientation[solid[patches[hit]!]! >>> 24]!;
          if (n.x * ray.x + n.y * ray.y + n.z * ray.z >= 0) continue;
          const weight = (1 - ray.distances[k]! / reach) / rays;
          const value = hit * colours;
          for (let c = 0; c < colours; c++) field[p + c]! += result[value + c]! * weight;
          const warm = weight * (.3 * result[value]! + .6 * result[value + 1]! + .1 * result[value + 2]!);
          field[p + 7]! += warm * ray.x;
          field[p + 8]! += warm * ray.y;
          field[p + 9]! += warm * ray.z;
          field[p + 10]! += weight * result[value + 3]! * ray.y;
          field[p + 11]! += weight * (.3 * result[value + 4]! + .6 * result[value + 5]! + .1 * result[value + 6]!) * ray.y;
        }
      }

  // Smooth energy and its first angular moments together. A sample across a
  // board or a wall cannot contribute to this probe's spatial reconstruction.
  const aggregate = new Float32Array(channels), gain = dense ? 12 : 4;
  const neighbours = [-1, 1, -nx, nx, -nx * ny, nx * ny];
  const steps = [-1, 1, -w, w, -slice, slice];
  const warmPresent = lights.galley || lights.bedside || lights.reading || lights.pilot || lights.string || lights.globe || lights.picture;
  for (let i = 0; i < size; i++) {
    const start = centres[i]!, p = i * channels, q = i * 4;
    let total = gain;
    for (let c = 0; c < channels; c++) aggregate[c] = field[p + c]! * gain;
    if (start) for (let j = 0; j < neighbours.length; j++) {
      const other = i + neighbours[j]!, step = steps[j]!;
      if (centres[other] !== start + step * spacing) continue;
      if (grid[start + step] || grid[start + 2 * step] || grid[start + 3 * step]) continue;
      for (let c = 0; c < channels; c++) aggregate[c]! += field[other * channels + c]!;
      total++;
    }
    for (let c = 0; c < channels; c++) aggregate[c]! /= total;
    const a = aggregate;
    out[q] = energy(a[0]!);
    out[q + 1] = energy(a[1]!);
    out[q + 2] = energy(a[2]!);
    out[q + 3] = energy(a[3]!);
    out[plane + q] = energy(a[4]!);
    out[plane + q + 1] = energy(a[5]!);
    out[plane + q + 2] = energy(a[6]!);
    out[plane + q + 3] = moment(a[10]!, a[3]!);
    if (warmPresent) {
      const luma = .3 * a[0]! + .6 * a[1]! + .1 * a[2]!;
      for (let c = 0; c < 3; c++) out[2 * plane + q + c] = moment(a[7 + c]!, luma);
    }
    if (lights.windows) out[2 * plane + q + 3] = moment(a[11]!, .3 * a[4]! + .6 * a[5]! + .1 * a[6]!);
  }
}

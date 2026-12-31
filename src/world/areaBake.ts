import { Fx, M, stride, tileSize as size } from './mesh';
import { brewFoam } from './coffeeFoam';
import { lantern, type Vec } from './space';

import { floor, galleyLights, splash, wall, worktop, type Receiver } from './emitters';

const texels = size * size;

// Clip the scanline endpoints to the receiver. Both triangles set the same
// coverage value, so a sheet, a closed solid and multiple overlapping pieces
// occlude a given ray exactly once.
function triangle(mask: Uint8Array, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number) {
  if (y0 > y1) { const a = y0, b = x0; y0 = y1; x0 = x1; y1 = a; x1 = b; }
  if (y1 > y2) { const a = y1, b = x1; y1 = y2; x1 = x2; y2 = a; x2 = b; }
  if (y0 > y1) { const a = y0, b = x0; y0 = y1; x0 = x1; y1 = a; x1 = b; }
  const start = Math.max(0, Math.ceil(y0)), stop = Math.min(size, Math.ceil(y2));
  if (start >= stop) return;
  const left = (x2 - x0) / (y2 - y0);
  const a = (x1 - x0) / (y1 - y0), b = (x2 - x1) / (y2 - y1);
  for (let j = start; j < stop; j++) {
    const u = x0 + (j - y0) * left;
    const v = j < y1 ? x0 + (j - y0) * a : x1 + (j - y1) * b;
    const x = Math.max(0, Math.ceil(Math.min(u, v)));
    const end = Math.min(size, Math.ceil(Math.max(u, v)));
    if (end > x) mask.fill(1, j * size + x, j * size + end);
  }
}

// Gather the permanent surfaces intersecting the convex hull of a light and
// its receiver. All distances stay in metres until projection. Movable props
// never leave a ghost on the counter. Hanging lamps cannot shadow themselves.
function casters(data: ArrayLike<number>, end: number, plane: Receiver, emitter: Vec, radius: Vec, gap: number) {
  const { u, v, depth, at, sign, x, y, width, height } = plane;
  const du = size / width, dv = size / height;
  const reach = (emitter[depth] - at) * sign + radius[depth] - gap;
  const lo = [Math.min(x, emitter[u] - radius[u]), Math.min(y, emitter[v] - radius[v])];
  const hi = [Math.max(x + width, emitter[u] + radius[u]), Math.max(y + height, emitter[v] + radius[v])];
  const list: number[] = [];
  for (let q = 0; q < end; q += stride * 4) {
    const material = data[q + 11]!, fx = data[q + 12]!;
    if (fx !== Fx.None && fx !== Fx.Grate && fx !== Fx.Phone && fx !== Fx.Coat) continue;
    if (material === M.Glass || material === M.Halo || material === M.Shadow ||
        material === M.Water || material === M.Light || material === M.Steam) continue;
    let outside = 63;
    for (let k = q; k < q + stride * 4; k += stride) {
      const px = data[k + u]!, py = data[k + v]!, h = sign * (data[k + depth]! - at);
      outside &= (px < lo[0]! ? 1 : px > hi[0]! ? 2 : 0) |
        (py < lo[1]! ? 4 : py > hi[1]! ? 8 : 0) | (h < .001 ? 16 : h > reach ? 32 : 0);
    }
    if (outside) continue;
    for (let k = q; k < q + stride * 4; k += stride) {
      list.push((data[k + u]! - x) * du, (data[k + v]! - y) * dv, Math.max(0, sign * (data[k + depth]! - at)));
    }
  }
  return new Float32Array(list);
}

export function visibleEmitter(
  data: ArrayLike<number>, end: number, plane: Receiver, emitter: Vec, radius: Vec,
  samples: number, gap = .015,
) {
  const objects = casters(data, end, plane, emitter, radius, gap);
  const sum = new Uint16Array(texels), mask = new Uint8Array(texels);
  const { u, v, depth, sign, at, x, y, width, height } = plane;
  const light: Vec = [0, 0, 0];
  const a = new Float64Array(4), b = new Float64Array(4);
  for (let s = 0; s < samples; s++) {
    // Stratify the entire diffuser, from one end cap to the other. The
    // other coordinates and pixel centres use independent low-discrepancy
    // offsets. A disk is the projected solid angle of the paper globe.
    const t = (s + .5) / samples;
    const phi = s * 2.39996323;
    const radial = radius[0] === radius[1] && radius[1] === radius[2];
    if (radial) {
      light[depth] = emitter[depth];
      light[u] = emitter[u] + Math.sqrt(t) * radius[u] * Math.cos(phi);
      light[v] = emitter[v] + Math.sqrt(t) * radius[v] * Math.sin(phi);
    } else {
      light[0] = emitter[0] + radius[0] * Math.cos(phi);
      light[1] = emitter[1] + radius[1] * Math.sin(phi);
      light[2] = emitter[2] + radius[2] * (2 * t - 1);
    }
    const l = (light[depth] - at) * sign;
    const px = (light[u] - x) * size / width, py = (light[v] - y) * size / height;
    const jx = (.5 + s * .7548776662) % 1, jy = (.5 + s * .569840291) % 1;
    mask.fill(0);
    for (let i = 0; i < objects.length; i += 12) {
      let outside = 15, nearest = Infinity;
      for (let k = 0; k < 4; k++) {
        const j = i + k * 3, h = objects[j + 2]!;
        nearest = Math.min(nearest, h);
        const ratio = l / Math.max(.001, l - h);
        const ax = a[k] = px + (objects[j]! - px) * ratio - jx;
        const by = b[k] = py + (objects[j + 1]! - py) * ratio - jy;
        outside &= (ax < 0 ? 1 : ax >= size ? 2 : 0) | (by < 0 ? 4 : by >= size ? 8 : 0);
      }
      if (outside || nearest > l - gap) continue;
      triangle(mask, a[0]!, b[0]!, a[1]!, b[1]!, a[2]!, b[2]!);
      triangle(mask, a[0]!, b[0]!, a[2]!, b[2]!, a[3]!, b[3]!);
    }
    for (let i = 0; i < texels; i++) sum[i]! += mask[i]!;
  }
  return Uint8Array.from(sum, value => Math.round(255 * (1 - value / samples)));
}

export function bakeAreas(data: ArrayLike<number>, end: number, samples: number) {
  const out = new Uint8Array(8 * texels);
  function put(channel: number, visibility: Uint8Array) {
    const index = Math.floor(channel / 4) * texels * 4 + channel % 4;
    for (let i = 0; i < texels; i++) out[index + i * 4] = visibility[i]!;
  }
  for (const [i, z] of galleyLights.entries()) {
    const source: Vec = [-3.719, 1.751, z];
    const radius: Vec = [.018, .008, .29];
    put(i, visibleEmitter(data, end, splash, source, radius, samples));
    put(i + 2, visibleEmitter(data, end, worktop, source, radius, samples));
  }
  const globe: Vec = [.215, .215, .215];
  put(4, visibleEmitter(data, end, wall, lantern, globe, samples, .18));
  put(5, visibleEmitter(data, end, floor, lantern, globe, samples, .18));
  brewFoam(out.subarray(4 * texels));
  return out;
}

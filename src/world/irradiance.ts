import { bounceLight } from './bounce';
import { Fx, M, stride, voxels } from './mesh';

// File layout only. Separate the two fields and predict each voxel from
// the same position in the previous XY slice. Unsigned byte wraparound
// preserves negative differences exactly, including at thin occluders.
const sliceBytes = 2 * voxels.x * voxels.y;
export function encodeVolume(volume: Uint8Array, dst: Uint8Array) {
  const plane = volume.length / 2;
  for (let i = 0, j = 0; i < volume.length; i += 2, j++) {
    dst[j] = volume[i]! - (i < sliceBytes ? 0 : volume[i - sliceBytes]!);
    dst[plane + j] = volume[i + 1]! - (i < sliceBytes ? 0 : volume[i + 1 - sliceBytes]!);
  }
}

export function decodeVolume(src: Uint8Array) {
  const volume = new Uint8Array(src.length);
  const plane = src.length / 2;
  for (let i = 0, j = 0; i < volume.length; i += 2, j++) {
    volume[i] = src[j]! + (i < sliceBytes ? 0 : volume[i - sliceBytes]!);
    volume[i + 1] = src[plane + j]! + (i < sliceBytes ? 0 : volume[i + 1 - sliceBytes]!);
  }
  return volume;
}

// A two-channel 3D texture for the 8 × 6 metre room. The extra voxels on
// each side include the shell. Movable objects receive this light but never
// leave an imprint behind. Their shadows come from the live depth passes.
export function bakeVolume(data: ArrayLike<number>, end: number, bounce?: Uint8Array, rays?: number) {
  const { x: w, y: h, z: d, density: scale } = voxels;
  const slice = w * h,
    count = slice * d;
  const solid = new Uint32Array(count);
  const a = new Float32Array(count);
  const out = new Uint8Array(count * 2);
  let globe = false, string = false;
  // Scan along the two edges of each quad, then between the edges. This
  // also covers bent faces (leaves, shade, upholstery, bevels).
  for (let i = 0; i < end; i += stride * 4) {
    const material = data[i + 11]!,
      fx = data[i + 12]!;
    if (fx === Fx.Opal) globe = true;
    if (fx === Fx.String && data[i + 1]! > 2) string = true;
    if (
      (fx >= Fx.CatBody && fx <= Fx.CatFace) ||
      fx === Fx.Fan ||
      fx === Fx.Chair ||
      fx === Fx.ChairBase ||
      fx === Fx.Headphones ||
      fx === Fx.Cup ||
      fx === Fx.Blind ||
      fx === Fx.SideBlind ||
      fx === Fx.Drawer ||
      fx === Fx.Hand ||
      fx === Fx.Sleeve ||
      fx === Fx.PourSleeve ||
      fx === Fx.Plug ||
      fx === Fx.Lead ||
      fx === Fx.Carafe ||
      fx === Fx.Pour ||
      fx === Fx.PourHand ||
      fx === Fx.Cord ||
      fx === Fx.Blanket ||
      material === M.Shadow ||
      material === M.Steam ||
      material === M.Glass ||
      material === M.Halo
    )
      continue;
    const pigment =
      0x1000000 |
      Math.round(data[i + 8]! * 255) |
      (Math.round(data[i + 9]! * 255) << 8) |
      (Math.round(data[i + 10]! * 255) << 16);
    const j = i + stride,
      k = j + stride,
      l = k + stride;
    const x0 = data[i]!, y0 = data[i + 1]!, z0 = data[i + 2]!;
    const x1 = data[j]!, y1 = data[j + 1]!, z1 = data[j + 2]!;
    const x2 = data[k]!, y2 = data[k + 1]!, z2 = data[k + 2]!;
    const x3 = data[l]!, y3 = data[l + 1]!, z3 = data[l + 2]!;
    const lenIL = Math.hypot(x0 - x3, y0 - y3, z0 - z3);
    const lenJK = Math.hypot(x1 - x2, y1 - y2, z1 - z2);
    const lenIJ = Math.hypot(x0 - x1, y0 - y1, z0 - z1);
    const lenLK = Math.hypot(x3 - x2, y3 - y2, z3 - z2);
    const rows = Math.max(1, Math.ceil(Math.max(lenIL, lenJK) * scale * 1.35));
    const cols = Math.max(1, Math.ceil(Math.max(lenIJ, lenLK) * scale * 1.35));
    const halfW = w * 0.5, halfD = d * 0.5, invRows = 1 / rows, invCols = 1 / cols;
    for (let r = 0; r <= rows; r++) {
      const t = r * invRows,
        u = 1 - t;
      let x = (x0 * u + x3 * t) * scale + halfW;
      let y = (y0 * u + y3 * t) * scale + 2;
      let z = (z0 * u + z3 * t) * scale + halfD;
      const dx = ((x1 * u + x2 * t) * scale + halfW - x) * invCols;
      const dy = ((y1 * u + y2 * t) * scale + 2 - y) * invCols;
      const dz = ((z1 * u + z2 * t) * scale + halfD - z) * invCols;
      for (let c = 0; c <= cols; c++, x += dx, y += dy, z += dz) {
        if (x >= 0 && x < w && y >= 0 && y < h && z >= 0 && z < d)
          solid[(x | 0) + w * (y | 0) + slice * (z | 0)] = pigment;
      }
    }
  }

  // Six directional distance sweeps. Blend two falloff distances so the
  // contact at a shelf and the broader shade inside a recess both survive.
  function sweep(start: number, step: number, size: number) {
    let f = 0,
      b = 0;
    for (let n = 0; n < size; n++) {
      const i = start + n * step,
        j = start + (size - 1 - n) * step;
      f = solid[i] ? 1 : f * 0.848;
      b = solid[j] ? 1 : b * 0.848;
      a[i]! += f + f * f * f * 1.4;
      a[j]! += b + b * b * b * 1.4;
    }
  }
  for (let z = 0; z < d; z++) {
    for (let y = 0; y < h; y++) sweep(z * slice + y * w, 1, w);
    for (let x = 0; x < w; x++) sweep(z * slice + x, w, h);
  }
  for (let i = 0; i < slice; i++) sweep(i, slice, d);

  // Diffuse sky visibility travels in from the glazing. A widening footprint
  // allows light around the sides of furniture and softens distant shadows.
  for (let z = 0; z < d; z++) {
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = z * slice + y * w + x,
          j = 2 * i;
        let sum = a[i]! * 4 + a[i - 1]! + a[i + 1]! + a[i - w]! + a[i + w]!;
        if (z > 0 && z < d - 1) sum += a[i - slice]! + a[i + slice]!;
        out[j] = Math.max(32, Math.min(255, 295 - sum * 5.2));
        if (solid[i]) continue;
        if (z === 0) out[j + 1] = y >= 14 && y <= 61 ? 255 : 0;
        else {
          const p = j - 2 * slice + 1;
          out[j + 1] = Math.round(
            out[p]! * 0.32 +
              (out[p - 2]! + out[p + 2]!) * 0.165 +
              out[p + w * 2]! * 0.236 +
              out[p - w * 2]! * 0.114,
          );
        }
      }
  }
  if (bounce) bounceLight(solid, bounce, rays, globe, string);
  return out;
}

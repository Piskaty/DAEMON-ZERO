import { bounceLight } from './bounce';
import { Fx, M, stride, voxels } from './mesh';

// A two-channel 3D texture for the 8 × 6 metre room. The extra voxels on
// each side include the shell. Movable objects receive this light but never
// leave an imprint behind. Their shadows come from the live depth passes.
export function bakeVolume(data: number[], end: number, bounce?: Uint8Array) {
  const { x: w, y: h, z: d, density: scale } = voxels;
  const slice = w * h,
    count = slice * d;
  const solid = new Uint32Array(count);
  const a = new Float32Array(count);
  const out = new Uint8Array(count * 2);
  // Scan along the two edges of each quad, then between the edges. This
  // also covers bent faces (leaves, shade, upholstery, bevels).
  for (let i = 0; i < end; i += stride * 4) {
    const material = data[i + 11]!,
      fx = data[i + 12]!;
    if (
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
    const length = (s: number, t: number) =>
      Math.hypot(data[s]! - data[t]!, data[s + 1]! - data[t + 1]!, data[s + 2]! - data[t + 2]!);
    const rows = Math.max(1, Math.ceil(Math.max(length(i, l), length(j, k)) * scale * 1.35));
    const cols = Math.max(1, Math.ceil(Math.max(length(i, j), length(l, k)) * scale * 1.35));
    for (let r = 0; r <= rows; r++) {
      const t = r / rows,
        u = 1 - t;
      let x = (data[i]! * u + data[l]! * t) * scale + w / 2;
      let y = (data[i + 1]! * u + data[l + 1]! * t) * scale + 2;
      let z = (data[i + 2]! * u + data[l + 2]! * t) * scale + d / 2;
      const dx = ((data[j]! * u + data[k]! * t) * scale + w / 2 - x) / cols;
      const dy = ((data[j + 1]! * u + data[k + 1]! * t) * scale + 2 - y) / cols;
      const dz = ((data[j + 2]! * u + data[k + 2]! * t) * scale + d / 2 - z) / cols;
      for (let c = 0; c <= cols; c++, x += dx, y += dy, z += dz) {
        if (x >= 0 && x < w && y >= 0 && y < h && z >= 0 && z < d)
          solid[Math.floor(x) + w * Math.floor(y) + slice * Math.floor(z)] = pigment;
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
  if (bounce) bounceLight(solid, bounce);
  return out;
}

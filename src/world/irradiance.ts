import { bounceLight, normalCode } from './bounce';
import { Fx, M, probes, stride, tileSize, voxels } from './mesh';

// File layout only. Separate channels, then store differences from the
// previous XY slice (or row for the four contact maps). Unsigned byte
// wraparound preserves every code value, including at thin occluders.
const volumeLayout = { channels: 2, pitch: voxels.x * voxels.y };
export const probeLayout = { channels: 4, pitch: probes.x * probes.y };
export const contactLayout = { channels: 4, pitch: tileSize };
export function encodeVolume(volume: Uint8Array, dst: Uint8Array, layout = volumeLayout) {
  const { channels, pitch } = layout;
  const step = pitch * channels;
  for (let c = 0, j = 0; c < channels; c++) {
    for (let i = c; i < volume.length; i += channels)
      dst[j++] = volume[i]! - (i < step ? 0 : volume[i - step]!);
  }
}

export function decodeVolume(src: Uint8Array, layout = volumeLayout) {
  const volume = new Uint8Array(src.length);
  const { channels, pitch } = layout;
  const step = pitch * channels;
  for (let c = 0, j = 0; c < channels; c++) {
    for (let i = c; i < volume.length; i += channels)
      volume[i] = src[j++]! + (i < step ? 0 : volume[i - step]!);
  }
  return volume;
}

// A two-channel 3D texture for the 8 × 6 metre room. The extra voxels on
// each side include the shell. Movable objects receive this light but never
// leave an imprint behind. Their shadows come from the live depth passes.
export function bakeVolume(data: ArrayLike<number>, end: number, bounce?: Uint8Array, rays = 36, windows = false) {
  const { x: w, y: h, z: d, density: scale } = voxels;
  const slice = w * h,
    count = slice * d;
  const solid = new Uint32Array(count);
  const a = new Float32Array(count);
  const out = new Uint8Array(count * 2);
  const lights = {
    windows, bedside: false, reading: false, galley: false, string: false, pilot: false, globe: false, picture: false,
  };
  // Scan along the two edges of each quad, then between the edges. This
  // also covers bent faces (leaves, shade, upholstery, bevels).
  for (let i = 0; i < end; i += stride * 4) {
    const material = data[i + 11]!,
      fx = data[i + 12]!;
    if (fx === Fx.Opal) lights.globe = true;
    if (fx === Fx.String && material === M.Light) {
      if (data[i + 1]! > 2) lights.string = true;
      else lights.pilot = true;
    }
    if (fx === Fx.Bedside && material === M.Shade) lights.bedside = true;
    if (fx === Fx.Bedside && material === M.Light) lights.reading = true;
    if (fx === Fx.Kitchen && material === M.Light) {
      if (data[i]! < 0) lights.galley = true;
      else lights.picture = true;
    }
    if (
      material === M.Fur ||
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
      (fx >= Fx.InstantCamera && fx <= Fx.TapCold) ||
      (fx >= Fx.InstantPrint && fx <= Fx.PrintCuff) ||
      (fx >= Fx.TrouserLeft && fx <= Fx.RestCuff) ||
      material === M.Shadow ||
      material === M.Steam ||
      material === M.Glass ||
      material === M.Halo
    )
      continue;
    const j = i + stride,
      k = j + stride,
      l = k + stride;
    const axis = (c: number) => data[i + c]! + data[j + c]! + data[k + c]! + data[l + c]!;
    // Screens and diffusers emit separately. Conductors scatter only
    // their diffuse share into the probe field.
    const diffuse = material === M.Tube || material === M.Graph || material === M.Light || material === M.Shade
      ? 0 : material === M.Steel ? 151 : 255;
    const pigment =
      normalCode(axis(3), axis(4), axis(5)) |
      Math.round(data[i + 8]! * diffuse) |
      (Math.round(data[i + 9]! * diffuse) << 8) |
      (Math.round(data[i + 10]! * diffuse) << 16);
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

  // Angular visibility in 26 directions. Each undirected lattice line is
  // visited from both ends once. The two lobes have 16 cm and 48 cm ranges:
  // a board should cut off nearby spill and also cast shade into an alcove.
  function sweep(dx: number, dy: number, dz: number) {
    const step = dx + dy * w + dz * slice;
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const falloff = Math.exp(-length / (scale * .48));
    const weight = length === 1 ? .047 : length < 1.5 ? .038 : .033;
    const x0 = dx > 0 ? 0 : w - 1, y0 = dy > 0 ? 0 : h - 1, z0 = dz > 0 ? 0 : d - 1;
    function line(x: number, y: number, z: number) {
      const size = Math.min(dx ? (dx > 0 ? w - x : x + 1) : Infinity,
        dy ? (dy > 0 ? h - y : y + 1) : Infinity, dz ? (dz > 0 ? d - z : z + 1) : Infinity);
      let i = x + w * y + slice * z, j = i + step * (size - 1);
      let f = 0, b = 0;
      for (let n = 0; n < size; n++, i += step, j -= step) {
        f = solid[i] ? 1 : f * falloff;
        b = solid[j] ? 1 : b * falloff;
        a[i]! += weight * f * (.4 + .6 * f * f);
        a[j]! += weight * b * (.4 + .6 * b * b);
      }
    }
    // Start at each incoming face, assigning shared edges to the first face.
    if (dx) for (let z = 0; z < d; z++) for (let y = 0; y < h; y++) line(x0, y, z);
    if (dy) for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) if (!dx || x !== x0) line(x, y0, z);
    if (dz) for (let y = 0; y < h; y++) if (!dy || y !== y0)
      for (let x = 0; x < w; x++) if (!dx || x !== x0) line(x, y, z0);
  }
  for (let z = 0; z <= 1; z++)
    for (let y = z ? -1 : 0; y <= 1; y++)
      for (let x = z || y ? -1 : 1; x <= 1; x++) sweep(x, y, z);

  // Diffuse sky visibility travels in from the glazing. A widening footprint
  // allows light around the sides of furniture and softens distant shadows.
  for (let z = 0; z < d; z++) {
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = z * slice + y * w + x,
          j = 2 * i;
        let sum = a[i]! * 4 + a[i - 1]! + a[i + 1]! + a[i - w]! + a[i + w]!;
        if (z > 0 && z < d - 1) sum += a[i - slice]! + a[i + slice]!;
        out[j] = Math.max(32, Math.min(255, 272 - sum * 37));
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
  if (bounce) bounceLight(solid, bounce, rays, lights);
  return out;
}

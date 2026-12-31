import type { SceneData } from './build';
import { Fx, M } from './mesh';

// These surfaces cover most of the opaque pixels. A constant material lets
// the shader compiler drop unrelated finishes, emitters and reflection paths.
// Keep a single general program for everything else, including the live CRT.
// Keep the entire fur draw last. A view away from the sill can then
// truncate both the depth-only draw and the material draw at the same seam.
export const surfaceKinds = [M.Wood, M.Floor, M.Steel, M.Wall, M.Enamel, M.Cloth, undefined, M.Fur] as const;

type Interior = Pick<SceneData, 'indices' | 'vertices' | 'roomSplit' | 'sectors' | 'interior'>;

// The cat can move across this part of the window's orthographic depth
// map. Bounds are in normalised coordinates, rounded out to full tiles.
export const sillTile = [26 / 64, 7 / 64, 11 / 64, 21 / 64] as const;

// The clear coat blurs the outer hairs below the size of one pixel.
// Collect the moving skin and the visitor's reaching hand once from
// the same tile, skipping the degenerate quads used by the guard hairs.
export function sillReflection(vertices: ArrayBuffer, casters: Uint32Array) {
  const bytes = new Uint8Array(vertices);
  const output = new Uint32Array(casters.length);
  let end = 0;
  for (let i = 0; i < casters.length; i += 6) {
    const fx = bytes[casters[i]! * 28 + 27]!;
    if (fx >= Fx.CatBody && fx <= Fx.CatEye) {
      if (casters[i + 2] === casters[i + 5]) continue;
    } else if (fx !== Fx.WindowHand && fx !== Fx.WindowCuff) continue;
    for (let j = i; j < i + 6; j++) output[end++] = casters[j]!;
  }
  return output.subarray(0, end);
}

// A change of posture needn't resubmit the whole apartment. Include each
// potential occluder in this tile, including the deployed blinds and the
// movable mug and sleeve. The shadow camera has no backface culling.
export function sillCasters({ indices, vertices, interior }: Interior) {
  const [x, y, w, h] = sillTile;
  const points = new Float32Array(vertices);
  const bytes = new Uint8Array(vertices);
  const output = new Uint32Array(interior);
  let count = 0;
  for (let i = 0; i < interior; i += 6) {
    const fx = bytes[indices[i]! * 28 + 27]!;
    if (!(fx >= Fx.CatBody && fx <= Fx.CatFace || fx === Fx.Blind || fx === Fx.Cup ||
        fx === Fx.Hand || fx === Fx.Sleeve || fx === Fx.Headphones ||
        fx === Fx.WindowHand || fx === Fx.WindowCuff)) {
      let reject = 15;
      for (let j = 0; j < 4 && reject; j++) {
        const k = indices[i + (j === 3 ? 5 : j)]! * 7;
        const d = points[k + 2]! + 3.012;
        const u = .5 + .1125 * (points[k]! + .425 * d);
        const v = .5 + .284 * (points[k + 1]! + .514 * d - 1.68);
        reject &= (u < x - .002 ? 1 : u > x + w + .002 ? 2 : 0) |
          (v < y - .002 ? 4 : v > y + h + .002 ? 8 : 0);
      }
      if (reject) continue;
    }
    for (let j = i; j < i + 6; j++) output[count++] = indices[j]!;
  }
  return output.subarray(0, count);
}

export function reversedTriangles(indices: Uint32Array, begin: number, end = indices.length) {
  const flipped = indices.slice(begin, end);
  for (let i = 0; i < flipped.length; i += 3) {
    // Preserve the provoking vertex for flat attributes.
    const a = flipped[i]!;
    flipped[i] = flipped[i + 1]!;
    flipped[i + 1] = a;
  }
  return flipped;
}

// Build a second index order once at upload. The original ranges remain
// intact for depth, shadows and the probe. No vertex attributes are copied.
export function surfaceBatches({ indices, vertices, roomSplit, sectors, interior }: Interior) {
  const bytes = new Uint8Array(vertices);
  const batch = new Uint8Array(256).fill(surfaceKinds.indexOf(undefined));
  surfaceKinds.forEach((kind, i) => {
    if (kind !== undefined) batch[kind] = i;
  });

  // Preserve the galley / centre / studio layout within each material.
  // This keeps the visible part contiguous whichever end is out of view.
  const { leftSolid, rightSolid, leftSheet, rightSheet } = sectors;
  // Hands, sleeves and the loose print share one conditional tail within
  // each material. While a prop is active we conservatively include the
  // studio at the far end of that batch, keeping one draw per finish.
  const tail = new Uint8Array(256);
  for (const fx of [
    Fx.Hand, Fx.PourHand, Fx.Pour, Fx.Sleeve, Fx.PourSleeve, Fx.InstantPrint,
    Fx.WindowHand, Fx.WindowCuff, Fx.CameraGrip, Fx.PrintGrip, Fx.CameraCuff, Fx.PrintCuff,
    Fx.RestHand, Fx.RestCuff,
  ]) tail[fx] = 1;
  const bucket = (i: number) => {
    const vertex = indices[i]! * 28;
    const kind = bytes[vertex + 15]!;
    if (tail[bytes[vertex + 27]!]) return 4 * batch[kind]! + 3;
    const left = i < roomSplit ? leftSolid : leftSheet;
    const right = i < roomSplit ? rightSolid : rightSheet;
    return 4 * batch[kind]! + (i < left ? 0 : i < right ? 1 : 2);
  };
  const cursor = new Uint32Array(4 * surfaceKinds.length + 1);
  for (let i = 0; i < interior; i += 6) cursor[bucket(i) + 1]! += i < roomSplit ? 6 : 12;
  for (let i = 1; i < cursor.length; i++) cursor[i]! += cursor[i - 1]!;
  const ranges = surfaceKinds.map((_, i) => ({
    first: cursor[4 * i]!, left: cursor[4 * i + 1]!,
    right: cursor[4 * i + 2]!, end: cursor[4 * i + 3]!, held: cursor[4 * i + 4]!,
  }));

  const output = new Uint32Array(cursor[cursor.length - 1]!);
  for (let i = 0; i < interior; i += 6) {
    const j = bucket(i);
    let at = cursor[j]!;
    for (let k = i; k < i + 6; k++) output[at++] = indices[k]!;
    // Keep sheets two-sided with backface culling on. Put both windings
    // next to one another so sheet order within a batch stays stable.
    if (i >= roomSplit) {
      for (let k = i; k < i + 6; k += 3) {
        output[at++] = indices[k + 1]!;
        output[at++] = indices[k]!;
        output[at++] = indices[k + 2]!;
      }
    }
    cursor[j] = at;
  }
  return { ranges, output };
}

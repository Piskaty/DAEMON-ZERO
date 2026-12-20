import { galleyBox, studioBox } from './visibility';
import { bakeContacts } from './contacts';
import { tileBytes } from './detailMaps';
import { probeBytes } from './bounce';
import { details } from './details';
import { landing } from './landing';
import { practicals } from './practicals';
import { Atlas, Mesh, stride, Fx, M, voxels, Tile, layers } from './mesh';
import { room, glass } from './room';
import { workstation } from './desk';
import { furnishings, translucent } from './interior';
import { city } from './city';
import { bakeVolume, decodeVolume, encodeVolume } from './irradiance';
import { makeMaterials } from './materials';

// Adjacent facets often share every attribute. Intern the final GPU words,
// so hard edges, UV seams and independently moving parts stay distinct.
// Remap all camera ranges together, keeping triangle and blend order intact.
function weld(vertices: ArrayBuffer, indices: Uint32Array) {
  const words = new Uint32Array(vertices);
  const count = words.length / 7;
  const remap = new Uint32Array(count);
  const slots = new Uint32Array(2 ** Math.ceil(Math.log2(count * 1.5)));
  const mask = slots.length - 1;
  let used = 0;
  for (let i = 0; i < count; i++) {
    const src = i * 7;
    const w0 = words[src]!, w1 = words[src + 1]!, w2 = words[src + 2]!, w3 = words[src + 3]!,
      w4 = words[src + 4]!, w5 = words[src + 5]!, w6 = words[src + 6]!;
    let h = Math.imul(w0, 16777619);
    h = Math.imul(h ^ w1, 16777619);
    h = Math.imul(h ^ w2, 16777619);
    h = Math.imul(h ^ w3, 16777619);
    h = Math.imul(h ^ w4, 16777619);
    h = Math.imul(h ^ w5, 16777619);
    h = Math.imul(h ^ w6, 16777619);
    let at = (h ^ (h >>> 16)) & mask;
    let slot = slots[at]!;
    while (slot) {
      const m = (slot - 1) * 7;
      if (
        words[m] === w0 && words[m + 1] === w1 && words[m + 2] === w2 && words[m + 3] === w3 &&
        words[m + 4] === w4 && words[m + 5] === w5 && words[m + 6] === w6
      ) break;
      at = (at + 1) & mask;
      slot = slots[at]!;
    }
    if (!slot) {
      const dst = used * 7;
      words[dst] = w0; words[dst + 1] = w1; words[dst + 2] = w2; words[dst + 3] = w3;
      words[dst + 4] = w4; words[dst + 5] = w5; words[dst + 6] = w6;
      slot = slots[at] = ++used;
    }
    remap[i] = slot - 1;
  }
  for (let i = 0; i < indices.length; i++) indices[i] = remap[indices[i]!]!;
  return vertices.slice(0, used * 28);
}

// Quad corners use 28 bytes. Preserve float precision for positions and
// decal coordinates, pack normal, material, sRGB and animation into 8 bytes.
function pack(mesh: Mesh, interior: number, horizon: number, sky: number) {
  const { data, closed } = mesh;
  const count = data.length / stride;
  const vertices = new ArrayBuffer(count * 28),
    indices = new Uint32Array(count * 1.5);
  const f = new Float32Array(vertices),
    b = new Uint8Array(vertices);
  for (let i = 0; i < count; i++) {
    const s = i * stride,
      t = i * 7;
    for (let k = 0; k < 3; k++) {
      f[t + k] = data[s + k]!;
      b[t * 4 + 12 + k] = Math.round(data[s + k + 3]! * 127);
      b[t * 4 + 24 + k] = Math.round(data[s + k + 8]! * 255);
    }
    b[t * 4 + 15] = data[s + 11]!;
    f[t + 4] = data[s + 6]!;
    f[t + 5] = data[s + 7]!;
    b[t * 4 + 27] = data[s + 12]!;
  }
  // Stable partition within each opaque range. Preserve the vertex order
  // and every original index offset used by the shadow and reflection passes.
  let cursor = 0;
  function emit(q: number) {
    const i = q * 4;
    indices[cursor++] = i;
    indices[cursor++] = i + 1;
    indices[cursor++] = i + 2;
    indices[cursor++] = i;
    indices[cursor++] = i + 2;
    indices[cursor++] = i + 3;
  }
  function partition(begin: number, end: number) {
    const first = begin / (4 * stride), last = end / (4 * stride);
    for (let q = first; q < last; q++) if (closed[q]) emit(q);
    const split = cursor;
    for (let q = first; q < last; q++) if (!closed[q]) emit(q);
    return split;
  }
  // Group only static quads wholly inside a sector. Shadows and reflected
  // views still address the entire room, independently of camera culling.
  const sides = new Int8Array(interior / (4 * stride));
  for (let q = 0; q < sides.length; q++) {
    const start = q * 4 * stride;
    if (data[start + 12] !== Fx.None) continue;
    const left = data[start]! < 0;
    const box = left ? galleyBox : studioBox;
    let j = start;
    for (; j < start + 4 * stride; j += stride) {
      if (data[j]! < box[0] || data[j]! > box[3] || data[j + 1]! < box[1] || data[j + 1]! > box[4] ||
          data[j + 2]! < box[2] || data[j + 2]! > box[5]) break;
    }
    if (j === start + 4 * stride) sides[q] = left ? -1 : 1;
  }
  function sector(covered: boolean, side: number) {
    for (let q = 0; q < sides.length; q++) if (closed[q] === covered && sides[q] === side) emit(q);
    return cursor;
  }
  const leftSolid = sector(true, -1), rightSolid = sector(true, 0), roomSplit = sector(true, 1);
  const leftSheet = sector(false, -1), rightSheet = sector(false, 0);
  sector(false, 1);
  const sectors = { leftSolid, rightSolid, leftSheet, rightSheet };
  const citySplit = partition(interior, horizon);
  const railSplit = partition(horizon, sky);
  for (let q = sky / (4 * stride); q < count / 4; q++) emit(q);
  // Secondary views reuse vertex storage. Skip sub-pixel fittings in
  // reflections, but keep emissive faces regardless of their footprint.
  // Partition closed solids first so mirror cameras can cull backfaces with CW winding.
  // Allocate just once. Partition the two ranges from opposite ends.
  const coarse = new Uint32Array(interior / stride * 1.5);
  let sealed = 0, open = coarse.length;
  for (let i = 0; i < interior; i += 4 * stride) {
    const material = data[i + 11]!;
    if (material !== M.Light && material !== M.Sign && material !== M.Tube) {
      const a = i + 2 * stride;
      const extent =
        (data[i]! - data[a]!) ** 2 + (data[i + 1]! - data[a + 1]!) ** 2 + (data[i + 2]! - data[a + 2]!) ** 2;
      if (extent < 0.036 ** 2 && !(material === M.Fur && data[i + 12]! <= Fx.CatEar)) continue;
    }
    const q = i / (4 * stride);
    const v = q * 4;
    let j = closed[q] ? sealed : (open -= 6);
    if (closed[q]) sealed += 6;
    coarse[j++] = v;
    coarse[j++] = v + 1;
    coarse[j++] = v + 2;
    coarse[j++] = v;
    coarse[j++] = v + 2;
    coarse[j] = v + 3;
  }
  const coarseSplit = indices.length + sealed;
  const combined = new Uint32Array(coarseSplit + coarse.length - open);
  combined.set(indices);
  combined.set(coarse.subarray(0, sealed), indices.length);
  // Preserve decal order for coincident faces.
  for (let i = coarse.length - 6, j = coarseSplit; i >= open; i -= 6)
    for (let k = 0; k < 6; k++) combined[j++] = coarse[i + k]!;
  return { vertices: weld(vertices, combined), indices: combined, end: indices.length, coarseSplit, roomSplit, citySplit, railSplit, sectors };
}

function apartment() {
  const atlas = new Atlas(false),
    b = new Mesh(atlas, 110_000);
  room(b);
  practicals(b);
  workstation(b);
  furnishings(b);
  details(b);
  return b;
}

// These sweeps depend only on static geometry. The empty spans compress
// well and decompression runs alongside construction of the apartment.
const bakeVersion = 1;
const volumeOffset = probeBytes + tileBytes + 1;
export const bakeBytes = volumeOffset + 2 * voxels.x * voxels.y * voxels.z;
export function bakeApartment() {
  const b = apartment();
  const bytes = new Uint8Array(bakeBytes);
  const data = b.data;
  bytes[volumeOffset - 1] = bakeVersion;
  const volume = bakeVolume(data, data.length, bytes.subarray(0, probeBytes), 192);
  encodeVolume(volume, bytes.subarray(volumeOffset));
  bytes.set(bakeContacts(data, data.length), probeBytes);
  return bytes;
}

function assemble(precomputed?: Uint8Array, b = apartment()) {
  const atlas = b.atlas;
  const interior = b.data.length;
  const baked = precomputed?.length === bakeBytes && precomputed[volumeOffset - 1] === bakeVersion
    ? precomputed : undefined;
  const bounce = baked ? baked.slice(0, probeBytes) : new Uint8Array(probeBytes);
  const volume = baked ? decodeVolume(baked.subarray(volumeOffset)) : bakeVolume(b.data, interior, bounce);
  const contacts = baked ? baked.subarray(probeBytes, probeBytes + tileBytes) : bakeContacts(b.data, interior);
  const horizon = city(b),
    sky = b.data.length;
  b.box(0, 36, -29, 221, 121, 178, 0xffffff, M.Sky);
  const exterior = b.data.length;
  glass(b);
  translucent(b);
  const hall = b.data.length;
  landing(b);
  const index = (floats: number) => (floats / stride) * 1.5;
  return {
    ...pack(b, interior, horizon, sky),
    labels: [...atlas.ids.keys()],
    volume,
    bounce,
    contacts,
    interior: index(interior),
    sky: index(sky),
    hall: index(hall),
    horizon: index(horizon),
    exterior: index(exterior),
  };
}

function finishScene({ contacts, ...mesh }: ReturnType<typeof assemble>, pixels?: Uint8Array) {
  const materials = pixels?.byteLength === layers * tileBytes ? pixels : makeMaterials();
  materials.set(contacts, Tile.Contact * tileBytes);
  return { ...mesh, materials };
}

export function buildScene(precomputed?: Uint8Array) {
  return finishScene(assemble(precomputed));
}

declare const __APARTMENT_BAKE__: string;

async function readLighting() {
  if (typeof __APARTMENT_BAKE__ === 'undefined' || !__APARTMENT_BAKE__ || typeof DecompressionStream === 'undefined')
    return;
  const controller = new AbortController();
  const limit = setTimeout(() => controller.abort(), 1200);
  try {
    const response = await fetch(import.meta.env.BASE_URL + __APARTMENT_BAKE__, { signal: controller.signal });
    if (!response.ok || !response.body) return;
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    // Offline, older browser, or a stale asset. Use the local bake.
    return;
  } finally {
    clearTimeout(limit);
  }
}

export async function prepareScene(pixels?: Promise<Uint8Array | undefined>) {
  const lighting = readLighting();
  const mesh = apartment();
  const scene = assemble(await lighting, mesh);
  return finishScene(scene, await pixels);
}

export type SceneData = ReturnType<typeof buildScene>;
export function buffers(s: SceneData) {
  return [s.vertices, s.indices.buffer, s.volume.buffer, s.bounce.buffer, s.materials.buffer];
}

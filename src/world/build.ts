import { firstSwitch } from './keyLayout';
import { galleyBox, studioBox } from './visibility';
import { bakeContacts } from './contacts';
import { bakeAreas } from './areaBake';
import { tileBytes } from './detailMaps';
import { probeBytes } from './bounce';
import { details } from './details';
import { windowHand } from './windowHand';
import { clothes } from './clothes';
import { shadowActor } from './shadowActor';
import { landing } from './landing';
import { practicals } from './practicals';
import { Atlas, Mesh, stride, Fx, M, voxels, Tile, layers } from './mesh';
import { room, glass } from './room';
import { workstation } from './desk';
import { furnishings, looseObjects, translucent } from './interior';
import { city } from './city';
import { bakeVolume, contactLayout, decodeVolume, encodeVolume, probeLayout } from './irradiance';
import { makeMaterials } from './materials';
import type { ScenePacket } from './sceneTransfer';

// Adjacent facets often share every attribute. Intern the final GPU words,
// so hard edges, UV seams and independently moving parts stay distinct.
// Remap all camera ranges together, keeping triangle and blend order intact.
function weld(vertices: ArrayBuffer, indices: Uint32Array, count: number) {
  const words = new Uint32Array(vertices);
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

// A valid production light bake removes the need to hold the entire
// uncompressed mesh. Consume full-precision chunks before reusing them,
// saving seven packed words per vertex and two visibility flags per quad.
class Geometry {
  // The detailed groom takes the apartment past 215k quads. Allow for
  // the full cut here and in the dressing worker to avoid doubling both
  // buffers and copying the entire room just before the weld.
  private vertices: ArrayBuffer;
  private sides: Int8Array;
  private mirror: Uint8Array;
  private reflected = 0;
  private count = 0;

  constructor(private capacity = 229_376) {
    this.vertices = new ArrayBuffer(this.capacity * 4 * 28);
    this.sides = new Int8Array(this.capacity);
    this.mirror = new Uint8Array(this.capacity);
  }

  private reserve(quads: number) {
    if (this.count + quads > this.capacity) {
      this.capacity = Math.max(this.capacity * 2, this.count + quads);
      const vertices = new ArrayBuffer(this.capacity * 4 * 28);
      new Uint8Array(vertices).set(new Uint8Array(this.vertices));
      this.vertices = vertices;
      const sides = new Int8Array(this.capacity), mirror = new Uint8Array(this.capacity);
      sides.set(this.sides);
      mirror.set(this.mirror);
      this.sides = sides;
      this.mirror = mirror;
    }
  }

  part(closed: boolean[]) {
    const { vertices, sides, mirror, reflected } = this;
    return { vertices, sides, mirror, reflected, solid: Uint8Array.from(closed, Number) };
  }

  join(part: ReturnType<Geometry['part']>, closed: boolean[]) {
    const quads = part.solid.length;
    this.reserve(quads);
    new Uint8Array(this.vertices).set(new Uint8Array(part.vertices, 0, quads * 112), this.count * 112);
    this.sides.set(part.sides.subarray(0, quads), this.count);
    this.mirror.set(part.mirror.subarray(0, quads), this.count);
    this.reflected += part.reflected;
    this.count += quads;
    for (let i = 0; i < quads; i++) closed.push(!!part.solid[i]);
  }

  append(data: Float64Array, inside: boolean) {
    const interior = inside ? data.length : 0;
    const count = data.length / stride;
    this.reserve(count / 4);
    const f = new Float32Array(this.vertices),
      b = new Uint8Array(this.vertices);
    for (let i = 0; i < count; i++) {
      const s = i * stride,
        t = (this.count * 4 + i) * 7;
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
    // Record sector and reflected-view membership before recycling the
    // full-precision positions. Float32 rounding could move a face across
    // the boundary or change a sub-pixel fitting's reflection cutoff.
    for (let q = 0; q < interior / (4 * stride); q++) {
      const start = q * 4 * stride;
      // Key travel is vertical. The duvet only pulls towards the headboard,
      // so anything inside the galley at rest remains inside it under load.
      const fx = data[start + 12]!;
      if (fx !== Fx.None && fx !== Fx.Blanket && fx !== Fx.Coat && fx < firstSwitch) continue;
      const left = data[start]! < 0;
      const box = left ? galleyBox : studioBox;
      let j = start;
      for (; j < start + 4 * stride; j += stride) {
        if (data[j]! < box[0] || data[j]! > box[3] || data[j + 1]! < box[1] || data[j + 1]! > box[4] ||
            data[j + 2]! < box[2] || data[j + 2]! > box[5]) break;
      }
      if (j === start + 4 * stride) this.sides[this.count + q] = left ? -1 : 1;
    }
    for (let i = 0; i < interior; i += 4 * stride) {
      if (data[i + 12]! >= Fx.TrouserLeft && data[i + 12]! <= Fx.RestCuff) continue;
      const material = data[i + 11]!;
      if (material !== M.Light && material !== M.Sign && material !== M.Tube) {
        const a = i + 2 * stride;
        const extent =
          (data[i]! - data[a]!) ** 2 + (data[i + 1]! - data[a + 1]!) ** 2 + (data[i + 2]! - data[a + 2]!) ** 2;
        // The lids close openings in the head. Narrow cloth panels turn
        // over the mattress lip and seal the folds in the reflected cover.
        if (extent < 0.036 ** 2 && data[i + 12] !== Fx.CatEye && data[i + 12] !== Fx.Blanket) {
          if (material !== M.Fur || data[i + 12]! > Fx.CatEar) continue;
          // Keep the entire animated coat silhouette in planar reflections.
          // Only the tiny groom cards repeat both UVs at their pointed tip.
          if (data[a + 6] === data[a + stride + 6] && data[a + 7] === data[a + stride + 7]) continue;
        }
      }
      const q = i / (4 * stride);
      this.mirror[this.count + q] = 1;
      this.reflected++;
    }
    this.count += count / 4;
  }

  finish(closed: boolean[], interior: number, horizon: number, sky: number) {
    const { sides, mirror, vertices } = this;
    const count = this.count * 4, end = this.count * 6;
    const indices = new Uint32Array(end + this.reflected * 6);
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
    function sector(covered: boolean, side: number) {
      for (let q = 0; q < interior / (4 * stride); q++) if (closed[q] === covered && sides[q] === side) emit(q);
      return cursor;
    }
    const leftSolid = sector(true, -1), rightSolid = sector(true, 0), roomSplit = sector(true, 1);
    const leftSheet = sector(false, -1), rightSheet = sector(false, 0);
    sector(false, 1);
    const sectors = { leftSolid, rightSolid, leftSheet, rightSheet };
    const citySplit = partition(interior, horizon);
    const railSplit = partition(horizon, sky);
    for (let q = sky / (4 * stride); q < count / 4; q++) emit(q);
    // Reflected cameras cull solid backfaces, then include all sheets.
    // Preserve the order of coplanar decals within either partition.
    for (let q = 0; q < interior / (4 * stride); q++) if (mirror[q] && closed[q]) emit(q);
    const coarseSplit = cursor;
    for (let q = 0; q < interior / (4 * stride); q++) if (mirror[q] && !closed[q]) emit(q);
    return { vertices: weld(vertices, indices, count), indices, end, coarseSplit, roomSplit, citySplit, railSplit, sectors };
  }
}

function dress(b: Mesh) {
  looseObjects(b);
  details(b);
  windowHand(b);
  clothes(b);
}

// The build tool has already encountered every label during the lighting
// bake. Reuse its slot order so the two independent builders agree on UVs.
export function dressRoom(labels: readonly string[]) {
  const atlas = new Atlas(false);
  for (const label of labels) atlas.tile(label);
  const geometry = new Geometry(110_592);
  const b = new Mesh(atlas, 2_048, data => geometry.append(data, true));
  dress(b);
  b.flush();
  return geometry.part(b.closed);
}
type Dressing = ReturnType<typeof dressRoom>;

function beginRoom(geometry?: Geometry) {
  const atlas = new Atlas(false);
  let inside = true;
  const b = geometry
    ? new Mesh(atlas, 2_048, data => geometry.append(data, inside))
    : new Mesh(atlas, 156_000);
  room(b);
  practicals(b);
  workstation(b);
  furnishings(b);
  return (part?: Dressing, labels?: readonly string[]) => {
    if (geometry && part && labels) {
      for (const label of labels) atlas.tile(label);
      b.flush();
      geometry.join(part, b.closed);
    } else {
      dress(b);
      b.flush();
    }
    inside = false;
    return b;
  };
}

function prepareGeometry(stream: boolean, part?: Dressing, labels?: readonly string[]) {
  const geometry = new Geometry();
  return { geometry, mesh: beginRoom(stream ? geometry : undefined)(part, labels), stream };
}

// These sweeps depend only on static geometry. The empty spans compress
// well and decompression runs alongside construction of the apartment.
const bakeVersion = 4;
const areaOffset = probeBytes + tileBytes;
const volumeOffset = areaOffset + 2 * tileBytes + 1;
export const bakeBytes = volumeOffset + 2 * voxels.x * voxels.y * voxels.z;
export function bakeApartment(labels?: string[]) {
  const b = beginRoom()();
  labels?.push(...b.atlas.ids.keys());
  const bytes = new Uint8Array(bakeBytes);
  const data = b.data;
  bytes[volumeOffset - 1] = bakeVersion;
  const bounce = new Uint8Array(probeBytes);
  const volume = bakeVolume(data, data.length, bounce, 192, true);
  encodeVolume(bounce, bytes.subarray(0, probeBytes), probeLayout);
  encodeVolume(bakeContacts(data, data.length), bytes.subarray(probeBytes, areaOffset), contactLayout);
  encodeVolume(bakeAreas(data, data.length, 64), bytes.subarray(areaOffset, volumeOffset - 1), contactLayout);
  encodeVolume(volume, bytes.subarray(volumeOffset));
  return bytes;
}

function validLighting(data?: Uint8Array) {
  return data?.length === bakeBytes && data[volumeOffset - 1] === bakeVersion ? data : undefined;
}

function assemble(baked?: Uint8Array, prepared?: ReturnType<typeof prepareGeometry>) {
  // A stale or missing file requires the full mesh for the local bake.
  const { geometry, mesh: b, stream } = prepared && (!prepared.stream || baked)
    ? prepared : prepareGeometry(!!baked);
  const atlas = b.atlas;
  const interior = b.length;
  const bounce = baked ? decodeVolume(baked.subarray(0, probeBytes), probeLayout) : new Uint8Array(probeBytes);
  const volume = baked ? decodeVolume(baked.subarray(volumeOffset)) : bakeVolume(b.data, interior, bounce, 36, true);
  const contacts = baked
    ? decodeVolume(baked.subarray(probeBytes, areaOffset), contactLayout)
    : bakeContacts(b.data, interior);
  const areas = baked
    ? decodeVolume(baked.subarray(areaOffset, volumeOffset - 1), contactLayout)
    : bakeAreas(b.data, interior, 12);
  // The local bake has finished reading the apartment. Reuse its
  // storage for the city instead of growing a second full-size copy.
  if (!stream) b.flush(data => geometry.append(data, true));
  const horizon = city(b),
    sky = b.length;
  b.box(0, 36, -29, 221, 121, 178, 0xffffff, M.Sky);
  const exterior = b.length;
  glass(b);
  translucent(b);
  const hall = b.length;
  landing(b);
  const silhouette = b.length;
  shadowActor(b);
  b.flush(data => geometry.append(data, false));
  const index = (floats: number) => (floats / stride) * 1.5;
  return {
    ...geometry.finish(b.closed, interior, horizon, sky),
    labels: [...atlas.ids.keys()],
    volume,
    bounce,
    contacts,
    areas,
    interior: index(interior),
    sky: index(sky),
    hall: index(hall),
    silhouette: index(silhouette),
    horizon: index(horizon),
    exterior: index(exterior),
  };
}

function finishScene({ contacts, areas, ...mesh }: ReturnType<typeof assemble>, pixels?: Uint8Array) {
  const materials = pixels?.byteLength === layers * tileBytes ? pixels : makeMaterials();
  materials.set(contacts, Tile.Contact * tileBytes);
  materials.set(areas, Tile.Galley * tileBytes);
  return { ...mesh, materials };
}

export function buildScene(precomputed?: Uint8Array, part?: Dressing, labels?: readonly string[]) {
  const lighting = validLighting(precomputed);
  return finishScene(assemble(lighting, lighting && part ? prepareGeometry(true, part, labels) : undefined));
}

declare const __APARTMENT_BAKE__: string;

function canReadLighting() {
  return typeof __APARTMENT_BAKE__ !== 'undefined' && !!__APARTMENT_BAKE__ && typeof DecompressionStream !== 'undefined';
}

async function readLighting() {
  if (!canReadLighting()) return;
  const controller = new AbortController();
  const limit = setTimeout(() => controller.abort(), 1200);
  try {
    const response = await fetch(import.meta.env.BASE_URL + __APARTMENT_BAKE__, { signal: controller.signal });
    if (!response.ok || !response.body) return;
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    return validLighting(new Uint8Array(await new Response(stream).arrayBuffer()));
  } catch {
    // Offline, older browser, or a stale asset. Use the local bake.
    return;
  } finally {
    clearTimeout(limit);
  }
}

export async function prepareScene(materials?: { ready: Promise<void>; pixels: Promise<Uint8Array | undefined> },
                                   background?: { part: Promise<Dressing | undefined>; labels: string[] }) {
  const lighting = readLighting();
  // Starting a nested worker requires the parent to service its event loop.
  // Yield until either asset is ready so the first geometry pass doesn't
  // delay the relief maps or wait for a slow lighting download.
  // If the bake already failed, build the local mesh directly.
  const stream = canReadLighting() && (!materials || await Promise.race([
    materials.ready.then(() => true), lighting.then(Boolean),
  ]));
  const geometry = new Geometry();
  const complete = beginRoom(stream ? geometry : undefined);
  const mesh = complete(stream ? await background?.part : undefined, background?.labels);
  const scene = assemble(await lighting, { geometry, mesh, stream });
  return finishScene(scene, await materials?.pixels);
}

export type SceneData = ReturnType<typeof buildScene>;
export function buffers(s: ScenePacket) {
  return [s.vertices, s.quadIndices.buffer, s.field.buffer, s.bounce.buffer, s.materials.buffer];
}

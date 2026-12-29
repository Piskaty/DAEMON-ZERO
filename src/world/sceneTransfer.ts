import type { SceneData } from './build';

// The GPU consumes seven 32-bit words per vertex. Within a small patch
// neighbouring facets reuse planes, tangents, UVs and finishes extensively.
// Encode each column with a local dictionary. Even if every word differs,
// 256 vertices need only byte-sized indices. No floats are requantized.
const width = 7, block = 256;
function compressVertices(vertices: ArrayBuffer) {
  const words = new Uint32Array(vertices);
  const groups = Math.ceil(words.length / (width * block));
  const packet = new Uint32Array(1 + words.length + groups * 2 + width * Math.ceil(words.length / (4 * width)));
  const bytes = new Uint8Array(packet.buffer);
  const slots = new Uint16Array(1024);
  packet[0] = words.length;
  let write = 1;
  for (let base = 0; base < words.length; base += width * block) {
    const count = Math.min((words.length - base) / width, block);
    const sizes = write * 4;
    write += 2;
    for (let column = 0; column < width; column++) {
      slots.fill(0);
      const codes = write * 4;
      write += (count + 3) >> 2;
      const dictionary = write;
      for (let i = 0; i < count; i++) {
        const word = words[base + column + i * width]!;
        let hash = Math.imul(word ^ (word >>> 16), 0x9e3779b1) >>> 22;
        let id = slots[hash]!;
        while (id && packet[dictionary + id - 1] !== word) {
          hash = (hash + 1) & 1023;
          id = slots[hash]!;
        }
        if (!id) {
          packet[write++] = word;
          slots[hash] = id = write - dictionary;
        }
        bytes[codes + i] = id - 1;
      }
      bytes[sizes + column] = write - dictionary - 1;
    }
  }
  return packet.buffer.slice(0, write * 4);
}

function restoreVertices(vertices: ArrayBuffer) {
  const packet = new Uint32Array(vertices);
  const bytes = new Uint8Array(vertices);
  const words = new Uint32Array(packet[0]!);
  let read = 1;
  for (let base = 0; base < words.length; base += width * block) {
    const count = Math.min((words.length - base) / width, block);
    const sizes = read * 4;
    read += 2;
    for (let column = 0; column < width; column++) {
      const codes = read * 4;
      read += (count + 3) >> 2;
      for (let i = 0; i < count; i++)
        words[base + column + i * width] = packet[read + bytes[codes + i]!]!;
      read += 1 + bytes[sizes + column]!;
    }
  }
  return words.buffer;
}

// Each worker quad is two triangles A B C / A C D. Keep the four independent
// corners in 3 × 32 bits for the transfer, then restore the native element
// buffer once. This preserves decal order, seams and the full precision of UVs.
export type ScenePacket = Omit<SceneData, 'indices'> & { quadIndices: Uint32Array };
const mask = 0xffffff;

export function compactScene({ indices, ...scene }: SceneData): ScenePacket {
  const quadIndices = new Uint32Array(indices.length / 2);
  for (let i = 0, j = 0; i < indices.length; i += 6) {
    const a = indices[i]!, b = indices[i + 1]!, c = indices[i + 2]!, d = indices[i + 5]!;
    if ((a | b | c | d) >>> 24 || a !== indices[i + 3] || c !== indices[i + 4])
      throw Error('Invalid indexed quad in apartment mesh');
    quadIndices[j++] = a | (d << 24);
    quadIndices[j++] = b | ((d << 16) & 0xff000000);
    quadIndices[j++] = c | ((d << 8) & 0xff000000);
  }
  return { ...scene, vertices: compressVertices(scene.vertices), quadIndices };
}

export function expandScene({ quadIndices, ...scene }: ScenePacket): SceneData {
  const indices = new Uint32Array(2 * quadIndices.length);
  for (let i = 0, j = 0; i < quadIndices.length; i += 3) {
    const x = quadIndices[i]!, y = quadIndices[i + 1]!, z = quadIndices[i + 2]!;
    indices[j++] = x & mask;
    indices[j++] = y & mask;
    indices[j++] = z & mask;
    indices[j++] = x & mask;
    indices[j++] = z & mask;
    indices[j++] = (x >>> 24) | ((y >>> 24) << 8) | ((z >>> 24) << 16);
  }
  return { ...scene, vertices: restoreVertices(scene.vertices), indices };
}

import type { SceneData } from './build';

// The GPU consumes seven 32-bit words per vertex. Within a small patch
// neighbouring facets reuse planes, tangents, UVs and finishes extensively.
// Encode each column independently. Constant finishes need just one word,
// while the coordinates of the cat's guard hairs are nearly all unique.
// Reserve tags 0 and 255 for those extremes. No floats are requantized.
const width = 7, block = 256;
export function compressVertices(vertices: ArrayBuffer) {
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
      const entries = write - dictionary;
      const start = codes >>> 2;
      if (entries === 1) {
        packet[start] = packet[dictionary]!;
        write = start + 1;
        bytes[sizes + column] = 0;
      } else if (write - start >= count) {
        write = start;
        for (let i = 0; i < count; i++) packet[write++] = words[base + column + i * width]!;
        bytes[sizes + column] = 255;
      } else bytes[sizes + column] = entries - 1;
    }
  }
  return packet.buffer.slice(0, write * 4);
}

export function restoreVertices(vertices: ArrayBuffer) {
  const packet = new Uint32Array(vertices);
  const bytes = new Uint8Array(vertices);
  const words = new Uint32Array(packet[0]!);
  let read = 1;
  for (let base = 0; base < words.length; base += width * block) {
    const count = Math.min((words.length - base) / width, block);
    const sizes = read * 4;
    read += 2;
    for (let column = 0; column < width; column++) {
      const tag = bytes[sizes + column]!;
      if (tag === 0) {
        const value = packet[read++]!;
        for (let i = 0; i < count; i++) words[base + column + i * width] = value;
        continue;
      }
      if (tag === 255) {
        for (let i = 0; i < count; i++) words[base + column + i * width] = packet[read++]!;
        continue;
      }
      const codes = read * 4;
      read += (count + 3) >> 2;
      for (let i = 0; i < count; i++)
        words[base + column + i * width] = packet[read + bytes[codes + i]!]!;
      read += 1 + tag;
    }
  }
  return words.buffer;
}

// The air between surfaces often has constant sky visibility, but varying
// occlusion (or vice versa). Walk the two channels separately. Tags 0..127
// precede 1..128 literal values and 128..255 repeat one value 3..130 times.
// Both loops work directly against RG texels, with no staging image.
export function packField(field: Uint8Array) {
  const out = new Uint8Array(field.length + 2 * Math.ceil(field.length / 256));
  let write = 0;
  for (let channel = 0; channel < 2; channel++) {
    let literals = 0;
    for (let i = channel; i < field.length;) {
      const value = field[i]!;
      if (field[i + 2] === value && field[i + 4] === value) {
        if (literals) out[write - literals - 1] = literals - 1;
        literals = 0;
        const start = i;
        i += 6;
        while (i < start + 260 && field[i] === value) i += 2;
        out[write++] = 125 + (i - start) / 2;
        out[write++] = value;
      } else {
        if (literals === 0) write++;
        out[write++] = value;
        if (++literals === 128) {
          out[write - 129] = 127;
          literals = 0;
        }
        i += 2;
      }
    }
    if (literals) out[write - literals - 1] = literals - 1;
  }
  return out.slice(0, write);
}

export function unpackField(packet: Uint8Array, length: number) {
  const field = new Uint8Array(length);
  let read = 0;
  for (let channel = 0; channel < 2; channel++) {
    let i = channel;
    while (i < length) {
      const tag = packet[read++];
      if (tag === undefined) throw Error('Truncated apartment light field');
      if (tag < 128) {
        const end = read + tag + 1;
        for (; read < end; i += 2) field[i] = packet[read++]!;
      } else {
        const value = packet[read++]!;
        const end = i + 2 * (tag - 125);
        for (; i < end; i += 2) field[i] = value;
      }
    }
    if (i !== length + (channel === length % 2 ? 0 : 1)) throw Error('Invalid apartment light span');
  }
  if (read !== packet.length) throw Error('Invalid apartment light field length');
  return field;
}

// Each worker quad is two triangles A B C / A C D. Keep the four independent
// corners in 3 × 32 bits for the transfer, then restore the native element
// buffer once. This preserves decal order, seams and the full precision of UVs.
export type ScenePacket = Omit<SceneData, 'indices' | 'volume'> & {
  quadIndices: Uint32Array;
  field: Uint8Array<ArrayBuffer>;
  fieldBytes: number;
};
const mask = 0xffffff;

export function compactScene({ indices, volume, ...scene }: SceneData): ScenePacket {
  const quadIndices = new Uint32Array(indices.length / 2);
  for (let i = 0, j = 0; i < indices.length; i += 6) {
    const a = indices[i]!, b = indices[i + 1]!, c = indices[i + 2]!, d = indices[i + 5]!;
    if ((a | b | c | d) >>> 24 || a !== indices[i + 3] || c !== indices[i + 4])
      throw Error('Invalid indexed quad in apartment mesh');
    quadIndices[j++] = a | (d << 24);
    quadIndices[j++] = b | ((d << 16) & 0xff000000);
    quadIndices[j++] = c | ((d << 8) & 0xff000000);
  }
  return { ...scene, vertices: compressVertices(scene.vertices), quadIndices, field: packField(volume), fieldBytes: volume.length };
}

export function expandScene({ quadIndices, field, fieldBytes, ...scene }: ScenePacket): SceneData {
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
  return { ...scene, vertices: restoreVertices(scene.vertices), indices, volume: unpackField(field, fieldBytes) };
}

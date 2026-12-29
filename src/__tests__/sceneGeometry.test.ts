import { describe, expect, it } from 'vitest';
import { commuters } from '../world/commuters';
import { Atlas, Fx, M, Mesh, stride } from '../world/mesh';

describe('scene geometry chunks', () => {
  it('reuses one buffer without splitting faces, losing joint indices or changing the next UV', () => {
    const emit = (b: Mesh) => {
      commuters(b);
      b.plate([1, 2, 3], 0.1, 0.2, 0xabcdef, M.Print, Fx.None, [0.125, 0.25, 0.5, 0.75]);
    };
    const reference = new Mesh(new Atlas(false));
    emit(reference);
    const data = reference.data;
    const collected = new Float64Array(data.length);
    const buffers = new Set<ArrayBufferLike>();
    let offset = 0;
    const chunk = 7 * 4 * stride;
    const mesh = new Mesh(new Atlas(false), 7, part => {
      buffers.add(part.buffer);
      expect(part.length).toBe(Math.min(chunk, data.length - offset));
      collected.set(part, offset);
      offset += part.length;
    });
    emit(mesh);
    expect(mesh.length).toBe(data.length);
    expect(mesh.length).toBeGreaterThan(chunk);
    mesh.flush();
    mesh.flush();
    expect(offset).toBe(data.length);
    expect(buffers.size).toBe(1);
    expect(mesh.closed).toEqual(reference.closed);
    expect(collected.every((word, i) => Object.is(word, data[i]))).toBe(true);
    expect(collected[collected.length - 4 * stride + 6]).toBe(0.125);
    expect(() => mesh.data).toThrow(/contiguous/);
  });

  it('retains global draw offsets when the local bake releases its input for the city', () => {
    const mesh = new Mesh(new Atlas(false), 6);
    mesh.box(0, 0, 0, 1, 2, 3, 0xffffff);
    const storage = mesh.data.buffer;
    const interior = mesh.length;
    mesh.flush(part => expect(part.length).toBe(interior));
    mesh.plate([0, 0, 0], 1, 1, 0xffffff);
    expect(mesh.data.buffer).toBe(storage);
    expect(mesh.data.length).toBe(4 * stride);
    expect(mesh.length).toBe(interior + 4 * stride);
    expect(mesh.closed).toEqual([true, true, true, true, true, true, false]);
  });
});

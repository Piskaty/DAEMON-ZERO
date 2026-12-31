import { describe, expect, it } from 'vitest';
import { compressVertices, packField, restoreVertices, unpackField } from '../world/sceneTransfer';
import { MirrorMotion } from '../world/reflections';
import { cameraBasis, WindowProjection } from '../world/visibility';
import { random, type Vec } from '../world/space';

describe('lossless worker payload', () => {
  it('can mix raw positions, constant finishes and a small shared dictionary in the same patch', () => {
    for (const n of [0, 1, 2, 3, 4, 5, 37, 254, 255, 256, 257, 512, 515]) {
      const input = new Uint32Array(7 * n);
      for (let i = 0; i < n; i++) {
        input.set([i, 0x7fc0abcd, i & 1, 0x80000000, i % 191, i % 192, 0xffffffff - i], 7 * i);
      }
      const packet = compressVertices(input.buffer);
      const expanded = new Uint32Array(restoreVertices(packet));
      expect(expanded.length).toBe(input.length);
      expect(expanded.every((word, i) => word === input[i])).toBe(true);
      if (n >= 256) {
        // With 64 code words left, 191 entries still save space. A
        // dictionary with 192 entries breaks even and must use raw mode.
        expect(Array.from(new Uint8Array(packet, 4, 7))).toEqual([255, 0, 1, 0, 190, 255, 255]);
      }
    }
    const flat = new Uint32Array(7 * 256).fill(0x80000000);
    expect(compressVertices(flat.buffer).byteLength).toBe((1 + 2 + 7) * 4);
  });

  it('handles the ends of runs, flat air, independent channels and high entropy shading', () => {
    const rng = random(0x413);
    for (const n of [0, 1, 2, 3, 5, 6, 125, 127, 128, 129, 130, 131, 259, 260, 261, 2576]) {
      for (const input of [
        new Uint8Array(2 * n).fill(255),
        Uint8Array.from({ length: 2 * n }, (_, j) => j % 2 ? j : Math.floor(j / 83)),
        Uint8Array.from({ length: 2 * n + 1 }, () => Math.floor(rng() * 256)),
        Uint8Array.from({ length: 2 * n }, (_, j) => j % 8 < 6 ? 0 : 240),
      ]) {
        const packed = packField(input);
        expect(packed.length).toBeLessThanOrEqual(input.length + 2 * Math.ceil(input.length / 256));
        const expanded = unpackField(packed, input.length);
        expect(expanded.every((byte, i) => byte === input[i])).toBe(true);
      }
    }
    expect(packField(new Uint8Array(2600)).length).toBe(40);
    expect(() => unpackField(new Uint8Array(0), 256)).toThrow('Truncated');
  });
});

describe('parallax when looking around', () => {
  it('reuses one planar image under breathing and rejects larger sway or any movement of the base', () => {
    const m = new MirrorMotion(), p = new WindowProjection();
    const eye: Vec = [1, 1.5, 0], base: Vec = [1, 1.5, 0];
    const pan = (frame: number) => {
      cameraBasis({ eye, yaw: .031 * frame, pitch: 0 }, p.look, p.right, p.up);
      return m.advance(p, eye, frame / 60, true, false, base);
    };
    expect(pan(0)).toEqual(0);
    eye[1] += .00004;
    expect(pan(1)).toEqual(1);
    eye[1] -= .00002;
    expect(pan(2)).toEqual(2);
    eye[1] -= .0004;
    expect(pan(3)).toEqual(0);
    base[2] += .0001;
    expect(pan(4)).toEqual(0);
  });
});

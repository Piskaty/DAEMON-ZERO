import { describe, expect, it } from 'vitest';
import { packField, unpackField } from '../world/sceneTransfer';
import { MirrorMotion } from '../world/reflections';
import { cameraBasis, WindowProjection } from '../world/visibility';
import { random, type Vec } from '../world/space';

describe('lossless worker payload', () => {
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

import { describe, expect, it } from 'vitest';
import { whiskerGuides } from '../world/catFace';
import { catBed } from '../world/catRig';
import { ShedCoat } from '../world/catShed';
import { catPoseInto } from '../world/catMotion';
import { frameFloats } from '../world/frameUniforms';
import { guideStride, strandGuides, strandLevel } from '../world/catStrands';
import { strandThreshold } from '../world/catWhisker';
import { Fx, M } from '../world/mesh';
import { add } from '../world/space';

describe('the sill groom', () => {
  it('only releases loose hair at contact, reuses a bounded pool and clears it on a clock rewind', () => {
    const layer = new ShedCoat(), pose = new Float32Array(frameFloats);
    catPoseInto(pose, 2, 0, 0, 1, false);
    const start = layer.count;
    const still = layer.bytes.slice(0, start * guideStride);
    expect(layer.release(1, pose, true, false, true)).toBeUndefined();
    expect(layer.release(1.5, pose, false, false, false)).toBeUndefined();
    expect(layer.count).toBe(start);
    const wash = layer.release(2, pose, false, true, false)!;
    const delta = layer.count - start;
    expect(delta).toBeGreaterThan(0);
    expect(wash.byteLength).toBe(delta * guideStride);
    expect(wash.byteOffset).toBe(still.length);
    expect(new Float32Array(wash.buffer, wash.byteOffset, 6)[1]).toBeGreaterThan(catBed[1]);
    expect(layer.release(2, pose, false, true, false)).toBeUndefined();
    expect(layer.release(3, pose, true, false, false)!.byteLength).toBe(2 * wash.byteLength);
    for (let t = 4; t <= 50; t++) {
      const event = layer.release(t, pose, true, false, false)!;
      expect(event.byteOffset).toBeGreaterThanOrEqual(still.length);
      expect(event.byteOffset + event.byteLength).toBeLessThanOrEqual(layer.bytes.length);
    }
    expect(layer.count * guideStride).toBe(layer.bytes.length);
    expect(layer.bytes.slice(0, still.length)).toEqual(still);
    layer.release(.5, pose, false, false, false);
    expect(layer.count).toBe(start);
  });

  it('reads only a single winding of the guard hairs, preserving the posed roots and the two eyelid colours', () => {
    const faces = [
      [Fx.CatPaw, 255, 242, 170],
      [Fx.CatEye, 128, 252, 92],
      [Fx.CatEye, 255, 252, 99],
      [Fx.CatEye, 0, 0, 0],      // cornea
      [Fx.CatEye, 128, 0, 0],    // lower lid
      [Fx.CatBody, 255, 255, 255], // collapsed tip of the underlying surface
      [Fx.CatHead, 255, 250, 116], // ordinary quad
      [Fx.CatFace, 255, 244, 98],  // solid whisker mesh
      [Fx.CatTail, 255, 250, 155], // mirror batch
    ] as const;
    const vertices = new ArrayBuffer(faces.length * 4 * 28);
    const indices = new Uint32Array(faces.length * 6);
    const words = new Float32Array(vertices), bytes = new Uint8Array(vertices);
    faces.forEach(([fx, r, g, b], i) => {
      const first = i * 4;
      for (let j = 0; j < 4; j++) {
        const at = (first + j) * 7;
        words.set([i + j, 1, j > 1 ? .75 : 0], at);
        bytes.set([127, 0, 224, M.Fur], at * 4 + 12);
        words.set([.1 + j * .2, .75], at + 4);
        bytes.set([r, g, b, fx], at * 4 + 24);
      }
      indices.set([first, first + 1, first + 2, first, first + 2, first + (i === 6 ? 3 : 2)], i * 6);
    });
    const data = strandGuides({ vertices, indices, interior: indices.length - 6 });
    const whiskers = whiskerGuides();
    expect(data.byteLength).toBe((3 + whiskers.length) * guideStride);
    const guide = new Uint8Array(data);
    expect(Array.from(new Float32Array(data, 0, 6))).toEqual([.5, 1, 0, 1.5, 0, .75]);
    expect(Array.from(guide.slice(24, 27))).toEqual([127, 0, 224]);
    for (const [i, [fx, r, g, b]] of faces.slice(0, 3).entries()) {
      const at = i * guideStride;
      expect(Array.from(guide.slice(at + 28, at + 32))).toEqual([r, g, b, fx]);
      const uv = new Uint16Array(data, at + 32, 2);
      expect(uv[0]! / 65535).toBeCloseTo(.2, 4);
      expect(uv[1]! / 65535).toBeCloseTo(.75, 4);
    }
    const start = 3 * guideStride, w = whiskers[0]!;
    expect(guide[start + 31]).toBe(Fx.CatFace);
    expect(guide[start + 28]! / 1e6).toBeCloseTo(w.r, 5);
    expect(guide[start + 24]! * 2e-6).toBeCloseTo(w.end, 5);
    expect(strandGuides({ vertices, indices, interior: 0 }).byteLength).toBe(0);
  });

  it('switches with projected size, including a zoom lens, and bounds the cost on low settings', () => {
    const eye = add(catBed, [0, .095, 1]);
    expect(strandLevel(eye, strandThreshold - .1, true)).toBe(0);
    expect(strandLevel(eye, strandThreshold + .1, true)).toBeGreaterThan(0);
    expect(strandLevel(eye, 930, true)).toBeGreaterThan(strandLevel(eye, 620, true));
    expect(strandLevel(eye, 5000, true)).toBe(8);
    expect(strandLevel(eye, 5000, false)).toBe(2);
    expect(strandLevel(add(eye, [0, 0, 3]), 930, true)).toBe(0);
  });
});

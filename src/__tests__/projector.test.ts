import { describe, expect, it } from 'vitest';
import { aperture, LensShift, outsideCamera, pickup, Projector, throwCamera } from '../world/projector';
import { normalizeFlat } from '../world/state';
import { blinds } from '../world/space';

const print = {} as HTMLCanvasElement;

describe('4B optical relay', () => {
  it('powers the motor, opens the iris after the click and restores the room before the motor coasts down', () => {
    const p = new Projector();
    p.toggle(2);
    expect(p.advance(2, true, false)).toBeUndefined();
    expect(p.running).toBe(true);
    p.advance(2.38, true, false);
    expect(p.iris).toBe(0);
    expect(p.motor).toBeGreaterThan(0);
    expect(p.dim).toBeGreaterThan(0);
    p.advance(2.8, true, false);
    expect([p.dim, p.iris, p.motor]).toEqual([1, 1, 1]);
    p.toggle(3);
    p.advance(3.2, true, false);
    expect(p.iris).toBe(0);
    expect(p.dim).toBeGreaterThan(0);
    p.advance(3.95, true, false);
    expect(p.dim).toBe(0);
    expect(p.motor).toBeGreaterThan(0);
    p.advance(4.3, true, false);
    expect(p.motor).toBe(0);
  });

  it.each([true, false])('threads, replaces and ejects the actual negative behind a closed shutter (reduced motion %s)', still => {
    const p = new Projector();
    p.toggle(0);
    p.advance(2, true, still);
    const next = {} as HTMLImageElement;
    for (const [at, photo, previous] of [[3, print, undefined], [4, next, print], [5, undefined, next]] as const) {
      p.toggle(at, photo);
      expect(p.advance(at, true, still)).toBe(photo ? 'load' : 'unload');
      expect(p.advance(at + .28, true, still)).toBeUndefined();
      expect(p.slide).toBe(previous);
      expect(p.iris).toBe(0);
      p.advance(at + .3, true, still);
      expect(p.iris).toBe(0);
      expect(p.slide).toBe(photo);
      p.advance(at + .93, true, still);
      expect(p.iris).toBe(1);
      expect(p.onFilm).toBe(!!photo);
      expect(p.running).toBe(true);
    }
  });

  it('leaves the room dark during a power cut and forgets a queued exposure', () => {
    const p = new Projector();
    p.toggle(0, print, '1324');
    expect(p.chime).toBe('1324');
    p.lens.adjusting = true;
    p.advance(.08, false, false);
    expect(p.lens.adjusting).toBe(false);
    expect(p.chime).toBeUndefined();
    expect(p.advance(2, true, false)).toBeUndefined();
    expect([p.running, p.onFilm, p.moving, p.slide, p.iris, p.dim]).toEqual([false, false, false, undefined, 0, 0]);
    p.toggle(3);
    p.advance(5, true, false);
    expect(p.iris).toBe(1);
    expect(p.slide).toBeUndefined();
  });

  it('keeps shadows registered with the print through shifts and changes of focal length', () => {
    const lens = new LensShift();
    expect(lens.camera).toEqual(throwCamera);
    lens.move(.31, -.52);
    for (const step of [-1, -1, 1, 1, 1]) {
      lens.zoom(step);
      lens.update(1, true);
      const { camera, offset, framing, setting } = lens;
      const [x, y, size] = setting;
      // Form a ray through one point in the image. Seen by both the
      // depth pass and the surface shader it must recover the same UV.
      for (const [u, v] of [[0, 0], [.974, -.894], [-.381, .135]] as const) {
        const d = [0, 1, 2].map(i => throwCamera[4 + i]! +
          throwCamera[8 + i]! * .69738 ** 2 * (x + u * size) +
          throwCamera[12 + i]! * .354 ** 2 * (y + v * size));
        const dot = (m: Float32Array, col: number) => d.reduce((t, n, i) => t + n * m[col + i]!, 0);
        for (const [c, uv] of [[0, u], [1, v]] as const) {
          expect(dot(camera, 8 + c * 4) / dot(camera, 4)).toBeCloseTo(uv, 5);
          const ratio = dot(throwCamera, 8 + c * 4) / dot(throwCamera, 4);
          expect((ratio - framing[c]!) * framing[2]!).toBeCloseTo(uv, 5);
        }
      }
      for (let i = 0; i < 3; i++)
        expect(camera[i]).toBeCloseTo(throwCamera[i]! + offset[i]!, 6);
      expect(Math.hypot(...offset)).toBeLessThan(.02);
    }
    lens.reset();
    lens.update(2, true);
    expect(lens.camera).toEqual(throwCamera);
  });

  it('retains the lens setting across saves, rejects invalid values and respects reduced motion', () => {
    const s = normalizeFlat({});
    const lens = new LensShift(s.framing);
    lens.move(2, -3);
    lens.zoom(1);
    lens.update(.01, false);
    expect(lens.framing[0]).toBeGreaterThan(0);
    expect(lens.framing[0]).toBeLessThan(.409);
    expect(normalizeFlat(s).framing).toEqual([.409, -.54, 1.18]);
    lens.update(.02, true);
    expect(lens.framing[0]).toBeCloseTo(.409, 6);
    expect(normalizeFlat({ framing: [2, -3, 0] }).framing).toEqual([.409, -.54, .62]);
    expect(normalizeFlat({ framing: [.1, 0, NaN] }).framing).toEqual([0, 0, 1]);
  });

  it('places the pickup clear of the blinds and the outgoing chief ray on the back wall', () => {
    expect(pickup.eye[2]).toBeGreaterThan(-3 + blinds.drop + .048);
    expect(outsideCamera[6]).toBeLessThan(-.9);
    expect(throwCamera[6]).toBeGreaterThan(.9);
    const hit = (2.955 - aperture[2]) / throwCamera[6]!;
    expect(aperture[0] + hit * throwCamera[4]!).toBeCloseTo(-.2, 1);
    expect(aperture[1] + hit * throwCamera[5]!).toBeCloseTo(1.34, 1);
    for (const m of [outsideCamera, throwCamera]) {
      for (const [i, j] of [[4, 8], [4, 12], [8, 12]] as const) {
        expect(m[i]! * m[j]! + m[i + 1]! * m[j + 1]! + m[i + 2]! * m[j + 2]!).toBeCloseTo(0, 6);
      }
    }
  });
});

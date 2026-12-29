import { describe, expect, it } from 'vitest';
import { frameGate, slots, tile } from '../world/filmAlbum';
import { frameFloats, offset } from '../world/frameUniforms';
import { Photography } from '../world/photography';
import { paperY, printCenter, printSlot } from '../world/photoWall';
import { apartment, normalizeFlat } from '../world/state';

describe('the instant camera', () => {
  it('keeps the mask and the exposed area in registration at every aspect ratio', () => {
    for (const [w, h] of [[390, 844], [1920, 1080], [980, 740], [3440, 1440]] as const) {
      const gate = frameGate(w, h);
      expect(gate.width / gate.height).toBeCloseTo(880 / 704);
      expect(gate.x).toBeGreaterThan(0);
      expect(gate.y).toBeGreaterThan(0);
      expect(gate.width + 2 * gate.x).toBeCloseTo(w);
      expect(gate.height + 2 * gate.y).toBeCloseTo(h);
      expect(frameGate(w * 2, h * 2).x).toBeCloseTo(gate.x * 2);
    }
  });

  it('can queue an early press but never photographs a raised hand', () => {
    const c = new Photography(), data = new Float32Array(frameFloats);
    expect(c.press()).toBe(false);
    c.aim();
    expect(c.press()).toBe(true);
    c.advance(.24, false);
    c.write(data);
    expect(data[offset.finder]).toBe(1);
    expect(c.shutter).toBe(false);
    c.advance(.32, false);
    c.write(data);
    expect(data[offset.finder]).toBe(2);
    expect(c.shutter).toBe(true);
    c.stow();
    expect(c.shutter).toBe(false);
    c.write(data);
    expect(data[offset.finder]).toBe(0);
    expect(c.focalLength(1.7, 1.5)).toBe(1.7);
  });

  it('uses the same lens stops with reduced motion and lowers the camera on a session change', () => {
    const c = new Photography();
    c.aim();
    c.advance(0, true);
    expect(c.aiming).toBe(true);
    const wide = c.focalLength(1.7, 16 / 9);
    c.lensStep(-1);
    c.advance(.02, true);
    expect(c.focalLength(1.7, 16 / 9)).toBeCloseTo(wide * 3);
    c.reset(apartment());
    expect(c.active).toBe(false);
  });

  it('reserves six distinct film crops and picks each mounted photo without taking adjacent evidence', () => {
    for (let i = 0; i < slots; i++) {
      const crop = tile(i);
      expect(crop.x).toBeGreaterThanOrEqual(512 + 256 * i);
      expect(crop.x + crop.w).toBeLessThan(512 + 256 * (i + 1));
      expect(crop.y).toBeGreaterThan(1200);
      expect(crop.y + crop.h).toBeLessThan(1600);
      const z = .484 + printCenter(i);
      const facing = { yaw: Math.PI / 2, pitch: 0 };
      expect(printSlot({ eye: [3, paperY, z], ...facing }, slots)).toBe(i);
      expect(printSlot({ eye: [3, paperY, z], ...facing }, i)).toBe(-1);
      expect(printSlot({ eye: [3, 1.65, z], ...facing }, slots)).toBe(-1);
    }
  });

  it('retains the album key through save normalization and rejects malformed keys', () => {
    expect(normalizeFlat({ album: '4b-1234567' }).album).toBe('4b-1234567');
    for (const album of [undefined, 45, 'x'.repeat(49), 'not/an/album'])
      expect(normalizeFlat({ album }).album).toBe('');
  });
});

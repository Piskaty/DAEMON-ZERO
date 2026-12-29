import { describe, expect, it } from 'vitest';
import { start, type Pose } from '../world/space';
import { apartment, previewRail } from '../world/state';
import { focalLength, StationObservation, throughGlass } from '../world/sight';
import { firstSwitch, keyPitch, remoteStroke, switches, switchId } from '../world/keyLayout';
import { legendUV } from '../world/printShop';

describe('the first service at Metro East', () => {
  const close: Pose = { eye: [-.231, 1.52, -2.445], yaw: .173, pitch: -.082 };
  const wide = 16 / 9;
  const focal = focalLength(60, wide);
  it('lets a new player catch the opening even after lingering on the title', () => {
    const s = apartment();
    expect(previewRail(s, 1)).toBeCloseTo(5.8);
    expect(previewRail(s, 50)).toBeCloseTo(7.08);
    expect(s.time).toBe(0);
    expect(s.rail).toBe(4.8);
    s.time = 8;
    expect(previewRail(s, 13)).toBeCloseTo(17.8);
    expect(s.rail).toBe(4.8);
  });
  it('sees both the lettering and arriving cars in the real entry composition', () => {
    for (const phase of [4.8, 7.08]) {
      const o = new StationObservation();
      for (let i = 0; i < 30; i++) o.observe(start(wide), focal, wide, 0, phase + i / 60, 1 / 60);
      expect(o.ready).toBe(true);
      o.reset();
      expect(o.ready).toBe(false);
    }
  });
  it('excludes a covered, absent or offscreen train and a glance during a turn', () => {
    for (const p of [{ ...close, yaw: Math.PI }, { ...close, pitch: 1.25 }, { ...close, pitch: -1 }]) {
      const o = new StationObservation();
      o.observe(p, focal, wide, 0, 7.08, .5);
      expect(o.ready).toBe(false);
    }
    const o = new StationObservation();
    o.observe(close, focal, wide, 1, 7.08, .5);
    o.observe(close, focal, wide, 0, 41, .5);
    o.observe(close, focal, wide, 0, 7.08, 1 / 60);
    expect(o.ready).toBe(false);
    o.observe(close, focal, wide, 0, 7.08, .3);
    expect(o.ready).toBe(true);
  });
  it('allows the sign and train to be framed in succession in portrait', () => {
    const aspect = .53, f = focalLength(44, aspect), o = new StationObservation();
    o.observe({ ...close, pitch: .298 }, f, aspect, 0, 6, .3);
    expect(o.ready).toBe(false);
    o.observe({ ...close, pitch: -.478 }, f, aspect, 0, 8, .3);
    expect(o.ready).toBe(true);
  });
  it('reaches only clear glass, below the half-drawn blind and away from the frame', () => {
    expect(throughGlass(close, 0)?.[2]).toBe(-3.012);
    expect(throughGlass(close, .5)?.[2]).toBe(-3.012);
    expect(throughGlass(close, 1)).toBeUndefined();
    expect(throughGlass({ ...close, eye: [.8, 1.55, -2.4], yaw: 0 }, 0)).toBeUndefined();
    expect(throughGlass({ ...close, pitch: .64 }, .5)).toBeUndefined();
  });
});

describe('desk mechanism', () => {
  it('separates all 104 switch wells and individual legend cells', () => {
    expect(switches).toHaveLength(104);
    expect(keyPitch * 23).toBeCloseTo(.43815, 5);
    const slots = new Set<string>();
    for (let i = 0; i < switches.length; i++) {
      const a = switches[i]!;
      slots.add(legendUV(i).join());
      for (let j = 0; j < i; j++) {
        const b = switches[j]!;
        if (a.left < b.left + b.width && b.left < a.left + a.width &&
            a.top < b.top + b.height && b.top < a.top + a.height)
          throw Error('Overlapping keycaps ' + a.face + ' / ' + b.face);
      }
    }
    expect(slots.size).toBe(104);
    expect(firstSwitch + switches.length - 1).toBeLessThan(256);
  });
  it('presses 04:17 in two pairs and releases every spring before the next stroke', () => {
    for (const [i, t] of [0, .166, 1.71, 1.876].entries()) {
      expect(remoteStroke(t + .04)).toEqual({ key: switchId('0417'[i]!), travel: .0038 });
      expect(remoteStroke(t + .135).travel).toBe(0);
    }
  });
});

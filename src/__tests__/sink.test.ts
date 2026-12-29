import { describe, expect, it } from 'vitest';
import { foleyRate } from '../audio/foley';
import { basin, dripTime, exitSpeed, gravity, outlet, Sink, strike, travelTime } from '../world/sink';
import { runningWater } from '../world/sinkWave';
import { pick, sub, type Vec } from '../world/space';
import { locations } from '../world/state';
import { targets } from '../world/walk';

function aim(eye: Vec, point: Vec) {
  const [x, y, z] = sub(point, eye);
  return pick({ eye, yaw: Math.atan2(x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) }, targets);
}

describe('galley mixer', () => {
  it('reaches either grip, the outlet and the basin without stealing the coffee controls', () => {
    for (const x of [-3.067, -2.57]) {
      const eye: Vec = [x, 1.52, -basin.x];
      expect(aim(eye, [basin.back - 4, 1.034, -basin.hot])).toBe('hot');
      expect(aim(eye, [basin.back - 4, 1.034, -basin.cold])).toBe('cold');
      expect(aim(eye, outlet)).toBe('tap');
      expect(aim(eye, strike)).toBe('tap');
      expect(aim([x, 1.52, .43], locations.counter)).toBe('counter');
      expect(aim([x, 1.52, .86], [-3.626, 1.164, .865])).toBe('maker');
    }
    expect(aim([0, 1.52, -.33], outlet)).toBe('');
  });

  it('sends a pressure change down the full drop and leaves the tail of the jet airborne', () => {
    const s = new Sink();
    s.toggle('tap', 927);
    expect(s.hint('cold')).toBe('Turn off cold water');
    s.advance(927 + travelTime * .7, false);
    expect(s.cold).toBeGreaterThan(0);
    expect(s.hot).toBe(0);
    expect(s.flow).toBeGreaterThan(0);
    expect(s.impact).toBe(0);
    expect(s.wet).toBe(0);
    expect(outlet[1] - exitSpeed * travelTime - gravity * travelTime ** 2 / 2).toBeCloseTo(strike[1], 8);
    s.advance(928, false);
    expect(s.impact).toBeCloseTo(s.flow);
    expect(s.wet).toBe(1);
    s.toggle('cold', 928);
    s.advance(928.34, false);
    expect(s.flow).toBe(0);
    expect(s.impact).toBeGreaterThan(.1);
    s.advance(928.56, false);
    expect(s.impact).toBe(0);
    expect(s.drain).toBeGreaterThan(0);
    expect(s.dropAge).toBeLessThan(dripTime);
  });

  it('mixes both lines under a shared flow limit and closes both from the spout', () => {
    const s = new Sink();
    s.toggle('hot', 0);
    s.advance(4, false);
    expect(s.warmth).toBeGreaterThan(.9);
    const single = s.flow;
    s.toggle('cold', 4);
    s.advance(7, false);
    expect(s.hot).toBe(1);
    expect(s.cold).toBe(1);
    expect(s.flow).toBeGreaterThan(single);
    expect(s.flow).toBeLessThanOrEqual(1);
    expect(s.warmth).toBeCloseTo(.5, 1);
    s.toggle('tap', 7);
    s.advance(8, false);
    expect(s.hint('tap')).toBe('Turn on tap');
    expect(s.hot + s.cold).toBe(0);
    expect(s.visible).toBe(true);
    s.advance(24, false);
    expect(s.visible).toBe(false);
  });

  it.each([15, 30, 60, 144])('lands each residual drip only once at %i Hz, even on a paused frame', fps => {
    const s = new Sink(), events: number[] = [];
    s.toggle('cold', 0);
    s.advance(1, false);
    s.toggle('tap', 1);
    for (let frame = 1; frame <= 4 * fps; frame++) {
      const t = 1 + frame / fps;
      s.advance(t, false);
      if (s.drip > 0) {
        expect(s.ringAge).toBeLessThanOrEqual(1 / fps);
        events.push(t);
        s.advance(t, false);
        expect(s.drip).toBe(0);
      }
    }
    expect(events.length).toBe(3);
    for (const [i, t] of [1.73, 2.19, 3.13].entries()) expect(Math.abs(events[i]! - t)).toBeLessThan(.011 + 1 / fps);
  });

  it('settles after a short pulse, suppresses drips in reduced motion and cancels pending drops on reopening', () => {
    for (const reduced of [true, false]) {
      const s = new Sink();
      s.toggle('tap', 0);
      s.advance(.019, reduced);
      s.toggle('tap', .019);
      for (let i = 2; i < 1_000; i++) {
        s.advance(i / 60, reduced);
        if (reduced) expect(s.drip).toBe(0);
      }
      expect(s.visible).toBe(false);
      expect(s.drain).toBe(0);
      expect(s.history.every(v => v === 0)).toBe(true);
    }
    const s = new Sink();
    s.toggle('cold', 0);
    s.advance(1, false);
    s.toggle('cold', 1);
    s.advance(1.34, false);
    s.toggle('hot', 1.34);
    for (let i = 0; i < 120; i++) {
      s.advance(1.34 + i / 60, false);
      expect(s.drip).toBe(0);
    }
  });

  it('generates finite, bounded and repeatable dry loop sources for the spatial mixer', () => {
    for (const name of ['jet', 'bowl', 'waste'] as const) {
      const a = runningWater(name, .41), b = runningWater(name, .41);
      expect(a).toHaveLength(Math.round(foleyRate * .41));
      expect(a.every((sample, i) => sample === b[i])).toBe(true);
      let peak = 0;
      for (const sample of a) peak = Math.max(peak, Math.abs(sample));
      expect(peak).toBeGreaterThan(.012);
      expect(peak).toBeLessThan(.25);
    }
  });
});

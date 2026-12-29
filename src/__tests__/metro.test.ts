import { describe, expect, it } from 'vitest';
import { city } from '../world/city';
import { Atlas, Fx, M, Mesh, stride } from '../world/mesh';
import {
  busPosition, halfTrack, lineCentre, platformEdge, platformHeight, railArc, railArcPoint, railArcSpeeds,
  railArcTimes, railHeadWidth, runningSurface,
} from '../world/railEvents';
import { trains } from '../world/state';

describe('Metro East', () => {
  const mesh = new Mesh(new Atlas(false), 35000);
  city(mesh);
  const { data } = mesh;
  function vertices(fx: Fx, mat: M) {
    const points: number[][] = [];
    for (let i = 0; i < data.length; i += stride) {
      if (data[i + 11] === mat && data[i + 12] === fx)
        points.push([data[i]!, data[i + 1]!, data[i + 2]!]);
    }
    return points;
  }

  it('keeps the sixteen-by-ten exchanger glazing square and upright from the apartment', () => {
    let corners = 0;
    for (let i = 0; i < data.length; i += stride) {
      if (data[i + 12] !== Fx.Exchange || data[i + 11] !== M.Glass) continue;
      expect(data[i]).toBeCloseTo(0.24 + 16 * 0.35 * data[i + 6]!, 5);
      expect(data[i + 1]).toBeCloseTo(7.82 + 10 * 0.35 * data[i + 7]!, 5);
      expect(data[i + 2]).toBeCloseTo(-29.84, 5);
      expect(data[i + 5]).toBeCloseTo(1, 5);
      corners++;
    }
    expect(corners).toBe(4);
  });

  it('keeps tyres on the asphalt and opposite road traffic clear at the stop', () => {
    const surface = Math.max(...vertices(Fx.Street, M.Asphalt).map(p => p[1]!));
    const lane = (fx: Fx) => {
      const points = [M.Light, M.Enamel, M.Steel].flatMap(mat => vertices(fx, mat));
      expect(Math.min(...points.map(p => p[1]!))).toBeCloseTo(surface, 5);
      return points.map(p => p[2]!);
    };
    const taxi = lane(Fx.Cab), coach = lane(Fx.Bus);
    expect(Math.max(...taxi)).toBeLessThan(-7.24 - 0.041);
    expect(Math.min(...taxi)).toBeGreaterThan(-9.29);
    expect(Math.min(...coach)).toBeGreaterThan(-7.24 + 0.041);
    expect(Math.max(...coach)).toBeLessThan(-5.14);
    const step = 1 / 60;
    for (let frame = 0; frame < 49 * 60; frame++) {
      const t = frame * step, x = busPosition(t);
      expect(busPosition(t + 49)).toBeCloseTo(x, 6);
      if (t >= 15 && t <= 23) expect(x).toBe(0);
      const next = busPosition(t + step);
      if (next < x) {
        expect(x).toBeGreaterThan(95);
        expect(next).toBeLessThan(-95);
      } else {
        expect(next - x).toBeLessThan(5.27 * step);
      }
    }
    for (const t of [15, 23])
      expect(busPosition(t + step) - busPosition(t - step)).toBeLessThan(0.000002);
  });

  it('aligns every sliding doorway with the actual exit deck and keeps the gap clear', () => {
    const deck = vertices(Fx.Platform, M.Plaster);
    expect(Math.max(...deck.map(p => p[1]!))).toBeCloseTo(platformHeight, 5);
    expect(Math.min(...deck.map(p => p[2]!))).toBeCloseTo(platformEdge, 5);
    const ends = deck.map(p => p[0]!);
    const sills = vertices(Fx.Train, M.Enamel);
    expect(sills).toHaveLength(4 * 2 * 4);
    for (const [x, y, z] of sills) {
      expect(x).toBeGreaterThan(Math.min(...ends));
      expect(x).toBeLessThan(Math.max(...ends));
      expect(Math.abs(y! - platformHeight)).toBeLessThan(0.016);
      expect(platformEdge - z!).toBeGreaterThan(0);
      expect(platformEdge - z!).toBeLessThan(0.08);
    }
  });

  it('lands all sixteen axles on the rails in the same pairs heard at the joints', () => {
    const contacts = vertices(Fx.Train, M.Steel).filter(p => Math.abs(p[1]! - runningSurface) < 1e-5);
    expect(halfTrack * 2 - railHeadWidth).toBeCloseTo(1.435);
    const axles = new Set(contacts.map(p => p[0]!.toFixed(3)));
    expect(axles.size).toBe(16);
    for (let car = -1.5; car <= 1.5; car++) {
      for (const bogie of [-2.7, 2.7]) for (const axle of [-0.62, 0.62])
        expect(axles.has((7.96 * car + bogie + axle).toFixed(3))).toBe(true);
    }
    for (const axle of axles) {
      for (const rail of [lineCentre - halfTrack, lineCentre + halfTrack]) {
        const edge = contacts.filter(p => p[0]!.toFixed(3) === axle && Math.abs(p[2]! - rail) < 0.1);
        expect(Math.min(...edge.map(p => p[2]!))).toBeLessThan(rail - railHeadWidth / 2);
        expect(Math.max(...edge.map(p => p[2]!))).toBeGreaterThan(rail + railHeadWidth / 2);
      }
    }
  });

  it('recycles inside the two sheds and enters the next service without a visible cut', () => {
    const extent = Math.max(...vertices(Fx.Headlamp, M.Light).map(p => Math.abs(p[0]!)));
    const ends = vertices(Fx.East, M.Steel).filter(p => Math.abs(p[1]! - runningSurface) < 1e-5);
    const limit = Math.max(...ends.map(p => p[0]!));
    for (const t of [57.999, 58]) {
      const x = Math.abs(trains(t));
      expect(x - extent).toBeGreaterThan(47.317);
      expect(x + extent).toBeLessThan(limit);
    }
    for (let frame = 0; frame < 300; frame++) {
      const t = 58 + frame / 60;
      expect(trains(t) + extent).toBeLessThan(-12);
      expect(60 * (trains(t + 1 / 60) - trains(t))).toBeCloseTo(8, 6);
    }
    expect(trains(63)).toBe(-28);
    expect((trains(63.001) - trains(63)) * 1000).toBeCloseTo(8, 2);
  });

  it('fires only as a real pair of collector shoes crosses the wire joint', () => {
    const [x, y, z] = railArcPoint;
    const tops = vertices(Fx.Collector, M.Steel).filter(p => Math.abs(p[1]! - y) < 1e-5);
    expect(tops.length).toBeGreaterThan(0);
    railArcTimes.forEach((time, i) => {
      const shoes = tops.filter(p => Math.abs(p[0]! + trains(time) - x) < 0.25);
      const centre = shoes.reduce((sum, p) => sum + p[0]!, 0) / shoes.length;
      expect(centre + trains(time)).toBeCloseTo(x, 6);
      expect(Math.min(...shoes.map(p => p[2]!))).toBeLessThan(z);
      expect(Math.max(...shoes.map(p => p[2]!))).toBeGreaterThan(z);
      expect((trains(time + 0.001) - trains(time - 0.001)) / 0.002).toBeCloseTo(railArcSpeeds[i]!, 5);
      expect(railArc(time - 0.001)).toBe(0);
      expect(railArc(time + 0.017)).toBe(1);
      expect(railArc(time + 0.122)).toBeCloseTo(0.36, 4);
      expect(railArc(time + 0.21)).toBe(0);
      expect(railArc(63 + time + 0.017)).toBe(1);
    });
    for (const t of [0, 7, 8.2, 12.4, 13.45, 14, 62.99]) expect(railArc(t)).toBe(0);
  });
});

import { describe, expect, it } from 'vitest';
import { floorAt } from '../world/acoustics';
import { bedding, shelfPrints } from '../world/bedding';
import { firstBuzz, handsetLevel, meterFollow, secondBuzz } from '../world/handset';
import { Atlas, M, Mesh, stride } from '../world/mesh';
import { hangingCoats, workBoots } from '../world/mudroom';
import { rug } from '../world/rug';
import { desk } from '../world/space';

describe('4B textiles and signs of occupancy', () => {
  it('keeps the knotted pile continuous under the wheels, with the binding above the boards', () => {
    const b = new Mesh(new Atlas(false));
    rug(b);
    const data = b.data;
    let low = Infinity, high = 0, contact = 0, front = 0;
    for (let k = 0; k < data.length; k += stride) {
      const x = data[k]!, y = data[k + 1]!, z = data[k + 2]!;
      low = Math.min(low, y);
      high = Math.max(high, y);
      if (z > 1.916) front++;
      if (data[k + 6]! < 1.5) continue;
      if (Math.abs(x) < .392 && Math.abs(z - .915) < .436) {
        if (y !== .016 || floorAt(desk(x, y, z)) !== 'rug')
          throw new Error('Caster left its contact plane');
        contact++;
      }
      if (data[k + 4]! < .45) throw new Error('Upward-facing rug patch has folded over');
    }
    expect(low).toBeGreaterThan(0);
    expect(high).toBeLessThan(.027);
    expect(high).toBeGreaterThan(.022);
    expect(contact).toBeGreaterThan(90);
    expect(front).toBeGreaterThan(240);
    expect(b.closed.length).toBeLessThan(3150);
  });

  it('supports the entry fixtures and fabric without consuming any new signs', () => {
    const atlas = new Atlas(false);
    atlas.tile('EAST|SINGLE    RIDE');
    const b = new Mesh(atlas);
    hangingCoats(b);
    workBoots(b);
    shelfPrints(b);
    bedding(b);
    const data = b.data;
    let min = Infinity, max = -Infinity, prints = 0;
    for (let k = 0; k < data.length; k += stride) {
      if (!Number.isFinite(data[k]! + data[k + 1]! + data[k + 2]!))
        throw new Error('Non-finite folded fabric geometry');
      const length = Math.hypot(data[k + 3]!, data[k + 4]!, data[k + 5]!);
      if (!(Math.abs(1 - length) < .001)) throw new Error('Missing fabric normal');
      if (data[k + 11] === M.Print) prints++;
      min = Math.min(min, data[k + 1]!);
      max = Math.max(max, data[k + 2]!);
    }
    expect(atlas.ids.size).toBe(1);
    expect(prints).toBeGreaterThanOrEqual(12);
    expect(min).toBe(0);
    expect(max).toBeLessThan(3.013);
  });
});

describe('desk phone backlight', () => {
  it('reacts to the recorded syllable with quick attack and a slower release at any frame rate', () => {
    const active = meterFollow(0, 1, .03);
    expect(active).toBeCloseTo(1 - Math.exp(-1), 6);
    expect(meterFollow(active, 0, .115)).toBeCloseTo(active * Math.exp(-1), 6);
    expect(meterFollow(meterFollow(0, 1, .015), 1, .015)).toBeCloseTo(active, 6);
    expect(handsetLevel(3, false, false, 1, active)).toBeGreaterThan(.84);
    expect(handsetLevel(3, false, false, 1, 1)).toBeLessThan(.92);
  });
  it('uses the same two short pulses as the motor, never vibrating an answered handset', () => {
    for (const onset of [firstBuzz, firstBuzz + secondBuzz]) {
      expect(handsetLevel(onset - .01, true, false, 0)).toBe(1);
      expect(handsetLevel(onset + .1, true, false, 0)).toBeGreaterThan(1);
      expect(handsetLevel(onset + .1, true, false, 1)).toBe(.84);
      expect(handsetLevel(onset + .27, true, false, 0)).toBe(1);
    }
    expect(handsetLevel(20, true, false, 0)).toBe(0);
    expect(handsetLevel(20, true, false, 1)).toBe(.84);
    expect(handsetLevel(25, false, false, .5)).toBe(.42);
    expect(handsetLevel(25, false, true, 0)).toBe(1);
  });
});

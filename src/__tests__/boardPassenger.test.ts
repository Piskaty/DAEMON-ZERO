import { describe, expect, it } from 'vitest';
import { benchRider } from '../world/benchRider';
import { handover, riderJoint, seat, seatHeight } from '../world/benchSeat';
import { commuters } from '../world/commuters';
import { Atlas, Fx, M, Mesh, stride } from '../world/mesh';
import { platformHeight } from '../world/railEvents';
import { trackHeight } from '../world/space';
import { trains } from '../world/state';
import { waitingDeck, waitingSeat } from '../world/stationFurniture';

describe('late services at Metro East', () => {
  it('keeps the waiting rider and their phone on a separate set of joints', () => {
    const b = new Mesh(new Atlas(false));
    b.fx = Fx.East;
    commuters(b);
    const previous = b.data.length;
    benchRider(b);
    const data = b.data;
    expect(b.fx).toBe(Fx.East);
    expect(b.joint).toBeUndefined();
    const joints = new Set<number>(), hands = new Set<number>();
    let bad = 0, sole = 1, lens = 0, width = 0, height = 0;
    for (let i = 0; i < data.length; i += stride) {
      const joint = data[i + 6]! - riderJoint;
      if (i < previous) {
        if (joint >= -2) bad++;
        continue;
      }
      if (data[i + 12] !== Fx.Traveller) bad++;
      joints.add(joint);
      const y = data[i + 1]!, mat = data[i + 11]!;
      if (Math.abs(joint) === 1 && mat === M.Leather) sole = Math.min(sole, y);
      if (mat === M.Skin && Math.abs(joint) === 2) hands.add(Math.sign(joint));
      if (joint === 7) {
        width = Math.max(width, 2 * Math.abs(data[i]!));
        height = Math.max(height, 2 * Math.abs(y));
        if (mat === M.Glass && data[i + 2]! > 0) lens++;
      }
    }
    expect(bad).toBe(0);
    expect(sole).toBe(0);
    expect(joints).toEqual(new Set([-2, -1, 0, 1, 2, 3, 7]));
    expect(hands).toEqual(new Set([-1, 1]));
    expect(width).toBeCloseTo(.078, 5);
    expect(height).toBeCloseTo(.146, 5);
    expect(lens).toBeGreaterThan(0);
  });

  it('places the seated hips on an actual slat with room to step forward', () => {
    const b = new Mesh(new Atlas(false));
    waitingSeat(b, 2.96, false);
    const data = b.data, point = stride * 4;
    let supporting = 0;
    for (let i = 0; i < data.length; i += point) {
      if (data[i + 11] !== M.Wood || data[i + 4] !== 1) continue;
      if (Math.abs(data[i + 1]! - platformHeight - seatHeight) > 1e-6) continue;
      const front = Math.max(data[i + 2]!, data[i + 2 * stride + 2]!);
      const back = Math.min(data[i + 2]!, data[i + 2 * stride + 2]!);
      if (seat.z < front && seat.z > back) supporting++;
      expect(front).toBeLessThan(seat.sole - .1);
    }
    expect(supporting).toBe(1);
    expect(seat.edge + .21).toBeLessThan(waitingDeck.front);
    expect(seat.door).toBeCloseTo(7.96 / 2 - 2, 6);
  });

  it('hands over under cover, boards during the stop and clears the door before closure', () => {
    expect(handover.covered).toBeLessThan(handover.depart);
    expect(handover.depart).toBeGreaterThan(8.2);
    expect(handover.aisle).toBeLessThan(handover.clear);
    expect(handover.clear).toBeLessThan(12.4);
    // Test the folded and upright silhouettes against the rear edge
    // of the rounded carriage roof from both ends of the window.
    for (const [phase, car, x, z, height] of [
      [handover.covered, 3.98, seat.door, seat.edge - .12, 1.804],
      [handover.reset, -3.98, seat.x, seat.z - .16, 1.47],
    ] as const) {
      const center = car + trains(phase);
      for (const eye of [-4.25, 4.25]) {
        const weight = (-12.54 + 3.25) / (z + 3.25);
        const ray = eye + (x - eye) * weight;
        const top = 1.68 + (platformHeight + height - 1.68) * weight;
        expect(Math.abs(center - ray) + .36).toBeLessThan(3.88 - .21);
        expect(top).toBeLessThan(trackHeight - .141);
      }
    }
  });
});

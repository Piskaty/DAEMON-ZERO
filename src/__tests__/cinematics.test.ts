import { describe, expect, it } from 'vitest';
import { Peephole, behindLens, doorView } from '../world/peephole';
import { apartment, climate, locations } from '../world/state';
import { carry, CarryMotion } from '../world/carry';
import { hand } from '../world/hands';
import { Mesh, Atlas, Fx, stride } from '../world/mesh';
import { approach, deskAngle, focus, seat, start, tubePull, type Pose } from '../world/space';

describe('the brass viewer', () => {
  const from: Pose = { eye: [2.68, 1.52, 1.75], yaw: -Math.PI + 0.17, pitch: 0.16 };
  it.each([30, 60, 144])('enters and leaves the lens at %i fps without moving the player', (fps) => {
    const lens = new Peephole(from);
    for (let i = 0; i < fps; i++) lens.advance(1 / fps, false);
    expect(lens.progress).toBe(1);
    lens.look(23, -10);
    const hall = lens.advance(1 / fps, false);
    expect(hall.yaw).toBeCloseTo(0.23);
    expect(hall.pitch).toBeCloseTo(-0.297);
    expect(Math.abs(hall.eye[0])).toBeLessThan(0.02);
    lens.leaving = true;
    for (let i = 0; i < fps; i++) lens.advance(1 / fps, false);
    expect(lens.progress).toBe(0);
    expect(lens.advance(0, false)).toBe(from);
  });
  it('reaches the physical rim before switching scenes and supports cancelling early', () => {
    const lens = new Peephole(from);
    const angle = lens.advance((behindLens - 0.01) * 0.78, false);
    expect(angle.eye).toEqual(doorView.eye);
    expect(Math.cos(angle.yaw)).toBeCloseTo(-1);
    lens.leaving = true;
    expect(lens.advance(0.65, false)).toBe(from);
  });
  it('retains the view and return point with reduced motion', () => {
    const lens = new Peephole(from);
    expect(lens.advance(0.01, true).eye[2]).toBe(0);
    lens.leaving = true;
    expect(lens.advance(0.01, true)).toBe(from);
  });
});

describe('first-person hands', () => {
  it('trails the shoulder equally across frame rates and settles when motion stops', () => {
    for (const fps of [30, 60, 144]) {
      const arm = new CarryMotion(),
        before = start(),
        now = start();
      for (let i = 0; i < fps; i++) {
        before.pitch = now.pitch;
        now.pitch += 0.56 / fps;
        arm.advance(before, now, 1 / fps, true);
      }
      const lag = arm.advance(now, now, 0, true);
      expect(lag[1]).toBeCloseTo(-0.117 * 0.56 * 0.085, 6);
      expect(arm.advance(now, now, 0.45, true)[1]).toBeCloseTo(0, 4);
      expect(arm.advance(now, start(), 0.01, false)).toEqual([0, 0, 0]);
    }
  });
  it('grips the handle before lifting and lands exactly on each surface', () => {
    const s = apartment();
    const pose = start();
    for (const surface of ['counter', 'desk', 'sill'] as const) {
      s.ring = surface;
      s.cup = 'hand';
      const grasp = carry(pose, s, 0.312, 0, 0, 0, false);
      expect(grasp.mug).toEqual(locations[surface]);
      expect(grasp.reach).toBe(1);
      const full = carry(pose, s, 1, 0, 0, 0, false);
      expect(full.mug[1]).toBeGreaterThan(grasp.mug[1]);
      s.cup = surface;
      expect(carry(pose, s, 0.5, 0, 0, 0, false)).toEqual(
        carry(pose, { ...s, cup: 'hand' }, 0.5, 0, 0, 0, false),
      );
      const released = carry(pose, s, 0, 0, 0, 0, false);
      expect(released.reach).toBe(0);
      expect(released.mug).toEqual(locations[surface]);
      expect(released.turn).toBeCloseTo(
        surface === 'desk' ? deskAngle : surface === 'sill' ? 0 : -Math.PI / 2,
      );
    }
  });
  it('keeps the wrist on the short arc across multiple turns and lowers it at the desk', () => {
    const s = apartment();
    s.cup = 'hand';
    const pose = start();
    const motion = (yaw: number, grip = 0.69, chairTime = 0) =>
      carry({ ...pose, yaw }, s, grip, 0, chairTime, 0, true);
    const initial = motion(pose.yaw);
    for (const turns of [-35, -2, 3, 28]) {
      const moved = motion(pose.yaw + Math.PI * 2 * turns);
      expect(moved.turn).toBeCloseTo(initial.turn, 8);
      moved.elbow.forEach((v, i) => expect(v).toBeCloseTo(initial.elbow[i]!, 8));
    }
    expect(motion(0.1, 1, 1.23).mug[1]).toBeLessThan(motion(0.1, 1, 0).mug[1] - 0.4);
    s.time += 3;
    expect(motion(pose.yaw)).toEqual(initial);
  });
  it.each([true, false])(
    'builds continuous skin normals, a four-finger rig and separate sleeve, pot = %s',
    (pot) => {
      const b = new Mesh(new Atlas(false));
      hand(b, pot);
      const digits = new Set<number>(),
        groups = new Set<number>();
      let deviation = 0;
      for (let i = 0; i < b.data.length; i += stride) {
        const group = b.data[i + 12]!;
        groups.add(group);
        if (group !== (pot ? Fx.PourHand : Fx.Hand)) continue;
        if (b.data[i + 6]! >= 2) digits.add(b.data[i + 6]!);
        deviation = Math.max(deviation, Math.abs(1 - Math.hypot(...b.data.slice(i + 3, i + 6))));
      }
      expect(b.data.every(Number.isFinite)).toBe(true);
      expect(deviation).toBeLessThan(0.0001);
      expect(digits).toEqual(new Set([2, 3, 4, 5]));
      expect(groups).toEqual(new Set(pot ? [Fx.PourHand, Fx.PourSleeve] : [Fx.Hand, Fx.Sleeve]));
    },
  );
});

it('settles before the last lean, then clears the pull at the live grid', () => {
  expect(approach(start(), 1.23)).toEqual(seat());
  expect(tubePull(1.23)).toBe(0);
  expect(tubePull(1.59)).toBeGreaterThan(0.4);
  expect(tubePull(1.84)).toBeCloseTo(1);
  expect(approach(start(), 2.05)).toEqual(focus());
  expect(tubePull(2.05)).toBe(0);
});

it('keeps the weather continuous through rain and smog fronts after a reload', () => {
  for (let i = 1; i <= 16; i++) {
    const t = i * 71;
    const weather = climate(318, t);
    expect(weather).toEqual(climate(318, t));
    expect(weather[1]!).toBeGreaterThanOrEqual(0.47);
    expect(weather[3]!).toBeGreaterThanOrEqual(weather[0]!);
    climate(318, t - 0.001).forEach((value, k) => expect(value).toBeCloseTo(weather[k]!, 5));
  }
});

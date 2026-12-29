import { describe, expect, it } from 'vitest';
import { carafePose, carry, coffeeTiming, LiquidMotion, potInto, sipAngle } from '../world/carry';
import { WalkMotion } from '../world/motion';
import { watchCat } from '../world/sillCamera';
import { RestTransition, WalkRoute } from '../world/route';
import { approach, chair, collide, focus, start, sub, type Pose, type Vec } from '../world/space';
import { apartment } from '../world/state';

const door: Pose = { eye: [2.84, 1.52, 2.38], yaw: Math.PI, pitch: 0 };
const window: Pose = { eye: [0, 1.52, -2.67], yaw: 0, pitch: 0 };

describe('body weight and travel', () => {
  it.each([8, 10, 15, 60, 144])('keeps walking speed on a slow frame and bounds a stall at %i Hz', fps => {
    const motion = new WalkMotion();
    const input = { strafe: 0, forward: 1, turn: 0, tilt: 0, hurry: false };
    let pose: Pose = { eye: [0, 1.52, 2.1], yaw: 0, pitch: 0 };
    const feet: number[] = [];
    for (let i = 0; i < fps * 2; i++) {
      pose = motion.advance(pose, input, 1 / fps, true, false, (_, side) => feet.push(side));
    }
    expect(2.1 - pose.eye[2]).toBeCloseTo(2.96825, 5);
    expect(feet).toEqual([-1, 1, -1, 1]);
    const stall = motion.advance(pose, { ...input, hurry: true }, 2, true, false, () => {});
    expect(pose.eye[2] - stall.eye[2]).toBeLessThan(.31);
  });

  it.each([30, 60, 144])('plants alternating feet at the bottom of the gait at %i Hz', fps => {
    const motion = new WalkMotion();
    const feet: number[] = [];
    let pose: Pose = { eye: [0, 1.52, 1.4], yaw: 0, pitch: 0 };
    const input = { strafe: 0, forward: 1, turn: 0, tilt: 0, hurry: false };
    let side = 0;
    for (let i = 0; i < fps * 2; i++) {
      const before = feet.length;
      pose = motion.advance(pose, input, 1 / fps, true, false, (at, foot, speed) => {
        expect(at[1]).toBeLessThan(0.03);
        expect(Math.sign(at[0])).toBe(foot);
        expect(speed).toBeGreaterThan(1.23);
        feet.push(foot);
      });
      if (before !== feet.length) expect(pose.eye[1]).toBeLessThan(1.514);
      side = Math.max(side, motion.eyes(pose).eye[0]);
    }
    expect(feet).toEqual([-1, 1, -1, 1]);
    expect(side).toBeGreaterThan(0.01);
    expect(pose.eye[0]).toBe(0);
    motion.reset();
    expect(motion.eyes(pose)).toBe(pose);
  });

  it('scales the approach to walking distance and turn, including repeat visits', () => {
    for (const from of [start(), door, window, { eye: [-2.65, 1.52, 0.38] as Vec, yaw: -1.6, pitch: -0.42 }]) {
      const route = new WalkRoute(from, chair());
      for (const used of [false, true]) {
        let t = 0, previous = from;
        const dt = 1 / 120;
        for (let i = 0; i < 600 && t < 2.05; i++) {
          t = route.advance(t, dt, used);
          const current = approach(from, t, route);
          expect(Math.hypot(...sub(current.eye, previous.eye)) / dt).toBeLessThan(3.2);
          const yaw = current.yaw - previous.yaw;
          expect(Math.abs(Math.atan2(Math.sin(yaw), Math.cos(yaw))) / dt).toBeLessThan(3.5);
          previous = current;
        }
        expect(previous).toEqual(focus());
      }
    }
    expect(new WalkRoute(start(), chair()).duration + 1.57).toBeLessThan(2.8);
  });

  it('returns from a partial lean and settles into the actual pre-lean pose', () => {
    const rest: Pose = { eye: [0.2, 0.82, -2.11], yaw: -0.18, pitch: -0.31 };
    const halfway = new RestTransition(window, rest, false).advance(0.375, false);
    const back = new RestTransition(halfway, window, true);
    expect(back.advance(0.01, false).eye[1]).toBeCloseTo(halfway.eye[1], 2);
    expect(back.advance(1.8, false)).toBe(window);
    expect(new RestTransition(window, rest, false).advance(0.01, true)).toBe(rest);
  });
});

describe('enamel and coffee', () => {
  it('keeps the mug clear of the sill and the animal when kneeling with hot coffee', () => {
    const flat = apartment();
    flat.cup = 'hand';
    flat.ring = 'sill';
    flat.sips = 4;
    for (const x of [-.78, -.17, .54]) {
      const pose = watchCat([x, 1.52, -2.03]);
      for (const tip of [0, .35, 1]) {
        const { mug } = carry(pose, flat, 1, tip, 0, 0, false);
        expect(mug[2]).toBeGreaterThan(-2.47);
        expect(mug[1]).toBeLessThan(pose.eye[1] - .083);
      }
      const { mug } = carry(pose, flat, 0, 0, 0, 0, false);
      expect(mug).toEqual([-.66, .573, -2.808]);
    }
  });

  it('grips before lifting and holds the liquid at the spout until the jet breaks', () => {
    const { grab, start, stop, seat, release } = coffeeTiming;
    expect(carafePose(0)).toBe(0);
    expect(carafePose(grab)).toBeCloseTo(0.13);
    expect(carafePose(seat)).toBeCloseTo(0.13);
    expect(carafePose(release)).toBe(0);
    const data = new Float32Array(4);
    for (let i = 0; i <= 20; i++) {
      const t = start + (stop - start) * i / 20;
      const pose = carafePose(t);
      expect(pose).toBeCloseTo(1);
      potInto(data, 0, pose, t, 1);
      const inlet = data[3]! + data[2]! * 0.084;
      expect(inlet).toBeGreaterThan(1.161);
      expect(inlet).toBeLessThan(1.163);
    }
  });

  it('accounts for a mug of coffee through the change in angle and tapered carafe walls', () => {
    const data = new Float32Array(4);
    const volume = (t: number) => {
      potInto(data, 0, carafePose(t), t, 1);
      const dy = (1.147 - 0.982) / 512;
      let total = 0;
      for (let i = 0; i < 512; i++) {
        const h = 0.982 + (i + 0.5) * dy;
        const r = Math.min(0.104 + 0.61 * (h - 0.982), 0.124 + 0.17 * (h - 1.053), 0.124 - 0.452 * (h - 1.053));
        const z = Math.max(-1, Math.min(1, (data[3]! - h) / (r * data[2]!)));
        total += dy * r * r * (Math.PI / 2 + Math.asin(z) + z * Math.sqrt(1 - z * z));
      }
      return total * 1000;
    };
    const original = volume(0);
    for (let i = 0; i < 10; i++) {
      expect(Math.abs(original - volume(i * coffeeTiming.start / 10))).toBeLessThan(0.024);
      const t = coffeeTiming.stop + i * (coffeeTiming.release - coffeeTiming.stop) / 9;
      expect(Math.abs(original - volume(t) - 0.532)).toBeLessThan(0.024);
    }
  });

  it('keeps the rim inside the room through each turn, even during a sip', () => {
    const flat = apartment();
    flat.cup = 'hand';
    for (const location of [window.eye, [2.71, 1.52, 2.75], [-3.78, 1.52, -1.43], [3.78, 1.52, 2.48]] as Vec[]) {
      const eye = collide(location);
      for (const tip of [0, 1]) for (let i = 0; i < 36; i++) {
        const { mug: [x, , z] } = carry({ eye, yaw: i * Math.PI / 18, pitch: -0.31 }, flat, 1, tip, 0, 0, false);
        expect(Math.abs(x)).toBeLessThan(3.94);
        expect(Math.abs(z)).toBeLessThan(2.94);
      }
    }
    expect(sipAngle(1, 1)).toBeGreaterThan(sipAngle(1, 4));
  });

  it.each([30, 60, 144])('excites and damps the liquid surface independently of arm lag at %i Hz', fps => {
    const liquid = new LiquidMotion(), motion: Vec = [0, 0, 0];
    liquid.advance(motion, [0, 1, 0], 0, 4, 0, true);
    let high = 0, low = 0;
    for (let i = 1; i <= 3 * fps; i++) {
      liquid.advance(motion, [Math.min(i / fps, 0.34), 1, 0], 0, 4, 1 / fps, true);
      high = Math.max(high, motion[0]);
      low = Math.min(low, motion[0]);
      expect(Math.abs(motion[0])).toBeLessThanOrEqual(0.35);
    }
    expect(low).toBeLessThan(-0.02);
    expect(high).toBeGreaterThan(0.02);
    expect(Math.abs(motion[0])).toBeLessThan(0.0001);
    liquid.advance(motion, [0, 1, 0], 0, 4, 0.1, false);
    expect(Math.hypot(...motion)).toBe(0);
  });
});

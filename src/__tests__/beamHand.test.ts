import { describe, expect, it } from 'vitest';
import { BeamHand } from '../world/beamHand';
import { aperture, throwCamera } from '../world/projector';
import { dot, sub, type Pose, type Vec } from '../world/space';
import { cameraBasis } from '../world/visibility';

const wall: Pose = { eye: [-1.598, 1.52, -.64], yaw: 2.7, pitch: -.072 };
const wrist = (hand: BeamHand): Vec => [hand.wrist[0], hand.wrist[1], hand.wrist[2]];

describe('shadow play in the projector light', () => {
  for (const hz of [24, 60, 144]) {
    it(`raises, flexes and withdraws independently at ${hz} Hz`, () => {
      const hand = new BeamHand();
      let frame = 0;
      const advance = (held: boolean, pinch: boolean) =>
        hand.advance(wall, ++frame / hz, 1 / hz, 1.6, false, true, true, held, pinch);
      for (let i = 0; i < hz / 2; i++) advance(true, false);
      expect(hand.raised).toBe(true);
      expect(hand.wrist[3]).toBe(1);
      expect(hand.gesture[0]).toBe(0);
      const cast = sub(wrist(hand), aperture);
      const axis = (i: number) => dot(cast, [throwCamera[i]!, throwCamera[i + 1]!, throwCamera[i + 2]!]);
      expect(axis(4)).toBeGreaterThan(1.9);
      expect(Math.max(Math.abs(axis(8)), Math.abs(axis(12)))).toBeLessThan(axis(4));
      for (let i = 0; i < hz / 2; i++) {
        const curl = hand.gesture[0];
        advance(true, true);
        expect(hand.gesture[0]).toBeGreaterThanOrEqual(curl);
        expect(hand.wrist[3]).toBe(1);
      }
      expect(hand.gesture[0]).toBe(1);
      for (let i = 0; i < hz / 2; i++) {
        const raised = hand.wrist[3];
        advance(false, false);
        expect(hand.wrist[3]).toBeLessThanOrEqual(raised);
      }
      expect(hand.raised).toBe(false);
      expect(hand.wrist[3]).toBe(0);
    });
  }

  it('lets a second touch look around and keeps a partial curl under the first finger', () => {
    const hand = new BeamHand();
    hand.touch = .5;
    hand.advance(wall, 1, .016, .462, true, true, true, false, false);
    expect(hand.gesture[0]).toBe(.5);
    const start = wrist(hand);
    hand.advance({ ...wall, yaw: wall.yaw + .28 }, 1.2, .016, .462, true, true, true, false, false);
    expect(hand.gesture[0]).toBe(.5);
    expect(Math.hypot(...sub(start, wrist(hand)))).toBeGreaterThan(.1);
    hand.advance(wall, 1.3, .016, .462, false, false, true, false, false);
    expect(hand.wrist[3]).toBe(0);
    expect(hand.touch).toBeUndefined();
    expect(hand.available).toBe(false);
    hand.advance(wall, 1.4, .016, .462, true, true, true, false, false);
    expect(hand.available).toBe(true);
    expect(hand.raised).toBe(false);
  });

  it('cancels on loss of power and never arms inside furniture or against the glass', () => {
    const hand = new BeamHand();
    hand.advance(wall, 1, .016, 1.6, true, true, true, true, true);
    hand.advance(wall, 2, .016, 1.6, true, true, false, true, true);
    expect(hand.available).toBe(false);
    expect(hand.raised).toBe(false);
    expect(hand.wrist[3]).toBe(0);
    for (const pose of [
      { eye: [-.21, 1.52, -2.62], yaw: .042, pitch: -.16 },
      { eye: [2.814, 1.52, 2.73], yaw: 3.14, pitch: -.095 },
      { eye: [-3.72, 1.52, -1.7], yaw: -1.54, pitch: .039 },
      { ...wall, pitch: -1.113 },
      { ...wall, pitch: 1.12 },
    ] as Pose[]) {
      hand.advance(pose, 2.2, .016, 1.6, false, true, true, true, true);
      expect(hand.available).toBe(false);
      expect(hand.wrist[3]).toBe(0);
    }
  });

  it('keeps the wrist and an open hand in frame at the field-of-view limits', () => {
    const look: Vec = [0, 0, 0], right: Vec = [0, 0, 0], up: Vec = [0, 0, 0];
    cameraBasis(wall, look, right, up);
    for (const aspect of [390 / 844, 1, 16 / 10, 21 / 9]) for (const degrees of [44, 60, 82]) {
      const hand = new BeamHand();
      hand.advance(wall, 7, .016, aspect, true, true, true, true, false, degrees);
      const d = sub(wrist(hand), wall.eye);
      const height = dot(d, look) * Math.tan(degrees * Math.PI / 360);
      expect(hand.wrist[3]).toBe(1);
      expect(Math.abs(dot(d, right)) + .052).toBeLessThan(height * aspect);
      expect(dot(d, up) + .184).toBeLessThan(height);
    }
  });
});

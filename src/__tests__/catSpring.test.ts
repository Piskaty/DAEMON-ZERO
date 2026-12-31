import { describe, expect, it } from 'vitest';
import { CatAttention, catPoseInto } from '../world/catMotion';
import { WhiskerMotion } from '../world/catSpring';
import { frameFloats, offset, Storm } from '../world/frameUniforms';
import { watchCat } from '../world/sillCamera';

function turn(fps: number) {
  const motion = new WhiskerMotion(), data = new Float32Array(frameFloats);
  const frames: number[][] = [];
  for (let frame = 0; frame <= .6 * fps; frame++) {
    const t = frame / fps;
    const rise = Math.min(t * 5, 1);
    motion.write(data, t, .6 * rise, -.24 * rise, .12 * rise, rise);
    if (frame % (fps / 30) === 0)
      frames.push(Array.from(data.slice(offset.catWhisker, offset.catWhisker + 4)));
  }
  return frames;
}

describe('whisker recoil', () => {
  it('lags the turn, crosses the new resting point and settles on the same path at 30, 60 and 120 Hz', () => {
    const samples = turn(30);
    expect(samples[1]![0]).toBeLessThan(-.035);
    expect(samples[1]![1]).toBeGreaterThan(.014);
    expect(samples[7]![0]).toBeGreaterThan(.01);
    expect(samples[8]![3]).toBeGreaterThan(0);
    expect(samples.at(-1)!.every(n => Math.abs(n) < .0001)).toBe(true);
    for (const fps of [60, 120]) {
      const expected = samples.flat(), observed = turn(fps).flat();
      expect(observed.length).toBe(expected.length);
      expect(Math.max(...observed.map((v, i) => Math.abs(v - expected[i]!)))).toBeLessThan(1e-6);
    }
  });

  it('does not inject an impulse when paused, seeking or snapping to a different shot', () => {
    const motion = new WhiskerMotion(), data = new Float32Array(frameFloats);
    const frame = (time: number, x: number) => {
      motion.write(data, time, x, x, -x, x);
      return Array.from(data.slice(offset.catWhisker, offset.catWhisker + 4));
    };
    const zero = [0, 0, 0, 0];
    expect(frame(1, .34)).toEqual(zero);
    const moving = frame(1.027, .49);
    expect(moving).not.toEqual(zero);
    expect(frame(1.027, .49)).toEqual(moving);
    expect(frame(1.04, -.69)).toEqual(zero);
    expect(frame(.69, .1)).toEqual(zero);
    expect(frame(9, .23)).toEqual(zero);
  });

  it('feeds the actual greeting into the rig and clears the response when reduced motion takes over', () => {
    const state = new CatAttention();
    const data = new Float32Array(frameFloats);
    const pose = watchCat([-.59, 1.53, -1.88]);
    const storm = new Storm();
    storm.strike = 30;
    function frame(t: number, calm: boolean) {
      const visitor = state.advance(t, pose, storm, 1, calm);
      catPoseInto(data, t, 9.6, 10, 1, calm, visitor);
      return Math.hypot(...data.subarray(offset.catWhisker, offset.catWhisker + 4));
    }
    const response = Array.from({ length: 111 }, (_, i) => frame(i / 60, false));
    expect(Math.max(...response)).toBeGreaterThan(.007);
    expect(Math.max(...response)).toBeLessThan(.2);
    expect(frame(111 / 60, true)).toEqual(0);
    expect(frame(112 / 60, false)).toEqual(0);
  });
});

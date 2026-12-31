import { describe, expect, it } from 'vitest';
import { CatAttention, catPoseInto } from '../world/catMotion';
import { frameFloats, offset, Storm } from '../world/frameUniforms';
import { watchCat } from '../world/sillCamera';
import { start, type Pose } from '../world/space';
import { trains } from '../world/state';

const watch = watchCat([-.17, 1.53, -1.88]);
const away = { ...watch, yaw: Math.PI };
function fixture() {
  const attention = new CatAttention();
  const data = new Float32Array(frameFloats);
  const storm = new Storm();
  storm.strike = 30;
  const frame = (time: number, pose: Pose = watch, light = 1, calm = false, rail = 10) => {
    const visitor = attention.advance(time, pose, storm, light, calm);
    catPoseInto(data, time, rail, trains(rail), 1, calm, visitor);
    expect(data.every(Number.isFinite)).toBe(true);
    const i = offset.catPose, j = offset.catTurn, a = offset.catAim;
    return {
      lift: data[i + 1]!, lids: data[i + 2]!, flick: data[i + 3]!,
      yaw: data[j + 1]!, pitch: data[j + 3]!, left: data[a]!, right: data[a + 1]!,
      shoulder: Math.atan2(data[offset.catRig + 3]!, data[offset.catRig + 2]!),
      purr: attention.purr,
      near: data[offset.catMuscle]!, far: data[offset.catMuscle + 1]!,
      adaptation: data[offset.catMuscle + 3]!,
    };
  };
  return { attention, storm, frame };
}

describe('the cat at the window', () => {
  it('recognises returning visitors once, stays quiet on first approach and guards against repeated calls', () => {
    const { attention, storm } = fixture();
    const data = new Float32Array(frameFloats);
    const calls: number[] = [];
    let throat = 0;
    for (let frame = 0; frame < 430; frame++) {
      const time = frame / 10;
      const atSill = time % 6 < 3;
      const visitor = attention.advance(time, atSill ? watch : away, storm, 1, false, undefined, time >= 1 ? 2 : 0);
      catPoseInto(data, time, 9.6, 32, 1, false, visitor);
      if (attention.chirp) {
        calls.push(time);
        expect(attention.voice[1]).toBeGreaterThan(.64);
        expect(attention.voice[2]).toBeLessThan(-2.51);
      }
      if (time > 7 && time < 8) throat = Math.max(throat, data[offset.catMuscle + 2]!);
    }
    expect(calls).toEqual([7.3, 37.3]);
    expect(throat).toBeGreaterThan(.7);
    attention.advance(44, watch, storm, 1, true, undefined, 2);
    expect(attention.chirp).toBe(false);
  });

  it('orients its ears and eyes first, slow blinks once in greeting and settles', () => {
    const { frame } = fixture();
    const rest = frame(0);
    const track = Array.from({ length: 83 }, (_, j) => frame(j / 10));
    expect(track[3]).toEqual(rest);
    expect(track[6]!.left).toBeGreaterThan(rest.left);
    expect(track[6]!.lift).toBe(0);
    expect(track[8]!.lids).toBeGreaterThan(.5);
    expect(track[8]!.lift).toBeLessThan(.1);
    expect(track[18]!.lift).toBeGreaterThan(.7);
    expect(track[18]!.pitch).toBeLessThan(0);
    expect(track[24]!.lids).toBe(0);
    expect(track[24]!.lift).toBeLessThan(track[18]!.lift);
    expect(track[24]!.purr).toBe(true);
    expect(track.filter(f => f.purr)).toHaveLength(1);
    expect(track[32]!.lids).toBeGreaterThan(.8);
    expect(track.some(f => f.near > .8 && f.far < -.4)).toBe(true);
    expect(track.some(f => f.far > .8 && f.near < -.4)).toBe(true);
    expect(track.every(f => Math.min(f.near, f.far) <= 0)).toBe(true);
    expect(track[82]).toEqual(rest);
  });

  it('lifts the head before the shoulders and settles them after looking away', () => {
    const { frame } = fixture();
    const track = Array.from({ length: 81 }, (_, j) => frame(j / 10));
    const rising = track[11]!, upright = track[18]!, falling = track[67]!;
    expect(rising.lift).toBeGreaterThan(0);
    expect(rising.shoulder / rising.lift).toBeLessThan(upright.shoulder / upright.lift);
    expect(falling.shoulder / falling.lift).toBeGreaterThan(upright.shoulder / upright.lift);
    expect(track[80]!.shoulder).toBe(0);
  });

  it('meets either approach, ignores a passing glance, and rearms after the visitor leaves', () => {
    for (const x of [-.61, .24]) {
      const { frame } = fixture();
      const pose = watchCat([x, 1.53, -1.88]);
      for (let j = 0; j < 20; j++) frame(j / 10, pose);
      expect(Math.sign(frame(2, pose).yaw)).toBe(-Math.sign(x));
      for (let j = 21; j < 50; j++) expect(frame(j / 10, away).purr).toBe(false);
      for (let j = 50; j < 74; j++) frame(j / 10, pose);
      expect(frame(7.4, pose).purr).toBe(true);
      // Holding a paused frame cannot retrigger the sound.
      expect(frame(7.4, pose).purr).toBe(false);
      expect(frame(.1, pose).lift).toBe(0);
    }
  });

  it('distinguishes left and right steps and the flash from its later thunder', () => {
    const { frame, attention, storm } = fixture();
    const room = start();
    const rest = frame(0, room);
    attention.footfall(0, [-.8, 1.5, -2.35]);
    const left = frame(.14, room);
    expect(left.left - rest.left).toBeGreaterThan(left.right - rest.right);
    attention.footfall(.2, [.8, 1.5, -2.35]);
    const right = frame(.34, room);
    expect(right.left - rest.left).toBeLessThan(right.right - rest.right);
    storm.strike = .75;
    storm.intensity = 1;
    storm.distance = 514.5;
    const track = Array.from({ length: 25 }, (_, j) => frame(.4 + j / 10, room, 1, false, 3.2));
    expect(track[5]!.lids).toBeLessThan(.3);
    expect(track[9]!.lids).toBeGreaterThan(.9);
    expect(track[20]!.left).toBeGreaterThan(track[9]!.left);
    expect(track[20]!.lids).toBe(track[9]!.lids);
  });

  it.each([-1, 1])('locates a close click on side %i by ear, then eye, then head', side => {
    const { frame, attention } = fixture();
    const room = start();
    const rest = frame(0, room);
    attention.sound.hear(0, [side * .42, .94, -2.37], 1);
    expect(frame(.02, room)).toEqual(rest);
    const ear = frame(.1, room);
    expect(side * ((ear.right - rest.right) - (ear.left - rest.left))).toBeGreaterThan(.15);
    expect(ear.lids).toBe(0);
    expect(ear.lift).toBe(0);
    const glance = frame(.16, room);
    expect(glance.lids).toBeGreaterThan(.65);
    expect(glance.lift).toBeLessThan(.01);
    for (let i = 11; i < 40; i++) frame(i / 60, room);
    const head = frame(.68, room);
    expect(head.lift).toBeGreaterThan(.55);
    expect(head.pitch).toBeLessThan(0);
    expect(Math.sign(head.yaw)).toBe(-side);
    expect(head.purr).toBe(false);
    expect(frame(.68, room)).toEqual(head);
    for (let i = 7; i < 23; i++) frame(i / 10, room);
    expect(frame(2.3, room)).toEqual(rest);
    attention.sound.hear(2.3, [0, 1.2, 1.3], 1);
    expect(frame(2.47, room)).toEqual(rest);
  });

  it('lets a nearby sound interrupt a glance, but never startle on a cut or with reduced motion', () => {
    const { frame, attention } = fixture();
    const room = start(), rest = frame(0, room);
    attention.sound.hear(.41, [-.66, .584, -2.807], .93);
    expect(frame(.24, room)).toEqual(rest);
    expect(frame(.43, room)).toEqual(rest);
    const turned = Array.from({ length: 10 }, (_, n) => frame(.47 + n * .07, room));
    const yaw = turned.at(-1)!.yaw;
    attention.sound.hear(1.11, [.9, 1.5, -2.7], .86);
    expect(Math.abs(frame(1.12, room).yaw - yaw)).toBeLessThan(.2);
    expect(frame(1.25, room, 1, true)).toEqual(rest);
    expect(frame(1.37, room)).toEqual(rest);
    attention.sound.hear(1.37, [0, .87, -2.23], 1);
    expect(frame(4.44, room)).toEqual(rest);
  });

  it('adapts to a sudden lamp change, resets on cuts, and suppresses gestures with reduced motion', () => {
    const { frame, attention } = fixture();
    const room = start();
    const dark = frame(0, room, 0, false, 3.2);
    const switched = frame(.05, room, 1, false, 3.2);
    expect(switched.lids).toBeLessThan(dark.lids);
    expect(switched.adaptation).toBeLessThan(-.5);
    for (let j = 1; j < 25; j++) frame(.05 + j / 10, watch);
    const still = frame(2.46, watch, 1, true, 16);
    attention.footfall(2.46, watch.eye);
    expect(frame(2.59, watch, 1, true, 3.2)).toEqual(still);
    expect(still).toMatchObject({ lift: 0, lids: 0, flick: 0, purr: false, near: 0, far: 0 });
    expect(frame(2.68).lift).toBe(0);
    expect(frame(41).lift).toBe(0);
  });
});

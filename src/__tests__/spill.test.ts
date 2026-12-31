import { describe, expect, it } from 'vitest';
import { carry, CarryMotion, LiquidMotion } from '../world/carry';
import { frameFloats, offset } from '../world/frameUniforms';
import { Atlas, Fx, Mesh, stride } from '../world/mesh';
import { WalkMotion } from '../world/motion';
import { visibleServings } from '../world/reach';
import { desk, type Pose, type Vec } from '../world/space';
import { flight, landing, SpillMotion } from '../world/spill';
import { spillMesh } from '../world/spillShader';
import { apartment, normalizeFlat } from '../world/state';

function stop(fps: number, hurry = true, sips = 4, still = false) {
  const s = apartment(), motion = new WalkMotion(), carryMotion = new CarryMotion();
  const liquid = new LiquidMotion(), spill = new SpillMotion();
  s.cup = 'hand';
  s.sips = sips;
  s.poured = 0;
  const events: { name: string; at: Vec; time: number }[] = [];
  const sound = (name: string, at: Vec) => { events.push({ name, at, time: s.time }); };
  const dt = 1 / fps;
  let pose: Pose = { eye: [-.31, 1.52, 1.386], yaw: 0, pitch: -.74 };
  let transfers = 0;
  for (let i = 0; i < fps * 2.8; i++) {
    s.time = i * dt;
    const from = pose;
    const forward = Number(s.time > .25 && s.time < .96);
    pose = motion.advance(from, { forward, turn: 0, tilt: 0, strafe: 0, hurry }, dt, true, still, () => {});
    const inertia = carryMotion.advance(from, pose, dt, !still);
    const { mug, turn, lag } = carry(pose, s, 1, 0, 0, 0, still, inertia);
    liquid.advance(lag, mug, turn, visibleServings(s, 0), dt, !still);
    const speed = Math.hypot(pose.eye[0] - from.eye[0], pose.eye[2] - from.eye[2]) / dt;
    transfers += Number(spill.advance(s, liquid, mug, speed, !still, sound));
  }
  return { s, events, transfers, spill };
}

describe('carried coffee and wet surfaces', () => {
  it.each([8, 24, 30, 60, 120, 144])('conserves a single overflow and sounds its first impact at %i Hz', fps => {
    const { s, events, transfers } = stop(fps);
    expect(transfers).toBe(1);
    const mark = s.spill!;
    const hit = events.filter(e => e.name === 'spill');
    expect(hit).toHaveLength(1);
    expect(hit[0]!.at).toEqual(mark.to);
    const arrived = mark.at + flight(mark.from[1] - mark.to[1], mark.ml);
    expect(hit[0]!.time).toBeGreaterThanOrEqual(arrived);
    expect(hit[0]!.time - arrived).toBeLessThan(1 / fps + 1e-7);
    expect(mark.at).toBeGreaterThan(.93);
    expect(mark.at).toBeLessThan(1.19);
    expect(mark.to[2]).toBeLessThan(mark.from[2]);
    expect(mark.to[1]).toBeCloseTo(.001);
    expect(visibleServings(s, 0) * 133 + mark.ml).toBeCloseTo(532, 5);
    expect(events.filter(e => e.name === 'slosh').length).toBeGreaterThan(0);
    expect(events.length).toBeLessThan(5);
  });

  it('does not punish a normal walk, a partly filled cup, or reduced motion', () => {
    for (const test of [stop(60, false), stop(60, true, 3), stop(60, true, 4, true)]) {
      expect(test.s.spill).toBeNull();
      expect(test.transfers).toBe(0);
      expect(test.events.some(e => e.name === 'spill')).toBe(false);
    }
  });

  it('hits a raised receiver first and rejects a trajectory into the bed or through the wall', () => {
    expect(landing([-3.381, 1.16, .402], -.61, 0, 6)?.[1]).toBe(.943);
    expect(landing(desk(-.64, 1.17, .245), 0, .39, 7)?.[1]).toBe(.803);
    expect(landing([-.812, 1.01, -2.63], 0, -.566, 4)?.[1]).toBe(.573);
    expect(landing([2.62, 1.01, 2.12], .055, .389, 8)?.[1]).toBe(.021);
    expect(landing([-.83, 1.15, 2.41], -2.38, 0, 8)).toBeUndefined();
    expect(landing([2.62, 1.01, 2.12], 0, 2.5, 5)).toBeUndefined();
  });

  it('round-trips the mark without playing a historical clink and rejects malformed coordinates', () => {
    const { s } = stop(60);
    const saved = normalizeFlat(JSON.parse(JSON.stringify(s)));
    const effect = new SpillMotion();
    expect(saved.spill).toEqual(s.spill);
    expect(saved.spill).not.toBe(s.spill);
    const frame = new Float32Array(frameFloats);
    effect.write(frame, saved);
    expect(frame[offset.spillEnd + 3]).toBeCloseTo(s.spill!.ml);
    effect.advance(saved, new LiquidMotion(), [0, 0, 0], 0, false, () => { throw Error('repeated impact'); });
    saved.time += 280;
    effect.write(frame, saved);
    expect(frame[offset.spillEnd + 3]).toBe(0);
    expect(normalizeFlat({}).spill).toBeNull();
    expect(normalizeFlat({ ...saved, spill: { ...s.spill, from: [0, 1, NaN] } }).spill).toBeNull();
    expect(normalizeFlat({ ...saved, spill: { ...s.spill, to: [0, 9, 2] } }).spill).toBeNull();
  });

  it('pairs each airborne drop with its footprint without another draw batch', () => {
    const b = new Mesh(new Atlas(false));
    spillMesh(b);
    const ids = (fx: Fx) => {
      const out = new Set<number>();
      for (let i = 0; i < b.data.length; i += stride) if (b.data[i + 12] === fx) out.add(b.data[i + 6]!);
      return out;
    };
    expect(b.data.every(Number.isFinite)).toBe(true);
    expect(b.data.length / (stride * 4)).toBeLessThan(750);
    expect(ids(Fx.Spill).size).toBe(12);
    expect(ids(Fx.Splash)).toEqual(ids(Fx.Spill));
    expect(b.joint).toBeUndefined();
  });
});

import { describe, expect, it } from 'vitest';
import { CatAttention, catPoseInto } from '../world/catMotion';
import { CatTouch } from '../world/catTouch';
import { frameFloats, offset, Storm } from '../world/frameUniforms';
import { Presence } from '../world/presence';
import { watchCat } from '../world/sillCamera';
import { dot, start, sub, type Pose, type Vec } from '../world/space';
import { normalizeFlat } from '../world/state';
import { StillSamples } from '../world/temporal';
import { cameraBasis } from '../world/visibility';

describe('physical presence', () => {
  it.each([30, 60, 144])('keeps quiet balance small and breathing distinct at %i Hz', fps => {
    const body = new Presence(), p = start();
    let distance = 0, peak = 0, breaths = 0, last = p;
    for (let i = 0; i < fps * 60; i++) {
      const current = body.advance(p, 1 / fps, 'stand', false);
      distance += Math.hypot(...sub(current.eye, last.eye));
      peak = Math.max(peak, Math.hypot(...sub(current.eye, p.eye)));
      if (body.inhale) breaths++;
      last = current;
    }
    expect(distance / 60).toBeGreaterThan(.0016);
    expect(distance / 60).toBeLessThan(.0055);
    expect(peak).toBeLessThan(.0048);
    expect(breaths).toBeGreaterThanOrEqual(12);
    expect(breaths).toBeLessThanOrEqual(14);
    expect(body.advance(p, 1 / fps, 'rest', true)).toBe(p);
    expect(body.advance(p, 1 / fps, 'steady', false)).toBe(p);
    expect(body.advance(p, 0, 'stand', false)).toBe(p);
    expect(p).toEqual(start());
  });

  it('absorbs acceleration and recovers after braking without changing the walking path', () => {
    const body = new Presence(), p = start();
    body.advance(p, 1 / 60, 'stand', false);
    const moving: Pose = { ...p, eye: [p.eye[0], p.eye[1], p.eye[2] - .04] };
    const accel = body.advance(moving, 1 / 60, 'stand', false);
    expect(accel.eye[2]).toBeGreaterThan(moving.eye[2]);
    for (let i = 0; i < 13; i++) body.advance(moving, 1 / 60, 'stand', false);
    expect(Math.hypot(...sub(body.advance(moving, 1 / 60, 'stand', false).eye, moving.eye))).toBeLessThan(.005);
  });

  it('reprojects a stationary point during quiet sway but rejects even tiny deliberate input', () => {
    const base = start(), still = new StillSamples(), target: Vec = [1.32, 1.17, -1.32];
    const displaced: Pose = {
      eye: [base.eye[0] + .0013, base.eye[1] - .0003, base.eye[2] + .0004],
      yaw: base.yaw + .00037, pitch: base.pitch - .00061,
    };
    const project = (p: Pose) => {
      const look: Vec = [0, 0, 0], right: Vec = [0, 0, 0], up: Vec = [0, 0, 0];
      cameraBasis(p, look, right, up);
      const q = sub(target, p.eye), z = dot(look, q);
      return [dot(right, q) * 1.65 * 9 / 16 / z, dot(up, q) * 1.65 / z, 1, 1 / z];
    };
    still.advance(true, base, 1920, 1080, 1.65, 0, base);
    still.advance(true, displaced, 1920, 1080, 1.65, 1 / 60, base);
    expect(still.count).toBe(1);
    const to = project(base), current = project(displaced);
    const q = (i: number) => current.reduce((sum, v, j) => sum + v * still.reprojection[j * 4 + i]!, 0);
    expect(q(0) / q(2)).toBeCloseTo(to[0]!, 6);
    expect(q(1) / q(2)).toBeCloseTo(to[1]!, 6);
    still.advance(true, displaced, 1920, 1080, 1.65, 2 / 60, { ...base, pitch: base.pitch + 1e-6 });
    expect(still.count).toBe(0);
  });
});

describe('the offered hand', () => {
  it.each([15, 60, 144])('links brush, head pressure and the first contact once per pass at %i Hz', fps => {
    const pet = new CatTouch(), data = new Float32Array(frameFloats);
    const attention = new CatAttention(), storm = new Storm(), eye = watchCat([-.17, 1.52, -1.89]);
    const ages: number[] = [];
    let peak = 0, previous = 0, memories = 0;
    expect(pet.begin(0, 0, false)).toBe(true);
    for (let i = 0; i < fps * 5; i++) {
      const t = i / fps;
      pet.advance(t, true, false);
      if (pet.brush) ages.push(t);
      if (pet.remember) memories++;
      const visitor = attention.advance(t, eye, storm, 1, false);
      catPoseInto(data, t, 8, 0, 1, false, visitor, pet);
      const weight = data[offset.catTouch + 1]!;
      if (weight > .9) {
        expect(data[offset.catPose + 2]).toBeLessThan(.04);
        expect(data[offset.catPose + 1]).toBeGreaterThan(.83);
        expect(pet.extend).toBe(1);
      }
      peak = Math.max(peak, weight);
      expect(Math.abs(pet.extend - previous)).toBeLessThan(3 / fps + .024);
      previous = pet.extend;
    }
    expect(peak).toBeGreaterThan(.98);
    expect(ages).toHaveLength(2);
    expect(memories).toBe(1);
    expect(pet.active).toBe(false);
    expect(data[offset.catTouch + 3]).toBe(0);
  });

  it('remembers a greeting, allows withdrawal, and accepts a still response with reduced motion', () => {
    const pet = new CatTouch();
    const trust = normalizeFlat({ catTrust: 15 }).catTrust;
    expect(trust).toBe(3);
    expect(normalizeFlat({}).catTrust).toBe(0);
    pet.begin(1, trust, false);
    pet.advance(1.69, true, false);
    expect(pet.remember).toBe(true);
    expect(pet.begin(1.72, trust, false)).toBe(false);
    pet.advance(1.91, false, false);
    pet.advance(2.31, false, false);
    expect(pet.active).toBe(false);
    pet.begin(4, trust, true);
    pet.advance(4.01, true, true);
    expect(pet.remember).toBe(true);
    expect(pet.extend).toBe(0);
    pet.advance(4.02, true, true);
    expect(pet.remember).toBe(false);
  });

  it('extends the exchange without restarting, alternating a long pass with shorter rubs', () => {
    const pet = new CatTouch(), brushes: number[] = [];
    let memories = 0;
    pet.begin(0, 0, false);
    for (let i = 1; i < 540; i++) {
      if (i % 7 === 0 && i < 160) expect(pet.begin(i / 60, 0, false)).toBe(false);
      pet.advance(i / 60, true, false);
      if (pet.brush) brushes.push(i / 60);
      if (pet.remember) memories++;
      expect(pet.curl).toBeGreaterThanOrEqual(0);
      expect(pet.curl).toBeLessThan(1);
    }
    expect(brushes).toHaveLength(5);
    expect(brushes[2]! - brushes[1]!).toBeGreaterThan(brushes[3]! - brushes[2]! + .18);
    expect(memories).toBe(1);
    expect(pet.active).toBe(false);
  });
});

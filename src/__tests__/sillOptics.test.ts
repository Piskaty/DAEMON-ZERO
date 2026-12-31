import { describe, expect, it } from 'vitest';
import { SillLean, watchCat, catFocus } from '../world/sillCamera';
import { catBed } from '../world/catMotion';
import { invitation } from '../world/catPaw';
import { lampOptics } from '../world/softShadows';
import { sillCasters, sillReflection, sillTile } from '../world/surfaces';
import { catBox, seesSector, WindowProjection, windowRectsInto } from '../world/visibility';
import { Fx } from '../world/mesh';
import { quadrantX, quadrantY, patchArea } from '../world/panelLight';
import { add, dot, pick, sub, tubeSize, type Vec } from '../world/space';
import { targets } from '../world/walk';
import { locations } from '../world/state';

describe('the sill camera', () => {
  const aim = (eye: Vec, point: Vec) => {
    const [x, y, z] = sub(point, eye);
    return pick({ eye, yaw: Math.atan2(x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) }, targets);
  };
  it('lets the player watch from either side without stealing the mug or window hit', () => {
    for (const x of [-.61, -.24, .24]) {
      const eye: Vec = [x, 1.53, -1.88];
      expect(aim(eye, [-.19, .681, -2.694])).toBe('cat');
      expect(aim(eye, [-.075, .819, -2.694])).toBe('cat');
      expect(aim(eye, [x, 1.54, -3])).toBe('window');
      const pose = watchCat(eye);
      expect(Math.sign(pose.yaw)).toBe(Math.sign(catBed[0] + .04 - x));
      expect(pose.eye[2]).toBeGreaterThan(-2.39);
      expect(pick(pose, targets)).toBe('cat');
      const portrait = watchCat(eye, 390 / 844);
      expect(pick(portrait, targets)).toBe('cat');
      expect(portrait.eye[2]).toBeGreaterThan(-2.39);
      const frame = new WindowProjection();
      windowRectsInto(frame, portrait, 390 / 844, 1.65);
      const finger = sub(add(catBed, invitation), portrait.eye);
      const u = dot(finger, frame.right) * 1.65 / (dot(finger, frame.look) * (390 / 844));
      expect(Math.abs(u)).toBeLessThan(.82);
      const p = new WindowProjection();
      windowRectsInto(p, pose, 1.72, 1.54);
      expect(seesSector(catBox, p, pose.eye, 1.72, 1.54)).toBe(true);
      for (const lift of [0, .45, 1]) expect(catFocus(pose.eye, p.look, lift)).toBeGreaterThan(1.45);
      expect(catFocus(pose.eye, [0, 0, 1], 0)).toBe(0);
    }
    expect(aim([-.66, 1.56, -1.91], locations.sill)).toBe('sill');
    expect(catFocus([0, 1.5, 0], [0, 0, -1], 0)).toBe(0);
  });

  it('holds a clear route to the muzzle and leaves the cat interactive throughout a lean', () => {
    for (const aspect of [390 / 844, 1, 16 / 9]) for (const x of [-.92, -.17, .61]) {
      let pose = watchCat([x, 1.53, -1.88], aspect);
      const lean = new SillLean(pose, aspect);
      const finger = add(catBed, invitation);
      let misses = 0, nearest = Infinity, approach = Infinity;
      for (const [forward, shift] of [[1, 0], [0, -1], [0, 1], [-1, 0]] as const) {
        for (let frame = 0; frame < 135; frame++) {
          const prior = pose;
          pose = lean.advance(prior, forward, shift, 1 / 60, false);
          if (pick(pose, targets) !== 'cat') misses++;
          expect(Math.hypot(...sub(prior.eye, pose.eye))).toBeLessThan(.011);
          nearest = Math.min(nearest, Math.hypot(...sub(finger, pose.eye)));
          approach = Math.min(approach, Math.hypot(...sub([-.074,.761,-2.678], pose.eye)));
        }
      }
      expect(misses).toBe(0);
      expect(nearest).toBeGreaterThan(.1);
      expect(approach).toBeGreaterThan(.20);
      expect(approach).toBeLessThan(.33);
    }
  });

  it('returns to the original distance without consuming free look or adding motion at rest', () => {
    for (const reduced of [true, false]) for (const fps of [30, 60, 120]) {
      const start = watchCat([-.14, 1.53, -1.88]);
      const lean = new SillLean(start, 1);
      let pose = { ...start, yaw: start.yaw - .21, pitch: start.pitch + .1 };
      for (const direction of [1, -1]) {
        for (let i = 0; i < fps * 2; i++) pose = lean.advance(pose, direction, 0, 1 / fps, reduced);
        expect(lean.advance(pose, 0, 0, 1 / fps, reduced)).toBe(pose);
      }
      expect(pose.yaw).toBeCloseTo(start.yaw - .21, 8);
      expect(pose.pitch).toBeCloseTo(start.pitch + .1, 8);
      pose.eye.forEach((v, i) => expect(v).toBeCloseTo(start.eye[i]!, 8));
    }
  });

  it('keeps the offered fingertip in frame at full lean and restores the chosen viewpoint', () => {
    const contact = add(catBed, invitation);
    for (const aspect of [390 / 844, .64, .81, 1, 1.6]) for (const x of [-.98, -.13, .72]) {
      let pose = watchCat([x, 1.52, -1.92], aspect);
      const lean = new SillLean(pose, aspect);
      for (let frame = 0; frame < 110; frame++) pose = lean.advance(pose, 1, 0, 1 / 60, false);
      const start = pose;
      expect(lean.advance(pose, 0, 0, 1 / 60, true, 1, 1)).toBe(pose);
      for (let frame = 0; frame < 60; frame++) pose = lean.advance(pose, 0, 0, 1 / 60, false, 1, 1);
      const p = windowRectsInto(new WindowProjection(), pose, 1.732, aspect);
      const to = sub(contact, pose.eye);
      const scale = 1.732 / dot(to, p.look);
      expect(Math.abs(dot(to, p.right) * scale / aspect)).toBeLessThan(.88);
      expect(Math.abs(dot(to, p.up) * scale)).toBeLessThan(.61);
      for (let frame = 0; frame < 60; frame++) pose = lean.advance(pose, 0, 0, 1 / 60, false);
      expect(Math.hypot(...sub(start.eye, pose.eye))).toBeLessThan(.0001);
      expect(pose.yaw).toBeCloseTo(start.yaw, 5);
      expect(pose.pitch).toBeCloseTo(start.pitch, 5);
    }
  });

  it('reflects the moving coat and reaching hand once without resubmitting every guard hair', () => {
    const effects = [Fx.Blind, Fx.CatTail, Fx.CatHead, Fx.CatPaw, Fx.WindowHand, Fx.WindowCuff, Fx.Cup];
    const vertices = new ArrayBuffer(effects.length * 4 * 28);
    const bytes = new Uint8Array(vertices);
    const indices = new Uint32Array(effects.length * 6);
    effects.forEach((effect, i) => {
      const v = 4 * i;
      bytes[v * 28 + 27] = effect;
      indices.set([v, v + 1, v + 2, v, v + 2, v + (i === 2 ? 2 : 3)], i * 6);
    });
    expect([...sillReflection(vertices, indices)]).toEqual([
      ...indices.slice(6, 12), ...indices.slice(18, 36),
    ]);
  });

  it('retains the entire silhouette in the updated portion of the shadow map', () => {
    const [u, v, w, h] = sillTile;
    for (const a of [0, 3]) for (const b of [1, 4]) for (const c of [2, 5]) {
      const travel = catBox[c]! + 3.012;
      const x = .5 + (catBox[a]! + .425 * travel) * .1125;
      const y = .5 + (catBox[b]! + .514 * travel - 1.68) * .284;
      expect(x).toBeGreaterThan(u);
      expect(y).toBeGreaterThan(v);
      expect(x).toBeLessThan(u + w);
      expect(y).toBeLessThan(v + h);
    }
    const vertices = new ArrayBuffer(16 * 28);
    const floats = new Float32Array(vertices);
    const bytes = new Uint8Array(vertices);
    const indices = new Uint32Array(24);
    for (let i = 0; i < 16; i++) {
      const vertex = i * 7;
      floats[vertex] = i < 4 ? -.173 : 3.9;
      floats[vertex + 1] = .57;
      floats[vertex + 2] = -2.706;
      bytes[i * 28 + 27] = i < 8 ? Fx.None : i < 12 ? Fx.Blind : Fx.CatEar;
      if (i % 4 === 0) indices.set([i, i + 1, i + 2, i, i + 2, i + 3], i * 1.5);
    }
    const casters = sillCasters({ indices, vertices, interior: indices.length, roomSplit: indices.length,
      sectors: { leftSolid: 0, rightSolid: 24, leftSheet: 24, rightSheet: 24 } });
    expect([...casters]).toEqual([...indices.slice(0, 6), ...indices.slice(12)]);
  });
});

describe('emitting surfaces', () => {
  it('projects physical penumbra width in the non-linear depth map', () => {
    const { nearTerm, offset, radius, scale } = lampOptics;
    const store = (distance: number) => offset - nearTerm / distance;
    for (const receiver of [.23, .576, 1.376]) for (const fraction of [.94, .72, .49]) {
      const blocker = receiver * fraction;
      const penumbra = scale * radius / nearTerm * (store(receiver) - store(blocker));
      const physical = radius * (receiver - blocker) / blocker;
      expect(penumbra * receiver / scale).toBeCloseTo(physical, 8);
    }
  });

  it('covers the active CRT exactly and favours the nearer phosphor patch', () => {
    expect(quadrantX * 4).toBe(tubeSize.width);
    expect(quadrantY * 4).toBe(tubeSize.height);
    expect(4 * patchArea).toBeCloseTo(tubeSize.width * tubeSize.height);
    const patch = (x: number, z: number) =>
      z * z * patchArea / (x * x + z * z + patchArea / Math.PI) ** 2;
    expect(patch(0, .18)).toBeGreaterThan(4 * patch(2 * quadrantX, .18));
    expect(patch(0, 3)).toBeLessThan(.01);
  });
});

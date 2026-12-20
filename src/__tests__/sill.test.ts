import { describe, expect, it } from 'vitest';
import { sleepingCat } from '../world/cat';
import { catPoseInto } from '../world/catMotion';
import { frameFloats, offset } from '../world/frameUniforms';
import { bakeContacts } from '../world/contacts';
import { Atlas, Fx, M, Mesh, receivers, stride, tileSize } from '../world/mesh';
import { trains } from '../world/state';
import { blinds, deskAngle, origin } from '../world/space';
import { filmStock, gradeSize } from '../world/filmStock';

describe('window seat', () => {
  const pose = (rail: number, time = 2, power = 1, calm = false) => {
    const data = new Float32Array(frameFloats);
    catPoseInto(data, time, rail, trains(rail), power, calm);
    const i = offset.catPose,
      j = offset.catTurn;
    return { breath: data[i]!, lift: data[i + 1]!, eyes: data[i + 2]!, flick: data[i + 3]!, yaw: data[j + 1]! };
  };

  it('looks towards each moving train, blinks and returns to sleep at a stop and after departure', () => {
    const incoming = pose(3.2),
      departing = pose(16);
    expect(incoming.lift).toBeGreaterThan(0.7);
    expect(incoming.yaw).toBeGreaterThan(0.5);
    expect(departing.yaw).toBeLessThan(-0.5);
    expect(departing.eyes).toBeGreaterThan(0.9);
    expect(pose(16.37).eyes).toBeCloseTo(0);
    for (const t of [0, 7, 10, 13.45, 24, 62.99]) expect(pose(t)).toMatchObject({ lift: 0, eyes: 0, flick: 0 });
    expect(pose(16, 2, 0)).toEqual(pose(10));
    expect(pose(7, 0).breath).not.toEqual(pose(7, 1).breath);
    expect(pose(3, 0, 1, true)).toEqual(pose(16, 10, 1, true));
    expect(pose(3, 0, 1, true)).toMatchObject({ breath: 0, lift: 0, eyes: 0, flick: 0 });
  });

  it('keeps the coat clear of closed slats and the tail outside the sill, with finite normals and UVs', () => {
    const b = new Mesh(new Atlas(false));
    sleepingCat(b);
    const edge = -3 + blinds.drop + 0.048 * Math.cos(1.21) + 0.0025 * Math.sin(1.21);
    let back = 0,
      below = 0,
      minY = 1,
      broken = 0;
    for (let i = 0; i < b.data.length; i += stride) {
      const x = b.data[i]!,
        y = b.data[i + 1]!,
        z = b.data[i + 2]!;
      const u = b.data[i + 6]!,
        v = b.data[i + 7]!;
      if (y > 0.67) back = Math.min(back, z);
      if (y < 0.568) {
        below++;
        if (b.data[i + 12] !== Fx.CatTail || z < -2.616) broken++;
      }
      if (u < 0 || u > 1 || v < 0 || v > 1 || Math.abs(x) > 0.55) broken++;
      minY = Math.min(minY, y);
    }
    expect(b.data.every(Number.isFinite)).toBe(true);
    expect(back).toBeGreaterThan(edge);
    expect(below).toBeGreaterThan(0);
    expect(minY).toBeGreaterThan(0.44);
    expect(broken).toBe(0);
    expect(b.fx).toBe(Fx.None);
    expect(b.offset).toEqual([0, 0, 0]);
  });
});

describe('baked room detail', () => {
  it('projects static feet into different channels, leaving no imprint of movable objects', () => {
    const b = new Mesh(new Atlas(false));
    for (const [i, p] of receivers.entries()) {
      b.at(i === 0 ? origin : [0, 0, 0], i === 0 ? deskAngle : 0);
      b.box(p.x + p.width * 0.5, p.y + 0.024, p.z + p.depth * 0.5, 0.17, 0.048, 0.12, 0xffeeee, M.Wood);
      b.box(
        p.x + p.width * 0.2,
        p.y + 0.024,
        p.z + p.depth * 0.25,
        0.06,
        0.048,
        0.06,
        0xffffff,
        M.Enamel,
        0,
        Fx.Cup,
      );
    }
    const ao = bakeContacts(b.data, b.data.length);
    for (let i = 0; i < 4; i++) {
      const at = (u: number, v: number) =>
        ao[(Math.floor(u * tileSize) + Math.floor(v * tileSize) * tileSize) * 4 + i]!;
      expect(at(0.5, 0.5)).toBeGreaterThan(100);
      expect(at(0.2, 0.25)).toBe(0);
    }
  });

  it('keeps the full neutral ramp ordered and stores the original luminance for grain', () => {
    const lut = filmStock();
    expect(lut.length).toBe(gradeSize ** 3 * 4);
    for (let i = 1; i < gradeSize; i++) {
      const step = 4 * (1 + gradeSize + gradeSize ** 2);
      for (let j = 0; j < 3; j++) expect(lut[i * step + j]!).toBeGreaterThanOrEqual(lut[(i - 1) * step + j]!);
      expect(lut[i * step + 3]).toBe(Math.round((i * 255) / (gradeSize - 1)));
    }
  });
});

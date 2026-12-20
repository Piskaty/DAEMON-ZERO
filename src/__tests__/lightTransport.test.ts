import { describe, expect, it } from 'vitest';
import { Runoff, floatsPerDrop } from '../world/runoff';
import { bakeVolume } from '../world/irradiance';
import { probeBytes } from '../world/bounce';
import { Atlas, Mesh, M, Fx, stride } from '../world/mesh';
import { lamp, start, dot, type Vec } from '../world/space';
import { windowRects } from '../world/visibility';

describe('Apartment light transport', () => {
  it('receives the desk bounce on permanent objects only and keeps its power independent', () => {
    const [x, y, z] = lamp;
    const b = new Mesh(new Atlas(false));
    b.box(x, y - 0.39, z, 1.1, 0.09, 0.63, 0xe49e61, M.Wood);
    const out = new Uint8Array(probeBytes);
    bakeVolume(b.data, b.data.length, out);
    expect(out.some((value, i) => i % 4 === 3 && value > 30)).toBe(true);
    expect(out.some((value, i) => i % 4 !== 3 && value > 0)).toBe(false);
    for (const fx of [Fx.Sleeve, Fx.PourSleeve, Fx.Plug, Fx.Lead, Fx.Cup]) {
      b.box(x, y - 0.2, z, 0.33, 0.06, 0.24, 0xffffff, M.Cloth, 0, fx);
    }
    const moved = new Uint8Array(probeBytes);
    bakeVolume(b.data, b.data.length, moved);
    expect(moved.every((value, i) => value === out[i])).toBe(true);
  });

  it('smooths the pressed curve of a vessel while keeping the foot sharp', () => {
    const b = new Mesh(new Atlas(false));
    b.lathe(
      [0, 0, 0],
      [0, 1, 0],
      [
        [0, 0],
        [0, 0.4],
        [0.4, 0.51],
        [0.9, 0.45],
      ],
      0x818181,
      M.Enamel,
      9,
    );
    const normal = (vertex: number) => Array.from(b.data.subarray(vertex * stride + 3, vertex * stride + 6)) as Vec;
    expect(normal(7)).toEqual(normal(8));
    expect(Math.abs(dot(normal(3), normal(4)))).toBeLessThan(0.35);
    expect(Math.hypot(...normal(8))).toBeCloseTo(1, 8);
  });

  it('only schedules the varnished worktop when its upper face is in the view', () => {
    const pose = start();
    expect(windowRects(pose, 1.73, 1.77).top).not.toBeNull();
    expect(windowRects({ ...pose, yaw: Math.PI }, 1.73, 1.77).top).toBeNull();
    expect(windowRects({ ...pose, eye: [0, 0.65, 0] }, 1.73, 1.77).top).toBeNull();
  });
});

describe('Rain on the two panes', () => {
  const drawList = (water: Runoff) => water.instances.subarray(0, water.visible * floatsPerDrop);
  it('replays the same rain at 30 and 60 fps, with no simulation while paused', () => {
    const fast = new Runoff(),
      slow = new Runoff();
    for (let i = 0; i <= 120; i++) {
      fast.update(417, i / 60, 0.78, 0.13);
      if (i % 2 === 0) slow.update(417, i / 60, 0.78, 0.13);
    }
    expect(fast.update(417, 2, 0.78, 0.13)).toBe(false);
    expect(fast.visible).toBe(slow.visible);
    expect(drawList(fast).every((v, i) => v === slow.instances[i])).toBe(true);
    expect(drawList(fast).some((v, i) => i % floatsPerDrop === 5 && v < 0)).toBe(true);
    expect(drawList(fast).some((v, i) => i % floatsPerDrop === 5 && v > 0)).toBe(true);
  });
  it('bounds the wet tracks in a storm, resets on rewind and caps catch-up after long absences', () => {
    const water = new Runoff(),
      fresh = new Runoff();
    for (let i = 0; i < 80; i++) water.update(12, i * 0.1, 1, -0.23);
    expect(water.visible * floatsPerDrop).toBeLessThanOrEqual(water.instances.length);
    expect(drawList(water).every(Number.isFinite)).toBe(true);
    water.update(12, 0, 1, -0.23);
    fresh.update(12, 0, 1, -0.23);
    fresh.update(12, 0.1, 1, -0.23);
    water.update(12, 900, 1, -0.23);
    expect(water.visible).toBe(fresh.visible);
    expect(drawList(water).every((v, i) => v === fresh.instances[i])).toBe(true);
    water.update(19, 900, 1, -0.23);
    expect(drawList(water)[0]).not.toBe(drawList(fresh)[0]);
  });
});

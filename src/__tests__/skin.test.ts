import { describe, expect, it } from 'vitest';
import { cameraGrip, printGrip } from '../world/cameraHands';
import { hand } from '../world/hands';
import { restHand, windowHand } from '../world/windowHand';
import { Atlas, Fx, M, Mesh, stride } from '../world/mesh';

describe('articulated hands', () => {
  for (const [name, fx, build] of [
    ['camera', Fx.CameraGrip, cameraGrip],
    ['print', Fx.PrintGrip, printGrip],
    ['glass', Fx.WindowHand, windowHand],
    ['lap', Fx.RestHand, (b: Mesh) => restHand(b, Fx.RestHand)],
    ['cup', Fx.Hand, (b: Mesh) => hand(b, false)],
    ['pot', Fx.PourHand, (b: Mesh) => hand(b, true)],
  ] as const) {
    it(`keeps the ${name} cuticles and free edges on the moving skin`, () => {
      const mesh = new Mesh(new Atlas(false));
      build(mesh);
      const data = mesh.data;
      const tips = new Set<number>(), roots = new Set<number>();
      let mappingError = 0, normalError = 0;
      for (let i = 0; i < data.length; i += stride) {
        if (data[i + 11] !== M.Skin || data[i + 12] !== fx) continue;
        const id = data[i + 6]!;
        normalError = Math.max(normalError, Math.abs(1 - Math.hypot(data[i + 3]!, data[i + 4]!, data[i + 5]!)));
        if (!id) continue;
        const x = 2 * data[i + 8]! - 1, y = 2 * data[i + 9]! - 1;
        mappingError = Math.max(mappingError, Math.abs(1 - Math.hypot(x, y)));
        if (y < .9) continue;
        if (data[i + 10]! >= .8) tips.add(id);
        if (data[i + 10]! <= .2) roots.add(id);
      }
      expect(normalError).toBeLessThan(1e-6);
      expect(mappingError).toBeLessThan(.006);
      expect(roots).toEqual(new Set([1, 2, 3, 4, 5]));
      expect(tips).toEqual(roots);
    });
  }

  for (const pot of [false, true]) {
    it(`seats every digit against the ${pot ? 'carafe' : 'mug'} handle within a millimetre`, () => {
      const mesh = new Mesh(new Atlas(false));
      hand(mesh, pot);
      // Quadratic handles in interior.ts in millimetres, relative to the wrist rig.
      const rail = Array.from({ length: 121 }, (_, i) => {
        const t = i / 120;
        return pot
          ? [16 + 316 * t - 312 * t * t, 137 - 132 * t - 6 * t * t] as const
          : [50 + 198 * t - 204 * t * t, 104 - 60 * t - 21 * t * t] as const;
      });
      const gaps = Array<number>(6).fill(Infinity);
      const data = mesh.data;
      for (let i = 0; i < data.length; i += stride) {
        if (data[i + 11] !== M.Skin) continue;
        const id = data[i + 6]!;
        const x = 1000 * data[i]!, y = 1000 * data[i + 1]!, z = 1000 * data[i + 2]!;
        let nearest = Infinity;
        for (const [a, b] of rail) nearest = Math.min(nearest, (x - a) ** 2 + (y - b) ** 2 + z ** 2);
        gaps[id] = Math.min(gaps[id]!, Math.sqrt(nearest) - (pot ? 18 : 9));
      }
      expect(Math.max(...gaps.map(Math.abs))).toBeLessThan(1);
    });
  }

  it('pinches opposite sides of the actual curled film within a third of a millimetre', () => {
    const mesh = new Mesh(new Atlas(false));
    printGrip(mesh);
    const data = mesh.data;
    const gaps = [Infinity, Infinity, Infinity];
    let heel = 0;
    for (let i = 0; i < data.length; i += stride) {
      if (data[i + 12] !== Fx.PrintGrip) continue;
      const id = data[i + 6]!;
      const x = data[i]!, y = data[i + 1]!, z = data[i + 2]!;
      if (!id && y < -.128) heel++;
      if (x < -.05 || y < -.048 || id < 1 || id > 3) continue;
      const mid = .004 * (y / .096) ** 2 + .0013 * (x / .1) * (y / .096);
      gaps[id - 1] = Math.min(gaps[id - 1]!, (id === 1 ? z - mid : mid - z) - .00021);
    }
    expect(Math.abs(gaps[0]!)).toBeLessThan(.00033);
    expect(Math.abs(gaps[1]!)).toBeLessThan(.00033);
    expect(gaps[2]!).toBeGreaterThan(.003);
    expect(heel).toBeGreaterThan(0);
  });
});

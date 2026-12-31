import { describe, expect, it } from 'vitest';
import { Fx, M } from '../world/mesh';
import { reversedTriangles, surfaceBatches, surfaceKinds } from '../world/surfaces';

describe('opaque surface batches', () => {
  it('keeps animated grips in a per-material tail and leaves the cat last for the depth pass', () => {
    const actors = [
      [M.Enamel, Fx.Hand], [M.Print, Fx.InstantPrint], [M.Fur, Fx.None],
      [M.Cloth, Fx.WindowCuff], [M.Print, Fx.None], [M.Cloth, Fx.None], [M.Enamel, Fx.None],
    ] as const;
    const vertices = new ArrayBuffer(actors.length * 4 * 28);
    const bytes = new Uint8Array(vertices);
    const indices = new Uint32Array(actors.length * 6);
    actors.forEach(([kind, fx], i) => {
      const a = i * 4;
      for (let j = a; j < a + 4; j++) {
        bytes[j * 28 + 15] = kind;
        bytes[j * 28 + 27] = fx;
      }
      indices.set([a, a + 1, a + 2, a, a + 2, a + 3], i * 6);
    });
    const { ranges, output } = surfaceBatches({
      vertices, indices, roomSplit: 18, interior: indices.length,
      sectors: { leftSolid: 6, rightSolid: 12, leftSheet: 24, rightSheet: 30 },
    });
    expect(surfaceKinds.slice(-2)).toEqual([undefined, M.Fur]);
    for (const [kind, animated, fixed] of [[M.Enamel, 0, 6], [undefined, 1, 4], [M.Cloth, 3, 5]] as const) {
      const group = ranges[surfaceKinds.indexOf(kind)]!;
      expect(output[group.first]).toBe(fixed * 4);
      expect(group.end - group.first).toBe(12);
      expect(output[group.end]).toBe(animated * 4);
      expect(group.held - group.end).toBe(animated === 3 ? 12 : 6);
    }
    expect(output.at(-6)).toBe(8);
  });
  it('preserves sector culling, two-sided sheets and the order of decals within each material', () => {
    const kinds = [M.Wood, M.Steel, M.Cloth, M.Enamel, M.Tube, M.Floor, M.Wall, M.Wood, M.Print];
    const vertices = new ArrayBuffer(6 * kinds.length * 4 * 28);
    const bytes = new Uint8Array(vertices);
    const indices = new Uint32Array(6 * kinds.length * 6);
    // Three sectors of solids, then the same three sectors of open sheets.
    const sector = kinds.length * 6;
    for (let i = 0; i < indices.length; i += 6) {
      const a = i / 6 * 4;
      for (let j = a; j < a + 4; j++) bytes[28 * j + 15] = kinds[(i / 6) % kinds.length]!;
      indices.set([a, a + 1, a + 2, a, a + 2, a + 3], i);
    }
    const original = indices.slice();
    const { ranges, output } = surfaceBatches({
      vertices, indices, roomSplit: 3 * sector, interior: 6 * sector,
      sectors: { leftSolid: sector, rightSolid: 2 * sector, leftSheet: 4 * sector, rightSheet: 5 * sector },
    });
    expect(indices).toEqual(original);
    expect(output.length).toBe(9 * sector);
    for (const galley of [true, false]) for (const studio of [true, false]) {
      const seen = new Set<number>();
      ranges.forEach((range, group) => {
        let i = galley ? range.first : range.left;
        const end = studio ? range.end : range.right;
        for (let side = galley ? 0 : 1; side < (studio ? 3 : 2); side++) {
          for (const sheet of [false, true]) {
            for (let k = 0; k < kinds.length; k++) {
              const kind = kinds[k]!;
              const target = kind === M.Tube || kind === M.Print ? undefined : kind;
              if (surfaceKinds[group] !== target) continue;
              const q = (side + (sheet ? 3 : 0)) * kinds.length + k;
              seen.add(q);
              const a = q * 4;
              expect(output.subarray(i, i + 6)).toEqual(indices.subarray(q * 6, q * 6 + 6));
              i += 6;
              if (sheet) {
                expect([...output.subarray(i, i + 6)]).toEqual([a + 1, a, a + 2, a + 2, a, a + 3]);
                i += 6;
              }
            }
          }
        }
        expect(i).toBe(end);
      });
      expect(seen.size).toBe(kinds.length * 2 * (1 + Number(galley) + Number(studio)));
    }
  });

  it('flips only the selected mirror triangles and preserves their flat attributes', () => {
    const indices = new Uint32Array([0, 1, 2, 3, 5, 6, 8, 9, 10, 11, 12, 13]);
    expect([...reversedTriangles(indices, 3, 9)]).toEqual([5, 3, 6, 9, 8, 10]);
    expect([...reversedTriangles(indices, 9)]).toEqual([12, 11, 13]);
    expect([...indices]).toEqual([0, 1, 2, 3, 5, 6, 8, 9, 10, 11, 12, 13]);
  });
});

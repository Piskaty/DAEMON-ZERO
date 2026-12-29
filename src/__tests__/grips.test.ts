import { describe, expect, it } from 'vitest';
import { cameraGrip, printGrip } from '../world/cameraHands';
import { Atlas, Fx, M, Mesh, stride } from '../world/mesh';

describe('instant camera hands', () => {
  for (const [name, fx, build] of [
    ['shutter', Fx.CameraGrip, cameraGrip],
    ['print', Fx.PrintGrip, printGrip],
  ] as const) {
    it(`keeps shared ${name} vertices together through finger animation`, () => {
      const mesh = new Mesh(new Atlas(false));
      build(mesh);
      const vertices = mesh.data;
      const points = new Map<string, string>();
      const bounds = Array.from({ length: 6 }, () => [Infinity, -Infinity] as [number, number]);
      for (let i = 0; i < vertices.length; i += stride) {
        if (vertices[i + 11] !== M.Skin || vertices[i + 12] !== fx) continue;
        // The vertex shader interprets UVs as digit and distance along it.
        // Per-face 0–1 default texture coordinates would open every seam.
        const digit = vertices[i + 6]!, station = vertices[i + 7]!;
        const bound = bounds[digit]!;
        bound[0] = Math.min(bound[0], station);
        bound[1] = Math.max(bound[1], station);
        const position = Array.from(vertices.subarray(i, i + 3), x => Math.round(x * 1e7)).join(',');
        const binding = digit + '/' + station;
        const previous = points.get(position);
        if (previous !== undefined && binding !== previous) {
          throw Error(`Split ${name} vertex at ${position} with bindings ${previous} and ${binding}`);
        }
        points.set(position, binding);
      }
      expect(bounds).toEqual([[0, 0], [0, 1], [0, 1], [0, 1], [0, 1], [0, 1]]);
    });
  }
});

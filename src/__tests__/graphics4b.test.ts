import { describe, it, expect, vi } from 'vitest';
import { buffers, buildScene } from '../world/build';
import { speakerReturn } from '../world/desk';
import { Atlas, Mesh, M, Fx, stride, tileSize, layers, voxels } from '../world/mesh';
import { bakeVolume } from '../world/irradiance';
import { makeMaterials } from '../world/materials';
import { Preparation } from '../world/prepare';
import { FramePacing } from '../world/pacing';
import { start, desk, deskAngle, range, rotate, speakerTravel } from '../world/space';
import { pixels, windowRects } from '../world/visibility';

describe('4B graphics preparation', () => {
  it('keeps the right speaker lead behind the grille and above the desk throughout unplugging', () => {
    const b = new Mesh(new Atlas(false));
    speakerReturn(b);
    const [dx, dy] = rotate(speakerTravel, -deskAngle);
    // Both translations are monotone. Check the extremes of the actual mesh
    // in desk coordinates, including the jacket and outer edge of each ring.
    let front = -Infinity,
      bottom = Infinity,
      pin = -Infinity,
      loosePin = -Infinity,
      far = -Infinity;
    for (let i = 0; i < b.data.length; i += stride) {
      const fx = b.data[i + 12]!;
      const x = b.data[i]!,
        y = b.data[i + 1]!,
        z = b.data[i + 2]!;
      const t = b.data[i + 7]!;
      const weight = fx === Fx.Plug ? 1 : fx === Fx.Lead ? 1 - range(t, 0, 0.32) : 0;
      front = Math.max(front, z);
      bottom = Math.min(bottom, y + dy * weight);
      if (fx === Fx.Plug) {
        pin = Math.max(pin, x);
        loosePin = Math.max(loosePin, x + dx * weight);
      }
      if (fx === Fx.Lead && t === 1) far = Math.max(far, x + dx * weight);
    }
    expect(front).toBeLessThan(0.08);
    expect(bottom).toBeGreaterThanOrEqual(0.8);
    expect(bottom).toBeLessThan(0.801);
    expect(pin).toBeGreaterThan(1.0135);
    expect(loosePin).toBeLessThan(1.006);
    expect(far).toBeCloseTo(1.177, 4);
  });
  it('joins the surface and normals across a pipe elbow without internal caps', () => {
    const b = new Mesh(new Atlas(false));
    b.wire(
      [
        [0, 0, 0],
        [0, 1, 0],
        [1, 1, 0],
      ],
      0.02,
      0,
      M.Steel,
      12,
    );
    const ring = new Map<string, number>();
    expect(b.data.length).toBe(4 * 12 * 4 * stride);
    for (let i = 0; i < b.data.length; i += stride) {
      if (b.data[i + 7] !== 0.5) continue;
      const xyz = b.data.slice(i, i + 6);
      expect(Math.hypot(xyz[0]!, xyz[1]! - 1, xyz[2]!)).toBeCloseTo(0.02, 8);
      expect(Math.hypot(...xyz.slice(3))).toBeCloseTo(1, 8);
      const key = xyz.join(',');
      ring.set(key, (ring.get(key) ?? 0) + 1);
    }
    expect(ring.size).toBe(12);
    expect([...ring.values()]).toEqual(Array(12).fill(4));
  });
  it('builds a transferable indexed scene without DOM access and preserves the physical tube and decal order', () => {
    const scene = buildScene();
    const ranges = [
      0,
      scene.interior,
      scene.horizon,
      scene.sky,
      scene.exterior,
      scene.hall,
      scene.end,
      scene.indices.length,
    ];
    for (let i = 1; i < ranges.length; i++) {
      expect(ranges[i]! % 6).toBe(0);
      expect(ranges[i]!).toBeGreaterThan(ranges[i - 1]!);
    }
    expect(scene.indices.length - scene.end).toBeLessThan(scene.interior);
    const max = scene.indices.reduce((m, n) => Math.max(m, n), 0);
    expect((max + 1) * 28).toBe(scene.vertices.byteLength);
    const packed = new Uint8Array(scene.vertices);
    let firstVisitor = Infinity,
      lastVisitor = -1;
    let tube = 0,
      live = 0;
    for (let i = 0; i < packed.length; i += 28) {
      if (packed[i + 15] === M.Tube && packed[i + 27] === Fx.Computer) tube++;
      if (packed[i + 15] === M.Graph) live++;
      if (packed[i + 27] === Fx.Visitor) {
        firstVisitor = Math.min(firstVisitor, i / 28);
        lastVisitor = i / 28;
      }
    }
    expect(tube).toBe(32 * 20 * 4);
    expect(live).toBe(4);
    expect(lastVisitor).toBeGreaterThan(firstVisitor);
    expect(firstVisitor).toBeGreaterThanOrEqual((scene.hall * 4) / 6);
    expect(lastVisitor).toBeLessThan((scene.end * 4) / 6);
    expect(scene.labels).toContain('@NIGHTMAP');
    const atlas = new Atlas(false);
    for (const name of scene.labels) atlas.tile(name);
    const sign = atlas.tile('SERVICE SUSPENDED|EAST     /     04');
    const repaired = atlas.tile('02  21|EAST   •   ARRIVING');
    expect(repaired[0]! - sign[0]!).toBe(0.125);
    expect(sign[1]).toBe(repaired[1]);
    const transfer = buffers(scene);
    expect(transfer).toContain(scene.bounce.buffer);
    expect(scene.bounce.some((value, i) => i % 4 === 2 && value > 15)).toBe(true);
    expect(transfer.reduce((a, b) => a + b.byteLength, 0)).toBeLessThan(16 * 1024 * 1024);
    const copy = structuredClone(scene, { transfer });
    expect(transfer.every((b) => b.byteLength === 0)).toBe(true);
    expect(Array.from(copy.indices.subarray(0, 6))).toEqual([0, 1, 2, 0, 2, 3]);
  });
  it('occludes sky and ambient light behind permanent solids, without baking the chair in place', () => {
    const { density: s, x: w, y: h, z: d } = voxels;
    const b = new Mesh(new Atlas(false));
    b.box(0, 1.5, -1, 1.5, 1.5, 0.1, 0, M.Wood);
    b.box(2.4, 1.5, -1, 1.5, 1.5, 0.1, 0, M.Cloth, 0, Fx.Chair);
    const volume = bakeVolume(b.data, b.data.length);
    const cell = (x: number, z: number) => 2 * (w / 2 + x * s + w * (2 + 1.5 * s) + w * h * (d / 2 + z * s));
    expect(volume.length).toBe(w * h * d * 2);
    expect(volume[cell(0, -0.8) + 1]!).toBeLessThan(20);
    expect(volume[cell(2.4, -0.8) + 1]!).toBeGreaterThan(220);
    expect(volume[cell(0, -0.9)]!).toBeLessThan(volume[cell(2.4, -0.9)]!);
  });
  it('reproduces the same relief maps with different cloth and lacquer roughness', () => {
    const maps = makeMaterials(),
      second = makeMaterials(),
      size = tileSize * tileSize * 4;
    expect(maps.byteLength).toBe(size * layers);
    expect(maps.every((b, i) => b === second[i])).toBe(true);
    const mean = (layer: number) => {
      let rough = 0;
      for (let i = 3; i < size; i += 4) rough += maps[layer * size + i]!;
      return (rough * 4) / size;
    };
    expect(mean(3)).toBeGreaterThan(mean(1) + 50);
  });
  it('uses the same scene builder if the browser blocks module workers', async () => {
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          throw Error('disabled');
        }
      },
    );
    try {
      const prep = new Preparation();
      await vi.waitFor(() => expect(prep.scene?.interior).toBeGreaterThan(0), { timeout: 5000 });
      expect(prep.label).toMatch(/^local /);
      prep.dispose();
      expect(prep.scene).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('4B rendering budget', () => {
  it('sees both panes at spawn, only the wrap from its side and neither behind the camera', () => {
    const pose = start();
    const opening = windowRects(pose, 1.6, 16 / 9);
    expect(opening.main).toBeTruthy();
    expect(opening.either![2]).toBeGreaterThan(opening.main![2]);
    expect(windowRects({ ...pose, yaw: Math.PI }, 1.6, 16 / 9).either).toBeNull();
    const wrap = windowRects({ eye: [3.74, 1.6, -1.62], yaw: Math.PI / 2, pitch: 0 }, 1.6, 16 / 9);
    expect(wrap.main).toBeNull();
    expect(wrap.either).not.toBeNull();
  });
  it('clips behind the eye, rounds outwards, and bounds the copy on narrow or ultrawide displays', () => {
    for (const aspect of [0.52, 1, 2.4]) {
      for (let i = 0; i < 24; i++) {
        const pose = { eye: desk(0.13, 1.52, -0.65), yaw: (i * Math.PI) / 12, pitch: 0.23 };
        const { either } = windowRects(pose, 1.64, aspect);
        if (!either) continue;
        const [x, y, w, h] = pixels(either, 1921, 1081);
        expect(w * h).toBeGreaterThan(0);
        expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
        expect(x + w).toBeLessThanOrEqual(1921);
        expect(y + h).toBeLessThanOrEqual(1081);
      }
    }
    expect(pixels([0.125, 0.125, 0.875, 0.875], 10, 10)).toEqual([1, 1, 8, 8]);
  });
  it('ignores a single hitch, scales back on sustained load and recovers within the manual cap', () => {
    const pace = new FramePacing();
    function run(n: number, t: number) {
      for (let i = 0; i < n; i++) pace.observe(t);
    }
    run(59, 16.67);
    expect(pace.observe(90)).toContain('p95 16.7');
    run(60, 33);
    expect(pace.scale).toBe(1);
    run(60, 33);
    expect(pace.scale).toBeCloseTo(0.89);
    run(720, 16.67);
    expect(pace.scale).toBe(1);
    pace.toggle();
    run(480, 33);
    expect(pace.scale).toBe(0.56);
    run(1500, 16.67);
    expect(pace.scale).toBe(0.7);
    pace.toggle();
    expect(pace.scale).toBe(1);
  });
});

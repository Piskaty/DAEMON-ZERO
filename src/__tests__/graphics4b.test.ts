import { describe, it, expect, vi } from 'vitest';
import { buffers, buildScene } from '../world/build';
import { compactScene, expandScene } from '../world/sceneTransfer';
import { bounceSlices } from '../world/indirect';
import { blocks } from '../world/district';
import { room } from '../world/room';
import { windowSeat } from '../world/windowSeat';
import { labelSlots, legendUV, photoUV, sleeveUV, spineUV } from '../world/printShop';
import { taskChair } from '../world/chair';
import { speakerReturn } from '../world/desk';
import { Atlas, Mesh, M, Fx, stride, tileSize, layers, voxels } from '../world/mesh';
import { bakeVolume } from '../world/irradiance';
import { makeMaterials } from '../world/materials';
import { Preparation } from '../world/prepare';
import { FramePacing, sceneScale } from '../world/pacing';
import {
  type Vec,
  bearings,
  blinds,
  bounds,
  chairAngle,
  chairPivot,
  chairSlide,
  cross,
  desk,
  deskAngle,
  fan,
  fanAngle,
  headsetAngle,
  headsetOrigin,
  headsetPose,
  lamp,
  range,
  ray,
  rotate,
  speakerTravel,
  start,
  sub,
  tv,
} from '../world/space';
import { pixels, windowRects } from '../world/visibility';

describe('4B graphics preparation', () => {
  it('keeps the rotating brass blades inside the cage and the sill fittings clear of lowered blinds', () => {
    const mesh = new Mesh(new Atlas(false));
    windowSeat(mesh);
    let radius = 0, axial = 0, lampBack = 0, motorBack = 0;
    for (let i = 0; i < mesh.data.length; i += stride) {
      const p = Array.from(mesh.data.subarray(i, i + 3)) as Vec;
      const fx = mesh.data[i + 12];
      if (fx === Fx.Fan) {
        const [x, y, z] = rotate(sub(p, fan), -fanAngle);
        radius = Math.max(radius, Math.hypot(x, y));
        axial = Math.max(axial, Math.abs(z));
      }
      if (fx === Fx.Opal) lampBack = Math.min(lampBack, p[2]);
      if (p[0] < -1 && p[1] > 0.68) motorBack = Math.min(motorBack, p[2]);
    }
    expect(radius).toBeCloseTo(0.15, 4);
    expect(axial).toBeLessThan(0.021);
    const slatEdge = -3 + blinds.drop + 0.048 * Math.cos(1.21) + 0.0025 * Math.sin(1.21);
    for (const back of [lampBack, motorBack]) {
      expect(back).toBeLessThan(-2.78);
      expect(back).toBeGreaterThan(slatEdge);
    }
  });

  it('isolates tiny key legends and printed matter from the signs and rug on the paper atlas', () => {
    const atlas = new Atlas(false);
    const tiles = Array.from({ length: labelSlots }, (_, i) => atlas.tile('wide' + i));
    expect(() => atlas.tile('one more')).toThrow('Full decal atlas');
    expect(atlas.tile('A')).toEqual(legendUV('A'));
    for (const ch of 'A~7]Q9/→↓') tiles.push(legendUV(ch));
    for (let i = 0; i < 16; i++) tiles.push(spineUV(i));
    for (let i = 0; i < 4; i++) tiles.push(photoUV(i));
    for (let i = 0; i < 2; i++) tiles.push(sleeveUV(i));
    for (let i = 0; i < tiles.length; i++) {
      const [x, bottom, right, y] = tiles[i]! as [number, number, number, number];
      expect(x >= 0 && x < right && right <= 1 && y >= 0 && y < bottom && bottom < 1792 / 2048).toBe(true);
      for (let j = 0; j < i; j++) {
        const other = tiles[j]!;
        if (right > other[0]! && x < other[2]! && bottom > other[3]! && y < other[1]!)
          throw new Error('Overlapping print tiles ' + i + ', ' + j);
      }
    }
  });
  it('rests the casters on the rug and hangs the headset with both pads facing inward', () => {
    const b = new Mesh(new Atlas(false));
    taskChair(b);
    let bottom = Infinity, shoulder = -Infinity, crown = -Infinity, lowest = Infinity;
    const pads = [Infinity, Infinity], caps = [-Infinity, -Infinity];
    for (let i = 0; i < b.data.length; i += stride) {
      const point = Array.from(b.data.subarray(i, i + 3)) as Vec;
      const fx = b.data[i + 12], material = b.data[i + 11];
      if (fx === Fx.ChairBase) bottom = Math.min(bottom, point[1]);
      if (fx === Fx.Chair) shoulder = Math.max(shoulder, point[1]);
      if (fx !== Fx.Headphones) continue;
      const [x, y] = rotate(sub(point, headsetOrigin), -deskAngle - headsetAngle);
      crown = Math.max(crown, point[1]);
      lowest = Math.min(lowest, y);
      if (Math.abs(y) > 0.045) continue;
      const side = x < 0 ? 0 : 1;
      if (material === M.Leather) pads[side] = Math.min(pads[side]!, Math.abs(x));
      if (material === M.Steel) caps[side] = Math.max(caps[side]!, Math.abs(x));
    }
    expect(bottom).toBeCloseTo(0.016, 4);
    expect(crown - shoulder).toBeGreaterThan(0.01);
    expect(crown - shoulder).toBeLessThan(0.03);
    expect(lowest).toBeGreaterThan(-0.06);
    for (const i of [0, 1]) {
      expect(pads[i]).toBeCloseTo(0.07, 3);
      expect(caps[i]! - pads[i]!).toBeGreaterThan(0.045);
    }
    // At the start of the turn, even the lowest point is above the chair.
    expect(headsetPose(start(), 0.32, 0, 0)[1] + lowest).toBeGreaterThan(shoulder);
  });
  it('keeps the headset fixed to the shoulder as the chair rolls and swivels', () => {
    for (const swivel of [0, 0.13, 0.5, 0.91, 1]) {
      const slide = 0.082;
      const [x, y, z, turn] = headsetPose(start(), 0, swivel, slide);
      expect(turn).toBeCloseTo(chairAngle * (1 - swivel));
      const offset = rotate(sub(headsetOrigin, chairPivot), turn);
      for (const [i, v] of [x, y, z].entries())
        expect(v).toBeCloseTo(chairPivot[i]! + offset[i]! + slide * chairSlide[i]!, 6);
    }
  });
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
  it.each([5, 6, 11, 24])('closes both ends of a %i-sided rod with the right area and winding', (n) => {
    const mesh = new Mesh(new Atlas(false));
    mesh.rod([0, 0, 0], [0, 1, 0], 1, 0, M.Steel, n);
    const area = [0, 0];
    const quad = 4 * stride;
    expect(mesh.data.length / quad).toBe(n + 2 * Math.ceil((n - 2) / 2));
    for (let i = n * quad; i < mesh.data.length; i += quad) {
      const p = (j: number) => Array.from(mesh.data.subarray(i + j * stride, i + j * stride + 3)) as Vec;
      const side = p(0)[1];
      const normal = side === 1 ? 1 : -1;
      expect(mesh.data[i + 4]).toBeCloseTo(normal);
      for (const j of [1, 2]) {
        const signed = cross(sub(p(j), p(0)), sub(p(j + 1), p(0)))[1] * normal;
        expect(signed).toBeGreaterThanOrEqual(0);
        area[side] = area[side]! + signed / 2;
      }
    }
    const expected = (n * Math.sin((2 * Math.PI) / n)) / 2;
    for (const cap of area) expect(cap).toBeCloseTo(expected, 7);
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
    // At least one in five quad corners shares its complete packed vertex.
    expect(max + 1).toBeLessThan(scene.end / 6 * 4 * 0.8);
    const packed = new Uint8Array(scene.vertices);
    // These two primary shaders compile with a constant Fx.None. Verify
    // all four corners, including welded vertices and two-sided sheets.
    let animatedShell = 0;
    for (let i = 0; i < scene.interior; i++) {
      const base = scene.indices[i]! * 28;
      const material = packed[base + 15];
      if ((material === M.Floor || material === M.Wall) && packed[base + 27] !== Fx.None)
        animatedShell++;
    }
    expect(animatedShell).toBe(0);
    // The full coat and its tiny triangular groom cards are visible in
    // the real camera. Mirror views retain every underlying coat face.
    function coat(first: number, last: number) {
      let cards = 0, surface = 0, eyes = 0;
      for (let i = first; i < last; i += 6) {
        const base = scene.indices[i]! * 28;
        if (packed[base + 27] === Fx.CatEye) eyes++;
        if (packed[base + 15] !== M.Fur || packed[base + 27]! > Fx.CatEar) continue;
        if (scene.indices[i + 2] === scene.indices[i + 5]) cards++;
        else surface++;
      }
      return { cards, surface, eyes };
    }
    const mainCoat = coat(0, scene.interior);
    expect(mainCoat.cards).toBeGreaterThan(0);
    expect(mainCoat.surface).toBeGreaterThan(0);
    expect(mainCoat.eyes).toBeGreaterThan(0);
    expect(coat(scene.end, scene.indices.length)).toEqual({ ...mainCoat, cards: 0 });
    // Closed batches can be culled only on the main camera. Keep all thin
    // sheets, moving slats and the sky out of those batches.
    for (const [begin, split, end] of [
      [0, scene.roomSplit, scene.interior],
      [scene.interior, scene.citySplit, scene.horizon],
      [scene.horizon, scene.railSplit, scene.sky],
    ] as const) {
      expect(split % 6).toBe(0);
      expect(split).toBeGreaterThan(begin);
      expect(split).toBeLessThanOrEqual(end);
      let invalid = 0;
      for (let i = begin; i < split; i += 6) {
        const base = scene.indices[i]! * 28;
        const material = packed[base + 15], effect = packed[base + 27];
        if (material === M.Leaf || material === M.Sky || effect === Fx.Blind || effect === Fx.SideBlind)
          invalid++;
      }
      expect(invalid).toBe(0);
    }
    const xyz = new Float32Array(scene.vertices);
    const display: Vec[] = [];
    let firstVisitor = Infinity,
      lastVisitor = -1;
    const cabins = new Map<number, number>();
    let tube = 0,
      live = 0;
    // Count each of the four rendered corners of the indexed quad, even
    // where two faces share a vertex in the compact worker buffer.
    for (let corner = 0; corner < scene.end / 6 * 4; corner++) {
      const index = Math.floor(corner / 4) * 6 + (corner % 4 === 3 ? 5 : corner % 4);
      const i = scene.indices[index]! * 28;
      if (packed[i + 15] === M.Tube && packed[i + 27] === Fx.Computer) tube++;
      if (packed[i + 15] === M.Graph) live++;
      if (packed[i + 15] === M.Cabin) {
        const fx = packed[i + 27]!;
        cabins.set(fx, (cabins.get(fx) ?? 0) + 1);
      }
      if (packed[i + 27] === Fx.SignB) display.push(Array.from(xyz.subarray(i / 4, i / 4 + 3)) as Vec);
      if (packed[i + 27] === Fx.Visitor) {
        firstVisitor = Math.min(firstVisitor, corner);
        lastVisitor = corner;
      }
    }
    // Project the four corners of the real sign onto the window. Leave
    // room for the rubber gasket along each side of the centre pane.
    const eye = start().eye;
    expect(display).toHaveLength(4);
    for (const p of display) {
      const [x, y, z] = sub(p, eye);
      const t = (-3.012 - eye[2]) / z;
      expect(Math.abs(eye[0] + x * t)).toBeLessThan(0.74);
      expect(eye[1] + y * t).toBeLessThan(blinds.top - blinds.spacing * (blinds.count - 1));
    }
    // Four cars with five windows and two vestibules each. The doors
    // have independent panes that reveal the stationary openings.
    expect(cabins.get(Fx.Train)).toBe(4 * 7 * 4);
    expect(cabins.get(Fx.Doors)).toBe(4 * 2 * 4);
    expect(cabins.get(Fx.LeftDoor)).toBe(4 * 2 * 4);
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
    const packet = compactScene(scene);
    const transfer = buffers(packet);
    expect(transfer).toContain(scene.bounce.buffer);
    const practical = scene.bounce.subarray(0, scene.bounce.length / bounceSlices);
    expect(practical.some((value, i) => i % 4 === 2 && value > 15)).toBe(true);
    expect(transfer.reduce((a, b) => a + b.byteLength, 0)).toBeLessThan(16 * 1024 * 1024);
    expect(packet.quadIndices.byteLength * 2).toBe(scene.indices.byteLength);
    const copy = expandScene(structuredClone(packet, { transfer }));
    const before = new Uint32Array(scene.vertices);
    const after = new Uint32Array(copy.vertices);
    expect(after.length).toBe(before.length);
    expect(after.every((word, i) => word === before[i])).toBe(true);
    expect(copy.indices.length).toBe(scene.indices.length);
    expect(copy.indices.every((v, i) => v === scene.indices[i])).toBe(true);
    expect(transfer.every((b) => b.byteLength === 0)).toBe(true);
    expect(Array.from(copy.indices.subarray(0, 6))).toEqual([0, 1, 2, 0, 2, 3]);
  });
  it('occludes sky and ambient light behind permanent solids, without baking the chair in place', () => {
    const { density: s, x: w, y: h, z: d } = voxels;
    const b = new Mesh(new Atlas(false));
    b.box(0, 1.5, -1, 1.5, 1.5, 0.1, 0, M.Wood);
    b.box(2.4, 1.5, -1, 1.5, 1.5, 0.1, 0, M.Cloth, 0, Fx.Chair);
    b.box(-2.4, 1.5, -1, 1.5, 1.5, 0.1, 0, M.Leather, 0, Fx.Headphones);
    b.box(2.4, 1.5, -1.31, 1.5, 1.5, 0.1, 0, M.Steel, 0, Fx.Fan);
    const volume = bakeVolume(b.data, b.data.length);
    const cell = (x: number, z: number) => 2 * (w / 2 + x * s + w * (2 + 1.5 * s) + w * h * (d / 2 + z * s));
    expect(volume.length).toBe(w * h * d * 2);
    expect(volume[cell(0, -0.8) + 1]!).toBeLessThan(20);
    expect(volume[cell(2.4, -0.8) + 1]!).toBeGreaterThan(220);
    expect(volume[cell(-2.4, -0.8) + 1]!).toBeGreaterThan(220);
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
  it('keeps the story sight lines above or beside the new roof parapets', () => {
    const eye: Vec = [0.1, 1.52, -2.67];
    for (const [x, z, width, top, depth] of blocks) {
      const house = bounds([x, (top - 13) / 2, z - depth / 2], [width + 0.19, top + 13.24, depth + 0.25]);
      for (const { point, name } of bearings)
        expect(ray(eye, sub(point, eye), house), name).toBeGreaterThan(1);
    }
  });
  it('keeps the sill plants off both sets of moving blinds', () => {
    const mesh = new Mesh(new Atlas(false));
    room(mesh);
    let far = 0,
      right = 0,
      leaves = 0;
    for (let i = 0; i < mesh.data.length; i += stride) {
      if (mesh.data[i + 11] !== M.Leaf) continue;
      leaves++;
      right = Math.max(right, mesh.data[i]!);
      far = Math.max(far, -mesh.data[i + 2]!);
    }
    expect(leaves).toBeGreaterThan(0);
    expect(far).toBeLessThan(3 - blinds.drop - 0.051);
    expect(right).toBeLessThan(4 - blinds.drop - 0.051);
  });
  it('frames both the tube and lamp on a portrait phone without moving the player', () => {
    const aspect = 390 / 844;
    const pose = start(aspect);
    expect(pose.eye).toEqual(start().eye);
    const halfAngle = Math.atan(aspect * Math.tan(Math.PI / 6));
    for (const point of [tv, lamp]) {
      const [x, , z] = sub(point, pose.eye);
      expect(Math.abs(Math.atan2(x, -z) - pose.yaw)).toBeLessThan(halfAngle);
    }
  });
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
  it('bounds extra samples and preserves economy, adaptive fallback and native CRT pixels', () => {
    const scale = (quality: 'off' | 'fxaa' | 'high', base = 1, focus = 0) =>
      sceneScale(quality, base, focus, 1920, 1080, 4096);
    expect(scale('off')).toBe(1);
    expect(scale('fxaa')).toBe(1);
    expect(scale('high')).toBeCloseTo(1.33);
    expect(scale('high', 0.89)).toBeGreaterThan(1);
    expect(scale('high', 0.7)).toBe(0.7);
    expect(scale('high', 0.56)).toBe(0.56);
    expect(scale('high', 0.89, 0.1)).toBe(1);
    expect(scale('high', 1, 1)).toBe(1);
    expect(sceneScale('high', 1, 0, 3840, 2160, 8192)).toBe(1);
    expect(sceneScale('high', 1, 0, 1920, 1080, 2048) * 1920).toBeLessThanOrEqual(2048);
  });
  it('starts fresh pacing windows after a resize and restores Auto on a smaller viewport', () => {
    const pace = new FramePacing();
    const wide = 3440 * 1440, small = 1440 * 900;
    for (let i = 0; i < 119; i++) pace.observe(33);
    pace.resize(wide, small);
    expect(pace.observe(16.7)).toBeUndefined();
    expect(pace.scale).toBe(1);
    for (let i = 0; i < 120; i++) pace.observe(33);
    expect(pace.scale).toBeCloseTo(0.89);
    pace.resize(wide, small);
    expect(pace.scale).toBe(1);
  });
  it('keeps manual scales fixed through slow frames and resizes, then starts Auto fresh', () => {
    const pace = new FramePacing();
    for (const mode of ['eco', 'high'] as const) {
      pace.setMode(mode);
      const expected = mode === 'eco' ? 0.7 : 1;
      expect(pace.scale).toBe(expected);
      for (let i = 0; i < 599; i++) pace.observe(33);
      expect(pace.observe(33)).toContain('p95 33.0');
      expect(pace.scale).toBe(expected);
      pace.resize(3440 * 1440, 1440 * 900);
      expect(pace.scale).toBe(expected);
    }
    for (let i = 0; i < 119; i++) pace.observe(33);
    pace.setMode('auto');
    expect(pace.observe(33)).toBeUndefined();
    for (let i = 1; i < 120; i++) {
      pace.setMode('auto');
      pace.observe(33);
    }
    expect(pace.scale).toBeCloseTo(0.89);
    pace.setMode('high');
    expect(pace.scale).toBe(1);
  });
  it('ignores a single hitch, scales back on sustained load and recovers in Auto', () => {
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
    run(480, 33);
    expect(pace.scale).toBe(0.56);
    run(3000, 16.67);
    expect(pace.scale).toBe(1);
  });
  it('counts frame times over 250 ms and escapes sustained overload within six frames', () => {
    const pace = new FramePacing();
    for (let i = 0; i < 5; i++) pace.observe(320);
    expect(pace.scale).toBe(1);
    pace.observe(320);
    expect(pace.scale).toBe(0.56);
    for (let i = 0; i < 53; i++) pace.observe(320);
    expect(pace.observe(495)).toContain('p95 320.0  max 495');
    for (let i = 0; i < 360; i++) pace.observe(16.67);
    expect(pace.scale).toBeCloseTo(0.615);
  });
  it('starts F9 after loading without losing evidence of sustained overload', () => {
    const pace = new FramePacing();
    pace.observe(23800);
    for (let i = 0; i < 10; i++) pace.observe(70);
    expect(pace.scale).toBe(0.7);
    pace.startMeasurement();
    pace.observe(70);
    expect(pace.scale).toBe(0.56);
    for (let i = 1; i < 59; i++) expect(pace.observe(70)).toBeUndefined();
    expect(pace.observe(70)).toContain('p95 70.0  max 70');
  });
  it('separates compiler stalls, camera transitions and resizes from a sustained slowdown', () => {
    const pace = new FramePacing();
    const slow = () => {
      for (let i = 0; i < 5; i++) pace.observe(75);
    };
    slow();
    pace.observe(16.7);
    slow();
    for (let i = 0; i < 6; i++) pace.observe(380, true);
    slow();
    pace.resize(1, 2);
    slow();
    expect(pace.scale).toBe(1);
    pace.observe(1900);
    expect(pace.scale).toBe(0.7);
    slow();
    pace.observe(75);
    expect(pace.scale).toBe(0.56);
    for (const mode of ['eco', 'high'] as const) {
      pace.setMode(mode);
      for (let i = 0; i < 60; i++) pace.observe(370);
      expect(pace.scale).toBe(mode === 'eco' ? 0.7 : 1);
    }
  });
});

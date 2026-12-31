import { describe, expect, it } from 'vitest';
import { visibleEmitter } from '../world/areaBake';
import { brewFoam } from '../world/coffeeFoam';
import { floor } from '../world/emitters';
import { Atlas, Fx, M, Mesh, tileSize as n } from '../world/mesh';
import { type Vec } from '../world/space';

describe('area luminaires and receiving planes', () => {
  const d: Vec = [0, 2, 0];
  const sample = (mesh: Mesh) => visibleEmitter(mesh.data, mesh.data.length, floor, d, [0, 0, .46875], 48);
  it('distinguishes an umbra, a half-occluded light and an unobstructed view', () => {
    const mesh = new Mesh(new Atlas(false));
    // The projected near edge lies at z=0. At this edge exactly half
    // of the line source should be visible. The table top is one metre up.
    mesh.quad([-1, 1, 0], [1, 1, 0], [1, 1, 1], [-1, 1, 1], 0x7f7f7f, M.Wood);
    const mask = sample(mesh);
    const mid = (n / 2) * (n + 1);
    expect(mask[mid - n * 32]).toBe(255);
    expect(mask[mid + n * 32]).toBe(0);
    expect(mask[mid]!).toBeGreaterThan(115);
    expect(mask[mid]!).toBeLessThan(140);
    expect(mask[mid - n * 10]!).toBeGreaterThan(mask[mid]!);
    expect(mask[mid + n * 10]!).toBeLessThan(mask[mid]!);
    // Duplicate faces and closed shells must not double darken a ray.
    mesh.quad([-1, 1, 0], [1, 1, 0], [1, 1, 1], [-1, 1, 1], 0x7f7f7f, M.Wood);
    expect(sample(mesh).every((v, i) => v === mask[i])).toBe(true);
  });

  it('excludes movable objects, emitters, the receiver and geometry behind the light', () => {
    const mesh = new Mesh(new Atlas(false));
    mesh.box(0, -.1, 0, 10, .2, 8, 0x787878, M.Floor);
    mesh.box(0, 3, 0, 3, .15, 3, 0x787878, M.Wall);
    mesh.box(1, .2, 0, 1, .33, 1, 0x787878, M.Enamel, 0, Fx.Carafe);
    mesh.box(-1, .2, 0, 1, .33, 1, 0x787878, M.Enamel, 0, Fx.Cup);
    mesh.box(0, .7, 0, 1, .33, 1, 0x787878, M.Light);
    expect(sample(mesh).every(v => v === 255)).toBe(true);
  });

  it('packs film highlights into spare channels without overwriting visibility or filling the centre', () => {
    const masks = new Uint8Array(n * n * 4);
    for (let i = 0; i < masks.length; i += 4) {
      masks[i] = 123;
      masks[i + 1] = 86;
    }
    const before = masks.slice();
    brewFoam(masks);
    expect(masks.every((v, i) => i % 4 >= 2 || v === before[i])).toBe(true);
    const t = (n / 2) * (n + 1);
    expect(masks[t * 4 + 2]).toBe(0);
    expect(masks[t * 4 + 3]).toBe(0);
    expect(masks.filter((v, i) => i % 4 === 2 && v > 50).length).toBeGreaterThan(2000);
    expect(masks.filter((v, i) => i % 4 === 3 && v > 60).length).toBeGreaterThan(100);
    brewFoam(before);
    expect(masks.every((v, i) => v === before[i])).toBe(true);
  });
});

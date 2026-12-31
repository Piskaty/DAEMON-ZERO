import { describe, expect, it } from 'vitest';
import { city } from '../world/city';
import { commuters } from '../world/commuters';
import { Atlas, Fx, M, Mesh, stride } from '../world/mesh';
import { probeCenter, probeMax, probeMin } from '../world/probe';
import { pickup } from '../world/projector';
import { platformHeight } from '../world/railEvents';
import { waitingDeck } from '../world/stationFurniture';
import { bridge } from '../world/mercy';
import { shaft } from '../world/officeLift';
import { kitchen } from '../world/westHouse';

class UncutCity extends Mesh {
  override box(...args: Parameters<Mesh['box']>) {
    const views = this.boxViews;
    this.boxViews = undefined;
    super.box(...args);
    this.boxViews = views;
  }
}

describe('views into Metro East', () => {
  it('keeps the waiting deck at threshold height with room for its benches and machine', () => {
    const b = new Mesh(new Atlas(false), 35_000);
    city(b);
    const data = b.data;
    let seats = 0, missing = 0, floor = 0, glass = 0, closest = 0;
    for (let i = 0; i < data.length; i += stride) {
      const x = data[i]!, y = data[i + 1]!, z = data[i + 2]!;
      const mat = data[i + 11]!, group = data[i + 12]!;
      if (group === Fx.Train && mat === M.Steel) closest = Math.min(closest, z);
      if (group === Fx.Mercy && mat === M.Windows && z === bridge.z) {
        expect(Math.abs(x - bridge.x)).toBeCloseTo(7 * bridge.pitch);
        expect(y).toBeGreaterThan(bridge.floor);
        expect(y).toBeLessThan(bridge.floor + 2.6);
        glass++;
      }
      if (group !== Fx.East) continue;
      if (mat === M.Steel && Math.abs(y - platformHeight) < 1e-6 && data[i + 4] === 1 &&
          Math.abs(z - waitingDeck.front) < 1e-6) floor++;
      if (mat !== M.Wood) continue;
      seats++;
      if (Math.abs(x) > waitingDeck.span / 2 || y <= platformHeight || z < waitingDeck.rear ||
          z > waitingDeck.front || Math.abs(x - 6.874) < .56) missing++;
    }
    expect(closest - waitingDeck.front).toBeGreaterThan(.04);
    expect(closest - waitingDeck.front).toBeLessThan(.11);
    expect(seats).toBeGreaterThan(0);
    expect(missing).toBe(0);
    expect(floor).toBeGreaterThanOrEqual(2);
    expect(glass).toBe(4);
  });

  it('keeps the coarser fixed cable profiles within one pixel at the long lens', () => {
    class Gauge extends Mesh {
      sides = 0;
      override wire(...args: Parameters<Mesh['wire']>) { this.sides = args[4]!; }
    }
    const b = new Gauge(new Atlas(false));
    b.boxViews = { radius: [4.25, 3.25, 3.25], fixed: new Set([Fx.East]) };
    const radius = .014;
    const cable = (z: number) => b.curve([-1, 3, z], [0, 2.61, z], [1, 3, z], radius, 0x141d2a);
    b.fx = Fx.East;
    for (const z of [-10, -14, -25, -80]) {
      cable(z);
      const deviation = radius * (1 - Math.cos(Math.PI / b.sides));
      expect(b.sides).toBeLessThan(12);
      expect(7000 * deviation / (-3.25 - z)).toBeLessThan(1);
    }
    b.at([0, 0, 22]);
    cable(-25);
    expect(b.sides).toBe(12);
    b.at([0, 0, 0], .46);
    cable(-25);
    expect(b.sides).toBe(12);
    b.at([0, 0, 0]);
    b.fx = Fx.Train;
    cable(-25);
    expect(b.sides).toBe(12);
  });

  it('keeps umbrella cloth and ribs on one folding runner, with fingers around both grips', () => {
    const b = new Mesh(new Atlas(false));
    b.fx = Fx.East;
    commuters(b);
    expect(b.fx).toBe(Fx.East);
    expect(b.joint).toBeUndefined();
    const data = b.data;
    const handle = { bag: [0, 0], pole: [0, 0] };
    const panels = new Set<number>(), spokes = new Set<number>();
    let incorrect = 0;
    for (let i = 0; i < data.length; i += stride) {
      const x = data[i]!, y = data[i + 1]!, z = data[i + 2]!;
      const bone = data[i + 6]!, radius = data[i + 7]!, mat = data[i + 11]!, fx = data[i + 12]!;
      if (bone === 4) {
        if (fx !== Fx.Courier || radius < 0 || radius > .567) incorrect++;
        if (mat === M.Cloth) panels.add(radius);
        if (mat === M.Steel) spokes.add(radius);
      }
      if (mat !== M.Skin) continue;
      if (bone === 2 && fx === Fx.Courier && Math.hypot(x - .208, z - .297) < .034 && Math.abs(y - 1.134) < .046)
        handle.pole[x > .208 ? 1 : 0]!++;
      if (bone === -2 && fx === Fx.Traveller && Math.hypot(x + .208, y - .795) < .029 && Math.abs(z - .091) < .06)
        handle.bag[x > -.208 ? 1 : 0]!++;
    }
    expect(incorrect).toBe(0);
    expect(panels.size).toBeGreaterThan(5);
    for (const distance of panels) expect(spokes.has(distance)).toBe(true);
    for (const count of [...handle.bag, ...handle.pole]) expect(count).toBeGreaterThan(8);
  });

  it('fits a whole number of window bays along each wall and keeps the West House reply one floor below', () => {
    const b = new Mesh(new Atlas(false), 40_000);
    city(b);
    const data = b.data;
    let walls = 0, upper = 0, lower = 0, lift = 0;
    for (let i = 0; i < data.length; i += stride * 4) {
      if (data[i + 11] !== M.Windows) continue;
      walls++;
      const front = Math.abs(data[i + 5]!) > .5;
      const right = i + stride, top = right + stride;
      const dx = (front ? data[right]! - data[i]! : data[right + 2]! - data[i + 2]!);
      const du = data[right + 6]! - data[i + 6]!;
      expect(Number.isInteger(du)).toBe(true);
      expect(dx / du).toBeGreaterThan(1.16);
      expect(dx / du).toBeLessThan(2.42);
      expect(data[top + 1]! - data[i + 1]!).toBeCloseTo((data[top + 7]! - data[i + 7]!) * kitchen.storey);
      if (front && data[i + 2] === shaft.z && data[i + 12] === Fx.Office) {
        expect(data[top + 1]).toBeCloseTo(shaft.top);
        expect(data[i + 1]).toBeCloseTo(shaft.top - shaft.pitch * shaft.storeys);
        expect(data[i]! + dx * .5).toBeCloseTo(shaft.x);
        expect(dx).toBeCloseTo(shaft.width);
        lift++;
      }
      if (!front || data[i + 2] !== -24 || data[i + 12] !== Fx.Home) continue;
      upper = data[top + 1]! - (data[top + 7]! + .5) * kitchen.storey;
      lower = data[top + 1]! - (data[top + 7]! + 1.5) * kitchen.storey;
    }
    expect(walls).toBeGreaterThan(100);
    expect(lift).toBe(1);
    expect(upper).toBeCloseTo(kitchen.y);
    expect(lower).toBeCloseTo(kitchen.y - kitchen.storey);
  });

  it('only removes static planes facing away from all room, probe and mirrored eye positions', () => {
    const full = new UncutCity(new Atlas(false), 40_000), visible = new Mesh(new Atlas(false), 32_000);
    city(full);
    city(visible);
    expect(visible.boxViews).toBeUndefined();
    const a = full.data, b = visible.data, quad = stride * 4;
    // Include both corners of the room and their reflections about the
    // worktop (y=.8) and floor (y=0). The window mirror only sees 4B.
    const limits = probeMin.map((x, i) =>
      Math.max(Math.abs(x), probeMax[i]!, Math.abs(probeCenter[i]!), Math.abs(pickup.eye[i]!)));
    limits[1] = Math.max(limits[1]!, Math.abs(1.6 - probeMin[1]), Math.abs(1.6 - probeMax[1]));
    const moving = new Set([Fx.Train, Fx.Doors, Fx.LeftDoor, Fx.Headlamp, Fx.Collector, Fx.Blind,
      Fx.Lease, Fx.Cab, Fx.Bus, Fx.Pedestrian, Fx.Air, Fx.Traveller, Fx.Courier, Fx.MetalSpark]);
    let j = 0, invalid = 0;
    for (let i = 0; i < a.length; i += quad) {
      let word = 0;
      while (word < quad && a[i + word] === b[j + word]) word++;
      if (word === quad) {
        j += quad;
        continue;
      }
      let maximumFacing = 0;
      for (let k = 0; k < 3; k++) {
        const n = a[i + 3 + k]!;
        maximumFacing += Math.abs(n) * limits[k]! - n * a[i + k]!;
      }
      if (!full.closed[i / quad] || moving.has(a[i + 12]!) || maximumFacing >= 0) invalid++;
    }
    expect(invalid).toBe(0);
    expect(j).toBe(b.length);
    expect(j).toBeLessThan(a.length * .85);
  });

  it('keeps all sides for rotated, rounded and moving boxes', () => {
    const b = new Mesh(new Atlas(false));
    b.boxViews = { radius: [4, 3, 3], fixed: new Set([Fx.East]) };
    b.at([15, 5, -12], .24);
    b.box(0, 0, 0, 1, 1, 1, 0, undefined, 0, Fx.East);
    b.at([15, 5, -12]);
    b.box(0, 0, 0, 1, 1, 1, 0, undefined, 0, Fx.Train);
    b.box(0, 0, 0, 1, 1, 1, 0, undefined, .12, Fx.East);
    expect(b.closed.length).toBe(6 + 6 + 6 * 9);
    b.box(0, 0, 0, 1, 1, 1, 0, undefined, 0, Fx.East);
    expect(b.closed.length).toBe(6 + 6 + 6 * 9 + 3);
  });
});

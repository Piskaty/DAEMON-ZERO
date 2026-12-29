import { filmStock, gradeSize } from '../world/filmStock';
import { frameFloats, offset, Storm } from '../world/frameUniforms';
import { trains } from '../world/state';
import { paneProjection, trainImage } from '../world/windowLight';
import { contactSteps, contactThickness } from '../world/occlusion';
import { cubeViews, ProbeSchedule, probeCenter } from '../world/probe';
import { describe, it, expect, vi } from 'vitest';
import { RainQueue, type RainJob } from '../world/rainQueue';
import { MirrorMotion, reflectionFilter, mirrorScale, mirrorScissor } from '../world/reflections';
import { cameraBasis, WindowProjection } from '../world/visibility';
import { type Vec } from '../world/space';

describe('planar reflection motion', () => {
  it('covers a fast turn and retains the guard band for clipped worktops', () => {
    const crop = (x: number) => .5 + (x - .5) * mirrorScale;
    for (const fov of [44, 60, 82]) {
      const half = Math.atan((1964 / 1670) * Math.tan(fov * Math.PI / 360));
      const right = .5 + .5 * Math.tan(half + .038) / Math.tan(half);
      expect(crop(right)).toBeLessThan(1);
      expect(crop(1 - right)).toBeGreaterThan(0);
    }
    const box = mirrorScissor([0, 0, 0, 0], [0, .32, .68, 1], 553, 470);
    expect(box[0]).toBe(0);
    expect(box[1]).toBe(Math.floor(470 * crop(.32)));
    expect(box[2]).toBe(Math.ceil(553 * crop(.68)));
    expect(box[1] + box[3]).toBe(470);
  });

  it('staggering compensates by precisely the previous rotation and stops on cuts or translation', () => {
    const motion = new MirrorMotion();
    const projection = new WindowProjection();
    const eye: Vec = [1, 1.5, 0];
    let time = 0;
    function frame(yaw: number, both = true, cut = false) {
      cameraBasis({ eye, yaw, pitch: 0 }, projection.look, projection.right, projection.up);
      return motion.advance(projection, eye, time += 1 / 60, both, cut);
    }
    expect(frame(0)).toBe(0);
    expect(frame(.025)).toBe(1);
    expect(Array.from(motion.previousBasis, x => x || 0)).toEqual([1, 0, 0, 0, 1, 0, 0, 0, -1]);
    expect(frame(.051)).toBe(2);
    expect(motion.previousBasis[2]).toBeCloseTo(Math.sin(.025));
    expect(frame(.078)).toBe(1);
    expect(frame(.078)).toBe(0);
    expect(frame(.087)).toBe(0);
    expect(frame(.12, true, true)).toBe(0);
    expect(frame(.15, false)).toBe(0);
    expect(frame(.18)).toBe(0);
    eye[0] += .01;
    expect(frame(.21)).toBe(0);
    expect(frame(1.3)).toBe(0);
    expect(frame(1.33)).toBe(1);
  });

  it('uses only five bilinear taps from the exposed source mip', () => {
    expect(reflectionFilter.match(/textureLod\(source,/g)).toHaveLength(5);
    expect(reflectionFilter.match(/,0\.\)/g)).toHaveLength(5);
  });
});

describe('parallax room capture', () => {
  it('uses the GL face order and projects opposite edges onto the same ray', () => {
    const edges = new Map<string, number>();
    for (let face = 0; face < 6; face++) {
      const m = cubeViews[face]!;
      const z = m.slice(4, 7);
      expect(z[face >> 1]).toBe(face % 2 ? -1 : 1);
      expect(m[0]).toBeCloseTo(probeCenter[0]);
      for (const k of [8, 12]) for (const sign of [-1, 1]) {
        const ray = z.map((v, i) => v + m[k + i]! * sign).join(',');
        edges.set(ray, (edges.get(ray) ?? 0) + 1);
      }
    }
    expect(edges.size).toBe(12);
    for (const uses of edges.values()) expect(uses).toBe(2);
  });
  it('budgets both window draws, coalesces lighting changes and sleeps after publication', () => {
    const p = new ProbeSchedule();
    const update = (blind = 0, flash = 0) => p.update(1, .61, blind, 15, 0, flash);
    expect(p.nextDraws).toBe(0);
    update();
    expect(p.nextDraws).toBe(2);
    expect(p.take(1)).toBe(-1);
    expect(p.nextDraws).toBe(2);
    expect(p.take(2)).toBe(5);
    update();
    expect(p.take(2)).toBe(0);
    update(.6);
    const costs: number[] = [];
    expect(Array.from({ length: 6 }, () => {
      costs.push(p.nextDraws);
      return p.take(p.nextDraws);
    }).sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(costs).toEqual([2, 2, 2, 1, 1, 1]);
    expect(p.complete).toBe(true);
    expect(p.nextDraws).toBe(0);
    for (let i = 0; i < 50; i++) {
      update(.6);
      expect(p.take(9)).toBe(-1);
    }
    update(.6, .9);
    expect(p.take(2)).toBe(5);
  });
});

describe('half-resolution contact rays', () => {
  it('only accepts thin blockers between the surface and its key light', () => {
    expect(contactSteps.length).toBe(4);
    expect(contactSteps.at(-1)).toBeGreaterThanOrEqual(.04);
    expect(contactSteps.at(-1)).toBeLessThanOrEqual(.07);
    function blocks(receiver: number, dz: number, blocker: number) {
      return contactSteps.some(t => {
        const ray = receiver + t * dz;
        const gap = (ray / blocker - 1) * ray;
        return gap > .0013 + .0011 * receiver && gap < contactThickness;
      });
    }
    expect(blocks(1.3, -.55, 1.3)).toBe(false); // flat receiver
    expect(blocks(1.3, -.55, 1.31)).toBe(false); // behind it
    expect(blocks(1.3, -.55, .81)).toBe(false); // unrelated silhouette
    expect(blocks(1.3, -.55, 1.26)).toBe(true);
    expect(blocks(.38, -.2, .373)).toBe(true);
  });
});

describe('rain and carriage projection', () => {
  it('projects carriage light through the pane onto both bedding and high plaster', () => {
    for (const [y, travel] of [[.65, 5], [1.71, 5.94], [2.98, 5.8]] as const) {
      const rise = (trainImage.height - y) / (trainImage.distance + travel);
      const pane = y + rise * travel;
      expect(pane).toBeGreaterThan(.59);
      expect(pane).toBeLessThan(2.64);
      expect(Math.abs(pane - trainImage.height)).toBeLessThan(.51 + .058 * travel);
      expect(Math.sign(rise)).toBe(y < 1 ? 1 : -1);
    }
  });

  it('keeps one transfer in flight and discards the previous storm after a cut', () => {
    const jobs: RainJob[] = [];
    let reply: (count: number) => void;
    class TestWorker {
      onmessage!: (event: { data: { buffer: Float32Array; count: number } }) => void;
      postMessage(job: RainJob, transfer: ArrayBuffer[]) {
        const copy = structuredClone(job, { transfer });
        jobs.push(copy);
        reply = count => this.onmessage({ data: { buffer: copy.buffer, count } });
      }
      terminate() {}
    }
    vi.stubGlobal('Worker', TestWorker);
    try {
      const q = new RainQueue();
      const update = (seed: number, time: number) => q.update(seed, time, .7, .2);
      update(1, 3);
      update(1, 3.1);
      expect(jobs).toHaveLength(1);
      reply!(97);
      expect(update(1, 3.2)).toBe(true);
      expect(q.visible).toBe(97);
      expect(q.instances.length).toBeGreaterThan(0);
      expect(update(2, 0)).toBe(true);
      expect(q.visible).toBe(0);
      reply!(118);
      update(2, .02);
      expect(q.visible).toBe(0);
      expect(jobs.map(j => j.seed)).toEqual([1, 1, 2]);
      reply!(35);
      expect(update(2, .02)).toBe(true);
      expect(q.visible).toBe(35);
      expect(update(2, .02)).toBe(false);
      q.dispose();
    } finally { vi.unstubAllGlobals(); }
  });

  it('keeps the fixed step simulation when worker creation is blocked', () => {
    vi.stubGlobal('Worker', class { constructor() { throw Error('blocked'); } });
    try {
      const q = new RainQueue();
      expect(q.update(1, 0, .8, .1)).toBe(true);
      expect(q.visible).toBeGreaterThan(0);
      expect(q.update(1, .001, .8, .1)).toBe(false);
      expect(q.update(1, .02, .8, .1)).toBe(true);
      q.dispose();
    } finally { vi.unstubAllGlobals(); }
  });

  it('moves with the cars, rests at the platform and only passes light on a live circuit', () => {
    const data = new Float32Array(frameFloats);
    const s = new Storm().advance(308, 14.084, false);
    data[offset.power] = 1;
    const sweep = (rail: number) => {
      data[offset.railTime] = rail;
      data[offset.train] = trains(rail);
      s.write(data, 0);
      return data[offset.paneSource]!;
    };
    expect(sweep(0)).toBe(0);
    expect(sweep(3)).toBeGreaterThan(.8);
    expect(sweep(9.2)).toBe(0);
    expect(sweep(16)).toBeGreaterThan(.8);
    expect(sweep(26)).toBe(0);
    data[offset.power] = 0;
    expect(sweep(16)).toBe(0);
    const wet = data[offset.paneSource + 1]!;
    expect(wet).toBeGreaterThan(0);
    s.write(data, 1);
    expect(data[offset.paneSource + 1]).toBeCloseTo(.14 * wet);
    expect(data[offset.paneSource + 3]).toBeGreaterThan(0);
    expect(paneProjection).not.toContain('texture');
  });
});

describe('high exposure film stock', () => {
  it('keeps a monotonic neutral ramp and channel order in both hot illuminants', () => {
    const lut = filmStock();
    const rgb = (r: number, g: number, b: number) => {
      const i = 4 * (r + gradeSize * (g + gradeSize * b));
      return [lut[i]!, lut[i + 1]!, lut[i + 2]!] as const;
    };
    for (let k = 1; k < gradeSize; k++) {
      const prior = rgb(k - 1, k - 1, k - 1);
      const current = rgb(k, k, k);
      expect(current.every((v, i) => v >= prior[i]! && v < 255)).toBe(true);
    }
    const hot = rgb(23, 19, 13);
    const cold = rgb(18, 20, 23);
    expect(hot[0]).toBeGreaterThan(hot[1]);
    expect(hot[1]).toBeGreaterThan(hot[2]);
    expect(cold[2]).toBeGreaterThan(cold[1]);
    expect(cold[1]).toBeGreaterThan(cold[0]);
  });
});

describe('compact area-light terms', () => {
  it('recovers the squared bitangent and half-vector projections of a unit frame', () => {
    for (let i = 0; i < 80; i++) {
      const t = Math.sin(i * 1.4) * Math.sin(i);
      const b = Math.cos(i * 1.4) * Math.sin(i);
      const n = Math.abs(Math.cos(i));
      const projected = Math.max(0, 1 - n * n - t * t);
      expect(projected).toBeCloseTo(b * b, 7);
      const half = Math.hypot(t + .6, b, n + .8);
      const h2 = 2 + 2 * (.6 * t + .8 * n);
      expect((n + .8) ** 2 / h2).toBeCloseTo(((n + .8) / half) ** 2, 7);
    }
  });
});

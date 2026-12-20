import { describe, expect, it } from 'vitest';
import { frameFloats, offset, Storm, stormPeriod } from '../world/frameUniforms';
import { cameraBasis, galleyBox, studioBox, WindowProjection, seesSector } from '../world/visibility';
import { blinds, dot, type Vec } from '../world/space';
import { filmStock, gradeSize } from '../world/filmStock';
import { climate } from '../world/state';
import { encodeVolume, decodeVolume } from '../world/irradiance';
import { voxels } from '../world/mesh';

describe('lighting asset', () => {
  it('restores both RG channels across slice boundaries without losing a code value', () => {
    const slice = voxels.x * voxels.y * 2;
    const volume = Uint8Array.from({ length: 4 * slice }, (_, i) => (i * 13 + (i >> 7)) & 255);
    volume.set([0, 255], 0);
    volume.set([255, 0], slice);
    const buffer = new Uint8Array(volume.length + 2).fill(91);
    const payload = buffer.subarray(1, -1);
    encodeVolume(volume, payload);
    expect(buffer[0]).toBe(91);
    expect(buffer.at(-1)).toBe(91);
    expect(decodeVolume(payload).every((v, i) => v === volume[i])).toBe(true);
  });
});

describe('the storm clock', () => {
  it('reconstructs the same channel, gust and distant echo on resume', () => {
    const s = new Storm().advance(308, 0, false);
    const time = s.strike + 0.008;
    s.advance(308, time, false);
    expect(s.fork && s.triple).toBe(true);
    expect(s.flash).toBeGreaterThan(0.5);
    expect(s.arrival - s.strike).toBeCloseTo(s.distance / 343, 10);
    const frame = new Float32Array(frameFloats);
    s.write(frame, 0.5);
    expect(frame[offset.storm + 3]).toBeCloseTo(s.flash);
    expect(frame[offset.weather + 2]).toBeCloseTo(climate(308, time)[2] + s.gust);
    expect(frame[offset.blindPose + 2]).toBeCloseTo((blinds.spacing + blinds.extended) / 2);
    const other = new Float32Array(frameFloats);
    s.advance(8, 413, false).advance(308, time, false).write(other, 0.5);
    expect(other).toEqual(frame);
  });
  it('keeps restrikes and thunder in their slot and disables flicker in reduced motion', () => {
    const s = new Storm().advance(308, 0, false);
    const t = s.strike;
    const trough = s.advance(308, t + .115, false).flash;
    expect(s.advance(308, t + .131, false).flash).toBeGreaterThan(10 * trough);
    expect(s.advance(308, t + .27, false).flash).toBeGreaterThan(10 * trough);
    expect(s.advance(308, t + .27, true).flash).toBe(0);
    expect(s.glow).toBeLessThan(.08);
    let dry = 0;
    for (let i = 0; i < 128; i++) {
      s.advance(417, i * stormPeriod, false);
      expect(s.arrival + 5).toBeLessThan((i + 1) * stormPeriod);
      if (climate(417, s.strike)[0] < .47) {
        dry++;
        expect(s.advance(417, s.strike, false).flash).toBe(0);
        expect(s.intensity).toBe(0);
      }
    }
    expect(dry).toBeGreaterThan(0);
  });
});

describe('room batch visibility', () => {
  it('only removes a sector when the full box lies outside a side plane', () => {
    const basis = new WindowProjection();
    const eye: Vec = [0, 1.5, 0];
    const pose = { eye, yaw: Math.PI / 2, pitch: 0 };
    cameraBasis(pose, basis.look, basis.right, basis.up);
    expect(seesSector(galleyBox, basis, eye, 1.5, 1)).toBe(false);
    expect(seesSector(studioBox, basis, eye, 1.5, 1)).toBe(true);
    for (let i = 0; i < 80; i++) {
      pose.yaw = i * Math.PI / 40;
      pose.pitch = 0.48 * Math.sin(i * 0.37);
      cameraBasis(pose, basis.look, basis.right, basis.up);
      for (const box of [galleyBox, studioBox]) {
        if (seesSector(box, basis, eye, 1.5, 1.25)) continue;
        for (const x of [box[0], box[3]]) for (const y of [box[1], box[4]]) for (const z of [box[2], box[5]]) {
          const point: Vec = [x, y - 1.5, z];
          const depth = dot(point, basis.look);
          expect(Math.max(1.2 * Math.abs(dot(point, basis.right)), 1.5 * Math.abs(dot(point, basis.up))))
            .toBeGreaterThan(depth);
        }
      }
    }
  });
});

describe('photographic response', () => {
  it('rolls saturated lights towards the illuminant while retaining hue in the midtones', () => {
    const lut = filmStock();
    const colour = (r: number, g: number, b: number) => {
      const i = 4 * (r + gradeSize * (g + gradeSize * b));
      return [lut[i]!, lut[i + 1]!, lut[i + 2]!] as const;
    };
    const [red, green] = colour(14, 5, 2);
    const [hotRed, hotGreen] = colour(23, 16, 11);
    expect(red - green).toBeGreaterThan(50);
    expect(hotRed - hotGreen).toBeLessThan(red - green);
    expect(hotRed).toBeGreaterThan(red);
    expect(Math.min(...colour(23, 23, 23))).toBeGreaterThan(245);
    expect(Math.min(...colour(0, 0, 0))).toBeGreaterThan(0);
  });

  it('shares the warm fixture and cold sky terms with the same power cut', () => {
    const data = new Float32Array(frameFloats);
    const storm = new Storm().advance(417, 6, false);
    data.set([1, 1, 1, 1], offset.power);
    data[offset.switched] = 0.5;
    storm.write(data, 0);
    expect(data[offset.taskLight + 3]).toBe(0.5);
    expect(data[offset.windowTint + 3]).toBe(1);
    expect(data[offset.windowTint + 2]).toBeCloseTo(0.324);
    data.fill(0, offset.power, offset.power + 4);
    storm.write(data, 0);
    expect(data[offset.taskLight + 3]).toBe(0);
    expect(data[offset.windowTint + 3]).toBe(0);
  });
});

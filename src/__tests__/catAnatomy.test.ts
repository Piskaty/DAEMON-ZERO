import { describe, expect, it } from 'vitest';
import { chamberDepth, eyelidSection, irisRadius, lowerLift, upperLift } from '../world/catEye';
import { face, whiskerGuides } from '../world/catFace';
import { catBed, catHead, orbitRadius, orbitX } from '../world/catMotion';
import { Atlas, Fx, Mesh, stride } from '../world/mesh';
import { add, scale, sub, type Vec } from '../world/space';

function sculpt() {
  const mesh = new Mesh(new Atlas(false));
  face(mesh);
  return mesh.data;
}

const d = sculpt();
const point = (i: number): Vec => [d[i]! * 1000, d[i + 1]! * 1000, d[i + 2]! * 1000];

// Probe the triangles emitted to the opaque mesh, independently of the
// parametric sculpt and its lookup code. All distances in millimetres.
function depthAt(x: number, y: number) {
  for (let i = 0; i < d.length; i += 4 * stride) {
    if (d[i + 12] !== Fx.CatHead || d[i + 10] !== 1 || d[i + 2]! < .021) continue;
    const [a, b, c] = point(i), [h, j, k] = point(i + 2 * stride);
    for (const corner of [1, 3]) {
      const [e, f, g] = point(i + corner * stride);
      const den = (a - h) * (f - j) - (b - j) * (e - h);
      if (!den) continue;
      const u = ((x - h) * (f - j) - (y - j) * (e - h)) / den;
      const v = ((a - h) * (y - j) - (b - j) * (x - h)) / den;
      if (u < 0 || v < 0 || u + v > 1) continue;
      return u * c + v * g + (1 - u - v) * k;
    }
  }
  throw new Error(`No face triangle at ${x}, ${y}`);
}

describe('the cat at portrait distance', () => {
  it('covers the whole aperture with glass and seats the iris behind it', () => {
    // At the strongest glance in either direction the lid margins must
    // both stay inside the cap, even at their last sample near the temple.
    let clearance = Infinity, cover = Infinity;
    for (let k = 0; k <= 256; k++) {
      const { x, q, top, bottom, seam } = eyelidSection(k / 256);
      const shell = Math.hypot(x + .48 * q - orbitX, Math.max(Math.abs(top), Math.abs(bottom)));
      clearance = Math.min(clearance, orbitRadius - shell);
      const high = seam + (upperLift - .32 * q + 2.36 * .23 + .28 * .28) * (1 - q * q) ** .662 * 1.045;
      const low = seam - (lowerLift + .44 * q + 1.04 * .23 + .28 * .28) * (1 - q * q) ** .61 * 1.045;
      cover = Math.min(cover, top - high, low - bottom);
    }
    expect(clearance).toBeGreaterThan(.1);
    expect(cover).toBeGreaterThan(.12);
    expect(Math.hypot(orbitRadius - chamberDepth, irisRadius)).toBeLessThan(orbitRadius);
  });

  it('sews both alar folds into the leather and keeps the holes clear of muzzle skin', () => {
    const leather = new Set<string>(), rim = new Set<string>();
    const floor: Vec[] = [];
    for (let i = 0; i < d.length; i += stride) {
      if (d[i + 12] !== Fx.CatFace || d[i + 9]! > .91 || d[i + 8]! < .5) continue;
      const v = d.subarray(i, i + 6).join();
      if (d[i + 9]! > .46) leather.add(v);
      else if (d[i + 7] === 1) rim.add(v);
      else if (d[i + 7]! <= .5) floor.push(point(i));
    }
    expect(rim.size).toBeGreaterThan(36);
    expect([...rim].every(v => leather.has(v))).toBe(true);
    expect(floor.some(([x]) => x < 0)).toBe(true);
    expect(floor.some(([x]) => x > 0)).toBe(true);
    // Compare each inner-wall vertex with the actual triangles behind
    // it. A continuous shell alone does not prevent a bright spot of fur
    // showing through the bottom of a nostril.
    const gap = Math.min(...floor.map(([x, y, z]) => z - depthAt(x, y)));
    expect(gap).toBeGreaterThan(.2);
  });

  it('plants all thirty whiskers just below their own cheek or brow triangle', () => {
    const head = add(catBed, catHead);
    const roots = whiskerGuides().filter(guide => !guide.u);
    expect(roots).toHaveLength(30);
    for (const { p } of roots) {
      const [x, y, z] = scale(sub(p, head), 1000);
      expect(depthAt(x, y) - z).toBeCloseTo(.42, 4);
    }
  });

  it('gives each side four groups of three tapered whiskers and separate eyebrow hairs', () => {
    const rows = new Map<number, number>();
    let thinnest = Infinity, thickest = 0, last = 0, brows = 0;
    for (let i = 0; i < d.length; i += stride * 4) {
      if (d[i + 12] !== Fx.CatFace || d[i + 9]! <= .91 || d[i + 6] !== 0) continue;
      const [x, y, z] = point(i);
      if (d[i + 7] === 0) {
        const [a, b, c] = point(i + stride);
        const w = Math.hypot(a - x, b - y, c - z);
        thinnest = Math.min(thinnest, w);
        thickest = Math.max(thickest, w);
        if (y > 0) brows++;
        else {
          const key = Math.sign(x) * (1 + Math.round((y + 38.2) / 4.12));
          rows.set(key, (rows.get(key) ?? 0) + 1);
        }
      }
      if (d[i + 2 * stride + 7] === 1) {
        const [a, b, c] = point(i + 2 * stride), [p, q, r] = point(i + 3 * stride);
        last = Math.max(last, Math.hypot(a - p, b - q, c - r));
      }
    }
    expect(brows).toBe(6);
    expect([...rows.values()]).toEqual(Array(8).fill(3));
    expect(thickest).toBeLessThan(.45);
    expect(last).toBeGreaterThan(0);
    expect(last).toBeLessThan(thinnest * .3);
  });

  it('switches to filtered whiskers without shifting a shaft, bending it or changing its taper', () => {
    const guides = whiskerGuides(), head = add(catBed, catHead);
    // At each joint compare the analytic segment to the centre and
    // circumradius of its matching ring in the opaque mesh.
    let k = 0, error = 0, pigment = 0;
    for (let i = 0; i < d.length; i += 4 * stride) {
      if (d[i + 12] !== Fx.CatFace || d[i + 9]! <= .91 || d[i + 6] !== 0) continue;
      const guide = guides[k++]!;
      pigment = Math.max(pigment, Math.abs(guide.pigment - d[i + 10]! * 255));
      for (const end of [false, true]) {
        const [a, b, c] = end ? [3, 2, 6] : [0, 1, 5];
        const p = point(i + a! * stride);
        const others = add(point(i + b! * stride), point(i + c! * stride));
        const centre = scale(add(p, others), 1 / 3000);
        const r = Math.hypot(...sub(scale(p, .001), centre));
        const posed = end ? add(guide.p, guide.delta) : guide.p;
        error = Math.max(error, Math.hypot(...sub(add(head, centre), posed)),
          Math.abs(r - (end ? guide.end : guide.r)),
          Math.abs(d[i + a! * stride + 7]! - (end ? guide.v : guide.u)));
      }
    }
    expect(k).toBe(guides.length);
    expect(k).toBeGreaterThan(300);
    expect(pigment).toBeLessThan(.001);
    expect(error).toBeLessThan(1e-6);
  });
});

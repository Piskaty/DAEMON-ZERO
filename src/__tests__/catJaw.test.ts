import { beforeAll, describe, expect, it } from 'vitest';
import { sleepingCat } from '../world/cat';
import { CatAttention, catPoseInto } from '../world/catMotion';
import { headPointInto, washFrame } from '../world/catPaw';
import { catBed, catHead } from '../world/catRig';
import { CatTouch } from '../world/catTouch';
import { frameFloats, offset as u, Storm } from '../world/frameUniforms';
import { Atlas, Fx, Mesh, stride } from '../world/mesh';
import { watchCat } from '../world/sillCamera';
import { add, cross, dot, scale, sub, unit, type Vec } from '../world/space';

const mesh = new Mesh(new Atlas(false));
let d: Mesh['data'];
const point = (i: number): Vec => [d[i]!, d[i + 1]!, d[i + 2]!];
beforeAll(() => {
  sleepingCat(mesh);
  d = mesh.data;
});

// Interpolate the actual paw surface, including the valleys between
// digits. Nearest vertices alone can be several millimetres apart.
function height(q: Vec, a: Vec, b: Vec, c: Vec) {
  const [x,,z] = sub(q, a), [dx,dy,dz] = sub(b, a), [ex,ey,ez] = sub(c, a);
  const area = dx * ez - dz * ex;
  if (Math.abs(area) < 1e-13) return -Infinity;
  const u = (x * ez - z * ex) / area, v = (z * dx - x * dz) / area;
  return u < 0 || v < 0 || u + v > 1 ? -Infinity : a[1] + dy * u + ey * v;
}

describe('the cat washing its face', () => {
  it('sews both edges of the oral lining to the muzzle, with the tongue behind it at rest', () => {
    const skull = new Set<string>(), lips = new Set<string>();
    let rim = Infinity, tip = -Infinity;
    for (let i = 0; i < d.length; i += stride) {
      const fx = d[i + 12]!, r = d[i + 8]!, g = d[i + 9]!, v = d[i + 7]!;
      if (fx === Fx.CatHead && r === 1 && g === 1) skull.add(point(i).join());
      if (fx !== Fx.CatFace || g > .91 || r > .5) continue;
      if (r > .2) tip = Math.max(tip, d[i + 2]!);
      else if (v === 0 || v === 1) {
        lips.add(point(i).join());
        rim = Math.min(rim, d[i + 2]!);
      }
    }
    expect(lips.size).toBeGreaterThan(30);
    for (const edge of lips) expect(skull.has(edge)).toBe(true);
    expect(tip - catBed[2] - catHead[2]).toBeCloseTo(.054, 5);
    expect(rim - tip).toBeGreaterThan(.004);
  });

  it('draws the tongue along the back of the raised paw before wiping the eye', () => {
    const paw: Vec[][] = [];
    for (let i = 0; i < d.length; i += 4 * stride) {
      if (d[i + 12] !== Fx.CatPaw || d[i + 8]! < .75 || d[i + 10]! < .985 || d[i + 7]! < .52) continue;
      paw.push([0, 1, 2, 3].map(k => sub(point(i + stride * k), catBed)));
    }
    const pose = watchCat([-.09, 1.52, -1.92]);
    const cat = new CatAttention(), pet = new CatTouch(), storm = new Storm();
    const data = new Float32Array(frameFloats);
    const { elbow, swing, side, up, dorsal, along, palm } = washFrame;
    storm.strike = 120;
    pet.begin(0, 0, false);
    let samples = 0, high = -Infinity, low = Infinity;
    for (let k = 0; k < 360; k++) {
      const now = k / 60;
      pet.advance(now, true, false);
      cat.advance(now, pose, storm, 1, false, pet);
      if (cat.rest.tongue < .99) continue;
      catPoseInto(data, now, 30, 0, 1, false, cat, pet);
      const tip: Vec = [0, 0, 0];
      headPointInto(tip, data, data[u.catMouth + 1]!, data[u.catMouth + 2]!, data[u.catMouth + 3]!);
      const reach = unit(sub(sub(cat.rest.pad, catBed), add(elbow, swing)));
      const across = unit(cross(reach, up)), normal = cross(across, reach);
      const delta = sub(tip, cat.rest.pad);
      const q = add(palm, add(scale(along, dot(delta, reach)),
        add(scale(side, dot(delta, across)), scale(dorsal, dot(delta, normal)))));
      let coat = -Infinity;
      for (const [a,b,c,e] of paw) {
        coat = Math.max(coat, height(q, a!, b!, c!), height(q, c!, e!, a!));
      }
      expect(Math.abs(q[1] - coat)).toBeLessThan(.0016);
      expect(q[1]).toBeGreaterThan(.025);
      low = Math.min(low, q[2]);
      high = Math.max(high, q[2]);
      samples++;
    }
    expect(samples).toBeGreaterThanOrEqual(9);
    expect(high - low).toBeGreaterThan(.0055);
  });
});

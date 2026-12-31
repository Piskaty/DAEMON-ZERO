import { Fx, M, type Mesh } from './mesh';
import { nose } from './catMuzzle';
import { lipHeight, mouth, mouthCut } from './catJaw';
import { orbitRadius, orbitX, orbitZ } from './catMotion';
import { eyelidSection, lidClearance } from './catEye';
import { catBed, catHead } from './catRig';
import { bell, groom, ivory, mm, skin, spline, tau, type Grid } from './catSculpt';
import { add, cross, lerp, range, random, scale, sub, unit, type Vec } from './space';

// Skull, zygomatic arch, muzzle, jaw. A denser run of loops follows the
// change of slope at the nose stop and the underside of the whisker pads.
// y, half breadth, rostral and caudal extent, in the unposed head frame.
const cheek = [
  [52, 0.2, -15.9, -16.3], [50, 16, -1, -32], [44, 32, 18, -47],
  [34, 45, 34, -55], [26, 51, 42, -59], [18, 55, 47, -61],
  [11, 58, 49.4, -62], [5, 60, 50.1, -62.4], [-1, 62, 50.8, -62],
  [-8, 63.4, 52.3, -61], [-15, 63.3, 55.8, -59], [-20, 62.1, 59.4, -57],
  [-24, 60.3, 62.9, -54], [-27, 57.7, 64, -51], [-31, 54.1, 63.8, -46],
  [-36, 48.5, 63.7, -40], [-40, 43, 62.6, -34], [-42, 40, 60.8, -30],
  [-44, 37, 58.2, -25], [-47, 32, 57.4, -16], [-51, 26, 56.1, -5],
  [-55, 20, 51.8, 7], [-58, 12, 45, 18], [-59, 0.2, 32, 31.7],
] as const;

function skullPoint(s: number, t: number): Vec {
  const row = t * (cheek.length - 1);
  const half = spline(cheek, row, 1);
  const nose = spline(cheek, row, 2), rear = spline(cheek, row, 3);
  const theta = (s - 0.5) * tau;
  const a = 0.5 * Math.sin(theta) - theta;
  const x = half * Math.sin(a) * 1.091, front = Math.cos(a), dx = Math.abs(x);
  const y = lipHeight(46 * t, dx, spline(cheek, row, 0), front);
  const stop = 5.14 * bell(dx / 8.19) * bell((y + 22) / 13.82);
  const brow = 4.7 * bell((dx - 24) / 14) * bell((y - 12.3) / 6.6);
  const r = Math.hypot((dx - 27) / 12.8, (y - 0.223 * (dx - 27)) / 8.6);
  const orbit = -0.91 * bell(r / 1.31) + 1.84 * bell((r - 1.29) / 0.49);
  // Keep the pad below the nostril rim. The upper half rolls toward
  // the bridge. The lower half is rounder and overhangs the upper lip.
  const nares = -4.92 * bell((dx - 5.37) / 3.1) * bell((y + 28.77) / 2.54);
  const pad = 11.54 * bell((dx - 15.8) / 12.12) * bell((y + 33.65) / 8.21);
  const snout = 1.26 * bell((dx - 19.14) / 8.61) * bell((y + 36.14) / 6.27);
  const chin = 2.81 * bell(dx / 15.84) * bell((y + 50.24) / 4.93);
  const arch = 5.2 * bell((dx - 46) / 14.9) * bell((y + 12.21) / 10.1);
  const lip = -2.1 * bell((y + 40 + 3.88 * bell((dx - 11) / 9.5)) / 1.58) * bell(dx / 22);
  const groove = -1.57 * bell(dx / 1.8) * bell((y + 38.1) / 5.51);
  const z = rear + (nose - rear) * (0.5 + 0.5 * front) +
    (stop + brow + orbit + pad + nares + snout + arch + lip + groove + chin) * range(front, 0.03, 0.63);
  return [x, y, z];
}

function head(b: Mesh) {
  b.fx = Fx.CatHead;
  const skull = skin(b, 72, 46, skullPoint, ivory, true, {
    cut: (column, row) => socket(column, row) || mouthCut(column, row),
  });
  groom(b, skull, 4180, 7734, ([x,y,z]) => {
    if (z > 24 && (Math.abs(x) < 34 || y > -13)) return;
    if (z > 11 && y >= 4) return;
    return [x / 42, -0.96, -0.83];
  }, 10.82, 4.43, .31);
  groom(b, skull, 2650, 2015, ([x,y,z]) => {
    if (y > -14 || y < -52 || z < -15 || z > 54) return;
    return [x / 45, -0.93, -0.85];
  }, 11.6, 4.74, .26, 0xfff3cd);
  groom(b, skull, 1200, 9795, ([x,y,z]) => {
    if (y < 19 || z < 12) return;
    return [x / 51, .76, -.84];
  }, 4.2, 1.8, .29);
  // Long guard hairs break the line from the pinna to the shoulder.
  groom(b, skull, 1920, 3925, ([x,y,z]) => {
    if (y > 24 || y < -47 || z > -3) return;
    return [x / 91, -1.2, -.94];
  }, 16.9, 5.15, .31);
  // The two cheek ruffs flare back across the nape, but leave the
  // tear ducts and whisker pads clear.
  groom(b, skull, 9320, 4840, ([x,y,z]) => {
    if (Math.abs(x) < 43 || y > 26 || y < -33 || z < -22 || z > 43) return;
    return [x / 39, -.78, -1.15];
  }, 12.37, 5.38, .26);
  // From the bridge, the grain divides above the stop and turns outward
  // around the eyes. Keep these short hairs off the rings that were cut
  // away for the lids. Grow the whisker beds in a separate, low fan.
  groom(b, skull, 16800, 256, ([x,y,z], u,v) => {
    const dx = Math.abs(x);
    if (z < 12 || y > 45 || y < -22 || socket(Math.floor(u * 72), Math.floor(v * 46))) return;
    if (dx > 39 && y < -9 || y < -18 && dx < 9) return;
    if (y < 0 && dx > 9) return [Math.sign(x) * 1.23, -.46, -.24];
    return [x * .032, 1, -.37];
  }, 4.3, 1.59, .168);
  groom(b, skull, 13200, 748, ([x,y,z]) => {
    if (z < 41 || y > -20 || y < -54 || Math.abs(x) > 46) return;
    if (Math.abs(x) < 11 && y > -43) return;
    if (Math.abs(x) < 22 && Math.abs(y + 40 + 3.88 * bell((Math.abs(x) - 11) / 9.5)) < .792) return;
    if (y < -43) return [x / 13, -1.26, -.21];
    return [Math.sign(x), (y + 27) * .027, -.36];
  }, 4.09, 1.64, .177, 0xfff4e3);
  return skull;
}

// The cheek and brow loops end at the socket. Walk each half of its rim
// from the tear duct towards the temple. The two paths have equal length
// so the lids can share all their inner vertices at full closure.
const bridge = 36, inner = 3, outer = 15, top = 10, bottom = 20;
function socket(column: number, row: number) {
  const across = Math.abs(column + 0.5 - bridge);
  return row >= top && row < bottom && across > inner && across < outer;
}
function rim(skull: Grid, sign: number, lid: number) {
  const y = lid > 0 ? top : bottom;
  const at = (col: number, row: number) => skull[row]![bridge - sign * col]!;
  const border = [];
  for (let j = 16; j !== y; j -= lid) border.push(at(inner,j));
  for (let i = inner; i <= outer; i++) border.push(at(i,y));
  for (let j = y + lid; j !== 14 + lid; j += lid) border.push(at(outer,j));
  return border;
}

// Each eyelid is sewn to its brow or cheek along that exact rim. The
// moving margins slide across a rigid cornea below a narrow waterline.
function eyes(b: Mesh, sign: number, skull: Grid) {
  b.fx = Fx.CatEye;
  const sphere = (x: number, y: number, extra: number): Vec => {
    const z = Math.sqrt(Math.max(0, (orbitRadius + extra) ** 2 - (x - orbitX) ** 2 - y * y));
    return [sign * x, y, orbitZ + z];
  };
  for (const lid of [0, -1, 1]) {
    const colour = lid === 0 ? 0x000000 : lid > 0 ? 0xff0000 : 0x800000;
    const border = lid ? rim(skull, sign, lid) : undefined;
    const cols = border ? border.length - 1 : 40;
    const surface = skin(b, cols, lid ? 16 : 18, (s,t) => {
      const { x, q, seam, top, bottom } = eyelidSection(s);
      if (!border) return sphere(x + .48 * q, bottom + (top - bottom) * t, 0);
      const edge = border[Math.round(s * cols)]!.p;
      if (t === 1) return edge;
      const p = lerp(sphere(x, seam, lidClearance), edge, t);
      // Round the tarsal edge, recess the fold immediately behind it,
      // then carry the much broader cushion of the brow down to the
      // caruncle. The upper and lower paths coincide at the two ends.
      const weight = (1 - q * q) * Math.sin(Math.PI * t);
      const ridge = .69 * bell((t - .073) / .067) * range(t, 0, .058);
      const tissue = lid > 0 ? 1.89 * bell((t - .51) / .46) : 1.57 * bell((t - .41) / .32);
      const fold = .39 * bell((t - .204) / .091);
      const cap = sphere(Math.abs(p[0]), p[1], lidClearance)[2];
      p[2] += weight * (tissue - fold);
      if (cap > orbitZ) p[2] = Math.max(p[2], cap);
      p[2] += ridge;
      return p;
    }, colour, false, { border });
    // Both lids carry a very short nap that changes direction at the
    // fold. Keep the roots clear of the damp margins. Their UVs follow
    // the same plate as the skin, even part way through a blink.
    if (lid) groom(b, surface, 201, 75471 + sign * 334 + lid, ([,y], u,v) => {
      if (v < .131 || v > .971) return;
      const flare = .21 + .381 * (1 - v) + .43 * u;
      const fan = lid > 0 ? .98 - .51 * u : -.87 + .52 * u;
      return [sign * flare, fan, Math.max(-.55, -.003 * y * y)];
    }, 2.67, 1.13, .121, colour | 0x00fc00);
  }
}

// The pinna is a continuous bowl. Loops around its rolled margin turn back
// onto the furred rear of the ear. The base sinks into the skull.
function ear(b: Mesh, sign: number) {
  b.fx = Fx.CatEar;
  const shell = skin(b, 44, 30, (s,t) => {
    const a = tau * (s - 0.5), w = sign * Math.sin(a), front = Math.cos(a);
    const breadth = Math.sqrt(1 - t) * (1 - .385 * t);
    // Henry's pocket turns the outer margin in on itself a little above
    // the temple. The two lobes meet at a narrow notch in the silhouette.
    const pocket = bell((w - 0.94) / 0.18);
    const notch = pocket * (1.87 * bell((t - 0.322) / 0.06) - 1.54 * bell((t - 0.416) / 0.038));
    const root = (1 - range(t, .02, .38)) * (.5 + .5 * w);
    const rim = bell((w + .843) / .163) * bell((t - .67) / .211);
    const tuck = .87 * bell((t - .687 - .063 * sign) / .14);
    const x = 35.6 + 28.83 * t + (31.7 * w + 2.07 * w * w) * breadth + notch - 5.2 * root +
      rim * 1.17 - tuck * (.53 + .47 * w);
    const y = 8.1 + t * (76.4 + sign * 1.27) + (7 - 15.6 * w) * breadth + 1.4 * root;
    const margin = (16.8 + 1.23 * rim) * bell((Math.abs(w) - .878 + .025 * tuck) / .191);
    // The shallow ridge rises on the inside, curves over the dark
    // entrance to the ear, then turns back towards the outer pocket.
    const wall = 6.92 * bell((w + .58 - .31 * t) / .184) * bell((t - .45) / .231);
    const ridge = 11.46 * bell((t - .351 - .071 * w) / .065) * bell((w - .26) / .76);
    const canal = 6.11 * bell((t - .487 + .096 * w) / .12) * bell((w - .16) / .42);
    const concha = (margin + wall + ridge - canal - 18.9 + 6.4 * w * w) * range(front, 0, .54);
    const z = 2.41 - 10.77 * t + (23.3 * front - 4.92 * w + concha) * breadth + notch +
      1.57 * rim + 1.73 * sign * t * t * t;
    return [sign * x, y, z];
  });
  groom(b, shell, 627, 942 + sign, ([,y], u) => {
    if (y < 24 || Math.abs(u - .5) < .117) return;
    return [sign * .26, 1, -.41];
  }, 5.44, 2.13, .221);
  // Fine, curved fans grow in groups. The longer hairs point out from
  // the inner helix, with short, opposing tufts above the notch.
  const rng = random(2130 + sign);
  for (let group = 0; group < 68; group++) {
    const outside = group < 22;
    const j = outside ? 8 + Math.floor(rng() * 12) : 8 + Math.floor(rng() * 17);
    const index = outside ? 26 + Math.floor(rng() * 3) : 15 + Math.floor(rng() * 3);
    const i = sign > 0 ? index : 43 - index;
    const row = shell[j]!, next = shell[j + 1]!, f = rng(), h = j / (shell.length - 1);
    const reach = (outside ? -16.9 : 26.4) * Math.sqrt(1 - h) * (.39 + .63 * rng());
    const taper = 1 - .34 * range(h, .51, .79);
    const slope = (outside ? -1 : 1) * (.97 * rng() - .353 + .413 * (1 - h));
    for (let hair = 0; hair < 4; hair++) {
      const u = f * 0.54 + rng() * 0.46;
      const base = lerp(lerp(row[i]!.p, row[i + 1]!.p, u), lerp(next[i]!.p, next[i + 1]!.p, u), rng());
      const length = reach * (.56 + .75 * rng()) * taper;
      const tip = .93 * (hair - 1.5) + length * slope;
      const width = (.092 + .14 * rng()) * taper;
      const tint = 0xffcc00 | Math.round((63 + 183 * rng()) * taper);
      if (hair < 3) {
        // Each tapered guide also seeds fine, filtered fibres in the
        // close view. Keep the primary tuft seated in the cartilage.
        const n = unit(lerp(row[i]!.n, row[i + 1]!.n, u));
        const stem = add(base, scale(n, -.39));
        const point = mm(add(base, [sign * length, tip + .88, 3.9 + .063 * Math.abs(length)]));
        const edge: Vec = [0, width * .54, width * .31];
        const v = (i + u) / (row.length - 1);
        b.quad(mm(sub(stem, edge)), mm(add(stem, edge)), point, point, tint, M.Fur,
          Fx.CatEar, [v - .001, h, v + .001, h, v, h + .003, v, h + .003], [n, n, n, n]);
        continue;
      }
      skin(b, 1, 2, (s,t) => {
        const w = (s - 0.5) * width * (1 - t * 0.94);
        return [
          base[0] + sign * length * t,
          base[1] + t * (tip + 3.21 * (1 - t)) + w,
          base[2] - .36 + t * (16.88 - 13.91 * t) + w * .68,
        ];
      }, tint, false);
    }
  }
}

// Anchor each follicle on an actual triangle, including at the lip where
// a row is no longer level. The two sides share a diagonal in UV space,
// so mirroring a depth sampled on the other cheek would lift some roots.
function rootDepth(x: number, y: number, skull?: Grid) {
  const depth = (a: Vec, b: Vec, c: Vec) => {
    const ab = sub(b, a), ac = sub(c, a);
    const area = ab[0] * ac[1] - ac[0] * ab[1];
    if (!area) return;
    const u = ((x - a[0]) * ac[1] - (y - a[1]) * ac[0]) / area;
    const v = ((y - a[1]) * ab[0] - (x - a[0]) * ab[1]) / area;
    return u >= 0 && v >= 0 && u + v <= 1 ? a[2] + u * ab[2] + v * ac[2] : undefined;
  };
  const at = (col: number, row: number) => skull?.[row]![col]!.p ?? skullPoint(col/72, row/46);
  let j = 0;
  const row = (j: number) => spline(cheek, j * (cheek.length - 1) / 46, 0);
  while (j < 45 && row(j + 1) > y) j++;
  for (const r of [j, j - 1, j + 1]) {
    for (let i = 0; i < outer; i++) {
      const col = x > 0 ? bridge - i - 1 : bridge + i;
      if (socket(col, r) || mouthCut(col, r)) continue;
      const a = at(col, r), c = at(col + 1, r + 1);
      const z = depth(a, at(col + 1, r), c) ?? depth(a, c, at(col, r + 1));
      if (z !== undefined) return z;
    }
  }
  throw new Error('Whisker root outside cheek');
}
interface Whisker {
  p: Vec;
  delta: Vec;
  r: number;
  end: number;
  u: number;
  v: number;
  pigment: number;
}

function whiskers(sign: number, output: { b: Mesh; skull: Grid } | { guides: Whisker[] }) {
  const { b, skull } = 'b' in output ? output : { b: undefined, skull: undefined };
  if (b) b.fx = Fx.CatFace;
  const rng = random(218 + sign);
  // Four staggered rows of mystacial follicles. The longest vibrissae
  // originate towards the back of the pad. Each row leaves at a different
  // angle and turns downward under its own weight. The last three hairs
  // are the shorter, more upright supraorbital group.
  for (let i = 0; i < 15; i++) {
    const brow = i >= 12, row = Math.floor(i / 3), col = i % 3;
    const x = brow ? 18 + 7.4 * col + 2.8 * rng()
      : 15.6 + col * 5.61 + 1.76 * (row % 2) + 1.63 * rng();
    const y = brow ? 19.2 + 5.18 * rng()
      : -38.2 + row * 4.12 + col * .41 + 1.15 * (rng() - .5);
    const z = rootDepth(sign * x, y, skull) - .42;
    const clipped = (sign < 0 && i === 13) || (sign > 0 && i === 6);
    const growth = brow ? 23 + 23 * rng() : 36.3 + 13.9 * col + 16 * rng() + 8.3 * Math.sin(row);
    const length = growth * (clipped ? .53 : 1);
    const rake = brow ? .29 + .59 * rng() : .012 + .104 * row + .214 * (rng() - .5) + .032 * col;
    const bow = brow ? .21 + .31 * rng() : .301 + .172 * rng() + .028 * col;
    const angle = brow ? .23 + .33 * rng() : .56 - .176 * col + .259 * rng();
    const curl = .52 + .38 * rng();
    const radius = (.134 + .082 * rng()) * (brow ? .63 : .91 + .045 * col);
    const tint = Math.round(92 + 163 * rng());
    const pigmented = (sign > 0 && i === 10) || (sign < 0 && i === 5);
    const pigment = 0xfff400 | (pigmented ? 38 : tint);
    const twist = Math.cos(13.71 * i + sign * .85);
    const centre = (t: number): Vec => {
      const reach = t * length;
      return [
        sign * (x + (brow ? reach * rake : reach)),
        y + reach * ((brow ? 1.02 : rake) - bow * t + .131 * twist * t * t),
        z + reach * (angle - t * curl - .061 * twist * t * t) + 1.66 * (1 - Math.exp(-reach * .32)),
      ];
    };
    // True tapered shafts retain their silhouette when viewed from the
    // side. Transport the thickness frame along the arc, even at the tip.
    const steps = 12;
    const taper = (t: number) => radius * (1 - .691 * t - .204 * t * t);
    if ('guides' in output) {
      const pivot = add(catBed, catHead);
      for (let j = 0; j < steps; j++) {
        const u = j / steps, v = (j + 1) / steps;
        const p = centre(u);
        output.guides.push({ p: add(pivot, mm(p)), delta: mm(sub(centre(v), p)),
          r: taper(u) * .001, end: taper(v) * .001, u, v, pigment: pigment & 255 });
      }
    }
    if (!b) continue;
    const rings = Array.from({ length: steps + 1 }, (_, j) => {
      const t = j / steps;
      const tangent = unit(sub(centre(t + .001), centre(t - .001)));
      const a = unit(cross(tangent, [0, 0, 1]));
      return { p: centre(t), a, c: cross(tangent, a) };
    });
    skin(b, 3, steps, (s,t) => {
      const { p, a, c } = rings[Math.round(t * steps)]!;
      const r = taper(t);
      return add(p, add(scale(a, r * Math.cos(tau * s)), scale(c, r * Math.sin(tau * s))));
    }, pigment);
  }
}

// Reuse the same seeded control points in the worker's opaque mesh and
// the renderer's anti-aliased strand layer. Distances are in metres.
export function whiskerGuides() {
  const guides: Whisker[] = [];
  for (const sign of [-1, 1]) whiskers(sign, { guides });
  return guides;
}

export function face(b: Mesh) {
  const skull = head(b);
  mouth(b, skull);
  nose(b);
  for (const sign of [-1, 1]) {
    eyes(b, sign, skull);
    ear(b, sign);
    whiskers(sign, { b, skull });
  }
}

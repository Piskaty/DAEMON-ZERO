import { Fx, type Mesh } from './mesh';
import { orbitRadius, orbitX, orbitZ } from './catMotion';
import { bell, groom, ivory, skin, spline, tau, type Grid } from './catSculpt';
import { lerp, range, random, type Vec } from './space';

// Skull, zygomatic arch, muzzle, jaw. A denser run of loops follows the
// change of slope at the nose stop and the underside of the whisker pads.
// y, half breadth, rostral and caudal extent, in the unposed head frame.
const cheek = [
  [52, 0.2, -15.9, -16.3], [50, 16, -1, -32], [44, 32, 18, -47],
  [34, 45, 34, -55], [26, 51, 42, -59], [18, 55, 47, -61],
  [11, 58, 49.4, -62], [5, 60, 50.1, -62.4], [-1, 62, 50.8, -62],
  [-8, 64.8, 52.3, -61], [-15, 66, 55.8, -59], [-20, 65, 59.4, -57],
  [-24, 63, 62.9, -54], [-27, 60, 64, -51], [-31, 55.5, 63.8, -46],
  [-36, 49, 63.7, -40], [-40, 43, 62.6, -34], [-42, 40, 60.8, -30],
  [-44, 37, 58.2, -25], [-47, 32, 57.4, -16], [-51, 26, 56.1, -5],
  [-55, 20, 51.8, 7], [-58, 12, 45, 18], [-59, 0.2, 32, 31.7],
] as const;

function head(b: Mesh) {
  b.fx = Fx.CatHead;
  const skull = skin(b, 72, 46, (s,t) => {
    const row = t * (cheek.length - 1);
    const y = spline(cheek, row, 0), half = spline(cheek, row, 1);
    const nose = spline(cheek, row, 2), rear = spline(cheek, row, 3);
    const theta = (s - 0.5) * tau;
    const a = 0.5 * Math.sin(theta) - theta;
    const x = half * Math.sin(a) * 1.091, front = Math.cos(a), dx = Math.abs(x);
    const stop = 5.41 * bell(dx / 9) * bell((y + 22) / 14);
    const brow = 4.7 * bell((dx - 24) / 14) * bell((y - 12.3) / 6.6);
    const r = Math.hypot((dx - 27) / 12.8, (y - 0.223 * (dx - 27)) / 8.6);
    const orbit = -0.91 * bell(r / 1.31) + 1.84 * bell((r - 1.29) / 0.49);
    const pad = 10.3 * bell((dx - 15.3) / 11.65) * bell((y + 33) / 9.18);
    const arch = 5.2 * bell((dx - 46) / 14.9) * bell((y + 12.21) / 10.1);
    const lip = -2.1 * bell((y + 40 + 3.88 * bell((dx - 11) / 9.5)) / 1.58) * bell(dx / 22);
    const groove = -1.1 * bell(dx / 1.8) * bell((y + 38.1) / 6);
    const z = rear + (nose - rear) * (0.5 + 0.5 * front) +
      (stop + brow + orbit + pad + arch + lip + groove) * range(front, 0.03, 0.63);
    return [x, y, z];
  }, ivory, true, { cut: socket });
  groom(b, skull, 4180, 7734, ([x,y,z]) => {
    if (z > 24 && (Math.abs(x) < 34 || y > -13)) return;
    if (z > 11 && y >= 4) return;
    return [x / 42, -0.96, -0.83];
  }, 10.82, 4.43, .43);
  groom(b, skull, 2650, 2015, ([x,y,z]) => {
    if (y > -14 || y < -52 || z < -15 || z > 54) return;
    return [x / 45, -0.93, -0.85];
  }, 12.3, 5.12, .37, 0xfff3cd);
  groom(b, skull, 1200, 9795, ([x,y,z]) => {
    if (y < 19 || z < 12) return;
    return [x / 51, .76, -.84];
  }, 4.2, 1.8, .29);
  // Long guard hairs break the line from the pinna to the shoulder.
  groom(b, skull, 1920, 3925, ([x,y,z]) => {
    if (y > 24 || y < -47 || z > -3) return;
    return [x / 91, -1.2, -.94];
  }, 17.45, 5.53, .49);
  // The two cheek ruffs flare back across the nape, but leave the
  // tear ducts and whisker pads clear.
  groom(b, skull, 9320, 4840, ([x,y,z]) => {
    if (Math.abs(x) < 43 || y > 26 || y < -33 || z < -22 || z > 43) return;
    return [x / 39, -.78, -1.15];
  }, 12.37, 5.74, .36);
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
    const cols = border ? border.length - 1 : 32;
    skin(b, cols, lid ? 10 : 14, (s,t) => {
      const q = 2 * s - 1;
      const shape = Math.max(0, 1 - q * q);
      const x = 25.74 + 11.94 * q + 1.04 * shape;
      const seam = 2.15 * q - 0.13 - 0.24 * shape;
      if (!border) return sphere(x + .56 * q, seam + (-7.82 + 17.93 * t) * shape ** .61, 0);
      const edge = border[Math.round(s * cols)]!.p;
      if (t === 1) return edge;
      const p = lerp(sphere(x, seam, 0.56), edge, t);
      const cap = sphere(Math.abs(p[0]), p[1], 0.56)[2];
      p[2] = Math.max(p[2], cap) + 1.06 * Math.sin(Math.PI * t);
      return p;
    }, colour, false, { border });
  }
}

// The pinna is a continuous bowl. Loops around its rolled margin turn back
// onto the furred rear of the ear. The base sinks into the skull.
function ear(b: Mesh, sign: number) {
  b.fx = Fx.CatEar;
  const shell = skin(b, 40, 28, (s,t) => {
    const a = tau * (s - 0.5), w = sign * Math.sin(a), front = Math.cos(a);
    const breadth = Math.sqrt(1 - t) * (1 - 0.35 * t);
    // Henry's pocket turns the outer margin in on itself a little above
    // the temple. The two lobes meet at a narrow notch in the silhouette.
    const pocket = bell((w - 0.94) / 0.18);
    const notch = pocket * (1.87 * bell((t - 0.322) / 0.06) - 1.54 * bell((t - 0.416) / 0.038));
    const root = (1 - range(t, .02, .38)) * (.5 + .5 * w);
    const x = 35.6 + 28.9 * t + (30.4 * w + 2.15 * w * w) * breadth + notch - 5.2 * root;
    const y = 8.1 + t * (72.8 + sign * 1.2) + (7 - 16.4 * w) * breadth + 1.4 * root;
    const margin = 14.6 * bell((Math.abs(w) - 0.866) / 0.218);
    const ridge = 10.7 * bell((t - 0.376 - 0.074 * w) / 0.061) * bell((w - 0.27) / 0.74);
    const canal = 5.9 * bell((t - 0.493 + 0.11 * w) / 0.105) * bell((w - 0.15) / 0.47);
    const concha = (margin + ridge - canal - 17.5 + 6.1 * w * w) * range(front, 0, 0.5);
    const z = 1.1 - 12.6 * t + (23.7 * front - 7.3 * w + concha) * breadth + notch;
    return [sign * x, y, z];
  });
  groom(b, shell, 450, 942 + sign, ([,y], u) => {
    if (y < 23 || Math.abs(u - 0.5) < 0.12) return;
    return [sign * 0.32, 1, -0.34];
  }, 5.37, 2.34, 0.42);
  // Fine, curved fans grow in groups. The longer hairs point out from
  // the inner helix, with short, opposing tufts above the notch.
  const rng = random(2130 + sign);
  for (let group = 0; group < 56; group++) {
    const outside = group < 16;
    const j = outside ? 9 + Math.floor(rng() * 8) : 8 + Math.floor(rng() * 16);
    const index = outside ? 24 + Math.floor(rng() * 2) : 13 + Math.floor(rng() * 3);
    const i = sign > 0 ? index : 39 - index;
    const row = shell[j]!, next = shell[j + 1]!, f = rng(), h = j / (shell.length - 1);
    const reach = (outside ? -17.9 : 27.1) * Math.sqrt(1 - h) * (0.36 + 0.62 * rng());
    const slope = (outside ? -1 : 1) * (1.01 * rng() - .22 + .29 * (1 - h));
    for (let hair = 0; hair < 4; hair++) {
      const u = f * 0.54 + rng() * 0.46;
      const base = lerp(lerp(row[i]!.p, row[i + 1]!.p, u), lerp(next[i]!.p, next[i + 1]!.p, u), rng());
      const length = reach * (0.67 + 0.61 * rng()), tip = 1.83 * (hair - 1.5) + length * slope;
      const width = 0.13 + 0.17 * rng();
      const tint = 0xffcc00 | Math.round(63 + 183 * rng());
      skin(b, 1, 2, (s,t) => {
        const w = (s - 0.5) * width * (1 - t * 0.94);
        return [
          base[0] + sign * length * t,
          base[1] + t * (tip + 3.21 * (1 - t)) + w,
          base[2] - 0.49 + t * (10.4 - 9.79 * t) + w * 0.68,
        ];
      }, tint, false);
    }
  }
}

// Modelled nose leather, including its sagittal groove and both nostril
// wings. The lower edge follows the mouth up into the paired muzzle pads.
const leather = [
  [-22, 1, 66.6, 62], [-23.6, 7.7, 69.8, 62], [-25.7, 10.48, 71.2, 62],
  [-28.38, 9.63, 71.1, 61], [-29.78, 6.98, 70.7, 60],
  [-32.44, 4.11, 69.69, 61], [-35.8, 2, 67.48, 62], [-36.5, 0.18, 66, 63],
];
function nose(b: Mesh) {
  b.fx = Fx.CatFace;
  skin(b, 36, 18, (s,t) => {
    const r = t * (leather.length - 1), a = tau * (s - 0.5);
    const y = spline(leather, r, 0), x = spline(leather, r, 1) * Math.sin(a);
    const rear = spline(leather, r, 3), front = spline(leather, r, 2);
    const wing = bell((Math.abs(x) - 7.74) / 2.51) * bell((y + 26) / 1.88);
    const cleft = bell(x / 0.86);
    const nares = bell((Math.abs(x) - 6.4) / 2.38) * bell((y + 29.8 - .57 * (Math.abs(x) - 5)) / 1.28);
    return [x, y, rear + (front - rear) * (0.5 + 0.5 * Math.cos(a)) + 1.25 * wing - .62 * cleft - 1.44 * nares];
  }, 0xd37f65);
  for (const sign of [-1, 1]) {
    skin(b, 9, 3, (s,t) => {
      const x = 4.2 + 5.6 * s, y = -30.62 + 3.6 * Math.sqrt(s) + 1.6 * (t - 0.5) * Math.sin(Math.PI * s);
      return [x * sign, y, 70.12 - 0.31 * (x - 4.2)];
    }, 0x4f221d, false);
  }
}

// Locate every follicle on the sculpt, including the longer brow hairs.
// The inner end starts just below the skin in the head's bind pose.
function rootDepth(skull: Grid, x: number, y: number) {
  let j = 0;
  while (skull[j + 1]![bridge]!.p[1] > y) j++;
  const upper = skull[j]!, lower = skull[j + 1]!;
  const t = (y - upper[bridge]!.p[1]) / (lower[bridge]!.p[1] - upper[bridge]!.p[1]);
  const at = (col: number) => lerp(upper[col]!.p, lower[col]!.p, t);
  let a = at(bridge);
  for (let col = bridge - 1; col >= 0; col--) {
    const p = at(col);
    if (p[0] >= x) return lerp(a, p, (x - a[0]) / (p[0] - a[0]))[2];
    a = p;
  }
  throw new Error('Whisker root outside cheek');
}
function whiskers(b: Mesh, sign: number, skull: Grid) {
  b.fx = Fx.CatFace;
  const rng = random(218 + sign);
  const strand = random(3212 + sign);
  for (let i = 0; i < 17; i++) {
    const brow = i > 12, lip = !brow && i < 3;
    const k = i / 12;
    const x = brow ? 17 + 17 * rng() : 12.4 + 10.7 * rng();
    const y = brow ? 18.21 + 5.37 * rng() : -39.8 + 11.6 * k + rng() * 2.4;
    const z = rootDepth(skull, x, y) - 1.39;
    const length = (0.61 + 0.47 * rng()) * (brow ? 45 : lip ? 52 : 87);
    const rake = brow ? 0.26 + 0.82 * rng() : 0.52 * (k - 0.29) + 0.26 * (rng() - 0.5);
    const bow = brow ? 0.33 + 0.33 * rng() : 0.19 + 0.47 * rng();
    const angle = 0.19 + 0.59 * rng();
    const curl = 0.52 + rng() * 0.55;
    const width = (0.405 + rng() * 0.238) * (brow ? 0.73 : 1);
    const taper = .71 + .21 * strand();
    const pigment = 0xfff400 | Math.round(44 + 211 * strand());
    skin(b, 1, 11, (s,t) => {
      const reach = t * length;
      const w = (s - 0.5) * width * (1 - taper * t);
      return [
        sign * (x + (brow ? reach * rake + w : reach)),
        y + (brow ? reach * (1.43 - bow * t) : reach * (rake - bow * t) + w),
        z + reach * (angle - t * curl) + w * 0.59,
      ];
    }, pigment, false);
  }
}

export function face(b: Mesh) {
  const skull = head(b);
  nose(b);
  for (const sign of [-1, 1]) {
    eyes(b, sign, skull);
    ear(b, sign);
    whiskers(b, sign, skull);
  }
}

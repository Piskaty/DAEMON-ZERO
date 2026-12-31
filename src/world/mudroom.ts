import { dye, horizon } from './fabric';
import { type Mesh, Fx, M } from './mesh';
import { type Vec, add, cross, lerp, random, range, scale, sub, unit } from './space';

const welt = 0x965833, rubber = 0x282321, lining = 0x2a211e, lace = 0x96815e;
const tau = Math.PI * 2;
const segments = 28;
function arc(points: Vec[], handles: [Vec, Vec, Vec], n = 7) {
  const a = points.at(-1)!;
  const [b, c, d] = handles;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const m = lerp(b, c, t);
    points.push(lerp(lerp(lerp(a, b, t), m, t), lerp(m, lerp(c, d, t), t), t));
  }
}
type Section = [height: number, halfWidth: number, toe: number, heel: number, color: number];

// Cross sections through a work boot. The ball of the foot leads on the
// medial side. The rise up the instep and forward pitch of the tongue
// are independent of the height of the heel counter.
const lower: Section[] = [
  [.008, .059, -.158, .132, rubber], [.012, .064, -.16, .134, rubber],
  [.021, .064, -.16, .134, 0x41332c], [.027, .063, -.159, .133, 0x31251d],
  [.029, .059, -.156, .131, welt], [.034, .059, -.156, .131, 0x452a1e],
  [.035, .057, -.153, .13, 0x70412b], [.043, .057, -.153, .13, 0x79462a],
  [.057, .055, -.148, .13, 0x895033], [.072, .053, -.132, .129, 0x814729],
  [.081, .052, -.108, .128, 0x7d4428], [.086, .051, -.076, .127, 0x7d4327],
  [.093, .05, -.047, .126, 0x7b432a], [.108, .047, -.021, .124, 0x794029],
  [.138, .046, .003, .12, 0x72402b], [.148, .047, .012, .119, 0x784226],
  [.16, .045, .013, .118, 0x693822], [.177, .048, .012, .121, 0x79442b],
  [.203, .052, .009, .124, 0x7d492c], [.208, .052, .009, .124, 0x4d3021],
  [.212, .054, .007, .127, 0x463630], [.226, .055, .006, .129, 0x554435],
  [.23, .052, .008, .127, 0x554334], [.231, .044, .014, .12, 0x382d25],
  [.222, .042, .016, .118, lining], [.197, .042, .016, .119, lining],
  [.116, .03, .041, .111, 0x120e0d], [.114, .0001, .075, .0751, lining],
];

function boot(b: Mesh, side: number) {
  const skew = side === 1 ? .019 : -.012;
  const point = (angle: number, row: number): Vec => {
    const [y, w, toe, heel] = lower[row]!;
    const c = Math.cos(angle), s = Math.sin(angle), t = (1 - c) * .5;
    const round = (z: number) => Math.sign(z) * Math.pow(Math.abs(z), .736);
    const z = .5 * (heel + toe - (heel - toe) * round(c));
    const rise = .013 * Math.max(0, -z / .157) ** 4;
    const ankle = Math.max(0, (y - .126) / .105);
    const bend = .0037 * Math.cos(5 * angle + 52 * y) * Math.sin(17 * t);
    const tuck = row > 7 && row < 20 ? bend : 0;
    const x = w * round(s) * (1 - .15 * t - .092 * Math.sin(t * Math.PI) ** 6);
    return [x + side * (.008 * c * (1 - ankle) + .008 * t * t * ankle) + s * tuck + skew * ankle,
      y + rise + ankle * (.012 * c + .006 * Math.sin(angle * 3 + side)) + tuck, z - c * tuck];
  };
  const rows = lower.map((_, j) => Array.from({ length: segments }, (_, i) => point(tau * i / segments, j)));
  const normals = rows.map((row, j) => row.map((p, i) => {
    const axis = sub(rows[j + 1]?.[i] ?? p, rows[j - 1]?.[i] ?? p);
    const across = sub(row[(i + 1) % segments]!, row[(i + segments - 1) % segments]!);
    return unit(cross(axis, across));
  }));
  for (let j = 0; j + 1 < lower.length; j++) for (let i = 0; i < segments; i++) {
    const k = (i + 1) % segments;
    const r = rows[j]!, e = rows[j + 1]!, n = normals[j]!, m = normals[j + 1]!;
    b.quad(r[i]!, e[i]!, e[k]!, r[k]!, lower[j]![4], M.Leather, Fx.None, undefined, [n[i]!, m[i]!, m[k]!, n[k]!]);
  }
  for (let j = 0; j < 11; j++) {
    const z = -.127 + j * .024, lift = .013 * Math.max(0, -z / .157) ** 4;
    const width = j < 1 ? .084 : j > 8 ? .081 : .094;
    for (const k of [-1, 1]) b.box(k * width * .249, .006 + lift, z + k * .002,
      width * .474, .012, .016, rubber, M.Leather);
  }

  // Welt stitches interrupted at the heel and darkened in the creases.
  for (let i = 0; i < 68; i++) {
    const stitch = (a: number) => {
      const t = a * tau / 68, v = point(t, 5);
      v[0] += .00061 * Math.sin(t);
      v[2] -= .00055 * Math.cos(t);
      return v;
    };
    b.rod(stitch(i), stitch(i + .55), .00056, 0xbf9261, M.Cloth, 4);
  }
  const lines = [9, 12, 13, 14, 16, 17, 18, 20];
  const eyelet = (s: number, i: number): Vec => {
    const r = lines[i]!;
    const p = point(s * (.416 + i * .013), r);
    return [p[0], p[1] + (i <= 2 ? .003 : .0006), p[2] - .003];
  };
  const seam = Array.from({ length: 19 }, (_, j): Vec => {
    const u = j / 18 * 2 - 1;
    return [.054 * u + .0063 * side, .044 + .044 * Math.sqrt(1 - u * u), -.089 + .016 * u * u];
  });
  b.wire(seam, .0011, 0x563622, M.Leather, 5);
  for (const s of [-1, 1]) {
    const edge = lines.map((_, i) => eyelet(s, i));
    b.wire(edge, .0031, 0x512d1c, M.Leather, 5);
    for (let i = 1; i < edge.length; i++) {
      const a = edge[i]!;
      const end: Vec = [a[0], a[1] + (i < 3 ? .002 : 0), a[2] - .0021];
      b.rod(a, end, .0051, 0xb98d50, M.Steel, 7);
      if (i > (side === 1 ? 5 : 6)) continue;
      const e = eyelet(-s, i - 1);
      const knot = lerp(a, e, .49);
      knot[1] += i < 4 ? .0038 - .0009 * s : 0;
      knot[2] -= .0175 + .0036 * s;
      b.curve(end, knot, e, .00187, lace, M.Cloth, 4);
    }
    const a = eyelet(s, side === 1 ? 5 : 6);
    const hang = (.065 + .008 * side * s) * s, trail = .077 + .022 * s - .014 * side;
    const loose: Vec[] = [a];
    arc(loose, [[a[0] + .035 * s, a[1] + .009, -.009],
      [hang, a[1] - .042, -.034], [hang, .079, -.048]], 9);
    arc(loose, [[hang, .033, -.054], [hang, .002, -.055], [hang + .019 * s, .002, -trail]]);
    arc(loose, [[hang + .052 * s, .002, -2 * trail + .055],
      [hang - .011 * s, .002, -.181], [hang - .042 * s, .002, -.181 - .018 * side * s]], 10);
    const end = loose.at(-1)!;
    b.wire(loose, .00165, lace, M.Cloth, 5);
    b.rod(end, [end[0] - .012 * s, .002, end[2] - .007 * side * s], .00195, lining, M.Leather, 6);
  }
  const loop: Vec[] = [];
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI * 1.94;
    loop.push([skew + side * .005, .217 - .032 * Math.cos(a), .129 + .011 * Math.sin(a)]);
  }
  for (let i = 0; i + 1 < loop.length; i++) {
    const a = loop[i]!, e = loop[i + 1]!;
    b.quad(a, e, [e[0] + .014, e[1], e[2]], [a[0] + .014, a[1], a[2]], 0xa57941, M.Cloth);
  }
}

export function workBoots(b: Mesh) {
  umbrella(b);
  satchel(b);
  b.at([.267, 0, 2.59], -.792);
  boot(b, -1);
  b.at([.521, 0, 2.716], -.132);
  boot(b, 1);
  b.at([0, 0, 0]);
  // Specks of old ballast on the walk back from the station.
  const rand = random(1884);
  for (let i = 0; i < 26; i++) {
    const r = .001 + .0021 * rand();
    const x = .166 + .531 * rand(), z = 2.318 + rand() * .329;
    b.rod([x, r, z], [x + r * rand(), r * 1.15, z + r * 1.27], r, 0x4c3a2e, M.Plaster, 4);
  }
}

type Cut = {
  around: number;
  height: number;
  island: number;
  contact?: (p: Vec, a: number, t: number) => number;
};

// A circular pattern swept from hem to hanger. Fold both sides about the
// back seam. The grain follows the sewn piece rather than the wall axes.
function drape(b: Mesh, count: number, rows: number, point: (angle: number, u: number) => Vec,
  color: (row: number, slice: number) => number, cut?: Cut) {
  const shape = Array.from({ length: rows + 1 }, (_, j) =>
    Array.from({ length: count }, (_, i) => point(i * tau / count, j / rows)));
  const normals = shape.map((row, j) => row.map((p, i) => {
    const axis = sub(shape[j + 1]?.[i] ?? p, shape[j - 1]?.[i] ?? p);
    const tangent = sub(row[(i + 1) % count]!, row[(i + count - 1) % count]!);
    return unit(cross(axis, tangent));
  }));
  // Crease occlusion in the stitched fabric is smaller than the room's
  // indirect-light voxels. Integrate the visible arc at each fold once.
  const exposure = shape.map((row, j) => row.map((p, i) => {
    const n = normals[j]![i]!;
    let blocked = 0;
    for (const sign of [-1, 1]) {
      blocked += Math.max(horizon(p, n, row[(i + count + sign) % count]!),
        horizon(p, n, row[(i + count + 3 * sign) % count]!));
      blocked += Math.max(horizon(p, n, shape[j + sign]?.[i] ?? p),
        horizon(p, n, shape[j + 3 * sign]?.[i] ?? p));
    }
    return (1 - .36 * blocked) * (cut?.contact?.(p, i * tau / count, j / rows) ?? 1);
  }));
  for (let j = 0; j < rows; j++) for (let i = 0; i < count; i++) {
    const k = (i + 1) % count;
    const r = shape[j]!, e = shape[j + 1]!, n = normals[j]!, m = normals[j + 1]!;
    const tint = color(j, i), lo = exposure[j]!, hi = exposure[j + 1]!;
    let uv: number[] | undefined;
    if (cut) {
      const u = (i < count / 2 ? i : i - count) * cut.around / count;
      const w = u + cut.around / count;
      const v = cut.island + j * cut.height / rows, h = v + cut.height / rows;
      uv = [u, v, u, h, w, h, w, v];
    }
    b.quad(r[i]!, e[i]!, e[k]!, r[k]!, tint, M.Cloth, cut ? Fx.Coat : Fx.None, uv, [n[i]!, m[i]!, m[k]!, n[k]!],
      [dye(tint, lo[i]!), dye(tint, hi[i]!), dye(tint, hi[k]!), dye(tint, lo[k]!)]);
  }
  // Barycentric attachment keeps pocket flaps, shoulder tape and snaps
  // on the exact rendered triangles, including the inside of a crease.
  return (angle: number, u: number, clearance = 0): Vec => {
    const s = ((angle / tau) % 1 + 1) % 1 * count;
    const t = Math.max(0, Math.min(1, u)) * rows;
    const i = Math.floor(s), k = (i + 1) % count, j = Math.min(rows - 1, Math.floor(t));
    const a = s - i, d = t - j;
    const interpolate = (data: Vec[][]): Vec => {
      const row = data[j]!, hi = data[j + 1]!;
      return d > a
        ? add(add(scale(row[i]!, 1 - d), scale(hi[i]!, d - a)), scale(hi[k]!, a))
        : add(add(scale(row[i]!, 1 - a), scale(row[k]!, a - d)), scale(hi[k]!, d));
    };
    const p = interpolate(shape);
    return clearance === 0 ? p : add(p, scale(unit(interpolate(normals)), clearance));
  };
}

const bell = (v: number) => Math.exp(-v * v);

function tailor(b: Mesh, x: number, index: number) {
  const canvas = index === 1, slicker = index === 0;
  const c = slicker ? 0xbf7332 : canvas ? 0x69816f : 0x505973;
  const band = slicker ? 0x864127 : canvas ? 0x32473b : 0x293342;
  const thread = slicker ? 0xc9844b : canvas ? 0x86977e : 0x717384;
  const hem = canvas ? 1.191 : slicker ? .937 : .628;
  const chest = canvas ? .163 : slicker ? .18 : .188;
  const top = 1.956;
  const hang = canvas ? .049 : slicker ? -.071 : .026;
  const cuffs = (s: number) => canvas ? 1.116 + s * .081 : slicker ? 1.042 - s * .054 : 1.05 + .029 * s;
  const centre = (s: number, t: number): Vec => {
    const cuff = cuffs(s);
    const elbow = bell((t - .411 + .057 * s) * 5.2);
    const d = (canvas ? .15 : slicker ? .174 : .183) - .102 * range(t, .643, 1) + .014 * elbow;
    const pull = index === 3 && s < 0 ? .247 : canvas && s === 1 ? .131 : slicker && s < 0 ? -.021 : .027;
    const loose = 1 - range(t, 0, .61);
    return [x + s * (d - pull * loose) + .017 * Math.sin(6.7 * t + s) + hang * (1 - t),
      cuff + t * (1.856 - cuff),
      2.611 + .103 * t - (.029 + .32 * pull) * loose - .041 * elbow
        + (canvas ? .013 : slicker ? -.021 : 0) * (1 - range(t, .7, 1))];
  };
  // The sleeve blocks part of the room hemisphere on the cloth below,
  // tightening to a shallow dark seam where it joins at the armhole.
  const contact = (p: Vec, a: number, u: number) => {
    const s = p[0] > x ? 1 : -1;
    const t = (p[1] - cuffs(s)) / (1.856 - cuffs(s));
    if (t <= -.04 || t >= 1.08) return 1;
    const arm = centre(s, t);
    const d = (p[0] - arm[0]) ** 2 + (p[2] - arm[2]) ** 2;
    const above = range(t, -.04, .09) * (1 - range(t, .9, 1.08));
    const pocket = (canvas ? .28 : .13) * bell((u - .635) * 23) * bell((Math.sin(a) - .33) * 3);
    return 1 - above * (.59 * (1 - range(d, .0028, .019)) + pocket);
  };
  const front = (a: number, u: number): Vec => {
    const s = Math.sin(a);
    const shoulder = 1 - .712 * range(u, .824, 1.009);
    const twist = .18 * Math.sin(u * 3.2 + index) + .032 * Math.cos(u * 14 + index)
      + (1 - u) * (canvas ? -.42 : slicker ? .21 : .53);
    const wrinkle = .017 * Math.cos(7 * a + u * 2.4 + index)
      + .009 * Math.cos(13 * a - u * 4.1 + .26 * Math.sin(u * 17));
    const sag = Math.sin(a * 2 + u * .59) * .028 + .016 * Math.sin(a * 5 + index)
      + (canvas ? -.071 : slicker ? .04 : .024) * s;
    const cap = .017 * Math.sin(u * 14 + a * 2 + index) * Math.sin(u * Math.PI);
    const waist = 1 - (canvas ? .026 : .084) * Math.sin(u * Math.PI);
    const flare = (1 - range(u, .027, .76)) * (canvas ? -.023 : slicker ? .026 : .041);
    const drag = u - .47 - .208 * Math.sin(a + index) - .047 * Math.sin(3 * a + index);
    const reserve = .023 * bell(16 * drag) - .017 * bell(22 * (drag + .053));
    const collar = .025 * bell((u - .81 + .033 * s) * 10) * Math.sin(9 * a + 8.3 * u);
    const radius = (chest * waist + wrinkle + cap + flare + reserve + collar) * shoulder;
    const fold = .011 * Math.sin(u * 27 + a * 8) * (1 - u);
    return [x + Math.sin(a + twist) * radius + hang * (1 - u) + .013 * Math.sin(u * 4.1 + index),
      hem + (top - hem) * u + sag * (1 - u) + .017 * (1 - u) * s + fold,
      2.744 - Math.cos(a + .66 * twist) * radius * (canvas ? .63 : .658)
        + .022 * Math.sin(u * 6.4 + index) - .036 * range(u, .847, 1)];
  };
  const width = 42, rows = 28;
  const body = drape(b, width, rows, front, j => j === 0 && canvas ? band : c,
    { around: chest * 5.31, height: top - hem, island: 0, contact });
  if (slicker) {
    // The railway coat's safety yoke follows the actual shoulder folds.
    for (const [v, width, tint] of [[.626, .035, 0xd1bb85], [.605, .009, 0x6a4830]] as const) {
      const patch = (k: number, h: number): Vec => {
        const a = k * tau / width;
        return body(a, v + h + .037 * Math.sin(a), .0045);
      };
      for (let i = 1; i < width - 1; i++)
        b.quad(patch(i, 0), patch(i, width), patch(i + 1, width), patch(i + 1, 0), tint, M.Cloth);
    }
  }
  const piece = (begin: number, end: number, a: number, w: number, tilt: number,
    raise: number, width: number, pigment: number, material = M.Cloth) => {
    const edge = (s: number, u: number) => {
      const t = begin + (end - begin) * u;
      const theta = a + tilt * (u - .5) + s * (w * (1 - u) + width * u);
      const p = front(theta, t);
      p[0] += raise * Math.sin(theta);
      p[2] -= raise * Math.cos(theta);
      return p;
    };
    const split = Math.max(3, Math.round((end - begin) * 23));
    for (let k = 0; k < split; k++) {
      const u = k / split, v = (k + 1) / split;
      b.quad(edge(-1, u), edge(-1, v), edge(1, v), edge(1, u), pigment, material);
    }
    return edge;
  };
  // Broad overcoat lapels vs a narrow workwear zipper.
  piece(.017, .837, -.004, canvas ? .055 : .13, .179, .009, .063, band);
  for (const s of [-1, 1]) {
    const welt = piece(canvas ? .221 : .292, canvas ? .328 : .443, s * .76, .079, -.274 * s, .016, .096, band);
    const seam = Array.from({ length: 10 }, (_, j) => welt(s * .75, j / 9));
    b.wire(seam, .00115, thread, M.Cloth, 4);
    if (!canvas) {
      const lapel = piece(.611, .902, s * .365, .032, s * .69, .021, .422, c);
      const edge = Array.from({ length: 12 }, (_, j) => lapel(s, j / 11));
      b.wire(edge, .00232, band, M.Cloth, 4);
    }
    const cuff = canvas ? 1.116 + s * .088 : slicker ? 1.042 - s * .054 : 1.05 + .029 * s;
    const sleeve = (a: number, t: number): Vec => {
      const elbow = Math.exp(-((t - .41 + .046 * s) ** 2) * 27);
      const curl = .0052 * Math.cos(5 * a + 3 * t + index);
      const crease = .013 * Math.cos(42 * t + s + 2.71 * Math.sin(a + .57 * index)) * elbow;
      const w = (.042 + .024 * t + curl + crease) * (1 - .74 * range(t, .887, 1));
      const d = (canvas ? .116 : .129) - .074 * range(t, .672, 1) + .014 * elbow;
      const pull = index === 3 && s < 0 ? .164 : canvas && s === 1 ? .094 : slicker && s < 0 ? -.021 : .031;
      const draped = 1 - range(t, 0, .58);
      return [x + s * (d - pull * draped) + Math.sin(a) * w + .017 * Math.sin(6.7 * t + s) + hang * (1 - t),
        cuff + t * (1.856 - cuff) + .016 * Math.sin(2 * a + index) * (1 - t) + .91 * crease,
        2.621 + .105 * t - (.027 + .31 * pull) * draped - .038 * elbow - Math.cos(a) * w * .77
          + (canvas ? .014 : slicker ? -.035 : 0) * (1 - range(t, .7, 1))];
    };
    drape(b, 20, 24, sleeve, j => j < 2 && canvas ? band : slicker && j === 5 ? 0xd8bc80 : c);
    const stitch = Array.from({ length: 21 }, (_, j) => sleeve(-.241 * s, j / 20));
    b.wire(stitch, .0014, thread, M.Cloth, 4);
    const cuffEdge = Array.from({ length: 25 }, (_, j) => sleeve(tau * j / 24, .081));
    b.wire(cuffEdge, .0023, band, M.Cloth, 4);
    const button = sleeve(-.53, .048);
    b.rod(button, [button[0], button[1], button[2] - .005], .0072, 0xa58152, M.Steel, 7);
  }
  if (canvas) {
    const track = piece(.013, .901, .015, .016, .178, .012, .023, 0x9d8a64, M.Steel);
    const p = track(.41, .823);
    b.box(p[0], p[1], p[2] - .004, .011, .032, .005, 0xb69b6b, M.Steel, .0015);
    piece(.548, .695, .363, .227, .023, .017, .206, 0x3c5143);
    piece(.657, .712, .366, .232, .0, .024, .226, band);
  } else for (let j = 0; j < 5; j++) {
    const p = front(.019, .19 + j * .109);
    b.rod([p[0],p[1],p[2]-.008], [p[0],p[1],p[2]-.018], .0087,
      slicker ? 0xab7846 : 0x756963, M.Steel, 9);
  }
  // Folded collar with a darker inside. The hood is a separate, loose
  // layer, pulled toward the peg and crumpled at the base.
  const neck = (a: number, t: number): Vec => {
    const r = (canvas ? .089 : .115) * (.79 + .15 * Math.sin(a * 3) + .14 * Math.cos(t * 3));
    return [x + Math.sin(a) * r, 1.797 + .135 * t - .055 * Math.cos(a) * t + .017 * Math.sin(a * 2),
      2.692 - Math.cos(a) * r];
  };
  drape(b, 25, 6, neck, j => j === 5 || canvas ? band : c);
  b.wire(Array.from({ length: 28 }, (_, j) => neck(j * tau / 27, 1)), .0033, thread, M.Cloth, 5);
  if (slicker) {
    const hood = (a: number, u: number): Vec => {
      const fold = 1 + .169 * Math.sin(6 * a + u * 8);
      const spread = .002 + .118 * Math.pow(Math.sin(Math.PI * u), .54) * fold;
      return [x + Math.sin(a) * spread - .091 * (1 - u), 1.633 + .321 * u + .023 * Math.sin(3 * a) * spread * 6.,
        2.557 + u * .129 - .024 * Math.sin(u * Math.PI) - .412 * Math.cos(a) * spread];
    };
    drape(b, 24, 14, hood, j => j === 0 ? band : c);
    b.wire(Array.from({ length: 16 }, (_, j) => hood(.28, j / 15)), .0018, thread, M.Cloth, 5);
  }
  const tape: Vec[] = [[x, 1.911, 2.669]];
  arc(tape, [[x - .057, 2.012, 2.69], [x + .029, 2.074, 2.718], [x + .018, 1.91, 2.762]], 12);
  b.wire(tape, .006, band, M.Cloth, 5);
}

export function hangingCoats(b: Mesh) {
  for (let i = 0; i < 4; i++) {
    const x = [-.116, .383, .695, .996][i]!;
    b.rod([x, 1.957, 2.832], [x, 1.957, 2.785], .038, 0x715946, M.Steel, 12);
    b.wire([[x, 1.957, 2.821], [x, 1.931, 2.734], [x, 1.942, 2.688], [x, 1.997, 2.685]],
      .0128, 0xba8e54, M.Steel, 8);
    b.rod([x, 1.991, 2.685], [x, 2.013, 2.684], .017, 0xb48b51, M.Steel, 10);
    if (i !== 2) tailor(b, x, i);
  }
}

// A collapsed umbrella rests against the wardrobe. All rings use the
// same tilted axis, so the ribs meet the ferrule below the loose canopy.
function umbrella(b: Mesh) {
  const brass = 0xb18a54, lacquer = 0x39211b;
  const axis = (h: number, x = 0, z = 0): Vec => [.908 + .317 * h + x, h - .317 * x, 2.541 - .065 * h + z];
  b.rod(axis(.002), axis(.906), .0057, brass, M.Steel, 8);
  b.rod(axis(.044), axis(.069), .013, lacquer, M.Wood, 8);
  const canopy = (a: number, u: number): Vec => {
    const pleat = a + .52 * u * u + .08 * Math.cos(7 * u);
    const ribs = Math.cos(8 * pleat);
    const tie = 1 - .41 * Math.exp(-((u - .704) ** 2) * 157);
    const h = .062 + .724 * u + u ** 6 * (.034 * ribs + .013 * Math.sin(a * 3));
    const r = (.01 + .052 * u + .018 * Math.sin(u * 3.14)) * tie *
      (1 + .235 * ribs + .128 * Math.sin(3 * pleat) + .11 * Math.sin(21 * u + a));
    return axis(h, r * Math.sin(a), -r * Math.cos(a));
  };
  drape(b, 32, 13, canopy, (j, i) => j === 9 ? 0x612520 : i % 4 === 2 ? 0x722527 : 0xb93628);
  for (let k = 0; k < 8; k++) {
    const p = canopy(k * tau / 8 - .58, 1);
    b.rod(p, [p[0] + .003, p[1] + .017, p[2]], .0024, brass, M.Steel, 6);
  }
  const hook: Vec[] = [axis(.891)];
  b.rod(axis(.879), axis(.909), .012, brass, M.Steel, 8);
  for (let i = 0; i <= 16; i++) {
    const a = i * .204;
    hook.push(axis(.962 + .053 * Math.sin(a), .047 * (1 - Math.cos(a))));
  }
  hook.push(axis(.908, .087));
  b.wire(hook, .0117, lacquer, M.Wood, 8);
  const strap = Array.from({ length: 14 }, (_, i) =>
    axis(.856 - .022 * i / 13 + .009 * Math.sin(i), .031 * Math.sin(i * .49), -.015 - .052 * Math.sin(i * .24)));
  b.wire(strap, .0028, lining, M.Leather, 4);
}

// A used canvas shoulder bag, still carrying the return ticket. The
// shoulder strap has slipped behind it and lies in a loose loop on the floor.
function satchel(b: Mesh) {
  const canvas = 0x8e7047, trim = 0x5d3925, pin = 0xc18a46;
  b.at([-.429, 0, 2.641], Math.PI - .155);
  const bag = (a: number, t: number): Vec => {
    const wrinkle = Math.sin(8 * a + t * 5) * .007 + Math.sin(t * 18 + a * 4) * .004;
    const edge = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), .39);
    const w = .21 - .013 * t + wrinkle, depth = .093 - .041 * t + wrinkle;
    return [edge(Math.sin(a)) * w - .017 * t,
      .32 * t - .034 * Math.cos(a) ** 4 * (t * t) + wrinkle * range(t, 0, .16), -edge(Math.cos(a)) * depth - .053 * t];
  };
  drape(b, 22, 9, bag, j => j === 0 ? trim : canvas);
  b.box(-.011, .297, -.059, .38, .022, .107, trim, M.Leather, .011);
  const flap = (j: number, t: number): Vec => {
    const u = j / 8 - 1;
    const turn = range(t, .0, .48) * 1.57;
    const over = Math.max(0, t - .48);
    return [.193 * u - .019 * (1 - t), .269 + .029 * u * u + .058 * Math.cos(turn) - .286 * over,
      -.062 + .09 * Math.sin(turn) + .142 * over + .007 * Math.cos(14 * u + t * 3)];
  };
  for (let j = 0; j < 16; j++) for (let i = 0; i < 7; i++)
    b.quad(flap(j, i / 7), flap(j, (i + 1) / 7), flap(j + 1, (i + 1) / 7), flap(j + 1, i / 7),
      i === 6 ? trim : 0xa18455, M.Cloth);
  const binding: Vec[] = [];
  for (let k = 1; k < 7; k++) binding.push(flap(0, k / 7));
  for (let j = 0; j <= 16; j++) binding.push(flap(j, 1));
  for (let k = 6; k > 0; k--) binding.push(flap(16, k / 7));
  b.wire(binding, .0039, 0x84472c, M.Leather, 5);
  for (let i = 0; i < 55; i++) {
    const stitch = (index: number) => {
      const p = flap(.42 + 15.16 * index / 55, .914);
      p[2] += .0031;
      return p;
    };
    b.rod(stitch(i), stitch(i + .58), .00073, 0xd8ae6d, M.Cloth, 4);
  }
  for (const j of [3, 13]) {
    const point = flap(j, 1);
    b.box(point[0], .109, point[2] + .002, .033, .156, .011, 0x674331, M.Leather, .004);
    b.box(point[0], .094, point[2] + .008, .041, .023, .004, pin, M.Steel);
    b.box(point[0], .094, point[2] + .011, .032, .014, .004, trim, M.Leather);
    b.rod([point[0], .149, point[2]], [point[0], .149, point[2] + .01], .0054, pin, M.Steel, 6);
  }
  const handle: Vec[] = [[-.062, .32, -.039]];
  arc(handle, [[-.059, .401, -.061], [.047, .383, -.074], [.05, .32, -.058]], 10);
  b.wire(handle, .011, trim, M.Leather, 6);
  const loop: Vec[] = [[.191, .246, -.081]];
  arc(loop, [[.261, .258, -.051], [.258, .011, .069], [.252, .006, .157]], 10);
  arc(loop, [[.229, .004, .289], [-.165, .004, .104], [-.227, .004, .212]], 13);
  arc(loop, [[-.312, .004, .36], [-.282, .296, .033], [-.208, .272, -.06]], 11);
  const inner = loop.map(([x, y, z], i): Vec => [x - .018 * Math.sin(i * .21), y + .002, z - .026]);
  for (let j = 1; j < loop.length; j++)
    b.quad(loop[j - 1]!, loop[j]!, inner[j]!, inner[j - 1]!, 0x865b30, M.Leather);
  // A stiff transit-pass sleeve bridges the soft folds in the flap.
  // Its top is open, with the three other sides stitched into the canvas.
  const tag = (x: number, y: number, depth: number): Vec => {
    const h = .203 + .89 * y - .064 * x;
    return [x + .016, h, .028 + (.269 - h) * .497 + .014 + depth];
  };
  const hide = 0x633520, back = 0x3f261b;
  const face = (x: number, y: number, w: number, h: number, depth: number, dye: number) => {
    b.quad(tag(x, y, depth), tag(x + w, y, depth), tag(x + w, y + h, depth),
      tag(x, y + h, depth), dye, M.Leather);
  };
  face(-.082, -.043, .164, .086, 0, back);
  b.plate(tag(0, .003, .0011), .119, .052, 0xe9ca96, M.Print, Fx.None,
    b.atlas.tile('EAST|SINGLE    RIDE'), [1, -.064, .032], [.0, .89, -.442]);
  face(-.082, -.043, .164, .022, .0028, hide);
  for (const side of [-1, 1]) {
    const x = .082 * side;
    face(side > 0 ? .057 : x, -.021, .025, .064, .0028, hide);
    b.quad(tag(x, -.043, .0028), tag(x, -.043, -.023), tag(x, .043, -.023), tag(x, .043, .0028), back, M.Leather);
    for (const top of [-1, 1])
      b.rod(tag(.07 * side, top * .032, .002), tag(.07 * side, top * .032, .0045), .0037, pin, M.Steel, 7);
  }
  b.quad(tag(-.082, -.043, -.023), tag(.082, -.043, -.023), tag(.082, -.043, .0028),
    tag(-.082, -.043, .0028), back, M.Leather);
  b.at([0, 0, 0]);
}

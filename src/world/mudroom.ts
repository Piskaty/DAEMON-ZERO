import { type Mesh, Fx, M } from './mesh';
import { type Vec, cross, lerp, random, range, sub, unit } from './space';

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
  b.at([.5, 0, 2.691], -.368);
  boot(b, -1);
  b.at([.728, 0, 2.615], .105);
  boot(b, 1);
  b.at([0, 0, 0]);
  // Specks of old ballast on the walk back from the station.
  const rand = random(1884);
  for (let i = 0; i < 26; i++) {
    const r = .001 + .0021 * rand();
    const x = .38 + .47 * rand(), z = 2.318 + rand() * .329;
    b.rod([x, r, z], [x + r * rand(), r * 1.15, z + r * 1.27], r, 0x4c3a2e, M.Plaster, 4);
  }
}

// A surface swept from hem to hanger. Use shared tangents across folds,
// but keep separate edge normals where lighter piping catches the lamp.
function drape(b: Mesh, count: number, rows: number, point: (angle: number, u: number) => Vec,
  color: (row: number, slice: number) => number) {
  const shape = Array.from({ length: rows + 1 }, (_, j) =>
    Array.from({ length: count }, (_, i) => point(i * tau / count, j / rows)));
  const normals = shape.map((row, j) => row.map((p, i) => {
    const axis = sub(shape[j + 1]?.[i] ?? p, shape[j - 1]?.[i] ?? p);
    const tangent = sub(row[(i + 1) % count]!, row[(i + count - 1) % count]!);
    return unit(cross(axis, tangent));
  }));
  for (let j = 0; j < rows; j++) for (let i = 0; i < count; i++) {
    const k = (i + 1) % count;
    const r = shape[j]!, e = shape[j + 1]!, n = normals[j]!, m = normals[j + 1]!;
    b.quad(r[i]!, e[i]!, e[k]!, r[k]!, color(j, i), M.Cloth, Fx.None, undefined, [n[i]!, m[i]!, m[k]!, n[k]!]);
  }
}

function tailor(b: Mesh, x: number, index: number) {
  const canvas = index === 1, slicker = index === 0;
  const c = slicker ? 0xb15b30 : canvas ? 0x455b53 : 0x373c4a;
  const band = slicker ? 0x7d3822 : canvas ? 0x273b30 : 0x212933;
  const thread = slicker ? 0xc27d4c : canvas ? 0x698075 : 0x525360;
  const hem = canvas ? 1.109 : slicker ? .88 : .676;
  const chest = canvas ? .133 : slicker ? .154 : .149;
  const top = 1.956;
  const hang = canvas ? -.023 : slicker ? .009 : -.014;
  const front = (a: number, u: number): Vec => {
    const s = Math.sin(a), t = Math.cos(a);
    const shoulder = 1 - .676 * range(u, .841, 1.016);
    const twist = .133 * Math.sin(u * 3.2 + index) + .032 * Math.cos(u * 14 + index);
    const wrinkle = .017 * Math.cos(7 * a + u * 2.4 + index) + .008 * Math.cos(13 * a - u * 4.1 + .26 * Math.sin(u * 17));
    const sag = Math.sin(a * 2 + u * .59) * .028 + .016 * Math.sin(a * 5 + index);
    const cap = .017 * Math.sin(u * 14 + a * 2.41 + index) * Math.sin(u * Math.PI);
    const waist = 1 - (canvas ? .08 : .21) * Math.sin(u * Math.PI);
    const radius = (chest * waist + wrinkle + cap) * shoulder;
    const fold = .008 * Math.sin(u * 27 + a * 8) * (1 - u);
    return [x + Math.sin(a + twist) * radius + hang * (1 - u) + .013 * Math.sin(u * 4.1 + index),
      hem + (top - hem) * u + sag * (1 - u) + .017 * (1 - u) * s + fold,
      2.749 - t * radius * (canvas ? .69 : .741) + .022 * Math.sin(u * 6.4 + index) - .036 * range(u, .847, 1)];
  };
  drape(b, 36, 22, front, j => j === 0 && canvas ? band : c);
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
    const cuff = canvas ? 1.096 + s * .052 : slicker ? 1.079 - s * .019 : 1.095 + .038 * s;
    const sleeve = (a: number, t: number): Vec => {
      const elbow = Math.exp(-((t - .47) ** 2) * 16);
      const curl = .0071 * Math.cos(9 * a + 3 * t + index);
      const crease = .011 * Math.cos(33 * t + s + 2.71 * Math.sin(a + .57 * index)) * elbow;
      const w = (.048 + .008 * t + curl + crease) * (1 - .74 * range(t, .887, 1));
      const d = (canvas ? .146 : .166) - .096 * range(t, .637, 1) - .045 * (1 - range(t, .0, .315));
      const pull = index === 3 && s < 0 ? .09 : canvas && s === 1 ? .074 : 0;
      const draped = 1 - range(t, 0, .58);
      return [x + s * (d - pull * draped) + Math.sin(a) * w + .014 * Math.sin(6.7 * t + s),
        cuff + t * (1.856 - cuff) + .016 * Math.sin(2 * a + index) * (1 - t) + .68 * crease,
        2.614 + .108 * t - (.032 + pull) * draped - .018 * elbow - Math.cos(a) * w * .91
          + (canvas ? .038 : slicker ? -.035 : 0) * (1 - range(t, .7, 1))];
    };
    drape(b, 16, 20, sleeve, j => j < 2 && canvas ? band : c);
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
      const spread = .118 * Math.pow(Math.sin(Math.PI * u), .54) * fold;
      return [x + Math.sin(a) * spread - .037 * (1 - u), 1.616 + .338 * u,
        2.58 + u * .109 - .068 * Math.sin(u * Math.PI) - .622 * Math.cos(a) * spread];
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

import { catBed, catHead } from './catMotion';
import { bell, groom, skin, spline, tau, type Sections } from './catSculpt';
import { face } from './catFace';
import { Fx, type Mesh } from './mesh';
import { add, cross, range, scale, sub, unit, type Vec } from './space';

// Sacrum, haunches, lumbar curve, ribs, shoulder blades and scruff.
// Each transverse loop gives x, the crest and belly heights, the side
// towards the glass and the side towards the player in millimetres.
const spine = [
  [-246, 78, 76, -24, -23], [-241, 104, 45, -49, 5],
  [-226, 136, 16, -69, 30], [-198, 155, -5, -88, 52],
  [-163, 165, -11, -96, 59], [-124, 166, -13, -97, 60],
  [-81, 162, -14, -94, 59], [-47, 158, -11, -89, 54],
  [-15, 158, -9, -84, 54], [19, 161, -6, -78, 58],
  [46, 158, -5, -75, 62], [69, 148, -4, -71, 62],
  [92, 134, -3, -64, 59], [115, 124, -1, -59, 53],
  [138, 118, 6, -49, 48], [158, 109, 23, -29, 34],
  [168, 79, 75, 0, 1],
] as const;

function trunk(b: Mesh) {
  b.fx = Fx.CatBody;
  const hide = skin(b, 48, 56, (s, t) => {
    const row = t * (spine.length - 1);
    const x = spline(spine, row, 0), top = spline(spine, row, 1), low = spline(spine, row, 2);
    const far = spline(spine, row, 3), near = spline(spine, row, 4);
    const theta = tau * (s - 0.5), side = Math.sin(theta), up = Math.cos(theta);
    const thigh = bell((x + 119 - 29 * up) / 66) * bell((up - 0.05) / 0.53);
    const knee = bell((x + 73 + 32 * up) / 26) * bell((up + 0.23) / 0.27);
    const fold = bell((x + 44 + 25 * up - 9 * up * up) / 13) * bell((up + 0.05) / 0.59);
    const blade = bell((x - 48 + 27 * up) / 32);
    const elbow = bell((x - 54 + 16 * up) / 27) * bell((up + 0.36) / 0.46);
    const triceps = bell((x - 27 - 8 * up) / 29) * bell((up - .16) / .64);
    const compression = range(x, -205, -161) * (1 - range(x, 58, 122));
    const y = low + (top - low) * (0.5 + 0.5 * up) + 5.2 * blade * bell((side - 0.43) / 0.33);
    // The compressed underside broadens at the contact patch. The stifle
    // rolls over the flank and the far shoulder sits behind the near one.
    const delta = 15.4 * thigh + 11.6 * knee - 12.7 * fold + 9.4 * elbow + 6.3 * triceps;
    const z = far + (near - far) * (0.5 + 0.5 * side) + Math.max(0, side) * delta +
      side * (0.9 + 3.9 * compression) * bell((y - 19) / 21);
    return [x, Math.max(0.39, y), z];
  });
  groom(b, hide, 4610, 4386, ([x,y,z]) => {
    if (y < 6 || (x > 87 && y < 36)) return;
    const ruff = range(x, 13, 118);
    return [-1 + 0.81 * ruff, -0.5 - 1.1 * ruff, (z + 16) * 0.007];
  }, 11.6, 5.1, .58);
  groom(b, hide, 2080, 7432, ([x,y,z]) => {
    if (y < 6 || y > 141 || x < 42) return;
    return [-0.19, -1.6, (z + 16) * 0.011];
  }, 14.8, 7.8, .53, 0xffedde);
  // The short fur changes direction over the scapula. Comb longer,
  // finer strands down the folds that meet the elbow and sleeping cheek.
  groom(b, hide, 12400, 12831, ([x,y,z]) => {
    if (y < 24 || y > 141 || x < 12 || x > 117 || z < 22) return;
    return [.12 + .75 * range(y, 36, 112), -1.1, .25];
  }, 13.8, 5.2, .38);
}

// A parallel transported polar frame prevents 180° twists along the tail
// tip. Radius changes and the flattened contact edge affect the normals.
function sweep(b: Mesh, knots: Sections, rings: number, sides: number, pads = 0) {
  const centre = (at: number): Vec => [spline(knots, at, 0), spline(knots, at, 1), spline(knots, at, 2)];
  const end = knots.length - 1;
  let up: Vec = [0, 1, 0];
  // The toe loops need a level base. Transport their frame from the
  // pads towards the elbow so the wrist can arc down onto the board.
  const frames = Array.from({ length: rings + 1 }, (_, j) => {
    const t = (pads ? rings - j : j) * end / rings;
    const tangent = unit(sub(centre(Math.min(end, t + 0.013)), centre(Math.max(0, t - 0.013))));
    const side = unit(cross(tangent, up));
    up = cross(side, tangent);
    return { p: centre(t), tangent, up, side, height: spline(knots, t, 3), width: spline(knots, t, 4) };
  });
  if (pads) frames.reverse();
  return skin(b, sides, rings, (s,t) => {
    const { p, up, side, tangent, height, width } = frames[Math.round(t * rings)]!;
    if (t === 1 && !pads) return p;
    const theta = tau * (s - 0.5), a = Math.cos(theta), d = Math.sin(theta);
    const v = add(add(p, scale(up, height * a)), scale(side, width * d));
    if (pads && t > .53) {
      // Across the metacarpals the rings turn into a pair of opposed
      // arches. They close along the scalloped ends of all four toes.
      // A round tube pinched off at a point loses these furrows in profile.
      const finger = d * 2.13;
      const line = Math.max(-1, Math.min(1, Math.round(finger)));
      const groove = bell((finger - line) * (4.38 + .29 * line));
      const pressure = range(t, .59, .79);
      const toe = range(t, .60, .85);
      // The centre toes bear most of the weight. The outer and inner
      // digits are shorter and diverge, mirrored between the forefeet.
      const inside = pads === 2 ? -finger : finger;
      const crease = 2.06 * groove + 1.84 * finger * finger + .91 * inside;
      const projection = toe * (2.96 - crease + .78 * Math.sin(inside * 2.76));
      v[0] += tangent[0] * projection;
      v[2] += tangent[2] * projection;
      v[1] += height * (Math.sign(a) * Math.abs(a) ** .68 - a) * pressure;
      v[1] += height * pressure * a * (.049 - .157 * groove + .049 * inside);
    }
    if (pads || v[2] < 95) v[1] = Math.max(0.41, v[1]);
    return v;
  }, pads === 2 ? 0x80ffff : 0xffffff);
}

function forelegs(b: Mesh) {
  b.fx = Fx.CatPaw;
  const wrists = [
    [
      [18, 87, 16, 22, 22], [28, 62, 33, 34, 32], [40, 43, 48, 34, 31],
      [56, 29, 57, 29, 27], [78, 22, 61, 23.5, 24], [102, 20, 63, 19, 20],
      [121, 18, 65, 17.6, 20], [136, 16, 67, 16.9, 22.8], [149, 14, 68, 15, 23.5],
      [158, 13, 69, 12.1, 23], [163, 12.8, 69.5, 7.2, 22.3], [165, 12.8, 69.7, 0, 21],
    ],
    [
      [99, 82, -19, 21, 21], [119, 54, -24, 32, 29], [133, 34, -22, 28, 27],
      [146, 23, -16, 25, 24], [153, 20, -8, 21, 21], [159, 19, 2, 18, 19],
      [165, 18, 13, 17.8, 20], [174, 16, 24, 16.9, 22.8], [183, 14, 33, 15, 23.5],
      [189, 13, 39, 12.1, 23], [193, 12.8, 43, 7.2, 22.3], [195, 12.8, 45, 0, 21],
    ],
  ];
  for (const [i, wrist] of wrists.entries()) {
    // The effect is shared. The red channel selects the planted forefoot
    // so the guard hairs and skin follow the same weight transfer.
    const skin = sweep(b, wrist, 31, 48, i + 1);
    groom(b, skin, 1330, 327 + i, ([,y], _u,v) =>
      y < 5 || v > .98 ? undefined : [1, -.53, i ? .8 : .16], 7.2, 2.68, .34, i ? 0x80f3cd : 0xfff3cd);
  }
}

function tail(b: Mesh) {
  b.fx = Fx.CatTail;
  const skin = sweep(b, [
    [-194, 89, -29, 12, 14], [-230, 57, 7, 23, 23],
    [-222, 29, 44, 23, 22], [-186, 22, 61, 22, 22],
    [-131, 18, 73, 19.9, 21], [-81, 17, 74, 19.5, 20],
    [-38, 19, 66, 20, 20], [-1, 21, 76, 19, 19],
    [24, 15, 104, 18.5, 18.5], [38, -15, 122, 17.3, 17.6],
    [42, -49, 129, 16.4, 16.1], [51, -74, 132, 15.9, 15.3],
    [71, -88, 129, 15.1, 14.5], [88, -89, 124, 11.6, 11.1], [101, -83, 121, 0.4, 0.4],
  ], 56, 24);
  groom(b, skin, 2210, 4567, ([,y], _u, t) => (y < 5 && t < 0.53) ? undefined :
    [0.83 - range(t, 0.57, 0.7) * (1 - range(t, 0.82, 0.94)), -range(t, 0.4, 0.62), 0.07],
  8.6, 4.18, 0.45);
  groom(b, skin, 1460, 419, ([,y], _u, t) =>
    y > -25 || t < .76 ? undefined : [1, -1.3 + 1.94 * range(t, .77, .98), -.19], 9.2, 4.55, .33);
}

export function sleepingCat(b: Mesh) {
  b.at(catBed);
  trunk(b);
  tail(b);
  forelegs(b);
  b.at(add(catBed, catHead));
  face(b);
  b.fx = Fx.None;
  b.at([0, 0, 0]);
}

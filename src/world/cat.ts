import { catBed, catHead } from './catMotion';
import { bell, groom, skin, spline, tau, type Sections } from './catSculpt';
import { forelegSections, tailSections } from './catRig';
import { face } from './catFace';
import { Fx, type Mesh } from './mesh';
import { add, cross, range, scale, sub, unit, type Vec } from './space';

// Sacrum, haunches, lumbar curve, ribs, shoulder blades and scruff.
// Each transverse loop gives x, the crest and belly heights, the side
// towards the glass and the side towards the player in millimetres.
const spine = [
  [-245, 73, 72, -20, -19], [-241, 97, 39, -43, 6],
  [-228, 123, 17, -63, 26], [-207, 142, -3, -79, 45],
  [-175, 155, -9, -92, 54], [-141, 161, -13, -96, 56],
  [-99, 161, -14, -94, 55], [-66, 158, -12, -89, 49],
  [-36, 155, -11, -85, 47], [-3, 153, -9, -84, 55],
  [27, 154, -7, -81, 57], [54, 153, -5, -75, 58],
  [79, 144, -3, -66, 54], [103, 134, 1, -60, 51],
  [124, 125, 9, -51, 45], [146, 114, 28, -38, 36],
  [162, 97, 52, -22, 23], [168, 79, 76, -1, 2],
] as const;

function trunk(b: Mesh) {
  b.fx = Fx.CatBody;
  const hide = skin(b, 56, 76, (s, t) => {
    const row = t * (spine.length - 1);
    const x = spline(spine, row, 0), top = spline(spine, row, 1), low = spline(spine, row, 2);
    const far = spline(spine, row, 3), near = spline(spine, row, 4);
    const theta = tau * (s - 0.5), side = Math.sin(theta), up = Math.cos(theta);
    // The leg is folded forward. The stifle sits just ahead of the
    // femur and the hock doubles back under it, above the curled tail.
    // Offset the far knee so the midline arcs around the weight-bearing hip.
    const facing = range(side, -.62, .68);
    const stifle = x + 61 + 38 * up - 22 * up * up + 22 * (1 - facing);
    const thigh = bell((x + 123 + 35 * up) / 68) * bell((up - .06) / .62);
    const knee = bell((stifle + 7) / 31) * bell((up + .17) / .35);
    const fold = bell((stifle - 27) / 10.1) * bell(up / .52);
    const hock = bell((x + 127 - 128 * (up + .5)) / 54) * bell((up + .49) / .24);
    const flex = bell((x + 114) / 59) * bell((up + .30 + .16 * (x + 96) / 45) / .095);

    // From high and behind the joint on the scapula to the elbow tucked
    // against the ribs. Keep the low forearm clear of the brisket.
    const blade = bell((x - 40 + 39 * up) / 29) * bell((Math.abs(side) - .48) / .41);
    const arm = x - 38 + 18 * up + 34 * Math.abs(up - .22) - 13 * (1 - facing);
    const triceps = bell(arm / 27) * bell((up - .09) / .64);
    const axilla = bell((arm + 33) / 10.5) * bell((up + .11) / .41);
    const sternum = bell((x - 93) / 38) * bell((up + .42) / .37);
    const midline = bell((side + .083) / .23) * Math.max(up, 0);
    const compression = range(x, -218, -162) * (1 - range(x, 6, 102));
    const baseline = low + (top - low) * (.5 + .5 * up);
    const y = baseline + 4.9 * blade * Math.max(0, up) + 2.2 * midline * compression
      + 4.5 * thigh * up - 3.2 * sternum * facing;
    const hind = 24 * thigh + 14 * knee + 14 * hock - 12.6 * fold - 5.3 * flex;
    const muscles = (.13 + .87 * facing) * hind + 12.3 * triceps - 6.7 * axilla - 6.1 * sternum;
    const z = far + (near - far) * (.5 + .5 * side) + side * muscles +
      side * (1.4 + 8.6 * compression) * bell((baseline - 16) / 17) -
      3 * bell((x + 23) / 74) * midline;
    return [x, Math.max(.39, y), z];
  });
  groom(b, hide, 4610, 4386, ([x,y,z]) => {
    if (y < 6 || (x > 87 && y < 36)) return;
    const ruff = range(x, 13, 118);
    return [-1 + 0.81 * ruff, -0.5 - 1.1 * ruff, (z + 16) * 0.007];
  }, 13.4, 5.7, .31);
  groom(b, hide, 2080, 7432, ([x,y,z]) => {
    if (y < 6 || y > 141 || x < 42) return;
    return [-0.19, -1.6, (z + 16) * 0.011];
  }, 13.4, 6.3, .29, 0xffedde);
  // The short fur changes direction over the scapula. Comb longer,
  // finer strands down the folds that meet the elbow and sleeping cheek.
  groom(b, hide, 12400, 12831, ([x,y,z]) => {
    if (y < 24 || y > 141 || x < 12 || x > 117 || z < 22) return;
    return [.37 - .008 * (x - 34), -1.1, .25];
  }, 12.1, 4.65, .25);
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
    // Half a rounded cap beyond the last tail vertebra. A straight
    // interpolation to zero leaves a conical point under the guard hairs.
    const tip = !pads ? Math.max(0, 1 - (1 - t) * end) : 0;
    const cap = tip > 0 ? Math.sqrt(1 - tip * tip) : 0;
    const radius = tip > 0 ? cap * knots[end - 1]![3]! : height;
    const breadth = tip > 0 ? cap * knots[end - 1]![4]! : width;
    const v = add(add(p, scale(up, radius * a)), scale(side, breadth * d));
    if (pads && t <= .53) {
      // The extensor runs down the upper edge of the radius. Leave a
      // shallow furrow where it rolls under the foreshortened carpus.
      const flexor = bell((t - .31) / .146);
      const carpus = bell((t - .47) / .053);
      const tendon = bell((d - .28) / .42);
      v[1] += 3.1 * flexor * a * tendon - 1.65 * carpus * Math.max(0, a);
      v[2] += d * (4.8 * flexor - 1.98 * carpus);
    }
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
      // Round the individual toes past the knuckle, with a shallower
      // midline over the two weight-bearing digits. Their dorsal crowns
      // remain fixed under touch. From the front the clefts now continue
      // below the widest point and the underside spreads on the wood.
      const end = range(t, .84, .99);
      const gap = bell((finger - line) * 6.4);
      const knuckle = bell((t - .72) / .115) * Math.max(0, a) * (1 - range(t, .73, .838));
      const arc = Math.sin(Math.PI * Math.min(1, Math.abs(finger - line)));
      const relief = gap * (1.21 + 1.26 * end) * range(t, .71, .86);
      const short = 2.3 * range(Math.abs(inside), 1.03, 1.72) * toe;
      v[0] -= tangent[0] * (relief + short);
      v[2] -= tangent[2] * (relief + short);
      v[1] += height * pressure * a * (.049 - .157 * groove + .049 * inside) +
        1.1 * knuckle * arc - a * gap * pressure * .86 * (1 - end) + end * (1.35 * gap - .92 * arc);
      v[2] += .99 * pressure * d * Math.max(0, -a) * (1 - end);
      // Lower the two shorter outer digits to the same contact patch
      // as the central pair. Preserve the dorsal knuckles and toe tips.
      const bearing = bell((t - .76) / .096) * bell((Math.abs(finger) - 1.48) / .56);
      const plant = bearing * range(-a, .12, .5) * (1 - end);
      v[1] -= 4.86 * plant;
      v[0] += .86 * side[0] * d * plant;
      v[2] += .86 * side[2] * d * plant;
    }
    if (pads || v[2] < 95) v[1] = Math.max(0.41, v[1]);
    return v;
  }, pads === 2 ? 0x80ffff : 0xffffff, true, { foldEnd: !!pads });
}

function forelegs(b: Mesh) {
  b.fx = Fx.CatPaw;
  for (const [i, wrist] of forelegSections.entries()) {
    // The effect is shared. The red channel selects the planted forefoot
    // so the guard hairs and skin follow the same weight transfer.
    const skin = sweep(b, wrist, i ? 31 : 62, 72, i + 1);
    groom(b, skin, 1330, 327 + i, ([,y], _u,v) =>
      y < 5 || v > .98 ? undefined : [1, -.53, i ? .8 : .16], 4.92, 1.94, .194, i ? 0x80f3cd : 0xfff3cd);
    if (!i) {
      // The short inter-digital fur lies flat against the sill. The
      // lower green channel marks it to recover its loft when unloaded.
      groom(b, skin, 6600, 4637, ([x,y,z]) => {
        if (x < 111 || y > 5.2 || x > 162) return;
        const u = x - 151, v = z - 69;
        const digit = Math.max(-2, Math.min(1, Math.floor(v * .106))) + .5;
        const dx = u + 3.46 * digit ** 2 + .8 * digit;
        const dz = v - 9.35 * digit + .16 * dx * digit;
        if (Math.hypot(dx / 6.6, dz / 4.65) < .96) return;
        if (Math.hypot((u + 21.3) / 11, (v + .81) / 13.3) < 1) return;
        return [u > -12 ? .62 : .94, -.44, -.069 * v + .57 * Math.sin(.36 * v)];
      }, 3.1, 1.12, .148, 0xffcdd9);
    }
  }
}

function tail(b: Mesh) {
  b.fx = Fx.CatTail;
  const skin = sweep(b, tailSections, 64, 28);
  // Lay hair in the transported direction of the tail itself. A fixed
  // world vector produces a cowlick and a sharp spike at the last bend.
  const path = (p: Vec, _u: number, t: number) => {
    if ((p[1] < 5 && t < .53) || t > .96) return;
    const along = t * (tailSections.length - 1);
    const slope = (axis: number) => spline(tailSections, along + .19, axis) - spline(tailSections, Math.max(0, along - .19), axis);
    return [slope(0), slope(1), slope(2)] as Vec;
  };
  groom(b, skin, 2910, 4567, path, 10.9, 3.93, .26);
  groom(b, skin, 1520, 419, (p,u,t) =>
    t < .71 || t > .94 ? undefined : path(p,u,t), 9.54, 4.06, .25);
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

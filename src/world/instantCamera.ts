import { instrumentSheet, stockSheet, trimSheet } from './cameraArt';
import { cameraGrip, printGrip } from './cameraHands';
import { type Mesh, M, Fx } from './mesh';
import { add, cross, lerp, rotate, scale, sub, unit, type Vec } from './space';

const alloy = 0xe9dcc9, nickel = 0xb9b4a9, brass = 0xd7a460, black = 0x191c1e;
const enamel = 0x383c3e, hide = 0x675044, scarlet = 0xf64921;
const east: Vec = [1, 0, 0], up: Vec = [0, 1, 0], away: Vec = [0, 0, -1], west: Vec = [-1, 0, 0];
const tau = Math.PI * 2;
const base: Vec = [3.68, 1.056, .307], turn = .158;

function patch(tile: number[], x: number, y: number, w: number, h: number) {
  const u = tile[0]! + (x - 5) / 2048, v = tile[3]! + (y - 5) / 2048;
  return [u, v + h / 2048, u + w / 2048, v];
}

function tint(a: number, b: number, t: number) {
  const channel = (k: number) => Math.round(((a >> k) & 255) * (1 - t) + ((b >> k) & 255) * t) << k;
  return channel(16) | channel(8) | channel(0);
}

// Leave the centre of the printed scale open for the nickel screw.
function dialFace(b: Mesh, p: Vec, uv: number[]) {
  const outer = .014, inner = .004, n = 24;
  function point(index: number, radius: number) {
    const angle = tau * index / n, x = radius * Math.cos(angle), y = radius * Math.sin(angle);
    const s = .5 * (1 + x / outer), t = .5 * (1 + y / outer);
    const pos = add(p, [x, 0, -y]);
    return { pos, st: [uv[0]! * (1 - s) + uv[2]! * s, uv[1]! * (1 - t) + uv[3]! * t] };
  }
  for (let i = 0; i < n; i++) {
    const a = point(i, outer), c = point(i + 1, outer), d = point(i + 1, inner), e = point(i, inner);
    b.quad(a.pos, c.pos, d.pos, e.pos, 0xffffff, M.Print, b.fx, [...a.st, ...c.st, ...d.st, ...e.st]);
  }
}

// Each flute has two actual facets. The highlight travels from one face
// to the next as the camera turns relative to the lamp over the archive.
function milled(b: Mesh, p: Vec, vertical: Vec, r: number, depth: number, teeth: number) {
  const step = scale(cross(east, vertical), depth);
  const at = (i: number) => {
    const a = Math.PI * i / teeth, radius = r + .00053 * (i % 2);
    return add(p, add(scale(east, Math.cos(a) * radius), scale(vertical, Math.sin(a) * radius)));
  };
  let prev = at(0);
  for (let i = 1; i <= 2 * teeth; i++) {
    const next = at(i);
    b.quad(prev, next, add(next, step), add(prev, step), i % 2 ? 0x5e5e58 : 0x393e3d, M.Steel);
    prev = next;
  }
}

function optics(b: Mesh, marks: number[], trim: number[]) {
  // The lens sits on a bayonet, followed by the distance scale, the grip
  // and a threaded front rim. The outer profile turns back into the hood.
  const ring = (a: number, d: number, radius: number, colour: number) =>
    b.rod([0, .056, a], [0, .056, d], radius, colour, M.Steel, 36);
  ring(.033, .04, .047, black);
  ring(.04, .044, .046, alloy);
  b.lathe([0, .056, .044], [0, .056, .097], [
    [0, .045], [.065, .041], [.36, .041], [.37, .042], [.72, .042],
    [.735, .04], [.85, .04], [.95, .042], [1, .042], [1, .039], [.97, .038],
    [.97, .029], [.925, .028], [.85, .025], [.69, .024],
  ], enamel, M.Enamel, 36);
  ring(.049, .051, .0416, nickel);
  ring(.062, .064, .0428, alloy);
  milled(b, [0, .056, .064], up, .042, .0178, 58);
  ring(.0818, .083, .0427, nickel);
  b.lathe([0, .056, .092], [0, .056, .096],
    [[0, .0414], [.67, .0427], [1, .0427], [1, .042]], nickel, M.Steel, 36);
  for (const sign of [-1, 1]) {
    const [lower, upper] = sign > 0 ? [.029, .038] as const : [.038, .029] as const;
    const point = (index: number, r: number): Vec => {
      const a = Math.PI * index / 18;
      return [-r * Math.cos(a), .056 + sign * r * Math.sin(a), .0957];
    };
    for (let i = 0; i < 18; i++) {
      b.quad(point(i, lower), point(i + 1, lower), point(i + 1, upper), point(i, upper),
        0xffffff, M.Print, b.fx, patch(marks, 5 + i * 246 / 18, sign > 0 ? 4 : 32, 246 / 18, 22));
    }
  }
  // Wrap the engraved scale across the visible upper half of the helix.
  const arc = (u: number, z: number): Vec => {
    const a = (u - .55) * 2.98;
    return [.04122 * Math.sin(a), .056 + .04122 * Math.cos(a), z];
  };
  for (let i = 0; i < 20; i++) {
    const s = i / 20, t = (i + 1) / 20;
    b.quad(arc(s, .062), arc(t, .062), arc(t, .051), arc(s, .051),
      0xffffff, M.Print, b.fx, patch(trim, 7 + i * 12, 51, 12, 31));
  }
  b.box(.0016, .0985, .0471, .0014, .0006, .0035, scarlet, M.Enamel);

  // The paths through the front element are longest near the rim. Fade
  // the coating across each curved facet, leaving the room probe to supply
  // moving highlights. The innermost contour follows a nine-bladed iris.
  const zones = [[.025, .082, 0x101923, 0x192630], [.0231, .0848, 0x19374d, 0x34716c],
    [.021, .0867, 0x152332, 0x163f43], [.015, .0897, 0x101623, 0x1e2839],
    [.011, .091, 0x182535, 0x413145], [.009, .0915, 0x162023, 0x283439], [0, .0922, 0x090d13, 0x090d13]] as const;
  const at = (i: number, j: number) => {
    const [radius, z, blue, amber] = zones[j]!, a = tau * i / 36;
    const r = j === 5 ? radius * Math.cos(Math.PI / 9) / Math.cos((i % 4 - 2) * Math.PI / 18) : radius;
    const p: Vec = [Math.cos(a) * r, .056 + Math.sin(a) * r, z];
    const color = tint(blue, amber, .5 + .31 * Math.sin(a + .42) + .18 * Math.cos(a * 2 - .7));
    return { p, color, n: unit(sub(p, [0, .056, .056])) };
  };
  for (let i = 0; i < 36; i++) {
    for (let j = 0; j + 1 < zones.length; j++) {
      const a = at(i, j), c = at(i + 1, j), d = at(i + 1, j + 1), e = at(i, j + 1);
      const pupil = j === 5;
      b.quad(a.p, c.p, d.p, e.p, 0, M.Water, b.fx, undefined, [a.n, c.n, d.n, e.n],
        [pupil ? 0x070b12 : a.color, pupil ? 0x070b12 : c.color, d.color, e.color]);
    }
  }
}

// The front windows and the rear ocular have different curvature. A
// shallow pillow surface gives the reflected room a slight magnification.
function finder(b: Mesh, x: number, z: number, w: number, h: number) {
  const sign = Math.sign(z), sag = sign > 0 ? .0011 : .00083;
  const point = (i: number, j: number) => {
    const u = i * .5 - 1, v = j * .5 - 1;
    const p: Vec = [x + sign * w * u / 2, .098 + h * v / 2, z + sign * sag * (1 - .5 * (u * u + v * v))];
    const n = unit([2 * sign * sag * u / w, 2 * sag * v / h, sign]);
    const color = tint(0x0d1523, 0x527579, (1 - .52 * u * u) * (.58 + .36 * v - .11 * u));
    return { p, n, color };
  };
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const a = point(i, j), c = point(i + 1, j), d = point(i + 1, j + 1), e = point(i, j + 1);
      b.quad(a.p, c.p, d.p, e.p, 0, M.Water, b.fx, undefined,
        [a.n, c.n, d.n, e.n], [a.color, c.color, d.color, e.color]);
    }
  }
}

function controls(b: Mesh, marks: number[], trim: number[]) {
  // The exposure controls straddle the dark slide, clear of the 100 mm film.
  b.box(0, .1142, -.017, .108, .0016, .0105, black, M.Enamel);
  for (const z of [-.0205, -.0135]) b.box(0, .115, z, .106, .0015, .0016, nickel, M.Steel);
  for (const s of [-1, 1]) {
    const x = s * .068, z = s < 0 ? -.013 : -.006;
    b.rod([x, .113, z], [x, .126, z], .0148, enamel, M.Enamel, 24);
    milled(b, [x, .116, z], away, .0149, .0093, 26);
    b.rod([x, .1253, z], [x, .1265, z], .0155, nickel, M.Steel, 24);
    dialFace(b, [x, .1267, z], patch(marks, s < 0 ? 6 : 134, 59, 116, 64));
    b.rod([x, .1265, z], [x, .1273, z], .0041, alloy, M.Steel, 12);
    b.box(x, .1274, z, .006, .00026, .0008, black, M.Enamel);
    b.box(x, .1142, z - .018, .0013, .00055, .0042, scarlet, M.Enamel);
  }
  b.rod([-.068, .113, .012], [-.068, .117, .012], .0098, black, M.Enamel, 18);
  b.rod([-.068, .117, .012], [-.068, .119, .012], .0094, alloy, M.Steel, 18);
  b.lathe([-.068, .119, .012], [-.068, .124, .012],
    [[0, .0076], [.72, .0076], [.94, .007], [1, .006], [.89, .0025], [.8, 0]], scarlet, M.Enamel, 24);
  // Accessory shoe and its centre contact. A flash slides in from the back.
  b.box(0, .1145, .013, .022, .0015, .022, black, M.Enamel);
  for (const s of [-1, 1]) {
    b.box(s * .0105, .116, .013, .0016, .004, .021, nickel, M.Steel);
    b.box(s * .0088, .118, .013, .0049, .0012, .021, alloy, M.Steel);
  }
  b.rod([0, .115, .013], [0, .1162, .013], .0024, brass, M.Steel, 10);
  b.plate([.036, .11436, .014], .033, .006, 0xffffff, M.Print, b.fx, patch(trim, 133, 28, 114, 18), east, away);
}

function housing(b: Mesh, stock: number[], trim: number[]) {
  b.box(0, .057, 0, .182, .112, .067, black, M.Enamel, .009);
  b.box(0, .047, .001, .183, .075, .068, hide, M.Leather, .0045);
  b.box(0, .005, 0, .184, .01, .07, nickel, M.Steel, .0032);
  b.box(0, .0985, .0005, .184, .031, .069, alloy, M.Steel, .0045);
  // The grip has lost a corner. A thin curl of the dressing lifts away
  // from the exposed backing and a ragged line of yellow contact cement.
  const edge = [[-.086, .026, .0001], [-.0845, .023, .0018], [-.081, .022, .002],
    [-.08, .018, .0024], [-.076, .0155, .0016], [-.072, .0151, .0011], [-.069, .0123, .0002]] as const;
  for (let i = 1; i < edge.length; i++) {
    const [x, y, d] = edge[i - 1]!, [u, v, f] = edge[i]!;
    const a: Vec = [x, y, .0353], c: Vec = [u, v, .0353];
    b.quad([x, .011, .0352], [u, .011, .0352], c, a, 0, M.Leather, b.fx, undefined, undefined,
      [0x625546, 0x75614a, 0xb48c62, 0x967253]);
    b.quad(a, c, [u + f, v + f, .0353 + f], [x + d, y + d, .0353 + d], 0x956b46, M.Leather);
  }
  for (const s of [-1, 1]) {
    // Two recessed windows on the same baseline, at different apertures.
    const x = .065 * s, w = s > 0 ? .032 : .019;
    b.box(x, .098, .036, w + .005, .021, .004, black, M.Enamel, .0016);
    b.box(x, .098, .038, w, .015, .001, nickel, M.Steel);
    finder(b, x, .03861, w - .0018, .013);
    b.rod([s * .09, .065, -.006], [s * .098, .065, -.006], .0046, alloy, M.Steel, 12);
    b.rod([s * .098, .065, -.006], [s * .1, .065, -.006], .0058, nickel, M.Steel, 12);
  }
  b.plate([-.034, .104, .03535], .032, .0075, 0xffffff, M.Print, b.fx, patch(trim, 130, 2, 120, 24));
  // Self-timer lamp and a hooded meter on opposite shoulders.
  b.rod([-.065, .061, .034], [-.065, .061, .038], .0074, alloy, M.Steel, 18);
  b.rod([-.065, .061, .038], [-.065, .061, .039], .0059, scarlet, M.Enamel, 18);
  b.rod([.065, .061, .034], [.065, .061, .04], .0087, enamel, M.Enamel, 18);
  b.rod([.065, .061, .04], [.065, .061, .0403], .0067, 0x253c3e, M.Water, 18);
  for (let i = -2; i <= 2; i++)
    b.plate([.065, .061 + .0021 * i, .0405], .0114 - .00065 * i * i, .00065, nickel, M.Steel);

  // Hinged back, rebated latch and the end flap from the loaded carton.
  b.box(0, .051, -.033, .117, .096, .008, black, M.Enamel, .003);
  b.box(0, .051, -.037, .111, .091, .002, 0x584b41, M.Leather);
  b.rod([.059, .014, -.0335], [.059, .083, -.0335], .0032, nickel, M.Steel, 10);
  for (const y of [.024, .061])
    b.rod([.059, y, -.0335], [.059, y + .014, -.0335], .00355, enamel, M.Steel, 10);
  b.box(-.063, .056, -.034, .013, .032, .007, nickel, M.Steel, .0015);
  for (let i = 0; i < 6; i++) b.box(-.063, .055 + .002 * i, -.0377, .009, .0008, .0006, black, M.Enamel);
  b.box(0, .053, -.0385, .056, .035, .002, black, M.Enamel);
  b.plate([0, .053, -.0398], .052, .032, 0xffffff, M.Print, b.fx, patch(stock, 133, 5, 118, 72), west);
  for (const s of [-1, 1]) b.box(.027 * s, .053, -.04, .003, .034, .001, nickel, M.Steel);
  b.plate([-.004, .022, -.0386], .052, .008, 0xffffff, M.Print, b.fx, patch(trim, 6, 90, 244, 33),
    [-.998, -.052, 0], [-.052, .998, 0]);
  // Rear eyecup. The little rectangular aperture is offset inboard relative
  // to the front bright-line window, following the optical wedge.
  b.box(.066, .098, -.037, .034, .023, .009, black, M.Enamel, .0037);
  b.box(.066, .098, -.0414, .023, .015, .001, nickel, M.Steel);
  finder(b, .066, -.0421, .021, .013);
  b.rod([-.071, .095, -.033], [-.071, .095, -.036], .0078, black, M.Enamel, 16);
  b.rod([-.071, .095, -.036], [-.071, .095, -.0363], .0052, 0x9a2915, M.Water, 16);
}

const pack: Vec = [3.767, 1.056, .488], packTurn = Math.PI / 2 - .09;

function cartridge(b: Mesh, stock: number[]) {
  b.at(pack, packTurn);
  b.box(0, .053, 0, .109, .106, .034, 0xd8c9a6, M.Cloth, .0017);
  b.plate([0, .053, .0172], .107, .104, 0xffffff, M.Print, b.fx, patch(stock, 5, 5, 118, 118));
  b.box(0, .1052, .0003, .108, .002, .0344, black, M.Cloth);
  b.plate([0, .1064, 0], .106, .032, 0xffffff, M.Print, b.fx, patch(stock, 133, 87, 118, 36), east, away);
  for (const s of [-1, 1])
    b.plate([s * .05465, .053, 0], .104, .032, 0xffffff, M.Print, b.fx, patch(stock, 133, 87, 118, 36),
      [0, -s, 0], away);
}

// Trace the two folds over the 14 mm eased edge of the archive. Distances
// here run parallel to its edges until the final transform into camera space.
function shoulderStrap(b: Mesh, trim: number[]) {
  const knots: Vec[] = [];
  for (const s of [-1, 1]) {
    b.wire([[.097 * s, .065, -.011], [.104 * s, .057, -.014], [.108 * s, .055, -.012],
      [.108 * s, .055, .001], [.103 * s, .058, .003], [.097 * s, .065, -.003]], .0012, nickel, M.Steel, 6);
    const side: Vec[] = [rotate([s * .108, .055, -.0055], turn),
      [s * .128, .027, s * .017], [s * .147, .009, .032 + .014 * s],
      [s * .155, .002, .057 + .017 * s], [s * .151, .0016, .104],
      [s * .128 - .01, .0016, .175], [s * .103 - .023, .0016, .24],
      [s * .084 - .033, .0016, .291]];
    for (let i = 0; i <= 5; i++) {
      const a = i * Math.PI / 10;
      side.push([s * (.081 - i * .0005) - .035, .016 * Math.cos(a) - .014, .3135 + .016 * Math.sin(a)]);
    }
    side.push([s * .073 - .036, -.062, .335], [s * .063 - .037, -.125 + s * .008, .342],
      [s * .052 - .036, -.151 + s * .006, .345], [s * .04 - .034, -.169 + s * .004, .349],
      [s * .023 - .033, -.18 + s * .002, .353]);
    if (s < 0) knots.push(...side, [-.031, -.184, .354]);
    else knots.push(...side.reverse());
  }
  // Soften the slack leather, keeping the radiused table contact exact.
  const path: Vec[] = [knots[0]!];
  for (let i = 1; i < knots.length - 1; i++) {
    const p = knots[i]!;
    if (p[2] >= .3135 && p[1] > -.04) {
      path.push(p);
    } else {
      const a = lerp(p, knots[i - 1]!, .31), c = lerp(p, knots[i + 1]!, .31);
      path.push(a, lerp(lerp(a, p, .5), lerp(p, c, .5), .5), c);
    }
  }
  path.push(knots[knots.length - 1]!);
  const corners = path.map((p, i) => {
    const tangent = unit(sub(path[i + 1] ?? p, path[i - 1] ?? p));
    // Keep both edges of the ribbon tangent to the rounded lip.
    const vertical: Vec = p[2] < .3135 ? up : p[1] < -.014 ? [0, 0, 1] : [0, p[1] + .014, p[2] - .3135];
    const across = unit(cross(vertical, tangent));
    const normal = unit(cross(tangent, across));
    const corner = (x: number, y: number) => rotate(add(p, add(scale(across, x), scale(normal, y))), -turn);
    const width = Math.min(.008, .006 + .0007 * Math.min(i, path.length - 1 - i));
    return { l: corner(-width, .0013), r: corner(width, .0013),
      lb: corner(-width, -.0013), rb: corner(width, -.0013), n: rotate(normal, -turn) };
  });
  for (let i = 1; i < path.length; i++) {
    const a = corners[i - 1]!, c = corners[i]!;
    const stitches = Math.max(1, Math.round(Math.hypot(...sub(path[i]!, path[i - 1]!)) / .0048));
    b.quad(a.l, c.l, c.r, a.r, 0xffffff, M.Print, b.fx, patch(trim, 6, 4, stitches * 12, 34), [a.n, c.n, c.n, a.n]);
    b.quad(a.rb, c.rb, c.lb, a.lb, 0x84472d, M.Leather);
    b.quad(a.lb, c.lb, c.l, a.l, 0x9b6239, M.Leather);
    b.quad(a.r, c.r, c.rb, a.rb, 0x9b6239, M.Leather);
  }
  // Rivets fix the short folded ends. A brass slider crosses the longer
  // tail where it lies flat on the shelf, clear of the camera and prints.
  for (const i of [1, path.length - 2]) {
    const { l, r, n } = corners[i]!;
    const p = lerp(l, r, .5);
    b.rod(sub(p, scale(n, .003)), add(p, scale(n, .0007)), .0026, brass, M.Steel, 10);
  }
  const index = path.findIndex(p => p[2] > .125);
  const frame = corners[index]!, x = unit(sub(frame.r, frame.l)), z = cross(x, frame.n);
  const p = add(lerp(frame.r, frame.l, .5), scale(frame.n, .0013));
  const buckle = (u: number, v: number) => add(add(p, scale(x, u)), scale(z, v));
  b.wire([buckle(-.01, -.007), buckle(.01, -.007), buckle(.01, .007),
    buckle(-.01, .007), buckle(-.01, -.007)], .00135, brass, M.Steel, 7);
  b.rod(buckle(-.01, 0), buckle(.01, 0), .0014, alloy, M.Steel, 8);
}

export function instantCamera(b: Mesh) {
  const marks = b.atlas.tile(instrumentSheet), stock = b.atlas.tile(stockSheet), trim = b.atlas.tile(trimSheet);
  b.at(base, Math.PI / 2 + turn);
  b.fx = Fx.InstantCamera;
  housing(b, stock, trim);
  controls(b, marks, trim);
  optics(b, marks, trim);
  b.fx = Fx.CameraStrap;
  shoulderStrap(b, trim);
  cameraGrip(b);
  cartridge(b, stock);
  b.at([0, 0, 0]);
}

// The loose camera isn't imprinted on the static irradiance volume. These
// soft contacts disappear with the strap when the camera leaves the table.
export function cameraContact(b: Mesh) {
  b.at(pack, packTurn);
  b.shadow([0, .0003, 0], .215, .096);
  b.at(base, Math.PI / 2 + turn);
  b.fx = Fx.CameraStrap;
  b.shadow([0, .0003, .007], .41, .18);
  b.shadow([0, .00036, .061], .167, .146);
  for (const s of [-1, 1]) b.shadow([s * .071, .00031, 0], .149, .15);
  b.fx = Fx.None;
  b.at([0, 0, 0]);
}

// A 100 × 96 mm sheet, image and handwritten margin on the same emulsion.
// The rollers leave a shallow cylinder across the long edges and a slight
// twist. Both faces and the cut paper edges share the same control surface.
export function instantPrint(b: Mesh) {
  b.fx = Fx.InstantPrint;
  const point = (u: number, v: number, face: number): Vec => {
    const x = u - .5, y = .5 - v;
    return [.1 * x, .096 * y, .004 * y * y + .0013 * x * y + .00021 * face];
  };
  const stock = 0xd5c4a4;
  for (let i = 0; i < 8; i++) {
    const t = i / 8, s = (i + 1) / 8;
    const a = point(0, s, 1), c = point(1, s, 1), d = point(1, t, 1), e = point(0, t, 1);
    const backA = point(0, s, -1), backC = point(1, s, -1), backD = point(1, t, -1), backE = point(0, t, -1);
    b.quad(a, c, d, e, 0xffffff, M.Print, b.fx, [0, s, 1, t]);
    b.quad(backC, backA, backE, backD, stock, M.Plaster);
    b.quad(backA, a, e, backE, stock, M.Plaster);
    b.quad(c, backC, backD, d, stock, M.Plaster);
    if (!i) b.quad(e, d, backD, backE, stock, M.Plaster);
    if (i === 7) b.quad(backA, backC, c, a, stock, M.Plaster);
  }
  printGrip(b);
}

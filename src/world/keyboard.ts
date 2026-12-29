import { firstSwitch, keyPitch, switches, type Switch } from './keyLayout';
import { legendUV } from './printShop';
import { type Mesh, M, Fx } from './mesh';
import { type Vec, unit, random, desk, deskAngle, origin } from './space';

const iron = 0x343936, trim = 0x272621, shell = 0xd4cbb7;
const ivory = [0xe3dbc9, 0xded7c6, 0xd8d2c2, 0xe2dac3, 0xded5bf];
const topRow = .261;
const capHeight = [.841, .84, .838, .836, .8355, .837];
const rake = [-.126, -.143, -.08, -.02, .033, .069];

function keycap(b: Mesh, key: Switch, i: number, rng: () => number) {
  const { face, left, top, row, width, height } = key;
  const x = (left + width / 2 - 11.5) * keyPitch;
  const z = topRow + (top + (height - 1) / 2) * keyPitch;
  const y = capHeight[row]! + (rng() - .5) * .00058;
  const tilt = rake[row]!;
  const pitch = (rng() - .5) * .028;
  const modifier = (width > 1 && face !== '' && face !== '0') ||
    row === 0 && (left < 6 || left >= 11) || left >= 15 && (left < 19 || row === 1);
  const c = face === 'Esc' ? 0xc76840 : face === 'Enter' && height === 1 ? 0x8daba0 :
    modifier ? (i % 3 ? 0xa39e92 : 0xaba598) : ivory[Math.floor(rng() * ivory.length)]!;
  const fx = (firstSwitch + i) as Fx;
  const baseWidth = (width * keyPitch - .00112) / 2;
  const baseDepth = (height * keyPitch - .00122) / 2;
  const local = (u: number, v: number, elevation: number): Vec =>
    [x + u - pitch * v, y + elevation + tilt * v, z + v + pitch * u];
  const ring = (w: number, d: number, r: number, h: number) => [
    local(-w + r, -d, h), local(-w, -d + r, h), local(-w, d - r, h), local(-w + r, d, h),
    local(w - r, d, h), local(w, d - r, h), local(w, -d + r, h), local(w - r, -d, h),
  ];
  const skirt = ring(baseWidth, baseDepth, .0011, 0).map(([sx, , sz]): Vec => [sx, .8205, sz]);
  const lip = ring(baseWidth - .00164, baseDepth - .0015, .0012, -.0009);
  const w = baseWidth - .00229, d = baseDepth - .00217;
  const crown = ring(w, d, .0006, 0);
  const dipped = (u: number): Vec => unit([-u * (face ? .12 : -.033), 1, -tilt]);
  const shoulder = lip.map(p => unit([Math.sign(p[0] - x) * .68, .68, Math.sign(p[2] - z) * .68] as Vec));
  // Share the tangents around the rolled edges. The darker skirt descends
  // into a switch well, with 4 mm of vertical travel before bottoming out.
  for (let k = 0; k < 8; k++) {
    const l = (k + 1) & 7;
    const dx = Math.sign(lip[k]![2] - lip[l]![2]);
    const dz = Math.sign(lip[l]![0] - lip[k]![0]);
    const side = unit([Math.abs(lip[k]![2] - lip[l]![2]) > .0004 ? dx : 0, .16,
      Math.abs(lip[k]![0] - lip[l]![0]) > .0004 ? dz : 0]);
    const rim = (j: number) => unit([side[0] * .7 + shoulder[j]![0] * .2, .54, side[2] * .7 + shoulder[j]![2] * .2]);
    const label = (j: number) => dipped((crown[j]![0] - x) / w);
    const a = rim(k), e = rim(l);
    b.quad(skirt[k]!, skirt[l]!, lip[l]!, lip[k]!, c, M.Enamel, fx, undefined, [side, side, e, a]);
    b.quad(lip[k]!, lip[l]!, crown[l]!, crown[k]!, c, M.Enamel, fx, undefined, [a, e, label(l), label(k)]);
  }
  // The legend is part of the top surface. No extra offset decal that
  // z-fights or floats when the key is depressed.
  const [u0, v0, u1, v1] = legendUV(i) as [number, number, number, number];
  const normal = (j: number) => dipped((crown[j]![0] - x) / w);
  for (const corners of [[2, 3, 4, 5], [1, 2, 5, 6], [0, 1, 6, 7]]) {
    const uv = corners.flatMap(j => {
      const p = crown[j]!;
      const u = (p[0] - x + pitch * (p[2] - z)) / w, v = (p[2] - z - pitch * (p[0] - x)) / d;
      return [u0 + (u1 - u0) * (.5 + .5 * u), v0 + (v1 - v0) * (.5 - .5 * v)];
    });
    const [a, e, f, g] = corners.map(j => crown[j]!) as [Vec, Vec, Vec, Vec];
    b.quad(a, e, f, g, c, M.Keys, fx, uv, corners.map(normal));
  }
  if (face === 'F' || face === 'J' || (face === '5' && left > 18))
    b.box(x, y + tilt * .0049 + .0002, z + .0049, .0046, .00044, .00072, c, M.Enamel, 0, fx);
}

export function keyboard(b: Mesh) {
  const rng = random(0x4417);
  const bed = (x: number, z: number, w: number, d: number) =>
    b.box(x, .82, z, w, .006, d, trim, M.Enamel, .002);
  b.box(0, .806, .312, .456, .012, .156, 0x514f47, M.Enamel, .004);
  b.box(0, .815, .312, .46, .014, .159, 0xbfb8a4, M.Enamel, .004);
  b.box(0, .817, .312, .4596, .006, .1596, 0x89857a, M.Enamel, .002);
  b.box(0, .82, .312, .459, .004, .159, shell, M.Enamel, .0017);
  const recess = (from: number, count: number, row: number, height: number) =>
    bed((from + count * .5 - 11.5) * keyPitch, topRow + keyPitch * (row + (height - 1) / 2),
      count * keyPitch + .0021, height * keyPitch + .002);
  for (const [x, n] of [[0, 1], [2, 4], [6.5, 4], [11, 4], [15.5, 3]] as const) recess(x, n, 0, 1);
  recess(0, 15, 1.5, 5);
  recess(15.5, 3, 1.5, 2);
  recess(16.5, 1, 4.5, 1);
  recess(15.5, 3, 5.5, 1);
  recess(19, 4, 1.5, 5);
  switches.forEach((key, i) => keycap(b, key, i, rng));
  // Recessed lock indicators and tiny punched slots in the back ledge.
  b.box(.181, .8222, .26, .066, .0013, .015, 0x8e8a7a, M.Enamel);
  for (let i = 0; i < 3; i++) {
    const x = .162 + .019 * i;
    b.box(x, .823, .259, .0083, .001, .0037, iron, M.Enamel);
    b.box(x, .8236, .259, .006, .0008, .002, i ? 0x412e22 : 0xfa9428, i ? M.Enamel : M.Light, 0, Fx.Computer);
  }
  for (let i = 0; i < 21; i++) b.box(-.208 + i * .0031, .8222, .241, .0012, .0005, .007, 0x675c49, M.Enamel);
  b.rod([-.182, .812, .205], [-.182, .812, .238], .0054, iron, M.Leather);
  const coil: Vec[] = [[-.182, .812, .211], [-.185, .809, .18], [-.202, .81, .159]];
  for (let j = 0; j <= 140; j++) {
    const a = j * Math.PI / 5;
    coil.push([-.209 - .00094 * j, .81 + .0074 * Math.sin(a), .155 + .0074 * Math.cos(a)]);
  }
  coil.push([-.365, .806, .157], [-.391, .807, .145], [-.408, .805, .102], [-.42, .818, -.29]);
  b.wire(coil, .003, 0x262525, M.Leather, 6);
  mouse(b);
}

function mouse(b: Mesh) {
  b.box(.433, .804, .295, .263, .008, .297, 0x273337, M.Leather, .0037);
  b.at(desk(.404, .808, .312), deskAngle + .134);
  // A contoured shell. The palm end drops more steeply than the two
  // buttons. Keep the centre slot visible all the way to the scroll wheel.
  const profile = [
    [-.058, .021, .01], [-.056, .026, .016], [-.051, .029, .019], [-.039, .03, .024],
    [-.019, .029, .03], [-.006, .028, .035], [.002, .029, .037], [.018, .031, .039],
    [.031, .032, .036], [.044, .031, .029], [.051, .027, .02], [.056, .019, .012], [.057, .005, .006],
  ] as const;
  const sample = (j: number, i: number, side: number): Vec => {
    const [z, w, h] = profile[j]!;
    const t = i / 9;
    const gap = j < 2 ? .00054 : j === 2 ? .0008 : j === 3 || j === 4 ? .0044 : j === 5 ? .00057 : 0;
    return [side * (gap + (w - gap) * Math.sin(t * Math.PI / 2)), .006 + (h - .006) * (.4 + .6 * Math.cos(t * Math.PI / 2)), z];
  };
  const n = (j: number, i: number, side: number) =>
    unit([side * Math.sin(i / 9 * 1.57), Math.cos(i / 9 * 1.57),
      (profile[Math.max(j - 1, 0)]![2] - profile[Math.min(j + 1, profile.length - 1)]![2]) * 32]);
  b.box(0, .005, -.001, .052, .01, .107, 0x504e43, M.Enamel, .0045);
  // The split below the two buttons widens around a recessed, rubber
  // roller. Seal the front and back edges into the dark base moulding.
  for (const j of [0, profile.length - 1]) for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const a = sample(j, i, s), e = sample(j, i + 1, s);
      b.quad(a, e, [e[0] * .94, .003, e[2]], [a[0] * .94, .003, a[2]], shell, M.Enamel);
    }
  }
  for (const s of [-1, 1]) for (let j = 0; j < profile.length - 1; j++) {
    const a = sample(j, 9, s), e = sample(j + 1, 9, s);
    b.quad(a, e, [e[0] * .94, .003, e[2]], [a[0] * .94, .003, a[2]], 0x938e7d, M.Enamel);
    if (j < 6) {
      const a = sample(j, 0, s), e = sample(j + 1, 0, s);
      const inset: Vec = [e[0], e[1] - .0032, e[2]], foot: Vec = [a[0], a[1] - .0032, a[2]];
      b.quad(a, e, inset, foot, 0x6e6658, M.Enamel);
      b.quad(foot, inset, [0, inset[1], inset[2]], [0, foot[1], foot[2]], trim, M.Enamel);
    }
    for (let i = 0; i < 9; i++) {
      const edge = (k: number) => {
        const q = sample(j + 1, k, s);
        if (j === 5) { q[2] -= .00094; q[1] -= .00036; }
        return q;
      };
      b.quad(sample(j, i, s), edge(i), edge(i + 1), sample(j, i + 1, s),
        j < 5 ? (s < 0 ? 0xd6d0be : 0xc9c5b6) : shell, M.Enamel, Fx.None, undefined,
        [n(j, i, s), n(j + 1, i, s), n(j + 1, i + 1, s), n(j, i + 1, s)]);
      if (j === 5) b.quad(edge(i), sample(6, i, s), sample(6, i + 1, s), edge(i + 1), trim, M.Enamel);
    }
  }
  b.rod([-.0033, .026, -.029], [.0033, .026, -.029], .0081, 0x333632, M.Leather, 22);
  for (let k = -6; k <= 6; k++) {
    const t = k * .224;
    const y = .026 + Math.cos(t) * .008, z = -.029 + Math.sin(t) * .008;
    b.rod([-.00296, y, z], [.00296, y, z], .00037, 0x5c5e58, M.Leather, 5);
  }
  b.rod([0, .013, -.058], [0, .013, -.077], .0031, 0x524f48, M.Leather, 7);
  b.curve([0, .013, -.073], [.007, -.004, -.185], [-.127, .016, -.38], .00195, iron, M.Leather, 26);
  b.at(origin, deskAngle);
}

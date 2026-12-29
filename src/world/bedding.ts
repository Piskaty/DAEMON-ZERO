import { Fx, M, type Mesh } from './mesh';
import { spineUV } from './printShop';
import { type Vec, cross, mix, range, sub, unit } from './space';

const { sin, cos, exp, PI } = Math;
const bell = (r: number) => exp(-r * r);
const ticking = 0xd8c8a9, wool = 0x4d6c6e, facing = 0x914737;
type Stitch = { p: Vec; u: number; v: number };
type Node = Stitch & { n: Vec };

// Sample once in material coordinates. Adjacent patches share both a
// normal and their weave location, even across the lip of the mattress.
function panel(
  b: Mesh, rows: number, cols: number, dye: number,
  sample: (row: number, col: number) => Stitch,
) {
  const panel: Node[][] = [];
  for (let i = 0; i <= rows; i++) {
    const row: Node[] = [];
    for (let j = 0; j <= cols; j++) row.push({ ...sample(i, j), n: [0, 0, 0] });
    panel.push(row);
  }
  for (let i = 0; i <= rows; i++) {
    const row = panel[i]!, prev = panel[Math.max(0, i - 1)]!, next = panel[Math.min(rows, i + 1)]!;
    for (let j = 0; j <= cols; j++) {
      const along = sub(row[Math.min(cols, j + 1)]!.p, row[Math.max(0, j - 1)]!.p);
      row[j]!.n = unit(cross(along, sub(next[j]!.p, prev[j]!.p)));
    }
  }
  for (let i = 0; i < rows; i++) {
    const row = panel[i]!, next = panel[i + 1]!;
    for (let j = 0; j < cols; j++) {
      const a = row[j]!, c = next[j + 1]!;
      b.quad(a.p, row[j + 1]!.p, c.p, next[j]!.p, dye, M.Cloth, Fx.Blanket,
        [a.u, a.v, c.u, c.v], [a.n, row[j + 1]!.n, c.n, next[j]!.n]);
    }
  }
  return panel;
}

// Two sewn pieces meet at a soft, slightly flared flange. The filling
// bunches against the end of the case and thins towards its four corners.
// The underside spreads flat on the mattress. Leave a shallow old hollow
// off centre and a pair of creases running out of it towards the sleeper.
function pillow(b: Mesh) {
  const rows = 22, cols = 36;
  function cut(i: number, j: number, top: boolean): Stitch {
    const s = -cos(PI * j / cols), t = -cos(PI * i / rows);
    const fill = Math.sqrt((1 - s * s) * (1 - t * t));
    const corner = s * s * t * t;
    const seam = .674 - .01 * t + .006 * s + .015 * corner + .006 * sin(8 * s + 3 * t)
      - .021 * bell((s + .87) * 5.2) * bell((t - .97) * 3.9);
    const crown = Math.pow(fill, .74);
    const cheek = bell((s + .25) * 2.45) * bell((t - .19) * 1.67);
    const pinch = bell((s - .24 + .18 * t) * 12) * bell((t - .87) * 5.7)
      + .68 * bell((s - .37 + .146 * t) * 14) * bell((t - .95) * 8.3);
    const crease = .038 * bell((s + .42 - .17 * t) * 12) * bell((t - .71) * 2.9)
      + .019 * bell((s + .19 + .29 * t) * 9) * bell((t - .56) * 3.2)
      + .028 * bell((s - .55 - .17 * t) * 10) * bell((t + .72) * 2.2) + .061 * pinch;
    const ridges = .008 * sin(23 * s + 4 * t) * t * t + .006 * cos(13 * t - 3 * s) * s * s;
    const y = top
      ? seam + crown * (.143 - .044 * cheek - crease + ridges) + .018 * sin(6 * s) * fill
      : mix(seam, .6075, range(fill, 0, .54));
    const x = -3.536 + t * (.249 - .017 * s * s - .009 * cos(6 * s)) + .019 * s - .008 * pinch;
    const z = 2.179 + s * (.484 - .017 * t * t) - .013 * t + .008 * sin(6 * t + 2 * s);
    // Offset UV island for the pillow, so the vertex pose and the fabric
    // finish can distinguish the case from the cover in the same batch.
    // The ticking wraps vertically near the seam. Use some of the
    // meridian arc length there to avoid stretching its threads.
    return { p: [x, y, z], u: 2 + mix(.5 + .5 * s, j / cols, .39),
      v: 2 + mix(.5 + .5 * t, i / rows, .72) };
  }
  const cover = panel(b, rows, cols, ticking, (i, j) => cut(i, j, true));
  panel(b, rows, cols, 0xc3b091, (i, j) => cut(rows - i, j, false));

  // Rolled piping, measured along the actual case. It stays below the
  // yielding part of the crown so the two skins never leave the seam.
  const edge: Vec[] = [];
  for (let j = 0; j < cols; j++) edge.push(cover[0]![j]!.p);
  for (let i = 0; i < rows; i++) edge.push(cover[i]![cols]!.p);
  for (let j = cols; j > 0; j--) edge.push(cover[rows]![j]!.p);
  for (let i = rows; i > 0; i--) edge.push(cover[i]![0]!.p);
  edge.push(edge[0]!);
  b.wire(edge, .0031, 0xb69b77, M.Cloth, 5);
}

// Distance along the cloth. Use six rows for the quarter turn, fewer
// along the hanging face and the remaining rows over the sleeping area.
const cols = 43;
function across(j: number) {
  if (j < 5) return .15 * j / 5;
  if (j < 11) return .15 + .1 * (j - 5) / 6;
  return .25 + .75 * (j - 11) / (cols - 11);
}

// The blanket was pulled back at one shoulder. A long diagonal fold
// splits into two narrow ridges. Shorter folds fan out at the tucked
// foot. The radii below wrap around the .074 m mattress corner.
function drape(u: number, v: number): Vec {
  const turn = Math.max(0, Math.min(1, (u - .15) * 10)) * .5 * PI;
  const drop = Math.max(0, 1 - u / .15);
  const x0 = -3.186 + .036 * sin(8.9 * u + .24) + .131 * bell((u - .39) * 6.1);
  const x1 = -1.538 - .021 * sin(7.7 * u - 1) - .023 * bell((u - .31) * 15);
  const x = mix(x0, x1, v);
  const pull = v - .49 * (u - .29) - .093 * sin(4.4 * u);
  const long = .089 * bell((pull - .167) * 13.3) * bell((u - .48) * 2.8)
    + .053 * bell((pull - .292 + .033 * sin(12 * u)) * 27) * bell((u - .4) * 4.7);
  const gathered = .066 * bell((v + .37 * u - .373) * 19) * bell((u - .53) * 3.4)
    + .044 * bell((v + .24 * u - .203) * 31) * bell((u - .41) * 6.2)
    + .066 * bell((v + .21 * u - .864) * 13) * bell((u - .32) * 4.4);
  const tension = .036 * bell((v - .16 * u - .718) * 24) * bell((u - .42) * 2.8)
    + .048 * bell((v - .29 * u - .331) * 16) * bell((u - .81) * 6);
  const slack = .008 * sin(25 * v + 18 * u) * sin(7 * v - 21 * u)
    + .006 * sin(58 * v + 35 * u) * cos(11 * v - 6 * u) + .005 * cos(76 * v - 9 * u);
  const tuck = (1 - range(v, .84, 1)) * (1 - range(u, .89, 1));
  const loft = .014 + .006 * sin(19 * v + 6 * u) + slack + long + gathered + tension;
  const ruffles = .018 * sin(20 * v + 3 * u) + .011 * sin(43 * v - 8 * u) + .009 * cos(63 * v);
  const rise = .093 + tuck * .5 * (loft + Math.sqrt(loft * loft + .00006));
  const radius = mix(.142 + ruffles + .015 * drop, rise, range(u, .134, .25));
  const cut = .217 + .057 * sin(7 * v) + .021 * cos(17 * v + .57) + ruffles * .55;
  const y = .5335 + sin(turn) * radius - drop * cut;
  const z = 1.604 - cos(turn) * radius + Math.max(0, u - .25) * 1.728;
  return [x, y, z];
}

function blanket(b: Mesh) {
  const rows = 56;
  const cloth = panel(b, rows, cols, wool, (i, j) => {
    const u = across(j), v = i / rows;
    return { p: drape(u, v), u, v };
  });
  // Fold a contrast facing over the top of the cover. The rounded
  // return follows the side drop, with the loose tip resting on the wool.
  panel(b, 12, cols, facing, (i, j) => {
    const u = across(j), k = 12 - i;
    const turn = Math.max(0, Math.min(1, (u - .15) * 10)) * .5 * PI;
    const arc = Math.min(1, k / 4) * PI;
    const v = Math.max(0, Math.min(6, k - 4)) / rows;
    const p = drape(u, v);
    const hem = .017 + .004 * cos(u * 18);
    const binding = Math.max(0, k - 10) * .5;
    const raised = hem * (1 - cos(arc)) * (1 - .67 * range(k, 4, 10)) * (1 - binding);
    p[0] += .004 * sin(PI * binding) - hem * sin(arc);
    p[1] += raised * sin(turn);
    p[2] -= raised * cos(turn);
    return { p, u, v: -v - .031 * Math.min(1, k / 4) - .006 * binding };
  });
  // A woven binding gives the free edge a visible thickness when
  // seen edge-on from beside the kitchen or over the footboard.
  const end = cloth[rows]!;
  panel(b, 2, cols, wool, (i, j) => {
    const { p, u } = end[j]!;
    const a = (.5 - i * .5) * PI;
    const turn = Math.max(0, Math.min(1, (u - .15) * 10)) * .5 * PI;
    const h = .008 * (1 - sin(a));
    return {
      p: [p[0] + .008 * cos(a), p[1] - h * sin(turn), p[2] + h * cos(turn)],
      u, v: 1 + .007 * i,
    };
  });
  panel(b, rows, 2, wool, (i, j) => {
    const { p, v } = cloth[i]![0]!;
    const a = (.5 - .5 * j) * PI;
    return { p: [p[0], p[1] - .008 * cos(a), p[2] + .008 * (1 - sin(a))], u: -.007 * j, v };
  });
}

export function bedding(b: Mesh) {
  for (const x of [-3.689, -1.615]) {
    for (const z of [1.617, 2.823]) b.box(x, .037, z, .106, .074, .089, 0x4e3121, M.Wood);
  }
  b.box(-2.656, .503, 2.226, 2.334, .209, 1.393, 0xc5ac82, M.Cloth, .074);
  pillow(b);
  blanket(b);
}

// Both props sit on the same 1.135 m shelf. Keep the display in the
// existing clock pass so its four digits always follow the operation.
export function bedsideDeck(b: Mesh) {
  const bakelite = 0x332c27, black = 0x14191a, metal = 0xa39a84;
  const right: Vec = [1, 0, 0], flat: Vec = [0, 0, -1];
  b.at([-1.249, 1.135, 2.605], PI);
  for (const x of [-.099, .099]) b.box(x, .007, 0, .036, .014, .116, black, M.Leather);
  b.box(0, .081, 0, .294, .138, .157, bakelite, M.Enamel, .021);
  b.box(0, .081, .074, .273, .121, .018, 0x82735c, M.Steel, .007);
  b.box(0, .081, .082, .267, .115, .008, black, M.Enamel);
  b.label([-.008, .08, .0865], .229, .092, '02 14', 0xff7442, M.Sign, Fx.Clock);
  b.box(.116, .089, .0865, .009, .004, .001, 0x9f4b24, M.Enamel);
  b.box(-.017, .152, .012, .109, .01, .037, 0x816f5d, M.Enamel, .004);
  for (const x of [.072, .096]) b.box(x, .152, -.002, .015, .009, .016, black, M.Enamel);
  for (let j = 0; j < 8; j++)
    b.box(.147, .091, -.035 + j * .01, .001, .056, .005, black, M.Leather);

  // The recorder sits slightly askew. A partly wound reel, felt pressure
  // pad and red record key identify the object from the hall.
  b.at([-1.246, 1.135, 2.054], PI + .087);
  for (const x of [-.075, .075]) b.box(x, .004, 0, .018, .008, .262, black, M.Leather);
  b.box(0, .038, 0, .213, .062, .319, black, M.Enamel, .012);
  b.box(0, .066, 0, .217, .021, .324, 0xb5a98b, M.Enamel, .009);
  b.box(0, .076, .031, .185, .005, .232, bakelite, M.Enamel);
  b.box(0, .08, -.009, .168, .006, .128, 0x615044, M.Steel);
  b.box(0, .083, -.008, .16, .005, .116, black, M.Enamel);
  b.box(0, .086, -.013, .147, .002, .078, 0x4d5148, M.Enamel);
  b.plate([0, .086, .035], .123, .016, 0xffffff, M.Print, Fx.None, spineUV(15), right, flat);
  for (const x of [-.034, .034]) {
    const reel = x > 0 ? .029 : .02;
    b.rod([x, .087, -.012], [x, .088, -.012], reel, 0x39211b, M.Enamel, 16);
    b.rod([x, .088, -.012], [x, .089, -.012], .016, 0xd1bc91, M.Enamel, 16);
    b.rod([x, .089, -.012], [x, .09, -.012], .01, black, M.Enamel, 12);
    for (let i = 0; i < 6; i++) {
      const a = i * PI / 3;
      b.box(x + .009 * sin(a), .09, -.012 + .009 * cos(a), .004, .001, .004, metal, M.Enamel);
    }
  }
  for (let i = 0; i < 9; i++)
    b.box(-.02, .077, -.143 + i * .0061, .121, .001, .0034, black, M.Leather);
  b.plate([.065, .077, -.118], .041, .018, 0xffffff, M.Print, Fx.None, spineUV(13), right, flat);
  b.box(0, .079, .102, .184, .007, .057, black, M.Enamel);
  for (let i = 0; i < 5; i++) {
    const x = -.071 + .0355 * i;
    b.box(x, .087, .108, .033, .02, .048, i === 4 ? 0xb83f29 : 0x4b4d48, M.Enamel, .0021);
    b.box(x, .097, .127, .027, .0013, .003, 0x898776, M.Steel);
    if (i === 0 || i === 2) {
      const d = i ? .0055 : -.0055;
      for (const offset of [-.004, .004])
        b.quad([x + offset - d, .0974, .094], [x + offset + d, .0974, .1],
          [x + offset - d, .0974, .106], [x + offset - d, .0974, .106], ticking, M.Enamel);
    } else if (i === 1) {
      b.quad([x - .006, .0974, .093], [x + .007, .0974, .1],
        [x - .006, .0974, .107], [x - .006, .0974, .107], ticking, M.Enamel);
    } else if (i === 3) b.box(x, .0974, .1, .011, .001, .011, ticking, M.Enamel);
    else b.rod([x, .097, .1], [x, .098, .1], .0058, ticking, M.Enamel, 12);
  }
  b.at([0, 0, 0]);
}

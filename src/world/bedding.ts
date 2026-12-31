import { dye, horizon } from './fabric';
import { Fx, M, type Mesh } from './mesh';
import { photoUV, spineUV } from './printShop';
import { type Vec, cross, lerp, mix, random, range, sub, unit } from './space';

const { sin, cos, exp, PI } = Math;
const bell = (r: number) => exp(-r * r);
const ticking = 0xd8c8a9, wool = 0x4d6c6e, facing = 0x914737;
type Stitch = { p: Vec; u: number; v: number; light?: number };
type Node = Stitch & { n: Vec; color: number };

// Sample once in material coordinates. Adjacent patches share both a
// normal and their weave location, even across the lip of the mattress.
function panel(
  b: Mesh, rows: number, cols: number, pigment: number,
  sample: (row: number, col: number) => Stitch,
  fx = Fx.Blanket,
) {
  const panel: Node[][] = [];
  for (let i = 0; i <= rows; i++) {
    const row: Node[] = [];
    for (let j = 0; j <= cols; j++) row.push({ ...sample(i, j), n: [0, 0, 0], color: 0 });
    panel.push(row);
  }
  for (let i = 0; i <= rows; i++) {
    const row = panel[i]!, prev = panel[Math.max(0, i - 1)]!, next = panel[Math.min(rows, i + 1)]!;
    for (let j = 0; j <= cols; j++) {
      const along = sub(row[Math.min(cols, j + 1)]!.p, row[Math.max(0, j - 1)]!.p);
      const node = row[j]!;
      const n = node.n = unit(cross(along, sub(next[j]!.p, prev[j]!.p)));
      let blocked = 0;
      for (const sign of [-1, 1]) {
        const p = node.p;
        const side = row[j + sign]?.p ?? p, end = panel[i + sign]?.[j]!.p ?? p;
        blocked += Math.max(horizon(p, n, side), horizon(p, n, row[j + 3 * sign]?.p ?? side));
        blocked += Math.max(horizon(p, n, end), horizon(p, n, panel[i + 3 * sign]?.[j]!.p ?? end));
      }
      node.color = dye(pigment, (node.light ?? 1) * (1 - .34 * blocked));
    }
  }
  for (let i = 0; i < rows; i++) {
    const row = panel[i]!, next = panel[i + 1]!;
    for (let j = 0; j < cols; j++) {
      const a = row[j]!, r = row[j + 1]!, c = next[j + 1]!, l = next[j]!;
      b.quad(a.p, r.p, c.p, l.p, pigment, M.Cloth, fx,
        [a.u, a.v, r.u, r.v, c.u, c.v, l.u, l.v], [a.n, r.n, c.n, l.n], [a.color, r.color, c.color, l.color]);
    }
  }
  return panel;
}

// Two sewn pieces meet at a soft, slightly flared flange. The filling
// bunches against the end of the case and thins towards its four corners.
// The underside spreads flat on the mattress. Leave a shallow old hollow
// off centre and a pair of creases running out of it towards the sleeper.
function pillow(b: Mesh) {
  const rows = 26, cols = 40;
  function cut(i: number, j: number, top: boolean): Stitch {
    const s = -cos(PI * j / cols), t = -cos(PI * i / rows);
    const fill = Math.sqrt((1 - s * s) * (1 - t * t));
    const corner = s * s * t * t;
    const tucked = bell((s + .87) * 5.2) * bell((t - .97) * 3.9);
    const seam = .664 - .012 * t + .008 * s + .009 * corner + .008 * sin(8 * s + 3 * t)
      - .026 * tucked + .021 * bell((s - .748) * 5) * bell((t - .76) * 4.8);
    const crown = Math.pow(fill, .74);
    const cheek = bell((s + .25) * 2.89) * bell((t - .19) * 2.31);
    const pinch = bell((s - .24 + .18 * t) * 12) * bell((t - .87) * 5.7)
      + .68 * bell((s - .37 + .146 * t) * 14) * bell((t - .95) * 8.3);
    const crease = .052 * bell((s + .42 - .17 * t) * 12) * bell((t - .71) * 2.9)
      + .019 * bell((s + .19 + .29 * t) * 9) * bell((t - .56) * 3.2)
      + .042 * bell((s - .55 - .17 * t) * 10) * bell((t + .72) * 2.2) + .087 * pinch
      + .029 * bell((s + .56 + .57 * t) * 8) * bell((t + .35) * 3.7)
      + .017 * bell((s + .74 - .29 * t) * 12) * bell((t - .16) * 2.3);
    const ridges = .014 * sin(23 * s + 4 * t) * t * t + .013 * cos(13 * t - 3 * s) * s * s
      + .023 * bell((s + .52 - .49 * t) * 7.6) * bell((t - .27) * 2.45);
    const y = top
      ? seam + crown * (.153 - .059 * cheek - crease + ridges) + .019 * sin(6 * s) * fill
      : mix(seam, .6075, range(fill, 0, .44));
    const x = -3.536 + t * (.249 - .017 * s * s - .009 * cos(6 * s)) + .026 * s - .012 * pinch;
    const z = 2.179 + s * (.484 - .017 * t * t) - .024 * t + .009 * sin(6 * t + 2 * s) + .033 * tucked;
    // Offset UV island for the pillow, so the vertex pose and the fabric
    // finish can distinguish the case from the cover in the same batch.
    // The ticking wraps vertically near the seam. Use some of the
    // meridian arc length there to avoid stretching its threads.
    return { p: [x, y, z], u: 2 + mix(.5 + .5 * s, j / cols, .39), light: top ? 1 : .53 + .47 * (1 - fill),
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
const cols = 49;
function across(j: number) {
  if (j < 6) return .15 * j / 6;
  if (j < 12) return .15 + .1 * (j - 6) / 6;
  return .25 + .75 * (j - 12) / (cols - 12);
}

// The blanket was pulled back at one shoulder. A long diagonal fold
// splits into two narrow ridges. Shorter folds fan out at the tucked
// foot. The radii below wrap around the .074 m mattress corner.
function drape(u: number, v: number): Vec {
  const turn = Math.max(0, Math.min(1, (u - .15) * 10)) * .5 * PI;
  const drop = Math.max(0, 1 - u / .15);
  const x0 = -3.197 + .057 * sin(8.9 * u + .24) + .231 * bell((u - .39) * 6.1)
    + .059 * bell((u - .218) * 17) - .033 * bell((u - .583) * 11);
  const x1 = -1.538 - .021 * sin(7.7 * u - 1) - .039 * bell((u - .31) * 15);
  const x = mix(x0, x1, v);
  const pull = v - .49 * (u - .29) - .093 * sin(4.4 * u);
  const long = .117 * bell((pull - .196) * 15.3) * bell((u - .48) * 2.8)
    + .066 * bell((pull - .277 + .039 * sin(12 * u)) * 33) * bell((u - .4) * 4.7);
  const gathered = .066 * bell((v + .37 * u - .373) * 19) * bell((u - .53) * 3.4)
    + .044 * bell((v + .24 * u - .203) * 31) * bell((u - .41) * 6.2)
    + .066 * bell((v + .21 * u - .864) * 13) * bell((u - .32) * 4.4);
  const tension = .067 * bell((v - .16 * u - .718 - .06 * cos(8 * u)) * 24) * bell((u - .42) * 3.3)
    + .064 * bell((v - .29 * u - .331) * 21) * bell((u - .81) * 6)
    + .039 * bell((v + .36 * u - .932) * 29) * bell((u - .582) * 5.3);
  // The free corner has been dragged towards the foot. The trough next
  // to the ridge flattens against the mattress before the next buckle.
  const ridge = v - .76 * (u - .31) - .211 - .069 * sin(u * 7);
  const buckle = (.071 * bell(26 * ridge) - .055 * bell(24 * (ridge - .047))) * bell((u - .463) * 5.7);
  const slack = .009 * sin(25 * v + 18 * u) * sin(7 * v - 21 * u)
    + .007 * sin(59 * v + 35 * u) * cos(11 * v - 6 * u) + .005 * cos(76 * v - 9 * u);
  const tuck = (1 - range(v, .84, 1)) * (1 - range(u, .89, 1));
  const loft = .014 + .006 * sin(19 * v + 6 * u) + slack + long + gathered + tension + buckle;
  const ruffles = .023 * sin(20 * v + 3 * u) + .014 * sin(43 * v - 8 * u) + .009 * cos(63 * v);
  const rise = .089 + tuck * .5 * (loft + Math.sqrt(loft * loft + .00006));
  const crease = .064 * bell((v - .587 + .12 * drop) * 17) + .048 * bell((v - .771 - .07 * drop) * 27)
    + .043 * bell((v - .341 + .092 * drop) * 29) - .021 * bell((v - .304 + .104 * drop) * 33);
  const radius = mix(.142 + ruffles + .026 * drop + crease, rise, range(u, .134, .283));
  const cut = .183 + .074 * sin(7 * v) + .021 * cos(17 * v + .57) + ruffles * .66
    + .158 * bell((v - .313) * 4.4) + .096 * bell((v - .962) * 7.6) - .048 * bell((v - .608) * 15);
  const y = .5335 + sin(turn) * radius - drop * cut;
  const z = 1.604 - cos(turn) * radius + Math.max(0, u - .25) * 1.728;
  return [x, y, z];
}

// Two loose bundles per knot. Lay the warp ends across the rounded
// mattress and let them curl down where they leave the ticking.
function fringe(b: Mesh, edge: Node[]) {
  const rand = random(0xb017);
  for (let j = 0; j < cols; j++) {
    const from = edge[j]!.p, to = edge[j + 1]!.p;
    const tangent = unit(sub(to, from));
    const count = Math.max(1, Math.round(Math.hypot(...sub(to, from)) / .021));
    const face = edge[j]!.n;
    for (let i = 0; i < count; i++) {
      const start = lerp(from, to, (i + .49 + .19 * (rand() - .5)) / count);
      const slack = .047 + .026 * rand(), sweep = (rand() - .5) * .026;
      const gap = j < 11;
      for (const sign of [-1, 1]) {
        const tint = rand() > .69 ? 0xb59662 : rand() < .32 ? 0x7d654a : 0x9a8159;
        const length = rand() < .086 ? .026 : slack * (.84 + .19 * rand());
        const wiggle = rand() * 6.28;
        const twist = (rand() - .5) * .028;
        panel(b, 5, 1, tint, (row, side) => {
          const t = row / 5;
          const width = (.0037 - .0018 * t) * (2 * side - 1);
          const across = width + sweep * t + sign * .0035 + twist * t * t + .0021 * sin(t * 7 + wiggle);
          const fall = length * t * (gap ? .32 : .18);
          const advance = length * t - fall * t;
          let x = start[0] + .003 + advance;
          let y = start[1] - .005 * face[1] + .0036 * sin(t * PI) - fall * (1 + 1.63 * t);
          const z = start[2] - .005 * face[2];
          if (!gap) {
            const dx = Math.max(0, x + 1.563);
            const rise = .5335 + Math.sqrt(Math.max(0, .074 ** 2 - dx * dx));
            y = Math.max(y, rise + .002);
          } else x -= .016 * t * t;
          return {
            p: [x + tangent[0] * across, y + tangent[1] * across, z + tangent[2] * across],
            u: t, v: side, light: .49 + .44 * t,
          };
        }, Fx.None);
      }
    }
  }
}

function blanket(b: Mesh) {
  const rows = 61;
  // Width of the loose return grows at the corner nearest the sleeper.
  // Keep the mill's red edging a constant width when the wool turns back.
  const edging = .055;
  const reach = (u: number) => .087 + .131 * bell((u - .416) * 7.3)
    + .059 * bell((u - .273) * 13.4) + .019 * (.5 + .5 * sin(u * 17.4 + .25));
  const cloth = panel(b, rows, cols, wool, (i, j) => {
    const u = across(j), v = i / rows;
    const contact = v - reach(u);
    return { p: drape(u, v), u, v, light: .37 + .63 * range(contact, -.006, .043) };
  });
  // Roll the wool over its own thickness, gathering at one shoulder and
  // splitting into two ridges. Rest the bound edge on the actual surface
  // tessellated above, including the full quarter-turn over the bedside.
  const fold = (k: number, j: number): Stitch => {
    const u = across(j), length = reach(u);
    const turn = Math.max(0, Math.min(1, (u - .15) * 10)) * .5 * PI;
    const arc = Math.min(1, k / 5) * PI;
    const bound = Math.max(0, Math.min(1, (k - 15) / 5));
    const v = (length - edging) * Math.max(0, Math.min(1, (k - 5) / 10)) + edging * bound;
    const row = Math.floor(v * rows);
    const p = lerp(cloth[row]![j]!.p, cloth[row + 1]![j]!.p, v * rows - row);
    const hem = .022 + .006 * cos(u * 18) + .016 * bell((u - .317) * 12);
    const binding = Math.max(0, k - 20) / 3;
    const along = v / length;
    const crease = .059 * bell((along - .63 + .23 * cos(13 * u)) * 4.7) * bell((u - .413) * 8.6)
      + .046 * bell((along - .76 + .138 * sin(21 * u)) * 6.7) * bell((u - .276) * 12.3);
    const raised = hem * (1 - cos(arc)) * (1 - .68 * range(along, .24, 1)) * (1 - binding)
      + crease * sin(PI * along) + .009 * sin(PI * bound);
    p[0] += .007 * sin(PI * binding) - hem * sin(arc);
    p[1] += raised * sin(turn);
    p[2] -= raised * cos(turn);
    return { p, u, v: -v - .04 * Math.min(1, k / 5), light: 1 - .27 * binding };
  };
  panel(b, 15, cols, 0x4c6564, fold);
  panel(b, 8, cols, facing, (i, j) => {
    const panel = fold(15 + i, j);
    panel.v = -.45 - edging * Math.min(1, i / 5) - .003 * Math.max(0, i - 5);
    return panel;
  });
  // A woven binding gives the free edge a visible thickness when
  // seen edge-on from beside the kitchen or over the footboard.
  const end = cloth[rows]!;
  fringe(b, end);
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

// A loose percale sheet caught between the ticking and the mattress.
// The volume of the pillow presses it down. Two narrow wrinkles escape
// the compressed area and meet a pleat rolling over the mattress lip.
function sheet(b: Mesh) {
  const rows = 38, columns = 34;
  const slipping = panel(b, rows, columns, 0xdaceb0, (i, j) => {
    const t = i / rows;
    const drop = Math.max(0, 1 - j / 5);
    const turn = .5 * PI * Math.min(1, Math.max(0, (j - 5) / 5));
    const x = -3.759 + t * 1.036;
    const z0 = 1.604 + 1.25 * Math.max(0, (j - 10) / (columns - 10));
    const a = (x + 3.536 - .049 * (z0 - 2.179)) / .238;
    const q = (z0 - 2.179 + .061 * (x + 3.536)) / .461;
    const footprint = a ** 6 + q ** 6;
    const free = range(footprint, .17, 1.51) * (1 - range(t, .681, .91));
    const d = z0 - 1.604;
    const pinch = t + .291 * d - .517;
    const roll = .039 * bell(pinch * 19) * bell((d - .27) * 2.66)
      + .021 * bell((pinch + .081 + .031 * sin(7 * d)) * 29) * bell((d - .37) * 3.54)
      + .015 * bell((t - .467 + .08 * sin(d * 6.7)) * 34) * bell((d - .905) * 5);
    const loosen = .019 * bell((t - .23 - .068 * drop) * 13) + .008 * sin(t * 27 + drop)
      + .015 * bell((t - .374 + .044 * drop) * 24);
    const r = .078 + free * (.005 + roll + .003 * sin(t * 73 + d * 17) + .002 * cos(39 * d - 11 * t))
      + (.017 + loosen) * (1 - range(j, 5, 10));
    const cut = .081 + .059 * t + .041 * sin(12 * t) + .029 * sin(18 * t + .34)
      + .047 * bell((t - .413) * 7.5);
    const z = z0 - r * cos(turn);
    const y = .5335 + sin(turn) * r - drop * cut;
    const light = (.27 + .73 * range(footprint, .37, 2.53)) * (1 - .46 * range(t, .63, .935));
    return { p: [x, y, z], u: t, v: j / columns, light };
  }, Fx.None);
  // The rolled hem disappears under the blanket at the first deep fold.
  b.wire(slipping.map(row => row[0]!.p), .003, 0xc3b091, M.Cloth, 4);
}

export function bedding(b: Mesh) {
  for (const x of [-3.689, -1.615]) {
    for (const z of [1.617, 2.823]) b.box(x, .037, z, .106, .074, .089, 0x4e3121, M.Wood);
  }
  b.box(-2.656, .503, 2.226, 2.334, .209, 1.393, 0xbfa783, M.Cloth, .074);
  sheet(b);
  pillow(b);
  blanket(b);
}

// Two saved instant prints were pinned to the end panel, then moved.
// The exposed holes and an old adhesive strip survive between them.
export function shelfPrints(b: Mesh) {
  const x = -1.257;
  b.plate([x + .064, .588, 1.7835], .108, .018, 0x986c40, M.Cloth, Fx.None, undefined,
    [-.968, .242, 0], [.242, .968, 0]);
  for (const [u, y, angle, id] of [[-.057, .925, -.146, 0], [.052, .743, .074, 2]] as const) {
    const dx: Vec = [-cos(angle), sin(angle), 0], dy: Vec = [sin(angle), cos(angle), 0];
    b.plate([x + u, y, 1.781], .163, .185, 0xe7d2ab, M.Print, Fx.None, photoUV(id), dx, dy);
    b.plate([x + u + .077 * dy[0], y + .077 * dy[1], 1.78], .056, .035,
      0xb79869, M.Cloth, Fx.None, undefined, [-1, 0, 0]);
    b.rod([x + u, y + .079, 1.786], [x + u, y + .079, 1.774], .0059, id ? 0xb55c35 : 0xb8994b, M.Steel, 8);
  }
  for (const [u, y] of [[.017, .586], [-.118, .724], [.056, .968]] as const)
    b.rod([x + u, y, 1.785], [x + u, y, 1.783], .0024, 0x341e14, M.Wood, 5);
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

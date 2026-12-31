import { Mesh, M, Fx } from './mesh';
import { basin } from './sink';
import { type Vec, add, cross, scale, sub, unit } from './space';

// Counter in kitchen-local coordinates. A cutout accepts the rolled rim
// of the pressed basin. The cabinet, drain and rack all share this recess.
export function sink(b: Mesh) {
  const laminate = 0xcbba9e,
    steel = 0x9e9c91,
    brushed = 0x92938a;
  const left = 0.057,
    right = 0.657;
  for (const [x, r, z, f] of [
    [-1.193, left, 0, 0.77],
    [right, 0.817, 0, 0.77],
    [left, right, 0, 0.204],
    [left, right, 0.612, 0.77],
  ] as const)
    b.box((x + r) / 2, 0.91, (z + f) / 2, r - x, 0.058, f - z, laminate, M.Enamel);
  b.box(-0.188, 0.903, 0.773, 2.01, 0.018, 0.009, 0xb19c7a, M.Steel);
  b.box(-0.188, 0.919, 0.774, 2.01, 0.004, 0.006, 0x684a34, M.Wood);
  const bottom = (x: number) => basin.floor + Math.abs(x - basin.drainX) * basin.slope;
  const lip = [
    [0.938, 0.337, 0.242, 0.051],
    [0.947, 0.335, 0.24, 0.051],
    [0.952, 0.33, 0.236, 0.05],
    [0.952, 0.303, 0.21, 0.057],
    [0.943, 0.294, 0.202, 0.064],
    [0.932, 0.288, 0.196, 0.067],
    [0.818, 0.278, 0.183, 0.074],
    [0.794, 0.261, 0.168, 0.081],
    [0.787, 0.242, 0.15, 0.084],
  ] as const;
  const rim = (ring: number, side: number, j: number): Vec => {
    const [y, w, d, r] = lip[ring]!;
    const a = (side * Math.PI) / 2 + (j * Math.PI) / 10;
    const x = .357 + (side === 1 || side === 2 ? r - w : w - r) + Math.cos(a) * r;
    return [
      x,
      ring === lip.length - 1 ? bottom(x) : y,
      0.408 + (side < 2 ? d - r : r - d) + Math.sin(a) * r,
    ];
  };
  // The press die rounds over the lip and into the basin. Match the
  // normals at each ring, including both ends of the long straight sides.
  function normal(ring: number, side: number, j: number): Vec {
    if (ring === lip.length - 1) {
      const fall = Math.sign(basin.drainX - rim(ring, side, j)[0]);
      // These rings wind around the outside of the pressed sheet.
      return unit([-fall * basin.slope, -1, 0]);
    }
    const a = side * Math.PI / 2 + j * Math.PI / 10;
    const around: Vec = [-Math.sin(a), 0, Math.cos(a)];
    const section = sub(rim(Math.min(ring + 1, lip.length - 1), side, j), rim(Math.max(0, ring - 1), side, j));
    return unit(cross(around, section));
  }
  for (let n = 1; n < lip.length; n++)
    for (let s = 0; s < 4; s++) {
      for (let i = 0; i < 6; i++) {
        const t = i === 5 ? (s + 1) % 4 : s,
          k = (i + 1) % 6;
        b.quad(rim(n - 1, s, i), rim(n - 1, t, k), rim(n, t, k), rim(n, s, i), steel, M.Steel, b.fx,
          undefined, [normal(n - 1, s, i), normal(n - 1, t, k), normal(n, t, k), normal(n, s, i)],
          n === lip.length - 1 ? [steel, steel, brushed, brushed] : undefined);
      }
    }
  // Shallow pressed falls on both sides of the waste. The jet lands on
  // steel with a clear path to the strainer on its left.
  for (const [lo, hi] of [[.109, basin.drainX], [basin.drainX, .606]] as const) {
    b.quad([lo, bottom(lo), .254], [lo, bottom(lo), .562], [hi, bottom(hi), .562],
      [hi, bottom(hi), .254], brushed, M.Steel);
  }
  strainer(b);
  mixer(b);
  utensilCrock(b);

  // The roll-up rack rests across both lips, clear of the stream.
  for (const z of [.181, .634]) {
    b.box(.589, .962, z, .161, .019, .025, 0x303433, M.Enamel, .004);
    b.box(.589, .969, z, .144, .005, .012, 0x586365, M.Enamel);
  }
  for (let i = 0; i < 7; i++) {
    const x = .526 + i * .021;
    b.rod([x, .965, .18], [x, .965, .635], .0046, steel, M.Steel, 10);
  }
}

// A thrown stoneware crock on the laminate, just behind the draining rack.
function utensilCrock(b: Mesh) {
  const x = .677, z = .095;
  const steel = 0xcac9b9, slip = 0xd5b98d;
  b.rod([x, .939, z], [x, .945, z], .046, 0xa58164, M.Enamel, 24);
  b.lathe([x, .943, z], [x, 1.083, z], [
    [0, .046], [.033, .052], [.082, .055], [.87, .053], [.946, .056],
    [.986, .055], [1, .053], [1, .05], [.978, .047], [.91, .047],
  ], 0xa54c2f, M.Enamel, 28);
  b.lathe([x, .953, z], [x, 1.071, z], [[1, .047], [0, .048], [0, 0]], 0x56291b, M.Enamel, 24);
  for (const [y, r, h] of [[1.057, .0538, .0036], [1.052, .0538, .0012], [.966, .0554, .002]] as const)
    b.lathe([x, y, z], [x, y + h, z], [[0, r], [1, r]], slip, M.Enamel, 28);

  // Both bowls follow the angle of their handles. A flared oval and
  // changing normals catch a crescent of light inside the concavity.
  function spoon(heel: Vec, center: Vec, turn: number, wood: boolean) {
    const axis = unit(sub(center, heel)), side = unit(cross(axis, [Math.sin(turn), .14, Math.cos(turn)]));
    const face = cross(side, axis);
    const color = wood ? 0x8b4827 : steel, mat = wood ? M.Wood : M.Steel;
    const rx = wood ? .021 : .0165, ry = rx * 1.48;
    b.lathe(heel, add(center, add(scale(axis, -ry * .91), scale(face, .006))),
      [[0, .0062], [.35, .0061], [.87, .0045], [1, .0054]], color, mat, 9);
    const pt = (r: number, i: number) => {
      const angle = i * Math.PI / 10;
      const u = r * Math.cos(angle), v = r * Math.sin(angle);
      const p = add(center, add(scale(side, rx * u * (1 + .14 * v)), scale(axis, ry * v)));
      const normal = unit(sub(face, add(scale(side, u * .014 / rx), scale(axis, v * .014 / ry))));
      return { p: add(p, scale(face, .007 * r * r)), normal };
    };
    for (let i = 0; i < 20; i++) {
      for (let j = 0; j < 4; j++) {
        const a = pt(j / 4, i), d = pt(j / 4, i + 1);
        const c = pt((j + 1) / 4, i + 1), e = pt((j + 1) / 4, i);
        b.quad(a.p, e.p, c.p, d.p, color, mat, b.fx, undefined, [a.normal, e.normal, c.normal, d.normal]);
      }
    }
    if (wood) b.wire(Array.from({ length: 21 }, (_, i) => pt(1, i).p), .0015, 0x985732, mat, 5);
  }
  spoon([.689, .953, .098], [.624, 1.197, .088], -.49, true);
  spoon([.658, .953, .081], [.669, 1.166, .148], .56, false);
  // A pair of chopsticks of slightly different lengths rests at the back.
  for (const i of [0, 1]) {
    const end: Vec = [.692 + .026 * i, 1.228 + .008 * i, .044 + .01 * i];
    b.lathe([.681 + .005 * i, .953, .098], end,
      [[0, .002], [.91, .0038], [.995, .004], [1, .003], [1, 0]], 0x562c1c, M.Wood, 7);
  }
  const tines: Vec = [.723, 1.164, .119];
  b.lathe([.667, .953, .095], tines,
    [[0, .006], [.72, .004], [.921, .004], [.989, .01], [1, .01], [1, 0]], steel, M.Steel, 11);
  for (let i = 0; i < 4; i++) {
    const xx = tines[0] + (i - 1.5) * .0049;
    b.lathe([xx, tines[1] - .005, tines[2]], [xx + .012, 1.208, .127],
      [[0, .00185], [.82, .00124], [1, .00048]], steel, M.Steel, 6);
  }
}

function strainer(b: Mesh) {
  const { drainX: x, drainZ: z, floor: y } = basin;
  const steel = 0xbfb8a4;
  b.lathe([x, y - .001, z], [x, y + .0024, z],
    [[0, .051], [.85, .048], [1, .045], [1, .04], [.2, .034]],
    steel, M.Steel, 32);
  b.rod([x, y, z], [x, y + .0007, z], .0375, 0x0c1314, M.Enamel, 28);
  b.lathe([x, y + .0008, z], [x, y + .0027, z],
    [[0, .035], [.79, .034], [.81, .031], [0, .03]], 0x8c928a, M.Steel, 32);
  const point = (r: number, a: number): Vec =>
    [x + r * Math.cos(a), y + .0013 + r * .035, z + r * Math.sin(a)];
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    b.quad(point(.012, a + .131), point(.032, a + .084), point(.032, a - .084),
      point(.012, a - .131), steel, M.Steel);
  }
  b.lathe([x, y, z], [x, y + .007, z],
    [[0, .016], [.49, .014], [.49, .007], [.86, .006], [1, .005], [1, 0]],
    steel, M.Steel, 16);
  b.box(x, y + .0071, z, .006, .00025, .0014, 0x31271e, M.Enamel);
}

function mixer(b: Mesh) {
  const { x, z, hot, cold, back, nozzle } = basin;
  const chrome = 0xbcb9ac, gasket = 0x262724, brass = 0xad895b;
  for (const q of [hot, cold, x]) {
    b.rod([q, .939, back], [q, .943, back], .033, gasket, M.Enamel, 16);
    b.lathe([q, .942, back], [q, 1.014, back],
      [[0, .033], [.067, .033], [.108, .031], [.13, .025], [.2, .023],
        [.33, .021], [.8, .019], [.87, .021], [.95, .021], [1, .018], [1, .014]],
      chrome, M.Steel, 18);
    b.rod([q, 1.012, back], [q, 1.017, back], .016, gasket, M.Enamel, 14);
    if (q === x) continue;
    // The porcelain grip pivots about the cartridge. An engraved H/C
    // remains legible from above even when the circuit is dimmed.
    const dir = q === hot ? -1 : 1;
    const fx = q === hot ? Fx.TapHot : Fx.TapCold;
    b.lathe([q, 1.016, back], [q, 1.048, back],
      [[0, .019], [.14, .021], [.83, .021], [.95, .019], [1, .015], [1, .012]],
      chrome, M.Steel, 18, fx);
    b.rod([q, 1.046, back], [q, 1.049, back], .0128,
      q === hot ? 0xb63420 : 0x1e5476, M.Enamel, 16, fx);
    const enamel = 0xf3e7c9;
    if (q === hot) {
      for (const sign of [-1, 1])
        b.box(q + sign * .004, 1.0493, back, .002, .00065, .013, enamel, M.Enamel, 0, fx);
      b.box(q, 1.0493, back, .006, .00065, .002, enamel, M.Enamel, 0, fx);
    } else {
      const pt = (a: number, r: number): Vec => [q + Math.cos(a) * r, 1.0496, back + Math.sin(a) * r];
      for (let i = 0; i < 9; i++) {
        const a = .66 + .55 * i;
        b.quad(pt(a, .0051), pt(a + .55, .0051), pt(a + .55, .0072), pt(a, .0072), enamel, M.Enamel, fx);
      }
    }
    const stem = (length: number): Vec => [q + dir * length, 1.031 + .106 * length, back];
    b.lathe(stem(.016), stem(.041),
      [[0, .009], [.55, .007], [.79, .011], [1, .011]], brass, M.Steel, 12, fx);
    b.lathe(stem(.039), stem(.093),
      [[0, .0095], [.22, .0105], [.67, .013], [.84, .013], [.97, .01], [1, .006]],
      enamel, M.Enamel, 12, fx);
    b.rod(stem(.091), stem(.094), .0067, brass, M.Steel, 10, fx);
  }
  const neck: Vec[] = [[x, 1.015, back]];
  for (let i = 0; i <= 16; i++) {
    const a = Math.PI * i / 16;
    neck.push([x, 1.191 + .136 * Math.sin(a), back + (z - back) * (.5 - .5 * Math.cos(a))]);
  }
  b.wire(neck, .0136, chrome, M.Steel, 16);
  b.rod([x, 1.016, back], [x, 1.021, back], .0167, brass, M.Steel, 18);
  // Threaded end cap, gasket and recessed diffuser.
  b.rod([x, 1.191, z], [x, 1.199, z], .0144, gasket, M.Enamel, 18);
  b.lathe([x, 1.197, z], [x, nozzle, z],
    [[0, .014], [.13, .018], [.22, .018], [.26, .0174], [.32, .018],
      [.81, .018], [.98, .0165], [1, .012], [.91, .011]], chrome, M.Steel, 22);
  b.rod([x, nozzle + .0015, z], [x, nozzle + .003, z], .0111, 0x3c3931, M.Steel, 16);
  for (let i = -3; i <= 3; i++) {
    const r = Math.sqrt(.0105 ** 2 - (.003 * i) ** 2);
    b.box(x + i * .003, nozzle + .0011, z, .0007, .0006, r * 2, chrome, M.Steel);
  }
}

export function stoveDetails(b: Mesh) {
  rail(b);
  const steel = 0xa49778;
  // Lid with a rolled metal edge, Bakelite grip and crimped spout.
  b.lathe(
    [-0.163, 1.116, 0.226],
    [-0.163, 1.173, 0.226],
    [
      [0, 0.084],
      [0.087, 0.086],
      [0.14, 0.083],
      [0.45, 0.017],
      [0.59, 0.014],
      [0.67, 0.022],
      [0.92, 0.025],
      [1, 0.017],
      [1, 0],
    ],
    0x292422,
    M.Enamel,
    27,
  );
  b.lathe(
    [-0.163, 1.115, 0.226],
    [-0.163, 1.126, 0.226],
    [
      [0, 0.085],
      [0.35, 0.087],
      [0.58, 0.086],
      [1, 0.074],
    ],
    steel,
    M.Steel,
    27,
  );
  b.lathe(
    [-0.163, 0.944, 0.226],
    [-0.163, 0.961, 0.226],
    [
      [0, 0.111],
      [0.41, 0.125],
      [1, 0.125],
    ],
    0x43403d,
    M.Steel,
    26,
  );
  b.rod([0.014, 1.119, 0.224], [0.016, 1.122, 0.224], 0.0145, 0x13181a, M.Enamel, 16);
  for (const x of [-0.54, -0.414]) {
    // Wrap the old roaster's labels around the cylinders.
    const [u, v, r, t] = b.atlas.tile(x < -0.5 ? 'KOPI|EAST   •   04' : 'SUGAR|RATION  02') as [
      number,
      number,
      number,
      number,
    ];
    const point = (i: number, y: number): Vec => [
      x + 0.059 * Math.sin((i - 6) * 0.164),
      y,
      0.133 + 0.059 * Math.cos((i - 6) * 0.164),
    ];
    for (let i = 0; i < 12; i++)
      b.quad(
        point(i, 0.991),
        point(i + 1, 0.991),
        point(i + 1, 1.044),
        point(i, 1.044),
        0xe9d5a5,
        M.Print,
        undefined,
        [u + ((r - u) * i) / 12, v, u + ((r - u) * (i + 1)) / 12, t],
      );
    for (const y of [0.949, 1.076])
      b.lathe(
        [x, y, 0.133],
        [x, y + 0.003, 0.133],
        [
          [0, 0.058],
          [0.44, 0.059],
          [1, 0.058],
        ],
        steel,
        M.Steel,
        18,
      );
  }
  // Cotton hanging over the drawer pull. Consistent folding normals let
  // the threads catch the warm tube light at grazing angles.
  const cloth = (i: number, j: number): Vec => {
    const x = i / 22,
      y = j / 13;
    return [
      0.437 + x * 0.178 + 0.011 * Math.sin(y * 4 + x) * y,
      0.722 - y * 0.388 + 0.012 * y * Math.cos(x * 13) + 0.009 * Math.sin(x * 5),
      0.82 +
        Math.sin(19 * x + y * 1.6) * (0.008 + 0.007 * y) +
        0.011 * Math.cos(x * 8 - y * 3) * y -
        0.028 * Math.exp(-y * 24),
    ];
  };
  const n = (i: number, j: number) =>
    unit(cross(sub(cloth(i, j + 0.1), cloth(i, j - 0.1)), sub(cloth(i + 0.1, j), cloth(i - 0.1, j))));
  for (let i = 0; i < 22; i++)
    for (let j = 0; j < 13; j++)
      b.quad(
        cloth(i, j),
        cloth(i, j + 1),
        cloth(i + 1, j + 1),
        cloth(i + 1, j),
        i === 1 || i === 3 || i === 19 || j === 11 ? 0x345551 : 0xc2b190,
        M.Cloth,
        undefined,
        undefined,
        [n(i, j), n(i, j + 1), n(i + 1, j + 1), n(i + 1, j)],
      );
}

// A rail hung in front of the tiled return. All five hooks and their
// utensils clear the kettle bail, moving carafe and the gooseneck tap.
function rail(b: Mesh) {
  const brass = 0xbd9054, steel = 0xc3bba4, walnut = 0x844328;
  for (const x of [-0.596, 0.657]) {
    b.rod([x, 1.568, 0.021], [x, 1.568, 0.038], 0.033, brass, M.Steel, 18);
    b.rod([x, 1.568, 0.038], [x, 1.568, 0.099], 0.012, brass, M.Steel, 10);
    b.rod([x, 1.568, 0.098], [x, 1.568, 0.109], 0.018, 0x484138, M.Steel, 7);
  }
  b.rod([-0.633, 1.568, 0.089], [0.694, 1.568, 0.089], 0.011, brass, M.Steel, 12);
  for (const [j, x] of [-0.514, -0.351, -0.248, 0.109, 0.502].entries()) {
    b.wire([[x, 1.553, 0.075], [x, 1.577, 0.074], [x, 1.585, 0.087],
      [x, 1.581, 0.101], [x, 1.531, 0.107], [x, 1.519, 0.119],
      [x, 1.525, 0.134], [x, 1.54, 0.135]], 0.0032, steel, M.Steel, 6);
    if (j === 3) continue;
    // The thin hooks leave a little yaw free around the pin. Keep the
    // pivot fixed in galley coordinates as the utensil turns.
    const turn = [.283, -.391, .382, 0, -.307][j]!;
    const sn = Math.sin(turn), cs = Math.cos(turn);
    b.at([-4 + .121 * (1 - cs) - x * sn, 0, x * (cs - 1) - .121 * sn], -Math.PI / 2 + turn);
    const y = [1.288, 1.242, 1.313, 0, 1.289][j]!;
    b.lathe([x, 1.399, 0.121], [x, 1.537, 0.121],
      [[0, 0.009], [0.12, 0.013], [0.64, 0.011], [0.85, 0.014], [1, 0.009], [1, 0]],
      [0x653519, walnut, 0x5a3822, 0, 0x37534b][j]!, j === 4 ? M.Enamel : M.Wood, 14);
    b.rod([x, 1.398, 0.121], [x, 1.417, 0.121], 0.013, brass, M.Steel, 10);
    b.rod([x, 1.522, 0.134], [x, 1.522, 0.136], 0.005, brass, M.Steel, 8);
    b.rod([x, y + (j === 0 ? .054 : .027), 0.121], [x, 1.404, 0.121], 0.005, steel, M.Steel, 8);
    if (j === 0) {
      // Rolled rim and polished inside of the soup ladle.
      b.lathe([x, y, 0.072], [x, y, 0.148],
        [[0, 0], [0.16, 0.028], [0.37, 0.043], [0.82, 0.055], [1, 0.056],
          [1, 0.052], [0.76, 0.051], [0.4, 0.039], [0.09, 0]], steel, M.Steel, 40);
    } else if (j === 1) {
      for (const dir of [-1, 1]) b.box(x, y + dir * 0.044, 0.121, 0.078, 0.018, 0.008, walnut, M.Wood, 0.002);
      for (let k = 0; k < 4; k++)
        b.box(x + (k - 1.5) * 0.021, y, 0.121, 0.015, 0.074, 0.008, walnut, M.Wood, 0.002);
    } else if (j === 4) {
      b.lathe([x, y, 0.114], [x, y, 0.159],
        [[0, 0.091], [0.09, 0.091], [0.87, 0.08], [1, 0.072], [1, 0]],
        0xb15b30, M.Steel, 26);
      b.rod([x, y, 0.159], [x, y, 0.161], 0.065, steel, M.Steel, 26);
      b.rod([x, y, 0.161], [x, y, 0.162], 0.057, 0x564738, M.Steel, 26);
    } else {
      // Steel loops around a common axis, ending at the brass ferrule.
      for (let k = 0; k < 4; k++) {
        const a = k * 0.7854;
        const loop: Vec[] = [];
        for (let l = 0; l <= 16; l++) {
          const t = l * Math.PI / 8;
          const r = 0.029 * Math.sin(t) * (1 - 0.35 * Math.cos(t));
          loop.push([x + r * Math.cos(a), y + 0.059 * Math.cos(t), 0.121 + r * Math.sin(a)]);
        }
        b.wire(loop, 0.0016, steel, M.Steel, 4);
      }
    }
    b.at([-4, 0, 0], -Math.PI / 2);
  }
}

// Both shells rotate around the same pouring lip. Only the liquid writes
// depth, leaving a clear neck and a thin air gap around the meniscus.
export function coffeePot(b: Mesh, glass: boolean) {
  const centre: Vec = [-0.866, 0.982, 0.449];
  if (glass) {
    b.lathe(centre, [-0.866, 1.18, 0.449], [
      [0, 0.109], [0.09, 0.12], [0.36, 0.129], [0.84, 0.086],
      [0.88, 0.098], [0.994, 0.098], [1, 0.094], [0.965, 0.093],
    ], 0xb9d1c9, M.Glass, 52, Fx.Carafe);
  } else {
    b.lathe(centre, [-0.866, 1.114, 0.449], [
      [0, 0], [0, 0.104], [0.135, 0.115], [0.54, 0.124],
      [1, 0.096], [0.975, 0.092], [0.968, 0.083], [0.968, 0],
    ], 0x351b0e, M.Water, 52, Fx.Carafe);
  }
}

import { Fx, M, type Mesh } from './mesh';
import { restHand } from './windowHand';
import { cuff } from './hands';
import { cross, sub, unit, type Vec } from './space';

const tau = Math.PI * 2;
const { cos, sin } = Math;
type Ring = [number, number, number, number?];

// Model each fold once, in rest space. The knit stays put on the fabric
// as the leg flexes. A ring may cross the centreline at its rolled hem.
function cloth(b: Mesh, group: Fx, rings: Ring[], count: number, along: number,
  shape: (a: number, ring: Ring) => Vec, dye: (i: number, j: number) => number,
  sock = false) {
  const rows = rings.map(ring => Array.from({ length: count }, (_, j) => shape(j * tau / count, ring)));
  const normals = rows.map((row, i) => row.map((_, j) => {
    const tangent = sub(row[(j + 1) % count]!, row[(j + count - 1) % count]!);
    const line = sub((rows[i + 1] ?? row)[j]!, (rows[i - 1] ?? row)[j]!);
    line[2] *= along;
    tangent[2] *= along;
    return unit(cross(line, tangent));
  }));
  for (let i = 1; i < rows.length; i++) {
    const lower = rows[i - 1]!, upper = rows[i]!;
    const n0 = normals[i - 1]!, n1 = normals[i]!;
    for (let j = 0; j < count; j++) {
      const k = (j + 1) % count;
      const u = j / count, v = (j + 1) / count;
      const a = sock ? -1 - (i - 1) / rows.length : rings[i - 1]![0];
      const d = sock ? -1 - i / rows.length : rings[i]![0];
      b.quad(lower[j]!, upper[j]!, upper[k]!, lower[k]!, dye(i, j), M.Cloth, group,
        [u, a, u, d, v, d, v, a], [n0[j]!, n1[j]!, n1[k]!, n0[k]!]);
    }
  }
}

// Faded grey indigo, loose behind the knee and caught above the ankle.
const jeans: Ring[] = [
  [-.17, .044, .047], [-.108, .084, .081], [0, .099, .107], [.107, .101, .116],
  [.156, .099, .116], [.182, .095, .109], [.221, .101, .111], [.252, .098, .103],
  [.34, .094, .104], [.48, .091, .099], [.591, .086, .091], [.682, .079, .091],
  [.736, .081, .088], [.76, .079, .082], [.827, .077, .081], [.859, .073, .076],
  [.897, .078, .074], [.939, .075, .081], [.971, .071, .079], [1, .072, .077],
  [1.046, .075, .081], [1.076, .071, .074], [1.123, .069, .07], [1.156, .072, .074],
  [1.212, .073, .079], [1.251, .075, .077], [1.354, .074, .076], [1.477, .068, .069],
  [1.632, .061, .064], [1.706, .059, .062], [1.748, .061, .064], [1.792, .059, .058],
  [1.831, .061, .063], [1.866, .057, .058], [1.875, .063, .065], [1.924, .061, .063],
  [1.93, .051, .053], [1.89, .04, .041],
];

// Height and half-height of the instep above the boards. The inside of
// the arch lifts first. The great toe is longer on the inside of the foot.
const foot: Ring[] = [
  [.059, .004, .008, .041], [.051, .024, .031, .039], [.038, .034, .049, .051],
  [.016, .038, .061, .062], [-.012, .04, .069, .07], [-.032, .041, .063, .066],
  [-.056, .04, .051, .058], [-.081, .041, .041, .049], [-.11, .047, .035, .037],
  [-.133, .052, .034, .035], [-.151, .051, .03, .031], [-.163, .049, .027, .028],
  [-.168, .05, .027, .028], [-.18, .046, .023, .025], [-.193, .033, .02, .024],
  [-.202, .02, .015, .023], [-.207, .009, .008, .022], [-.208, .002, .003, .022],
];

const jumper: Ring[] = [
  [-.047, .157, .09], [-.046, .179, .114], [-.039, .182, .117], [-.019, .185, .119],
  [-.012, .185, .119], [.008, .185, .12], [.014, .19, .123], [.029, .203, .128],
  [.046, .199, .125], [.056, .196, .123], [.077, .203, .132], [.113, .2, .133],
  [.142, .198, .123], [.181, .199, .126], [.267, .208, .123], [.339, .215, .116],
  [.405, .227, .101], [.456, .205, .085], [.478, .166, .076], [.504, .087, .055],
];

export function clothes(b: Mesh) {
  b.at([0, 0, 0]);
  for (const side of [-1, 1]) {
    const fx = side < 0 ? Fx.TrouserLeft : Fx.TrouserRight;
    cloth(b, fx, jeans, 24, .405, (a, [t, w, d]) => {
      const fold = .021 * sin(a * 3 + t * 7) + .026 * cos(4 * a + t * 1.7 + side);
      const diagonal = .034 * sin(a * 2 - t * 8 + side * .53) + .041 * cos(a + t * 4);
      const bias = t < 1 ? .069 * t * t : .069 * (2 - t);
      return [
        sin(a) * w * (1 + fold) + .004 * side * sin(4 * t),
        cos(a) * d * (1 + .83 * fold) + .008 * sin(t * 3.18),
        t + diagonal * (.18 + .82 * sin(3.13 * t) ** 2) + bias * cos(a),
      ];
    }, i => i > 36 ? 0x222729 : i > 33 ? 0x657277 : 0x384855);
    cloth(b, fx, foot, 20, 1, (a, [z, w, h, centre = 0]) => {
      const toe = Math.max(0, -z - .13);
      return [
        -sin(a) * w - side * toe * .162,
        centre + h * cos(a),
        z - side * Math.min(toe * .122, w * .19) * sin(a),
      ];
    }, i => i >= 13 || i < 4 ? 0x7d5842 : i === 12 ? 0xd4a374 : 0x707068, true);
    cloth(b, fx, [[.031, .036, .037], [.057, .04, .043], [.079, .043, .048],
      [.114, .044, .047], [.133, .043, .046], [.179, .047, .052]], 20, 1,
    (a, [y, w, d]) => [w * sin(a), y, -d * cos(a)], () => 0x737167, true);
  }
  cloth(b, Fx.Pullover, jumper, 28, 1, (a, [y, w, d]) => {
    const roll = 1 + .022 * sin(7 * a + 8 * y) + .015 * sin(4 * a - 27 * y);
    return [w * sin(a) * roll, y + .008 * sin(a * 2 + 11 * y) - .014 * cos(a), -d * cos(a) * roll];
  }, i => i === 4 ? 0x866347 : i <= 6 ? 0x262727 : 0x345551);
  restHand(b, Fx.RestHand);
  cuff(b, Fx.RestCuff);
}

import { Fx, M, Mesh } from './mesh';
import { add, scale, unit, type Vec } from './space';

const steel = 0xbcb8a9, charcoal = 0x292a29, copper = 0xab6739;

// The filter paper packet slouches against the brewer. Pinch folds run
// from the square bottom to the seal, which has been folded over twice.
function packet(b: Mesh) {
  const x = -1.121, z = .443;
  const rows = [
    // height, half-width, gusset depth, lean, twist
    [.939, .048, .034, 0, -.09], [.948, .052, .042, -.001, -.12],
    [.986, .055, .04, .002, -.14], [1.01, .052, .039, .001, -.14],
    [1.064, .052, .037, .004, -.14], [1.085, .05, .033, .007, -.11],
    [1.103, .052, .029, .01, -.08], [1.13, .058, .009, .016, -.21],
    [1.141, .059, .004, .018, -.22],
  ] as const;
  const point = (i: number, k: number, side: number): Vec => {
    const [y, w, d, lean, angle] = rows[k]!;
    const t = i / 6 - 1;
    const dx = t * w;
    const crease = Math.abs(t) ** 3;
    const bulge = (1 - t * t) * .0045 + .0034 * crease * Math.sin(k * 14 + i * 1.18);
    const turn = .0026 * (k / 8) * Math.sin(i * 1.61 - .3);
    return [x + dx + lean, y + .004 * t * k / 8 + turn, z + dx * angle + side * (d + bulge) - .016 * k / 8];
  };
  const id = b.atlas.tile('@FILTERS|UNBLEACHED   /   40');
  const paper = 0xc98d4f;
  for (let k = 0; k < rows.length - 1; k++) {
    for (const sign of [-1, 1]) {
      const i = sign > 0 ? 12 : 0;
      const p = (row: number): Vec => {
        const [u, v, w] = point(i, row, 0);
        return [u - sign * (row > 5 ? .008 : .003), v, w];
      };
      for (const side of [-1, 1]) {
        b.quad(point(i, k, side), p(k), p(k + 1), point(i, k + 1, side), 0x9e6d44, M.Enamel);
      }
    }
    for (let i = 0; i < 12; i++) {
      for (const sign of [-1, 1]) {
        const a = sign > 0 ? i : i + 1, e = sign > 0 ? i + 1 : i;
        const label = k === 3 && a > 0 && e <= 11 && sign > 0;
        const s = (i: number) => id[0]! + (id[2]! - id[0]!) * (i - 1) / 10;
        b.quad(point(a, k, sign), point(e, k, sign), point(e, k + 1, sign), point(a, k + 1, sign),
          label ? 0xf6e6c6 : k === 0 || k === 5 || k === 7 ? 0x823c2b : paper, label ? M.Print : M.Enamel,
          Fx.None, label ? [s(a), id[1]!, s(e), id[3]!] : undefined);
      }
    }
  }
  for (let i = 0; i < 12; i++) {
    b.quad(point(i, 8, 1), point(i + 1, 8, 1), point(i + 1, 8, -1), point(i, 8, -1), paper, M.Enamel);
  }
  const clip = [x + .026, 1.134, z - .012] as const;
  b.box(...clip, .035, .018, .014, 0x234944, M.Enamel, .002);
  for (const s of [-1, 1]) {
    const [u, v, w] = clip;
    b.wire([[u - .012, v + .005, w + s * .008], [u - .007, v + .022, w + s * .012],
      [u + .007, v + .022, w + s * .012], [u + .012, v + .005, w + s * .008]], .0012, steel, M.Steel, 6);
  }
}

function dishRack(b: Mesh) {
  // Glazed ware tipped upside down to drain. The bare foot is bisque,
  // the second bowl left standing. Neither blocks the tap or drain.
  const bowl = (x: number, y: number, z: number, height: number, colour: number, scale: number) => {
    const start: Vec = [x, y, z], end: Vec = [x, y + height, z];
    b.lathe(start, end, [[0, 0], [0, .032], [.09, .033], [.18, .041], [.36, .053], [.62, .064],
      [.87, .069], [.967, .07], [1, .069], [1, .067], [.95, .066], [.65, .061], [.36, .05],
      [.246, .041], [.17, .024], [.17, 0]].map(([h, r]) => [h!, scale * r!]), colour, M.Enamel, 32);
    b.lathe(start, end, [[0, .03 * scale], [0, .0324 * scale], [.083, .0336 * scale]], 0xc3a17a, M.Enamel, 28);
    for (const h of [.72, .79]) {
      const radius = (.064 + (h - .62) * .02 + .00045) * scale;
      b.lathe(start, end, [[h, radius], [h + .037, radius + .00065 * scale]], 0x293f4a, M.Enamel, 32);
    }
  };
  bowl(.592, 1.0346, .497, -.065, 0xcac0a2, .968);
  bowl(.603, .9696, .304, .057, 0x738579, .891);
  const x = .047, z = .082;
  // Brown refill bottle with an offset black pump. Mould ribs on the base.
  b.lathe([x, .939, z], [x, 1.091, z], [[0, 0], [0, .032], [.021, .036], [.062, .037],
    [.71, .037], [.81, .033], [.9, .022], [.93, .013], [1, .013]], 0x924822, M.Enamel, 20);
  b.lathe([x, 1.077, z], [x, 1.117, z], [[0, .0162], [.38, .016], [.41, .008],
    [.89, .008], [.91, .015], [1, .015], [1, 0]], charcoal, M.Enamel, 16);
  b.box(x + .018, 1.115, z + .004, .055, .0054, .016, charcoal, M.Enamel, .002);
  b.rod([x + .042, 1.115, z + .005], [x + .044, 1.105, z + .009], .0046, charcoal, M.Enamel, 8);
  for (const h of [.945, .951, 1.042]) b.lathe([x, h, z], [x, h + .0021, z],
    [[0, .0373], [1, .0373]], copper, M.Enamel, 16);
  b.lathe([x, .97, z], [x, 1.027, z], [[0, .0374], [1, .0374]], 0xd5c695, M.Enamel, 20);
  b.rod([x, 1, z + .035], [x, 1, z + .0379], .014, 0x3e5b4b, M.Enamel, 20);
  for (const h of [.982, .987]) b.box(x, h, z + .0374, .019, .0012, .0003, 0x6a4830, M.Enamel);
  // A damp sponge and dark scouring pad sit on the right return.
  b.box(.748, .952, .354, .081, .025, .134, 0xbd892f, M.Cloth, .011);
  b.box(.748, .967, .354, .079, .008, .132, 0x244439, M.Cloth, .0036);
}

// A scarred measuring scoop, with its handle angled away from the cup.
function scoop(b: Mesh) {
  const a: Vec = [-.496, .9394, .312], c: Vec = [-.477, .954, .332];
  b.lathe(a, [-.496, .961, .312], [[0, 0], [.05, .01], [.15, .017], [.42, .022],
    [.86, .026], [1, .0263], [1, .0249], [.69, .023], [.26, .018], [.09, 0]], steel, M.Steel, 22);
  const handle = unit([.13, -.012, .111]);
  const end = add(c, scale(handle, .157));
  b.rod(c, end, .0032, steel, M.Steel, 8);
  b.lathe(add(c, scale(handle, .061)), end, [[0, .0061], [.25, .0053], [.95, .0068], [1, .0063], [1, 0]],
    0x724430, M.Wood, 10);
  b.lathe(c, add(c, scale(handle, .062)), [[.96, .0067], [1, .0067]], copper, M.Steel, 10);
  b.rod([-.496, .943, .312], [-.496, .945, .312], .0151, 0x3b2112, M.Wood, 12);
}

function kettleBase(b: Mesh) {
  // Rivets pin the swinging bail. The switched base sits under the
  // stainless foot, the flex curls around the back of the canisters.
  const x = -.163, z = .226;
  b.lathe([x, .939, z], [x, .947, z],
    [[0, .098], [.13, .122], [.28, .131], [.86, .131], [1, .125], [1, 0]], charcoal, M.Enamel, 32);
  for (const side of [-1, 1]) {
    const u = x + side * .119;
    b.rod([u - .006, 1.039, z], [u + .006, 1.039, z], .021, 0x332d26, M.Enamel, 14);
    b.rod([u, 1.039, z], [u + side * .01, 1.039, z], .009, copper, M.Steel, 14);
  }
  b.box(-.135, 1.157, .044, .079, .084, .027, 0xb4a282, M.Enamel, .004);
  b.rod([-.135, 1.157, .057], [-.135, 1.157, .084], .023, charcoal, M.Enamel, 14);
  b.wire([[x, .946, .11], [-.213, .947, .078], [-.247, .949, .071],
    [-.265, .972, .067], [-.25, 1.017, .071], [-.176, 1.066, .098],
    [-.141, 1.102, .101], [-.135, 1.14, .095], [-.135, 1.157, .081]], .0041, charcoal, M.Enamel, 8);
}

export function galleyProps(b: Mesh) {
  packet(b);
  dishRack(b);
  scoop(b);
  kettleBase(b);
}

import { Fx, M, Mesh } from './mesh';
import { unit, type Vec } from './space';

type Ring = [height: number, width: number, depth: number, forward: number, lateral?: number];

// Each ring is a body cross-section in metres. Preserve a single smooth
// normal through the seam. The first UV channel selects a joint and the
// second gives the length along a rib of the folding umbrella.
export function shape(b: Mesh, bone: number, colour: number, material: M, sides: number, ...rings: Ring[]) {
  const rows = rings.map(([h, w, d, z, x = 0], i) => {
    const lo = rings[Math.max(0, i - 1)]!, hi = rings[Math.min(rings.length - 1, i + 1)]!;
    return Array.from({ length: sides }, (_, j) => {
      const a = j * (2 * Math.PI / sides), c = Math.cos(a), s = Math.sin(a);
      const dx = (hi[4] ?? 0) - (lo[4] ?? 0) + c * (hi[1] - lo[1]);
      const dz = hi[3] - lo[3] + s * (hi[2] - lo[2]);
      const dy = hi[0] - lo[0];
      return {
        p: [x + w * c, h, z + d * s] as Vec,
        n: unit([d * c * dy, -d * c * dx - w * s * dz, w * s * dy]),
      };
    });
  });
  for (let i = 1; i < rows.length; i++) {
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      const a = rows[i - 1]![j]!, c = rows[i]![k]!, d = rows[i - 1]![k]!, top = rows[i]![j]!;
      b.quad(a.p, top.p, c.p, d.p, colour, material, b.fx, [bone, 0, bone, 0], [a.n, top.n, c.n, d.n]);
    }
  }
}

export function attach(b: Mesh, bone: number, geometry: () => void) {
  // Set U as the vertices are emitted. A sleeve can span multiple
  // worker chunks, so earlier vertices may already have been packed.
  const previous = b.joint;
  b.joint = bone;
  try {
    geometry();
  } finally {
    b.joint = previous;
  }
}

function umbrella(b: Mesh) {
  // Eight sewn gores. A little less tension in the silk between ribs
  // gives the hem its scallop. Work in canopy-local metres so the rib
  // length is preserved as the runner climbs up the shaft.
  const sectors = 8, slices = sectors * 6;
  const ring = [.006, .116, .247, .37, .474, .531, .556, .566];
  const point = (index: number, r: number, underside = 0): Vec => {
    const a = index * 2 * Math.PI / slices;
    const slack = Math.abs(Math.sin(a * 4));
    const t = r / .566;
    const radius = r * (1 - t * slack * .042);
    const y = -.267 * t * t - .029 * t + (.016 * t + .022 * t * t) * slack;
    return [Math.sin(a) * radius, y - underside, Math.cos(a) * radius];
  };
  const normal = (i: number, r: number) => {
    const a = i * 2 * Math.PI / slices, t = r / .566;
    const dx = Math.sin(a), dz = Math.cos(a);
    const ripple = .124 * Math.sin(a * 8) * t;
    return unit([dx * t - dz * ripple, 1, dz * t + dx * ripple]);
  };
  for (let i = 0; i < slices; i++) {
    for (let j = 1; j < ring.length; j++) {
      const r0 = ring[j - 1]!, r1 = ring[j]!;
      const seam = i % 6 === 0;
      const colour = j === ring.length - 1 ? 0xf3cda9 : [0xc93820, 0xb6321f, 0xb12716][Math.floor(i / 6) % 3]!;
      const bone = [4, r0, 4, r1, 4, r1, 4, r0];
      b.quad(point(i, r0), point(i, r1), point(i + 1, r1), point(i + 1, r0),
        colour, M.Cloth, b.fx, bone, [normal(i, r0), normal(i, r1), normal(i + 1, r1), normal(i + 1, r0)]);
      if (!seam) continue;
      const tangent = [Math.cos(i * 2 * Math.PI / slices), -Math.sin(i * 2 * Math.PI / slices)] as const;
      const edge = (r: number, side: number): Vec => {
        const p = point(i, r, .006);
        return [p[0] + side * tangent[0], p[1], p[2] + side * tangent[1]];
      };
      b.quad(edge(r0, -.004), edge(r1, -.004), edge(r1, .004), edge(r0, .004), 0x321f1b, M.Steel, b.fx, bone);
    }
    if (i % 6) continue;
    // Open stretchers connect each rib to the sliding runner.
    const tip = point(i, .37, .008);
    const w = Math.cos(i * 2 * Math.PI / slices) * .004, d = -Math.sin(i * 2 * Math.PI / slices) * .004;
    b.quad([-w, -.302, -d], [tip[0] - w, tip[1], tip[2] - d], [tip[0] + w, tip[1], tip[2] + d],
      [w, -.302, d], 0x594941, M.Steel, b.fx, [4, .443, 4, .37, 4, .37, 4, .443]);
  }
  attach(b, 5, () => {
    b.rod([0, -.115, 0], [0, .962, 0], .008, 0xb9c2c1, M.Steel, 7);
    b.rod([0, -.109, 0], [0, .056, 0], .017, 0x201c1a, M.Leather, 7);
    b.rod([0, .915, 0], [0, .947, 0], .019, 0x4c3a31, M.Leather, 6);
    b.rod([0, .612, 0], [0, .644, 0], .019, 0x201c1a, M.Leather, 6);
    b.wire([[0, -.098, 0], [0, -.132, .011], [0, -.146, .036], [0, -.138, .064],
      [0, -.105, .078]], .014, 0x372417, M.Leather, 6);
  });
}

// Fingers are curved around the actual grip and bag handle. The loose
// hand has a different curl on each finger, with the thumb held inwards.
function hand(b: Mesh, skin: number, side: number, courier: boolean) {
  const x = .208 * side;
  const pole = courier && side > 0;
  const caseGrip = !courier && side < 0;
  const y = pole ? 1.134 : .81;
  const z = pole ? .297 : .091;
  const joint = side * 2;
  const palm = x + (pole ? .025 : side * .009);
  shape(b, joint, skin, M.Skin, 9,
    [y - .034, .017, .021, z - .012, palm],
    [y - .018, .024, .034, z - .009, palm],
    [y + .012, .027, .039, z - .018, palm],
    [y + .044, .022, .031, z - .025, x],
    [y + .055, .019, .026, z - .029, x]);
  attach(b, joint, () => {
    for (let i = 0; i < 4; i++) {
      const offset = (1.5 - i) * .018;
      const r = i === 3 ? .008 : .0095;
      if (pole) {
        const h = y + offset;
        b.wire([[x + .033, h, z], [x + .022, h, z + .021], [x - .004, h + .003, z + .027],
          [x - .022, h + .007, z + .014]], r, skin, M.Skin, 6);
      } else {
        const depth = z + offset - .009;
        const h = caseGrip ? y - .021 : y - .036;
        const curl = [1, 1.06, .98, .86][i]!;
        b.wire([[palm + side * .008, y, depth], [x + side * .024, h, depth],
          [x + side * .013, h - .023 * curl, depth - .005],
          [x - side * .009, h - (caseGrip ? .012 : .025) * curl, depth - .009]], r, skin, M.Skin, 6);
      }
    }
    b.wire([[x, y + .022, z - .028], [x - side * .027, y + .014, z - .009],
      [x - side * .029, y + (pole ? .016 : -.012), z + .014]], .013, skin, M.Skin, 6);
  });
}

function hood(b: Mesh, coat: number, trim: number) {
  // Cut a real opening into the hood, taper it towards the brim and
  // close the edge with a stitched cord that sits proud of the cloth.
  const rings = [
    [1.393, .123, .124, -.041, .41], [1.452, .139, .154, -.026, .56],
    [1.51, .131, .146, -.018, .69], [1.536, .133, .148, -.009, .76],
    [1.623, .121, .154, .011, .91], [1.661, .117, .171, .038, .73],
    [1.699, .126, .184, .049, .341], [1.718, .121, .178, .051, 0],
    [1.751, .102, .139, .039, 0], [1.783, .065, .087, .035, 0],
    [1.794, .002, .003, .034, 0],
  ] as const;
  const edge: Vec[][] = [[], []];
  const point = (i: number, j: number) => {
    const [y, w, d, z, cut] = rings[i]!;
    const a = cut + 2 * (Math.PI - cut) * j / 14;
    const c = Math.cos(a), s = Math.sin(a);
    const p: Vec = [w * s, y + .005 * Math.sin(a * 3), z + d * c];
    const n = unit([s, .043 + Math.max(0, i - 6) * .618, c]);
    if (j === 0 && i < 8) edge[0]!.push(p);
    if (j === 14 && i < 8) edge[1]!.push(p);
    return { p, n };
  };
  const grid = rings.map((_, i) => Array.from({ length: 15 }, (_, j) => point(i, j)));
  for (let i = 1; i < grid.length; i++) {
    for (let j = 1; j < grid[i]!.length; j++) {
      const a = grid[i - 1]![j - 1]!, b0 = grid[i - 1]![j]!, c = grid[i]![j]!, d = grid[i]![j - 1]!;
      b.quad(a.p, b0.p, c.p, d.p, coat, M.Cloth, b.fx, [3, 0, 3, 0], [a.n, b0.n, c.n, d.n]);
    }
  }
  attach(b, 3, () => {
    for (const path of edge) b.wire(path, .006, trim, M.Leather, 5);
  });
}

function person(b: Mesh, courier: boolean) {
  b.fx = courier ? Fx.Courier : Fx.Traveller;
  const coat = courier ? 0xd89534 : 0x345462;
  const skin = courier ? 0xb17158 : 0xac775e;
  const denim = courier ? 0x222c3c : 0x333943;
  const trim = courier ? 0x724026 : 0x172b30;
  const boot = 0x201c20;
  // Trouser cuffs close over the boot collars. A separate sole stays
  // flat against the slab during the stance portion of either stride.
  for (const side of [-1, 1]) {
    const x = side * 0.092;
    shape(b, side, denim, M.Cloth, 9,
      [0.118, 0.068, 0.082, 0, x], [0.161, 0.071, 0.084, 0.016, x],
      [0.191, 0.06, 0.063, 0, x], [0.356, 0.066, 0.079, -0.012, x],
      [.426, .062, .069, .008, x], [.46, .071, .078, .013, x],
      [0.484, 0.065, 0.079, 0.015, x], [.536, .074, .089, .014, x], [0.601, 0.079, 0.085, 0.007, x],
      [0.821, 0.106, 0.118, 0.003, x], [0.95, 0.088, 0.115, 0, x]);
    shape(b, side, boot, M.Leather, 11,
      [0.018, 0.061, 0.14, 0.054, x], [0.056, 0.063, 0.132, 0.057, x],
      [0.074, 0.056, 0.119, 0.052, x], [0.122, 0.056, 0.063, 0.004, x],
      [0.153, 0.061, 0.068, 0, x]);
    shape(b, side, 0x50443c, M.Leather, 11,
      [0, .058, .134, .052, x], [.012, .066, .142, .053, x], [.026, .064, .14, .053, x]);
    shape(b, side, 0x2d2423, M.Leather, 11,
      [.025, .064, .14, .053, x], [.034, .065, .141, .053, x], [.038, .06, .136, .053, x]);
    const arm = side * 2;
    // The courier carries the closed canopy upright until clear of
    // the frame. The other elbow is loose and counter-swings the legs.
    const u = side * 0.208;
    const raised = side > 0 && courier;
    const wrist = raised ? 1.167 : 0.842;
    const forward = raised ? 0.27 : 0.067;
    shape(b, arm, coat, M.Cloth, 11,
      [1.012, 0.047, 0.055, 0.008, u * 1.09], [1.055, 0.069, 0.079, -0.021, u * 1.095],
      [1.11, 0.063, 0.069, -0.025, u * 1.091], [1.144, 0.071, 0.081, -0.031, u * 1.075],
      [1.206, .071, .079, -.013, u * 1.035], [1.274, .076, .081, -.009, u],
      [1.35, .079, .081, 0, u], [1.397, .081, .085, .005, u * .946],
      [1.426, .071, .079, .006, u * .899], [1.454, .06, .063, .011, u * .863],
      [1.47, 0.023, 0.039, 0.008, u * 0.85]);
    attach(b, arm, () => {
      const start: Vec = [u * 1.09, 1.067, -0.012];
      const end: Vec = [u, wrist - (raised ? 0.032 : 0), forward + (raised ? 0.018 : 0)];
      b.lathe(start, end, [[0, 0.064], [0.41, 0.069], [0.62, 0.058], [0.67, 0.065],
        [0.79, 0.06], [0.91, 0.056], [0.932, 0.05]], coat, M.Cloth, 8);
      b.lathe(start, end, [[0.89, 0.054], [1, 0.053], [1, 0.026]], trim, M.Leather, 7);
      // Reinforced shoulder tape. Each end follows the same joint,
      // even as the arm swings in front of the jacket.
      b.wire([[.239 * side, 1.409, .059], [.163 * side, 1.463, .051],
        [.18 * side, 1.471, .007], [.205 * side, 1.45, -.049],
        [.236 * side, 1.403, -.066]], .005, trim, M.Leather, 4);
      if (!courier) {
        b.plate([.283 * side, 1.288, -.009], .064, .076, trim, M.Leather, b.fx, undefined, [0, 0, -side]);
        for (const h of [1.279, 1.296])
          b.plate([.286 * side, h, -.009], .048, .008, 0x9e8866, M.Leather, b.fx, undefined, [0, 0, -side]);
      }
    });
    hand(b, skin, side, courier);
  }
  const hem = courier ? 0.747 : 0.809;
  shape(b, 0, coat, M.Cloth, 16,
    [hem, 0.232, 0.215, 0.009], [hem + 0.022, 0.235, 0.212, 0.006],
    [0.864, 0.215, 0.182, 0.009], [0.932, 0.197, 0.152, -0.006], [1.02, 0.171, 0.123, 0],
    [1.067, 0.181, 0.14, 0.003], [1.166, 0.174, 0.122, 0.009],
    [1.319, 0.202, 0.142, 0.011], [1.429, 0.205, 0.121, 0.008],
    [1.479, 0.118, 0.101, 0.018], [1.493, 0.041, 0.056, 0.014]);
  shape(b, 0, trim, M.Cloth, 14,
    [1.383, .117, .109, .034], [1.402, .119, .117, .042, -.008],
    [1.441, .141, .134, .036, -.007], [1.461, .128, .123, .037],
    [1.478, .125, .129, .028], [1.512, .104, .119, .019], [1.525, .076, .08, .022]);
  // The storm flap follows the changing section of the jacket.
  // Pockets and belt lie against the same cloth instead of floating
  // off the waist as the wearer turns away from the door.
  if (courier) {
    shape(b, 0, 0x8c4f23, M.Leather, 16,
      [.992, .18, .133, 0], [.997, .185, .136, 0],
      [1.022, .18, .133, 0], [1.027, .175, .128, 0]);
  }
  attach(b, 0, () => {
    const flap: Vec[] = [[.016, hem+.016, .224], [.016, .864, .194], [.016, .932, .15],
      [.016, 1.018, .127], [.016, 1.067, .146], [.016, 1.166, .135],
      [.016, 1.319, .155], [.016, 1.414, .135]];
    b.wire(flap, .007, trim, M.Leather, 5);
    for (const [i, p] of flap.entries()) {
      if (i && i !== flap.length - 1) b.plate([p[0], p[1], p[2] + .009], .012, .012, 0xc3ac84, M.Steel);
    }
    if (courier) b.box(-.011, 1.009, .137, .055, .029, .008, 0xb9a584, M.Steel);
    for (const side of [-1, 1]) {
      const pocket: Vec[] = [[.181 * side, .862, .105], [.154 * side, .918, .099],
        [.102 * side, .967, .117]];
      b.wire(pocket, .011, trim, M.Cloth, 5);
      b.wire(pocket.map(p => [p[0] + .004 * side, p[1] + .015, p[2]]), .008, coat, M.Cloth, 5);
    }
  });
  // Under the hood or fringe the cheekbones, jaw and skull have their
  // own contours. The lighting pass fits eyes and lips to these rings.
  shape(b, 3, skin, M.Skin, 18,
    [1.459, .061, .061, .044], [1.501, .055, .061, .053],
    [1.524, .049, .067, .056], [1.538, .046, .078, .077],
    [1.546, .041, .093, .082], [1.556, .052, .097, .08],
    [1.57, .066, .099, .079], [1.592, .077, .101, .074],
    [1.61, .082, .098, .073], [1.625, .082, .093, .074],
    [1.639, .083, .098, .073], [1.652, .083, .099, .072],
    [1.683, .082, .097, .066], [1.719, .066, .08, .055],
    [1.737, .023, .044, .049]);
  const hair = courier ? 0x321f19 : 0x231e1f;
  shape(b, 3, hair, M.Cloth, 16,
    [1.508, .048, .057, .013], [1.553, .069, .069, .014],
    [1.609, .089, .083, .023], [1.645, .092, .106, .036],
    [1.671, .094, .117, .057], [1.705, .09, .118, .047],
    [1.731, .077, .107, .042], [1.755, .047, .065, .04],
    [1.762, .011, .016, .043]);
  shape(b, 3, skin, M.Skin, 9,
    [1.591, .011, .012, .166], [1.597, .016, .018, .175],
    [1.603, .013, .021, .176], [1.612, .01, .016, .172],
    [1.631, .009, .011, .161], [1.642, .012, .011, .155]);
  for (const side of [-1, 1]) {
    shape(b, 3, skin, M.Skin, 8,
      [1.581, .007, .01, .049, .081 * side], [1.598, .011, .018, .051, .085 * side],
      [1.623, .011, .018, .049, .085 * side], [1.635, .006, .012, .047, .083 * side]);
    if (courier) {
      // Strands tucked behind the ear, picked out by the open door.
      attach(b, 3, () => {
        b.wire([[.037 * side, 1.736, .121], [.08 * side, 1.683, .121],
          [.083 * side, 1.64, .094], [.087 * side, 1.631, .056],
          [.091 * side, 1.591, .014]], .009, hair, M.Cloth, 5);
        b.wire([[.019 * side, 1.714, .157], [.058 * side, 1.673, .151],
          [.074 * side, 1.63, .111], [.074 * side, 1.596, .116]], .005, 0x462e27, M.Cloth, 5);
        b.rod([.092 * side, 1.592, .056], [.092 * side, 1.581, .056], .004, 0xe9b86a, M.Steel, 5);
      });
    }
  }
  if (courier) {
    shape(b, 3, hair, M.Cloth, 12, [1.639, .03, .038, -.053],
      [1.658, .051, .041, -.078], [1.703, .061, .055, -.088],
      [1.738, .051, .04, -.074], [1.748, .021, .019, -.067]);
    umbrella(b);
  } else {
    hood(b, coat, trim);
    attach(b, -6, () => {
      // Collapsed gussets, flap and brass catches. Tie both ends of
      // the handle to a single bar inside the traveler's near hand.
      b.box(-.253, .537, .096, .137, .304, .451, 0x653c23, M.Leather, .021);
      b.box(-.253, .611, .096, .151, .133, .468, 0x965333, M.Leather, .017);
      b.box(-.334, .535, .096, .017, .059, .064, 0xd1a152, M.Steel, .004);
      b.rod([-.208, .795, .036], [-.208, .795, .146], .013, boot, M.Leather, 6);
      for (const d of [-1, 1]) {
        const z = .096 + d * .143;
        b.wire([[-.253, .682, z], [-.246, .738, z - d * .023], [-.213, .784, z - d * .061],
          [-.208, .795, .091 + d * .047]], .013, boot, M.Leather, 6);
        b.box(-.253, .68, z, .042, .027, .048, 0xaa7546, M.Steel);
        b.box(-.33, .543, z, .009, .217, .033, 0x412519, M.Leather);
        b.box(-.341, .548, z, .014, .038, .044, 0xac7946, M.Steel);
        b.box(-.275, .392, z, .027, .031, .026, 0x946035, M.Steel);
      }
    });
  }
}

export function commuters(b: Mesh) {
  const saved = b.fx;
  person(b, true);
  person(b, false);
  b.fx = saved;
}

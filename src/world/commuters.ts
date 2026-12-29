import { Fx, M, Mesh } from './mesh';
import { unit, type Vec } from './space';

type Ring = [height: number, width: number, depth: number, forward: number, lateral?: number];

// Each ring is a body cross-section in metres. Preserve a single smooth
// normal through the seam. The first UV channel selects a joint and the
// second gives the length along a rib of the folding umbrella.
function shape(b: Mesh, bone: number, colour: number, material: M, sides: number, ...rings: Ring[]) {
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

function attach(b: Mesh, bone: number, geometry: () => void) {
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
  // Eight sewn gores. The crown, ribs, scalloped hem and edge tape
  // follow the runner as it locks. The pivot stays in the raised hand.
  const sectors = 8, slices = sectors * 3;
  const ring = [0.008, 0.254, 0.45, 0.555, 0.566];
  const point = (index: number, r: number): Vec => {
    const a = index * 2 * Math.PI / slices;
    const edge = index % 3 === 0;
    const t = r / 0.566;
    const radius = r * (edge ? 1 : 1 - t * 0.044);
    return [Math.sin(a) * radius, -0.283 * t * t + (edge ? -0.025 : 0.011) * t, Math.cos(a) * radius];
  };
  for (let i = 0; i < slices; i++) {
    for (let j = 1; j < ring.length; j++) {
      const r0 = ring[j - 1]!, r1 = ring[j]!;
      const colour = j === ring.length - 1 ? 0xf3cda9 : [0xcc3624, 0xb52c1a, 0xa72319][i % 3]!;
      b.quad(point(i, r0), point(i, r1), point(i + 1, r1), point(i + 1, r0),
        colour, M.Cloth, b.fx, [4, r0, 4, r1, 4, r1, 4, r0]);
    }
  }
  attach(b, 5, () => {
    b.rod([0, -0.115, 0], [0, 0.968, 0], 0.012, 0xb9c2c1, M.Steel, 6);
    b.rod([0, -0.114, 0], [0, 0.06, 0], 0.021, 0x201c1a, M.Leather, 6);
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
    shape(b, side, denim, M.Cloth, 7,
      [0.118, 0.068, 0.082, 0, x], [0.161, 0.071, 0.084, 0.016, x],
      [0.191, 0.06, 0.063, 0, x], [0.356, 0.066, 0.079, -0.012, x],
      [0.484, 0.065, 0.079, 0.015, x], [0.601, 0.079, 0.085, 0.007, x],
      [0.821, 0.106, 0.118, 0.003, x], [0.95, 0.088, 0.115, 0, x]);
    shape(b, side, boot, M.Leather, 8,
      [0.018, 0.061, 0.14, 0.054, x], [0.056, 0.063, 0.132, 0.057, x],
      [0.074, 0.056, 0.119, 0.052, x], [0.122, 0.056, 0.063, 0.004, x],
      [0.153, 0.061, 0.068, 0, x]);
    shape(b, side, 0x50443c, M.Leather, 8,
      [0, 0.062, 0.14, 0.054, x], [0.026, 0.066, 0.142, 0.053, x]);
    const arm = side * 2;
    // The courier carries the closed canopy upright until clear of
    // the frame. The other elbow is loose and counter-swings the legs.
    const u = side * 0.208;
    const raised = side > 0 && courier;
    const wrist = raised ? 1.167 : 0.842;
    const forward = raised ? 0.27 : 0.067;
    shape(b, arm, coat, M.Cloth, 8,
      [1.012, 0.047, 0.055, 0.008, u * 1.09], [1.055, 0.069, 0.079, -0.021, u * 1.095],
      [1.11, 0.063, 0.069, -0.025, u * 1.091], [1.144, 0.071, 0.081, -0.031, u * 1.075],
      [1.35, 0.079, 0.081, 0, u], [1.426, 0.071, 0.069, 0.006, u * 0.93],
      [1.47, 0.023, 0.039, 0.008, u * 0.85]);
    attach(b, arm, () => {
      const start: Vec = [u * 1.09, 1.067, -0.012];
      const end: Vec = [u, wrist - (raised ? 0.032 : 0), forward + (raised ? 0.018 : 0)];
      b.lathe(start, end, [[0, 0.064], [0.41, 0.069], [0.62, 0.058], [0.67, 0.065],
        [0.79, 0.06], [0.91, 0.056], [0.932, 0.05]], coat, M.Cloth, 8);
      b.lathe(start, end, [[0.89, 0.054], [1, 0.053], [1, 0.026]], trim, M.Leather, 7);
    });
    shape(b, arm, skin, M.Skin, 6,
      [wrist - 0.079, 0.024, 0.037, forward + 0.017, u],
      [wrist - 0.035, 0.04, 0.054, forward + 0.026, u],
      [wrist + 0.032, 0.037, 0.043, forward, u]);
  }
  const hem = courier ? 0.747 : 0.809;
  shape(b, 0, coat, M.Cloth, 11,
    [hem, 0.232, 0.215, 0.009], [hem + 0.022, 0.235, 0.212, 0.006],
    [0.864, 0.215, 0.182, 0.009], [0.932, 0.197, 0.152, -0.006], [1.02, 0.171, 0.123, 0],
    [1.067, 0.181, 0.14, 0.003], [1.166, 0.174, 0.122, 0.009],
    [1.319, 0.202, 0.142, 0.011], [1.429, 0.205, 0.121, 0.008],
    [1.479, 0.118, 0.101, 0.018], [1.493, 0.041, 0.056, 0.014]);
  shape(b, 0, trim, M.Cloth, 9,
    [1.383, 0.119, 0.118, 0.041], [1.441, 0.15, 0.148, 0.032],
    [1.512, 0.104, 0.119, 0.019], [1.539, 0.076, 0.08, 0.022]);
  // Front placket and pressed snaps catch the light as the wearer
  // clears the doorway and turns sideways.
  attach(b, 0, () => {
    b.plate([0.017, 1.226, 0.154], 0.015, 0.406, trim, M.Leather);
    for (const h of [1.095, 1.207, 1.318]) b.plate([0.017, h, 0.157], 0.016, 0.015, 0xc3ac84, M.Steel);
  });
  shape(b, 3, skin, M.Skin, 10,
    [1.469, 0.059, 0.055, 0.055], [1.533, 0.058, 0.062, 0.083],
    [1.561, 0.061, 0.076, 0.097], [1.608, 0.081, 0.103, 0.075],
    [1.666, 0.088, 0.094, 0.071], [1.732, 0.059, 0.069, 0.065]);
  shape(b, 3, 0x261c1a, M.Cloth, 9,
    [1.549, 0.059, 0.06, 0.014], [1.638, 0.096, 0.099, 0.044],
    [1.682, 0.101, 0.127, 0.063], [1.751, 0.078, 0.087, 0.046],
    [1.764, 0.008, 0.009, 0.051]);
  shape(b, 3, skin, M.Skin, 5,
    [1.589, 0.019, 0.023, 0.169], [1.603, 0.017, 0.019, 0.178], [1.637, 0.008, 0.009, 0.159]);
  for (const side of [-1, 1])
    shape(b, 3, skin, M.Skin, 5,
      [1.582, 0.008, 0.011, 0.049, 0.082 * side], [1.614, 0.012, 0.021, 0.048, 0.086 * side],
      [1.633, 0.009, 0.013, 0.047, 0.083 * side]);
  if (courier) {
    shape(b, 3, 0x34211a, M.Cloth, 7, [1.627, 0.038, 0.04, -0.067],
      [1.687, 0.075, 0.063, -0.081], [1.748, 0.04, 0.043, -0.068], [1.757, 0.004, 0.009, -0.064]);
    umbrella(b);
  } else {
    // A peaked rain hood and a satchel in the near hand.
    shape(b, 3, coat, M.Cloth, 10,
      [1.393, 0.127, 0.122, -0.035], [1.507, 0.137, 0.158, -0.012],
      [1.633, 0.137, 0.151, 0.006], [1.691, 0.139, 0.172, 0.059],
      [1.757, 0.108, 0.14, 0.057], [1.807, 0.013, 0.013, 0.04]);
    attach(b, -6, () => {
      b.box(-0.253, 0.537, 0.096, 0.137, 0.304, 0.451, 0x653c23, M.Leather);
      b.box(-0.253, 0.611, 0.096, 0.151, 0.133, 0.468, 0x965333, M.Leather);
      b.box(-0.334, 0.535, 0.096, 0.017, 0.059, 0.064, 0xd1a152, M.Steel);
      for (const d of [-1, 1])
        b.rod([-0.253, 0.688, 0.096 + d * 0.111], [-0.208, 0.796, 0.091], 0.017, boot, M.Leather, 5);
    });
  }
}

export function commuters(b: Mesh) {
  const saved = b.fx;
  person(b, true);
  person(b, false);
  b.fx = saved;
}

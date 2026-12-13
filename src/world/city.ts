import { district } from './district';
import { carriage, eastLine } from './transit';
import { Mesh, M, Fx } from './mesh';
import { bearings, random, trackHeight } from './space';

export function city(b: Mesh) {
  const [laundry, east, west, mercy, helion] = bearings.map((site) => site.point);
  const rng = random(0xdade),
    metal = 0x465760,
    brick = 0x705048,
    steel = 0x2d3e48,
    red = 0xff4a29,
    ice = 0x8beef5;
  function tower(x: number, z: number, w: number, d: number, top: number, style: number, f = Fx.Office) {
    const hue = [0x304350, 0x26373e, 0x574b47, 0x3c545c][style]!;
    b.box(x, (top - 15) / 2, z, w, 15 + top, d, hue, M.Windows, 0, f);
    b.box(x, top, z, w + 0.45, 0.52, d + 0.4, metal, M.Steel, 0, f);
    b.box(x + w * 0.14, top + 1, z, w * 0.55, 2, d * 0.58, steel, M.Steel, 0, f);
    if (style !== 2) {
      const n = style === 0 ? 4 : 2;
      for (let k = 0; k <= n; k++) {
        const bx = x + w * (k / n - 0.5);
        b.box(bx, (top - 15) / 2, z + d * 0.5, 0.38, top + 15, 0.46, steel, M.Steel, 0, f);
        if (k === 1 && top > 12)
          b.box(
            bx,
            top * 0.6,
            z + d * 0.5 + 0.25,
            0.13,
            top * 0.76,
            0.05,
            style === 0 ? ice : red,
            M.Light,
            0,
            f,
          );
      }
    } else {
      for (let k = top - 3; k > -12; k -= 3.2)
        b.box(x, k, z + d * 0.5, w + 0.08, 0.31, 0.8, brick, M.Steel, 0, f);
    }
    if (style === 1 || top > 20) {
      const h = top + 3 + rng() * 6;
      b.rod([x, top, z], [x, h, z], 0.086, metal);
      b.box(x, h, z, 0.23, 0.25, 0.23, red, M.Light, 0, Fx.Beacon);
    }
  }
  // Offset roof silhouettes and mechanical levels across the river
  for (let i = 0; i < 42; i++) {
    const a = (i - 16) * 0.078,
      r = 86 + rng() * 45;
    tower(Math.sin(a) * r, -Math.cos(a) * r, 5 + rng() * 9, 7 + rng() * 5, 10 + rng() * 47, i % 4);
  }
  const horizon = b.data.length;
  for (const [x, z, w, d, h, k] of [
    [-67, -31, 17, 14, 9, 2],
    [-53, -55, 13, 16, 19, 3],
    [-32, -58, 11, 14, 11, 1],
    [-20, -47, 9, 11, 6, 0],
    [7, -58, 9, 9, 13, 1],
    [17, -63, 9, 12, 10, 3],
    [40, -48, 11, 10, 25, 0],
    [65, -41, 18, 16, 8, 2],
    [60, -15, 14, 14, 21, 3],
    [40, -9, 10, 8, 7, 2],
    [-26, -18, 8, 9, 16, 1],
  ] as const)
    tower(x, z, w, d, h, k);
  tower(18, -41, 7, 8, 6, 0, Fx.Twin);
  tower(26, -41, 7, 8, 6, 0, Fx.Twin);
  // Helion has a stepped crown, a vermilion core and a glazed boardroom.
  tower(-5, -70, 18, 14, 17, 1, Fx.Helion);
  tower(-5, -70, 14, 12, 23, 1, Fx.Helion);
  tower(-5, -70, 9, 9, 27, 1, Fx.Helion);
  b.box(-5, 18.3, -63.75, 13.2, 3.8, 0.72, steel, M.Steel, 0, Fx.Helion);
  b.label(helion!, 12.9, 3.54, 'HELION|C O N T I N U I T Y', red, M.Sign, Fx.Helion);
  for (const x of [-9, -5, -1]) b.box(x, 25, -65.4, 0.32, 4, 0.34, red, M.Light, 0, Fx.Helion);
  b.box(-5, 24.5, -65.27, 7.44, 2.38, 0.34, 0xffbc75, M.Light, 0, Fx.Panel);
  for (let i = 0; i < 8; i++)
    b.box(-5, 25.64 - i * 0.09, -64.96, 7.48, 0.21, 0.17, steel, M.Steel, 0, Fx.Blind);
  for (const x of [-7, -5, -3]) b.box(x, 24.49, -64.89, 0.104, 2.43, 0.2, steel, M.Steel, 0, Fx.Helion);
  tower(34, -32, 13, 12, 6, 3, Fx.Mercy);
  b.label(mercy!, 12, 2.38, '+ MERCY', 0xcdfff9, M.Sign, Fx.Mercy);
  b.box(29, 3, -25.84, 1, 1, 0.21, 0xc0fff8, M.Light, 0, Fx.Mercy);
  // Tenements, fire escape and the occupied flats
  for (const x of [-13.7, 11.3]) {
    const z = x < 0 ? -24 : -28,
      y = x < 0 ? 6.4 : 10.4;
    tower(x, z, 10.8, 8, y, 2, Fx.Home);
    for (let i = -1; i <= 1; i++)
      b.box(x + i * 4, y / 2 - 7.5, z + 4, 0.24, y + 15, 0.51, brick, M.Plaster, 0, Fx.Home);
    for (let i = 0; i < 5; i++) {
      const sy = y - i * 3.2 - 2.85;
      b.box(x - 2, sy, z + 4.49, 3.61, 0.12, 1.14, metal, M.Steel, 0, Fx.Home);
      for (let j = 0; j <= 8; j++)
        b.box(x - 3.8 + j * 0.45, sy + 0.52, z + 5.04, 0.04, 1.04, 0.05, steel, M.Steel, 0, Fx.Home);
      b.box(x - 2, sy + 1.02, z + 5.04, 3.66, 0.08, 0.08, steel, M.Steel, 0, Fx.Home);
      b.rod([x - 3.54, sy, z + 4.93], [x - 0.4, sy + 3.2, z + 4.93], 0.083, steel);
    }
    b.rod([x - 1, y, z], [x - 1, y + 1.66, z], 0.59, steel);
    b.lathe(
      [x - 1, y + 1.2, z],
      [x - 1, y + 5.17, z],
      [
        [0, 1.55],
        [0.75, 1.55],
        [0.77, 1.81],
        [1, 0],
      ],
      brick,
      M.Wood,
      16,
      Fx.Home,
    );
    for (let j = 0; j < 4; j++)
      b.rod([x - 1, y + 1.32 + j * 0.85, z], [x - 1, y + 1.4 + j * 0.85, z], 1.61, steel);
  }
  for (let i = 0; i < 2; i++) {
    b.box(10.67, 8.29 - i * 3.2, -23.8, 2.56, 1.53, 0.61, 0xffc972, M.Light, 0, i ? Fx.Reply : Fx.Vacant);
    for (let j = 0; j < 3; j++) b.box(9.58 + j, 8.29 - i * 3.2, -23.47, 0.07, 1.57, 0.14, steel);
  }
  b.box(10.73, 6.722, -23.72, 3.54, 0.456, 0.312, steel, M.Steel, 0, Fx.Home);
  b.label(west!, 3.24, 0.381, '11   /   WEST HOUSE', 0xd9bf82, M.Sign, Fx.Home);
  for (let i = 0; i < 5; i++) {
    b.box(-9.45, 4.3 - i * 3.18, -19.37, 3.16, 2.96, 0.21, steel, M.Steel, 0, Fx.Lease);
    const ad = ['BORROW|HELION', 'A|24 HRS', 'LITTLE|CREDIT', 'TOMORROW|ON US', '24|POWER'][i]!;
    if (b.atlas.ids.size % 8 === 7) b.atlas.tile('ad' + i);
    b.atlas.tile(ad);
    b.atlas.tile(['PROOF|PUBLIC', 'FILES|RELEASED', 'VALE|EVIDENCE', 'HELION|INQUIRY', 'NEWS|07:20'][i]!);
    b.label([-9.45, 4.3 - i * 3.18, -19.24], 3.05, 2.9, ad, red, M.Sign, Fx.Lease);
  }
  // Elevated East line and concrete arches
  for (const x of [-32, -20, -8, 4, 16, 28, 40]) {
    b.box(x, -8, -11.6, 1.02, 12, 1.62, metal, M.Plaster, 0, Fx.East);
    b.box(x, -3.86, -11.6, 4, 0.57, 2.34, steel, M.Steel, 0, Fx.East);
  }
  b.box(0, -3.21, -11.6, 132, 0.83, 3.28, steel, M.Steel, 0, Fx.East);
  for (const y of [-3.61, -2.91, -2.66]) b.box(0, y, -9.92, 132, 0.096, 0.2, metal, M.Steel, 0, Fx.East);
  for (let i = -25; i < 34; i++) {
    b.box(i * 1.6, -3.23, -9.93, 0.079, 0.76, 0.14, metal, M.Steel, 0, Fx.East);
    if (i % 4 === 0) b.box(i * 1.6, -3.02, -9.83, 0.34, 0.11, 0.08, 0xff9967, M.Light, 0, Fx.East);
  }
  b.box(2, -2.36, -15, 26, 0.93, 3.49, metal, M.Steel, 0, Fx.East);
  b.box(2, 1.59, -15, 26, 0.22, 4, steel, M.Steel, 0, Fx.East);
  for (let j = 0; j < 7; j++) {
    b.box(j * 4 - 10, 0, -15, 0.21, 3.37, 0.21, metal, M.Steel, 0, Fx.East);
  }
  b.box(...east!, 4.52, 0.989, 0.32, steel, M.Steel, 0, Fx.East);
  if (b.atlas.ids.size % 8 === 7) b.atlas.tile('04');
  b.atlas.tile('SERVICE SUSPENDED|EAST     /     04');
  b.atlas.tile('02  21|EAST   •   ARRIVING');
  b.label(
    [1.84, 2.112, -12.941],
    4.38,
    0.912,
    'SERVICE SUSPENDED|EAST     /     04',
    0xff6339,
    M.Sign,
    Fx.SignB,
  );
  b.label([-3, 0.42, -14.5], 3.53, 0.91, '04    METRO EAST', 0x7ae4ed, M.Sign, Fx.East);
  // Bring the carriage threshold level with the platform edge.
  const deck = -2.795;
  const sleeper = 0.095;
  for (const z of [-11.66, -10.67]) {
    b.box(
      0,
      deck + (trackHeight + sleeper - 0.09) / 2,
      z,
      132,
      trackHeight + sleeper - 0.09,
      0.29,
      steel,
      M.Steel,
      0,
      Fx.East,
    );
    b.box(0, deck + sleeper + trackHeight - 0.045, z, 132, 0.09, 0.14, 0x7d8480, M.Steel, 0, Fx.East);
  }
  b.at([0, trackHeight, 0]);
  b.fx = Fx.Train;
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 7.96;
    b.box(x, -1.286, -11.57, 7.76, 2.29, 2.36, 0x96a6a4, M.Steel, 0.21);
    carriage(b, x, i);
    b.box(x, -1.482, -10.347, 7.48, 0.169, 0.03, 0xe04525);
    b.box(x, -0.87, -10.39, 7.38, 1.04, 0.043, steel);
    // All panes and open thresholds look into the same carriage space.
    // Only the two pocket door frames move out of the way.
    for (const j of [-3, -1, 0, 1, 3]) {
      b.plate([x + j, -0.87, -10.33], 0.8, 0.748, 0xffdea1, M.Cabin);
    }
    for (const s of [-1, 1]) {
      const door = x + s * 2;
      b.plate([door, -1.16, -10.29], 0.8, 1.91, 0xffd18c, M.Cabin);
      b.box(door, -2.123, -10.257, 0.87, 0.049, 0.186, 0x939c95, M.Steel);
      b.plate([door, -2.106, -10.16], 0.82, 0.031, 0xe3932a, M.Enamel);
      for (const j of [-1, 1]) {
        const leaf = j < 0 ? Fx.LeftDoor : Fx.Doors;
        const u = door + j * 0.202;
        b.box(u, -1.16, -10.26, 0.396, 1.93, 0.038, 0x698081, M.Steel, 0, leaf);
        b.plate([u, -0.946, -10.229], 0.31, 0.71, 0xffdea1, M.Cabin, leaf);
        b.box(u - j * 0.179, -1.16, -10.225, 0.027, 1.915, 0.027, 0x172125, M.Leather, 0, leaf);
        b.plate([u, -1.49, -10.224], 0.349, 0.15, 0xb33c29, M.Enamel, leaf);
        b.plate([u, -1.389, -10.224], 0.349, 0.025, 0xd1dad0, M.Steel, leaf);
        b.plate([u, -0.414, -10.225], 0.23, 0.063, 0x142127, M.Steel, leaf);
        b.box(u - j * 0.118, -1.771, -10.212, 0.021, 0.21, 0.045, 0x91a3a2, M.Steel, 0, leaf);
      }
      b.rod([x + s * 2.7, -2.39, -11.7], [x + s * 2.7, -2.39, -10.57], 0.31, metal);
    }
  }
  b.box(15.8, -1.52, -10.66, 0.14, 0.21, 0.54, 0xffedb5, M.Light);
  b.box(-15.8, -1.52, -10.66, 0.14, 0.21, 0.54, red, M.Light);
  b.at([0, 0, 0]);
  b.fx = Fx.Street;
  b.box(0, -13.12, -12, 136, 0.1, 40, steel, M.Asphalt);

  for (const z of [-4.6, -16]) {
    for (let j = -5; j < 8; j++) {
      const x = j * 7;
      b.rod([x, -13, z], [x, -8.7, z], 0.06, metal);
      b.box(x, -8.67, z, 0.24, 0.14, 0.7, 0xffcf85, M.Light);
    }
  }
  // A crosswalk, drainage channels, a newspaper booth and two rows of kerbs.
  for (const z of [-4.18, -10.25]) {
    b.box(0, -12.969, z, 99, 0.244, 1.92, 0x59676c, M.Steel);
    for (let i = -12; i <= 12; i++) {
      b.box(i * 2.35, -12.838, z, 0.017, 0.024, 1.91, steel);
      if (i % 2 === 0) {
        const lip = z < -8 ? z + 1.06 : z - 1.06;
        b.box(i * 2.35, -13.043, lip, 0.61, 0.039, 0.187, steel);
        for (let j = 0; j < 7; j++)
          b.box(i * 2.35 + j * 0.067 - 0.22, -13.019, lip, 0.016, 0.019, 0.182, metal);
      }
    }
  }
  for (const x of [-2.91, 8.41]) {
    for (const k of [-1, 1]) {
      for (const z of [-4.92, -9.6]) {
        b.rod([x + k * 1.4, -12.91, z], [x + k * 1.4, -12.09, z], 0.081, steel);
        b.rod([x + k * 1.4, -12.31, z], [x + k * 1.4, -12.22, z], 0.084, 0xe39744, M.Enamel);
      }
    }
  }
  b.box(3.88, -11.63, -4.06, 2.25, 2.34, 1.48, 0x2d594d, M.Steel, 0.078);
  b.box(3.88, -10.433, -4.06, 2.58, 0.15, 1.77, 0x66332e, M.Steel);
  for (let i = 0; i < 10; i++)
    b.box(2.78 + i * 0.246, -10.346, -4.06, 0.106, 0.026, 1.79, i % 2 ? 0xa35e45 : 0x9c8872);
  b.box(3.87, -10.549, -4.97, 2.57, 0.097, 0.083, 0xff8259, M.Light);
  b.label(
    [3.864, -10.309, -4.09],
    1.61,
    0.737,
    'NIGHT|NEWS',
    0xff8355,
    M.Sign,
    Fx.Street,
    [1, 0, 0],
    [0, 0, -1],
  );
  // Late commuters. A dark coat below a segmented canopy on the pavement.
  for (let i = 0; i < 4; i++) {
    const x = [-8.31, -6.69, 4.78, 12.41][i]!,
      z = i < 2 ? -9.87 : -5.02;
    b.fx = Fx.Pedestrian;
    b.rod([x, -12.85, z], [x, -11.39, z], 0.157, steel);
    b.lathe(
      [x, -11.23, z],
      [x, -10.86, z],
      [
        [0, 0.61],
        [0.12, 0.594],
        [0.64, 0.378],
        [0.91, 0.191],
        [1, 0.032],
      ],
      i === 0 ? red : i === 2 ? 0xc19433 : 0x397985,
      M.Cloth,
      10,
    );
    for (let k = 0; k < 8; k++)
      b.rod(
        [x, -10.85, z],
        [x + Math.sin(k * 0.785) * 0.585, -11.2, z + Math.cos(k * 0.785) * 0.585],
        0.009,
        metal,
        M.Steel,
        4,
      );
  }
  b.fx = Fx.Cab;
  b.box(0, -12.331, -8.13, 3.951, 0.846, 1.64, 0xa76635, M.Enamel, 0.19);
  b.box(-0.127, -11.84, -8.13, 2.56, 0.644, 1.496, 0x152636, M.Steel, 0.26);
  b.box(-0.127, -11.524, -8.13, 1.921, 0.136, 1.276, 0xb07940, M.Enamel, 0.067);
  b.box(-0.097, -11.396, -8.13, 0.37, 0.11, 0.696, 0xffcd6e, M.Light);
  for (const k of [-1, 1]) {
    b.box(1.966 * k, -12.326, -8.13 + 0.55, 0.02, 0.146, 0.308, k === 1 ? red : ice, M.Light);
    b.box(1.966 * k, -12.326, -8.13 - 0.55, 0.02, 0.146, 0.308, k === 1 ? red : ice, M.Light);
    b.rod([k * 1.243, -12.722, -8.969], [k * 1.243, -12.722, -7.295], 0.327, 0x1c2429);
  }
  b.fx = Fx.Bus;
  b.box(0, -11.85, -7, 5.1, 2.12, 1.89, 0xb97949, M.Enamel, 0.18);
  for (let i = -2; i < 3; i++) b.box(i, -11.4, -6.064, 0.82, 0.57, 0.07, ice, M.Light);
  b.box(-2.51, -12.2, -7, 0.22, 0.11, 1.4, 0xffdd85, M.Light);
  for (const x of [-1.742, 1.742]) {
    b.rod([x, -12.624, -7.987], [x, -12.624, -6.029], 0.412, steel, M.Steel, 16);
    b.box(x * 0.69, -10.784, -7, 1.101, 0.243, 1.14, metal, M.Enamel, 0.096);
    for (let i = 0; i < 7; i++) b.box(x * 0.69, -10.645, -7.434 + 0.131 * i, 0.771, 0.04, 0.05, steel);
  }
  b.box(-2.446, -12.167, -6.081, 0.111, 0.758, 0.082, red, M.Light);
  b.box(2.498, -11.419, -7, 0.164, 0.876, 1.801, 0x233d44, M.Steel);
  b.fx = Fx.Wash;
  b.box(-1.26, -5.15, -3.54, 5.31, 0.24, 1.2, 0xa84b33, M.Cloth);
  for (let i = 0; i < 10; i++) b.box(-3.74 + i * 0.54, -5.15, -3.54, 0.18, 0.27, 1.21, 0xcabaa4, M.Cloth);
  // Two cantilever brackets put the full sign beyond the window ledge.
  for (const height of [-1.12, -4.88]) {
    b.rod([-1.87, height, -3.04], [-1.87, height, -5.84], 0.047, steel);
    b.rod([-1.87, height - 0.39, -3.04], [-1.87, height, -4.69], 0.033, steel);
  }
  b.at(laundry!, -0.71);
  b.box(0, 0, 0, 0.91, 4.82, 0.19, steel, M.Enamel, 0.047);
  for (let j = 0; j < 7; j++)
    for (const s of [1, -1])
      b.label(
        [0, 2.02 - j * 0.665, s * 0.105],
        0.78,
        0.624,
        'LAUNDRY'[j]!,
        0xff5937,
        M.Sign,
        j === 6 ? Fx.Late : Fx.Wash,
        [s, 0, 0],
      );
  b.at([0, 0, 0]);
  b.fx = Fx.None;
  eastLine(b);
  // A slow cargo skiff disappears behind the tower on its way upriver.
  b.fx = Fx.Air;
  b.box(0, 14.2, -42, 5.25, 0.78, 1.43, steel, M.Steel, 0.29);
  b.box(-1.28, 14.35, -42, 2.1, 1.07, 1.37, metal, M.Steel, 0.28);
  b.box(-1.802, 14.448, -41.292, 1.02, 0.216, 0.139, ice, M.Light);
  for (const x of [-1.4, 1.4]) {
    b.box(x, 14.179, -42, 0.81, 0.21, 4.52, metal, M.Steel);
    for (const z of [-44, -40]) {
      b.rod([x, 13.933, z], [x, 14.319, z], 0.579, steel, M.Steel, 16);
      b.rod([x, 13.887, z], [x, 13.936, z], 0.478, ice, M.Light, 16);
    }
  }
  b.box(2.42, 14.58, -42, 0.2, 0.27, 0.374, red, M.Light);
  b.fx = Fx.None;

  district(b);
  return horizon;
}

import { Fx, M, type Mesh } from './mesh';
import type { Vec } from './space';

// Only the projector sees these shapes. The main body, legs, visible
// hands, cups, camera and print all come from their real moving meshes.
// The final optional value pulls just the centre of the face forward.
type Profile = [height: number, halfWidth: number, halfDepth: number,
  back: number, lateral?: number, profile?: number];

function loft(b: Mesh, group: Fx, sides: number, rows: Profile[], hair = false) {
  let prior: Vec[] | undefined;
  for (const [y, width, depth, back, x = 0, projection = 0] of rows) {
    const ring: Vec[] = [];
    for (let j = 0; j < sides; j++) {
      const a = j * Math.PI * 2 / sides;
      const lateral = Math.sin(a), front = Math.cos(a);
      const edge = hair ? .003 * Math.sin(7 * a + y * 62) + .0021 * Math.sin(3 * a - y * 39) : 0;
      ring.push([x + lateral * (width + edge), y + edge, back - front * (depth + edge)
        - projection * Math.max(0, front) ** 37]);
    }
    if (prior) {
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides;
        b.quad(prior[j]!, ring[j]!, ring[k]!, prior[k]!, 0x303030, M.Cloth, group);
      }
    }
    prior = ring;
  }
}

function arm(b: Mesh, side: number) {
  const group = side < 0 ? Fx.ShadowL : Fx.ShadowR;
  // Local Y decreases from the shoulder. The rig bends at 318 mm and
  // again at 606 mm, leaving enough room for a loose ribbed cuff.
  loft(b, group, 10, [
    [-.619, .031, .031, 0], [-.611, .04, .041, 0], [-.578, .043, .044, 0],
    [-.565, .054, .055, 0], [-.541, .05, .051, 0], [-.486, .059, .062, 0],
    [-.379, .064, .071, 0], [-.326, .065, .069, 0], [-.3, .069, .074, 0],
    [-.257, .065, .078, 0], [-.127, .073, .082, 0], [-.047, .079, .091, 0],
    [.002, .071, .085, 0], [.033, .049, .067, 0], [.046, .008, .015, 0],
  ]);
  loft(b, group, 8, [
    [-.723, .012, .032, 0], [-.7, .019, .042, 0], [-.666, .023, .044, 0],
    [-.638, .026, .035, 0], [-.595, .027, .031, 0],
  ]);
  for (let i = 0; i < 4; i++) {
    const d = (i - 1.5) * .02, length = [.77, .784, .774, .757][i]!;
    loft(b, group, 5, [
      [-length, .005, .006, d * 1.15, -.023 * side],
      [-length + .012, .009, .009, d * 1.1, -.016 * side],
      [-.731, .011, .01, d, -.004 * side], [-.699, .012, .011, d],
    ]);
  }
  loft(b, group, 6, [
    [-.702, .007, .006, -.05, -.018 * side], [-.69, .011, .011, -.053, -.012 * side],
    [-.665, .014, .014, -.044, -.008 * side], [-.638, .015, .015, -.026],
  ]);
}

export function shadowActor(b: Mesh) {
  b.at([0, 0, 0]);
  // The origin sits between the eyes. Shape chin, lips, nose and brow
  // separately so the profile survives a side turn against the light.
  loft(b, Fx.Outline, 18, [
    [-.118, .014, .021, .04], [-.108, .034, .048, .058],
    [-.095, .048, .063, .067, 0, .009], [-.081, .06, .066, .075, 0, .01],
    [-.068, .064, .076, .081, 0, .009], [-.055, .068, .084, .087, 0, .012],
    [-.046, .069, .088, .092, 0, .009], [-.038, .073, .091, .093, 0, .024],
    [-.031, .074, .093, .094, 0, .029], [-.019, .075, .096, .095, 0, .019],
    [0, .074, .096, .099, 0, .012], [.014, .077, .103, .096, 0, .004],
    [.04, .079, .101, .096], [.066, .077, .093, .097], [.095, .062, .072, .097],
    [.113, .031, .038, .097], [.116, .003, .005, .097],
  ]);
  loft(b, Fx.Outline, 18, [
    [-.009, .079, .08, .125], [.034, .088, .102, .103, .003],
    [.049, .09, .112, .095, .003], [.075, .084, .107, .092],
    [.106, .07, .081, .088, -.009], [.124, .039, .05, .082, -.013],
    [.128, .006, .009, .082, -.019],
  ], true);
  for (const side of [-1, 1]) {
    loft(b, Fx.Outline, 7, [
      [-.049, .005, .006, .092, .074 * side], [-.039, .01, .014, .095, .077 * side],
      [-.018, .013, .018, .104, .078 * side], [.001, .012, .016, .109, .08 * side],
      [.01, .007, .009, .108, .079 * side],
    ]);
    arm(b, side);
  }
  // Height is a blend from the upper chest to the head joint.
  loft(b, Fx.ShadowBody, 14, [
    [0, .184, .11, 0], [.17, .216, .114, 0], [.35, .218, .103, 0],
    [.565, .201, .093, 0], [.619, .157, .08, 0], [.689, .097, .071, 0],
    [.749, .069, .066, 0], [.891, .057, .059, 0], [1, .054, .055, 0],
  ]);
}

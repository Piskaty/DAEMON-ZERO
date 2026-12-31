import { cuff } from './hands';
import { Fx, type Mesh } from './mesh';
import { sculptHand, skin } from './skin';
import { clamp, type Vec } from './space';

// Coordinates in millimetres. Looking at the back of a left hand, the
// thumb is on our right. The compressed pads meet the pane at z = 0.
type Ring = [x: number, y: number, z: number, halfWidth: number, halfDepth: number];
type Surface = (ring: Ring, u: number, v: number) => Vec;
const oval: Surface = ([x, y, z, w, h], u, v) => [x + w * u, y, z + h * v];

function profile(rings: Ring[], count: number, digit = 0, shape = oval, nail?: readonly [number, number]) {
  const rows = rings.map(ring => Array.from({ length: count }, (_, j): Vec => {
    const angle = j * Math.PI * 2 / count;
    const [x, y, z] = shape(ring, Math.sin(angle), Math.cos(angle));
    return [x * .001, y * .001, z * .001];
  }));
  return skin(rows, digit, nail);
}

// Width of the dorsal knuckles, finger spread and phalanx lengths vary
// independently. The last two joints remain visible beneath the nail.
function finger(id: number, base: number, tip: number, root: number,
  length: number, radius: number, relaxed: boolean) {
  const section = (along: number, z: number, w: number, h: number): Ring =>
    [base + (tip - base) * along, root + length * along, z, w * radius, h * radius];
  const sections = [
    section(-.17, 18.9, .93, 1.04), section(-.064, 17.6, 1.11, 1.21),
    section(.02, 16.7, 1.09, 1.19), section(.142, 14.4, 1.01, 1.02),
    section(.31, 12.6, .9, .939), section(.412, 11.6, .94, 1.01),
    section(.462, 11.4, .978, 1.016), section(.492, 11.1, .968, .968),
    section(.514, 10.96, .961, .996), section(.552, 10.7, .923, .941),
    section(.653, 9.83, .836, .864), section(.71, 9.22, .82, .855),
    section(.736, 9.06, .811, .829), section(.769, 8.74, .832, .85),
    section(.84, 8.14, .803, .837), section(.901, 7.59, .791, .803),
    section(.948, 7.11, .691, .697), section(.98, 6.84, .465, .528),
    section(.996, 6.64, .264, .33), section(1, 6.49, .016, .041),
  ];
  const rows = relaxed ? sections.filter((_, j) => ![1, 9, 18].includes(j)) : sections;
  return profile(rows, relaxed ? 14 : 20, id, (ring, u, v) => {
    const p = oval(ring, u, v);
    if (relaxed) {
      const t = clamp((ring[1] - root) / length);
      p[0] += t * (2.18 - id) * 4.1 + (id - 3) * Math.sin(Math.PI * t) * 1.46;
      p[2] += (4 + 1.2 * id) * Math.sin(Math.PI * t);
      return p;
    }
    const touch = clamp((ring[1] - root - .68 * length) / (.21 * length));
    // Soft pulp spreads laterally where it presses against the glass.
    p[0] += .72 * touch * u * Math.max(0, -v);
    p[2] = Math.max(0, p[2] - touch * Math.max(0, -v) * (id === 4 ? 2.92 : 1.19));
    return p;
  }, relaxed ? [10.94, 14.3] : [12.94, 16.3]);
}

export function windowHand(b: Mesh) {
  b.at([0, 0, 0]);
  leftHand(b, Fx.WindowHand, false);
  cuff(b, Fx.WindowCuff);
}

// Local Z is the normal of the supporting surface. The wrist joint
// sits 26 mm above it. The arm is dressed separately by its own rig.
export function restHand(b: Mesh, group: Fx) {
  leftHand(b, group, true);
}

function leftHand(b: Mesh, group: Fx, relaxed: boolean) {
  // The heel of the hand disappears into the cuff. The knuckle line
  // drops on the ulnar side, following the two shorter outer fingers.
  const palm = profile([
    [-1, -24, 56, 23, 16], [-1, -11, 50, 27.1, 18.9],
    [0, 0, 46, 28.5, 18.1], [1, 11, 40, 29.7, 17.6],
    [2, 22, 35, 33.3, 18.8], [2, 33, 30, 36.1, 19.3],
    [2, 48, 25.7, 38.3, 17.9], [1, 62, 22.4, 39.9, 15.7],
    [1, 74, 19.6, 40.1, 14.3], [1, 82, 17.6, 39.8, 13.2],
    [1, 89, 16.5, 39.1, 11.95], [1, 94, 16.1, 38.1, 9.41],
    [1, 97, 15.9, 34, 5.84], [1, 98, 15.9, 29, .41],
  ], relaxed ? 24 : 48, 0, (ring, u, v) => {
    const p = oval(ring, u, v);
    const wrist = clamp((p[1] - 4) / 58), fingers = clamp((p[1] - 48) / 45);
    const ridge = (.5 + .5 * Math.cos((p[0] - 10) * Math.PI / (5 + wrist * 5))) ** 3;
    p[1] -= fingers * (8.5 * Math.max(0, -u) ** 2 + 1.28 * u);
    p[2] += v * wrist * (2.22 * u * u + (v > 0 ? 1.26 * ridge : .33));
    if (v < 0 && u > 0) p[2] += v * u * 5.7 * (1 - fingers) * wrist;
    if (relaxed) p[2] = Math.max(.22, p[2] - 20 * (1 - clamp(p[1] / 68)));
    return p;
  });
  // The thumb emerges from the thenar pad and turns its nail out.
  const thumb: Surface = (ring, u, v) => {
    const [x, y, z] = ring;
    const adjust = relaxed ? clamp((y - 19) / 72) : 0;
    const height = relaxed ? Math.max(0, 14 - 22 * adjust) : 0;
    return [x + .73 * u * ring[3] + .41 * v * ring[4] - adjust * 9.5,
      y - .68 * u * ring[3] + adjust * 12,
      z + .91 * v * ring[4] - .337 * u * ring[3] - height];
  };
  const base = profile([
    [14, 17, 35, 10, 11], [22, 28, 29, 15.3, 15.7], [29, 38, 24.7, 16.3, 15],
    [36, 48, 21, 14.6, 13.7], [45, 54, 18.3, 13.4, 12.6], [52, 59, 16.7, 12, 12],
    [58, 65, 14.7, 11, 10.4], [63, 71, 13.9, 11.7, 10.4], [65, 73, 13.6, 11.2, 10],
    [68, 77, 12.6, 11, 9.9], [72, 83, 11.8, 10.4, 9.3],
    [74, 87, 11.1, 8.4, 8.32], [76, 89, 10.7, 5.3, 6.1], [76.9, 90.5, 10.4, .25, .41],
  ], relaxed ? 16 : 24, 5, thumb, [8.14, 11.32]);
  b.fx = group;
  sculptHand(b, palm, base, [
    finger(1, 29.5, 28.5, 93, 82, 9.65, relaxed),
    finger(2, 9.4, 9.8, 94, 89, 9.82, relaxed),
    finger(3, -10.9, -8.7, 91, 83, 9.21, relaxed),
    finger(4, -28.7, -27.6, 85, 68, 7.86, relaxed),
  ]);
}

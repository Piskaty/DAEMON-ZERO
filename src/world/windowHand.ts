import { cuff } from './hands';
import { Fx, M, type Mesh } from './mesh';
import { clamp, cross, dot, sub, unit, type Vec } from './space';

// Coordinates in millimetres. Looking at the back of a left hand, the
// thumb is on our right. The compressed pads meet the pane at z = 0.
type Ring = [x: number, y: number, z: number, halfWidth: number, halfDepth: number];
type Surface = (ring: Ring, u: number, v: number) => Vec;
const oval: Surface = ([x, y, z, w, h], u, v) => [x + w * u, y, z + h * v];

function profile(rings: Ring[], count: number, digit = 0, shape = oval, nail = false) {
  const rows = rings.map(ring => Array.from({ length: count }, (_, j): Vec => {
    const angle = j * Math.PI * 2 / count;
    const [x, y, z] = shape(ring, Math.cos(angle), -Math.sin(angle));
    return [x * .001, y * .001, z * .001];
  }));
  const normals = rows.map((row, i) => row.map((_, j) => {
    const around = sub(row[(j + 1) % count]!, row[(j + count - 1) % count]!);
    const along = sub(rows[Math.min(rows.length - 1, i + 1)]![j]!, rows[Math.max(0, i - 1)]![j]!);
    const n = unit(cross(around, along));
    // Let adjacent phalanges share the smooth arch of the back of the
    // hand immediately above the webbing. Retain the outer silhouette.
    if (digit && !nail && n[2] > 0) {
      const joint = digit === 4 ? .092 : digit === 5 ? .042 : .10;
      const x = row[j]![0];
      const blend = clamp((joint - row[j]![1]) * 67) * clamp((.046 - Math.abs(x)) / .012);
      return unit([n[0] * (1 - blend) + x * 8 * blend, n[1] * (1 - blend) + .29 * blend,
        n[2] * (1 - blend) + blend]);
    }
    return n;
  }));
  return { rows, normals, digit, nail, count };
}
type Skin = ReturnType<typeof profile>;

// The thumb and palm have separate joints. Around the thenar eminence,
// average the shading normals across their intersection while retaining
// both silhouettes. Read both sides before writing either one. This runs
// once when building the hand and adds no vertices to the articulated rig.
function blendThumb(palm: Skin, thumb: Skin) {
  function near(skin: Skin) {
    const points: { p: Vec; n: Vec; row: Vec[]; index: number }[] = [];
    skin.rows.forEach((row, i) => row.forEach((p, index) => {
      if (p[0] > .013 && p[0] < .057 && p[1] > .01 && p[1] < .074) {
        const normals = skin.normals[i]!;
        points.push({ p, n: normals[index]!, row: normals, index });
      }
    }));
    return points;
  }
  function soften(from: ReturnType<typeof near>, to: ReturnType<typeof near>) {
    for (const { p, n, row, index } of from) {
      let x = 0, y = 0, z = 0, total = 0;
      for (const other of to) {
        const dx = p[0] - other.p[0], dy = p[1] - other.p[1], dz = p[2] - other.p[2];
        const r = 1 - (dx * dx + dy * dy + dz * dz) / (.014 * .014);
        if (r <= 0 || dot(n, other.n) < -.47) continue;
        const w = r * r * r;
        x += other.n[0] * w;
        y += other.n[1] * w;
        z += other.n[2] * w;
        total += w;
      }
      if (total) {
        const k = .94 / Math.max(total, .64);
        row[index] = unit([n[0] + k * x, n[1] + k * y, n[2] + k * z]);
      }
    }
  }
  const a = near(palm), b = near(thumb);
  soften(a, b);
  soften(b, a);
}

function emit(b: Mesh, { rows, normals, count, digit, nail }: Skin) {
  for (let i = 1; i < rows.length; i++) {
    const base = rows[i - 1]!, upper = rows[i]!;
    const p = normals[i - 1]!, q = normals[i]!;
    const color = nail ? i === 1 ? 0xb97864 : i === rows.length - 1 ? 0xe5b39a : 0xd69f86
      : digit && i > rows.length - 5 ? 0xc07b60 : digit === 4 ? 0xb7795c : 0xbb7d5e;
    for (let j = 0; j < count; j++) {
      const k = (j + 1) % count;
      b.quad(base[j]!, base[k]!, upper[k]!, upper[j]!, color, M.Skin, Fx.WindowHand,
        [digit, Number(nail), digit, Number(nail)], [p[j]!, p[k]!, q[k]!, q[j]!]);
    }
  }
}

// Width of the dorsal knuckles, finger spread and phalanx lengths vary
// independently. The last two joints remain visible beneath the nail.
function finger(b: Mesh, id: number, base: number, tip: number, root: number,
  length: number, radius: number) {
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
  emit(b, profile(sections, 16, id, (ring, u, v) => {
    const p = oval(ring, u, v);
    const touch = clamp((ring[1] - root - .68 * length) / (.21 * length));
    // Soft pulp spreads laterally where it presses against the glass.
    p[0] += .72 * touch * u * Math.max(0, -v);
    p[2] = Math.max(0, p[2] - touch * Math.max(0, -v) * (id === 4 ? 2.92 : 1.19));
    return p;
  }));
  const nail = (t: number, width: number, depth: number) => section(t, 0, width, depth);
  emit(b, profile([
    nail(.812, .268, .024), nail(.829, .488, .044), nail(.84, .533, .046),
    nail(.885, .591, .056), nail(.901, .592, .054), nail(.935, .568, .05),
    nail(.948, .542, .041), nail(.961, .504, .037), nail(.97, .442, .021),
  ], 12, id, (ring, u, v) => {
    const p = oval(ring, u, v);
    const top = sections.findIndex(row => row[1] >= ring[1]);
    const a = sections[top - 1]!, b = sections[top]!;
    const z = (r: Ring) => r[2] + r[4] * Math.sqrt(Math.max(0, 1 - (u * ring[3] / r[3]) ** 2));
    p[2] += z(a) + (z(b) - z(a)) * (p[1] - a[1]) / (b[1] - a[1]) + .055;
    return p;
  }, true));
}

export function windowHand(b: Mesh) {
  b.at([0, 0, 0]);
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
  ], 48, 0, (ring, u, v) => {
    const p = oval(ring, u, v);
    const wrist = clamp((p[1] - 4) / 58), fingers = clamp((p[1] - 48) / 45);
    const ridge = (.5 + .5 * Math.cos((p[0] - 10) * Math.PI / (5 + wrist * 5))) ** 3;
    p[1] -= fingers * (8.5 * Math.max(0, -u) ** 2 + 1.28 * u);
    p[2] += v * wrist * (2.22 * u * u + (v > 0 ? 1.26 * ridge : .33));
    if (v < 0 && u > 0) p[2] += v * u * 5.7 * (1 - fingers) * wrist;
    return p;
  });
  // The thumb emerges from the thenar pad and turns its nail out.
  const thumb: Surface = (ring, u, v) => {
    const [x, y, z] = ring;
    return [x + .73 * u * ring[3] + .41 * v * ring[4],
      y - .68 * u * ring[3], z + .91 * v * ring[4] - .337 * u * ring[3]];
  };
  const base = profile([
    [14, 17, 35, 10, 11], [22, 28, 29, 15.3, 15.7], [29, 38, 24.7, 16.3, 15],
    [36, 48, 21, 14.6, 13.7], [45, 54, 18.3, 13.4, 12.6], [52, 59, 16.7, 12, 12],
    [58, 65, 14.7, 11, 10.4], [63, 71, 13.9, 11.7, 10.4], [65, 73, 13.6, 11.2, 10],
    [68, 77, 12.6, 11, 9.9], [72, 83, 11.8, 10.4, 9.3],
    [74, 87, 11.1, 8.4, 8.32], [76, 89, 10.7, 5.3, 6.1], [76.9, 90.5, 10.4, .25, .41],
  ], 18, 5, thumb);
  blendThumb(palm, base);
  emit(b, palm);
  finger(b, 1, 29.5, 28.5, 93, 82, 9.65);
  finger(b, 2, 9.4, 9.8, 94, 89, 9.82);
  finger(b, 3, -10.9, -8.7, 91, 83, 9.21);
  finger(b, 4, -28.7, -27.6, 85, 68, 7.86);
  emit(b, base);
  emit(b, profile([
    [71.7, 76, 21.3, 2.8, .39], [72.7, 77, 21.4, 5.3, .78],
    [76.3, 83, 19.9, 6.2, .79], [78.1, 86, 18.6, 5.5, .76], [78.46, 86.8, 18.2, 4.65, .49],
  ], 12, 5, (ring, u, v) => {
    const p = thumb(ring, u, v);
    p[2] -= 2.3 * u * u;
    return p;
  }, true));
  cuff(b, Fx.WindowCuff);
}

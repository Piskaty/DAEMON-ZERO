import { type Mesh, M, Fx } from './mesh';
import { type Vec } from './space';
import { photoUV, sleeveUV, spineUV } from './printShop';
import { instantCamera, instantPrint } from './instantCamera';

const ink = 0x191f21, steel = 0xb5ab96, brass = 0xca934f, wood = 0x713e28;
const flat: Vec = [0, 0, -1], right: Vec = [1, 0, 0];

// The wire is tied to the bulb hook in front of the blind. Clips sit
// on the mullion so the departure board remains visible through the bay.
export function snapshots(b: Mesh) {
  b.at([-0.8, 0, -2.709]);
  b.rod([0, 2.797, 0], [0, 1.01, 0], 0.0027, brass, M.Steel, 5);
  b.rod([0, 1.023, 0], [0, 0.99, 0], 0.009, brass, M.Steel, 8);
  for (const [i, direction] of [1, -1].entries()) {
    const y = 1.366 - 0.234 * i;
    const s = direction * (0.117 + i * 0.041), c = Math.sqrt(1 - s * s);
    // Let the lower edge curl independently of the brass clip. Each strip
    // picks up its own part of the continuous photographic emulsion.
    const uv = photoUV(i);
    const v = (t: number) => uv[1]! + t * (uv[3]! - uv[1]!);
    const edge = (t: number, x: number): Vec => {
      const dy = .183 * (t - .5);
      return [direction * .031 + x * c - dy * s, y + dy * c + x * s, .006];
    };
    for (let j = 0; j < 6; j++) {
      const from = j / 6, to = (j + 1) / 6;
      b.quad(edge(from, -.082), edge(from, .082), edge(to, .082), edge(to, -.082),
        0xffffff, M.Print, Fx.FanPrint, [uv[0]!, v(from), uv[2]!, v(to)]);
    }
    b.box(0, y + 0.089, 0.006, 0.023, 0.032, 0.016, brass, M.Steel, 0.003);
    b.rod([0, y + 0.102, 0.006], [0, y + 0.117, 0.006], 0.006, ink, M.Steel, 6);
  }
  b.at([0, 0, 0]);
}

// A shallow picture ledge above the headboard. The sleeves sit back
// against the plaster, with the bottom edge behind the brass stop.
export function records(b: Mesh) {
  b.at([-4, 1.491, 2.252], -Math.PI / 2);
  b.box(0, -0.019, 0.075, 1.153, 0.038, 0.15, wood, M.Wood, 0.006);
  b.box(0, 0.008, 0.149, 1.153, 0.017, 0.013, brass, M.Steel);
  for (const s of [-1, 1]) {
    const x = s * 0.389;
    b.rod([x, -0.17, 0], [x, -0.035, 0.126], 0.009, brass, M.Steel, 7);
    b.box(x, -0.11, 0.006, 0.032, 0.15, 0.012, brass, M.Steel);
  }
  // A pair of recessed reading spots in the underside of the rail.
  for (const x of [-0.24, 0.24]) {
    b.rod([x, -0.052, 0.085], [x, -0.035, 0.085], 0.042, brass, M.Steel, 18);
    b.rod([x, -0.056, 0.085], [x, -0.052, 0.085], 0.032, 0xffc674, M.Light, 18, Fx.Bedside);
  }
  for (let i = 0; i < 2; i++) {
    const x = -0.35 + i * 0.354;
    b.plate([x, 0.154, 0.061], 0.327, 0.329, 0xffffff, M.Print, Fx.None, sleeveUV(i), right, [0, 0.936, -0.352]);
    b.rod([x - 0.16, 0.308, 0.003], [x + 0.16, 0.308, 0.003], 0.0037, 0xefd8ab, M.Cloth, 5);
  }
  let y = 0;
  for (let i = 0; i < 5; i++) {
    const h = 0.025 + 0.004 * (i % 3);
    const x = 0.362 + Math.sin(i * 5) * 0.023;
    b.box(x, y + h / 2, 0.073, 0.233, h, 0.12, i % 2 ? wood : ink, M.Leather);
    b.plate([x, y + h / 2, 0.134], 0.232, h, 0xffffff, M.Print, Fx.None, spineUV(i));
    y += h;
  }
  b.plate([0.38, y + 0.089, 0.059], 0.154, 0.185, 0xffffff, M.Print, Fx.None, photoUV(2), right, [0, 0.96, -0.28]);
  b.at([0, 0, 0]);
}

// Sits between the valve radio and the planter. The corkboard remains
// interactive and unobstructed above it.
export function darkroom(b: Mesh) {
  const local = (x: number, z: number, angle: number) => b.at([4 - z, 1.056, 0.484 + x], Math.PI / 2 + angle);
  instantCamera(b);
  local(0.474, 0.268, -0.137);
  for (let i = 0; i < 3; i++) {
    const y = i * 0.047;
    b.box(0, y + 0.0235, 0, 0.326, 0.047, 0.211, i % 2 ? 0x295a57 : wood, M.Leather, 0.004);
    b.plate([0, y + 0.024, 0.106], 0.311, 0.04, 0xffffff, M.Print, Fx.None, spineUV(7 + i));
  }
  for (let i = 0; i < 2; i++) {
    const x = i * 0.08 - 0.056;
    b.rod([x, 0.141, 0], [x, 0.203, 0], 0.023, ink, M.Enamel, 14);
    b.rod([x, 0.152, 0], [x, 0.196, 0], 0.0236, i ? 0x397d68 : 0xe4a338, M.Cloth, 14);
    b.rod([x, 0.2, 0], [x, 0.211, 0], 0.012, steel, M.Steel, 12);
  }
  for (const [i, [x, z, angle]] of ([[0.141, 0.274, -0.11], [0.237, 0.376, 0.38], [0.37, 0.508, -0.185]] as const).entries()) {
    local(x, z, angle);
    b.plate([0, 0.0007 + i * 0.0012, 0], 0.146, 0.167, 0xffffff, M.Print, Fx.None, photoUV(3 - i), right, flat);
  }
  b.at([0, 0, 0]);
  instantPrint(b);
}

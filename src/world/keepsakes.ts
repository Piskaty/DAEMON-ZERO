import { type Mesh, M, Fx } from './mesh';
import { type Vec } from './space';
import { photoUV, sleeveUV, spineUV } from './printShop';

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
    b.plate([direction * 0.031, y, 0.006], 0.164, 0.183, 0xffffff, M.Print, Fx.None, photoUV(i),
      [c, s, 0], [-s, c, 0]);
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

function rangefinder(b: Mesh) {
  b.box(0, 0.056, 0, 0.184, 0.113, 0.069, ink, M.Leather, 0.011);
  b.box(0, 0.098, 0, 0.186, 0.033, 0.071, steel, M.Steel, 0.005);
  b.box(0, 0.006, 0, 0.184, 0.011, 0.071, steel, M.Steel, 0.004);
  for (const x of [-0.061, 0.056]) {
    b.rod([x, 0.112, 0], [x, 0.126, 0], 0.021, ink, M.Enamel, 20);
    b.rod([x, 0.126, 0], [x, 0.128, 0], 0.02, steel, M.Steel, 20);
    b.box(x, 0.098, 0.037, 0.038, 0.021, 0.005, ink, M.Enamel, 0.002);
    b.box(x, 0.099, 0.04, 0.028, 0.013, 0.002, 0x495b5c, M.Enamel);
    b.box(x, 0.101, 0.0413, 0.016, 0.002, 0.001, steel, M.Steel);
    b.rod([x * 1.483, 0.065, 0], [x * 1.72, 0.065, 0], 0.006, steel, M.Steel, 8);
  }
  b.rod([-0.032, 0.114, 0.015], [-0.032, 0.125, 0.015], 0.009, 0xa9361c, M.Enamel);
  b.rod([-0.066, 0.067, 0.034], [-0.066, 0.067, 0.037], 0.007, 0xd04320, M.Enamel);
  b.lathe([0, 0.056, 0.031], [0, 0.056, 0.097],
    [[0, 0.047], [0.19, 0.047], [0.22, 0.042], [0.7, 0.041], [0.8, 0.044],
      [1, 0.044], [1, 0.036], [0.82, 0.03], [0.69, 0.024]], ink, M.Enamel, 30);
  for (const [z, r] of [[0.044, 0.048], [0.053, 0.042], [0.074, 0.042], [0.093, 0.045]] as const)
    b.lathe([0, 0.056, z], [0, 0.056, z + 0.002], [[0, r - 0.003], [0, r], [1, r], [1, r - 0.003]], steel, M.Steel, 24);
  // Raised glass element inside the hood, in front of the aperture.
  b.lathe([0, 0.056, 0.085], [0, 0.056, 0.092],
    [[0, 0.03], [0.6, 0.023], [0.92, 0.012], [1, 0]], 0x22394b, M.Enamel, 24);
  b.wire([[-0.098, 0.065, 0], [-0.14, 0.004, -0.026], [-0.223, 0.004, 0.063],
    [-0.212, 0.004, 0.133], [-0.18, 0.005, 0.196], [-0.05, 0.005, 0.21],
    [0.13, 0.005, 0.174], [0.168, 0.006, 0.097], [0.098, 0.065, 0]], 0.0046, 0x553720, M.Leather, 5);
}

// Sits between the valve radio and the planter. The corkboard remains
// interactive and unobstructed above it.
export function darkroom(b: Mesh) {
  const local = (x: number, z: number, angle: number) => b.at([4 - z, 1.056, 0.484 + x], Math.PI / 2 + angle);
  local(-0.177, 0.32, 0.158);
  rangefinder(b);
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
}

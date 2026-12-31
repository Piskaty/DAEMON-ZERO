import { Mesh, M, Fx } from './mesh';
import { type Vec, random, trackHeight } from './space';
import { collectorOffset, platformEdge, platformHeight, railArcPoint } from './railEvents';
import { commuters } from './commuters';
import { benchRider } from './benchRider';
import { ticketMachine, waitingDeck, waitingSeat } from './stationFurniture';

const steel = 0x284753,
  coal = 0x141d2a,
  silver = 0x8c9c98,
  brass = 0xb17b3d;

// The waiting side of the island is under cover. The apartment side is
// a wet, exposed exit platform, with the same threshold height on all cars.
function exitPlatform(b: Mesh) {
  const y = platformHeight;
  b.fx = Fx.Platform;
  b.box(0, y - 0.188, platformEdge + 1.303, 32, 0.376, 2.606, 0x939d9a, M.Plaster);
  b.box(0, y - 0.113, -7.453, 32, 0.262, 0.08, steel, M.Steel);
  b.box(0, y - 0.338, -7.471, 32, 0.071, 0.121, coal, M.Steel);
  for (const z of [-9.74, -7.77]) b.box(0, y - 0.579, z, 32, 0.42, 0.28, steel, M.Steel);
  // Cantilever beams tie back to the existing viaduct columns.
  for (const x of [-16, -12, -8, -4, 0, 4, 8, 12, 16]) {
    b.box(x, -2.732, -9.405, 0.235, 0.352, 3.809, steel, M.Steel);
    b.rod([x, -2.87, -7.75], [x, -3.475, -10.21], 0.117, steel, M.Steel, 4);
    b.box(x, -2.616, -7.723, 0.395, 0.107, 0.447, coal, M.Steel);
    b.box(x, -2.424, -7.588, 0.307, 0.074, 0.165, 0xfeb378, M.Light);
  }
  // A thin tube handrail and tensioned safety cables leave a clear view
  // of boarding feet through the rain. Drain scuppers feed the downpipes.
  const z = -7.574;
  b.rod([-16, y + 1.078, z], [16, y + 1.078, z], 0.028, silver, M.Steel, 7);
  for (const h of [0.151, 0.564, 0.935])
    b.box(0, y + h, z, 32, 0.014, 0.018, steel, M.Steel);
  for (let i = -8; i <= 8; i++) {
    const x = i * 2;
    b.box(x, y + 0.538, z, 0.044, 1.076, 0.08, steel, M.Steel);
    b.box(x, y + 0.042, z, 0.143, 0.084, 0.148, coal, M.Steel);
    b.box(x, y + 1.007, z, 0.069, 0.054, 0.082, silver, M.Steel);
    if (i % 2 === 0) {
      b.box(x, y + 0.823, z - 0.007, 0.22, 0.106, 0.112, coal, M.Steel);
      b.box(x, y + 0.795, z - 0.081, 0.193, 0.048, 0.04, 0x86efff, M.Light);
      b.box(x, y - 0.117, -7.402, 0.34, 0.126, 0.05, coal, M.Steel);
      for (const dx of [-0.116, 0, 0.116])
        b.box(x + dx, y - 0.117, -7.37, 0.017, 0.114, 0.024, silver, M.Steel);
    }
  }
  // Enclosed stairwells hide the descent at both ends of the deck.
  for (const s of [-1, 1]) {
    b.box(s * 16.65, -3.44, -8.766, 3.89, 8.53, 2.59, 0x445861, M.Steel);
    b.box(s * 14.695, -0.624, -8.766, 0.09, 2.33, 2.14, 0x09121d, M.Leather);
    b.box(s * 16.58, 0.937, -8.703, 4.93, 0.262, 2.94, steel, M.Steel);
    b.box(s * 14.6, 0.698, -8.775, 0.114, 0.07, 1.816, 0x83e7ca, M.Light);
    b.box(s * 16.44, 0.026, -7.44, 3.05, 0.693, 0.083, coal, M.Steel);
    for (const h of [0.211, -0.21]) b.box(s * 16.44, h, -7.39, 2.79, 0.034, 0.026, brass, M.Steel);
    b.label([s * 16.44, 0.016, -7.373], 1.382, 0.241, '04   /   E', 0x87a9ac, M.Print);
    // At street level the stairwell turns back under the landing to
    // clear the moving traffic. The lower flight rests on the pavement.
    b.box(s * 16.65, -10.26, -10.541, 3.89, 5.798, 2.06, 0x46525b, M.Steel);
    b.box(s * 16.65, -7.601, -9.535, 4.114, 0.291, 4.431, steel, M.Steel);
    b.box(s * 16.65, -11.591, -9.47, 2.782, 2.497, 0.123, coal, M.Steel);
    b.box(s * 16.65, -10.398, -9.364, 2.643, 0.086, 0.092, 0xffc991, M.Light);
    for (const h of [-2.129, -4.728, -7.302]) {
      b.box(s * 16.65, h, -7.431, 3.896, 0.119, 0.109, coal, M.Steel);
      b.box(s * 16.65, h + 0.813, -7.456, 2.967, 1.061, 0.096, 0x689fa2, M.Glass);
      for (let j = -2; j <= 2; j++)
        b.box(s * 16.65 + 0.631 * j, h + 0.813, -7.387, 0.064, 1.079, 0.053, coal, M.Steel);
      b.box(s * 16.65, h + 0.271, -7.367, 3.121, 0.071, 0.19, silver, M.Steel);
      b.box(s * 14.686, h + 0.816, -8.561, 0.092, 0.978, 1.512, 0x699899, M.Glass);
      for (const z of [-8.916, -8.221]) b.box(s * 14.617, h + 0.816, z, 0.061, 0.991, 0.072, coal, M.Steel);
      b.box(s * 14.604, h + 0.326, -8.561, 0.164, 0.075, 1.66, silver, M.Steel);
    }
    b.rod([s * 18.39, -7.56, -7.374], [s * 18.39, 0.874, -7.374], 0.106, steel, M.Steel, 7);
    for (let i=0; i<10; i++) b.box(s * 18.39, 0.477-i*0.815, -7.391, 0.304, 0.051, 0.239, silver, M.Steel);
    for (const d of [-1, 1]) {
      const x = s * 16.65 + d * 1.582;
      b.box(x, -10.283, -9.532, 0.237, 5.421, 0.222, steel, M.Steel);
      b.rod([x, -7.744, -7.739], [x, -9.204, -9.615], 0.143, steel, M.Steel, 4);
    }
  }
  commuters(b);
  b.fx = Fx.East;
}

function pantograph(b: Mesh, x: number, dir: number) {
  // Single-arm current collector. A pair of narrow carbon shoes runs on
  // the underside of the contact wire. The upper linkage stays level.
  b.fx = Fx.Collector;
  const y = railArcPoint[1] - trackHeight;
  const z = railArcPoint[2];
  const pivot = x - dir * 0.49;
  const bend = x + dir * 0.893;
  for (const side of [-1, 1]) {
    const u = z + side * 0.36;
    b.box(x - dir * 0.32, -0.114, u, 1.87, 0.069, 0.108, coal, M.Steel);
    for (const d of [-0.94, 0.26]) {
      const base = x + dir * d;
      b.rod([base, -0.095, u], [base, 0.102, u], 0.063, 0x786656, M.Enamel, 6);
      b.box(base, 0.049, u, 0.167, 0.049, 0.167, 0xad9884, M.Enamel);
    }
    b.box(x - dir * 0.32, 0.113, u, 1.624, 0.082, 0.074, steel, M.Steel);
    b.rod([bend, 1.178, z + side * 0.102], [x, y - 0.152, u], 0.028, silver, M.Steel, 6);
    b.rod([pivot + dir * 0.238, 0.163, u], [bend, 1.178, z + side * 0.105], 0.02, steel, M.Steel, 5);
    b.rod([x, y - 0.17, u], [x, y - 0.06, u], 0.039, 0xb7af8c, M.Enamel, 5);
    b.box(x, y - 0.051, u, 0.396, 0.055, 0.056, steel, M.Steel);
    const shoe = x + side * 0.149;
    b.box(shoe, y - 0.017, z, 0.058, 0.034, 1.322, 0x555e61, M.Steel);
    for (const s of [-1, 1])
      b.rod([shoe, y - 0.021, z + s * 0.657], [shoe, y - 0.145, z + s * 0.897], 0.019, steel, M.Steel, 4);
  }
  b.rod([pivot, 0.148, z - 0.421], [pivot, 0.148, z + 0.421], 0.076, silver, M.Steel, 6);
  b.rod([pivot, 0.148, z], [bend, 1.178, z], 0.065, 0xaf4b2b, M.Steel, 7);
  b.rod([bend, 1.178, z - 0.164], [bend, 1.178, z + 0.164], 0.083, coal, M.Steel, 6);
  b.rod([bend - dir * 0.106, 1.115, z], [x - dir * 0.138, y - 0.172, z], 0.019, steel, M.Steel, 4);
  b.rod([x, y - 0.157, z - 0.43], [x, y - 0.157, z + 0.43], 0.04, brass, M.Steel, 5);
  b.fx = Fx.Train;
}

export function eastLine(b: Mesh) {
  const rng = random(0xe4a7);
  b.fx = Fx.East;
  // Cantilevered catenary. The staggered returns dip from one mast to
  // the next. Keep the centre bay clear of the service display.
  for (const x of [-34.04, -21.04, -8.04, 4.96, 17.96, 30.96, 43.96]) {
    b.box(x, 0.365, -9.98, 0.158, 6.41, 0.2, steel, M.Steel);
    for (const y of [-2.66, -2.36, 2.83, 3.54]) b.box(x, y, -9.98, 0.299, 0.12, 0.34, silver, M.Steel);
    b.box(x, 3.18, -10.84, 0.151, 0.117, 2.69, steel, M.Steel);
    b.rod([x, 2.2, -9.97], [x, 3.21, -11.07], 0.041, steel);
    b.rod([x, 3.596, -9.98], [x, 3.672, -9.98], 0.082, 0xff6531, M.Light);
    for (const y of [2.91, 3.01, 3.11]) b.rod([x, y, -11.6], [x, y + 0.065, -11.6], 0.109, silver, M.Enamel);
    if (x === 43.96) continue;
    for (const [z, y, dip] of [
      [-11.6, 2.86, 0.3765],
      [-9.96, 3.035, 0.594],
      [-9.89, 3.125, 0.527],
    ] as const)
      b.curve([x, y, z], [x + 6.5, y - dip, z + 0.07], [x + 13, y, z], 0.014, coal, M.Steel, 9);
    for (let i = 1; i <= 5; i++) {
      const t = i / 6,
        px = x + t * 13;
      b.rod([px, 2.86 - 0.753 * t * (1 - t), -11.57], [px, 2.597, -11.57], 0.011, steel, M.Steel, 4);
    }
    b.box(x + 6.5, 2.597, -11.57, 13, 0.024, 0.024, coal);
    if (x > -34 && x < 17.5) continue; // the platform replaces the trackside footway
    b.box(x + 6.5, -2.354, -9.88, 13, 0.06, 0.087, silver, M.Steel);
    for (let i = 0; i < 14; i++) b.box(x + i * 0.93, -2.56, -9.88, 0.047, 0.489, 0.061, steel, M.Steel);
  }
  // The contact wire continues under the portal beams to the hidden
  // layovers. End each free span at the first shed suspension point.
  for (const [mast, end] of [[-34.04, -86], [43.96, 86]] as const) {
    const portal = Math.sign(mast) * 47.317;
    b.box((mast + end) / 2, 2.597, -11.57, Math.abs(mast - end), 0.024, 0.024, coal);
    b.rod([portal, 2.84, -11.57], [portal, 2.597, -11.57], 0.047, brass, M.Steel, 5);
    for (const [z, y] of [[-9.96, 3.035], [-9.89, 3.125]] as const) {
      b.curve([mast, y, z], [(mast + portal) / 2, 2.45, z], [portal, 3.02, z], 0.018, coal, M.Steel, 6);
    }
  }
  exitPlatform(b);
  const [joint, contact, line] = railArcPoint;
  b.box(joint, contact + 0.033, line, 0.493, 0.063, 0.088, brass, M.Steel);
  for (const s of [-1, 1]) b.box(joint + 0.196 * s, contact + 0.058, line, 0.061, 0.079, 0.106, coal, M.Steel);
  // Rest positions encode the initial velocities of a few hot flecks.
  // All four corners follow the same ballistic trajectory in the shader.
  const spark = random(0xa735);
  for (let i = 0; i < 29; i++) {
    const speed = 0.35 + 5.3 * spark() ** 2;
    const theta = spark() * 6.283;
    b.plate([speed * Math.cos(theta) - 0.77, -2.03 + 4.42 * spark(), speed * Math.sin(theta) * 0.53],
      0, 0, i % 4 === 0 ? 0xff9a41 : 0xffe6be, M.Light, Fx.MetalSpark);
  }
  // Soffits, runs of fluorescent tubes, route boards and the empty seats
  // on the platform. Thin shadow lines keep the canopy readable in fog.
  for (const h of [.223, .671, 1.125])
    b.box(0, platformHeight + h, -16.632, waitingDeck.span, .035, .044, silver, M.Steel);
  for (let x = -16; x <= 16; x += 2)
    b.box(x, platformHeight + .565, -16.632, .058, 1.13, .057, steel, M.Steel);
  for (let i = -1; i < 7; i++) {
    const x = i * 4 - 10;
    b.box(x, 1.715, -13.216, 3.72, 0.083, 0.452, silver, M.Steel);
    b.box(x, 1.443, -13.063, 3.52, 0.234, 0.204, coal, M.Steel);
    b.box(x, 1.36, -12.95, 2.62, 0.079, 0.061, 0x74f4f4, M.Light);
    b.box(x, platformHeight + .008, waitingDeck.front - .12, 4, .037, .24, brass, M.Enamel);
    b.box(x, -0.048, -14.85, 0.337, 3.1, 0.307, steel, M.Steel);
    for (const d of [-1, 1]) {
      b.rod([x, .932, -14.85], [x + d * 0.903, 1.493, -14.85], 0.042, silver, M.Steel, 6);
      b.box(x + d * 1.72, 1.6, -13.14, 0.074, 0.447, 0.174, brass, M.Steel);
      b.box(x + d * .144, -.039, -14.685, .058, 2.832, .038, silver, M.Steel);
    }
    // Anchor the pillars in the platform, with a ceramic plinth and
    // anti-slip edging. Feed the light from the conduit over each bay.
    b.box(x, -1.69, -14.85, 0.428, 0.442, 0.404, steel, M.Steel);
    b.box(x, -1.48, -14.85, 0.452, 0.057, 0.434, brass, M.Enamel);
    b.box(x, -1.842, waitingDeck.front - .089, 4, .119, .205, coal, M.Steel);
    b.box(x, 1.19, -14.011, 0.125, 0.129, 1.961, steel, M.Steel);
    b.box(x, 1.274, -13.025, 0.155, 0.132, 0.148, steel, M.Steel);
    for (const dir of [-1, 1]) {
      b.box(x + dir * 1.603, 1.365, -12.941, 0.091, 0.092, 0.087, brass, M.Steel);
      b.box(x + dir * 1.604, 1.365, -12.878, 0.03, 0.044, 0.058, 0xff6826, M.Light);
    }
    if (i === 2) {
      // The line board hangs from the roof, with the old outbound
      // arrows still visible underneath it.
      for (const dx of [-1.34, 1.34]) b.box(-3 + dx, 1.134, -14.54, 0.038, 0.78, 0.045, silver, M.Steel);
      b.box(-3, 0.42, -14.603, 3.664, 1.006, 0.189, coal, M.Steel);
      b.box(-3, -0.245, -14.61, 3.57, 0.289, 0.158, steel, M.Steel);
      b.label(
        [-3, -0.241, -14.522],
        2.96,
        0.218,
        '←   WEST   /   11       •       04   /   QUAY   →',
        0x9de8e6,
        M.Sign,
      );
      continue;
    }
    if (i !== 4 && i !== 6) waitingSeat(b, x + .96, i === 1);
    if (i % 2 !== 0) {
      // Route plate and speaker grille bolted to the pillar.
      b.box(x, .203, -14.631, .564, 1.306, .172, coal, M.Steel);
      b.label([x, .36, -14.536], .516, .869, 'E|04', 0xfed48c, M.Sign);
      for (let j = 0; j < 5; j++) b.box(x, -.149 - j * .055, -14.539, .414, .018, .029, silver, M.Steel);
    }
  }
  // Louvered housings, the dead perimeter of the LED board and the two
  // roof drains silhouetted against the spill from the service display.
  for (const x of [-0.399, 4.079]) {
    b.box(x, 2.117, -12.907, 0.064, 1.034, 0.118, coal, M.Steel);
    for (let i = 0; i < 5; i++) b.box(x, 1.779 + i * 0.169, -12.843, 0.026, 0.067, 0.023, silver, M.Steel);
  }
  for (const y of [1.633, 2.591]) b.box(1.84, y, -12.911, 4.516, 0.044, 0.116, coal, M.Steel);
  for (const x of [-5.362, 6.046]) {
    b.box(x, -0.11, -13.82, 0.14, 3.36, 0.134, silver, M.Steel);
    for (const y of [-1.56, -0.39, 0.73, 1.39]) b.box(x, y, -13.82, 0.192, 0.075, 0.178, steel, M.Steel);
    b.box(x, -0.42, -13.719, 0.398, 0.76, 0.147, coal, M.Steel);
    b.label([x, -0.42, -13.637], 0.342, 0.631, '04|↓', 0xfab350, M.Sign);
  }
  ticketMachine(b);
  benchRider(b);
  // Condenser boxes, vertical risers and patched balconies on the tenements.
  b.fx = Fx.Home;
  for (const [x, z, height] of [
    [-13.7, -19.94, 6.4],
    [11.3, -23.94, 10.4],
  ] as const) {
    for (const dx of [-5.03, 4.52, 4.77]) {
      b.rod([x + dx, -13, z], [x + dx, height + 0.26, z], 0.083, steel, M.Steel, 7);
      for (let j = 0; j < 6; j++) b.box(x + dx, height - 3.2 * j - 1.04, z, 0.246, 0.075, 0.216, silver);
    }
    for (let i = 0; i < 6; i++) {
      const px = x + 2.56 + rng() * 0.91,
        y = height - 3.2 * i - 2.67;
      b.box(px, y, z + 0.217, 1.46, 0.651, 0.58, 0x626e70, M.Steel);
      for (let j = 0; j < 6; j++) b.box(px, y - 0.21 + j * 0.082, z + 0.521, 1.214, 0.038, 0.057, coal);
      b.box(px + 0.52, y + 0.16, z + 0.58, 0.052, 0.041, 0.039, 0xff6345, M.Light);
      b.box(x - 1, height + 0.37 + i * 0.67, z - 3.74, 3.26, 0.084, 0.257, steel, M.Steel);
    }
    for (const dx of [-5.18, 5.18]) {
      const a: Vec = [x + dx, height, z - 1.8];
      b.rod(a, [a[0], height + 3, z - 1.8], 0.041, silver);
      for (let j = 0; j < 4; j++)
        b.box(a[0], height + 2 + j * 0.24, z - 1.8, 0.93 - 0.14 * j, 0.035, 0.04, silver);
    }
  }
  b.fx = Fx.None;
}

export function carriage(b: Mesh, x: number, i: number) {
  // Roof vents, pantograph base, stainless trim, coupling and rubber bellows.
  if (i === 1 || i === 2) pantograph(b, x + collectorOffset, i === 1 ? -1 : 1);
  for (const s of [-1, 1]) {
    b.box(x + s * 2.39, -0.068, -11.54, 1.94, 0.224, 1.57, steel, M.Steel, 0.034);
    // The vent fins are stamped from a single sheet. Resolve the grooves
    // analytically on the top surface rather than drawing 80 tiny boxes.
    b.plate([x + s * 2.39, 0.049, -11.54], 1.703, 1.26, silver, M.Steel,
      Fx.Train, undefined, [1, 0, 0], [0, 0, -1]);
    b.box(x + s * 2.38, -0.059, -10.74, 1.31, 0.062, 0.034, coal);
    b.box(x + s * 2, -0.234, -10.337, 0.143, 0.047, 0.025, 0xfe6629, M.Light);
    for (const j of [1.52, 2.48]) b.box(x + s * j, -1.17, -10.294, 0.047, 1.99, 0.052, silver, M.Steel);
  }
  if (i < 3) {
    b.box(x + 3.99, -1.28, -11.56, 0.37, 1.96, 1.98, coal, M.Leather);
    for (let k = 0; k < 4; k++)
      b.box(x + 3.847 + 0.09 * k, -1.28, -10.55, 0.05, 1.95, 0.11, steel, M.Leather);
  }
  for (const y of [-2.143, -2.032, -1.53, -0.351]) {
    b.box(x, y, -10.37, 7.53, 0.042, 0.03, silver, M.Steel);
  }
  if (i === 0 || i === 3) b.label([x, -1.482, -10.321], 0.486, 0.148, '04   /   E', 0xededcf);
  for (const j of [-3, -1, 0, 1, 3]) {
    b.box(x + j, -0.622, -10.316, 0.806, 0.026, 0.043, coal);
    b.box(x + j + 0.28, -0.85, -10.314, 0.024, 0.748, 0.038, steel);
  }
}

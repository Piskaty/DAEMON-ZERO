import { photoWall } from './photoWall';
import { airborneDust, coffeeSteam, rotorExposure } from './ventilatorMesh';
import { hangingCoats, workBoots } from './mudroom';
import { evidenceWall } from './evidenceWall';
import { darkroom, records } from './keepsakes';
import { cameraContact } from './instantCamera';
import { spineUV, volumes } from './printShop';
import { coffeePot, sink, stoveDetails } from './galley';
import { galleyProps } from './galleyProps';
import { pourJet } from './carry';
import { hand } from './hands';
import { spillMesh } from './spillShader';
import { Mesh, M, Fx } from './mesh';
import { plant } from './room';
import { tungsten } from './practicals';
import { type Vec, random } from './space';
import { bedding, bedsideDeck, shelfPrints } from './bedding';

const wood = 0x77482e,
  linen = 0xd4c19b,
  teal = 0x3e615b,
  ink = 0x202827,
  tin = 0x85867e,
  copper = 0xac6340;

function kitchen(b: Mesh) {
  b.at([-4, 0, 0], -Math.PI / 2);
  b.box(-0.188, 0.39, 0.37, 1.98, 0.775, 0.72, teal, M.Enamel, 0.017);
  sink(b);
  b.box(-0.184, 1.401, 0.011, 2.01, 0.923, 0.024, 0x829788, M.Enamel);
  // The grout is recessed into the fired surface in kilnfired(). Raised
  // black bars here would also shadow each joint a second time.
  for (let i = 0; i < 4; i++) {
    const x = -0.93 + i * 0.49;
    for (const y of [0.498, 2.17]) {
      const z = y < 1 ? 0.75 : 0.395;
      b.box(x, y, y < 1 ? 0.73 : z / 2, 0.472, 0.727, y < 1 ? 0.035 : z, 0x3b4e45, M.Wood, 0.008);
      b.box(x, y, z, 0.454, 0.705, 0.041, y < 1 ? teal : 0x9c835e, M.Enamel, 0.015);
      b.box(x, y, z + 0.024, 0.377, 0.589, 0.016, y < 1 ? 0x365450 : wood, M.Wood);
      b.rod([x - 0.092, y + 0.21, z + 0.057], [x + 0.092, y + 0.21, z + 0.057], 0.011, tin);
      for (const sx of [-0.08, 0.08])
        b.rod([x + sx, y + 0.21, z + 0.021], [x + sx, y + 0.21, z + 0.058], 0.008, tin);
    }
  }
  for (const x of [-0.79, 0.366]) {
    b.box(x, 1.787, 0.265, 0.619, 0.042, 0.087, ink, M.Steel, 0.012);
    b.rod([x - 0.29, 1.76, 0.281], [x + 0.29, 1.76, 0.281], 0.018, 0xffd68c, M.Light, 12, Fx.Kitchen);
  }
  // Enamel kettle and curved bail
  b.lathe(
    [-0.163, 0.944, 0.226],
    [-0.163, 1.142, 0.226],
    [
      [0, 0.106],
      [0.06, 0.124],
      [0.16, 0.127],
      [0.32, 0.126],
      [0.48, 0.119],
      [0.63, 0.107],
      [0.77, 0.091],
      [0.86, 0.073],
      [0.87, 0.085],
      [0.96, 0.053],
      [1, 0],
    ],
    0xa55837,
    M.Enamel,
    48,
  );
  // The bail swings on two rivets. A heat-resistant grip covers only
  // the top arch, leaving a continuous wire visible down to each hinge.
  const arch = (i: number): Vec => {
    const theta = Math.PI * i / 24;
    return [-.163 - .126 * Math.cos(theta), 1.039 + .205 * Math.sin(theta), .226 + .015 * Math.sin(theta)];
  };
  const handle = Array.from({ length: 25 }, (_, i) => arch(i));
  b.wire(handle, .006, 0x836953, M.Steel, 9);
  b.wire(handle.slice(7, 18), .0157, ink, M.Enamel, 16);
  for (const i of [7, 16]) b.rod(arch(i), arch(i + 1), .0161, 0xab7844, M.Steel, 16);
  b.lathe(
    [-0.091, 1.002, 0.225],
    [0.016, 1.122, 0.224],
    [
      [0, 0.043],
      [1, 0.023],
      [1, 0.014],
    ],
    tin,
    M.Steel,
  );
  // Coffee machine, filter collar, glass carafe and toggle
  b.box(-0.865, 1.157, 0.242, 0.359, 0.433, 0.182, ink, M.Enamel, 0.017);
  b.box(-0.865, 0.961, 0.368, 0.364, 0.038, 0.428, ink, M.Enamel, 0.014);
  b.rod([-0.866, 0.979, 0.449], [-0.866, 0.981, 0.449], 0.127, tin, M.Steel, 36);
  b.rod([-0.866, 0.981, 0.449], [-0.866, 0.982, 0.449], 0.124, 0x979994, M.Steel, 36, Fx.Grate);
  for (let k = 0; k < 5; k++) b.box(-0.865, 1.017 + k * 0.021, 0.334, 0.292, 0.006, 0.003, 0x090c0d, M.Steel);
  b.box(-0.865, 1.339, 0.37, 0.354, 0.141, 0.428, 0xbdb6a0, M.Enamel, 0.017);
  for (let k = -3; k <= 3; k++)
    b.box(-0.865 + k * 0.012, 1.41, 0.384, 0.005, 0.002, 0.036, ink);
  b.box(-0.865, 1.307, 0.37, 0.353, 0.004, 0.432, tin, M.Steel);
  b.box(-0.76, 1.345, 0.586, 0.041, 0.054, 0.009, ink, M.Enamel, 0.004);
  b.lathe(
    [-0.866, 1.19, 0.448],
    [-0.866, 1.286, 0.448],
    [
      [0, 0.066],
      [0.88, 0.124],
      [0.96, 0.133],
      [1, 0.132],
    ],
    ink,
    M.Enamel,
    24,
  );
  coffeePot(b, false);
  b.fx = Fx.Carafe;
  b.rod([-0.866, 1.148, 0.449], [-0.866, 1.17, 0.449], 0.105, tin, M.Steel, 44);
  b.rod([-0.866, 1.144, 0.449], [-0.866, 1.15, 0.449], 0.096, ink, M.Enamel, 44);
  b.rod([-0.866, 0.981, 0.449], [-0.866, 0.993, 0.449], 0.117, ink, M.Enamel, 44);
  b.rod([-0.866, 1.18, 0.449], [-0.866, 1.185, 0.449], 0.082, ink, M.Enamel, 44);
  // Graduations follow the taper of the pot as it tips.
  for (let k = 0; k < 7; k++) {
    const y = 1.059 + 0.011 * k;
    const z = 0.449 + 0.13 - (y - 1.053) * 0.444;
    b.box(-0.866, y, z, k % 2 ? 0.012 : 0.027, 0.0025, 0.002, 0xd0b890, M.Enamel);
  }
  b.curve([-0.761, 1.148, 0.45], [-0.603, 1.082, 0.45], [-0.757, 1.01, 0.45], 0.018, ink);
  // The rolled lip opposite the grip is the pivot used by the pour animation.
  b.lathe(
    [-0.95, 1.161, 0.449],
    [-0.99, 1.18, 0.449],
    [
      [0, .021],
      [.81, .014],
      [.92, .0155],
      [1, .0144],
      [1, .0122],
      [.9, .0116],
      [0, .018],
    ],
    tin,
    M.Steel,
    20,
  );
  b.at([-3.55, 1.011, 0.777], -Math.PI / 2);
  hand(b, true);
  b.at([-4, 0, 0], -Math.PI / 2);
  b.lathe([-0.43, 0.956, 0.586], [-0.43, 1.216, 0.586],
    [[0, 0], ...Array.from({ length: 22 }, (_, i): [number, number] => [i / 21, pourJet.radius]), [1, 0]],
    0x71391c, M.Water, 13, Fx.Pour);
  b.label([-0.916, 1.34, 0.586], 0.206, 0.063, 'Nº  8|MORNING STAR');
  b.box(-0.76, 1.345, 0.591, 0.027, 0.039, 0.018, 0xff7222, M.Light, 0.004, Fx.Brew);
  b.box(-0.76, 1.354, 0.601, 0.002, 0.009, 0.001, 0xffe6a3, M.Light, 0, Fx.Brew);
  b.curve([-0.904, 1.2, 0.19], [-1.171, 0.72, 0.24], [-1.074, 1.17, 0.04], 0.006, ink);
  b.box(-1.084, 1.173, 0.042, 0.097, 0.128, 0.03, linen);
  // Biscuit tin, sugar spoon and hanging tea towel.
  for (const x of [-0.54, -0.414]) {
    b.rod([x, 0.942, 0.133], [x, 1.091, 0.133], 0.058, x < -0.5 ? teal : 0x99422d, M.Enamel, 18);
    b.rod([x, 1.087, 0.133], [x, 1.102, 0.133], 0.061, tin, M.Steel, 18);
  }
  galleyProps(b);
  stoveDetails(b);
  // Refrigerator, rent and matchbook
  b.box(1.195, 1.045, 0.395, 0.736, 2.09, 0.751, 0xa7a68c, M.Enamel, 0.055);
  for (const y of [0.739, 1.758]) {
    b.box(1.195, y, 0.779, 0.729, y < 1 ? 1.336 : 0.641, 0.083, 0xc0c0a3, M.Enamel, 0.032);
    b.box(0.931, y + 0.053, 0.853, 0.032, 0.416, 0.069, tin, M.Steel, 0.012);
  }
  b.label([1.239, 1.18, 0.823], 0.256, 0.309, 'RENT|FINAL  •  4B', 0xffd5a5);
  b.rod([1.245, 1.312, 0.822], [1.245, 1.312, 0.84], 0.025, copper, M.Enamel);
  b.label([1.111, 1.812, 0.824], 0.182, 0.153, '@RIVER|MAYA   +  K', 0xffffff);
  plant(b, [1.15, 2.09, 0.351], 0.83);
  b.at([0, 0, 0]);
}
function alcove(b: Mesh) {
  const rng = random(0xe16);

  b.box(-2.656, 0.253, 2.226, 2.333, 0.365, 1.414, wood, M.Wood, 0.017);
  b.box(-3.874, 0.561, 2.224, 0.1, 1.122, 1.431, wood, M.Wood, 0.028);
  bedding(b);
  for (let j = 0; j < 4; j++)
    b.box(-1.257, 0.149 + j * 0.32, 2.386, 0.349, 0.052, 1.165, wood, M.Wood, 0.008);
  for (const z of [1.804, 2.968]) b.box(-1.257, 0.578, z, 0.352, 1.082, 0.04, wood, M.Wood);
  // Quarter-bound cloth spines, recessed page blocks and gilded bands.
  for (let j = 0; j < 3; j++) {
    const shelf = 0.175 + j * 0.32;
    let z = 1.825;
    const count = [19, 14, 19][j]!;
    for (let i = 0; i < count; i++) {
      const h = 0.182 + rng() * 0.091, w = 0.029 + rng() * 0.019;
      if (j < 2 && z + w > 2.67) break;
      const x = -1.087 - 0.051 * rng();
      const id = (j * 7 + i * 5 + Math.floor(rng() * 4)) % volumes;
      const color = [teal, copper, linen, ink, 0xc89249, 0x7d4232][id % 6]!;
      const center = z + w / 2;
      b.box(x - 0.121, shelf + h * 0.5, center, 0.24, h, w, color, M.Cloth);
      b.box(x - 0.123, shelf + h, center, 0.21, 0.001, w - 0.007, linen, M.Cloth);
      b.plate([x, shelf + h * 0.5, center], h, w, 0xffffff, M.Print, Fx.None, spineUV(id), [0, -1, 0], [0, 0, -1]);
      z += w + 0.001;
    }
    for (let i = 0; i < [3, 5, 0][j]!; i++) {
      const h = 0.055 - 0.005 * j;
      const y = shelf + (i + 0.5) * h;
      const x = -1.091 - 0.032 * rng();
      const id = (i + j * 4) % volumes;
      b.box(x - 0.106, y, 2.805, 0.211, h - 0.002, 0.263, linen, M.Cloth);
      b.plate([x, y, 2.805], 0.266, h, 0xffffff, M.Print, Fx.None, spineUV(id), [0, 0, -1]);
    }
  }
  shelfPrints(b);
  bedsideDeck(b);
  b.at([-2.726, 1.972, 2.96], Math.PI);
  b.box(0, 0, 0, 1.246, 1.347, 0.039, 0x362b22, M.Wood, 0.007);
  b.label([0, 0, 0.022], 1.186, 1.287, '@NIGHTLINE|EAST  •  WEST');
  b.at([0, 0, 0]);
}
function archive(b: Mesh) {
  b.at([4, 0, 0.484], Math.PI / 2);
  b.box(0, 0.633, 0.291, 2.184, 0.012, 0.554, wood, M.Wood);
  b.box(0, 1.02, 0.324, 2.43, 0.072, 0.647, wood, M.Wood, 0.014);
  for (const x of [-1.079, 1.078]) b.box(x, 0.502, 0.297, 0.082, 1.004, 0.542, teal, M.Enamel);
  for (let j = 0; j < 6; j++) {
    const x = -0.853 + j * 0.322;
    b.box(x, 0.817, 0.27, 0.31, 0.294, 0.468, j % 2 ? 0x90764d : 0x736047, M.Cloth, 0.009);
    b.label([x, 0.812, 0.508], 0.159, 0.062, 'V 0' + (j + 1) + '|ARCHIVE', linen);
  }
  evidenceWall(b);
  photoWall(b);
  // Brass rail and shielded picture light over the archive.
  for (const x of [-0.79, 0.79]) {
    b.rod([x, 2.544, 0.029], [x, 2.715, 0.243], 0.013, copper);
    b.rod([x, 2.714, 0.235], [x, 2.703, 0.309], 0.016, tin);
  }
  b.box(0, 2.714, 0.309, 1.845, 0.074, 0.144, 0x885426, M.Steel, 0.016);
  b.box(0, 2.677, 0.309, 1.768, 0.009, 0.103, 0xffd69a, M.Light, 0, Fx.Kitchen);
  // Valve radio, tuning wheel, antenna and station strip
  b.box(-0.786, 1.221, 0.319, 0.615, 0.334, 0.296, 0x764421, M.Wood, 0.031);
  b.box(-0.885, 1.223, 0.47, 0.343, 0.241, 0.018, 0x2a2923, M.Cloth);
  for (let i = 0; i < 21; i++) b.box(-1.04 + i * 0.0156, 1.223, 0.481, 0.005, 0.241, 0.012, 0xa57945, M.Wood);
  b.label([-0.607, 1.285, 0.47], 0.142, 0.061, 'FM|94   99   104', 0xff9a41, M.Sign, Fx.Kitchen);
  b.rod([-0.609, 1.157, 0.462], [-0.609, 1.157, 0.512], 0.057, tin, M.Steel, 24);
  b.rod([-1.023, 1.383, 0.296], [-1.261, 1.958, 0.157], 0.005, tin);
  plant(b, [0.944, 1.059, 0.282], 1.46);
  b.at([0, 0, 0]);
}
function entry(b: Mesh) {
  b.at([2.814, 0, 2.974], Math.PI);
  b.box(0, 1.244, 0, 1.361, 2.488, 0.15, ink, M.Steel, 0.013);
  b.box(0, 1.196, 0.083, 1.237, 2.392, 0.057, 0x375355, M.Enamel, 0.017);
  for (const y of [0.469, 1.736]) b.box(0, y, 0.118, 0.968, 0.69, 0.031, 0x345050, M.Steel, 0.014);
  b.label([0, 1.892, 0.142], 0.298, 0.177, '4B', linen);
  // Threaded brass viewer, dark recessed glass and a pivoting dust cover.
  b.lathe(
    [0, 1.527, 0.133],
    [0, 1.527, 0.185],
    [
      [0, 0.047],
      [0.11, 0.047],
      [0.18, 0.042],
      [0.26, 0.037],
      [0.78, 0.036],
      [0.83, 0.039],
      [0.94, 0.039],
      [1, 0.035],
      [1, 0.027],
      [0.93, 0.025],
      [0.65, 0.022],
    ],
    copper,
    M.Steel,
    36,
  );
  b.rod([0, 1.527, 0.154], [0, 1.527, 0.176], 0.024, 0x08131b, M.Enamel, 36);
  b.lathe(
    [0, 1.527, 0.174],
    [0, 1.527, 0.182],
    [
      [0, 0.023],
      [0.46, 0.019],
      [0.91, 0.009],
      [1, 0],
    ],
    0x132129,
    M.Enamel,
    36,
  );
  for (const s of [-1, 1]) b.box(s * 0.031, 1.527, 0.185, 0.008, 0.0018, 0.001, ink);
  b.rod([0.032, 1.567, 0.134], [0.032, 1.567, 0.155], 0.007, tin);
  b.rod([0.07, 1.568, 0.146], [0.07, 1.568, 0.15], 0.036, copper, M.Steel, 25);
  for (let i = 0; i < 17; i++) {
    const t = i / 16,
      x = 0.414 + 0.305 * t,
      y = 1.367 - 0.4 * t * (1 - t) * 1.24,
      z = 0.184 + 0.139 * t - 0.232 * t * t;
    const axis: Vec = [0.014, (t - 0.5) * 0.034, 0];
    const side: Vec = i % 2 ? [0.004, -0.008, 0] : [0, 0, 0.009];
    const link: Vec[] = [];
    for (let j = 0; j <= 8; j++) {
      const a = (j * Math.PI) / 4;
      link.push([
        x + axis[0] * Math.cos(a) + side[0] * Math.sin(a),
        y + axis[1] * Math.cos(a) + side[1] * Math.sin(a),
        z + side[2] * Math.sin(a),
      ]);
    }
    b.wire(link, 0.0026, 0xc0a072, M.Steel, 5);
  }
  b.box(0.473, 1.056, 0.164, 0.132, 0.24, 0.093, ink, M.Steel, 0.015);
  b.rod([0.465, 1.058, 0.253], [0.259, 1.058, 0.253], 0.024, tin);

  b.box(0, 0.019, 0.119, 1.157, 0.017, 0.02, 0xffbd66, M.Light, 0, Fx.Door);
  b.box(0, 0.008, 0.151, 1.18, 0.016, 0.077, 0xa57941, M.Steel, 0.002);
  b.box(-0.964, 1.61, 0.062, 0.371, 0.54, 0.156, 0x58584c, M.Enamel, 0.016);
  for (let i = 0; i < 5; i++)
    b.box(-1.089 + i * 0.06, 1.658, 0.15, 0.029, 0.079, 0.031, i === 4 ? copper : ink);
  b.label([-0.963, 1.473, 0.151], 0.298, 0.061, '04  /  MAINS');
  b.rod([-1, 1.861, 0.085], [-1, 3.239, 0.085], 0.022, tin);
  b.at([0, 0, 0]);
  b.box(-0.87, 1.066, 2.97, 6.237, 0.032, 0.056, wood, M.Wood, 0.005);
  b.box(1.631, 1.085, 2.723, 0.628, 2.171, 0.531, wood, M.Wood, 0.014);
  b.box(1.631, 2.184, 2.722, 0.68, 0.039, 0.57, 0x552f1e, M.Wood, 0.008);
  b.box(1.631, 0.065, 2.722, 0.65, 0.127, 0.56, 0x3e291b, M.Wood, 0.01);
  for (const k of [-1, 1]) {
    const x = 1.631 + k * 0.152;
    b.box(x, 1.139, 2.453, 0.297, 1.998, 0.054, 0x98603f, M.Wood, 0.008);
    for (const y of [0.629, 1.625]) {
      b.box(x, y, 2.425, 0.243, 0.929, 0.008, 0x794731, M.Wood);
      for (const s of [-1, 1]) b.box(x + s * 0.12, y, 2.416, 0.009, 0.931, 0.018, 0x6a4328, M.Wood);
    }
    for (let i = 0; i < 9; i++) b.box(x, 1.75 + i * 0.034, 2.413, 0.211, 0.019, 0.019, 0x613720, M.Wood);
    const handle = 1.631 + k * 0.044;
    b.rod([handle, 1.028, 2.424], [handle, 1.028, 2.374], 0.014, tin);
    b.rod([handle, 1.028, 2.394], [handle, 1.028, 2.364], 0.023, 0xd28d46, M.Steel, 16);
  }
  b.box(1.621, 2.338, 2.751, 0.554, 0.277, 0.386, teal, M.Leather, 0.041);
  for (const x of [1.459, 1.814]) b.box(x, 2.34, 2.744, 0.044, 0.281, 0.391, 0x714833, M.Leather, 0.012);
  b.label([1.62, 2.326, 2.556], 0.167, 0.087, 'V-04|RECORDS', linen, M.Print, Fx.None, [-1, 0, 0]);

  b.box(0.45, 1.96, 2.904, 1.372, 0.142, 0.197, wood, M.Wood, 0.011);
  hangingCoats(b);
  workBoots(b);
  b.box(2.675, 0.004, 2.269, 1.53, 0.008, 0.743, 0x2d231c, M.Leather, .0031);
  b.box(2.675, 0.013, 2.269, 1.5, 0.016, 0.713, 0x966b4a, M.Cloth, .006);
}
export function furnishings(b: Mesh) {
  kitchen(b);
  alcove(b);
  records(b);
  archive(b);
}
export function looseObjects(b: Mesh) {
  darkroom(b);
  entry(b);
  b.fx = Fx.Cup;
  b.lathe(
    [0, 0, 0],
    [0, 0.126, 0],
    [
      [0, 0],
      [0, 0.041],
      [0.04, 0.044],
      [0.1, 0.048],
      [0.965, 0.055],
      [0.988, 0.0544],
      [1, 0.0526],
      [1, 0.0504],
      [0.988, 0.0486],
      [0.965, 0.048],
      [0.11, 0.041],
      [0.11, 0],
    ],
    0xe4cfad,
    M.Enamel,
    56,
  );
  b.lathe(
    [0, 0.093, 0],
    [0, 0.098, 0],
    [
      [0, 0.053],
      [0, 0.055],
      [1, 0.055],
      [1, 0.053],
    ],
    teal,
    M.Enamel,
    56,
  );
  b.lathe(
    [0, 0.085, 0],
    [0, 0.0866, 0],
    [
      [0, 0.0531],
      [1, 0.0531],
    ],
    teal,
    M.Enamel,
    56,
  );
  b.curve([0.05, 0.104, 0], [0.149, 0.074, 0], [0.044, 0.023, 0], 0.009, 0xe4cfad, M.Enamel, 24);
  // The coffee rises slightly up the glaze at its edge.
  b.lathe(
    [0, 0.016, 0],
    [0, 0.018, 0],
    [
      [0, 0],
      [0, 0.009],
      [0, 0.018],
      [0, 0.027],
      [0, 0.038],
      [0.23, 0.04],
      [1, 0.042],
    ],
    0x462112,
    M.Water,
    56,
  );
  hand(b, false);
  spillMesh(b);
}
export function translucent(b: Mesh) {
  b.at([-4, 0, 0], -Math.PI / 2);
  coffeePot(b, true);
  b.at([0, 0, 0], 0);
  tungsten(b, true);
  rotorExposure(b);
  airborneDust(b);
  for (const [x, z, r] of [
    [-2.89, -2.14, 0.91],
    [-1.47, -2.562, 1.29],
    [1.35, -0.96, 1.1],
    [2.84, -1, 1.06],
    [-2.546, 2, 2],
    [3.32, 0.633, 1.022],
    [-3.29, 0.157, 1.393],
  ] as const)
    b.shadow([x, 0.018, z], r * 1.6, r * 1.5);
  cameraContact(b);
  b.fx = Fx.Cup;
  b.shadow([0, 0.001, 0], 0.189, 0.169);
  coffeeSteam(b);
  b.fx = Fx.None;
  b.plate([0, 0.0013, 0], 0.121, 0.121, 0x54311b, M.Shadow, Fx.Slip, [0, 0, 1, 1], [1, 0, 0], [0, 0, -1]);
  b.plate([0, 0.0014, 0], 0.114, 0.114, 0x432217, M.Shadow, Fx.Glow, [0, 0, 1, 1], [1, 0, 0], [0, 0, -1]);
  for (let i = -5; i < 8; i++) b.plate([i * 7, -8.7, -4.59], 3.24, 3.24, 0xff9f65, M.Halo, Fx.Street);

}

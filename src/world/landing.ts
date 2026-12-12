import { Fx, M, type Mesh } from './mesh';
import { unit, type Vec } from './space';

// Local coordinates from the outside of 4B, looking down the viewer's axis.
// The entire landing has its own draw range. It never enters room reflections.
export function landing(b: Mesh) {
  const jade = 0x306059,
    cream = 0xb8ac8a,
    dark = 0x1d2829,
    pipe = 0x64594c;
  b.at([0, 0, 0]);
  b.fx = Fx.None;
  b.box(0, -0.07, -1.5, 17, 0.14, 4, 0x645e51, M.Floor);
  b.box(0, 2.88, -1.5, 17, 0.15, 4, 0x777061, M.Wall);
  b.box(0, 1.4, -2.83, 17, 2.8, 0.14, cream, M.Wall);
  b.box(0, 0.569, -2.756, 17, 1.138, 0.018, jade, M.Wall);
  for (const z of [-2.734, -0.07]) {
    b.box(0, 0.062, z, 17, 0.124, 0.06, dark, M.Steel);
    b.box(0, 1.14, z, 17, 0.06, 0.062, pipe, M.Steel);
    for (const y of [2.4, 2.5, 2.61])
      b.rod([-8, y, z + 0.08], [8, y, z + 0.08], 0.034, y === 2.4 ? 0x702c1c : pipe, M.Steel, 8);
    for (let i = -6; i < 7; i += 1.3) b.box(i, 2.52, z + 0.11, 0.038, 0.36, 0.065, dark, M.Steel);
  }
  for (const x of [-7.93, 7.93]) {
    b.box(x, 1.4, -1.29, 0.2, 2.8, 3, cream, M.Wall);
    for (let i = 0; i < 5; i++) b.box(x * 0.984, 1.65, -2.3 + i * 0.46, 0.08, 1.37, 0.35, 0x91cfda, M.Light);
  }
  for (const x of [-5.1, -2.8, 0.45, 4.7]) {
    b.box(x, 1.166, -2.68, 1.36, 2.33, 0.16, dark, M.Steel);
    b.box(x, 1.125, -2.59, 1.19, 2.25, 0.04, 0x325251, M.Enamel);
    for (const y of [0.57, 1.62]) {
      b.box(x, y, -2.555, 1.03, 0.86, 0.036, 0x22383a, M.Steel);
      b.box(x, y, -2.54, 0.99, 0.81, 0.029, 0x345752, M.Enamel);
    }
    for (const j of [-1, 1]) b.box(x + 0.638 * j, 1.134, -2.598, 0.03, 2.27, 0.057, pipe, M.Steel);
    b.label([x, 1.814, -2.517], 0.356, 0.161, x === 0.45 ? '4C' : x === -2.8 ? '4D' : '4A', 0xddbb82);
    b.rod([x, 1.532, -2.54], [x, 1.532, -2.498], 0.028, pipe);
    b.box(x - 0.431, 1.01, -2.48, 0.112, 0.273, 0.086, dark, M.Steel);
    b.box(x - 0.351, 1.031, -2.396, 0.25, 0.033, 0.036, 0xc0ad81, M.Steel);
    b.box(x - 0.431, 1.091, -2.434, 0.064, 0.007, 0.01, 0xff3d16, M.Light);
    b.box(x, 0.01, -2.519, 1.07, 0.014, 0.15, 0xff944e, M.Light);
    b.box(x, 0.008, -2.12, 0.874, 0.012, 0.45, 0x573f2e, M.Cloth);
    b.box(x - 0.82, 1.48, -2.692, 0.18, 0.38, 0.14, pipe, M.Steel);
    for (let k = 0; k < 6; k++) b.box(x - 0.82, 1.59 - k * 0.017, -2.619, 0.117, 0.009, 0.01, dark);
    b.rod([x - 0.82, 1.57, -2.692], [x - 0.82, 2.76, -2.692], 0.015, pipe);
  }
  // Old lift, closed grille, lit floor indicator and numbered lockboxes.
  b.box(2.799, 1.23, -2.655, 1.84, 2.46, 0.24, pipe, M.Steel);
  b.box(2.799, 1.116, -2.514, 1.62, 2.23, 0.041, 0x161e20, M.Steel);
  for (let i = 0; i < 12; i++) {
    const x = 2.066 + i * 0.134;
    b.box(x, 1.12, -2.469, 0.017, 2.16, 0.045, 0x756951, M.Steel);
    if (i < 10)
      for (const y of [0.21, 1.22])
        b.rod([x, y, -2.451], [x + 0.271, y + 0.775, -2.451], 0.015, pipe, M.Steel, 5);
  }
  b.label([2.79, 2.345, -2.52], 0.69, 0.176, '04    ▲|LIFT', 0xff5626, M.Sign);
  for (let i = 0; i < 20; i++) {
    const x = -1.98 + (i % 4) * 0.305,
      y = 0.84 + Math.floor(i / 4) * 0.223;
    b.box(x, y, -2.586, 0.291, 0.211, 0.334, i % 3 === 0 ? 0x615242 : 0x565e58, M.Steel);
    b.box(x, y + 0.04, -2.412, 0.228, 0.027, 0.02, dark, M.Steel);
    b.box(x - 0.065, y - 0.045, -2.406, 0.105, 0.044, 0.024, 0xc4bba6);
    if (i % 7 === 0) b.box(x, y + 0.028, -2.374, 0.173, 0.041, 0.09, cream);
  }
  for (const x of [-3.61, 0.12, 3.8]) {
    b.box(x, 2.779, -1.42, 1.72, 0.126, 0.284, dark, M.Steel);
    for (const z of [-1.47, -1.37])
      b.rod([x - 0.8, 2.692, z], [x + 0.8, 2.692, z], 0.031, x === 3.8 ? 0xff4923 : 0xacf6ec, M.Light, 8);
    for (let i = 0; i < 5; i++) b.box(x - 0.72 + i * 0.36, 2.656, -1.42, 0.022, 0.017, 0.24, dark, M.Steel);
  }
  b.label([-1.435, 2.121, -2.522], 0.782, 0.249, '←  STAIRS|LEVEL  04', 0x66ebb6, M.Sign);
  b.label([1.54, 1.773, -2.73], 0.481, 0.688, '@CURFEW|23:00  —  06:00');
  b.box(1.52, 2.481, -2.48, 0.203, 0.144, 0.51, 0x272d2f, M.Steel);
  b.rod([1.52, 2.48, -2.24], [1.52, 2.48, -2.174], 0.061, dark);
  b.box(1.599, 2.47, -2.169, 0.015, 0.013, 0.013, 0xff2305, M.Light);
  // A chained road bike. The wheel planes lean against the mailboxes.
  const wheel = (x: number) => {
    const center: Vec = [x, 0.347, -1.94];
    b.lathe(
      [x, 0.347, -1.963],
      [x, 0.347, -1.917],
      [
        [0, 0.312],
        [0, 0.334],
        [0.28, 0.346],
        [0.8, 0.346],
        [1, 0.333],
        [1, 0.305],
        [0, 0.305],
      ],
      dark,
      M.Leather,
      32,
    );
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      b.rod(
        center,
        [x + 0.316 * Math.cos(a), 0.347 + 0.316 * Math.sin(a), -1.94],
        0.0025,
        0xbfb490,
        M.Steel,
        3,
      );
    }
    b.rod([x, 0.347, -2], [x, 0.347, -1.88], 0.035, pipe);
  };
  wheel(-2.01);
  wheel(-0.924);
  const a: Vec = [-2.01, 0.347, -1.94],
    c: Vec = [-1.549, 0.31, -1.94],
    d: Vec = [-1.74, 0.841, -1.94],
    e: Vec = [-1.051, 0.845, -1.94];
  for (const [u, v] of [
    [a, c],
    [c, d],
    [d, a],
    [d, e],
    [c, e],
    [e, [-0.924, 0.347, -1.94]],
  ] as [Vec, Vec][])
    b.rod(u, v, 0.018, 0xa4461f, M.Steel, 7);
  b.rod(d, [-1.765, 0.947, -1.94], 0.014, pipe);
  b.box(-1.765, 0.96, -1.94, 0.229, 0.05, 0.114, dark, M.Leather, 0.019);
  b.rod(e, [-1.06, 1.04, -1.94], 0.017, pipe);
  b.rod([-1.06, 1.04, -2.19], [-1.06, 1.04, -1.69], 0.022, pipe);
  b.curve([-1.05, 1, -1.72], [-0.72, 0.77, -1.78], [-0.92, 0.37, -1.94], 0.006, dark);
  for (const [x, z, r] of [
    [1.38, -1.964, 0.2],
    [1.81, -2.16, 0.14],
    [-0.47, -0.79, 0.124],
  ] as const) {
    b.box(x, r, z, r * 2.6, r * 2, r * 2, 0xa87a4b, M.Cloth);
    b.box(x, 2 * r + 0.003, z, 0.068, 0.005, r * 2, 0x775732, M.Enamel);
    b.box(x + 0.061, r, z + r + 0.005, r * 0.95, r * 0.56, 0.009, cream);
  }
  visitor(b);
}

function visitor(b: Mesh) {
  // Wet hood, scarf and a thin reflective yoke. The face is in the shadow
  // of the hood. This group is only drawn when someone is at the door.
  b.fx = Fx.Visitor;
  b.at([-0.15, 0, -1.025], 0.144);
  const coat = 0x304346,
    edge = 0x8e9b90;
  for (const k of [-1, 1]) {
    const x = k * 0.108;
    b.lathe(
      [x, 0.097, k * 0.058],
      [x, 0.87, 0],
      [
        [0, 0.067],
        [0.48, 0.088],
        [0.7, 0.105],
        [1, 0.119],
      ],
      0x262b30,
      M.Cloth,
      10,
    );
    b.box(x, 0.07, 0.044 + k * 0.058, 0.149, 0.135, 0.275, 0x211c1a, M.Leather, 0.043);
    b.lathe(
      [k * 0.17, 1.394, 0],
      [k * 0.276, 0.896, 0.12],
      [
        [0, 0],
        [0.09, 0.085],
        [0.57, 0.081],
        [0.66, 0.092],
        [0.75, 0.074],
        [1, 0.051],
      ],
      coat,
      M.Cloth,
      12,
    );
    b.rod([k * 0.193, 1.284, 0.026], [k * 0.199, 1.258, 0.033], 0.091, edge, M.Enamel);
    b.rod([k * 0.271, 0.922, 0.116], [k * 0.282, 0.821, 0.149], 0.041, 0x272421, M.Leather);
  }
  b.lathe(
    [0, 0.676, 0],
    [0, 1.459, 0],
    [
      [0, 0.214],
      [0.075, 0.218],
      [0.439, 0.168],
      [0.79, 0.193],
      [0.9, 0.215],
      [0.99, 0.127],
      [1, 0.06],
    ],
    coat,
    M.Cloth,
    18,
  );
  b.rod([0, 1.284, 0], [0, 1.318, 0], 0.204, edge, M.Enamel, 20);
  b.rod([0, 0.712, 0.218], [0, 1.379, 0.199], 0.009, 0x222020);
  b.rod([-0.216, 1.339, 0.105], [0.124, 0.854, 0.164], 0.027, 0x171b1c, M.Leather);
  b.box(0.129, 0.876, 0.175, 0.273, 0.22, 0.102, 0x452a18, M.Leather, 0.026);
  b.lathe(
    [0, 1.395, 0.031],
    [0, 1.764, 0.031],
    [
      [0, 0.179],
      [0.2, 0.161],
      [0.62, 0.147],
      [0.836, 0.131],
      [0.969, 0.076],
      [1, 0.004],
    ],
    coat,
    M.Cloth,
    24,
  );
  b.lathe(
    [0, 1.591, 0.123],
    [0, 1.591, 0.207],
    [
      [0, 0.137],
      [0.78, 0.139],
      [1, 0.128],
      [1, 0.115],
      [0.69, 0.102],
    ],
    0x171d1f,
    M.Cloth,
    24,
  );
  b.rod([0, 1.591, 0.147], [0, 1.591, 0.182], 0.119, 0x0d1113, M.Cloth, 28);
  // The lens magnifies the strip between scarf and hood. Sculpt the bridge,
  // sockets and cheeks in metres. Local UVs stay put while the head moves.
  const profile = (x: number, y: number) => {
    const dome = 1 - (x / 0.088) ** 2 - ((y - 0.002) / 0.114) ** 2;
    const oval = (cx: number, cy: number, w: number, h: number) =>
      Math.exp(-(((Math.abs(x) - cx) / w) ** 2 + ((y - cy) / h) ** 2));
    return (
      0.155 +
      0.083 * Math.sqrt(Math.max(0, dome)) +
      0.023 * oval(0, -0.018, 0.011, 0.029) +
      0.009 * oval(0.037, -0.018, 0.026, 0.014) -
      0.006 * oval(0.033, 0, 0.021, 0.011) +
      0.007 * oval(0.032, 0.016, 0.027, 0.009)
    );
  };
  const face = (x: number, y: number): Vec => [x, 1.583 + y, profile(x, y)];
  const normal = (x: number, y: number) =>
    unit([
      profile(x - 0.001, y) - profile(x + 0.001, y),
      profile(x, y - 0.001) - profile(x, y + 0.001),
      0.002,
    ]);
  for (let i = -16; i < 16; i++)
    for (let j = -9; j < 15; j++) {
      const x = i * 0.0055,
        y = j * 0.0065,
        r = x + 0.0055,
        t = y + 0.0065;
      b.quad(
        face(x, y),
        face(r, y),
        face(r, t),
        face(x, t),
        0xb87858,
        M.Skin,
        b.fx,
        [x, y, r, t],
        [normal(x, y), normal(r, y), normal(r, t), normal(x, t)],
      );
    }
  for (const k of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const x = k * (0.045 + i * 0.006);
      b.wire(
        [
          [k * 0.024, 1.659, 0.219],
          [x, 1.636, 0.237 - i * 0.003],
          [x + 0.013 * k, 1.608, 0.226 - i * 0.002],
          [x + 0.009 * k, 1.57 + i * 0.009, 0.222 - i * 0.004],
        ],
        0.0048 - i * 0.0005,
        i % 2 ? 0x351e1b : 0x231917,
        M.Cloth,
        6,
      );
    }
    const end: Vec = [k * 0.132, 1.292 + k * 0.024, 0.165];
    b.wire([[k * 0.113, 1.533, 0.189], [k * 0.127, 1.429, 0.178], end], 0.0042, 0x151514, M.Cloth, 6);
    b.rod(end, [end[0], end[1] - 0.027, 0.16], 0.007, 0x99805b, M.Steel, 7);
  }
  b.rod([0, 1.159, 0.207], [0, 1.224, 0.207], 0.006, 0xa59275, M.Steel, 7);
  b.box(0.126, 0.927, 0.23, 0.248, 0.085, 0.014, 0x5d3925, M.Leather, 0.006);
  b.box(0.126, 0.885, 0.241, 0.043, 0.039, 0.013, 0x976541, M.Steel);
  b.box(0.126, 0.886, 0.249, 0.028, 0.022, 0.006, 0x302721, M.Leather);
  b.lathe(
    [0, 1.404, 0.086],
    [0, 1.554, 0.086],
    [
      [0, 0.128],
      [0.44, 0.162],
      [0.62, 0.159],
      [0.91, 0.145],
      [1, 0.139],
    ],
    0x2a2523,
    M.Cloth,
    20,
  );
  b.fx = Fx.None;
  b.at([0, 0, 0]);
}

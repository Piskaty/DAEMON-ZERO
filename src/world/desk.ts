import { type Vec, deskAngle, origin, speakerJack } from './space';
import { Mesh, M, Fx } from './mesh';
const iron = 0x323839,
  black = 0x171d20,
  cream = 0xccc1a1,
  brass = 0xc38a49;
const up: Vec = [0, 0, -1],
  right: Vec = [1, 0, 0];

function crt(b: Mesh) {
  b.box(0, 0.824, -0.16, 0.47, 0.054, 0.4, iron, M.Enamel, 0.02);
  b.rod([0, 0.824, -0.16], [0, 0.91, -0.16], 0.148, 0x928775, M.Enamel, 24);
  b.box(0, 1.15, -0.311, 0.663, 0.493, 0.422, 0x958d77, M.Enamel, 0.063);
  b.box(0, 1.144, -0.129, 0.788, 0.597, 0.222, cream, M.Enamel, 0.032);
  b.box(0, 1.144, -0.025, 0.782, 0.588, 0.043, iron, M.Enamel, 0.019);
  b.box(0, 1.144, -0.012, 0.784, 0.585, 0.05, cream, M.Enamel, 0.018);
  b.box(0, 1.165, 0.013, 0.712, 0.475, 0.034, 0x867c66, M.Enamel, 0.016);
  b.box(0, 1.165, 0.024, 0.691, 0.456, 0.027, black, M.Enamel, 0.013);
  // Subdivided active phosphor follows the bow of the tube.
  for (let i = 0; i < 32; i++)
    for (let j = 0; j < 20; j++) {
      const p = (u: number, v: number): Vec => [
        (u / 32 - 0.5) * 0.665,
        1.165 + (v / 20 - 0.5) * 0.432,
        0.041 + 0.015 * (1 - 4 * (u / 32 - 0.5) ** 2) * (1 - 4 * (v / 20 - 0.5) ** 2),
      ];
      b.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), 0xffffff, M.Tube, Fx.Computer, [
        i / 32,
        j / 20,
        (i + 1) / 32,
        (j + 1) / 20,
      ]);
    }
  for (let i = 0; i < 19; i++) {
    b.box((i - 9) * 0.026, 1.443, -0.131, 0.013, 0.002, 0.112, iron);
    for (const s of [-1, 1]) b.box(s * 0.394, 1.32 - i * 0.017, -0.134, 0.003, 0.008, 0.123, iron);
  }
  b.label([-0.259, 0.889, 0.016], 0.148, 0.033, 'VALTEC|MULTISYNC  •  28', 0xd1c396);
  for (const x of [0.195, 0.236, 0.319]) {
    b.rod([x, 0.887, 0.011], [x, 0.887, 0.024], 0.016, iron, M.Enamel, 20);
    b.rod([x, 0.887, 0.024], [x, 0.887, 0.027], 0.012, 0x978f76);
    b.box(x, 0.895, 0.028, 0.002, 0.006, 0.003, black);
  }
  for (let i = 0; i < 15; i++) b.box(0.077 + i * 0.0057, 0.889, 0.0129, 0.0023, 0.026, 0.002, iron);
  for (const s of [-1, 1]) {
    for (const y of [0.889, 1.416]) {
      b.rod([s * 0.36, y, 0.012], [s * 0.36, y, 0.014], 0.006, iron, M.Steel, 10);
      b.box(s * 0.36, y, 0.014, 0.006, 0.001, 0.001, 0xb7af97);
    }
    b.box(s * 0.349, 1.163, 0.03, 0.004, 0.444, 0.009, black, M.Enamel, 0.001);
  }
  for (const x of [0.195, 0.236]) {
    for (let i = -3; i <= 3; i++) {
      const angle = i * 0.43;
      b.rod(
        [x + 0.019 * Math.sin(angle), 0.887 + 0.019 * Math.cos(angle), 0.013],
        [x + 0.023 * Math.sin(angle), 0.887 + 0.023 * Math.cos(angle), 0.013],
        0.0007,
        iron,
        M.Enamel,
        4,
      );
    }
  }
  b.box(0.28, 0.886, 0.015, 0.017, 0.007, 0.004, 0x69ffbd, M.Light, 0, Fx.Computer);
  b.box(0.021, 0.894, 0.018, 0.156, 0.064, 0.006, 0xd7b469);
  b.label([0.021, 0.894, 0.022], 0.151, 0.06, 'K. VALE|VANGUARD / 04', 0xffdc92);
}

function keyboard(b: Mesh) {
  b.box(0, 0.817, 0.333, 0.612, 0.04, 0.214, 0xb7af97, M.Enamel, 0.012);
  b.box(0, 0.834, 0.333, 0.587, 0.019, 0.193, iron, M.Enamel, 0.008);
  const rows = [
    '~1234567890-=←789',
    ' QWERTYUIOP[] 456',
    " ASDFGHJKL;'  123",
    ' ZXCVBNM,./ ↑  0 ',
    '     ⎵     ←↓→   ',
  ];
  for (const [j, row] of rows.entries()) {
    for (let i = 0; i < row.length; i++) {
      const key = row[i]!;
      if (key === ' ' && i > 1 && i < 10) continue;
      const w = key === '⎵' ? 0.237 : 0.031,
        x = (i - 8) * 0.034,
        z = 0.259 + j * 0.036,
        y = 0.85 + (4 - j) * 0.002;
      const c =
        (i === 0 && j === 0) || (i === 13 && j === 2)
          ? 0xcd6138
          : i > 13 || key === ' '
            ? 0x676f6b
            : 0xe1dbc5;
      b.box(x, y, z, w, 0.017, 0.032, c, M.Enamel);
      // The angled shoulders catch light from the phosphor and the lamp.
      const corners = (t: number): Vec[] =>
        [
          [-1, -1],
          [-1, 1],
          [1, 1],
          [1, -1],
        ].map(
          ([u, v]) =>
            [x + u! * (w * 0.5 - 0.003 * t), y + 0.008 + 0.004 * t, z + v! * (0.016 - 0.0026 * t)] as Vec,
        );
      const rim = corners(0),
        cap = corners(1);
      for (let k = 0; k < 4; k++) {
        const l = (k + 1) % 4;
        b.quad(rim[k]!, cap[k]!, cap[l]!, rim[l]!, c, M.Enamel);
      }
      b.quad(cap[0]!, cap[1]!, cap[2]!, cap[3]!, c, M.Enamel);
      if (key !== ' ' && key !== '⎵')
        b.label([x, y + 0.0122, z], 0.021, 0.02, key, 0xf2e5bf, M.Keys, Fx.None, right, up);
    }
  }
  b.box(0.467, 0.805, 0.29, 0.26, 0.009, 0.32, iron, M.Leather, 0.004);
  b.box(0.441, 0.831, 0.312, 0.08, 0.048, 0.131, cream, M.Enamel, 0.022);
  b.box(0.441, 0.855, 0.284, 0.008, 0.01, 0.024, iron, M.Enamel, 0.004);
  b.curve([0.441, 0.837, 0.25], [0.5, 0.89, -0.113], [0.37, 0.82, -0.19], 0.003, iron);
  b.curve([-0.18, 0.827, 0.226], [-0.44, 0.823, 0.16], [-0.42, 0.817, -0.29], 0.005, black);
}

function readingLight(b: Mesh) {
  const green = 0x406459;
  b.lathe(
    [-0.902, 0.801, -0.018],
    [-0.902, 0.863, -0.018],
    [
      [0, 0.106],
      [0.17, 0.109],
      [0.35, 0.105],
      [0.57, 0.087],
      [0.68, 0.041],
      [1, 0.033],
      [1, 0],
    ],
    green,
    M.Enamel,
    24,
  );
  for (const z of [-0.018, 0.011]) {
    b.wire(
      [
        [-0.901, 0.848, z],
        [-1.03, 1.225, z],
        [-0.806, 1.577, z],
        [-0.67, 1.572, 0.165 + z],
      ],
      0.014,
      green,
    );
    for (const [x, y] of [
      [-0.901, 0.87],
      [-1.03, 1.225],
      [-0.806, 1.577],
    ] as const)
      b.rod([x, y, z - 0.015], [x, y, z + 0.016], 0.024, brass);
  }
  // The balance spring sits off-axis, spanning the two elbows. A small
  // crank at either end holds it clear of the pressed steel struts.
  for (const [x, y, dx, dy] of [
    [-0.901, 0.87, 0.047, 0.061],
    [-1.03, 1.225, 0.07, 0.0],
    [-0.806, 1.577, 0.04, -0.045],
  ] as const) {
    b.rod([x, y, 0.028], [x + dx, y + dy, 0.028], 0.0067, green, M.Enamel, 7);
    b.rod([x + dx, y + dy, 0.019], [x + dx, y + dy, 0.036], 0.008, brass, M.Steel, 7);
    b.lathe(
      [x, y, 0.023],
      [x, y, 0.037],
      [
        [0, 0.021],
        [0.48, 0.021],
        [0.5, 0.012],
        [0.94, 0.011],
        [1, 0.009],
        [1, 0],
      ],
      iron,
      M.Steel,
      11,
    );
    b.box(x, y, 0.037, 0.014, 0.0021, 0.001, brass);
  }
  const spring: Vec[] = [
    [-0.854, 0.931, 0.031],
    [-0.868, 0.97, 0.031],
  ];
  for (let i = 0; i <= 80; i++) {
    const t = i / 80;
    const r = 0.0072 * Math.cos(i * 0.5 * Math.PI);
    spring.push([
      -0.868 - 0.082 * t + r,
      0.975 + 0.215 * t + r * 0.377,
      0.032 + 0.0072 * Math.sin(i * 0.5 * Math.PI),
    ]);
  }
  spring.push([-0.96, 1.225, 0.031]);
  b.wire(spring, 0.0013, 0x94897c, M.Steel, 4);
  b.rod([-0.96, 1.225, 0.032], [-0.766, 1.532, 0.032], 0.0024, brass, M.Steel, 6);
  // Everything on the head shares the same tilted axis, from the rolled
  // lip of the reflector to the vent slots in the lamp holder.
  const axis = (h: number): Vec => [-0.62 - 0.25 * h, 1.415 + 0.92 * h, 0.237 - 0.306 * h];
  b.curve([-0.907, 0.832, -0.058], [-1.23, 1.46, -0.08], [-0.721, 1.552, 0.155], 0.005, black);
  b.lathe(
    axis(0.155),
    axis(0.237),
    [
      [0, 0.053],
      [0.09, 0.054],
      [0.14, 0.046],
      [0.79, 0.046],
      [0.89, 0.043],
      [0.96, 0.034],
      [1, 0.026],
      [1, 0],
    ],
    green,
    M.Enamel,
    24,
  );
  b.lathe(
    axis(0.228),
    axis(0.26),
    [
      [0, 0.024],
      [0.77, 0.023],
      [1, 0.02],
      [1, 0],
    ],
    iron,
    M.Steel,
    20,
  );
  for (let i = 0; i < 16; i++) {
    const a = (2 * Math.PI * i) / 16;
    const x = Math.sin(a),
      z = Math.cos(a);
    const [X, Y, Z] = axis(0.191);
    b.plate(
      [X + 0.047 * x, Y + 0.013 * x + 0.015 * z, Z + 0.047 * z],
      0.006,
      0.032,
      black,
      M.Enamel,
      b.fx,
      undefined,
      [z, 0.27 * z - 0.332 * x, -x],
      [-0.25, 0.92, -0.306],
    );
  }
  b.lathe(
    axis(0),
    axis(0.173),
    [
      [0, 0.169],
      [0.04, 0.17],
      [0.12, 0.167],
      [0.31, 0.157],
      [0.52, 0.137],
      [0.71, 0.113],
      [0.83, 0.089],
      [0.91, 0.063],
      [1, 0.051],
      [1, 0],
    ],
    green,
    M.Enamel,
    36,
  );
  // Open annuli let a player look up inside the shade.
  b.lathe(
    axis(-0.003),
    axis(0.012),
    [
      [0.85, 0.17],
      [0.55, 0.174],
      [0.14, 0.173],
      [0, 0.169],
      [0.28, 0.164],
    ],
    brass,
    M.Steel,
    36,
  );
  b.lathe(
    axis(-0.001),
    axis(0.14),
    [
      [0, 0.166],
      [0.31, 0.157],
      [0.65, 0.125],
      [0.93, 0.082],
      [1, 0.045],
      [1, 0],
    ],
    0xf6c783,
    M.Light,
    36,
    Fx.Lamp,
  );
  b.lathe(
    axis(-0.033),
    axis(0.117),
    [
      [0, 0.002],
      [0.04, 0.024],
      [0.13, 0.039],
      [0.25, 0.047],
      [0.39, 0.049],
      [0.57, 0.042],
      [0.78, 0.026],
      [1, 0.025],
    ],
    0xffe6ad,
    M.Light,
    24,
    Fx.Lamp,
  );
  b.box(-0.9, 0.868, 0.048, 0.028, 0.02, 0.031, 0xbd6c35, M.Enamel, 0.005, Fx.Lever);
}

function taskChair(b: Mesh) {
  b.fx = Fx.ChairBase;
  const fabric = 0x4b4941;
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 0.4,
      x = 0.29 * Math.sin(a),
      z = 0.915 + 0.29 * Math.cos(a);
    b.rod([0, 0.164, 0.915], [x, 0.085, z], 0.02, iron);
    b.rod([x - 0.025, 0.052, z], [x + 0.025, 0.052, z], 0.051, black, M.Leather);
    b.rod([x - 0.027, 0.052, z], [x + 0.027, 0.052, z], 0.022, iron);
  }
  b.rod([0, 0.122, 0.915], [0, 0.425, 0.915], 0.041, iron);
  b.rod([0, 0.26, 0.915], [0, 0.45, 0.915], 0.026, cream);
  b.fx = Fx.Chair;
  b.box(0, 0.462, 0.923, 0.534, 0.099, 0.498, fabric, M.Cloth, 0.044);
  b.box(0, 0.417, 0.916, 0.498, 0.054, 0.48, black, M.Enamel, 0.024);
  for (const s of [-1, 1]) {
    b.wire(
      [
        [s * 0.189, 0.391, 0.93],
        [s * 0.27, 0.469, 0.93],
        [s * 0.27, 0.641, 0.93],
      ],
      0.019,
      iron,
    );
    b.box(s * 0.27, 0.645, 0.934, 0.063, 0.045, 0.346, iron, M.Leather, 0.021);
    b.wire(
      [
        [s * 0.154, 0.425, 1.05],
        [s * 0.154, 0.464, 1.197],
        [s * 0.154, 0.891, 1.239],
      ],
      0.018,
      iron,
    );
  }
  for (const s of [-1, 1]) {
    b.rod([s * 0.186, 0.518, 1.192], [s * 0.193, 1.027, 1.202], 0.018, 0x464c47, M.Steel);
    b.rod([s * 0.193, 0.571, 1.198], [s * 0.193, 0.571, 1.235], 0.024, iron, M.Steel, 14);
    b.rod([s * 0.193, 0.571, 1.235], [s * 0.193, 0.571, 1.239], 0.011, brass, M.Steel, 8);
  }
  b.box(0, 0.823, 1.172, 0.505, 0.551, 0.11, iron, M.Enamel, 0.048);
  b.box(0, 0.829, 1.128, 0.48, 0.518, 0.096, fabric, M.Cloth, 0.043);
  for (let i = 0; i < 8; i++) b.box(0, 0.739 + i * 0.032, 1.229, 0.234, 0.008, 0.004, black);
  // A welt binding around the cushion follows its rounded front corners.
  const piping: Vec[] = [];
  for (let i = 0; i <= 32; i++) {
    const a = (i * Math.PI) / 16;
    const edge = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.23);
    piping.push([0.266 * edge(Math.sin(a)), 0.473, 0.923 + 0.249 * edge(Math.cos(a))]);
  }
  b.wire(piping, 0.0037, 0x887554, M.Leather, 5);
  // Headphones loop over the side of the backrest.
  b.curve([-0.312, 0.888, 1.127], [-0.246, 1.34, 1.143], [-0.141, 0.963, 1.253], 0.023, black, M.Leather, 24);
  for (const x of [-0.303, -0.147]) {
    const z = x < -0.2 ? 1.128 : 1.248;
    b.lathe(
      [x - 0.038, 0.91, z],
      [x + 0.043, 0.91, z],
      [
        [0, 0.051],
        [0.11, 0.073],
        [0.3, 0.081],
        [0.42, 0.081],
        [0.46, 0.076],
        [0.5, 0.081],
        [0.72, 0.086],
        [0.91, 0.081],
        [1, 0.07],
        [1, 0.035],
        [0.52, 0.032],
      ],
      black,
      M.Leather,
      20,
    );
    b.rod([x - 0.039, 0.91, z], [x + 0.027, 0.91, z], 0.056, brass, M.Steel, 20);
  }
  b.curve([-0.303, 0.89, 1.128], [-0.517, 0.102, 1.43], [-0.57, 0.14, 0.21], 0.003, black);
  b.fx = Fx.None;
}

export function speakerReturn(b: Mesh) {
  const [x, y, z] = speakerJack;
  const axis = (offset: number): Vec => [x + offset, y, z];
  // Inset side plate, hex nut, insulating collar and the empty socket.
  b.box(1.013, y, z, 0.003, 0.044, 0.058, iron, M.Enamel, 0.001);
  for (const dz of [-0.021, 0.021]) b.rod([1.012, y, z + dz], [1.01, y, z + dz], 0.002, brass, M.Steel, 8);
  b.rod(axis(0.006), axis(0.003), 0.011, brass, M.Steel, 6);
  b.rod(axis(0.003), axis(0), 0.008, black, M.Leather, 16);
  b.lathe(
    axis(0.003),
    axis(-0.0005),
    [
      [0, 0.007],
      [1, 0.007],
      [1, 0.004],
      [0, 0.004],
    ],
    brass,
    M.Steel,
    16,
  );
  b.fx = Fx.Plug;
  b.rod(axis(0.013), axis(0), 0.003, 0xe5bd77, M.Steel, 12);
  b.rod(axis(0.009), axis(0.008), 0.0031, black, M.Leather, 12);
  b.lathe(
    axis(0),
    axis(-0.034),
    [
      [0, 0.006],
      [0.06, 0.009],
      [0.62, 0.009],
      [0.69, 0.006],
      [1, 0.0045],
      [1, 0],
    ],
    black,
    M.Leather,
    16,
  );
  b.rod(axis(-0.003), axis(-0.016), 0.0091, 0xb85428, M.Enamel, 16);
  for (let i = 0; i < 3; i++)
    b.rod(axis(-0.024 - i * 0.003), axis(-0.025 - i * 0.003), 0.0065 - i * 0.0004, iron, M.Leather, 12);

  // A slack loop settles onto the desktop and returns behind the cabinet.
  // Keep the first ring in the boot and the last in the tower's side jack.
  b.fx = Fx.Lead;
  b.wire(
    [
      axis(-0.033),
      [0.963, 0.85, 0.026],
      [0.952, 0.847, 0.025],
      [0.942, 0.838, 0.022],
      [0.935, 0.825, 0.017],
      [0.931, 0.814, 0.009],
      [0.929, 0.807, -0.002],
      [0.929, 0.804, -0.018],
      [0.931, 0.804, -0.04],
      [0.936, 0.804, -0.074],
      [0.946, 0.804, -0.11],
      [0.966, 0.804, -0.149],
      [0.993, 0.804, -0.18],
      [1.027, 0.804, -0.205],
      [1.065, 0.804, -0.22],
      [1.101, 0.805, -0.227],
      [1.126, 0.812, -0.229],
      [1.142, 0.826, -0.23],
      [1.153, 0.839, -0.23],
      [1.164, 0.844, -0.23],
      [1.177, 0.844, -0.23],
    ],
    0.0036,
    black,
    M.Leather,
    8,
  );
  b.fx = Fx.None;
  b.rod([1.176, 0.844, -0.23], [1.199, 0.844, -0.23], 0.008, black, M.Leather, 12);
  b.rod([1.194, 0.844, -0.23], [1.199, 0.844, -0.23], 0.011, brass, M.Steel, 12);
}

export function workstation(b: Mesh) {
  b.at(origin, deskAngle);
  b.box(0.12, 0.76, 0.019, 2.54, 0.08, 0.962, 0x906441, M.Wood, 0.009);
  // A thin dark glue line, broken by the metal corners and screw heads.
  b.box(0.12, 0.737, 0.5, 2.503, 0.002, 0.001, 0x452a17, M.Wood);
  for (const x of [-1.104, 1.344]) {
    b.box(x, 0.755, 0.502, 0.057, 0.056, 0.005, 0x796343, M.Steel);
    for (const y of [0.741, 0.768]) {
      b.rod([x, y, 0.504], [x, y, 0.508], 0.006, 0xd4ac74, M.Steel, 8);
      b.box(x, y, 0.508, 0.008, 0.0015, 0.0007, black);
    }
  }
  b.box(0.12, 0.706, -0.231, 2.51, 0.082, 0.304, iron, M.Steel, 0.012);
  for (const x of [-1.04, 1.25])
    for (const z of [-0.34, 0.392]) {
      b.box(x, 0.36, z, 0.072, 0.72, 0.071, iron, M.Steel, 0.006);
      b.box(x, 0.029, z, 0.084, 0.057, 0.089, black);
    }
  b.box(0.974, 0.38, 0.014, 0.47, 0.63, 0.784, 0x4c5752, M.Enamel, 0.014);
  for (let i = 0; i < 3; i++) {
    const y = 0.583 - i * 0.201;
    b.box(0.979, y, 0.413, 0.45, 0.187, 0.041, 0x786146, M.Wood, 0.01, i === 2 ? Fx.Drawer : Fx.None);
    // Worn rolled handles and brass escutcheons follow the moving drawer.
    const move = i === 2 ? Fx.Drawer : Fx.None;
    b.box(0.979, y + 0.032, 0.436, 0.184, 0.043, 0.006, 0x50321d, M.Steel, 0, move);
    for (const x of [0.903, 1.055]) {
      b.rod([x, y + 0.032, 0.436], [x, y + 0.032, 0.444], 0.015, brass, M.Steel, 10, move);
      b.rod([x, y + 0.032, 0.444], [x, y + 0.032, 0.473], 0.009, iron, M.Steel, 8, move);
    }
    b.rod([0.893, y + 0.032, 0.473], [1.065, y + 0.032, 0.473], 0.012, 0xab7747, M.Steel, 12, move);
  }
  b.box(0.979, 0.146, 0.204, 0.418, 0.061, 0.392, 0x604e36, M.Wood, 0, Fx.Drawer);
  b.box(0.98, 0.173, 0.227, 0.232, 0.003, 0.198, cream, M.Cloth, 0, Fx.Drawer);
  b.plate([0.98, 0.176, 0.227], 0.217, 0.166, 0xffffff, M.Board, Fx.Drawer, [0, 1, 0.25, 0.75], right, up);
  for (const x of [0.779, 1.18]) b.box(x, 0.217, 0.207, 0.019, 0.113, 0.39, 0x604e36, M.Wood, 0, Fx.Drawer);
  for (let i = 0; i < 6; i++)
    b.curve(
      [-0.3 + i * 0.14, 0.807, -0.422],
      [-0.76 + i * 0.25, -0.155, -0.7],
      [0.53, 0.145, -0.232],
      0.007,
      i === 3 ? 0xaa5537 : iron,
    );
  b.box(0.54, 0.249, -0.241, 0.258, 0.495, 0.398, iron, M.Enamel, 0.011);
  b.box(0.54, 0.404, -0.037, 0.192, 0.036, 0.014, black);
  for (let i = 0; i < 9; i++) b.box(0.54, 0.09 + i * 0.017, -0.039, 0.176, 0.009, 0.009, black);
  b.box(0.459, 0.329, -0.039, 0.025, 0.01, 0.008, 0xffbc41, M.Light, 0, Fx.Backup);
  crt(b);
  keyboard(b);
  readingLight(b);
  // The cut-down biscuit tin holds grease pencils and a steel ruler.
  b.lathe(
    [-0.684, 0.801, -0.113],
    [-0.684, 0.928, -0.113],
    [
      [0, 0.049],
      [0.04, 0.05],
      [0.06, 0.049],
      [0.94, 0.049],
      [0.95, 0.052],
      [1, 0.052],
      [1, 0.047],
      [0.83, 0.046],
      [0.83, 0],
    ],
    0x945032,
    M.Enamel,
    22,
  );
  for (const y of [0.816, 0.91, 0.918])
    b.rod([-0.684, y, -0.113], [-0.684, y + 0.002, -0.113], 0.05, brass, M.Steel, 20);
  for (let i = 0; i < 7; i++) {
    const dx = Math.cos(i * 2.39),
      dz = Math.sin(i * 2.39),
      h = 0.969 + 0.049 * (1 + Math.sin(i * 3.43));
    const a: Vec = [-0.684 + dx * 0.016, 0.899, -0.113 + dz * 0.016];
    const c: Vec = [-0.684 + dx * 0.064, h, -0.113 + dz * 0.061];
    b.rod(a, c, 0.0058, [0xe6b047, 0x4c755d, cream, 0xbb4025][i % 4]!, M.Wood, 6);
    b.lathe(
      c,
      [c[0] + 0.004 * dx, c[1] + 0.014, c[2] + 0.004 * dz],
      [
        [0, 0.0058],
        [1, 0.0011],
      ],
      cream,
      M.Wood,
      6,
    );
  }
  b.box(-0.693, 0.99, -0.119, 0.031, 0.173, 0.003, 0xa9a089, M.Steel);
  for (let i = 0; i < 16; i++)
    b.box(-0.704, 0.944 + 0.008 * i, -0.117, i % 4 ? 0.005 : 0.009, 0.0013, 0.001, iron);
  // A field notebook left open at the edge of the pad.
  b.box(0.842, 0.802, 0.371, 0.342, 0.004, 0.178, 0x294540, M.Leather, 0.001);
  for (const side of [-1, 1]) {
    const x = 0.842 + side * 0.083;
    b.box(x, 0.809, 0.371, 0.16, 0.011, 0.167, cream, M.Cloth, 0.003);
    for (let j = 0; j < 12; j++) {
      const w = j === 0 ? 0.12 : 0.026 + 0.094 * Math.abs(Math.sin(j * 3.93 + side));
      b.box(
        x - 0.062 + w * 0.5,
        0.815,
        0.306 + j * 0.011,
        w,
        0.0007,
        0.0019,
        j === 0 ? 0xa64a32 : 0x695e4a,
        M.Cloth,
      );
    }
  }
  for (let i = 0; i < 11; i++)
    b.rod([0.831, 0.815, 0.298 + i * 0.014], [0.853, 0.815, 0.298 + i * 0.014], 0.0018, iron, M.Steel, 5);
  b.rod([0.737, 0.818, 0.439], [0.815, 0.818, 0.329], 0.0042, 0xdf7935, M.Wood, 6);
  // Portrait telemetry display and the right speaker
  b.box(0.747, 0.821, -0.14, 0.287, 0.04, 0.221, iron, M.Enamel, 0.015);
  b.box(0.747, 1, -0.162, 0.052, 0.349, 0.04, iron);
  b.box(0.744, 1.204, -0.108, 0.456, 0.565, 0.111, iron, M.Enamel, 0.024);
  b.plate([0.744, 1.204, -0.051], 0.413, 0.51, 0xffffff, M.Graph, Fx.Computer);
  for (const x of [-0.482, 1.085]) {
    b.box(x, 0.94, -0.007, 0.143, 0.278, 0.175, 0x553321, M.Wood, 0.012);
    b.box(x, 0.822, 0.081, 0.084, 0.016, 0.003, brass, M.Steel, 0.001);
    b.label([x, 0.822, 0.083], 0.078, 0.013, 'VALTEC   •   04', 0xffefbd);
    for (const y of [0.901, 1.016]) {
      // Rolled rubber surrounds, recessed cones and brass retainer rings.
      const r = y < 1 ? 0.06 : 0.036;
      b.lathe(
        [x, y, 0.078],
        [x, y, 0.099],
        [
          [0, r],
          [0.72, r],
          [0.93, r * 0.9],
          [0.73, r * 0.79],
          [0.14, r * 0.39],
          [0.57, r * 0.29],
          [0.71, 0],
        ],
        0x262625,
        M.Leather,
        24,
      );
      b.lathe(
        [x, y, 0.091],
        [x, y, 0.096],
        [
          [0, r * 1.04],
          [1, r],
          [1, r * 0.97],
        ],
        0xb88849,
        M.Steel,
        24,
      );
      for (const k of [-1, 1])
        for (const j of [-1, 1])
          b.rod(
            [x + k * r * 0.84, y + j * r * 0.84, 0.079],
            [x + k * r * 0.84, y + j * r * 0.84, 0.083],
            0.0028,
            brass,
            M.Steel,
            6,
          );
    }
  }
  speakerReturn(b);
  b.box(1.279, 1.053, -0.081, 0.162, 0.502, 0.503, cream, M.Enamel, 0.012);
  for (let i = 0; i < 16; i++) b.box(1.277, 0.839 + i * 0.011, 0.171, 0.118, 0.004, 0.004, iron);
  b.box(1.28, 1.213, 0.173, 0.129, 0.024, 0.012, iron);
  b.label([1.267, 1.265, 0.171], 0.107, 0.023, 'K-74|ARCHIVE', cream);
  b.box(1.28, 1.166, 0.17, 0.13, 0.017, 0.007, 0x998e75, M.Enamel, 0.002);
  b.box(1.321, 1.167, 0.176, 0.032, 0.011, 0.008, cream, M.Enamel, 0.002);
  b.rod([1.249, 1.084, 0.166], [1.249, 1.084, 0.181], 0.019, iron, M.Enamel, 20);
  b.rod([1.249, 1.084, 0.181], [1.249, 1.084, 0.184], 0.014, cream, M.Enamel, 20);
  b.box(1.31, 1.137, 0.173, 0.016, 0.009, 0.008, 0x71ffd0, M.Light, 0, Fx.Watch);
  // A transit token, a stack of floppies and a bus transfer under the display.
  for (let i = 0; i < 3; i++) {
    const y = 0.806 + i * 0.011;
    b.box(0.694, y, 0.172, 0.12, 0.011, 0.13, i === 2 ? 0xa74d2f : iron, M.Enamel, 0.003);
    b.box(0.697, y + 0.0062, 0.141, 0.064, 0.002, 0.048, black);
    b.box(0.693, y + 0.006, 0.199, 0.093, 0.003, 0.054, cream);
  }
  b.label([0.693, 0.836, 0.198], 0.087, 0.049, 'LOCAL|BACKUP', 0xffffff, M.Print, Fx.None, right, up);
  for (let i = 0; i < 4; i++)
    b.rod(
      [0.811 + i * 0.018, 0.801, 0.183 + i * 0.029],
      [0.811 + i * 0.018, 0.805, 0.183 + i * 0.029],
      0.017,
      brass,
      M.Steel,
      16,
    );
  b.label(
    [-0.398, 0.801, 0.414],
    0.123,
    0.059,
    'EAST|SINGLE    RIDE',
    cream,
    M.Print,
    Fx.None,
    [0.966, 0, 0.259],
    [0.259, 0, -0.966],
  );
  b.box(-0.15, 0.907, 0.042, 0.076, 0.059, 0.002, 0xd3be7a, M.Cloth);
  for (let i = 0; i < 4; i++)
    b.box(-0.148, 0.917 - 0.008 * i, 0.044, 0.043 + (i % 2) * 0.012, 0.002, 0.001, 0x51382b);
  b.box(-0.15, 0.936, 0.044, 0.048, 0.011, 0.002, 0xecddb1, M.Cloth);
  // Handset on desk
  b.box(-0.553, 0.814, 0.349, 0.109, 0.029, 0.193, black, M.Enamel, 0.013, Fx.Phone);
  b.label([-0.553, 0.829, 0.347], 0.093, 0.146, 'CALL|4B   •   LINE', 0x6aeee1, M.Sign, Fx.Signal, right, up);
  for (let i = 0; i < 6; i++) b.box(-0.57 + i * 0.007, 0.83, 0.264, 0.003, 0.002, 0.005, cream);
  for (let i = 0; i < 4; i++)
    b.box(-0.921, 0.809 + i * 0.019, 0.297, 0.233, 0.018, 0.274, i === 3 ? 0x5d4531 : cream, M.Cloth, 0.004);
  // Coaster in the real mug landing zone. The scattered paperwork sits
  // clear of the handset, and of the drawer when open.
  b.lathe(
    [-0.728, 0.8, 0.135],
    [-0.728, 0.803, 0.135],
    [
      [0, 0.068],
      [0.28, 0.072],
      [0.72, 0.072],
      [1, 0.069],
      [1, 0],
    ],
    0x53361f,
    M.Leather,
    24,
  );
  b.lathe(
    [-0.728, 0.8, 0.135],
    [-0.728, 0.809, 0.135],
    [
      [0, 0.071],
      [0.68, 0.073],
      [1, 0.071],
      [1, 0.067],
      [0.33, 0.066],
    ],
    0xa97739,
    M.Steel,
    32,
  );
  // Untrimmed page blocks, headbands and a red ribbon bookmark.
  for (let i = 0; i < 4; i++) {
    const y = 0.809 + 0.019 * i;
    b.box(-1.034, y, 0.297, 0.009, 0.019, 0.274, i % 2 ? 0x643a28 : 0x3c4742, M.Leather);
    b.box(-0.919, y - 0.008, 0.297, 0.228, 0.0021, 0.276, i % 2 ? 0x513827 : iron, M.Leather);
    for (let j = 0; j < 4; j++)
      b.plate([-0.92, y - 0.005 + j * 0.003, 0.4342], 0.218, 0.0006, 0x9c7951, M.Cloth);
  }
  b.quad(
    [-0.897, 0.84, 0.432],
    [-0.883, 0.84, 0.432],
    [-0.876, 0.839, 0.447],
    [-0.89, 0.839, 0.447],
    0x863129,
    M.Cloth,
  );
  b.quad(
    [-0.89, 0.839, 0.447],
    [-0.876, 0.839, 0.447],
    [-0.878, 0.806, 0.451],
    [-0.892, 0.809, 0.451],
    0x863129,
    M.Cloth,
  );
  b.label([-0.921, 0.877, 0.297], 0.19, 0.157, '@MERIDIAN|FIELD NOTES', cream, M.Print, Fx.None, right, up);
  b.rod([-0.94, 0.883, 0.203], [-0.791, 0.884, 0.276], 0.006, black);
  b.box(-0.022, 0.008, 0.978, 2.04, 0.016, 1.84, 0x693832, M.Cloth);
  for (let j = 0; j < 4; j++)
    for (const s of [-1, 1]) {
      b.box(0, 0.017, 0.978 + s * (0.85 - j * 0.026), 1.978, 0.002, 0.009, j % 2 ? iron : 0xbf9762, M.Cloth);
      b.box(s * (0.971 - j * 0.026), 0.017, 0.978, 0.008, 0.003, 1.73, j % 2 ? iron : cream, M.Cloth);
    }
  taskChair(b);
  b.at([0, 0, 0]);
}

import { Fx, M, type Mesh } from './mesh';
import { desk, deskAngle, origin, type Vec } from './space';

const right: Vec = [1, 0, 0], up: Vec = [0, 0, -1];
const carbon = 0x252928;

function disks(b: Mesh) {
  const stack = [
    [.691, .17, -.083, 0x303839],
    [.697, .173, .058, 0x364953],
    [.686, .166, -.15, 0xa43d28],
  ] as const;
  for (const [i, [x, z, turn, color]] of stack.entries()) {
    b.at(desk(x, .8001 + .0071 * i, z), deskAngle + turn);
    b.box(0, .0031, 0, .098, .0062, .102, color, M.Enamel, .0017);
    // The sprung metal shutter rides slightly higher than the label.
    b.box(.002, .00656, -.032, .057, .00091, .037, i === 1 ? carbon : 0x928e7d, M.Steel);
    b.plate([.009, .0071, -.032], .012, .031, 0x181b1c, M.Enamel, Fx.None, undefined, right, up);
    for (let j = 0; j < 5; j++) {
      b.plate([-.021 + j * .0024, .0071, -.032], .001, .026, 0x65655c, M.Steel, Fx.None, undefined, right, up);
    }
    b.plate([-.041, .0063, .043], .007, .007, carbon, M.Enamel, Fx.None, undefined, right, up);
    b.plate([.041, .0063, .043], .006, .007, carbon, M.Enamel, Fx.None, undefined, right, up);
    b.plate([.041, .0064, .041], .005, .0028, 0x989782, M.Steel, Fx.None, undefined, right, up);
    b.box(0, .0064, .022, .078, .0004, .051, 0xceb894, M.Plaster);
    if (i === 2) b.label([0, .00671, .022], .078, .05, 'LOCAL|BACKUP', 0xffffff, M.Print, Fx.None, right, up);
  }
}

function tokens(b: Mesh) {
  // Two of the three partly overlap. Light catches the raised rims and
  // the punched centre, even when the embossing is less than a pixel.
  for (const [x, z, turn, lift, tone] of [
    [.801, .176, 1.12, .0001, 0x977044],
    [.845, .199, -.45, .0001, 0xb39259],
    [.855, .203, .41, .003, 0xa7814d],
  ] as const) {
    b.at(desk(x, .8 + lift, z), deskAngle + turn);
    b.lathe([0, 0, 0], [0, .0029, 0], [
      [0, .0036], [0, .0141], [.79, .0141], [1, .0137], [1, .0127],
      [.81, .0123], [.81, .0043], [.94, .0039], [.94, .0036], [0, .0036],
    ], tone, M.Steel, 18);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++)
        b.plate([0, .00263, (.0064 + i * .0018) * s], .015 - i * .003,
          .00069, 0xe7be77, M.Steel, Fx.None, undefined, right, up);
    }
  }
}

function ticket(b: Mesh) {
  b.at(desk(-.398, .80039, .414), deskAngle + .264);
  const [x, y, x1, y1] = b.atlas.tile('EAST|SINGLE    RIDE') as [number, number, number, number];
  const uv = (u: number, v: number) => [x + u * (x1 - x), y + v * (y1 - y)];
  const sheet = (u: number, v: number): Vec => {
    const curl = Math.max(0, .23 - u) ** 2 * (.075 - .041 * v);
    const fold = .0023 * Math.max(0, 1 - Math.abs(u - .748) * 9.7);
    // The lower edge of the stub has caught inside a pocket.
    const tip = .114 * Math.max(0, u - .816 - v * .26) ** 2;
    return [.123 * (u - .5), curl + fold + tip, .059 * (.5 - v)];
  };
  const strip = (a: number, d: number, l = 0, r = l, t = 1, s = t) => {
    b.quad(sheet(a, l), sheet(d, r), sheet(d, s), sheet(a, t), 0xffffff, M.Print,
      Fx.None, [...uv(a, l), ...uv(d, r), ...uv(d, s), ...uv(a, t)]);
  };
  const edge = [0, .077, .154, .23, .42, .655, .748, .851];
  for (let i = 1; i < edge.length; i++) strip(edge[i - 1]!, edge[i]!);
  // A true 8 mm punched hole, with exposed timber visible through it.
  const cut = (i: number) => {
    const theta = i * Math.PI / 7;
    return [.884 - .033 * Math.cos(theta), .069 * Math.sin(theta)] as const;
  };
  for (let i = 0; i < 7; i++) {
    const [a, l] = cut(i), [d, r] = cut(i + 1);
    strip(a, d, 0, 0, .42 - l, .42 - r);
    strip(a, d, .42 + l, .42 + r);
  }
  strip(.917, .958);
  strip(.958, 1, 0, 0, 1, .907);
}

function reminder(b: Mesh) {
  b.at(origin, deskAngle);
  const [x, y, x1, y1] = b.atlas.tile('@REMINDER') as [number, number, number, number];
  const note = (u: number, v: number): Vec => {
    const tip = (1 - v) ** 3;
    return [-.139 + (u - .5) * .082 - .005 * v, .859 + .061 * v + .005 * u,
      .0135 + tip * (.016 - .009 * u + .003 * Math.sin(4 * u))];
  };
  const uv = (u: number, v: number) => [x + u * (x1 - x), y + v * (y1 - y)];
  for (let i = 0; i < 4; i++) {
    const a = i * .25, d = (i + 1) * .25;
    for (let j = 0; j < 5; j++) {
      const l = j * .2, h = (j + 1) * .2;
      b.quad(note(a, l), note(d, l), note(d, h), note(a, h), 0xffffff, M.Print,
        Fx.None, [...uv(a, l), ...uv(d, l), ...uv(d, h), ...uv(a, h)]);
    }
  }
  b.plate([-.141, .921, .0142], .038, .0096, 0xdcc080, M.Cloth, Fx.None, undefined,
    [.998, .061, 0], [-.061, .998, 0]);
}

export function deskEffects(b: Mesh) {
  disks(b);
  tokens(b);
  ticket(b);
  reminder(b);
}

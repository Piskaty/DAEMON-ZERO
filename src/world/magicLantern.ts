import { Fx, M, type Mesh } from './mesh';
import { lanternStand, lanternTilt, lanternYaw, pickup, pickupOrigin } from './projector';
import { add, lerp, rotate, type Vec } from './space';

// Quadratic B-spline, clipped to its control hull. The end fittings stay
// put and planar stretches keep exactly the height of the window board.
function cord(path: Vec[]) {
  const result = [path[0]!];
  for (let i = 1; i < path.length - 1; i++) {
    const b = path[i]!;
    const a = i === 1 ? path[0]! : lerp(path[i - 1]!, b, .5);
    const c = i === path.length - 2 ? path[i + 1]! : lerp(b, path[i + 1]!, .5);
    for (let j = 1; j <= 3; j++) {
      const t = j / 3;
      result.push(lerp(lerp(a, b, t), lerp(b, c, t), t));
    }
  }
  return result;
}

// A survey stand, a ventilated enlarger and a splice made at home. The
// height clears the cill, and both feet land inside the window board.
export function magicLantern(b: Mesh) {
  const jade = 0x526561, cream = 0xc3b997, brass = 0xbd905b;
  const gun = 0x373b39, black = 0x1e2224, red = 0x9b3720;
  b.at(lanternStand, lanternYaw);
  const cill = .57 - lanternStand[1];
  b.box(-.008, cill + .014, -.004, .257, .024, .193, gun, M.Enamel, .004);
  b.box(-.008, cill + .028, -.004, .211, .006, .139, jade, M.Enamel, .002);
  b.rod([0, cill + .03, 0], [0, -.107, 0], .0145, brass, M.Steel, 16);
  b.lathe([0, cill + .029, 0], [0, -.219, 0],
    [[0, .06], [.032, .062], [.092, .039], [.156, .031], [.88, .024], [.94, .028], [1, .028], [1, .014]],
    jade, M.Enamel, 20);
  b.rod([0, -.234, .016], [0, -.234, .049], .008, brass, M.Steel, 10);
  b.rod([0, -.234, .045], [0, -.234, .059], .021, black, M.Enamel, 16);
  b.box(0, -.113, 0, .213, .014, .136, black, M.Enamel, .004);
  for (const k of [-1, 1]) {
    b.box(.094 * k, -.084, 0, .013, .063, .115, brass, M.Steel, .004);
    b.rod([.092 * k, -.015, 0], [.135 * k, -.015, 0], .025, gun, M.Enamel, 12);
    b.rod([.131 * k, -.015, 0], [.143 * k, -.015, 0], .016, brass, M.Steel, 8);
  }
  // Old crackle enamel, two-part cover lip, folded intake, red test key.
  b.box(0, .011, -.029, .242, .188, .271, jade, M.Enamel, .018);
  b.box(0, .063, -.029, .245, .009, .272, black, M.Enamel, .003);
  b.box(0, .084, -.029, .248, .035, .276, cream, M.Enamel, .011);
  b.box(0, .104, -.075, .198, .006, .13, gun, M.Enamel, .002);
  for (let j = -5; j <= 5; j++)
    b.box(0, .109, -.075 + j * .011, .192, .0057, .0064, 0x817e6b, M.Steel);
  b.box(-.005, .103, .049, .196, .02, .037, black, M.Enamel, .004);
  b.box(-.005, .114, .049, .183, .004, .011, 0x110e0e, M.Leather);
  // The receiving carriage brings the contact copy up through a narrow
  // slot. The two outer strips ride in guides. The original stays in 4B.
  b.fx = Fx.GateCarrier;
  b.box(-.005, .062, .049, .134, .096, .004, 0x3e403a, M.Leather);
  b.plate([-.005, .062, .05114], .096, .09216, cream, M.Print, Fx.GateCarrier, [0, 1, 1, 0]);
  b.box(-.005, .1103, .049, .139, .005, .006, brass, M.Steel, .001);
  for (const x of [-.064, .054]) {
    b.box(x, .062, .05144, .012, .094, .001, 0x965627, M.Steel);
    for (let j = 0; j < 11; j++) b.box(x, .017 + j * .0085, .052, .006, .004, .0006, black, M.Leather);
  }
  b.fx = Fx.None;
  for (const k of [-1, 1]) b.box(-.005, .1159, .049 + k * .0068, .152, .007, .004, gun, M.Steel, .001);
  for (const k of [-1, 1]) {
    b.box(.096 * k, .108, .049, .016, .016, .043, brass, M.Steel);
    for (let j = 0; j < 5; j++) b.box(.122 * k, .015 + j * .009, -.061, .003, .005, .135, black, M.Enamel);
  }
  b.box(.132, -.003, .069, .084, .064, .079, cream, M.Enamel, .007);
  b.rod([.147, .029, .069], [.147, .045, .069], .017, red, M.Enamel, 16, Fx.ProjectorSwitch);
  b.rod([.144, -.008, .108], [.144, -.008, .114], .0065, 0xff753f, M.Light, 10, Fx.ProjectorSwitch);
  b.rod([-.078, -.011, .104], [-.078, -.011, .126], .019, black, M.Enamel, 16);
  b.rod([-.078, -.011, .126], [-.078, -.011, .128], .014, brass, M.Steel, 16);
  b.label([-.078, .032, .108], .069, .032, 'IRIS|RELAY  16', 0xebcc98);
  const point = (z: number): Vec => [0, (z - .039) * Math.tan(lanternTilt), z];
  b.rod(point(.098), point(.115), .064, black, M.Enamel, 32);
  b.fx = Fx.ProjectorBarrel;
  b.lathe(point(.099), point(.213),
    [[0, .061], [.12, .061], [.17, .048], [.25, .043], [.78, .043], [.81, .048], [.97, .048], [1, .045], [1, .037]],
    black, M.Enamel, 36);
  for (const z of [.118, .139, .154, .159, .164, .169, .203])
    b.rod(point(z), point(z + .0021), z < .18 ? .0442 : .0484, z === .139 ? brass : 0x74746b, M.Steel, 24);
  b.lathe(point(.19), point(.211),
    [[0, .038], [.5, .033], [.84, .023], [.96, .013], [1, 0]], 0x183648, M.Enamel, 32, Fx.Objective);
  b.fx = Fx.None;
  const lead: Vec[] = [[-.09, -.054, -.141], [-.092, -.09, -.165], [-.06, -.135, -.133],
    [-.028, -.181, -.033], [-.031, -.251, .024], [-.047, -.333, .016], [-.025, -.416, -.027],
    [-.12, cill + .01, -.117], [-.194, cill + .005, -.102], [-.256, cill + .005, .026]];
  b.at([0, 0, 0]);
  b.lathe(pickupOrigin, pickup.eye,
    [[0, .041], [.49, .043], [.65, .039], [.99, .039], [1, .034]], black, M.Enamel, 20);
  b.rod(pickupOrigin, pickup.eye, .033, 0x11202b, M.Enamel, 20);
  // Loop around the saucer, over the lip and behind the reading chair.
  b.wire(cord([...lead.map(p => add(lanternStand, rotate(p, lanternYaw))),
    [-1.992, .574, -2.443], [-2.038, .574, -2.405], [-2.142, .574, -2.367],
    [-2.26, .574, -2.348], [-2.371, .574, -2.342], [-2.437, .574, -2.353],
    [-2.488, .574, -2.399], [-2.514, .572, -2.461], [-2.525, .558, -2.502],
    [-2.536, .533, -2.557], [-2.542, .486, -2.583], [-2.556, .354, -2.607],
    [-2.579, .203, -2.635], [-2.602, .129, -2.659], [-2.615, .107, -2.696],
    [-2.618, .106, -2.73], [-2.617, .128, -2.775], [-2.612, .164, -2.819]]),
    .0041, 0x221f1c, M.Leather, 6);
}

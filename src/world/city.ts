import { district } from './district';
import { kitchen } from './westHouse';
import { frontage } from './frontage';
import { carriage, eastLine } from './transit';
import { waitingDeck } from './stationFurniture';
import { officeLift, shaft } from './officeLift';
import { halfTrack, lineCentre, platformHeight, railHeadWidth, runningSurface } from './railEvents';
import { Mesh, M, Fx } from './mesh';
import { bearings, random, trackHeight } from './space';

// Beyond the end of the viaduct the road is visible from the desk's
// east window. Ground the skyline all the way to the water and keep a
// through lane between the two kerbs, including beyond the station.
function eastAvenue(b: Mesh) {
  const iron = 0x324652, shadow = 0x182434, brick = 0x67463d;
  b.fx = Fx.Street;
  b.box(0, -13.233, -22, 312, 0.248, 312, 0x374852, M.Steel);
  b.box(0, -13.12, -7.218, 228, 0.1, 5.216, 0x2d3e48, M.Asphalt);
  // The market follows the pavement. Jogs in the block open a narrow
  // service lane and a view of more distant towers between the roofs.
  const rng = random(0xb193);
  b.fx = Fx.Home;
  for (const [x, z, width, depth, top] of [
    [25.67, -2.539, 8.19, 10.83, 3.472],
    [32.13, -2.373, 4.12, 12.52, 0.308],
    [53.8, -2.206, 12.56, 13.18, 13.06],
    [65.5, 0.248, 6.73, 8.06, 3.5],
    [75.71, -2.901, 13.64, 12.29, 6.46],
    [31.9, 14.767, 12.96, 7.1, 9.91],
    [55.67, 17.412, 17.62, 16.23, 18.21],
  ] as const) {
    const height=top+13.28;
    const centre=z+depth/2, end=x-width/2;
    frontage(b, x, top-height/2, centre, width, height, depth, brick);
    b.box(x, top, centre, width+.24, .208, depth+.26, iron, M.Steel);
    for (let h=top-3.23; h> -10.4; h-=3.2) {
      b.box(end-.061, h, centre, .32, .114, depth+.14, iron, M.Steel);
      b.box(x, h, z-.04, width, .101, .246, iron, M.Steel);
    }
    // Brick pilasters wrap the narrow end wall. The shop beneath the
    // flats has a shallow awning, a row of warm panes and a loading door.
    for (const dx of [end, x+width/2]) b.box(dx, top-height/2, z, .27, height, .282, brick);
    b.box(x, -11.511, z-.092, width, 2.67, .2, shadow, M.Steel);
    b.box(x, -10.134, z-.467, width+.29, .192, 1.101, rng()>.5?0x4c5d54:0x93492e, M.Enamel);
    b.box(end-.147, -11.604, z+1.79, .146, 2.182, 2.43, shadow, M.Steel);
    b.box(end-.223, -10.422, z+1.79, .115, .063, 1.876, 0xf3bd81, M.Light);
    for (let dx=.68;dx<width-.39;dx+=1.14) {
      b.box(end+dx, -11.275, z-.21, 1.027, 1.491, .047, rng()>.27?0xde8941:0x2e4151, M.Light);
      b.box(end+dx, -11.13, z-.244, 1.026, .054, .05, iron, M.Steel);
    }
    // A roof access shed, wet parapet and rainwater stack break up the
    // silhouettes closest to the window without touching a story sightline.
    b.box(x+.15*width, top+.716, centre, 2.81, 1.43, 3.77, shadow);
    b.box(x+.15*width, top+1.448, centre, 3.13, .112, 4.01, iron, M.Steel);
    b.rod([end-.148,-12.97,z+.47],[end-.148,top+.11,z+.47],.068,iron,M.Steel,6);
    b.rod([x-.25*width,top,centre],[x-.25*width,top+2.32,centre],.036,iron,M.Steel,5);
    for (let i=0;i<3;i++)
      b.box(x-.25*width, top+2.22-i*.383, centre, .045, .032, 1.17-i*.223, iron, M.Steel);
  }
  // A low loading shed and the metal fence at the end of the north
  // pavement. Leave the corner open so the avenue reads in perspective.
  frontage(b, 44.39, -9.276, -18.72, 13.09, 7.95, 7.79, 0x42404a);
  b.box(44.39, -5.256, -18.72, 13.34, .131, 7.95, iron, M.Steel);
  b.box(44.39, -9.96, -14.56, 13.32, .226, 1.334, iron, M.Steel);
  for (let i=0;i<4;i++) {
    const x=39.48+i*3.23;
    b.box(x, -11.616, -14.76, 2.809, 2.56, .28, shadow, M.Steel);
    b.box(x, -10.134, -14.16, 1.822, .113, .168, 0xf79863, M.Light);
  }
  // The viaduct continues into a covered maintenance shed. Its portal
  // clears both contact strips and masks the parked train between runs.
  b.fx = Fx.East;
  for (const s of [-1, 1]) {
    const x = 68 * s;
    b.box(x, 3.496, lineCentre, 41.7, 0.284, 5.162, iron, M.Steel);
    b.box(x, -3.155, lineCentre, 41.7, 0.92, 4.884, shadow, M.Steel);
    for (const z of [-13.711, -9.429]) {
      b.box(x, 0.314, z, 41.5, 6.077, 0.267, iron, M.Steel);
      for (let i = 0; i < 10; i++) {
        const px = s * (47.5 + 4.14 * i);
        b.box(px, 0.38, z, 0.174, 6.317, 0.476, shadow, M.Steel);
        if (i < 9) b.box(px + 2.07 * s, 1.746, z + 0.149, 3.73, 0.621, 0.063, 0x406679, M.Light);
      }
    }
    for (let i = 0; i < 3; i++)
      b.box(s * (52 + 12 * i), -8.31, lineCentre, 1.51, 10.126, 2.673, iron, M.Steel);
    b.box(s * 47.317, 2.968, lineCentre, 0.289, 0.257, 4.581, shadow, M.Steel);
    b.box(s * 47.165, 2.966, lineCentre + 1.779, 0.14, 0.155, 0.141, 0xfc7128, M.Light);
    b.box(s * 86.11, 0.27, lineCentre, 0.254, 6.317, 4.376, shadow, M.Steel);
  }
  // Both ends continue through covered roads under occupied floors.
  // Traffic changes over inside, 8 m beyond each portal.
  b.fx = Fx.Office;
  for (const x of [-96, 96]) {
    frontage(b, x, 4.423, -4.207, 16, 24.36, 21.764, 0x464d57);
    b.box(x, -7.833, -4.207, 16.19, 0.343, 22.09, iron, M.Steel);
    for (const z of [-12.842, -1.087])
      b.box(x, -10.41, z, 15.92, 5.643, 4.098, shadow, M.Steel);
  }
  b.fx = Fx.Street;
}

// The city is seen only from inside 4B, the room probe and its floor
// and desktop mirrors. The mirror behind the window sees the room alone.
// Drop back faces that cannot turn towards even a corner of that volume.
// A moving train, folding advert or passing cab must retain all six faces.
const cityViews = {
  radius: [4.25, 3.25, 3.25] as const,
  fixed: new Set([
    Fx.None, Fx.East, Fx.Home, Fx.Helion, Fx.Mercy, Fx.Vacant, Fx.Reply, Fx.Street,
    Fx.Beacon, Fx.Office, Fx.Twin, Fx.Panel, Fx.Cafe, Fx.Platform, Fx.Exchange,
  ]),
};

export function city(b: Mesh) {
  const views = b.boxViews;
  b.boxViews = cityViews;
  try {
    return skyline(b);
  } finally {
    b.boxViews = views;
  }
}

function skyline(b: Mesh) {
  const [laundry, east, west, mercy, helion] = bearings.map((site) => site.point);
  const rng = random(0xdade),
    metal = 0x465760,
    brick = 0x705048,
    steel = 0x2d3e48,
    red = 0xff4a29,
    ice = 0x8beef5;
  function tower(x: number, z: number, w: number, d: number, top: number, style: number, f = Fx.Office) {
    const hue = [0x304350, 0x26373e, 0x574b47, 0x3c545c][style]!;
    // West House has a deeper cornice. Centre the top two floors
    // exactly on the independent kitchen and its answering room.
    frontage(b, x, (top - 15) / 2, z, w, 15 + top, d, hue, f, f === Fx.Home && x > 0 ? .51 : 0);
    b.box(x, top, z, w + 0.45, 0.52, d + 0.4, metal, M.Steel, 0, f);
    b.box(x + w * 0.14, top + 1, z, w * 0.55, 2, d * 0.58, steel, M.Steel, 0, f);
    if (style !== 2) {
      const n = style === 0 ? 4 : 2;
      for (let k = 0; k <= n; k++) {
        const bx = x + w * (k / n - 0.5);
        b.box(bx, (top - 15) / 2, z + d * 0.5, 0.38, top + 15, 0.46, steel, M.Steel, 0, f);
        if (k === 1 && top > 12)
          b.box(
            bx,
            top * 0.6,
            z + d * 0.5 + 0.25,
            0.13,
            top * 0.76,
            0.05,
            style === 0 ? ice : red,
            M.Light,
            0,
            f,
          );
      }
    } else {
      for (let k = top - 3; k > -12; k -= 3.2)
        b.box(x, k, z + d * 0.5, w + 0.08, 0.31, 0.8, brick, M.Steel, 0, f);
    }
    if (style === 1 || top > 20) {
      const h = top + 3 + rng() * 6;
      b.rod([x, top, z], [x, h, z], 0.086, metal);
      b.box(x, h, z, 0.23, 0.25, 0.23, red, M.Light, 0, Fx.Beacon);
    }
    if (f === Fx.Office && top > 28) {
      // Separate work lights from residential windows. A recessed
      // mechanical storey, cooling fins and a staggered lift overrun
      // give the taller buildings individual silhouettes against the rain.
      const shift = style % 2 ? -1 : 1;
      const side = x + shift * w * 0.289;
      const crown = (style === 1 ? 6.3 : 3.2) + (top % 3.1);
      b.box(side, top + crown / 2, z, w * 0.337, crown, d * 0.73, metal, M.Steel, 0, f);
      b.box(side, top + crown, z, w * 0.354, 0.256, d * 0.77, steel, M.Steel, 0, f);
      b.box(side, top + crown - 0.384, z + d * 0.367, w * 0.26, 0.193, 0.185, 0xffc48b, M.Light, 0, f);
      b.box(x, top - 4.29, z, w + 0.47, 1.88, d + 0.44, steel, M.Steel, 0, f);
      b.box(x, top - 3.35, z, w + 0.71, 0.193, d + 0.683, metal, M.Steel, 0, f);
      if (style === 0 || style === 3) {
        b.box(x - shift * w * 0.179, top + 0.91, z, w * 0.56, 1.82, d * 0.71, steel, M.Steel, 0, f);
        for (let i = 0; i < 4; i++) {
          const sx = x - shift * w * (0.046 + i * 0.131);
          b.box(sx, top + 1.31, z, w * 0.066, 2.62, d * 0.81, metal, M.Steel, 0, f);
        }
      } else {
        const y = top + crown + (style === 1 ? 7.19 : 3.637);
        b.box(side, (top + y) / 2, z, 0.206, y - top, 0.207, metal, M.Steel, 0, f);
        b.box(side, y + 0.147, z, 0.32, 0.294, 0.32, red, M.Light, 0, Fx.Beacon);
        b.box(side, y - 2, z, 0.968, 1.85, 0.373, metal, M.Steel, 0, f);
      }
    }
  }
  // Offset roof silhouettes and mechanical levels across the river
  for (let i = 0; i < 42; i++) {
    const a = (i - 16) * 0.078,
      r = 86 + rng() * 45;
    tower(Math.sin(a) * r, -Math.cos(a) * r, 5 + rng() * 9, 7 + rng() * 5, 10 + rng() * 47, i % 4);
  }
  const horizon = b.length;
  for (const [x, z, w, d, h, k] of [
    [-67, -31, 17, 14, 9, 2],
    [-53, -55, 13, 16, 19, 3],
    [-32, -58, 11, 14, 11, 1],
    [-20, -47, 9, 11, 6, 0],
    [7, -58, 9, 9, 13, 1],
    [17, -63, 9, 12, 10, 3],
    [40, -48, 11, 10, 25, 0],
    [65, -41, 18, 16, 8, 2],
    [60, -21.2, 14, 14, 21, 3],
    [40, 2.4, 10, 8, 7, 2],
    [-26, -18, 8, 9, 16, 1],
  ] as const)
    tower(x, z, w, d, h, k);
  tower(18, -41, 7, 8, 6, 0, Fx.Twin);
  tower(26, -41, 7, 8, 6, 0, Fx.Twin);
  // Helion has a stepped crown, a vermilion core and a glazed boardroom.
  tower(-5, -70, 18, 12.26, 17, 1, Fx.Helion);
  tower(-5, -70, 14, 12, 23, 1, Fx.Helion);
  tower(-5, -70, 9, 9, 27, 1, Fx.Helion);
  b.box(-5, 18.3, -63.75, 13.2, 3.8, 0.72, steel, M.Steel, 0, Fx.Helion);
  b.label(helion!, 10.65, 3.54, 'HELION|C O N T I N U I T Y', red, M.Sign, Fx.Helion);
  for (const x of [-9, -5, -1]) b.box(x, 25, -65.4, 0.32, 4, 0.34, red, M.Light, 0, Fx.Helion);
  b.box(-5, 24.5, -65.27, 7.44, 2.38, 0.34, 0xffbc75, M.Light, 0, Fx.Panel);
  for (let i = 0; i < 8; i++)
    b.box(-5, 25.64 - i * 0.09, -64.96, 7.48, 0.21, 0.17, steel, M.Steel, 0, Fx.Blind);
  for (const x of [-7, -5, -3]) b.box(x, 24.49, -64.89, 0.104, 2.43, 0.2, steel, M.Steel, 0, Fx.Helion);
  tower(34, -32, 13, 12, 6, 3, Fx.Mercy);
  b.label(mercy!, 12, 2.38, '+ MERCY', 0xcdfff9, M.Sign, Fx.Mercy);
  b.box(29, 3, -25.84, 1, 1, 0.21, 0xc0fff8, M.Light, 0, Fx.Mercy);
  // Two mid-distance profiles join the river office band to the roofs
  // above the elevated track. Leave a clean sky behind the Helion fins.
  tower(shaft.x, -68, 8.86, 8.47, shaft.top, 3);
  officeLift(b);
  tower(13.52, -48.84, 7.8, 7.62, 23.61, 0);
  b.box(-21.8, 27.1, -68, 3.64, 4.12, 7.82, steel, M.Steel, 0, Fx.Office);
  for (let i = 0; i < 6; i++)
    b.box(-21.8, 25.57 + i * 0.614, -64.02, 3.11, 0.136, 0.197, metal, M.Steel, 0, Fx.Office);
  for (const x of [11.36, 15.58]) {
    b.box(x, 24.91, -48.84, 1.031, 2.71, 5.166, metal, M.Steel, 0, Fx.Office);
    b.box(x, 26.31, -48.84, 1.227, 0.144, 5.334, steel, M.Steel, 0, Fx.Office);
  }
  b.box(13.5, 23.27, -44.859, 6.399, 0.163, 0.19, 0xffc475, M.Light, 0, Fx.Office);
  // Tenements, fire escape and the occupied flats
  for (const x of [-13.7, 11.3]) {
    const z = x < 0 ? -24 : -28,
      y = x < 0 ? 6.4 : 10.4;
    tower(x, z, 10.8, 8, y, 2, Fx.Home);
    for (let i = -1; i <= 1; i++)
      b.box(x + i * 4, y / 2 - 7.5, z + 4, 0.24, y + 15, 0.51, brick, M.Plaster, 0, Fx.Home);
    // The upper return of the West House escape passes between the
    // pilasters. Preserve the address plate and the two story windows.
    const landing = x - (x < 0 ? 2 : 3.517);
    for (let i = 0; i < 5; i++) {
      const sy = y - i * 3.2 - 2.85;
      b.box(landing, sy, z + 4.49, 3.61, 0.12, 1.14, metal, M.Steel, 0, Fx.Home);
      for (let j = 0; j <= 8; j++)
        b.box(landing - 1.8 + j * 0.45, sy + 0.52, z + 5.04, 0.04, 1.04, 0.05, steel, M.Steel, 0, Fx.Home);
      b.box(landing, sy + 1.02, z + 5.04, 3.66, 0.08, 0.08, steel, M.Steel, 0, Fx.Home);
      if (!i) continue;
      for (const dz of [4.223, 4.922])
        b.rod([landing - 1.24, sy, z + dz], [landing + 1.24, sy + 3.2, z + dz], 0.057, steel, M.Steel, 4, Fx.Home);
      b.rod([landing - 1.24, sy + 0.93, z + 4.922], [landing + 1.24, sy + 4.13, z + 4.922],
        0.039, metal, M.Steel, 4, Fx.Home);
      for (let j = 1; j < 16; j++) {
        const px = landing + j * 0.155 - 1.24, py = sy + j * 0.2;
        b.box(px, py, z + 4.581, 0.194, 0.039, 0.73, metal, M.Steel, 0, Fx.Home);
        if (j % 4 === 0) b.box(px, py + 0.459, z + 4.922, 0.038, 0.923, 0.04, steel, M.Steel, 0, Fx.Home);
      }
    }
    b.rod([x - 1, y, z], [x - 1, y + 1.66, z], 0.59, steel);
    b.lathe(
      [x - 1, y + 1.2, z],
      [x - 1, y + 5.17, z],
      [
        [0, 1.55],
        [0.75, 1.55],
        [0.77, 1.81],
        [1, 0],
      ],
      brick,
      M.Wood,
      16,
      Fx.Home,
    );
    for (let j = 0; j < 4; j++)
      b.rod([x - 1, y + 1.32 + j * 0.85, z], [x - 1, y + 1.4 + j * 0.85, z], 1.61, steel);
  }
  for (let i = 0; i < 2; i++) {
    const y = kitchen.y - i * kitchen.storey;
    b.box(kitchen.x, y, kitchen.z - .305, kitchen.width, kitchen.height, .61, 0xffc972, M.Light, 0,
      i ? Fx.Reply : Fx.Vacant);
    for (let j = 0; j < 3; j++) b.box(kitchen.x - 1.09 + j, y, kitchen.z + .025, .07, 1.57, .14, steel);
  }
  b.box(10.73, 6.722, -23.72, 3.54, 0.456, 0.312, steel, M.Steel, 0, Fx.Home);
  b.label(west!, 3.24, 0.381, '11   /   WEST HOUSE', 0xd9bf82, M.Sign, Fx.Home);
  for (let i = 0; i < 5; i++) {
    b.box(-9.45, 4.3 - i * 3.18, -19.37, 3.16, 2.96, 0.21, steel, M.Steel, 0, Fx.Lease);
    const ad = ['BORROW|HELION', 'A|24 HRS', 'LITTLE|CREDIT', 'TOMORROW|ON US', '24|POWER'][i]!;
    if (b.atlas.ids.size % 8 === 7) b.atlas.tile('ad' + i);
    b.atlas.tile(ad);
    b.atlas.tile(['PROOF|PUBLIC', 'FILES|RELEASED', 'VALE|EVIDENCE', 'HELION|INQUIRY', 'NEWS|07:20'][i]!);
    b.label([-9.45, 4.3 - i * 3.18, -19.24], 3.05, 2.9, ad, red, M.Sign, Fx.Lease);
  }
  // Elevated East line and concrete arches
  for (const x of [-44, -32, -20, -8, 4, 16, 28, 40]) {
    b.box(x, -8, -11.6, 1.02, 12, 1.62, metal, M.Plaster, 0, Fx.East);
    b.box(x, -3.86, -11.6, 4, 0.57, 2.34, steel, M.Steel, 0, Fx.East);
  }
  b.box(0, -3.21, -11.6, 132, 0.83, 3.28, steel, M.Steel, 0, Fx.East);
  for (const y of [-3.61, -2.91, -2.66]) b.box(0, y, -9.92, 132, 0.096, 0.2, metal, M.Steel, 0, Fx.East);
  for (let i = -25; i < 34; i++) {
    b.box(i * 1.6, -3.23, -9.93, 0.079, 0.76, 0.14, metal, M.Steel, 0, Fx.East);
    if (i % 4 === 0) b.box(i * 1.6, -3.02, -9.83, 0.34, 0.11, 0.08, 0xff9967, M.Light, 0, Fx.East);
  }
  const { span, rear, front } = waitingDeck;
  b.box(0, (platformHeight - 2.825) / 2, (front + rear) / 2, span, platformHeight + 2.825,
    front - rear, metal, M.Steel, 0, Fx.East);
  b.box(0, 1.59, -15, span, .22, 4, steel, M.Steel, 0, Fx.East);
  b.box(...east!, 4.52, 0.989, 0.32, steel, M.Steel, 0, Fx.East);
  if (b.atlas.ids.size % 8 === 7) b.atlas.tile('04');
  b.atlas.tile('SERVICE SUSPENDED|EAST     /     04');
  b.atlas.tile('02  21|EAST   •   ARRIVING');
  b.label(
    [1.84, 2.112, -12.941],
    4.38,
    0.912,
    'SERVICE SUSPENDED|EAST     /     04',
    0xff6339,
    M.Sign,
    Fx.SignB,
  );
  b.label([-3, 0.42, -14.5], 3.53, 0.91, '04    METRO EAST', 0x7ae4ed, M.Sign, Fx.East);
  // Bring the carriage threshold level with the platform edge.
  const deck = -2.795;
  for (const z of [lineCentre - halfTrack, lineCentre + halfTrack]) {
    b.box(
      0,
      (deck + runningSurface - 0.09) / 2,
      z,
      172,
      runningSurface - 0.09 - deck,
      0.29,
      steel,
      M.Steel,
      0,
      Fx.East,
    );
    b.box(0, runningSurface - 0.045, z, 172, 0.09, railHeadWidth, 0x7d8480, M.Steel, 0, Fx.East);
  }
  b.at([0, trackHeight, 0]);
  b.fx = Fx.Train;
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 7.96;
    b.box(x, -1.286, -11.57, 7.76, 2.29, 2.36, 0x96a6a4, M.Steel, 0.21);
    carriage(b, x, i);
    b.box(x, -1.482, -10.347, 7.48, 0.169, 0.03, 0xe04525);
    b.box(x, -0.87, -10.39, 7.38, 1.04, 0.043, steel);
    // All panes and open thresholds look into the same carriage space.
    // Only the two pocket door frames move out of the way.
    for (const j of [-3, -1, 0, 1, 3]) {
      b.plate([x + j, -0.87, -10.33], 0.8, 0.748, 0xffdea1, M.Cabin);
    }
    for (const s of [-1, 1]) {
      const door = x + s * 2;
      b.plate([door, -1.16, -10.29], 0.8, 1.91, 0xffd18c, M.Cabin);
      b.box(door, -2.123, -10.257, 0.87, 0.049, 0.186, 0x939c95, M.Steel);
      b.plate([door, -2.106, -10.16], 0.82, 0.031, 0xe3932a, M.Enamel);
      for (const j of [-1, 1]) {
        const leaf = j < 0 ? Fx.LeftDoor : Fx.Doors;
        const u = door + j * 0.202;
        b.box(u, -1.16, -10.26, 0.396, 1.93, 0.038, 0x698081, M.Steel, 0, leaf);
        b.plate([u, -0.946, -10.229], 0.31, 0.71, 0xffdea1, M.Cabin, leaf);
        b.box(u - j * 0.179, -1.16, -10.225, 0.027, 1.915, 0.027, 0x172125, M.Leather, 0, leaf);
        b.plate([u, -1.49, -10.224], 0.349, 0.15, 0xb33c29, M.Enamel, leaf);
        b.plate([u, -1.389, -10.224], 0.349, 0.025, 0xd1dad0, M.Steel, leaf);
        b.plate([u, -0.414, -10.225], 0.23, 0.063, 0x142127, M.Steel, leaf);
        b.box(u - j * 0.118, -1.771, -10.212, 0.021, 0.21, 0.045, 0x91a3a2, M.Steel, 0, leaf);
      }
      const bogie = x + s * 2.7;
      const hub = runningSurface + 0.31 - trackHeight;
      // Each pair of wheelsets passes the expansion joints 1.24 m apart.
      // The leading and trailing strikes are timed separately in railSound.
      for (const side of [-1, 1]) {
        const axle = bogie + side * 0.62;
        b.rod([axle, hub, lineCentre - halfTrack], [axle, hub, lineCentre + halfTrack], 0.081, steel, M.Steel, 6);
        for (const z of [lineCentre - halfTrack, lineCentre + halfTrack])
          b.rod([axle, hub, z - 0.068], [axle, hub, z + 0.068], 0.31, metal, M.Steel, 12);
      }
      for (const z of [lineCentre - 0.954, lineCentre + 0.954])
        b.box(bogie, hub + 0.057, z, 1.599, 0.147, 0.161, steel, M.Steel);
    }
  }
  // The head and tail lights have their own supply. Only the small
  // doorway indicators flash with the close warning.
  for (const dir of [-1, 1]) {
    b.box(dir * 15.77, -1.34, -11.57, 0.155, 1.16, 2.155, steel, M.Steel, 0, Fx.Headlamp);
    b.box(dir * 15.808, -0.812, lineCentre, 0.109, 1.035, 2.054, metal, M.Steel, 0, Fx.Headlamp);
    b.box(dir * 15.872, -0.884, lineCentre, 0.024, 0.744, 1.893, 0x7aa3aa, M.Glass, 0, Fx.Headlamp);
    b.box(dir * 15.89, -0.884, lineCentre, 0.045, 0.766, 0.064, steel, M.Steel, 0, Fx.Headlamp);
    b.box(dir * 15.875, -0.406, lineCentre, 0.041, 0.19, 0.892, steel, M.Steel, 0, Fx.Headlamp);
    b.label([dir * 15.9, -0.406, lineCentre], 0.774, 0.151,
      '04   /   E', 0xfebf67, M.Sign, Fx.Headlamp, [0, 0, -dir]);
    b.box(dir * 15.868, -1.832, lineCentre, 0.127, 0.069, 1.868, 0xac4c27, M.Steel, 0, Fx.Headlamp);
    b.box(dir * 15.688, -2.146, lineCentre, 0.596, 0.175, 0.437, steel, M.Steel, 0, Fx.Headlamp);
    for (const z of [-10.663, -12.477]) {
      b.rod([dir * 15.921, -1.243, z], [dir * 15.921, -0.706, z - Math.sign(z - lineCentre) * 0.286],
        0.014, steel, M.Steel, 5, Fx.Headlamp);
      b.box(dir * 15.855, -1.57, z, 0.058, 0.252, 0.286, metal, M.Steel, 0, Fx.Headlamp);
      b.rod([dir * 15.871, -1.57, z], [dir * 15.91, -1.57, z], 0.091, dir > 0 ? 0xffedbf : red, M.Light, 8, Fx.Headlamp);
    }
  }
  b.at([0, 0, 0]);
  eastAvenue(b);

  for (const z of [-4.6, -16]) {
    for (let j = -5; j < 12; j++) {
      const x = j * 7;
      b.rod([x, -13, z], [x, -8.7, z], 0.06, metal);
      b.box(x, -8.67, z, 0.24, 0.14, 0.7, 0xffcf85, M.Light);
    }
  }
  // A crosswalk, drainage channels, a newspaper booth and two rows of kerbs.
  for (const z of [-4.18, -10.25]) {
    b.box(0, -13.003, z, 196, 0.312, 1.92, 0x59676c, M.Steel);
    for (let i = -12; i <= 12; i++) {
      b.box(i * 2.35, -12.838, z, 0.017, 0.024, 1.91, steel);
      if (i % 2 === 0) {
        const lip = z < -8 ? z + 1.06 : z - 1.06;
        b.box(i * 2.35, -13.043, lip, 0.61, 0.039, 0.187, steel);
        for (let j = 0; j < 7; j++)
          b.box(i * 2.35 + j * 0.067 - 0.22, -13.019, lip, 0.016, 0.019, 0.182, metal);
      }
    }
  }
  for (const x of [-2.91, 8.41]) {
    for (const k of [-1, 1]) {
      for (const z of [-4.92, -9.6]) {
        b.rod([x + k * 1.4, -12.91, z], [x + k * 1.4, -12.09, z], 0.081, steel);
        b.rod([x + k * 1.4, -12.31, z], [x + k * 1.4, -12.22, z], 0.084, 0xe39744, M.Enamel);
      }
    }
  }
  b.box(3.88, -11.63, -4.06, 2.25, 2.34, 1.48, 0x2d594d, M.Steel, 0.078);
  b.box(3.88, -10.433, -4.06, 2.58, 0.15, 1.77, 0x66332e, M.Steel);
  for (let i = 0; i < 10; i++)
    b.box(2.78 + i * 0.246, -10.346, -4.06, 0.106, 0.026, 1.79, i % 2 ? 0xa35e45 : 0x9c8872);
  b.box(3.87, -10.549, -4.97, 2.57, 0.097, 0.083, 0xff8259, M.Light);
  b.label(
    [3.864, -10.309, -4.09],
    1.61,
    0.737,
    'NIGHT|NEWS',
    0xff8355,
    M.Sign,
    Fx.Street,
    [1, 0, 0],
    [0, 0, -1],
  );
  // Late commuters. A dark coat below a segmented canopy on the pavement.
  for (let i = 0; i < 4; i++) {
    const x = [-8.31, -6.69, 4.78, 12.41][i]!,
      z = i < 2 ? -9.87 : -5.02;
    b.fx = Fx.Pedestrian;
    b.rod([x, -12.85, z], [x, -11.39, z], 0.157, steel);
    b.lathe(
      [x, -11.23, z],
      [x, -10.86, z],
      [
        [0, 0.61],
        [0.12, 0.594],
        [0.64, 0.378],
        [0.91, 0.191],
        [1, 0.032],
      ],
      i === 0 ? red : i === 2 ? 0xc19433 : 0x397985,
      M.Cloth,
      10,
    );
    for (let k = 0; k < 8; k++)
      b.rod(
        [x, -10.85, z],
        [x + Math.sin(k * 0.785) * 0.585, -11.2, z + Math.cos(k * 0.785) * 0.585],
        0.009,
        metal,
        M.Steel,
        4,
      );
  }
  // The opposing lanes are only 4.15 m across. Keep tyres away from the
  // storm grates and the two vehicle envelopes clear of the divider.
  b.fx = Fx.Cab;
  b.at([0, -13.07, -8.22]);
  b.box(0, 0.739, 0, 3.951, 0.846, 1.64, 0xa76635, M.Enamel, 0.19);
  b.box(-0.027, 1.23, 0, 2.56, 0.644, 1.496, 0x152636, M.Steel, 0.26);
  b.box(-0.027, 1.546, 0, 1.921, 0.136, 1.276, 0xb07940, M.Enamel, 0.067);
  b.box(-0.097, 1.674, 0, 0.37, 0.11, 0.696, 0xffcd6e, M.Light);
  for (const k of [-1, 1]) {
    b.box(1.966 * k, 0.744, 0.55, 0.024, 0.146, 0.308, k === 1 ? red : ice, M.Light);
    b.box(1.966 * k, 0.744, -0.55, 0.024, 0.146, 0.308, k === 1 ? red : ice, M.Light);
    b.box(0.114, 1.306, k * 0.747, 0.065, 0.327, 0.04, steel, M.Steel);
    b.rod([k * 1.243, 0.327, -0.839], [k * 1.243, 0.327, 0.839], 0.327, 0x1c2429, M.Steel, 12);
  }
  b.fx = Fx.Bus;
  b.at([0, -13.07, -6.257]);
  b.box(0, 1.22, 0, 5.1, 2.12, 1.794, 0xb97949, M.Enamel, 0.18);
  for (const k of [-1, 1]) {
    b.box(0, 1.604, k * 0.893, 4.803, 0.864, 0.023, steel, M.Steel);
    for (let i = -2; i < 3; i++)
      b.box(i * 0.945, 1.61, k * 0.911, 0.838, 0.647, 0.025, i === 1 ? 0x37536b : 0x557c89, M.Light);
    b.box(2.549, 0.781, k * 0.618, 0.027, 0.147, 0.231, 0xffdd85, M.Light);
    b.box(-2.542, 0.915, k * 0.692, 0.039, 0.591, 0.11, red, M.Light);
    b.box(0, 0.782, k * 0.895, 4.78, 0.119, 0.026, 0x913a28, M.Enamel);
    const x = k * 1.742;
    b.rod([x, 0.412, -0.916], [x, 0.412, 0.916], 0.412, 0x192331, M.Steel, 16);
    b.box(x * 0.69, 2.286, 0, 1.101, 0.243, 1.14, metal, M.Enamel, 0.096);
    for (let i = 0; i < 7; i++) b.box(x * 0.69, 2.425, -0.434 + 0.131 * i, 0.771, 0.04, 0.05, steel);
  }
  b.box(2.498, 1.651, 0, 0.164, 0.876, 1.682, 0x233d44, M.Steel);
  b.at([0, 0, 0]);
  b.fx = Fx.Wash;
  b.box(-1.26, -5.15, -3.54, 5.31, 0.24, 1.2, 0xa84b33, M.Cloth);
  for (let i = 0; i < 10; i++) b.box(-3.74 + i * 0.54, -5.15, -3.54, 0.18, 0.27, 1.21, 0xcabaa4, M.Cloth);
  // Two cantilever brackets put the full sign beyond the window ledge.
  for (const height of [-0.792, -5.426]) {
    b.rod([-2.078, height, -3.04], [-2.078, height, -5.732], 0.047, steel);
    b.rod([-2.078, height - 0.39, -3.04], [-2.078, height, -4.69], 0.033, steel);
  }
  b.at(laundry!, -0.71);
  b.box(0, 0, 0, 0.91, 4.82, 0.19, steel, M.Enamel, 0.047);
  for (let j = 0; j < 7; j++)
    for (const s of [1, -1])
      b.label(
        [0, 2.02 - j * 0.665, s * 0.105],
        0.78,
        0.624,
        'LAUNDRY'[j]!,
        0xff5937,
        M.Sign,
        j === 6 ? Fx.Late : Fx.Wash,
        [s, 0, 0],
      );
  b.at([0, 0, 0]);
  b.fx = Fx.None;
  eastLine(b);
  // A slow cargo skiff disappears behind the tower on its way upriver.
  b.fx = Fx.Air;
  b.box(0, 14.2, -42, 5.25, 0.78, 1.43, steel, M.Steel, 0.29);
  b.box(-1.28, 14.35, -42, 2.1, 1.07, 1.37, metal, M.Steel, 0.28);
  b.box(-1.802, 14.448, -41.292, 1.02, 0.216, 0.139, ice, M.Light);
  for (const x of [-1.4, 1.4]) {
    b.box(x, 14.179, -42, 0.81, 0.21, 4.52, metal, M.Steel);
    for (const z of [-44, -40]) {
      b.rod([x, 13.933, z], [x, 14.319, z], 0.579, steel, M.Steel, 16);
      b.rod([x, 13.887, z], [x, 13.936, z], 0.478, ice, M.Light, 16);
    }
  }
  b.box(2.42, 14.58, -42, 0.2, 0.27, 0.374, red, M.Light);
  b.fx = Fx.None;

  district(b);
  return horizon;
}

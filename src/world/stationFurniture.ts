import { M, Mesh } from './mesh';
import { seatHeight } from './benchSeat';
import { platformHeight } from './railEvents';

const steel = 0x395861, silver = 0x99a8a3, coal = 0x101b23, brass = 0xb68241;
export const waitingDeck = { front: -12.834, rear: -16.745, span: 32 };

// A cast frame anchored through the tiles. The gaps between the boards
// admit light from the street behind the platform. Keep every seat clear
// of the route board, the ticket machine and the end of the slab.
export function waitingSeat(b: Mesh, x: number, leftBehind: boolean) {
  const y = platformHeight + seatHeight;
  for (const dx of [-.723, .723]) {
    const u = x + dx;
    b.box(u, platformHeight + .018, -14.354, .103, .036, .445, steel, M.Steel);
    for (const z of [-14.519, -14.191]) {
      b.box(u, platformHeight + .043, z, .043, .021, .04, silver, M.Steel);
    }
    b.box(u, platformHeight + .204, -14.35, .056, .367, .119, steel, M.Steel);
    b.box(u, y - .066, -14.361, .053, .061, .501, steel, M.Steel);
    b.box(u, y + .145, -14.634, .044, .473, .074, steel, M.Steel);
    b.wire([
      [u, y - .08, -14.177], [u, y + .135, -14.177], [u, y + .192, -14.214],
      [u, y + .207, -14.279], [u, y + .207, -14.631],
    ], .019, silver, M.Steel, 7);
  }
  const boards = [0x9b5933, 0x91452a, 0x9d5031, 0xb66a38, 0x8c4129];
  for (let i = 0; i < boards.length; i++) {
    b.box(x, y - .02, -14.18 - i * .093, 1.711, .04, .084, boards[i]!, M.Wood);
    if (i < 4) b.box(x, y + .062 + i * .099, -14.586 - i * .01, 1.711, .089, .054, boards[3 - i]!, M.Wood);
  }
  if (!leftBehind) return;
  // A folded paper. Three faces follow the sheet over the front edge,
  // around the crease and down the forward face of the first slat.
  const page = [
    [-14.501, .022, 0], [-14.150, .018, .68], [-14.121, -.004, .75], [-14.093, -.131, 1],
  ] as const;
  for (let i = 1; i < page.length; i++) {
    const [z0, h0, a] = page[i - 1]!, [z1, h1, c] = page[i]!;
    const left = x + .152;
    b.quad([left, y + h1, z1], [left + .416, y + h1, z1], [left + .416, y + h0, z0],
      [left, y + h0, z0], 0xd5d3c4, M.Board, b.fx, [0, c, 1, a]);
  }
  b.box(x + .36, y + .009, -14.318, .413, .018, .355, 0xa5a494, M.Enamel);
  // The coffee cup pins the far corner. A rolled lip over a dark lid.
  const u = x + .499, z = -14.412;
  b.lathe([u, y + .02, z], [u, y + .155, z],
    [[0, .031], [.96, .047], [.96, .053], [1, .053]], 0xdfd5bd, M.Enamel, 10);
  b.rod([u, y + .152, z], [u, y + .162, z], .049, coal, M.Steel, 10);
  b.rod([u, y + .063, z], [u, y + .115, z], .043, 0x9d3021, M.Enamel, 10);
}

// The old map case at the foot of the stairs now dispenses tickets.
// The LCD, selector keys and coin mechanism share a recessed bezel.
export function ticketMachine(b: Mesh) {
  const x = 6.874;
  b.box(x, -.674, -14.551, 1.101, 2.442, .651, 0x983f2e, M.Enamel);
  b.box(x, -.413, -14.202, .944, 1.456, .061, coal, M.Steel);
  b.label([x, .198, -14.16], .803, .169, 'TICKETS   /   24', 0xffc991, M.Sign);
  for (const dx of [-.44, .44]) b.box(x + dx, -.413, -14.163, .033, 1.431, .028, brass, M.Steel);
  b.box(x - .11, -.192, -14.142, .544, .451, .073, steel, M.Steel);
  b.box(x - .11, -.192, -14.101, .481, .384, .013, 0x367b70, M.Glass);
  for (const dx of [-.252, -.115, .022])
    for (const y of [-.513, -.596, -.679, -.762])
      b.box(x + dx, y, -14.138, .109, .056, .053, y === -.762 && dx > 0 ? 0x95c77a : silver, M.Enamel);
  b.rod([x + .281, -.116, -14.157], [x + .281, -.116, -14.094], .107, brass, M.Steel, 9);
  b.box(x + .281, -.116, -14.084, .024, .128, .02, coal, M.Steel);
  b.box(x + .281, -.447, -14.138, .152, .262, .076, silver, M.Steel);
  b.box(x + .281, -.449, -14.091, .105, .038, .019, coal, M.Steel);
  b.box(x + .281, -.347, -14.091, .074, .013, .018, 0xfe8437, M.Light);
  b.box(x, -.981, -14.134, .571, .116, .13, silver, M.Steel);
  b.box(x, -.955, -14.059, .512, .036, .024, coal, M.Steel);
  for (let i = 0; i < 5; i++) b.box(x, -1.233 - .061 * i, -14.215, .757, .024, .034, coal, M.Steel);
  b.box(x, -1.693, -14.546, 1.115, .239, .671, steel, M.Steel);
}

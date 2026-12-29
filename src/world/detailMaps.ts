import { Tile, tileSize as size } from './mesh';
import { random, range } from './space';

export const tileBytes = size * size * 4;

export function detailMaps(bytes: Uint8ClampedArray) {
  glass(bytes);
  leaf(bytes);
  apartments(bytes);
  pinDrops(bytes);
}

// Oil ridges, settled dust and fine scratches use separate channels so the
// reflected lamp and sky can pick them up without dimming the phosphor.
function glass(bytes: Uint8ClampedArray) {
  const rand = random(0xaf20);
  const base = Tile.Glass * tileBytes;
  const prints = [
    [0.062, 0.82, 0.52, 0.041],
    [0.095, 0.723, 0.36, 0.031],
    [0.928, 0.048, -0.41, 0.037],
    [0.859, 0.096, -0.13, 0.03],
    [0.972, 0.63, -0.72, 0.028],
    [0.196, 0.32, 0.23, 0.025],
  ] as const;
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const u = (i + 0.5) / size,
        v = (j + 0.5) / size;
      const p = base + (j * size + i) * 4;
      const edge = 1 - range(Math.min(u, 1 - u, v, 1 - v), 0, 0.17);
      const dust = rand();
      bytes[p + 1] = dust < 0.006 + 0.021 * edge ? 54 + rand() * 195 : (0.32 + rand()) * (8 + 29 * edge);
      const streak = Math.sin(72 * u + 112 * v + 16 * Math.sin(u * 2 + v));
      bytes[p + 3] = 92 + 44 * rand() + streak * 14 + edge * 28;
      for (const [x, y, a, r] of prints) {
        if (Math.abs(x - u) > r * 1.6 || Math.abs(y - v) > r * 2.7) continue;
        const dx = (u - x) / r,
          dy = ((v - y) * 0.65) / r;
        const s = dx * Math.cos(a) - dy * Math.sin(a),
          t = (dx * Math.sin(a) + dy * Math.cos(a)) * 0.72;
        const fade = 1 - range(s * s + t * t, 0.33, 1.15);
        const arch = Math.hypot(s + 0.17 * t * t, t + 0.13 * s);
        const ridge = 0.5 + 0.5 * Math.cos(arch * 24 + 1.1 * Math.sin(t * 5));
        bytes[p] = fade * (41 + 169 * ridge) * (0.47 + rand() * 0.59);
      }
    }
  for (let i = 0; i < 49; i++) {
    const x = rand() * size,
      y = rand() * size,
      a = rand() * 6.28,
      len = 3 + rand() ** 3 * 29;
    for (let k = 0; k < len; k++) {
      const u = Math.floor(x + k * Math.cos(a)),
        v = Math.floor(y + k * Math.sin(a) + 0.002 * k * k);
      if (u >= 0 && u < size && v >= 0 && v < size)
        bytes[base + (v * size + u) * 4 + 2] = Math.sin((k / len) * Math.PI) * (70 + rand() * 85);
    }
  }
}

// Midrib, lateral veins and their finer branches follow the folded blade.
// Red and green hold slopes, blue pigment and alpha light transmission.
function leaf(bytes: Uint8ClampedArray) {
  const rand = random(0xd0a6);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const p = Tile.Leaf * tileBytes + (j * size + i) * 4;
      const u = (i + 0.5) / size,
        y = ((j + 0.5) / size) * 2 - 1,
        v = Math.abs(y);
      const rib = 1 - range(v, .004, .056 - .031 * u);
      // The lateral veins arc up to the drip tip. Their positions on
      // either side of the main rib differ by about half an internode.
      const phase = (u - .227 * v + .079 * y * y + .011 * Math.sin(16 * u + y) + .018 * Math.sign(y)) * 12;
      const off = phase - Math.round(phase);
      const vein = (1 - range(Math.abs(off), .026, .149)) * (1 - v * v);
      const fork = phase * 2.7 + 6 * v + 0.55 * Math.cos(phase * 4);
      const fine = (1 - range(Math.abs(fork - Math.round(fork)), 0, 0.106)) * v;
      const ripple = Math.sin(19 * y + 27 * u) * .45 + Math.sin(41 * u - 11 * y) * .61;
      const cells = Math.sin(31 * u + y * 4 + ripple) * Math.sin(11 * y - u * 17 + ripple)
        + Math.sin(124 * u + y * 13 + ripple) * .25;
      const edge = range(v + .038 * cells, .85, 1);
      const pigment = .932 + .124 * cells + .124 * (rand() - .5) + .062 * ripple;
      bytes[p] = 128 + 43 * Math.sign(off) * vein + 13 * cells;
      bytes[p + 1] = 128 + Math.sign(y) * (76 * rib + 16 * vein + 15 * cells);
      bytes[p + 2] = 126 * pigment + 114 * rib + 64 * vein + 19 * fine + 14 * edge;
      bytes[p + 3] = 221 * pigment * (1 - .68 * rib - .29 * vein - .17 * fine) + 28 * edge;
    }
}

// Sixteen interiors. The back wall and the foreground objects are sampled
// at different depths so they slide behind the mullions as the player walks.
function apartments(bytes: Uint8ClampedArray) {
  const rand = random(0xc15e);
  const n = size / 4;
  for (let room = 0; room < 16; room++) {
    const lamp = (rand() - 0.5) * 0.65,
      desk = (rand() - 0.5) * 0.48;
    const level = 0.15 + rand() * 0.16;
    const plant = (room % 2 ? -1 : 1) * (0.12 + rand() * 0.21);
    const side = room % 3 ? 1 : -1;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const p = Tile.Rooms * tileBytes + ((Math.floor(room / 4) * n + j) * size + (room % 4) * n + i) * 4;
        const x = (i + 0.5) / n - 0.5,
          y = (j + 0.5) / n - 0.5;
        const dx = Math.abs(x - lamp),
          dy = y - level;
        const globe = room % 3 === 0 ? dx * dx + dy * dy < 0.0034 : Math.abs(dy) < 0.025 && dx < 0.072 - dy * 0.68;
        const wire = dx < 0.009 && dy > 0;
        const shelf = side * x > 0.145 && side * x < 0.34 && y < 0.18;
        const books =
          shelf &&
          (Math.abs(y * 7 - Math.round(y * 7)) < 0.066 ||
            (y * 7 + 4) % 1 < 0.46 + 0.29 * Math.sin(Math.floor(x * 43) * 32 + room));
        const halo = 1 / (1 + dx * dx * 38 + dy * dy * 21);
        const wall =
          (0.24 + 0.68 * halo + 0.15 * rand() + 0.18 * range(y, 0, 0.47)) * (books ? 0.31 : wire ? 0.41 : 1);
        const table = y < -0.15 + desk * 0.23 && Math.abs(x - desk) < 0.24;
        const tv = room % 4 !== 1 && Math.abs(x - desk) < 0.102 && Math.abs(y + 0.038) < 0.072;
        const stem = Math.abs(x - plant + 0.017 * Math.sin(14 * y));
        const shrub =
          y < 0.17 && (stem < 0.011 || (y > -0.06 && stem < 0.08 * Math.abs(Math.cos(y * 53)) * (1 - y * 4)));
        bytes[p] = wall * 171;
        bytes[p + 1] = globe ? 255 : halo * 23;
        bytes[p + 2] = shrub ? 225 : table || tv ? 210 : 0;
        bytes[p + 3] = tv && !shrub ? 225 : 0;
      }
  }
}

// A tile of pinned droplets, encoded as signed slope, coverage and
// focused light. Dynamic runs displace this layer and clear it in their wake.
function pinDrops(bytes: Uint8ClampedArray) {
  const rand = random(0xb3ad);
  const base = Tile.Beads * tileBytes;
  for (let p = base; p < base + tileBytes; p += 4) bytes[p] = bytes[p + 1] = 128;
  const cell = size / 10;
  for (let i = 0; i < 100; i++) {
    if (rand() < 0.21) continue;
    const cx = cell * (i % 10 + 0.23 + rand() * 0.54);
    const cy = cell * (Math.floor(i / 10) + 0.21 + rand() * 0.58);
    const radius = cell * (0.047 + 0.125 * rand() ** 2);
    const lean = (rand() - 0.5) * 0.25, aspect = 0.74 + rand() * 0.37;
    const glint = 0.51 * (rand() - 0.5);
    for (let j = -7; j <= 7; j++) for (let k = -6; k <= 6; k++) {
      const px = Math.floor(cx) + k, py = Math.floor(cy) + j;
      const x = (px + 0.5 - cx + j * lean) / radius;
      const y = (py + 0.5 - cy) * aspect / radius;
      const d = Math.hypot(x, y) + 0.043 * Math.sin(x * 4 + i) * Math.sin(y * 3);
      if (d >= 1.24) continue;
      const p = base + 4 * (((py & (size - 1)) * size) + (px & (size - 1)));
      const cover = 1 - range(d, 0.79, 1.21);
      const rim = range(d, 0.57, 0.98) * Math.max(0, -y + 0.52 * x);
      const spot = 1 - range(Math.hypot(x - glint, y - 0.48), 0.06, 0.39);
      const slope = cover * (0.46 + 0.57 * d);
      bytes[p] = 128 + 127 * x * slope;
      bytes[p + 1] = 128 + 127 * y * slope;
      bytes[p + 2] = 255 * cover;
      bytes[p + 3] = 255 * cover * (spot + 0.73 * rim);
    }
  }
}

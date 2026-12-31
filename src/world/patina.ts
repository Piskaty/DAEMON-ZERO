import { tileSize as n } from './mesh';
import { clamp, random } from './space';
import { worktop } from './emitters';

// One mipmapped layer at four different physical scales. Keep impulses
// narrower than a pixel in the underlying map. Filtering conserves their
// coverage when the eye recedes or the surface foreshortens.
export function patina(out: Uint8ClampedArray) {
  const rand = random(0x46664);
  const radius = n - 1;
  for (let i = 0; i < out.length; i += 4) {
    out[i] = 128 + (rand() - .5) * 21;
    out[i + 3] = 128;
  }
  // Aggregate in the cream laminate. The print repeats every 25 cm.
  // A cut chip has two relatively straight edges and a rough break.
  for (let k = 0; k < 4600; k++) {
    const x = rand() * n, y = rand() * n, theta = rand() * Math.PI;
    const c = Math.cos(theta), s = Math.sin(theta);
    const r = .28 + 1.96 * rand() ** 3;
    const w = r * (.23 + .66 * rand());
    const tone = (rand() < .53 ? -1 : .79) * (31 + rand() * 99);
    for (let j = Math.floor(y - r - .6); j < y + r + .6; j++) {
      for (let i = Math.floor(x - r - .6); i < x + r + .6; i++) {
        const u = (i - x) * c - (j - y) * s, v = (i - x) * s + (j - y) * c;
        const d = Math.max(Math.abs(u) - r, Math.abs(v) - w, .71 * u + .88 * v - .76 * w);
        const t = 4 * ((j & radius) * n + (i & radius));
        out[t] = out[t]! + tone * clamp(.5 - d + .34 * (rand() - .5));
      }
    }
  }

  // Tide lines on the chrome, 19 cm to a tile. A dried bead leaves a
  // thin broken ridge several times denser than its interior.
  for (let k = 0; k < 476; k++) {
    const x = rand() * n, y = rand() * n;
    const r = .71 + 6.31 * rand() ** 4;
    const stretch = .71 + .42 * rand();
    const tone = 41 + 208 * rand();
    const bias = rand() - .5;
    for (let j = Math.floor(y - 1.5 * r - 1); j < y + 1.5 * r + 1; j++) {
      for (let i = Math.floor(x - r - 1); i < x + r + 1; i++) {
        const dx = i - x, dy = (j - y) * stretch;
        const d = Math.sqrt(dx * dx + dy * dy) - r + .4 * (rand() - .5);
        if (d > .9) continue;
        const a = clamp(1 - Math.abs(d) * 1.14) * (.79 + bias * dy / r + .44 * (rand() - .5));
        const t = 4 * ((j & radius) * n + (i & radius)) + 1;
        out[t] = out[t]! + tone * (.21 * clamp(.5 - d) + .79 * a);
      }
    }
  }

  // The door, bed, kettle, window board and chair are fixed old habits.
  // Stamp a short run of left and right soles on each pass. The polish
  // overlaps on the straight and fans out as the heels pivot at a turn.
  const routes = [
    [2.91, 2.45, .2, .14], [.2, .14, -2.72, .4], [.2, .14, -.35, -2.39],
    [-2.72, .4, -1.61, -1.17], [-1.61, -1.17, .27, -1.03], [.27, -1.03, .76, -.59],
    [-1.27, 1.4, -.1, .32], [.79, -.73, -.13, .49], [1.1, 1.77, .77, -.43],
  ] as const;
  const traffic = new Float32Array(n * n);
  for (const [ax, az, bx, bz] of routes) {
    const length = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / length, dz = (bz - az) / length;
    for (let k = 0; k < 29; k++) {
      let side = k & 1 ? 1 : -1;
      const shift = (rand() - .5) * .75;
      for (let p = .32 * rand(); p < length; p += .38 + .29 * rand()) {
        const reach = shift + .107 * side + .19 * (rand() - .5);
        const x = 32 * (ax + dx * p + dz * reach + 4);
        const y = n / 6 * (az + dz * p - dx * reach + 3);
        const strength = .135 + .59 * rand();
        side *= -1;
        for (let j = Math.max(0, Math.floor(y - 8)); j <= Math.min(y + 8, radius); j++) {
          for (let i = Math.max(0, Math.floor(x - 7)); i <= Math.min(x + 7, radius); i++) {
            const u = ((i - x) * dx + .75 * (j - y) * dz) / 5.5;
            const v = ((i - x) * dz - .75 * (j - y) * dx) / 2.44;
            const t = j * n + i;
            traffic[t] = traffic[t]! + strength * clamp(1 - u * u - v * v);
          }
        }
      }
    }
  }
  for (let i = 0; i < traffic.length; i++)
    out[i * 4 + 2] = 245 * (1 - 1 / (1 + traffic[i]! * .69));

  // Signed last channel in worktop space. Damp strokes from the basin
  // spread to the front edge. The hot kettle has left a partial brown arc.
  for (let j = 0; j < n; j++) {
    const x = worktop.y + (j + .5) * worktop.height / n;
    for (let i = 0; i < n; i++) {
      const z = worktop.x + (i + .5) * worktop.width / n;
      if (z > .7) break;
      const d = .19 * z + (x + 3.32) + .084 * Math.sin(z * 4.1 + .26);
      const trail = .68 * Math.sin(134 * d + 2 * z) + .32 * Math.sin(384 * d + 24 * z);
      const strip = clamp(.67 - Math.abs(d + .054) * 7.5 + .13 * trail);
      const wipe = 1.11 * strip * clamp(1.44 - 3.16 * z) * (.87 + .48 * trail + .34 * (rand() - .5));
      const lip = Math.hypot(x + 3.675, z - .163) - .132;
      const stain = clamp(1 - 127 * Math.abs(lip + .0021 * (rand() - .5))) *
        clamp(1.46 - 13 * Math.abs(z - .11)) * (.24 + .71 * rand());
      out[4 * (j * n + i) + 3] = 128 + 127 * (wipe - stain);
    }
  }
}

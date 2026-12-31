import { random, clamp } from './space';

import { detailMaps, tileBytes } from './detailMaps';
import { tileSize, layers, Tile } from './mesh';
import { bakePlatformBeam } from './platformBeam';
import { patina } from './patina';

// Make periodic height fields once, then store the two slopes, colour
// variation and roughness in one mipmapped RGBA layer per material.
export function makeMaterials(contacts?: Uint8Array) {
  const n = tileSize,
    area = n * n,
    tau = 2 * Math.PI;
  const bytes = new Uint8ClampedArray(area * layers * 4);
  const height = new Float32Array(area);
  const rng = random(0xd0c4);
  const field = Float32Array.from({ length: area }, () => rng() - 0.5);
  function noise(x: number, y: number, nx: number, ny = nx) {
    x *= nx;
    y *= ny;
    const i = Math.floor(x),
      j = Math.floor(y);
    let u = x - i,
      v = y - j;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const x0 = i & (nx - 1),
      x1 = (i + 1) & (nx - 1),
      y0 = (j & (ny - 1)) * n,
      y1 = ((j + 1) & (ny - 1)) * n;
    return (
      (field[x0 + y0]! * (1 - u) + field[x1 + y0]! * u) * (1 - v) +
      (field[x0 + y1]! * (1 - u) + field[x1 + y1]! * u) * v
    );
  }
  const invN = 1 / n;
  for (const layer of [0, 1, 2, 3, 4, Tile.Mould]) {
    const offset = area * 4 * layer;
    for (let iy = 0; iy < n; iy++) {
      const y = iy * invN;
      const row = iy * n;
      for (let ix = 0; ix < n; ix++) {
        const i = row + ix;
        const x = ix * invN;
        const grain = field[i]!,
          broad = noise(x, y, 4),
          pits = noise(x, y, 64);
        let h = 0,
          rough = 0,
          tone = 0;
        if (layer === 0) {
          // Travertine plaster, pits and hairline crazing along the old skim.
          const ridge = noise(x + 0.018 * pits, y, 8) + noise(x, y, 32) * 0.17;
          const crack = (1 - clamp(Math.abs(ridge) * 52)) * clamp(3 * broad);
          h = broad * 0.44 + pits * 0.22 + grain * 0.074 + ridge * 0.3 - crack * 0.045;
          tone = 0.17 * broad + h * 0.47 - crack * 0.09;
          rough = 0.82 + grain * 0.19;
        } else if (layer === 1) {
          // Growth rings bend around two oval knots, with long pores running
          // down the fibre and islands of worn lacquer.
          const dx = (x - 0.33) * 0.72,
            dy = (y - 0.28) * 1.6;
          const r2 = dx * dx + dy * dy,
            r = Math.sqrt(r2),
            knot = Math.exp(-r2 * 86);
          const t = y + 0.032 * noise(x, y, 4, 8) + 0.052 * broad + dy * knot * 0.67;
          const lw = 0.5 + 0.5 * Math.cos(t * tau * 27 + noise(x, t, 8, 32) * 3.2);
          const lw2 = lw * lw;
          const latewood = lw2 * lw2 * lw;
          const fibre = noise(x, t, 4, 128) * 0.31 + noise(x, t, 4, 32) * 0.42 + noise(x, t, 16, 128) * 0.2;
          const swirl = knot * (0.22 * Math.cos(192 * r) + 0.49 * Math.exp(-r * 36));
          tone = fibre * 0.79 - 0.18 * latewood - swirl + grain * 0.077;
          h = tone * 0.27 + pits * 0.034;
          rough = 0.37 + 0.34 * noise(x, y, 8, 16) - tone * 0.48;
        } else if (layer === 2) {
          // Brushed metal. Scuffs break up the reflection.
          const scratch = clamp((-noise(x + y * 0.031, y, 4, 256) - 0.295) * 7);
          h = grain * 0.037 + scratch * 0.07 + pits * 0.02;
          tone = grain * 0.065 + scratch * 0.14 + broad * 0.083;
          rough = 0.29 + broad * 0.32 + scratch * 0.49 + pits * 0.19;
        } else if (layer === 3) {
          const warp = Math.cos(x * tau * 64),
            weft = Math.cos(y * tau * 64);
          const twill = Math.sin((x + y) * tau * 32);
          h = 0.066 * (warp + weft + (warp - weft) * twill) + grain * 0.19 + pits * 0.041;
          tone = h * 0.85 + noise(x, y, 32) * 0.22 + broad * 0.17;
          rough = 0.84 + grain * 0.155;
        } else if (layer === Tile.Mould) {
          // Moulded plastic and glaze have no brushing direction. Fine
          // orange peel softens reflections without striping the colour.
          const cloud = noise(x + .018 * pits, y, 16);
          const pit = clamp((-grain - .478 - .137 * cloud - .058 * broad) * 23);
          h = .036 * grain + .043 * pits + .049 * cloud - .055 * pit;
          tone = .084 * broad + .051 * cloud + .028 * grain - .123 * pit;
          rough = .393 + .137 * broad + .122 * pits + .06 * grain + .17 * pit - .103 * cloud;
        } else {
          const crease = Math.abs(noise(x + 0.01 * pits, y, 32) + 0.28 * pits);
          h = Math.min(0.158, crease * 1.52) + grain * 0.03 + broad * 0.11;
          tone = h * 0.71 + grain * 0.074 + broad * 0.14 - 0.08;
          rough = 0.57 + 0.18 * broad - crease * 0.46;
        }
        height[i] = h;
        const p = offset + i * 4;
        bytes[p + 2] = 128 + tone * 137;
        bytes[p + 3] = 255 * rough;
      }
    }
    for (let iy = 0; iy < n; iy++) {
      const row = iy * n;
      const up = ((iy - 1) & (n - 1)) * n;
      const dn = ((iy + 1) & (n - 1)) * n;
      for (let ix = 0; ix < n; ix++) {
        const i = row + ix;
        const p = offset + i * 4;
        const left = row + ((ix - 1) & (n - 1));
        const right = row + ((ix + 1) & (n - 1));
        bytes[p] = 128 + (height[left]! - height[right]!) * 170;
        bytes[p + 1] = 128 + (height[up + ix]! - height[dn + ix]!) * 170;
      }
    }
  }
  if (contacts) bytes.set(contacts, Tile.Contact * tileBytes);
  detailMaps(bytes);
  // Red is a bilinear field in the fog and part of the unfiltered RGB
  // cell parameters in the rain. Alpha carries the canopy irradiance.
  const storm = random(0x71a1);
  for (let i = Tile.Weather * tileBytes; i < (Tile.Weather + 1) * tileBytes; i++) bytes[i] = storm() * 255;
  bakePlatformBeam(bytes);
  patina(bytes.subarray(Tile.Patina * tileBytes, (Tile.Patina + 1) * tileBytes));
  return new Uint8Array(bytes.buffer);
}

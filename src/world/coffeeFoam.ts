import { tileSize as n } from './mesh';
import { clamp, random } from './space';

// A cooled centre, a few islands and a horseshoe of foam around the high
// side of the meniscus. Pack disks largest first, then let the pin bubbles
// occupy the interstices. At 96 mm to a tile a texel covers 0.38 mm.
// BA share a layer with two unrelated light masks to avoid another sampler.
export function brewFoam(field: Uint8Array) {
  const rand = random(0xb10b);
  const taken = new Uint8Array(n * n);
  const cx = n / 2;
  for (let k = 0; k < 15_000; k++) {
    const a = rand() * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    const t = rand();
    const r = k < 195 ? 2.4 + rand() * 4.3 : k < 1500 ? 1.15 + rand() * 1.83 : .42 + rand() * .96;
    const w = 13 - c * 8 + s * 5 + 6 * Math.sin(4 * a + .6) + 3 * Math.cos(9 * a);
    let x = cx + c * (121 - r - t * w), y = cx + s * (121 - r - t * w);
    if (k % 17 === 0) {
      // Broken trails of bubbles caught as a large cluster pulls away.
      x = 181 + 37 * s * t + 6 * c;
      y = 81 + 14 * c * t - 10 * s;
    } else if (k % 29 === 0) {
      x = 63 + 13 * s * t;
      y = 182 + 33 * c * t;
    } else if (w < 1 || (w < 8 && t > .12 * w)) continue;
    const sx = Math.floor(x - r - 1), ex = Math.ceil(x + r + 1);
    const sy = Math.floor(y - r - 1), ey = Math.ceil(y + r + 1);
    let hit = false;
    for (let j = sy; !hit && j <= ey; j++) for (let i = sx; i <= ex; i++) {
      if (taken[j * n + i] && (i - x) ** 2 + (j - y) ** 2 < (r + .15) ** 2) { hit = true; break; }
    }
    if (hit) continue;
    const body = .4 + .6 * rand();
    const glint = .36 + .64 * rand();
    for (let j = sy; j <= ey; j++) for (let i = sx; i <= ex; i++) {
      const px = (i - x) / r, py = (j - y) / r;
      const d = Math.sqrt(px * px + py * py);
      const cover = clamp(.5 + (1 - d) * r);
      if (!cover) continue;
      const k = j * n + i;
      if (d < 1) taken[k] = 1;
      const p = k * 4;
      const edge = clamp(1 - Math.abs(d - .825) * Math.min(7, 1.38 * r));
      const key = ((px + .284) ** 2 + (py + .414) ** 2 * 1.55);
      const rim = (px - .41) ** 2 + (py - .55) ** 2;
      const flash = Math.exp(-key * Math.min(31, 4.2 * r)) + .66 * Math.exp(-rim * 11);
      field[p + 2] = Math.max(field[p + 2]!, Math.round(cover * body * (44 + 197 * edge)));
      field[p + 3] = Math.max(field[p + 3]!, Math.round(cover * glint * 248 * flash));
    }
  }
}

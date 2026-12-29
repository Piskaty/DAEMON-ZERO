import { describe, expect, it } from 'vitest';
import { detailMaps, tileBytes } from '../world/detailMaps';
import { layers, M, Tile, tileSize } from '../world/mesh';
import { dropProfile, paneWater } from '../world/paneOptics';
import { bakePlatformBeam, beamArea } from '../world/platformBeam';
import { runoffFragment } from '../world/runoff';
import { post, reflectionFragment, roomFragment, scatter, translucent } from '../world/shaders';
import { platformRadiance } from '../world/windowLight';

describe('Water on the glass', () => {
  it('redistributes the light missing under a bead and a wet track into their focal lobes', () => {
    // Integrate an isolated splat in the unit quad before MAX composition.
    // A gain here would let a rainstorm add a uniform veil to the room.
    const { spread: [sx, sy], shade: [r, g, b], line, shoulder } = dropProfile;
    let bead = 0, track = 0, beadLoss = 0, trackLoss = 0;
    const n = 160;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = (i + .5) * 2 / n - 1, v = (j + .5) * 2 / n - 1;
      const y = v * sy, x = u * sx * (1.24 + .24 * y);
      const cap = Math.max(0, 1 - x * x - y * y);
      beadLoss += Math.sqrt(cap) * (r + b * cap);
      trackLoss += cap * (.26 * r + g);
      const spread = Math.max(0, 1 - u * u - v * v);
      const rim = Math.max(0, 1 - 4 * Math.abs(u * u + v * v - .39));
      const lip = Math.max(0, Math.min(1, .51 - .58 * v - .36 * u));
      bead += shoulder * spread + rim * rim * lip;
      const edge = Math.max(0, 1 - 4 * Math.abs(Math.abs(u) - .46));
      track += line * edge * edge * spread;
    }
    expect(Math.abs(bead / beadLoss - 1)).toBeLessThan(.01);
    expect(Math.abs(track / trackLoss - 1)).toBeLessThan(.01);
  });

  it('balances the focused light in the actual condensation atlas against its coverage', () => {
    const data = new Uint8ClampedArray(tileBytes * layers);
    detailMaps(data);
    let focus = 0, cover = 0;
    for (let i = Tile.Beads * tileBytes; i < (Tile.Beads + 1) * tileBytes; i += 4) {
      cover += data[i + 2]!;
      focus += data[i + 3]!;
    }
    expect(focus).toBeGreaterThan(0);
    expect(Math.abs(dropProfile.pinnedRatio * focus / cover - 1)).toBeLessThan(.01);
  });

  it('shares exterior runoff with the receiver and keeps the indoor film on the pane', () => {
    expect(paneWater).not.toContain('wipe');
    expect(translucent).toContain('uniform sampler2D paneFilm;');
    expect(roomFragment()).not.toContain('uniform sampler2D paneFilm;');
    for (const fragment of [translucent, roomFragment(), roomFragment(M.Fur)]) {
      expect(fragment).toContain(paneWater);
      expect(fragment.match(/uniform sampler2D runoff;/g)).toHaveLength(1);
      expect(fragment).toContain('hasRunoff(textureSize(runoff,0))');
      expect(fragment.match(/surfaceWater\(/g)).toHaveLength(2);
    }
    for (const fragment of [scatter, reflectionFragment, runoffFragment]) {
      expect(fragment).not.toContain('sampler2D runoff');
    }
  });
});

describe('Air in the apartment', () => {
  it('stores the canopy in a single channel with dark gaps between both light pools', () => {
    const data = new Uint8ClampedArray(tileBytes * layers).fill(173);
    bakePlatformBeam(data);
    const first = Tile.Weather * tileBytes;
    expect(data.every((value, i) => value === 173 || (i >= first && i % 4 === 3))).toBe(true);
    const sample = (x: number, y: number) => {
      const u = Math.floor(tileSize * (.5 + x / beamArea.width));
      const v = Math.floor(tileSize * (y - beamArea.bottom) / beamArea.height);
      const amplitude = data[first + (u + v * tileSize) * 4 + 3]! / 255;
      return amplitude * amplitude * beamArea.peak;
    };
    const gap = sample(-.66, 1.07);
    expect(sample(.06, 1.07)).toBeGreaterThan(5 * gap);
    expect(sample(-1.16, 1.07)).toBeGreaterThan(5 * gap);
    expect(sample(.06, .52)).toBe(0);
    expect(sample(.06, 2.85)).toBe(0);
  });

  it('uses the same moving light in the volume, on dust and on solid receivers', () => {
    for (const shader of [scatter, translucent, roomFragment(), roomFragment(M.Fur)]) {
      expect(shader).toContain(platformRadiance);
      expect(shader).toContain('sunMap');
      expect(shader.match(/sampler2DArray materials;/g)).toHaveLength(1);
      expect(shader.indexOf('sampler2DArray materials;')).toBeLessThan(shader.indexOf(platformRadiance));
    }
    // The alpha of the reduced target carries extinction, decoded on
    // the final receiver rather than an additive light-only composite.
    expect(scatter).toContain('5.*(1.-transmittance)');
    expect(post).toContain('1.-air.a*.2');
  });
});

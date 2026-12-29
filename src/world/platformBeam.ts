import { tileSize, Tile } from './mesh';
import { range } from './space';

// Keep a border around all four edges so the repeating material atlas
// cannot pull light from an adjacent bay across the window returns.
export const beamArea = { width: 8.5, height: 2.5, bottom: .4, peak: 2.5 } as const;

// The canopy geometry is fixed. Bake its envelope once in the weather
// layer's alpha channel. The moving carriage, shadows and extinction are
// evaluated at the receiver. The other three channels retain their noise.
export function bakePlatformBeam(bytes: Uint8ClampedArray) {
  const { width, height, bottom, peak } = beamArea;
  const first = Tile.Weather * tileSize * tileSize * 4 + 3;
  for (let j = 0; j < tileSize; j++) {
    const y = bottom + height * (j + .5) / tileSize;
    const aperture = range(y, .57, .84) * (1 - range(y, 2.42, 2.77));
    const strip = .41 * Math.exp(-Math.abs(y - 1.36) * 5.62);
    for (let i = 0; i < tileSize; i++) {
      const x = width * ((i + .5) / tileSize - .5);
      const across = x + .14 * y;
      const bay = (across + .24) * 1.24;
      const gap = range(Math.abs(bay - Math.floor(bay) - .5), .01, .22);
      const key = 1.92 * Math.exp(-Math.abs(across - .21) * 6.81);
      const fan = 1.64 * Math.exp(-Math.abs(x - .15 * y + 1.32) * 5.27);
      const light = (.044 + key + fan + strip * gap) * aperture;
      bytes[first + (j * tileSize + i) * 4] = Math.sqrt(light / peak) * 255;
    }
  }
}

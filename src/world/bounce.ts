import { voxels, probes, probeSpacing as spacing } from './mesh';
import { lamp, lantern, shade, filament } from './space';

const { x: w, y: h, z: d, density } = voxels;
const slice = w * h;
export const probeBytes = probes.x * probes.y * probes.z * 4;

// Estimate the first diffuse bounce at build time or locally. Use the same occupancy
// as the sky sweeps. The high bit denotes a surface even if its paint is
// black. RGB stores the light from the fixed fittings. The reading light
// gets a separate channel so the player can switch it on and off.
export function bounceLight(solid: Uint32Array, out: Uint8Array, rays = 36, globe = false, string = false) {
  const grid = new Uint32Array(solid.length);
  const encode = (v: number) => {
    const n = Math.round(255 * Math.sqrt(v));
    return n > 255 ? 255 : n;
  };
  const inv255 = 1 / 255;
  const invDensity = 1 / density;
  const halfW = w * 0.5;
  const halfD = d * 0.5;
  const lampX = lamp[0], lampY = lamp[1], lampZ = lamp[2];
  const lanX = lantern[0], lanY = lantern[1], lanZ = lantern[2];

  // Rays start just outside the surface voxel and end at the diffuser,
  // clear of its own shade. Memoise only surfaces reached from a probe.
  function incident(x: number, y: number, z: number, dx: number, dy: number, dz: number, shade: number) {
    const l2 = dx * dx + dy * dy + dz * dz;
    if (l2 > 9) return 0;
    const steps = Math.sqrt(l2) * density;
    const stride = density / steps;
    const ox = x + 0.5, oy = y + 0.5, oz = z + 0.5;
    const sdx = dx * stride, sdy = dy * stride, sdz = dz * stride;
    const limit = steps - shade;
    for (let i = 1.8; i < limit; i += 1.1) {
      const px = ox + sdx * i;
      const py = oy + sdy * i;
      const pz = oz + sdz * i;
      const at = (px | 0) + w * (py | 0) + slice * (pz | 0);
      if (solid[at]) return 0;
    }
    return 1 / (0.21 + l2);
  }
  function radiance(i: number, x: number, y: number, z: number) {
    const X = (x + 0.5 - halfW) * invDensity,
      Y = (y - 1.5) * invDensity,
      Z = (z + 0.5 - halfD) * invDensity;
    const b = incident(x, y, z, lanX - X, lanY - Y, lanZ - Z, 5);
    const k =
      Y < 1.72 && X < -1.3 ? incident(x, y, z, -3.71 - X, 1.716 - Y, (Z < 0.2 ? -0.365 : 0.785) - Z, 2) : 0;
    const desk = Y < lampY ? incident(x, y, z, lampX - X, lampY - Y, lampZ - Z, 2) : 0;
    // The sill globe and nearest bulb are on the ambient room circuit.
    let warm = 0;
    if (Z < -1.65) {
      if (globe && Y < 1.65 && Math.abs(X - shade[0]) < 0.96)
        warm = 0.38 * incident(x, y, z, shade[0] - X, shade[1] - Y, shade[2] - Z, 2.8);
      if (string && Y > 1.55) {
        const j = Math.min(9, Math.max(0, Math.round((X - filament.first) / filament.step)));
        warm = 0.16 * incident(x, y, z, filament.first + filament.step * j - X, filament.height - Y, filament.z - Z, 1);
      }
    }
    const paint = solid[i]!;
    const r0 = (paint & 255) * inv255;
    const g0 = ((paint >> 8) & 255) * inv255;
    const a0 = ((paint >> 16) & 255) * inv255;
    const r = r0 * r0, g = g0 * g0, a = a0 * a0;
    const red = encode(r * (0.84 * b + 0.82 * k + warm)),
      green = encode(g * (0.34 * b + 0.49 * k + 0.41 * warm)),
      blue = encode(a * (0.091 * b + 0.26 * k + 0.108 * warm));
    const amber = encode(desk * (r * 0.49 + g * 0.39 + a * 0.12));
    return (grid[i] = (red | (green << 8) | (blue << 16) | (amber << 24)) >>> 0);
  }

  // Evenly distributed directions, with a different antipodal orientation
  // at neighbouring probes. Walk in voxel space with a 2.4 m cutoff.
  const dirX = new Float64Array(rays);
  const dirY = new Float64Array(rays);
  const dirZ = new Float64Array(rays);
  for (let i = 0; i < rays; i++) {
    const y = (2 * (i + 0.5)) / rays - 1,
      r = Math.sqrt(1 - y * y),
      a = i * 2.39996323;
    dirX[i] = r * Math.cos(a);
    dirY[i] = y;
    dirZ[i] = r * Math.sin(a);
  }
  const { x: nx, y: ny, z: nz } = probes;
  const cSlice = nx * ny;
  // 22 KB L1-resident 4×4×4 occupancy mask avoids 5.8 MB DRAM misses in empty air.
  const coarse = new Uint8Array(nx * ny * nz);
  for (let z = 0; z < d; z++) {
    const cz = (z >> 2) * cSlice;
    const zOff = z * slice;
    for (let y = 0; y < h; y++) {
      const cy = cz + (y >> 2) * nx;
      const yOff = zOff + y * w;
      for (let x = 0; x < w; x++) {
        if (solid[yOff + x]) coarse[cy + (x >> 2)] = 1;
      }
    }
  }
  const field = new Float32Array(out.length);
  const weightScale = 1 / (rays * 255 * 255);
  const inv49 = 1 / 49;
  let index = 0;
  for (let z = spacing / 2; z < d; z += spacing)
    for (let y = spacing / 2; y < h; y += spacing)
      for (let x = spacing / 2; x < w; x += spacing) {
        let r = 0,
          g = 0,
          b = 0,
          a = 0;
        const sign = (x + y + z) & 4 ? 1 : -1;
        for (let di = 0; di < rays; di++) {
          const dx = dirX[di]! * sign,
            dy = dirY[di]!,
            dz = dirZ[di]! * sign;
          let tMax = 48;
          if (dx > 1e-9) { const m = Math.floor((w - x) / dx - 1e-9); if (m < tMax) tMax = m; }
          else if (dx < -1e-9) { const m = Math.floor(-x / dx); if (m < tMax) tMax = m; }
          if (dy > 1e-9) { const m = Math.floor((h - y) / dy - 1e-9); if (m < tMax) tMax = m; }
          else if (dy < -1e-9) { const m = Math.floor(-y / dy); if (m < tMax) tMax = m; }
          if (dz > 1e-9) { const m = Math.floor((d - z) / dz - 1e-9); if (m < tMax) tMax = m; }
          else if (dz < -1e-9) { const m = Math.floor(-z / dz); if (m < tMax) tMax = m; }
          let px = x + dx, py = y + dy, pz = z + dz;
          for (let t = 1; t <= tMax; t++, px += dx, py += dy, pz += dz) {
            if (px < 0 || px >= w || py < 0 || py >= h || pz < 0 || pz >= d) break;
            const ix = px | 0, iy = py | 0, iz = pz | 0;
            if (!coarse[(ix >> 2) + nx * (iy >> 2) + cSlice * (iz >> 2)]) continue;
            const i = ix + w * iy + slice * iz;
            if (!solid[i]) continue;
            const c = grid[i] || radiance(i, ix, iy, iz);
            const weight = (1 - t * inv49) * weightScale;
            const cr = c & 255, cg = (c >> 8) & 255, cb = (c >> 16) & 255, ca = c >>> 24;
            r += cr * cr * weight;
            g += cg * cg * weight;
            b += cb * cb * weight;
            a += ca * ca * weight;
            break;
          }
        }
        field[index++] = r;
        field[index++] = g;
        field[index++] = b;
        field[index++] = a;
      }
  // A tighter filter on the denser production bake preserves local colour.
  const centreWeight = rays > 100 ? 14 : 5;
  index = 0;
  const rowStride = nx * 4, sliceStride = nx * ny * 4;
  for (let z = 0; z < nz; z++) {
    const zPrev = z ? -sliceStride : 0, zNext = z + 1 < nz ? sliceStride : 0;
    for (let y = 0; y < ny; y++) {
      const yPrev = y ? -rowStride : 0, yNext = y + 1 < ny ? rowStride : 0;
      for (let x = 0; x < nx; x++) {
        const xPrev = x ? -4 : 0, xNext = x + 1 < nx ? 4 : 0;
        for (let c = 0; c < 4; c++) {
          const i = index++;
          const sum =
            field[i]! * centreWeight +
            field[i + xPrev]! +
            field[i + xNext]! +
            field[i + yPrev]! +
            field[i + yNext]! +
            field[i + zPrev]! +
            field[i + zNext]!;
          out[i] = encode(sum / (centreWeight + 6));
        }
      }
    }
  }
}

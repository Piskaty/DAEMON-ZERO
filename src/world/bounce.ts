import { voxels, probes, probeSpacing as spacing } from './mesh';
import { lamp, lantern } from './space';

const { x: w, y: h, z: d, density } = voxels;
const slice = w * h;
export const probeBytes = probes.x * probes.y * probes.z * 4;

// Estimate the first diffuse bounce in the worker. Use the same occupancy
// as the sky sweeps. The high bit denotes a surface even if its paint is
// black. RGB stores the light from the fixed fittings. The reading light
// gets a separate channel so the player can switch it on and off.
export function bounceLight(solid: Uint32Array, out: Uint8Array) {
  const grid = new Uint32Array(solid.length);
  const encode = (v: number) => Math.min(255, Math.round(255 * Math.sqrt(v)));

  // Rays start just outside the surface voxel and end at the diffuser,
  // clear of its own shade. Memoise only surfaces reached from a probe.
  function incident(x: number, y: number, z: number, dx: number, dy: number, dz: number, shade: number) {
    const l2 = dx * dx + dy * dy + dz * dz;
    if (l2 > 9) return 0;
    const steps = Math.sqrt(l2) * density;
    const stride = density / steps;
    for (let i = 1.8; i < steps - shade; i += 1.1) {
      const offset = i * stride;
      const at =
        Math.floor(x + 0.5 + dx * offset) +
        w * Math.floor(y + 0.5 + dy * offset) +
        slice * Math.floor(z + 0.5 + dz * offset);
      if (solid[at]) return 0;
    }
    return 1 / (0.21 + l2);
  }
  function radiance(i: number, x: number, y: number, z: number) {
    const X = (x + 0.5 - w / 2) / density,
      Y = (y - 1.5) / density,
      Z = (z + 0.5 - d / 2) / density;
    const b = incident(x, y, z, lantern[0] - X, lantern[1] - Y, lantern[2] - Z, 5);
    const k =
      Y < 1.72 && X < -1.3 ? incident(x, y, z, -3.71 - X, 1.716 - Y, (Z < 0.2 ? -0.365 : 0.785) - Z, 2) : 0;
    const desk = Y < lamp[1] ? incident(x, y, z, lamp[0] - X, lamp[1] - Y, lamp[2] - Z, 2) : 0;
    const paint = solid[i]!;
    const r = ((paint & 255) / 255) ** 2,
      g = (((paint >> 8) & 255) / 255) ** 2,
      a = (((paint >> 16) & 255) / 255) ** 2;
    const red = encode(r * (0.84 * b + 0.82 * k)),
      green = encode(g * (0.34 * b + 0.49 * k)),
      blue = encode(a * (0.091 * b + 0.26 * k));
    const amber = encode(desk * (r * 0.49 + g * 0.39 + a * 0.12));
    return (grid[i] = (red | (green << 8) | (blue << 16) | (amber << 24)) >>> 0);
  }

  // Evenly distributed directions, with a different antipodal orientation
  // at neighbouring probes. Walk in voxel space with a 2.4 m cutoff.
  const rays = 36;
  const dirs = Array.from({ length: rays }, (_, i) => {
    const y = (2 * (i + 0.5)) / rays - 1,
      r = Math.sqrt(1 - y * y),
      a = i * 2.39996323;
    return { x: r * Math.cos(a), y, z: r * Math.sin(a) };
  });
  const { x: nx, y: ny, z: nz } = probes;
  const field = new Float32Array(out.length);
  let index = 0;
  for (let z = spacing / 2; z < d; z += spacing)
    for (let y = spacing / 2; y < h; y += spacing)
      for (let x = spacing / 2; x < w; x += spacing) {
        let r = 0,
          g = 0,
          b = 0,
          a = 0;
        const sign = (x + y + z) & 4 ? 1 : -1;
        for (const dir of dirs) {
          const dx = dir.x * sign,
            dy = dir.y,
            dz = dir.z * sign;
          for (let t = 1; t <= 48; t++) {
            const X = Math.floor(x + t * dx),
              Y = Math.floor(y + t * dy),
              Z = Math.floor(z + t * dz);
            if (X < 0 || X >= w || Y < 0 || Y >= h || Z < 0 || Z >= d) break;
            const i = X + w * Y + slice * Z;
            if (!solid[i]) continue;
            const c = grid[i] || radiance(i, X, Y, Z);
            const weight = (1 - t / 49) / (rays * 255 * 255);
            r += (c & 255) ** 2 * weight;
            g += ((c >> 8) & 255) ** 2 * weight;
            b += ((c >> 16) & 255) ** 2 * weight;
            a += (c >>> 24) ** 2 * weight;
            break;
          }
        }
        field[index++] = r;
        field[index++] = g;
        field[index++] = b;
        field[index++] = a;
      }
  // Suppress sampling variance before the GPU's trilinear interpolation.
  index = 0;
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++)
        for (let c = 0; c < 4; c++) {
          const i = index++;
          const sum =
            field[i]! * 5 +
            field[x ? i - 4 : i]! +
            field[x + 1 < nx ? i + 4 : i]! +
            field[y ? i - nx * 4 : i]! +
            field[y + 1 < ny ? i + nx * 4 : i]! +
            field[z ? i - nx * ny * 4 : i]! +
            field[z + 1 < nz ? i + nx * ny * 4 : i]!;
          out[i] = encode(sum / 11);
        }
}

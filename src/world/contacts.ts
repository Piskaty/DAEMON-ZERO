import { Fx, M, receivers, stride, tileSize as n } from './mesh';
import { deskAngle, origin } from './space';

export function bakeContacts(data: ArrayLike<number>, end: number) {
  const output = new Uint8Array(n * n * 4);
  const surface = new Float32Array(n * n),
    scratch = new Float32Array(n * n);
  const u = new Float64Array(4),
    v = new Float64Array(4),
    h = new Float64Array(4);
  const cos = Math.cos(deskAngle),
    sin = Math.sin(deskAngle);
  for (const [channel, plane] of receivers.entries()) {
    const sx = n / plane.width,
      sz = n / plane.depth;
    const floor = channel === 3;
    const reach = floor ? 0.18 : 0.077;
    surface.fill(0);
    for (let q = 0; q < end; q += stride * 4) {
      const fx = data[q + 12]!,
        mat = data[q + 11]!;
      if (fx !== Fx.None && fx !== Fx.Phone && fx !== Fx.CatBody && fx !== Fx.CatPaw && fx !== Fx.CatTail) continue;
      // The wrist can lift clear of the board. Its moving footprint
      // is evaluated with the posed joints in catShadeOnSill.
      if (channel === 2 && fx === Fx.CatPaw) continue;
      if (mat === M.Glass || mat === M.Shadow || mat === M.Halo || (floor && mat === M.Cloth)) continue;
      const a = data[q + 1]!,
        b = data[q + stride + 1]!,
        c = data[q + 2 * stride + 1]!,
        d = data[q + 3 * stride + 1]!;
      // Keep flush undersides. The upward face at that height is the
      // support itself and must never occlude its own surface.
      const ceiling = Math.max(a, b, c, d);
      if (ceiling < plane.y - 0.0001 || Math.min(a, b, c, d) > plane.y + reach) continue;
      if (ceiling < plane.y + 0.0004 && data[q + 4]! >= 0) continue;
      for (let i = 0; i < 4; i++) {
        const at = q + i * stride;
        let x = data[at]!,
          z = data[at + 2]!;
        if (!channel) {
          const dx = x - origin[0],
            dz = z - origin[2];
          x = dx * cos + dz * sin;
          z = dz * cos - dx * sin;
        }
        u[i] = (x - plane.x) * sx;
        v[i] = (z - plane.z) * sz;
        h[i] = data[at + 1]! - plane.y;
      }
      if (Math.max(...u) < 0 || Math.min(...u) >= n || Math.max(...v) < 0 || Math.min(...v) >= n) continue;
      // Walk projected edges, including nearly vertical faces. Store the
      // nearest contact only so a stack of books casts a single shadow.
      const steps = (i: number, j: number) =>
        Math.ceil(Math.max(Math.abs(u[i]! - u[j]!), Math.abs(v[i]! - v[j]!), Math.abs(h[i]! - h[j]!) * 120, 1));
      const rows = Math.max(steps(0, 3), steps(1, 2)),
        cols = Math.max(steps(0, 1), steps(3, 2));
      for (let j = 0; j <= rows; j++) {
        const t = j / rows;
        const line = (p: Float64Array, i: number) => p[i]! * (1 - t) + p[3 - i]! * t;
        let x = line(u, 0),
          z = line(v, 0),
          y = line(h, 0);
        const dx = (line(u, 1) - x) / cols,
          dz = (line(v, 1) - z) / cols,
          dy = (line(h, 1) - y) / cols;
        for (let i = 0; i <= cols; i++, x += dx, z += dz, y += dy) {
          if (y < -0.0001 || y >= reach || x < 0 || z < 0 || x >= n || z >= n) continue;
          const k = Math.floor(z) * n + Math.floor(x);
          surface[k] = Math.max(surface[k]!, (1 - y / reach) ** 2);
        }
      }
    }
    // Narrow contact core plus a broader penumbra, in metres so footprints
    // have the same softness in both directions on the narrow window board.
    function blur(radius: number) {
      const rx = Math.max(1, Math.round(radius * sx)),
        rz = Math.max(1, Math.round(radius * sz));
      for (let z = 0; z < n; z++)
        for (let x = 0; x < n; x++) {
          let sum = 0;
          for (let i = Math.max(0, x - rx); i <= Math.min(n - 1, x + rx); i++) sum += surface[z * n + i]!;
          scratch[z * n + x] = sum / (2 * rx + 1);
        }
      for (let z = 0; z < n; z++)
        for (let x = 0; x < n; x++) {
          let sum = 0;
          for (let i = Math.max(0, z - rz); i <= Math.min(n - 1, z + rz); i++) sum += scratch[i * n + x]!;
          surface[z * n + x] = sum / (2 * rz + 1);
        }
    }
    blur(floor ? 0.035 : 0.01);
    for (let i = 0; i < surface.length; i++) output[i * 4 + channel] = 128 * Math.sqrt(surface[i]!);
    blur(floor ? 0.095 : 0.038);
    for (let i = 0; i < surface.length; i++) output[i * 4 + channel]! += 106 * Math.sqrt(surface[i]!);
  }
  return output;
}

import type { Vec } from './space';

// Fraction of diffuse sky blocked above one tangent of a cloth surface.
// Integrating the cosine lobe up to a horizon of elevation a gives sin²(a).
// Sample both nearby and broader folds before the mesh enters the light bake.
export function horizon(p: Vec, n: Vec, q: Vec) {
  const x = q[0] - p[0], y = q[1] - p[1], z = q[2] - p[2];
  const h = Math.max(0, n[0] * x + n[1] * y + n[2] * z);
  return h * h / (.000002 + x * x + y * y + z * z);
}

// The renderer squares vertex colours, so work in linear light here too.
export function dye(color: number, transmission: number) {
  const q = Math.sqrt(Math.min(1, Math.max(.028, transmission)));
  return Math.round((color >> 16) * q) << 16 | Math.round((color >> 8 & 255) * q) << 8 |
    Math.round((color & 255) * q);
}

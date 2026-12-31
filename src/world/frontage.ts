import { Fx, M, type Mesh } from './mesh';

// Fit a whole number of bays between returns. Keep the floor spacing
// measured down from each cornice, so a setback never chops a window
// in half. Both U axes increase in world space for the interior rays.
export function frontage(b: Mesh, x: number, y: number, z: number, width: number, height: number,
  depth: number, tint: number, group = b.fx, cornice = 0) {
  const eyes = b.boxViews?.radius;
  const home = group === Fx.Home;
  const pitch = home ? 1.8 : 1.46;
  const top = cornice / 3.2;
  const bottom = top - height / 3.2;
  const bays = Math.max(1, Math.round(width / pitch)), returns = Math.max(1, Math.round(depth / pitch));
  for (const s of [-1, 1]) {
    const side = x + s * width / 2, face = z + s * depth / 2;
    if (!eyes || s * face <= eyes[2]) {
      b.plate([x, y, face], width, height, tint, M.Windows, group,
        [s < 0 ? bays : 0, bottom, s < 0 ? 0 : bays, top], [s, 0, 0]);
    }
    if (!eyes || s * side <= eyes[0]) {
      b.plate([side, y, z], depth, height, tint, M.Windows, group,
        [s > 0 ? returns : 0, bottom, s > 0 ? 0 : returns, top], [0, 0, -s]);
    }
  }
}

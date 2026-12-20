import { range } from './space';

// Scene RGB in, graded RGB and ungraded luminance out. Interpolate in
// display space, after anti-aliasing but before bloom, the HUD and text.
export const gradeSize = 24;

// Invert the rational encoding in shaders.curve. The last grid point
// extends beyond the asymptote, where the film response is already white.
function exposure(x: number) {
  const y = x * x;
  const a = 1.62 - 1.66 * y;
  const b = 0.115 - 0.91 * y;
  return a <= 0 ? 12 : (Math.sqrt(b * b + 0.648 * a * y) - b) / (2 * a);
}

// AgX log exposure and fitted contrast curve. Output is perceptual, so
// the display-ready LUT needs no further OETF in the final pass.
function agx(linear: number) {
  const x = Math.max(0, Math.min(1, (Math.log2(Math.max(linear, 1 / 8192)) + 12.07) / 16.5));
  return (((((15.5 * x - 40.14) * x + 31.96) * x - 6.868) * x + 0.4298) * x + 0.1191) * x - 0.00232;
}

export function filmStock() {
  const n = gradeSize;
  const bytes = new Uint8ClampedArray(n ** 3 * 4);
  const scene = Float64Array.from({ length: n }, (_, i) => exposure(i / (n - 1)));
  let i = 0;
  for (let b = 0; b < n; b++)
    for (let g = 0; g < n; g++)
      for (let r = 0; r < n; r++) {
        const light = (0.27 * r + 0.58 * g + 0.15 * b) / (n - 1);
        const red = scene[r]!, green = scene[g]!, blue = scene[b]!;
        // Inset before the log transform so bright, saturated colours
        // travel towards white together. Restore primaries after the fit.
        const x = agx(0.842479 * red + 0.078434 * green + 0.079224 * blue);
        const y = agx(0.042328 * red + 0.878469 * green + 0.079166 * blue);
        const z = agx(0.042376 * red + 0.078434 * green + 0.879143 * blue);
        const a = 1.196879 * x - 0.098021 * y - 0.09903 * z;
        const d = -0.052897 * x + 1.151904 * y - 0.098961 * z;
        const e = -0.052972 * x - 0.098043 * y + 1.151074 * z;
        const grey = 0.27 * a + 0.58 * d + 0.15 * e;
        const toe = 1 - range(grey, 0.06, 0.31);
        const high = range(grey, 0.626, 0.984);
        const mid = grey + (grey - 0.31) * 0.149 * (1 - high);
        // Keep the hue of neon, compress chroma as any channel runs out
        // of headroom and hold a small blue bias in the darkest stops.
        // Compress all three channels along the same hue vector. A smooth
        // knee keeps a cold flash blue and preserves amber in the lantern
        // even as the leading channel runs out of display headroom.
        const base = Math.min(.991, mid + .028 * toe);
        const headroom = Math.max(.001, .995 - base);
        const chroma = Math.max(.0001, Math.max(a, d, e) - grey);
        const target = 1.21 - .104 * high;
        const excess = Math.max(0, target * chroma / headroom - .74);
        const saturation = target - headroom * excess * excess / ((.26 + excess) * chroma);
        bytes[i++] = 255 * Math.max(0.015, base + saturation * (a - grey) + 0.004 * high);
        bytes[i++] = 255 * Math.max(0.022, base + saturation * (d - grey) + 0.01 * toe);
        bytes[i++] = 255 * Math.max(0.028, base + saturation * (e - grey) + 0.018 * toe - 0.007 * high);
        bytes[i++] = light * 255;
      }
  return new Uint8Array(bytes.buffer);
}

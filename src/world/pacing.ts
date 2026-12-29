import type { Antialias, GraphicsMode } from './state';

// High anti-aliasing samples thin silhouettes above native resolution.
// Back off as pacing drops and skip supersampling in Eco.
// Limit the extra memory on large canvases and never resize terminal text.
export function sceneScale(
  mode: Antialias,
  scale: number,
  focus: number,
  w: number,
  h: number,
  maxSize: number,
) {
  if (focus > 0) return 1;
  if (mode !== 'high' || scale <= 0.78) return scale;
  const budget = Math.min(Math.sqrt(3_800_000 / (w * h)), maxSize / Math.max(w, h));
  return Math.max(scale, Math.min(budget, scale + (scale - 0.78) * 1.5));
}

const minScale = 0.56;

// Keep a complete timing window for F9, even in manual modes. A sustained
// overload needs a faster response than the ordinary two-window adjustment.
export class FramePacing {
  private samples: number[] = [];
  private slow = 0;
  private stable = 0;
  private overloaded = 0;
  private fastest = Infinity;
  private mode: GraphicsMode = 'auto';
  scale = 1;
  startMeasurement() {
    // Exclude title-screen shader stalls from the first gameplay report.
    // The current quality and overload streak still describe this GPU.
    this.samples.length = 0;
  }
  private reset() {
    this.samples.length = this.stable = this.slow = this.overloaded = 0;
    this.fastest = Infinity;
  }
  setMode(mode: GraphicsMode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.scale = mode === 'eco' ? 0.7 : 1;
    this.reset();
  }
  resize(previousPixels: number, pixels: number) {
    // A window of slow ultrawide frames must not downscale a smaller view.
    // On shrink, spend at most the previous pixel budget in Auto.
    this.reset();
    if (this.mode === 'auto' && pixels > 0 && pixels < previousPixels)
      this.scale = Math.min(1, this.scale * Math.sqrt(previousPixels / pixels));
  }
  observe(ms: number, fixed = false) {
    if (ms <= 0 || !Number.isFinite(ms)) return;
    const adaptive = this.mode === 'auto' && !fixed;
    // At 4 fps it would take half a minute to lower the resolution once.
    // Require six consecutive misses. Use their shortest interval so a
    // single shader compile or a suspended tab cannot set the new scale.
    if (adaptive && this.scale > minScale && ms >= 50) {
      this.fastest = Math.min(this.fastest, ms);
      if (++this.overloaded === 6) {
        this.scale = this.fastest >= 100 || this.scale <= 0.7 ? minScale : 0.7;
        this.overloaded = this.stable = this.slow = 0;
        this.fastest = Infinity;
      }
    } else {
      this.overloaded = 0;
      this.fastest = Infinity;
    }
    const a = this.samples;
    a.push(ms);
    if (a.length < 60) return;
    a.sort((x, y) => x - y);
    const mean = a.reduce((sum, t) => sum + t, 0) / a.length;
    const p95 = a[56]!,
      peak = a[59]!;
    a.length = 0;
    if (adaptive) {
      this.slow = mean > 17.55 && p95 > 24 ? this.slow + 1 : 0;
      this.stable = mean < 17.7 && p95 < 19 ? this.stable + 1 : 0;
      if (this.slow >= 2) {
        this.scale = Math.max(minScale, this.scale - 0.11);
        this.slow = 0;
      } else if (this.stable >= 6) {
        this.scale = Math.min(1, this.scale + 0.055);
        this.stable = 0;
      }
    }
    return `${Math.round(1000 / mean)} fps  ${mean.toFixed(1)} ms  p95 ${p95.toFixed(1)}  max ${Math.round(peak)}`;
  }
}

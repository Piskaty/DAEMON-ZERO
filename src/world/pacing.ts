import type { Antialias } from './state';

// High spends spare frame time sampling thin silhouettes above native
// resolution. Back off as pacing drops and respect the Eco ceiling.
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

// Use entire sampling windows to avoid chasing individual dropped frames.
// A manual economy cap stays in effect across changes in scene complexity.
export class FramePacing {
  private samples: number[] = [];
  private slow = 0;
  private stable = 0;
  private ceiling = 1;
  scale = 1;
  toggle() {
    this.setEconomy(this.ceiling === 1);
  }
  setEconomy(on: boolean) {
    if (this.ceiling === (on ? 0.7 : 1)) return;
    this.scale = this.ceiling = on ? 0.7 : 1;
    this.samples.length = this.stable = this.slow = 0;
  }
  resize(previousPixels: number, pixels: number) {
    // A window of slow ultrawide frames must not downscale a smaller view.
    // On shrink, spend at most the previous pixel budget, within the G cap.
    this.samples.length = this.stable = this.slow = 0;
    if (pixels > 0 && pixels < previousPixels)
      this.scale = Math.min(this.ceiling, this.scale * Math.sqrt(previousPixels / pixels));
  }
  observe(ms: number, fixed = false) {
    if (ms <= 0 || ms > 250) return;
    const a = this.samples;
    a.push(ms);
    if (a.length < 60) return;
    a.sort((x, y) => x - y);
    const mean = a.reduce((sum, t) => sum + t, 0) / a.length;
    const p95 = a[56]!,
      peak = a[59]!;
    a.length = 0;
    if (!fixed) {
      this.slow = mean > 17.55 && p95 > 24 ? this.slow + 1 : 0;
      this.stable = mean < 17.7 && p95 < 19 ? this.stable + 1 : 0;
      if (this.slow >= 2) {
        this.scale = Math.max(0.56, this.scale - 0.11);
        this.slow = 0;
      } else if (this.stable >= 6) {
        this.scale = Math.min(this.ceiling, this.scale + 0.055);
        this.stable = 0;
      }
    }
    return `${Math.round(1000 / mean)} fps  ${mean.toFixed(1)} ms  p95 ${p95.toFixed(1)}  max ${Math.round(peak)}`;
  }
}

import type { AsciiFramebuffer } from '../tui/framebuffer';
import type { FrameDamage } from '../tui/damage';
import type { GridMetrics } from '../tui/grid';
import type { TuiTheme } from '../tui/palette';

export type RenderMode = 'auto' | 'webgl2' | 'canvas2d';
export type BackendName = 'webgl2' | 'canvas2d';

// Cached, unmounted artwork. A short strip is anchored at the bottom of the
// display. The apartment and open menus use the whole view.
export interface HudFrame {
  readonly pixels: HTMLCanvasElement;
  readonly changed: boolean;
}

export interface RenderMetrics {
  readonly cols: number;
  readonly rows: number;
  readonly cellW: number;
  readonly cellH: number;
  readonly dpr: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly viewportW: number;
  readonly viewportH: number;
}

export interface RenderStats {
  readonly backend: BackendName;
  readonly drawCalls: number;
  readonly uploadedCells: number;
  readonly lastFrameMs: number;
}

export interface Renderer {
  readonly name: BackendName;
  attach(canvas: HTMLCanvasElement, metrics: GridMetrics, theme: TuiTheme): boolean;
  resize(metrics: GridMetrics): void;
  setTheme(theme: TuiTheme): void;
  rebuildAtlas(): void;
  render(fb: AsciiFramebuffer, damage: FrameDamage): RenderStats;
  dispose(): void;
}

export type CrtTintMode = 'primary' | 'alternate' | 'mono';

export interface CrtSettings {
  enabled: boolean;
  scanlines: number; // 0..55
  pitch: number;     // 2..8
  grain: number;     // 0..18
  grainRate: number; // 0..24
  vignette: number;  // 0..45
  glitches: number;  // 0..100
  tint: number;      // 0..40
  tintMode: CrtTintMode;
  reducedMotion: boolean;
}

export const DEFAULT_CRT_SETTINGS: CrtSettings = {
  enabled: true,
  scanlines: 9,
  pitch: 2,
  grain: 3,
  grainRate: 18,
  vignette: 12,
  glitches: 5,
  tint: 6,
  tintMode: 'primary',
  reducedMotion: false,
};

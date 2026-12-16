import { GpuProfiler } from './gpuProfiler';
import type { AsciiFramebuffer } from '../tui/framebuffer';
import type { FrameDamage } from '../tui/damage';
import type { GridMetrics } from '../tui/grid';
import type { TuiTheme } from '../tui/palette';
import { Canvas2DRenderer } from './canvas2d';
import { TerminalPass } from './crt';
import { WebGL2Renderer } from './webgl2';
import type { BackendName, CrtSettings, HudFrame, Renderer, RenderMode, RenderStats } from './types';

export class RendererManager {
  profiler?: GpuProfiler;
  readonly terminal = new TerminalPass();
  private container: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private renderer: Renderer | null = null;
  private mode: RenderMode = 'auto';
  private metrics: GridMetrics | null = null;
  private theme: TuiTheme | null = null;
  private lastStats: RenderStats = {
    backend: 'canvas2d',
    drawCalls: 0,
    uploadedCells: 0,
    lastFrameMs: 0,
  };

  attach(
    container: HTMLElement,
    metrics: GridMetrics,
    theme: TuiTheme,
    mode: RenderMode = 'auto',
  ): BackendName {
    this.container = container;
    this.metrics = metrics;
    this.theme = theme;
    this.mode = mode;
    return this.createBackend(mode);
  }

  get gridGL() {
    return this.renderer instanceof WebGL2Renderer ? this.renderer : null;
  }

  get activeBackend(): BackendName {
    return this.renderer?.name ?? 'canvas2d';
  }

  get currentMode(): RenderMode {
    return this.mode;
  }

  get stats(): RenderStats {
    return this.lastStats;
  }

  getCanvas(): HTMLCanvasElement | null {
    return this.canvas;
  }

  setMode(mode: RenderMode): BackendName {
    this.mode = mode;
    if (!this.container || !this.metrics || !this.theme) return this.activeBackend;
    return this.createBackend(mode);
  }

  private createBackend(mode: RenderMode): BackendName {
    if (!this.container || !this.metrics || !this.theme) return 'canvas2d';

    this.profiler?.dispose();
    this.profiler = undefined;
    this.terminal.dispose();
    this.renderer?.dispose();
    if (this.canvas && this.canvas.parentElement === this.container) {
      this.container.removeChild(this.canvas);
    }

    const mountCanvas = (): HTMLCanvasElement => {
      const c = document.createElement('canvas');
      c.className = 'tui-canvas';
      c.setAttribute('data-testid', 'tui-canvas');
      this.container!.insertBefore(c, this.container!.firstChild);
      this.canvas = c;
      return c;
    };

    if (mode === 'auto' || mode === 'webgl2') {
      const c = mountCanvas();
      const glRenderer = new WebGL2Renderer(() => {
        // Fallback smoothly to Canvas2D if WebGL context is ever lost
        this.createBackend('canvas2d');
      });
      if (glRenderer.attach(c, this.metrics, this.theme) && this.terminal.attach(glRenderer.context!)) {
        this.renderer = glRenderer;
        this.profiler = new GpuProfiler(glRenderer.context!);
        return 'webgl2';
      }
      // Failed WebGL2 init -> swap fresh canvas for Canvas2D
      glRenderer.dispose();
      if (c.parentElement === this.container) {
        this.container.removeChild(c);
      }
    }

    const c2d = mountCanvas();
    const c2dRenderer = new Canvas2DRenderer(this.terminal);
    c2dRenderer.attach(c2d, this.metrics, this.theme);
    this.renderer = c2dRenderer;
    return 'canvas2d';
  }

  resize(metrics: GridMetrics): void {
    this.metrics = metrics;
    this.renderer?.resize(metrics);
  }

  setTheme(theme: TuiTheme): void {
    this.theme = theme;
    this.renderer?.setTheme(theme);
  }

  rebuildAtlas(): void {
    this.renderer?.rebuildAtlas();
  }

  render(fb: AsciiFramebuffer, damage: FrameDamage, settings: CrtSettings, now: number, trace: number, hud?: HudFrame): RenderStats {
    if (!this.renderer || !this.theme) return this.lastStats;
    this.profiler?.phase('tui');
    this.lastStats = this.renderer.render(fb, damage);
    if (this.renderer instanceof Canvas2DRenderer) {
      this.renderer.present(settings, now, trace, hud);
    } else {
      this.profiler?.phase('post');
      this.terminal.render(settings, this.theme, now, trace, hud);
    }
    return this.lastStats;
  }

  dispose(): void {
    this.profiler?.dispose();
    this.profiler = undefined;
    this.terminal.dispose();
    this.renderer?.dispose();
    if (this.canvas && this.canvas.parentElement) {
      this.canvas.parentElement.removeChild(this.canvas);
    }
    this.renderer = null;
    this.canvas = null;
    this.container = null;
  }
}

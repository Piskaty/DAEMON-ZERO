import type { SceneData } from './build';
import { expandScene, type ScenePacket } from './sceneTransfer';

// Start during boot. Only the GPU upload, fonts and live game state need
// the window. Release the worker's temporary geometry as soon as it posts.
export class Preparation {
  private worker?: Worker;
  private started = performance.now();
  private cancelled = false;
  private building = false;
  private watchdog?: number;
  scene?: SceneData;
  failed = false;
  label = '';

  // Give the worker a head start before submitting all the GL programs.
  // Cap the wait so a slow module download can overlap shader compilation.
  get mayCompile() {
    return !this.worker || this.building || performance.now() - this.started >= 250;
  }

  constructor() {
    try {
      const worker = (this.worker = new Worker(new URL('./build.worker.ts', import.meta.url), {
        type: 'module',
      }));
      // Shader compilation can block the event loop for several seconds.
      // One overdue timeout may kill the worker before a queued message
      // reaches us. Count eight one-second checks and keep immediate onerror.
      let checks = 8;
      const check = () => {
        if (this.worker !== worker) return;
        if (--checks === 0) void this.fallback();
        else this.watchdog = window.setTimeout(check, 1000);
      };
      this.watchdog = window.setTimeout(check, 1000);
      worker.onmessage = (event: MessageEvent<ScenePacket | null>) => {
        if (this.worker !== worker) return;
        if (event.data === null) {
          this.building = true;
          return;
        }
        window.clearTimeout(this.watchdog);
        worker.terminate();
        this.worker = undefined;
        this.finish(expandScene(event.data), 'worker');
      };
      worker.onerror = worker.onmessageerror = (e: Event) => {
        e.preventDefault();
        if (this.worker === worker) void this.fallback();
      };
      worker.postMessage('world');
    } catch {
      void this.fallback();
    }
  }
  private finish(scene: SceneData, path: string) {
    this.scene = scene;
    this.label = `${path} ${Math.round(performance.now() - this.started)} ms`;
  }
  private async fallback() {
    window.clearTimeout(this.watchdog);
    this.worker?.terminate();
    this.worker = undefined;
    try {
      const { prepareScene } = await import('./build');
      if (this.cancelled) return;
      const scene = await prepareScene();
      if (!this.cancelled) this.finish(scene, 'local');
    } catch (error) {
      this.failed = true;
      console.error('Scene preparation failed', error);
    }
  }
  dispose() {
    this.cancelled = true;
    window.clearTimeout(this.watchdog);
    this.worker?.terminate();
    this.worker = undefined;
    this.scene = undefined;
  }
}

// The production page can start the same small module while the larger
// game and shader chunks are still on the wire. Take ownership once.
// The elapsed label includes this lead time, even on a slow connection.
let early = import.meta.env?.PROD && typeof Worker !== 'undefined' && typeof WebGL2RenderingContext !== 'undefined'
  ? new Preparation() : undefined;

export function claimPreparation() {
  const scene = early ?? new Preparation();
  early = undefined;
  return scene;
}

export function discardPreparation() {
  early?.dispose();
  early = undefined;
}

import type { SceneData } from './build';
import { expandScene, type ScenePacket } from './sceneTransfer';

// Start during boot. Only the GPU upload, fonts and live game state need
// the window. Release the worker's temporary geometry as soon as it posts.
export class Preparation {
  private worker?: Worker;
  private started = performance.now();
  private cancelled = false;
  private watchdog?: number;
  scene?: SceneData;
  failed = false;
  label = '';
  constructor() {
    try {
      const worker = (this.worker = new Worker(new URL('./build.worker.ts', import.meta.url), {
        type: 'module',
      }));
      this.watchdog = window.setTimeout(() => {
        if (this.worker === worker) void this.fallback();
      }, 8000);
      worker.onmessage = (event: MessageEvent<ScenePacket>) => {
        if (this.worker !== worker) return;
        window.clearTimeout(this.watchdog);
        worker.terminate();
        this.worker = undefined;
        this.finish(expandScene(event.data), 'worker');
      };
      worker.onerror = worker.onmessageerror = (e: Event) => {
        e.preventDefault();
        if (this.worker === worker) void this.fallback();
      };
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

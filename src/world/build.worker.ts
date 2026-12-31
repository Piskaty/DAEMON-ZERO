import { prepareScene, buffers, dressRoom } from './build';
import { compactScene } from './sceneTransfer';

function staticLayers() {
  let started!: () => void;
  const ready = new Promise<void>((resolve) => { started = resolve; });
  const pixels = new Promise<Uint8Array | undefined>((resolve) => {
    try {
      const worker = new Worker(new URL('./materials.worker.ts', import.meta.url), { type: 'module' });
      const timeout = setTimeout(finish, 1500);
      function finish(pixels?: Uint8Array) {
        clearTimeout(timeout);
        worker.terminate();
        started();
        resolve(pixels);
      }
      worker.onmessage = (e: MessageEvent<Uint8Array | null>) => {
        if (e.data === null) started();
        else finish(e.data);
      };
      worker.onerror = worker.onmessageerror = (e: Event) => {
        e.preventDefault();
        finish();
      };
    } catch {
      // Some browser policies allow the parent but block nested workers.
      started();
      resolve(undefined);
    }
  });
  return { ready, pixels };
}

declare const __APARTMENT_LABELS__: string[];
type Dressing = ReturnType<typeof dressRoom>;

function furnishings() {
  const labels = __APARTMENT_LABELS__;
  if (!labels.length || (navigator.hardwareConcurrency || 1) < 4) return;
  const part = new Promise<Dressing | undefined>(resolve => {
    try {
      // Reuse this module and the browser's code cache. Only the 'world'
      // job may create helpers. A 'dress' job always terminates here.
      const worker = new Worker(self.location.href, { type: 'module' });
      const limit = setTimeout(finish, 1500);
      function finish(result?: Dressing) {
        clearTimeout(limit);
        worker.terminate();
        resolve(result);
      }
      worker.onmessage = (e: MessageEvent<Dressing>) => finish(e.data);
      worker.onerror = worker.onmessageerror = (e: Event) => { e.preventDefault(); finish(); };
      worker.postMessage('dress');
    } catch { resolve(undefined); }
  });
  return { part, labels };
}

self.onmessage = (event: MessageEvent<'world' | 'dress'>) => {
  self.onmessage = null;
  if (event.data === 'dress') {
    const part = dressRoom(__APARTMENT_LABELS__);
    self.postMessage(part, { transfer: [part.vertices, part.sides.buffer, part.mirror.buffer, part.solid.buffer] });
    return;
  }
  const building = prepareScene(staticLayers(), furnishings());
  self.postMessage(null);
  void building.then(scene => {
    const packet = compactScene(scene);
    self.postMessage(packet, { transfer: buffers(packet) });
  }).catch(error => {
    // Surface worker failures to the existing main-thread fallback.
    setTimeout(() => { throw error; });
  });
};

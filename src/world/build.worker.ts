import { prepareScene, buffers } from './build';

function staticLayers() {
  return new Promise<Uint8Array | undefined>((resolve) => {
    try {
      const worker = new Worker(new URL('./materials.worker.ts', import.meta.url), { type: 'module' });
      const timeout = setTimeout(finish, 1500);
      function finish(pixels?: Uint8Array) {
        clearTimeout(timeout);
        worker.terminate();
        resolve(pixels);
      }
      worker.onmessage = (e: MessageEvent<Uint8Array>) => finish(e.data);
      worker.onerror = worker.onmessageerror = (e: Event) => {
        e.preventDefault();
        finish();
      };
    } catch {
      // Some browser policies allow the parent but block nested workers.
      resolve(undefined);
    }
  });
}

void prepareScene(staticLayers())
  .then((scene) => {
    self.postMessage(scene, { transfer: buffers(scene) });
  })
  .catch((error) => {
    // Surface worker failures to the existing main-thread fallback.
    setTimeout(() => {
      throw error;
    });
  });

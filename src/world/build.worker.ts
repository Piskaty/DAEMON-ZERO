import { prepareScene, buffers } from './build';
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

const building = prepareScene(staticLayers());
self.postMessage(null); // The lighting fetch and nested layer worker have started.
void building
  .then((scene) => {
    const packet = compactScene(scene);
    self.postMessage(packet, { transfer: buffers(packet) });
  })
  .catch((error) => {
    // Surface worker failures to the existing main-thread fallback.
    setTimeout(() => {
      throw error;
    });
  });

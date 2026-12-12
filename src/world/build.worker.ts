import { buildScene, buffers } from './build';

const scene = buildScene();
self.postMessage(scene, { transfer: buffers(scene) });

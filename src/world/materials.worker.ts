import { makeMaterials } from './materials';

// Static layers need no geometry. The build worker fills the contact layer
// once its receiver bake is ready. Both transfers move the same ArrayBuffer.
const pixels = makeMaterials();
self.postMessage(pixels, { transfer: [pixels.buffer] });

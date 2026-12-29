import { layers, runningWater } from './sinkWave';

const samples = layers.map(([layer, seconds]) => runningWater(layer, seconds));
self.postMessage(samples, { transfer: samples.map(clip => clip.buffer) });

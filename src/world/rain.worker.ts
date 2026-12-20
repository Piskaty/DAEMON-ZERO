import { Runoff } from './runoff';
import type { RainJob } from './rainQueue';

const simulation = new Runoff();
self.onmessage = ({ data }: MessageEvent<RainJob>) => {
  const { seed, time, rain, wind, buffer } = data;
  simulation.instances = buffer;
  const count = simulation.update(seed, time, rain, wind) ? simulation.visible : -1;
  self.postMessage({ buffer, count }, { transfer: [buffer.buffer] });
};

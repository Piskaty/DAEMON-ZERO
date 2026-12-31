import { ambience, type Ambience } from './ambience';

self.onmessage = ({ data }: MessageEvent<{ id: number; kind: Ambience; rate: number }>) => {
  const channels = ambience(data.kind, data.rate);
  self.postMessage({ id: data.id, channels }, { transfer: channels.map(c => c.buffer) });
};

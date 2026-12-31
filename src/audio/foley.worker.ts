import { excitation, foleyCues, roomNoise, skinGrain, variations, type Foley } from './foley';

// Give the main thread the first rain, train and control contacts before
// tackling long breathing, motor and purr cycles. A cue needed before its
// batch arrives can still render immediately, including with blocked workers.
const opening = new Set<Foley>(['pane', 'wheel', 'relay', 'switch', 'detent', 'cloth', 'wood', 'buzz', 'warning']);
function prepare(first: boolean) {
  const dry: Record<string, Float32Array> = {};
  for (const name of foleyCues) {
    if (opening.has(name) !== first) continue;
    for (let i = 0; i < variations(name); i++) dry[name + i] = excitation(name, 37 + i * 23);
  }
  if (!first) dry.friction = skinGrain();
  self.postMessage({ dry, done: !first }, { transfer: Object.values(dry).map(clip => clip.buffer) });
}
self.onmessage = ({ data: rate }: MessageEvent<number>) => {
  const noise = roomNoise(rate);
  self.postMessage(noise, { transfer: [noise.pcm.buffer] });
  prepare(true);
  prepare(false);
};

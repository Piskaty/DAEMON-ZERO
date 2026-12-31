import { ambience, type Ambience, type Stereo } from './ambience';

// A room and a deck opened by the same gesture share one short-lived
// worker. Acoustics and music still have independent contexts and rates.
let worker: Worker | undefined;
let serial = 0;
const waiting = new Map<number, (channels?: Stereo) => void>();

function stop() {
  worker?.terminate();
  worker = undefined;
  for (const complete of waiting.values()) complete();
  waiting.clear();
}

function request(kind: Ambience, rate: number) {
  return new Promise<Stereo | undefined>(resolve => {
    const id = serial++;
    waiting.set(id, resolve);
    try {
      if (!worker) {
        const job = worker = new Worker(new URL('./ambience.worker.ts', import.meta.url), { type: 'module' });
        job.onmessage = ({ data }: MessageEvent<{ id: number; channels: Stereo }>) => {
          if (job !== worker) return;
          waiting.get(data.id)?.(data.channels);
          waiting.delete(data.id);
          if (!waiting.size) stop();
        };
        job.onerror = job.onmessageerror = (event: Event) => {
          event.preventDefault();
          if (job === worker) stop();
        };
      }
      worker.postMessage({ id, kind, rate });
    } catch { stop(); }
  });
}

export async function renderAmbience(ctx: AudioContext, kind: Ambience) {
  const rate = ctx.sampleRate;
  // Local playback remains available with a blocked worker or a lost tab.
  const channels = await request(kind, rate) ?? ambience(kind, rate);
  const buffer = ctx.createBuffer(2, channels[0].length, rate);
  for (let ear = 0; ear < 2; ear++) buffer.getChannelData(ear).set(channels[ear]!);
  return buffer;
}

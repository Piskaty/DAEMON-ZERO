import { excitation, foleyRate, roomNoise, skinGrain, variations, type Foley } from './foley';

// A sprite contains equally spaced alternate takes. The projector shares
// one file across four different cues and uses a fixed slot for each.
type Recording = [id: string, level: number, dry: number, span?: number, slot?: number];
const details: Partial<Record<Foley, Recording>> = {
  wood: ['board-a', .64, .28],
  cloth: ['sleeve', .462, .51, .58],
  breath: ['breath', .67, .54],
  brush: ['fur-a', 2.26, .36],
  blinds: ['blinds', .54, .72],
  pour: ['pour', .92, .154],
  sip: ['sip', .893, .178],
  purr: ['purr', .749, .433],
  trill: ['trill', .573, .21],
  swipe: ['swipe', .89, .26],
  shutter: ['shutter', .94, .36],
  eject: ['eject', .69, .52],
  print: ['paper', .444, .29, .57],
  pressure: ['pressure', .77, .97, .57],
  spray: ['spray', .54, .83, 2.96],
  toggle: ['gate', .76, .58, .49, 0],
  iris: ['gate', .46, .628, .49, 1],
  load: ['gate', .68, .77, .49, 3],
  unload: ['gate', .605, .84, .49, 2],
};

export const recordings = new Set(['board-b', 'fur-b', ...Object.values(details).map(([id]) => id)]);

type Batch = ReturnType<typeof roomNoise> | { dry: Record<string, Float32Array>; done: boolean };

export class FoleyBank {
  private worker?: Worker;
  private prepared: Record<string, Float32Array> = {};
  private clips = new Map<string, AudioBuffer>();
  private previous: Partial<Record<Foley, number>> = {};

  constructor(private ctx: AudioContext, private samples: Map<string, AudioBuffer>,
    ready: (noise: AudioBuffer, seed: number) => void) {
    let offered = false;
    const accept = ({ pcm, seed }: ReturnType<typeof roomNoise>) => {
      if (offered) return;
      offered = true;
      const buffer = ctx.createBuffer(1, pcm.length, ctx.sampleRate);
      buffer.getChannelData(0).set(pcm);
      ready(buffer, seed);
    };
    const fallback = () => {
      this.stopWorker();
      if (!offered) accept(roomNoise(ctx.sampleRate));
    };
    try {
      const worker = this.worker = new Worker(new URL('./foley.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<Batch>) => {
        if (this.worker !== worker) return;
        if ('pcm' in data) return accept(data);
        Object.assign(this.prepared, data.dry);
        for (const key of this.clips.keys()) delete this.prepared[key];
        if (data.done) this.stopWorker();
      };
      worker.onerror = worker.onmessageerror = (event: Event) => {
        event.preventDefault();
        if (this.worker === worker) fallback();
      };
      worker.postMessage(ctx.sampleRate);
    } catch { fallback(); }
  }

  private stopWorker() {
    this.worker?.terminate();
    this.worker = undefined;
  }

  private clip(key: string, render: () => Float32Array) {
    let clip = this.clips.get(key);
    if (!clip) {
      // Playback must also work on the first frame and with workers blocked.
      const samples = this.prepared[key] ?? render();
      clip = this.ctx.createBuffer(1, samples.length, foleyRate);
      clip.getChannelData(0).set(samples);
      this.clips.set(key, clip);
      delete this.prepared[key];
    }
    return clip;
  }

  fixed(name: 'bell' | 'tip') {
    return this.clip(name + '0', () => excitation(name, 37));
  }

  friction() {
    return this.clip('friction', skinGrain);
  }

  trigger(name: Foley, output: GainNode, when: number, pitch: number, random: number, detach: () => void) {
    const count = name === 'cloth' ? 6 : variations(name);
    const last = this.previous[name];
    const variant = last === undefined ? Math.floor(random * count)
      : (last + 1 + Math.floor(random * (count - 1))) % count;
    this.previous[name] = variant;
    const detail = details[name];
    const sample = detail && this.samples.get(
      name === 'wood' && variant === 1 ? 'board-b' :
      name === 'brush' && variant === 1 ? 'fur-b' : detail[0]);

    // Give each layer its native sample rate. Web Audio resamples and
    // sums the two on the audio thread, before the shared acoustic path.
    let pending = 0;
    const play = (buffer: AudioBuffer, level: number, offset = 0, duration?: number) => {
      const src = this.ctx.createBufferSource(), gain = this.ctx.createGain();
      src.buffer = buffer;
      src.playbackRate.value = pitch;
      gain.gain.value = level;
      if (offset > 0) {
        gain.gain.setValueAtTime(0, when);
        gain.gain.linearRampToValueAtTime(level, when + .004);
      }
      src.connect(gain).connect(output);
      pending++;
      src.onended = () => {
        gain.disconnect();
        if (--pending === 0) detach();
      };
      src.start(when, offset, duration);
    };
    if (sample && detail) {
      const span = detail[3];
      const offset = span ? span * (detail[4] ?? variant) : name === 'wood' ? .037 : name === 'sip' ? .092 : 0;
      play(sample, detail[1], offset, span);
    }
    const take = variant % variations(name);
    const dry = this.clip(name + take, () => excitation(name, 37 + take * 23));
    play(dry, sample && detail ? detail[2] : name === 'purr' ? .47 : 1);
  }

  dispose() {
    this.stopWorker();
    this.prepared = {};
    this.clips.clear();
  }
}

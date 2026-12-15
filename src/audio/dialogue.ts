import recordings from './voices.json';

type Channel = 'room' | 'phone' | 'radio' | 'tape' | 'door';
const available = new Set(recordings);

export function hasRecording(id?: string): id is string {
  return !!id && available.has(id);
}

// Keep the dry masters outside Vite's public directory. Decode only the lines
// the player reaches, with one foreground voice across the room and terminal.
export class Dialogue {
  private cache = new Map<string, Promise<AudioBuffer>>();
  private alternates = new Set<string>();
  private generation = 0;
  private queue: { channel: Channel; key: string }[] = [];
  private busy = false;
  private current?: { source: AudioBufferSourceNode; gain: GainNode };

  constructor(private context: () => AudioContext | null) {}

  private load(ctx: AudioContext, id: string) {
    let clip = this.cache.get(id);
    if (!clip) {
      clip = fetch(`/audio/dialogue/en/${id}.mp3`)
        .then((response) => {
          if (!response.ok) throw Error(response.statusText);
          return response.arrayBuffer();
        })
        .then((bytes) => ctx.decodeAudioData(bytes));
      this.cache.set(id, clip);
      if (this.cache.size > 10) this.cache.delete(this.cache.keys().next().value!);
      clip.catch(() => {
        if (this.cache.get(id) === clip) this.cache.delete(id);
      });
    }
    return clip;
  }

  stop() {
    this.generation++;
    this.queue.length = 0;
    this.busy = false;
    if (!this.current) return;
    const { source, gain } = this.current;
    const now = source.context.currentTime;
    gain.gain.setTargetAtTime(0, now, 0.008);
    source.stop(now + 0.04);
    this.current = undefined;
  }

  play(channel: Channel, ...lines: string[]) {
    this.stop();
    this.append(channel, ...lines);
  }

  append(channel: Channel, ...lines: string[]) {
    for (const key of lines) if (hasRecording(key)) this.queue.push({ channel, key });
    if (this.busy || !this.queue.length) return;
    const ctx = this.context();
    if (!ctx || document.hidden) return this.stop();
    this.busy = true;
    const version = this.generation;
    const next = async () => {
      if (version !== this.generation) return;
      const step = this.queue.shift();
      if (!step) {
        this.busy = false;
        return;
      }
      const { channel, key } = step;
      const alternate = key + '_b';
      const id = this.alternates.has(key) ? alternate : key;
      try {
        const buffer = await this.load(ctx, id);
        if (version !== this.generation) return;
        if (document.hidden) return this.stop();
        if (hasRecording(alternate)) {
          if (id === key) this.alternates.add(key);
          else this.alternates.delete(key);
        }
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        gain.gain.value = 0.58;
        source.buffer = buffer;
        // Kieran is physically present, even while speaking into the handset.
        if (channel === 'room' || (channel === 'phone' && id.startsWith('kieran_'))) {
          source.connect(gain);
        } else {
          const high = ctx.createBiquadFilter(), low = ctx.createBiquadFilter();
          high.type = 'highpass';
          high.frequency.value = channel === 'phone' ? 270 : 110;
          low.frequency.value = { phone: 4300, tape: 6100, radio: 5200, door: 1850 }[channel];
          source.connect(high).connect(low).connect(gain);
        }
        gain.connect(ctx.destination);
        source.onended = () => {
          gain.disconnect();
          if (version !== this.generation) return;
          this.current = undefined;
          void next();
        };
        source.start();
        this.current = { source, gain };
        const upcoming = this.queue[0]?.key;
        if (upcoming) void this.load(ctx, this.alternates.has(upcoming) ? upcoming + '_b' : upcoming);
      } catch {
        // A missing recording must never block the next subtitle or player input.
        void next();
      }
    };
    void next();
  }
}

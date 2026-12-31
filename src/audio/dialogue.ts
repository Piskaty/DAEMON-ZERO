import recordings from './voices.json';

export type Channel = 'room' | 'phone' | 'radio' | 'tape' | 'door';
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
  private current?: { source: AudioBufferSourceNode; gain: GainNode; since: number; channel: Channel };
  private foreground = '';
  // The apartment can attach a moving spatial voice to the same context.
  // Desktop and the illustrated fallback continue to use dry masters.
  route?: (gain: GainNode, channel: Channel, key: string) => (() => void) | undefined;

  get speaking() {
    return this.busy;
  }

  // Loading, queued and scheduled clips aren't audible yet. The same
  // AudioContext clock drives the start time and the visible subtitle.
  get playing() {
    const live = this.current;
    return live && live.source.context.currentTime >= live.since ? this.foreground : '';
  }

  // Meter the take itself so the telephone display follows pauses and
  // alternate lines, even when the spatial mix or the listener moves.
  level(channel?: Channel) {
    const live = this.current, buffer = live?.source.buffer;
    if (!live || !buffer?.getChannelData || (channel && channel !== live.channel)) return 0;
    const rate = buffer.sampleRate;
    const end = Math.floor((live.source.context.currentTime - live.since) * rate);
    if (end <= 0 || end > buffer.length) return 0;
    const samples = buffer.getChannelData(0);
    const window = Math.ceil(rate * .044), stride = Math.max(1, Math.floor(rate / 10000));
    let sum = 0;
    for (let i = Math.max(0, end - window); i < end; i += stride) sum += samples[i]! ** 2;
    const rms = Math.sqrt(sum * stride / window);
    return Math.max(0, Math.min(1, (rms - .007) * 3.94));
  }

  pending(key: string) {
    return (this.foreground === key && !this.playing) || this.queue.some(line => line.key === key);
  }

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
    this.foreground = '';
    if (!this.current) return;
    const { source, gain } = this.current;
    const now = source.context.currentTime;
    gain.gain.setTargetAtTime(0, now, 0.008);
    source.stop(now + 0.04);
    this.current = undefined;
  }

  play(channel: Channel, ...lines: string[]) {
    if (channel === 'phone' && this.busy) {
      const call = lines[0] ?? '';
      if (call.endsWith('_call') && this.foreground.startsWith('kieran_night_') && this.current) {
        this.queue.length = 0;
        this.append(channel, ...lines);
        this.yieldAtPause();
        return;
      }
      const reply = /^kieran_(\d\d)_[ab]$/.exec(call);
      if (reply && (this.queue.at(-1)?.key ?? this.foreground).endsWith('_' + reply[1] + '_call')) {
        this.append(channel, ...lines);
        return;
      }
    }
    this.stop();
    this.append(channel, ...lines);
  }

  // Accept the call immediately. Let the current sentence finish, or
  // yield inside a real pause in the approved take. Never cut a syllable.
  private yieldAtPause() {
    const live = this.current;
    const audio = live?.source.buffer;
    if (!live || !audio?.getChannelData) return;
    const samples = audio.getChannelData(0), rate = audio.sampleRate;
    const now = live.source.context.currentTime;
    const first = Math.max(0, Math.round((now - live.since) * rate));
    const end = Math.min(samples.length, first + rate * 2.4);
    let quiet = 0;
    for (let i = first; i < end; i += 4) {
      quiet = Math.abs(samples[i]!) < 0.011 ? quiet + 4 : 0;
      if (quiet < 0.18 * rate) continue;
      const at = now + (i - first) / rate - 0.085;
      live.gain.gain.setTargetAtTime(0, at - 0.04, 0.008);
      live.source.stop(at);
      return;
    }
  }

  append(channel: Channel, ...lines: string[]) {
    for (const key of lines) if (hasRecording(key)) this.queue.push({ channel, key });
    if (!this.queue.length) return;
    const ctx = this.context();
    if (!ctx || document.hidden) return this.stop();
    if (this.busy) {
      const key = this.queue[0]!.key;
      void this.load(ctx, this.alternates.has(key) ? key + '_b' : key);
      return;
    }
    this.busy = true;
    const version = this.generation;
    const next = async (after = 0) => {
      if (version !== this.generation) return;
      const step = this.queue.shift();
      if (!step) {
        this.busy = false;
        this.foreground = '';
        return;
      }
      const { channel, key } = step;
      this.foreground = key;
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
        const detach = this.route?.(gain, channel, key);
        if (!detach) gain.connect(ctx.destination);
        source.onended = () => {
          detach?.();
          gain.disconnect();
          if (version !== this.generation) return;
          this.current = undefined;
          void next(channel === 'phone' || this.queue[0]?.channel === 'phone' ? 0.128 : 0.054);
        };
        const since = ctx.currentTime + after;
        source.start(since);
        this.current = { source, gain, since, channel };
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

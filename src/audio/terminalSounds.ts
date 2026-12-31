import { Dialogue } from './dialogue';

export type TerminalSoundCue =
  | 'knock'
  | 'key'
  | 'navigate'
  | 'adjust'
  | 'compile_ok'
  | 'error'
  | 'comms_ping'
  | 'trace_warn'
  | 'flyback';

class TerminalSoundEngine {
  readonly dialogue = new Dialogue(() => this.muted ? null : this.ensureContext());
  roomKnock?: () => boolean;
  roomPing?: (voice: GainNode) => (() => void) | undefined;
  private ctx: AudioContext | null = null;
  private buffers = new Map<TerminalSoundCue, AudioBuffer>();
  private muted = false;
  private masterGain = 0.28;

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.dialogue.stop();
      this.setRain(false);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  // The returning signal is a quieter octave. Only the remote line has a delay.
  note(index: number, offline: boolean): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const frequency = [220, 329.63, 440][index] ?? 220;
    const strike = (pitch: number, level: number, delay: number) => {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + delay;
      oscillator.frequency.value = pitch;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(level, start + 0.009);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
      oscillator.connect(gain);
      const pan = ctx.createStereoPanner();
      pan.pan.value = offline && pitch === frequency / 2 ? 0.77 : delay ? -0.4 : 0;
      gain.connect(pan).connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.46);
    };
    strike(frequency, 0.055, 0);
    strike(frequency / 2, offline ? 0.05 : 0.026, 0);
    if (!offline) strike(frequency, 0.025, 0.125);
  }

  private rain: AudioBufferSourceNode | null = null;
  private rainBuffer: AudioBuffer | null = null;

  setRain(active: boolean): void {
    if (!active || this.muted) {
      this.rain?.stop();
      this.rain = null;
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || this.rain) return;
    if (!this.rainBuffer) {
      const buf = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let low = 0;
      for (let i = 0; i < data.length; i++) {
        const noise = Math.random() - 0.5;
        low = 0.965 * low + 0.035 * noise;
        data[i] = (low * 0.09 + noise * 0.009) * (1 + 0.15 * Math.sin(i * 2 * Math.PI / data.length));
      }
      this.rainBuffer = buf;
    }
    this.rain = ctx.createBufferSource();
    this.rain.buffer = this.rainBuffer;
    this.rain.loop = true;
    this.rain.connect(ctx.destination);
    this.rain.start();
  }

  private synthBuffer(ctx: AudioContext, cue: TerminalSoundCue): AudioBuffer {
    const sr = ctx.sampleRate;

    if (cue === 'knock') {
      const buf = ctx.createBuffer(1, sr * 2, sr);
      const data = buf.getChannelData(0);
      for (const start of [0, 0.191, 0.442]) {
        for (let i = 0; i < sr * 0.18; i++) {
          const t = i / sr;
          data[Math.floor(start * sr) + i] = Math.exp(-t * 29) *
            (0.48 * Math.sin(830 * t) + 0.26 * Math.sin(1450 * t) + 0.12 * (Math.random() - 0.5));
        }
      }
      return buf;
    }
    if (cue === 'key' || cue === 'navigate' || cue === 'adjust') {
      const dur = cue === 'key' ? 0.028 : cue === 'navigate' ? 0.022 : 0.018;
      const len = Math.floor(sr * dur);
      const buf = ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      const baseFreq = cue === 'key' ? 215 : cue === 'navigate' ? 380 : 620;
      let prevNoise = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const phase = 2 * Math.PI * baseFreq * t;
        const decay = Math.exp(-t / (cue === 'key' ? 0.008 : 0.005));
        const rawNoise = Math.random() * 2 - 1;
        const hpNoise = rawNoise - prevNoise * 0.82;
        prevNoise = rawNoise;
        const body =
          0.7 * Math.sin(phase) +
          0.32 * decay * Math.sin(3.13 * phase) +
          0.6 * hpNoise * Math.exp(-t / 0.0025);
        data[i] = body * decay * (cue === 'key' ? 0.35 : 0.24);
      }
      return buf;
    }

    if (cue === 'compile_ok' || cue === 'comms_ping') {
      const dur = cue === 'compile_ok' ? 0.42 : 0.24;
      const len = Math.floor(sr * dur);
      const buf = ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      const notes = cue === 'compile_ok' ? [523.25, 659.25, 783.99] : [880, 1174.66];
      const step = cue === 'compile_ok' ? 0.065 : 0.075;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        let sample = 0;
        for (let n = 0; n < notes.length; n++) {
          const lt = t - n * step;
          if (lt < 0) continue;
          const decay = Math.exp(-lt / 0.12);
          const phase = 2 * Math.PI * notes[n] * lt;
          const flex = 0.04 * Math.sin(2 * Math.PI * 5 * lt);
          const plate =
            Math.sin(phase + flex) +
            0.43 * Math.sin(2.38 * phase + flex) +
            0.28 * decay * Math.sin(4.17 * phase);
          sample += plate * decay * (1 - Math.exp(-lt / 0.004));
        }
        data[i] = sample * 0.16;
      }
      return buf;
    }

    if (cue === 'error' || cue === 'trace_warn') {
      const dur = cue === 'error' ? 0.26 : 0.36;
      const len = Math.floor(sr * dur);
      const buf = ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        if (cue === 'error') {
          const hit1 = t < 0.09 ? t : -1;
          const hit2 = t >= 0.11 ? t - 0.11 : -1;
          let s = 0;
          if (hit1 >= 0) {
            const d = Math.exp(-hit1 / 0.032);
            const p = 2 * Math.PI * 195 * hit1;
            const am = 0.3 + 0.7 * Math.cos(2 * Math.PI * 37 * hit1);
            s += (Math.sin(p) + 0.43 * Math.sin(2.38 * p)) * d * am;
          }
          if (hit2 >= 0) {
            const d = Math.exp(-hit2 / 0.045);
            const p = 2 * Math.PI * 155 * hit2;
            const am = 0.3 + 0.7 * Math.cos(2 * Math.PI * 37 * hit2);
            s += (Math.sin(p) + 0.43 * Math.sin(2.38 * p)) * d * am;
          }
          data[i] = s * 0.26;
        } else {
          // Tense low pulse
          const env = Math.sin(Math.PI * (t / dur)) * Math.exp(-t / 0.25);
          const f = 110 + 20 * Math.sin(2 * Math.PI * 6 * t);
          data[i] = (Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(2 * Math.PI * f * 2 * t)) * env * 0.28;
        }
      }
      return buf;
    }

    // flyback (CRT coil whine + subtle 60Hz mains buzz)
    const dur = 0.36;
    const len = Math.floor(sr * dur);
    const buf = ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const freq = 2460 - 720 * Math.exp(-t / 0.075);
      phase += (2 * Math.PI * freq) / sr;
      const env = (1 - Math.exp(-t / 0.02)) * Math.exp(-t / 0.16);
      const buzz = 0.28 * Math.sin(2 * Math.PI * 60 * t) * Math.exp(-t / 0.22);
      data[i] = (Math.sin(phase) * 0.16 + buzz) * env;
    }
    return buf;
  }

  play(cue: TerminalSoundCue): void {
    if (this.muted) return;
    if (cue === 'knock' && this.roomKnock?.()) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    let buf = this.buffers.get(cue);
    if (!buf) {
      buf = this.synthBuffer(ctx, cue);
      this.buffers.set(cue, buf);
    }

    try {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = buf;

      if (cue === 'key') {
        src.playbackRate.value = 0.95 + Math.random() * 0.1;
        gain.gain.value = this.masterGain * (0.89 + Math.random() * 0.18);
      } else {
        gain.gain.value = this.masterGain;
      }

      src.connect(gain);
      const detach = cue === 'comms_ping' && this.roomPing?.(gain);
      if (detach) src.onended = () => { detach(); gain.disconnect(); };
      else gain.connect(ctx.destination);
      src.start();
    } catch {
      // Ignore audio autoplay/scheduler blocks safely
    }
  }
}

export const terminalSounds = new TerminalSoundEngine();

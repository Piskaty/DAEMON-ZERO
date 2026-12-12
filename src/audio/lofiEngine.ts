import {
  DEFAULT_LOFI_STYLE,
  generateBarEvents,
  getLofiStyleById,
  midiToFreq,
  type LofiStyleId,
  type ScheduledStepEvent,
} from './lofiComposer';

export interface LofiMusicSettings {
  enabled: boolean;
  style: LofiStyleId;
  volume: number; // 0..100
  crackle: number; // 0..100 (vinyl/rain/tape ambience intensity)
}

export const DEFAULT_LOFI_SETTINGS: LofiMusicSettings = {
  enabled: true,
  style: DEFAULT_LOFI_STYLE,
  volume: 42,
  crackle: 35,
};

/**
 * 100% Procedural Web Audio Lo-Fi Synthesizer & Lookahead Sequencer.
 * Synthesizes Rhodes chords, warm synth pads, sub-bass, swung drums, tape delay,
 * warm low-pass saturation, and vinyl/rain ambience without external audio files.
 */
class LofiMusicEngine {
  private ctx: AudioContext | null = null;
  private position?: StereoPannerNode;
  private roomGain = 1;
  place(pan: number, level: number) {
    if (this.position && this.ctx) this.position.pan.setTargetAtTime(pan, this.ctx.currentTime, 0.11);
    if (Math.abs(this.roomGain - level) > 0.01) {
      this.roomGain = level;
      this.applyGainAndFilter();
    }
  }
  private masterGain: GainNode | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayWet: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array | null = null;

  private ambienceSource: AudioBufferSourceNode | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceBuffers = new Map<string, AudioBuffer>();
  private noiseBuffer: AudioBuffer | null = null;

  private settings: LofiMusicSettings = { ...DEFAULT_LOFI_SETTINGS };
  private globalMuted = false;
  private traceTension = 0; // 0..1
  private running = false;
  private timerId: number | null = null;

  private currentBar = 0;
  private currentStep = 0;
  private nextStepTime = 0;
  private cachedBarIndex = -1;
  private cachedBarStyle: LofiStyleId | null = null;
  private cachedBarEvents: ScheduledStepEvent[] = [];
  private readonly sessionSeed = Math.floor(Math.random() * 100000) + 77;
  private lastBeatPulseMs = 0;

  configure(next: Partial<LofiMusicSettings>, globalMuted?: boolean): void {
    const prevStyle = this.settings.style;
    this.settings = { ...this.settings, ...next };
    if (globalMuted !== undefined) {
      this.globalMuted = globalMuted;
    }

    if (prevStyle !== this.settings.style) {
      this.cachedBarIndex = -1;
      this.cachedBarStyle = null;
      this.updateStyleNodes();
    }

    this.applyGainAndFilter();

    if (this.shouldPlay()) {
      if (this.ctx && this.ctx.state === 'running' && !this.running) {
        this.startScheduler();
      }
    } else if (this.running) {
      this.stopScheduler();
    }
  }

  private silence=false;
  setSilence(value:boolean):void {this.silence=value; this.applyGainAndFilter()}

  setTraceTension(trace01: number): void {
    const clamped = Math.max(0, Math.min(1, trace01));
    if (Math.abs(clamped - this.traceTension) < 0.04) return;
    this.traceTension = clamped;
    this.applyGainAndFilter();
  }

  /**
   * Call from any user gesture (keydown/mousedown) to unlock browser Web Audio autoplay
   * and smoothly fade in the lo-fi deck if enabled.
   */
  unlockFromGesture(): void {
    if (typeof window === 'undefined') return;
    if (!this.shouldPlay()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          if (this.shouldPlay() && !this.running) {
            this.startScheduler();
          }
          this.applyGainAndFilter();
        })
        .catch(() => undefined);
    } else if (!this.running) {
      this.startScheduler();
      this.applyGainAndFilter();
    }
  }

  isPlaying(): boolean {
    return this.running && this.shouldPlay() && this.ctx?.state === 'running';
  }

  isWaitingForGesture(): boolean {
    return this.shouldPlay() && (!this.ctx || this.ctx.state !== 'running');
  }

  getSettings(): Readonly<LofiMusicSettings> {
    return this.settings;
  }

  getCurrentBar(): number {
    return this.currentBar;
  }

  getCurrentStep(): number {
    return this.currentStep;
  }

  /**
   * Returns normalized 0..1 spectrum bands for Canvas TUI Braille visualization.
   * Uses live AnalyserNode FFT when running, or a gentle idle wave when waiting/paused.
   */
  getSpectrum(bandCount = 32, nowMs = Date.now()): number[] {
    if (this.analyser && this.freqBins && this.ctx && this.isPlaying()) {
      this.analyser.getByteFrequencyData(this.freqBins as Uint8Array<ArrayBuffer>);
      const out: number[] = [];
      const nyquist = this.ctx.sampleRate / 2;
      const binCount = this.freqBins.length;
      const minHz = 50;
      const maxHz = Math.min(4800, nyquist * 0.45);
      const logRatio = maxHz / minHz;

      for (let i = 0; i < bandCount; i++) {
        const f0 = minHz * Math.pow(logRatio, i / bandCount);
        const f1 = minHz * Math.pow(logRatio, (i + 1) / bandCount);
        const b0 = Math.max(1, Math.min(binCount - 1, Math.floor((f0 / nyquist) * binCount)));
        const b1 = Math.max(b0 + 1, Math.min(binCount, Math.ceil((f1 / nyquist) * binCount)));
        let peak = 0;
        let sum = 0;
        for (let b = b0; b < b1; b++) {
          const val = this.freqBins[b];
          sum += val;
          if (val > peak) peak = val;
        }
        const avg = sum / Math.max(1, b1 - b0);
        const norm = (avg * 0.6 + peak * 0.4) / 255;
        // Perceptual tilt so lo-fi mids, snare air, and vinyl/rain shimmer across the full deck
        const tilt = 1.0 + 0.65 * (i / Math.max(1, bandCount - 1));
        out.push(Math.min(1, Math.max(0.04, Math.pow(norm, 0.78) * tilt)));
      }
      return out;
    }

    // Gentle standby indicator curve when paused or waiting for first click
    const out: number[] = [];
    const active = this.shouldPlay();
    for (let i = 0; i < bandCount; i++) {
      if (!active) {
        out.push(0.06);
      } else {
        const wave = 0.14 + 0.08 * Math.sin(nowMs * 0.002 + i * 0.55);
        out.push(Math.max(0.05, wave));
      }
    }
    return out;
  }

  getBeatPulse(nowMs: number): number {
    if (!this.isPlaying()) return 0;
    const elapsed = nowMs - this.lastBeatPulseMs;
    if (elapsed < 0 || elapsed > 360) return 0;
    return Math.exp(-elapsed / 120);
  }

  private shouldPlay(): boolean {
    return this.settings.enabled && !this.globalMuted && this.settings.volume > 0;
  }

  private ensureGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const masterFilter = ctx.createBiquadFilter();
      masterFilter.type = 'lowpass';
      masterFilter.Q.value = 0.75;

      // Subtle warm analog tape saturation
      const shaper = ctx.createWaveShaper();
      shaper.curve = this.makeSoftClipCurve(256, 1.35);
      shaper.oversample = '2x';

      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.0001;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.78;
      this.freqBins = new Uint8Array(analyser.frequencyBinCount);

      // Stereo tape delay send bus
      const delayNode = ctx.createDelay(1.2);
      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 1850;
      const delayFeedback = ctx.createGain();
      delayFeedback.gain.value = 0.34;
      const delayWet = ctx.createGain();
      delayWet.gain.value = 0.24;

      delayNode.connect(delayFilter);
      delayFilter.connect(delayFeedback);
      delayFeedback.connect(delayNode);
      delayFilter.connect(delayWet);
      delayWet.connect(masterFilter);

      masterFilter.connect(shaper);
      shaper.connect(masterGain);
      masterGain.connect(analyser);
      this.position = ctx.createStereoPanner();
      analyser.connect(this.position).connect(ctx.destination);

      this.masterFilter = masterFilter;
      this.masterGain = masterGain;
      this.delayNode = delayNode;
      this.delayFeedback = delayFeedback;
      this.delayWet = delayWet;
      this.analyser = analyser;

      this.noiseBuffer = this.buildWhiteNoiseBuffer(ctx, 1.5);
      this.updateStyleNodes();
      this.applyGainAndFilter();
      return ctx;
    } catch {
      return null;
    }
  }

  private makeSoftClipCurve(samples: number, drive: number): Float32Array<ArrayBuffer> {
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
    }
    return curve;
  }

  private buildWhiteNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  private getOrBuildAmbienceBuffer(ctx: AudioContext, kind: 'rain' | 'tape' | 'drone'): AudioBuffer {
    const existing = this.ambienceBuffers.get(kind);
    if (existing) return existing;

    const seconds = 6;
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = ctx.createBuffer(2, len, sr);

    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      // Pink-ish noise filter state
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let prev = 0;

      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        const pink = b0 + b1 + b2 + white * 0.015;

        let sample = 0;
        if (kind === 'rain') {
          // Soft rain bed + sparse gentle vinyl crackle pops
          const rainSoft = prev * 0.62 + pink * 0.38;
          prev = rainSoft;
          const pop = Math.random() < 0.00028 ? (Math.random() * 2 - 1) * 0.42 : 0;
          sample = rainSoft * 0.24 + pop;
        } else if (kind === 'tape') {
          // Warm VHS cassette hiss + rare dust ticks
          const hiss = prev * 0.45 + pink * 0.55;
          prev = hiss;
          const tick = Math.random() < 0.00018 ? (Math.random() * 2 - 1) * 0.28 : 0;
          sample = hiss * 0.16 + tick;
        } else {
          // Deep dark server-room / noir harmonic hum + faint static
          const t = i / sr;
          const hum =
            0.09 * Math.sin(2 * Math.PI * 65.41 * t + ch * 0.4) +
            0.05 * Math.sin(2 * Math.PI * 98.0 * t);
          const air = prev * 0.78 + pink * 0.22;
          prev = air;
          sample = hum + air * 0.12;
        }

        // Seamless loop edge crossfade (first/last 200ms)
        const fadeSamples = Math.floor(sr * 0.2);
        let env = 1;
        if (i < fadeSamples) env = i / fadeSamples;
        else if (i > len - fadeSamples) env = (len - i) / fadeSamples;
        data[i] = sample * env;
      }
    }

    this.ambienceBuffers.set(kind, buf);
    return buf;
  }

  private restartAmbience(): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterFilter) return;

    if (this.ambienceSource) {
      try {
        this.ambienceSource.stop();
        this.ambienceSource.disconnect();
      } catch {
        // ignore
      }
      this.ambienceSource = null;
    }

    const meta = getLofiStyleById(this.settings.style);
    const buf = this.getOrBuildAmbienceBuffer(ctx, meta.ambience);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    if (!this.ambienceGain) {
      this.ambienceGain = ctx.createGain();
      this.ambienceGain.connect(this.masterFilter);
    }

    src.connect(this.ambienceGain);
    src.start();
    this.ambienceSource = src;
    this.applyGainAndFilter();
  }

  private updateStyleNodes(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const meta = getLofiStyleById(this.settings.style);
    const now = ctx.currentTime;

    if (this.delayNode) {
      // Dotted-eighth tape echo synced to style BPM
      const dotted8th = (60 / meta.bpm) * 0.75;
      this.delayNode.delayTime.setTargetAtTime(dotted8th, now, 0.08);
    }
    if (this.delayFeedback) {
      const fb =
        meta.id === 'tokyo-tape' ? 0.38 : meta.id === 'ghost-signal' ? 0.44 : 0.28;
      this.delayFeedback.gain.setTargetAtTime(fb, now, 0.08);
    }
    if (this.delayWet) {
      const wet =
        meta.id === 'tokyo-tape' ? 0.28 : meta.id === 'ghost-signal' ? 0.32 : 0.2;
      this.delayWet.gain.setTargetAtTime(wet, now, 0.08);
    }
    if (this.running) {
      this.restartAmbience();
    }
  }

  private applyGainAndFilter(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const meta = getLofiStyleById(this.settings.style);

    if (this.masterGain) {
      const targetGain = !this.silence && this.shouldPlay()
        ? Math.pow(this.settings.volume / 100, 1.35) * 0.42 * this.roomGain
        : 0.0001;
      this.masterGain.gain.setTargetAtTime(targetGain, now, 0.09);
    }

    if (this.masterFilter) {
      // Slight darkening/opening based on TRACE tension for subtle narrative reactivity
      const tensionOffset = this.traceTension * 550;
      const targetCutoff = Math.max(1200, Math.min(5200, meta.filterCutoffHz + tensionOffset));
      this.masterFilter.frequency.setTargetAtTime(targetCutoff, now, 0.18);
    }

    if (this.ambienceGain) {
      const ambLevel = this.shouldPlay() ? (this.settings.crackle / 100) * 0.34 : 0.0001;
      this.ambienceGain.gain.setTargetAtTime(ambLevel, now, 0.12);
    }
  }

  private startScheduler(): void {
    const ctx = this.ensureGraph();
    if (!ctx) return;
    if (this.running) return;

    this.running = true;
    this.nextStepTime = ctx.currentTime + 0.08;
    this.restartAmbience();
    this.applyGainAndFilter();

    this.timerId = window.setInterval(() => {
      this.scheduleAhead();
    }, 25);
  }

  private stopScheduler(): void {
    this.running = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.ambienceSource) {
      try {
        this.ambienceSource.stop();
        this.ambienceSource.disconnect();
      } catch {
        // ignore
      }
      this.ambienceSource = null;
    }
    this.applyGainAndFilter();
  }

  private scheduleAhead(): void {
    const ctx = this.ctx;
    if (!ctx || !this.running || !this.shouldPlay()) return;

    const meta = getLofiStyleById(this.settings.style);
    const stepSec = 60 / meta.bpm / 4;
    const lookaheadSec = 0.14;

    while (this.nextStepTime < ctx.currentTime + lookaheadSec) {
      if (this.cachedBarIndex !== this.currentBar || this.cachedBarStyle !== meta.id) {
        this.cachedBarIndex = this.currentBar;
        this.cachedBarStyle = meta.id;
        this.cachedBarEvents = generateBarEvents(meta.id, this.currentBar, this.sessionSeed);
      }

      for (const ev of this.cachedBarEvents) {
        if (ev.step === this.currentStep) {
          this.triggerEvent(ctx, ev, this.nextStepTime + ev.microOffsetSec, stepSec, meta.id);
        }
      }

      if (this.currentStep % 4 === 0) {
        this.lastBeatPulseMs = Date.now();
      }

      this.nextStepTime += stepSec;
      this.currentStep++;
      if (this.currentStep >= 16) {
        this.currentStep = 0;
        this.currentBar++;
      }
    }
  }

  private triggerEvent(
    ctx: AudioContext,
    ev: ScheduledStepEvent,
    time: number,
    stepSec: number,
    styleId: LofiStyleId,
  ): void {
    if (!this.masterFilter) return;
    const safeTime = Math.max(ctx.currentTime + 0.005, time);
    const durSec = Math.max(0.06, ev.durationSteps * stepSec);

    switch (ev.kind) {
      case 'chord':
        this.playChord(ctx, ev.midiNotes ?? [], safeTime, durSec, ev.velocity, styleId);
        break;
      case 'bass':
        this.playBass(ctx, ev.midiNotes?.[0] ?? 38, safeTime, durSec, ev.velocity, styleId);
        break;
      case 'melody':
        this.playMelody(ctx, ev.midiNotes?.[0] ?? 69, safeTime, durSec, ev.velocity, styleId);
        break;
      case 'kick':
        this.playKick(ctx, safeTime, ev.velocity);
        break;
      case 'snare':
        this.playSnare(ctx, safeTime, ev.velocity);
        break;
      case 'rim':
        this.playRim(ctx, safeTime, ev.velocity);
        break;
      case 'hat':
        this.playHat(ctx, safeTime, ev.velocity, durSec);
        break;
    }
  }

  private playChord(
    ctx: AudioContext,
    notes: readonly number[],
    time: number,
    dur: number,
    vel: number,
    styleId: LofiStyleId,
  ): void {
    if (!this.masterFilter || notes.length === 0) return;

    const chordGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value =
      styleId === 'tokyo-tape' ? 1750 : styleId === 'ghost-signal' ? 1250 : 1550;
    filter.Q.value = styleId === 'ghost-signal' ? 1.4 : 0.7;

    const attack = styleId === 'midnight-rain' ? 0.025 : styleId === 'tokyo-tape' ? 0.14 : 0.26;
    const peak = (vel * 0.24) / Math.sqrt(notes.length);
    chordGain.gain.setValueAtTime(0.0001, time);
    chordGain.gain.linearRampToValueAtTime(peak, time + attack);
    chordGain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * 0.42), time + dur * 0.78);
    chordGain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.35);

    filter.connect(chordGain);
    chordGain.connect(this.masterFilter);
    if (this.delayNode) {
      const send = ctx.createGain();
      send.gain.value = styleId === 'midnight-rain' ? 0.28 : 0.42;
      chordGain.connect(send);
      send.connect(this.delayNode);
    }

    notes.forEach((midi, idx) => {
      const freq = midiToFreq(midi);
      const strum = styleId === 'midnight-rain' ? idx * 0.016 : idx * 0.008;
      const osc = ctx.createOscillator();
      osc.type =
        styleId === 'midnight-rain'
          ? 'triangle'
          : styleId === 'tokyo-tape'
            ? 'sawtooth'
            : 'triangle';
      // Subtle vintage pitch drift (lo-fi wow)
      const driftCents = (Math.sin(time * 0.7 + idx * 1.9) * 5) + (idx % 2 === 0 ? -4 : 4);
      osc.frequency.setValueAtTime(freq, time + strum);
      osc.detune.setValueAtTime(driftCents, time + strum);
      osc.connect(filter);
      osc.start(time + strum);
      osc.stop(time + dur + 0.42);

      // Rhodes tine harmonic overtone for Midnight Rain
      if (styleId === 'midnight-rain' && idx < 3) {
        const tine = ctx.createOscillator();
        const tineGain = ctx.createGain();
        tine.type = 'sine';
        tine.frequency.setValueAtTime(freq * 2, time + strum);
        tineGain.gain.setValueAtTime(0.0001, time + strum);
        tineGain.gain.linearRampToValueAtTime(0.18, time + strum + 0.008);
        tineGain.gain.exponentialRampToValueAtTime(0.0001, time + strum + 0.28);
        tine.connect(tineGain);
        tineGain.connect(filter);
        tine.start(time + strum);
        tine.stop(time + strum + 0.32);
      }
    });
  }

  private playBass(
    ctx: AudioContext,
    midi: number,
    time: number,
    dur: number,
    vel: number,
    styleId: LofiStyleId,
  ): void {
    if (!this.masterFilter) return;
    const freq = midiToFreq(midi);
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = styleId === 'ghost-signal' ? 'sawtooth' : 'triangle';
    sub.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    sub.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(styleId === 'ghost-signal' ? 420 : 320, time);
    filter.frequency.exponentialRampToValueAtTime(160, time + dur);

    const peak = vel * 0.32;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * 0.55), time + dur * 0.75);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.14);

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterFilter);

    osc.start(time);
    sub.start(time);
    osc.stop(time + dur + 0.18);
    sub.stop(time + dur + 0.18);
  }

  private playMelody(
    ctx: AudioContext,
    midi: number,
    time: number,
    dur: number,
    vel: number,
    styleId: LofiStyleId,
  ): void {
    if (!this.masterFilter) return;
    const freq = midiToFreq(midi);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type =
      styleId === 'tokyo-tape' ? 'triangle' : styleId === 'ghost-signal' ? 'sine' : 'sine';
    osc.frequency.setValueAtTime(freq, time);
    osc.detune.setValueAtTime((Math.random() - 0.5) * 9, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(styleId === 'tokyo-tape' ? 2800 : 2200, time);
    filter.frequency.exponentialRampToValueAtTime(900, time + dur);

    const peak = vel * 0.18;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.24);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterFilter);
    if (this.delayNode) {
      const send = ctx.createGain();
      send.gain.value = 0.52;
      gain.connect(send);
      send.connect(this.delayNode);
    }

    osc.start(time);
    osc.stop(time + dur + 0.28);
  }

  private playKick(ctx: AudioContext, time: number, vel: number): void {
    if (!this.masterFilter) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);

    const peak = vel * 0.46;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);

    osc.connect(gain);
    gain.connect(this.masterFilter);
    osc.start(time);
    osc.stop(time + 0.26);
  }

  private playSnare(ctx: AudioContext, time: number, vel: number): void {
    if (!this.masterFilter || !this.noiseBuffer) return;

    // Warm brushed lo-fi noise burst
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1450;
    bp.Q.value = 0.9;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, time);
    nGain.gain.linearRampToValueAtTime(vel * 0.22, time + 0.004);
    nGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.masterFilter);
    noise.start(time, Math.random() * 0.5, 0.16);

    // Subtle wooden snare body
    const body = ctx.createOscillator();
    const bGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(185, time);
    body.frequency.exponentialRampToValueAtTime(115, time + 0.07);
    bGain.gain.setValueAtTime(vel * 0.18, time);
    bGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.09);

    body.connect(bGain);
    bGain.connect(this.masterFilter);
    body.start(time);
    body.stop(time + 0.11);
  }

  private playRim(ctx: AudioContext, time: number, vel: number): void {
    if (!this.masterFilter) return;
    const osc = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, time);
    osc.frequency.exponentialRampToValueAtTime(310, time + 0.025);

    bp.type = 'bandpass';
    bp.frequency.value = 980;
    bp.Q.value = 2.2;

    gain.gain.setValueAtTime(vel * 0.26, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);

    osc.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterFilter);
    if (this.delayNode) {
      const send = ctx.createGain();
      send.gain.value = 0.25;
      gain.connect(send);
      send.connect(this.delayNode);
    }

    osc.start(time);
    osc.stop(time + 0.055);
  }

  private playHat(ctx: AudioContext, time: number, vel: number, dur: number): void {
    if (!this.masterFilter || !this.noiseBuffer) return;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5400;
    const gain = ctx.createGain();
    const decay = Math.min(0.09, Math.max(0.032, dur * 0.35));

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vel * 0.16, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + decay);

    noise.connect(hp);
    hp.connect(gain);
    gain.connect(this.masterFilter);
    noise.start(time, Math.random() * 0.8, decay + 0.02);
  }

  dispose(): void {
    this.stopScheduler();
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }
}

export const lofiMusic = new LofiMusicEngine();

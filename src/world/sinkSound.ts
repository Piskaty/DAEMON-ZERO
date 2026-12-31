import { foleyRate } from '../audio/foley';
import { outlet, strike, waste, type Sink } from './sink';
import { layers, runningWater } from './sinkWave';
import { clamp, type Vec } from './space';

const positions = [outlet, strike, waste];
type Voice = {
  src: AudioBufferSourceNode;
  level: GainNode;
  detach: () => void;
  amount: number;
};

export class SinkSound {
  private voices: Voice[] = [];
  private buffers: AudioBuffer[] = [];
  private worker?: Worker;
  private attempted = false;
  private idleAt = 0;
  private stream?: { src: AudioBufferSourceNode; gain: GainNode };
  constructor(private ctx: AudioContext, private attach: (input: AudioNode, at: Vec) => () => void) {}

  private buffer(samples: Float32Array) {
    const buffer = this.ctx.createBuffer(1, samples.length, foleyRate);
    buffer.getChannelData(0).set(samples);
    return buffer;
  }

  // Synthesize the loops once as the listener approaches the counter.
  // The actual tap turn only needs to attach the voices to the room mix.
  private prepare() {
    this.attempted = true;
    try {
      const worker = new Worker(new URL('./sink.worker.ts', import.meta.url), { type: 'module' });
      this.worker = worker;
      worker.onerror = worker.onmessageerror = (e: Event) => {
        e.preventDefault();
        this.stopWorker();
      };
      worker.onmessage = ({ data }: MessageEvent<Float32Array[]>) => {
        if (this.worker !== worker) return;
        this.buffers = data.map(samples => this.buffer(samples));
        this.stopWorker();
      };
    } catch { this.stopWorker(); }
  }

  private stopWorker() {
    this.worker?.terminate();
    this.worker = undefined;
  }

  // The hand and the last airborne parcel determine the duration. Never
  // stretch a short tip into a full mug by pitching down the whole sound.
  tip(sample: AudioBuffer, at: Vec, seconds: number, strength: number, wash: number) {
    this.stopTip();
    const ctx = this.ctx, now = ctx.currentTime;
    const src = ctx.createBufferSource(), gain = ctx.createGain(), bowl = ctx.createBiquadFilter();
    const amount = clamp(strength), wet = clamp(wash), duration = clamp(seconds, .07, 1.36);
    const level = Math.sqrt(amount) * (.93 - .19 * wet);
    bowl.frequency.value = 7760 - 3790 * wet;
    bowl.Q.value = -2.3;
    src.buffer = sample;
    src.playbackRate.value = 1.115 - .128 * amount - .079 * wet;
    gain.gain.value = level;
    gain.gain.setTargetAtTime(.83 * level, now + .024, .061);
    gain.gain.setTargetAtTime(0, now + duration - .027, .023);
    src.connect(bowl).connect(gain);
    const detach = this.attach(gain, at);
    this.stream = { src, gain };
    src.onended = () => {
      if (this.stream?.src === src) this.stream = undefined;
      gain.disconnect();
      detach();
    };
    src.start(now);
    src.stop(now + duration + .093);
  }

  stopTip() {
    if (!this.stream) return;
    const { src, gain } = this.stream, now = this.ctx.currentTime;
    this.stream = undefined;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, .014);
    src.stop(now + .079);
  }

  private start() {
    const ctx = this.ctx;
    if (!this.buffers.length) {
      this.stopWorker();
      this.buffers = layers.map(([layer, seconds]) => this.buffer(runningWater(layer, seconds)));
    }
    for (let i = 0; i < layers.length; i++) {
      const seconds = layers[i]![1], at = positions[i]!, buffer = this.buffers[i]!;
      const src = ctx.createBufferSource(), level = ctx.createGain();
      src.loop = true;
      src.buffer = buffer;
      level.gain.value = 0;
      src.connect(level);
      this.voices.push({ src, level, detach: this.attach(level, at), amount: 0 });
      src.start(0, ctx.currentTime % seconds);
    }
  }

  update(sink: Sink | undefined, now: number, eye: Vec) {
    if (!this.attempted && sink && (sink.on ||
        (eye[0] - outlet[0]) ** 2 + (eye[2] - outlet[2]) ** 2 < 4)) this.prepare();
    const flow = sink?.flow ?? 0, impact = sink?.impact ?? 0, drain = sink?.drain ?? 0;
    if (flow || impact || drain) {
      if (this.worker && flow < .18 && !impact && !drain) return;
      if (!this.voices.length) this.start();
      this.idleAt = now + .19;
    } else if (!this.voices.length) return;
    else if (now > this.idleAt) { this.stop(); return; }
    for (let i = 0; i < this.voices.length; i++) {
      const voice = this.voices[i]!;
      const value = i === 0 ? flow : i === 1 ? impact : drain;
      if (value === voice.amount || (value > 0 && Math.abs(voice.amount - value) < .002)) continue;
      voice.amount = value;
      const gain = i === 0 ? .54 : i === 1 ? 1 : .72;
      voice.level.gain.setTargetAtTime(gain * value, now, .02);
      voice.src.playbackRate.setTargetAtTime(.76 + .25 * value, now, .034);
    }
  }

  private stop() {
    for (const { src, level, detach } of this.voices) {
      src.stop();
      level.disconnect();
      detach();
    }
    this.voices.length = 0;
  }

  dispose() {
    this.stopTip();
    this.stopWorker();
    this.stop();
    this.buffers.length = 0;
  }
}

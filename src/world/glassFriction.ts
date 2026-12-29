import { foleyRate } from '../audio/foley';
import { clamp, random, type Vec } from './space';
import type { PaneContact } from './paneContact';

// A dry fingertip catches and releases in short trains of pulses. The
// surface is not periodic enough to sustain a single pitched oscillator.
// Excite two broad resonances and keep the high-frequency sliding layer
// decorrelated. A stopped finger makes no sound.
export function skinGrain(seed: number) {
  const rng = random(seed), length = Math.round(foleyRate * 2.371);
  const data = new Float32Array(length);
  const mode = (hz: number, damping: number) => {
    let a = 0, b = 0;
    const r = Math.exp(-damping / foleyRate);
    const k = 2 * r * Math.cos(2 * Math.PI * hz / foleyRate);
    return (impulse: number) => {
      const next = k * a - r * r * b + impulse;
      b = a;
      a = next;
      return next - b;
    };
  };
  const pad = mode(378, 481), plate = mode(1151, 686);
  let interval = 0, period = 0, hold = 0, adhesion = 0, load = 0, low = 0, high = 0;
  for (let i = 0; i < length; i++) {
    if (--hold <= 0) {
      hold = foleyRate * (.013 + rng() * .113);
      period = foleyRate / (213 + 237 * rng());
      adhesion = rng() ** 2;
    }
    load += .007 * (adhesion - load);
    const grit = rng() - .5;
    low += .061 * (grit - low);
    high += .62 * (grit - high);
    let spike = 0;
    if (--interval <= 0) {
      interval = period * (.79 + rng() * (.64 - .39 * load));
      spike = (.33 + rng() * .67) * (.09 + .91 * load);
    }
    const dry = pad(spike + .11 * grit) + .47 * plate(spike + .13 * grit);
    const wet = (high - low) * (.36 + .42 * load);
    const fade = Math.min(1, i / 123, (length - 1 - i) / 123);
    data[i] = clamp((.53 * dry + wet) * fade, -.92, .92);
  }
  return data;
}

type Emitter = { player: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode };

export class GlassFriction {
  private sample?: AudioBuffer;
  private current?: Emitter;
  constructor(private ctx: AudioContext, private attach: (node: AudioNode, at: Vec) => () => void) {}

  private start(at: Vec) {
    const ctx = this.ctx;
    if (!this.sample) {
      const samples = skinGrain(3017);
      this.sample = ctx.createBuffer(1, samples.length, foleyRate);
      this.sample.getChannelData(0).set(samples);
    }
    const player = ctx.createBufferSource(), gain = ctx.createGain(), filter = ctx.createBiquadFilter();
    player.loop = true;
    player.buffer = this.sample;
    filter.type = 'lowpass';
    filter.Q.value = -1;
    gain.gain.value = 0;
    player.connect(filter).connect(gain);
    player.onended = this.attach(gain, at);
    player.start(ctx.currentTime, ctx.currentTime % this.sample.duration);
    return { player, filter, gain };
  }

  update(contact?: PaneContact) {
    const now = this.ctx.currentTime;
    if (!contact?.drawing) {
      if (this.current) {
        const { player, gain } = this.current;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0, now, .011);
        player.stop(now + .079);
        this.current = undefined;
      }
      return;
    }
    const speed = contact.rubbing;
    if (!this.current && !speed) return;
    const { player, gain, filter } = this.current ??= this.start(contact.pad);
    const pressure = contact.hand[3];
    const dry = contact.dryness;
    const amplitude = Math.sqrt(speed) * (.047 + .026 * pressure + .029 * dry);
    player.playbackRate.setTargetAtTime(.64 + .56 * speed + .17 * dry, now, .047);
    filter.frequency.setTargetAtTime(1292 + 1807 * speed + 2244 * dry, now, .029);
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(amplitude, now, .019);
    // Let go if a tab is hidden or the renderer misses several frames.
    gain.gain.setTargetAtTime(0, now + .159, .046);
  }
}

import type { FoleyBank } from '../audio/foleyBank';
import type { Vec } from './space';
import type { PaneContact } from './paneContact';

type Emitter = { player: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode; pad: BiquadFilterNode };

export class GlassFriction {
  private current?: Emitter;
  constructor(private ctx: AudioContext, private bank: FoleyBank,
    private attach: (node: AudioNode, at: Vec) => () => void) {}

  private start(at: Vec) {
    const ctx = this.ctx;
    const sample = this.bank.friction();
    const player = ctx.createBufferSource(), gain = ctx.createGain(), filter = ctx.createBiquadFilter();
    player.loop = true;
    player.buffer = sample;
    filter.type = 'lowpass';
    filter.Q.value = -1;
    const pad = ctx.createBiquadFilter();
    pad.type = 'peaking';
    pad.Q.value = 2.37;
    gain.gain.value = 0;
    player.connect(filter).connect(pad).connect(gain);
    player.onended = this.attach(gain, at);
    player.start(ctx.currentTime, ctx.currentTime % sample.duration);
    return { player, filter, gain, pad };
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
    const { player, gain, filter, pad } = this.current ??= this.start(contact.pad);
    const pressure = contact.hand[3];
    const dry = contact.dryness;
    const amplitude = Math.sqrt(speed) * (.146 + .111 * pressure + .077 * dry);
    player.playbackRate.setTargetAtTime(.64 + .56 * speed + .17 * dry, now, .047);
    filter.frequency.setTargetAtTime(1821 + 1964 * speed + 2244 * dry, now, .029);
    pad.frequency.setTargetAtTime(1310 - 476 * pressure + 533 * speed, now, .031);
    pad.gain.setTargetAtTime(4.6 + 2.81 * dry, now, .019);
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(amplitude, now, .019);
    // Let go if a tab is hidden or the renderer misses several frames.
    gain.gain.setTargetAtTime(0, now + .159, .046);
  }
}

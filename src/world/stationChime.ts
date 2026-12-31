import { paneWidth, signatureSize } from './condensation';
import type { FoleyBank } from '../audio/foleyBank';
import { clamp, type Vec } from './space';

// Read the *first contact* film, including the holes where the writer
// crosses an existing line. Every time cell stores a rest or one of five
// bars struck at three velocities. The duration is in hundredths of a second.
const count = (ticks: number) => clamp(Math.round(ticks / 31), 3, 10);
const notes = [0, 3, 5, 7, 10]; // F♯ minor pentatonic

export function validChime(encoded: unknown): encoded is string {
  if (typeof encoded !== 'string' || encoded.length > 14 || !/^[1-9]\d{1,2}:[0-9a-f]{3,10}$/.test(encoded))
    return false;
  const colon = encoded.indexOf(':'), ticks = Number(encoded.slice(0, colon));
  const phrase = encoded.slice(colon + 1);
  return ticks >= 84 && ticks <= 320 && phrase.length === count(ticks) && /[1-9a-f]/.test(phrase);
}

export function stationChime(data: Uint8Array | undefined, duration: number) {
  if (!data || !Number.isFinite(duration)) return '';
  const ticks = clamp(Math.round(duration * 100), 84, 320), bars = count(ticks);
  const hits = new Uint16Array(bars), heights = new Float32Array(bars), force = new Float32Array(bars);
  for (let y = 0; y < signatureSize; y++) {
    let i = (y * paneWidth) * 4 + 3;
    for (let x = 0; x < signatureSize; x++, i += 4) {
      const t = data[i];
      if (!t) continue;
      const slot = Math.floor((t - 1) * bars / 255);
      hits[slot]!++;
      heights[slot]! += y;
      // A horizontal stroke also has a direction. The right end of the
      // board plays harder. Moving quickly covers more diodes at once.
      force[slot]! += .275 + 1.45 * x / signatureSize;
    }
  }
  let phrase = '';
  for (let i = 0; i < bars; i++) {
    const n = hits[i]!;
    if (n < 5) { phrase += '0'; continue; }
    const bar = clamp(Math.floor((heights[i]! / n - 4) / 17.6), 0, 4);
    const energy = force[i]! * bars;
    const strength = energy < 380 ? 0 : energy < 758 ? 1 : 2;
    phrase += (1 + bar + strength * 5).toString(16);
  }
  return /[1-9a-f]/.test(phrase) ? ticks + ':' + phrase : '';
}

type Line = { output: GainNode; voices: Set<AudioBufferSourceNode>; volume: number; quiet: boolean };

// A platform announcement and the optical soundtrack in the reader play
// back the same strikes. A single moving acoustic path carries the phrase.
export class ChimePlayer {
  private line?: Line;
  constructor(private ctx: AudioContext, private bank: FoleyBank,
    private attach: (node: AudioNode, at: Vec) => () => void) {}

  dialogue(speaking: boolean) {
    const line = this.line;
    if (!line || line.quiet === speaking) return;
    line.quiet = speaking;
    line.output.gain.setTargetAtTime(line.volume * (speaking ? .585 : 1), this.ctx.currentTime, speaking ? .026 : .142);
  }

  stop() {
    const line = this.line;
    if (!line) return;
    this.line = undefined;
    const now = this.ctx.currentTime;
    line.output.gain.setTargetAtTime(0, now, .011);
    for (const voice of line.voices) voice.stop(now + .078);
  }

  play(encoded: string, at: Vec, delay: number, film: boolean) {
    this.stop();
    if (!validChime(encoded)) return;
    const colon = encoded.indexOf(':'), ticks = Number(encoded.slice(0, colon));
    const phrase = encoded.slice(colon + 1);
    const ctx = this.ctx, input = ctx.createGain(), output = ctx.createGain();
    const voices = new Set<AudioBufferSourceNode>();
    const current = this.line = { output, voices, volume: film ? .681 : 1.41, quiet: false };
    const detach = this.attach(output, at);
    const release = () => {
      if (this.line === current) this.line = undefined;
      output.disconnect();
      detach();
    };
    const speed = film ? 2 / 3 : 1;
    const step = ticks / (100 * phrase.length * speed);
    const start = ctx.currentTime + delay;
    const sample = this.bank.fixed('bell');
    output.gain.value = current.volume;
    input.connect(output);
    if (!film) {
      // The short slap off the steel canopy precedes the room response.
      const echo = ctx.createDelay(.05), level = ctx.createGain(), tint = ctx.createBiquadFilter();
      echo.delayTime.value = .031;
      level.gain.value = .226;
      tint.frequency.value = 1960;
      tint.Q.value = -2.2;
      input.connect(echo).connect(tint).connect(level).connect(output);
    }
    for (let i = 0; i < phrase.length; i++) {
      const code = parseInt(phrase[i]!, 16) - 1;
      if (code < 0) continue;
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      const onset = i * step;
      source.buffer = sample;
      source.playbackRate.value = speed * 2 ** (notes[code % 5]! / 12);
      if (film) {
        // The slow head adds the same wow and flutter to overlapping
        // notes, so the mechanism is audible in the gaps in the score.
        const cents = new Float32Array(26);
        for (let j = 0; j < cents.length; j++) {
          const t = onset + j * .046;
          cents[j] = 7.7 * Math.sin(t * 7.6) + 2.4 * Math.sin(t * 31);
        }
        source.detune.setValueCurveAtTime(cents, start + onset, (cents.length - 1) * .046);
      }
      gain.gain.value = .695 + .198 * Math.floor(code / 5);
      source.connect(gain).connect(input);
      voices.add(source);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        voices.delete(source);
        if (!voices.size) release();
      };
      source.start(start + onset);
    }
  }
}

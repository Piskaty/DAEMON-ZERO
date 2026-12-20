import type { Storm } from './frameUniforms';
import { terminalSounds } from '../audio/terminalSounds';
import { lofiMusic } from '../audio/lofiEngine';
import { type Pose, type Vec, sub, rotate, tv, clamp, random, range } from './space';
import { type Flat, lightsInto, trains } from './state';

type Layer = {
  source: AudioScheduledSourceNode;
  pan: StereoPannerNode;
  filter: BiquadFilterNode;
  level: GainNode;
};
const kettle: Vec = [-3.63, 1, 0.86];
const tones = {
  sit: [124, 0.29, 0.041],
  weight: [76, 0.36, 0.069],
  step: [86, 0.161, 0.027],
  switch: [789, 0.062, 0.025],
  cup: [1536, 0.24, 0.033],
  plug: [193, 0.108, 0.043],
  relay: [369, 0.089, 0.023],
  train: [233, 1.45, 0.013],
  spoon: [1935, 0.16, 0.008],
  buzz: [141, 0.225, 0.037],
  tape: [714, 0.327, 0.023],
  tap: [458, 0.09, 0.037],
  drip: [639, 0.159, 0.012],
} as const;
export class Soundscape {
  private power: [number, number, number, number] = [0, 0, 0, 0];
  private noise?: AudioBuffer;
  private layers: Layer[] = [];
  private ctx?: AudioContext;
  private bus?: GainNode;
  private pose?: Pose;
  private last = -1;
  private lastWeather = -1;
  private rnd = random(307);
  private muted = false;
  private block = 1;
  unlock() {
    if (terminalSounds.isMuted()) return;
    const ctx = terminalSounds.ensureContext();
    if (!ctx || this.ctx) return;
    this.ctx = ctx;
    const bus = (this.bus = ctx.createGain());
    bus.gain.value = 0.0001;
    bus.connect(ctx.destination);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 8, ctx.sampleRate);
    this.noise = noise;
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = this.rnd() * 2 - 1;
    for (const frequency of [0, 0, 0, 58, 78, 0, 0, 0, 0, 0, 101]) {
      const source = frequency ? ctx.createOscillator() : ctx.createBufferSource();
      if ('frequency' in source) source.frequency.value = frequency;
      else {
        source.buffer = noise;
        source.loop = true;
        source.playbackRate.value = 0.75 + this.rnd() * 0.55;
      }
      const filter = ctx.createBiquadFilter(),
        pan = ctx.createStereoPanner(),
        level = ctx.createGain();
      filter.type = 'lowpass';
      filter.Q.value = 0.31;
      level.gain.value = 0;
      source.connect(filter).connect(level).connect(pan).connect(bus);
      source.start();
      this.layers.push({ source, pan, filter, level });
    }
  }
  private relative(at: Vec) {
    const p = this.pose;
    const v = p ? rotate(sub(at, p.eye), -p.yaw) : ([0, 0, -1] as Vec);
    return {
      pan: clamp(v[0] / (Math.hypot(v[0], v[2]) + 0.23), -0.93, 0.93),
      distance: Math.hypot(...v),
      back: v[2] > 0,
    };
  }
  play(name: keyof typeof tones, at: Vec = tv, delay = 0) {
    const a = this.ctx;
    if (!a || !this.bus || this.muted || terminalSounds.isMuted()) return;
    const [hz, length, amp] = tones[name];
    const { pan, distance } = this.relative(at);
    const start = a.currentTime + delay;
    const src = a.createOscillator(),
      gain = a.createGain(),
      p = a.createStereoPanner();
    const pitch = hz * (0.949 + this.rnd() * 0.094);
    src.type = name === 'cup' || name === 'spoon' || name === 'train' ? 'sine' : 'triangle';
    src.frequency.setValueAtTime(pitch, start);
    src.frequency.exponentialRampToValueAtTime(
      pitch * (name === 'step' || name === 'weight' || name === 'sit' ? 0.31 : 0.96),
      start + length,
    );
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(
      amp / (1 + distance * 0.21),
      start + (name === 'train' ? 0.19 : 0.007),
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    p.pan.value = pan;
    src.connect(gain).connect(p).connect(this.bus);
    src.start(start);
    src.stop(start + length + 0.01);
  }
  private thunder(storm: Storm, volume: number, when: number) {
    const ctx = this.ctx;
    if (!ctx || !this.bus || !this.noise || !storm.intensity || terminalSounds.isMuted()) return;
    const strength = volume * storm.intensity / (1 + (storm.distance / 880) ** 2);
    const panner = ctx.createStereoPanner();
    panner.pan.value = clamp(Math.sin(Math.atan(storm.azimuth) - (this.pose?.yaw ?? 0)), -.88, .88);
    panner.connect(this.bus);
    // Air absorbs the crack first. A much shorter band-pass resonance
    // rattles the sash only on the nearest strikes.
    for (const [delay, hz, duration, level, q] of [
      [0, 136 - .038 * storm.distance, 1.3, .46, .74],
      [.17, 47, 4.7, .82, 1.06],
      [.69, 34, 3.8, .53, 1.31],
      [.04, 478, .47, .026 * (1 - range(storm.distance, 600, 1330)), 4.7],
    ] as const) {
      if (!level) continue;
      const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), env = ctx.createGain();
      const onset = when + delay;
      src.buffer = this.noise;
      src.playbackRate.value = .67;
      filter.type = hz > 200 ? 'bandpass' : 'lowpass';
      filter.frequency.value = hz;
      filter.Q.value = q;
      env.gain.setValueAtTime(0, onset);
      env.gain.linearRampToValueAtTime(level * strength, onset + duration * .067);
      env.gain.exponentialRampToValueAtTime(.00001, onset + duration);
      src.connect(filter).connect(env).connect(panner);
      src.start(onset, delay * 2);
      src.stop(onset + duration);
    }
  }
  update(
    storm: Storm,
    pose: Pose,
    s: Flat,
    focused: boolean,
    muted: boolean,
    off: boolean,
    typing: boolean,
    quiet = false,
    load = 0,
    pull = 0,
    peek = 0,
  ) {
    this.pose = pose;
    this.muted = muted;
    const ctx = this.ctx;
    if (!ctx || !this.bus) return;
    const now = ctx.currentTime,
      t = s.time;
    this.bus.gain.setTargetAtTime(muted ? 0.0001 : s.phones ? 0.31 : 1, now, 0.08);
    // Schedule on the audio clock just ahead of arrival. Crossing this
    // short window only once avoids duplicates when the visuals pause.
    const out = (focused ? 0.49 : 1) * (1 - 0.69 * peek) * (1 - 0.6 * pull);
    const arrival = storm.arrival;
    const previous = this.lastWeather;
    this.lastWeather = storm.time;
    if (!muted && previous >= 0 && storm.time - previous < 0.25 &&
        previous < arrival - 0.04 && storm.time >= arrival - 0.04) {
      this.thunder(storm, out, now + Math.max(0, arrival - storm.time));
    }
    if (muted || Math.abs(this.last - t) < 0.055) return;
    const last = this.last;
    this.last = t;
    const [rail, , crown, block] = lightsInto(this.power, s);
    const [rain, fog] = storm.weather;
    const layer = (i: number, at: Vec, amp: number, cutoff: number) => {
      const { pan, distance, back } = this.relative(at),
        l = this.layers[i]!;
      l.pan.pan.setTargetAtTime(pan, now, 0.09);
      l.filter.frequency.setTargetAtTime(cutoff * (back ? 0.63 : 1), now, 0.1);
      l.level.gain.setTargetAtTime(amp / (1 + distance * 0.19), now, i === 3 ? 0.6 : 0.16);
    };
    const train = trains(s.rail);
    layer(0, [-1, 1.42, -3], rain * 0.074 * out, 3650);
    layer(1, [2.64, 0.3, -3], rain * 0.087 * out * (0.87 + 0.13 * Math.sin(t * 0.94)), 1120);
    layer(2, [1, -3, -5], out * 0.094 * (0.46 + 0.54 * crown), 412 - fog * 149);
    layer(3, [-3, 0.35, -1.23], block * 0.014, 235);
    layer(
      4,
      [-1, -1.7, -0.7],
      block *
        (0.009 + 0.006 * Math.sin(t * 7.9)) *
        (s.pending === 6 || (s.morning === 'phase-zero' && s.pending === 18) ? 0 : 1),
      95,
    );
    layer(5, tv, off ? 0 : 0.033 + 0.006 * load + 0.097 * pull, 788 + load * 101 + 2360 * pull);
    layer(
      6,
      [train * 0.34, -0.6, -4.23],
      rail * out * 0.28 * Math.exp(-Math.abs(train) * 0.097) * (0.28 + 0.7 * Number(train !== 0)),
      326,
    );
    const brewing = s.brew >= 0 && t - s.brew < 6 && block > 0;
    const pour = t - s.poured;
    const pouring = pour > 0.46 && pour < 1.17;
    layer(
      7,
      kettle,
      brewing ? 0.19 * (0.57 + 0.42 * Math.sin(t * 15)) : pouring ? 0.105 + 0.025 * Math.sin(t * 46) : 0,
      pouring ? 1240 + 860 * pour : 971,
    );
    layer(8, pull ? tv : [-1, -3, -3], rain * 0.133 * out + 0.24 * pull, 206 + 391 * pull);
    layer(9, [3.56, 1, 0.1], block * (s.radio === 1 || s.radio === 2 ? 0.042 : 0), 1784);
    // The ballast in the stairwell becomes audible through the door.
    layer(10, [2.82, 2.38, 4.23], peek * block * (0.014 + 0.003 * Math.sin(t * 7)), 342);
    const pos = this.relative(tv);
    lofiMusic.place(
      s.phones ? 0 : pos.pan * 0.86,
      !quiet && s.radio === 0 ? (s.phones ? 1 : block / (1 + 0.25 * pos.distance)) : 0,
    );
    if (last < 0 || t - last > 0.5) return;
    const beat = (period: number, offset = 0) =>
      Math.floor((last - offset) / period) !== Math.floor((t - offset) / period);
    if (s.rail >= 1.2 && s.rail < 1.2 + t - last && rail) this.play('train', [-4, 0, -7]);
    if (beat(4.77) && block && s.pending !== 6) this.play('spoon', kettle);
    if (beat(0.39) && brewing) this.play('drip', kettle);
    if (beat(1.71) && typing) {
      this.play('tap', tv);
      this.play('tap', tv, 0.166);
    }
    if (block < 0.12 && this.block >= 0.12) this.play('relay');
    this.block = block;
  }
  dispose() {
    this.layers.forEach((l) => {
      l.source.stop();
      l.pan.disconnect();
    });
    this.bus?.disconnect();
    lofiMusic.place(0, 1);
  }
}

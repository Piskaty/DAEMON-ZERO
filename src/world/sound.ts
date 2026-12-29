import type { Storm } from './frameUniforms';
import { terminalSounds } from '../audio/terminalSounds';
import { lofiMusic } from '../audio/lofiEngine';
import { excitation, foleyRate, type Foley } from '../audio/foley';
import type { Channel } from '../audio/dialogue';
import { type Pose, type Vec, desk, start, tv, clamp, random, range } from './space';
import { SoundSource, PersonalSound, soundPath, roomTail, floorAt } from './acoustics';
import { coffeeTiming } from './carry';
import { railCrossings, railSpeed } from './railSound';
import { SinkSound } from './sinkSound';
import { beds, BuildingSound, washerRunning } from './buildingSound';
import { GlassFriction } from './glassFriction';
import type { PaneContact } from './paneContact';
import type { Sink } from './sink';
import { type Flat, lightsInto, trains } from './state';

type Layer = {
  source: AudioScheduledSourceNode;
  pan: StereoPannerNode;
  filter: BiquadFilterNode;
  level: GainNode;
};
const kettle: Vec = [-3.63, 1, 0.86];
const door: Vec = [2.814, 1.42, 2.96];
const radio: Vec = [3.587, 1.229, -0.315];
const tape: Vec = [-1.26, 1.2, 2.05];
const phone = desk(-0.55, 0.82, 0.35);
const personal: Partial<Record<Foley, number>> = {
  breath: 0, cloth: -.046, sip: .051, shutter: .082, eject: .059,
};
// The dry layer supplies contact texture. The excitation supplies the
// changing load, floor resonance and response of the mechanism.
const recorded: Partial<Record<Foley, [string, number, number]>> = {
  wood: ['board-a', 0.64, 0.28],
  breath: ['breath', .58, .54],
  brush: ['fur-a', 1.31, .213],
  blinds: ['blinds', 0.64, 0.54],
  pour: ['pour', 0.92, 0.154],
  sip: ['sip', 0.876, 0.156],
  purr: ['purr', 1.06, 0.119],
  swipe: ['swipe', .89, .26],
  shutter: ['shutter', .94, .36],
  eject: ['eject', .69, .52],
};
export class Soundscape {
  private power: [number, number, number, number] = [0, 0, 0, 0];
  private noise?: AudioBuffer;
  private layers: Layer[] = [];
  private ctx?: AudioContext;
  private bus?: GainNode;
  private pose = start();
  private tail?: ConvolverNode;
  private water?: SinkSound;
  private building?: BuildingSound;
  private friction?: GlassFriction;
  private buffers = new Map<string, AudioBuffer>();
  private sources = new Set<SoundSource | PersonalSound>();
  private slats = 0;
  private purrUntil = 0;
  private brush = 0;
  private nextDrop = 0;
  private nextDrip = 0;
  private disposed = false;
  private last = -1;
  private lastWeather = -1;
  private lastRail = -1;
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
    this.tail = roomTail(ctx);
    this.tail.connect(bus);
    this.water = new SinkSound(ctx, (input, at) => this.connect(input, at));
    this.building = new BuildingSound(ctx, this.bus, this.tail);
    this.friction = new GlassFriction(ctx, (input, at) => this.connect(input, at));
    terminalSounds.roomKnock = this.knock;
    terminalSounds.dialogue.route = this.dialogue;
    // Load a small bank of mono contact sounds in parallel. Every event has
    // a procedural layer and can play before these decodes complete.
    for (const id of ['board-b', 'fur-b', ...Object.values(recorded).map(([id]) => id), ...beds]) {
      void fetch('/audio/room/' + id + '.mp3').then(response => {
        if (!response.ok) throw Error(response.statusText);
        return response.arrayBuffer();
      }).then(data => ctx.decodeAudioData(data)).then(audio => {
        if (!this.disposed) this.buffers.set(id, audio);
      }).catch(() => undefined);
    }
    const noise = ctx.createBuffer(1, ctx.sampleRate * 8, ctx.sampleRate);
    this.noise = noise;
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = this.rnd() * 2 - 1;
    for (const frequency of [0, 0, 0, 58, 78, 0, 0, 0, 0, 0, 101, 105, 211]) {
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
  private knock = () => {
    if (!this.bus || this.muted) return false;
    this.play('knock', door);
    return true;
  };

  private connect(input: AudioNode, at: Vec, dialogue = false, pan?: number) {
    const source = pan !== undefined
      ? new PersonalSound(this.ctx!, input, this.bus!, this.tail!, pan)
      : new SoundSource(this.ctx!, input, dialogue ? this.ctx!.destination : this.bus!,
        this.tail!, this.pose, at, dialogue);
    if (source instanceof SoundSource) source.update(this.pose, this.slats);
    this.sources.add(source);
    return () => {
      source.dispose();
      this.sources.delete(source);
    };
  }

  private dialogue = (voice: GainNode, channel: Channel, key: string) => {
    const ctx = this.ctx;
    if (!ctx || !this.tail || this.muted || this.disposed) return;
    if (channel === 'radio' || channel === 'tape' || channel === 'door')
      return this.connect(voice, { radio, tape, door }[channel], true);
    // Keep Kieran centred inside the listener, with a quiet room return.
    if (channel === 'room' || key.startsWith('kieran_')) {
      const room = ctx.createGain();
      room.gain.value = 0.41;
      voice.connect(ctx.destination);
      voice.connect(room).connect(this.tail);
      return () => room.disconnect();
    }
    const pan = ctx.createStereoPanner();
    pan.pan.value = -0.164;
    voice.gain.value *= 1.26;
    voice.connect(pan).connect(ctx.destination);
    return () => pan.disconnect();
  };

  footstep(at: Vec, side: number, speed: number) {
    if (!this.ctx || this.muted) return;
    const material = floorAt(at);
    const strength = clamp(0.44 + 0.34 * speed, 0.41, 1.31);
    this.play(material, at, 0, (1 + side * 0.031) * (0.956 + this.rnd() * 0.12), strength);
    if (side > 0 || this.rnd() > 0.49) {
      this.play('cloth', [at[0], 1.19, at[2]], 0.047, 0.87 + this.rnd() * 0.27, strength);
    }
  }

  breathe(effort: number, cycle: number) {
    if (terminalSounds.dialogue.speaking) return;
    this.play('breath', this.pose.eye, 0, 3.63 / cycle, .167 + .54 * effort);
  }

  stroke(contact?: PaneContact) {
    this.friction?.update(this.disposed || this.muted || terminalSounds.isMuted() ? undefined : contact);
  }

  play(name: Foley, at: Vec = name === 'buzz' ? phone : tv, delay = 0, pitch = 1, level = 1) {
    const ctx = this.ctx;
    if (!ctx || !this.bus || !this.tail || this.disposed || this.muted || terminalSounds.isMuted()
      || this.sources.size >= 24 || level <= 0) return;
    if (name === 'purr') {
      if (ctx.currentTime < this.purrUntil) return;
      this.purrUntil = ctx.currentTime + 2.53 + delay;
    }
    const variable = ['wood', 'rug', 'mat', 'cloth', 'breath', 'purr', 'pane', 'drip', 'sip'].includes(name);
    const variant = name === 'brush' ? this.brush++ % 2 : variable ? Math.floor(this.rnd() * 3) : 0;
    const detail = recorded[name];
    const recording = detail && this.buffers.get(
      name === 'wood' && variant === 1 ? 'board-b' :
      name === 'brush' && variant === 1 ? 'fur-b' : detail[0]);
    const key = name + variant + (recording ? '-layered' : '');
    let clip = this.buffers.get(key);
    if (!clip) {
      const samples = excitation(name, 37 + variant * 23);
      const length = Math.max(samples.length, Math.ceil((recording?.duration ?? 0) * foleyRate));
      clip = ctx.createBuffer(1, length, foleyRate);
      const data = clip.getChannelData(0);
      data.set(samples);
      if (recording && detail) {
        const pcm = recording.getChannelData(0), step = recording.sampleRate / foleyRate;
        const offset = name === 'wood' ? 0.037 : name === 'sip' ? 0.092 : 0;
        for (let i = 0; i < length; i++) {
          const x = step * (i + offset * foleyRate), j = Math.floor(x);
          const sample = (pcm[j] ?? 0) * (1 - (x - j)) + (pcm[j + 1] ?? 0) * (x - j);
          // A trimmed footfall or swallow can start mid-wave.
          data[i] = data[i]! * detail[2] + sample * detail[1] * Math.min(1, i / 97);
        }
      }
      this.buffers.set(key, clip);
    }
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = clip;
    const fixed = name === 'warning' || name === 'eject' || name === 'shutter';
    src.playbackRate.value = pitch * (fixed ? 1 : 0.966 + this.rnd() * 0.068);
    gain.gain.value = level * (name === 'purr' && !recording ? .47 : 1);
    src.connect(gain);
    const detach = this.connect(gain, at, false, personal[name]);
    const when = ctx.currentTime + delay;
    src.onended = detach;
    src.start(when);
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
    railTime = s.rail,
    reduced = false,
    sink?: Sink,
  ) {
    this.pose = pose;
    this.muted = muted;
    this.slats = s.blinds;
    const ctx = this.ctx;
    if (!ctx || !this.bus || this.disposed) return;
    const now = ctx.currentTime,
      t = storm.time;
    this.water?.update(muted ? undefined : sink, now, pose.eye);
    this.bus.gain.setTargetAtTime(muted ? 0 : s.phones ? 0.31 : 1, now, muted ? 0.012 : 0.08);
    // Schedule on the audio clock just ahead of arrival. Crossing this
    // short window only once avoids duplicates when the visuals pause.
    const speech = terminalSounds.dialogue.speaking;
    const out = (focused ? 0.49 : 1) * (1 - 0.69 * peek) * (1 - 0.6 * pull) * (speech ? 0.73 : 1);
    const arrival = storm.arrival;
    const previous = this.lastWeather;
    this.lastWeather = storm.time;
    if (!muted && previous >= 0 && storm.time - previous < 0.25 &&
        previous < arrival - 0.04 && storm.time >= arrival - 0.04) {
      this.thunder(storm, out, now + Math.max(0, arrival - storm.time));
    }
    const previousRail = this.lastRail;
    this.lastRail = railTime;
    if (muted) {
      this.last = -1;
      return;
    }
    const [rail, , crown, block] = lightsInto(this.power, s);
    if (rail > 0.01 && railTime !== previousRail) railCrossings(previousRail, railTime, event => {
      if (event.cue === 'arc' && reduced) return;
      const distance = Math.hypot(event.at[0] - pose.eye[0], event.at[1] - pose.eye[1], event.at[2] - pose.eye[2]);
      this.play(event.cue, event.at, distance / 343, event.pitch, event.gain * out * rail);
    });
    if (Math.abs(this.last - t) < 0.055) return;
    const last = this.last;
    this.last = t;
    for (const source of this.sources) if (source instanceof SoundSource) source.update(pose, this.slats, now);
    const [rain, fog] = storm.weather;
    const layer = (i: number, at: Vec, amp: number, cutoff: number) => {
      const { pan, gain, cutoff: limit } = soundPath(pose, at, s.blinds),
        l = this.layers[i]!;
      l.pan.pan.setTargetAtTime(pan, now, 0.09);
      l.filter.frequency.setTargetAtTime(Math.min(limit, cutoff), now, 0.1);
      l.level.gain.setTargetAtTime(amp * gain, now, i === 3 ? 0.6 : 0.16);
    };
    const train = trains(railTime);
    const speed = railSpeed(railTime);
    const motor: Vec = [train * 0.73, -1.74, -11.57];
    const tunnel = 1 - range(Math.abs(train), 47, 68);
    const traction = tunnel * rail * out * Math.exp(-Math.abs(train) * 0.072) * Math.min(1, speed * 0.46);
    const gust = 0.9 + 0.08 * Math.sin(t * 0.461) + 0.06 * Math.sin(t * 1.524);
    this.building?.update(this.buffers, now, t, pose, s, out, rain * gust, storm.weather[2], block, train, speed, rail);
    const rainLevel = this.buffers.has('gutter') ? .51 : 1;
    layer(0, [-1, 1.42, -3], rainLevel * rain * 0.069 * out * gust, 3950 - 1570 * this.slats);
    layer(1, [2.64, 0.3, -3], rainLevel * rain * 0.087 * out * (0.87 + 0.13 * Math.sin(t * 0.94)), 1120);
    layer(2, [1, -3, -5], out * 0.094 * (0.46 + 0.54 * crown), 412 - fog * 149);
    layer(3, [-3, 0.35, -1.23], block * 0.014, 235);
    layer(
      4,
      [-1, -1.7, -0.7],
      block *
        (0.009 + 0.006 * Math.sin(t * 7.9)) *
        (washerRunning(s) ? this.buffers.has('drum') ? .43 : 1 : 0),
      95,
    );
    layer(5, tv, off ? 0 : 0.033 + 0.006 * load + 0.097 * pull, 788 + load * 101 + 2360 * pull);
    layer(
      6,
      motor,
      tunnel * rail * out * 0.057 * Math.exp(-Math.abs(train) * 0.095) +
        traction * (this.buffers.has('railbed') ? .294 : .618),
      274 + speed * 47,
    );
    const brewing = s.brew >= 0 && s.time - s.brew < 6 && block > 0;
    const pour = s.time - s.poured;
    const pouring = pour > coffeeTiming.first && pour < coffeeTiming.last;
    layer(
      7,
      kettle,
      brewing ? 0.175 * (0.73 + 0.19 * Math.sin(t * 15) + 0.14 * Math.sin(t * 10.1)) : pouring ? 0.043 : 0,
      pouring ? 1240 + 860 * pour : 971,
    );
    layer(8, pull ? tv : [-1, -3, -3], rain * 0.133 * out + 0.24 * pull, 206 + 391 * pull);
    layer(9, radio, block * (s.radio === 1 || s.radio === 2 ? 0.042 : 0), 1784);
    // The ballast in the stairwell becomes audible through the door.
    layer(10, [2.82, 2.38, 4.23], peek * block * (0.014 + 0.003 * Math.sin(t * 7)), 342);
    for (const i of [11, 12]) {
      const hz = (89 + 32.6 * speed) * (i === 11 ? 1 : 2.012);
      (this.layers[i]!.source as OscillatorNode).frequency.setTargetAtTime(hz, now, 0.091);
      layer(i, motor, traction * (i === 11 ? 0.043 : 0.017), hz * 1.46);
    }
    const pos = soundPath(pose, tv);
    lofiMusic.place(
      s.phones ? 0 : pos.pan * 0.86,
      !quiet && s.radio === 0 ? (s.phones ? 1 : block * pos.gain * 0.86) * (speech ? 0.65 : 1) : 0,
    );
    if (last < 0 || t <= last || t - last > 0.5) return;
    const beat = (period: number, offset = 0) =>
      Math.floor((last - offset) / period) !== Math.floor((t - offset) / period);
    if (rain > 0.16 && t > this.nextDrop) {
      this.nextDrop = t + (0.138 + 1.54 * this.rnd() ** 2) / Math.max(0.31, rain);
      const x = this.rnd() * 7.4 - 3.7;
      this.play('pane', [x, 0.79 + this.rnd() * 1.97, -2.987], 0,
        0.73 + this.rnd() * 0.63, out * rain * (0.34 + 0.72 * this.rnd()));
    }
    if (brewing && t > this.nextDrip) {
      this.nextDrip = t + 0.17 + 0.42 * this.rnd();
      this.play('drip', kettle, 0, 0.84 + this.rnd() * 0.48);
    }
    if (beat(1.71) && typing) {
      const keyboard = desk(0, 0.855, 0.317);
      this.play('tap', keyboard);
      this.play('tap', keyboard, 0.166);
    }
    if (block < 0.12 && this.block >= 0.12) this.play('relay');
    this.block = block;
  }
  dispose() {
    this.disposed = true;
    if (terminalSounds.roomKnock === this.knock) terminalSounds.roomKnock = undefined;
    if (terminalSounds.dialogue.route === this.dialogue) terminalSounds.dialogue.route = undefined;
    this.water?.dispose();
    this.building?.dispose();
    this.friction?.update();
    for (const source of this.sources) source.dispose();
    this.sources.clear();
    this.buffers.clear();
    this.tail?.disconnect();
    this.layers.forEach((l) => {
      l.source.stop();
      l.pan.disconnect();
    });
    this.bus?.disconnect();
    lofiMusic.place(0, 1);
  }
}

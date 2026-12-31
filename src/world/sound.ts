import type { Storm } from './frameUniforms';
import { terminalSounds } from '../audio/terminalSounds';
import { lofiMusic } from '../audio/lofiEngine';
import type { Foley } from '../audio/foley';
import { FoleyBank, recordings } from '../audio/foleyBank';
import type { Channel } from '../audio/dialogue';
import { type Pose, type Vec, bearings, desk, start, tv, clamp, random, range } from './space';
import { SoundSource, PersonalSound, soundPath, roomTail, floorAt, deckSpace } from './acoustics';
import { coffeeTiming } from './carry';
import { railCrossings, railSpeed } from './railSound';
import { SinkSound } from './sinkSound';
import { beds, BuildingSound, washerRunning, washerSpin } from './buildingSound';
import { RoadSound } from './roadSound';
import { GlassFriction } from './glassFriction';
import { ChimePlayer, stationChime } from './stationChime';
import { ProjectorSound, type SlideCue } from './projectorSound';
import { VentilatorSound } from './ventilatorSound';
import type { PaneContact } from './paneContact';
import type { Sink } from './sink';
import { type Flat, lightsInto, trains } from './state';

type Layer = {
  source: AudioScheduledSourceNode;
  pan: StereoPannerNode;
  filter: BiquadFilterNode;
  level: GainNode;
  path?: ReturnType<typeof soundPath>;
  at: Vec;
  volume: number;
  cutoff: number;
};
const kettle: Vec = [-3.63, 1, 0.86];
const door: Vec = [2.814, 1.42, 2.96];
const radio: Vec = [3.587, 1.229, -0.315];
const tape: Vec = [-1.26, 1.2, 2.05];
const phone = desk(-0.55, 0.82, 0.35);
const personal: Partial<Record<Foley, number>> = {
  breath: 0, cloth: -.046, sip: .051, shutter: .082, eject: .059, print: -.17, pads: .018,
};

export class Soundscape {
  private power: [number, number, number, number] = [0, 0, 0, 0];
  private noise?: AudioBuffer;
  private layers: Layer[] = [];
  private ctx?: AudioContext;
  private bus?: GainNode;
  private body?: GainNode;
  private cupFilter?: BiquadFilterNode;
  private wear = 0;
  private phones = false;
  private previousSeal = -2;
  private pose = start();
  private listener = start();
  private lastSlats = -1;
  private stage?: ReturnType<typeof deckSpace>;
  private tail?: ConvolverNode;
  private water?: SinkSound;
  private building?: BuildingSound;
  private road = new RoadSound();
  private friction?: GlassFriction;
  private rubbing = 0;
  private lastCatch = -1;
  private platformBell?: ChimePlayer;
  private printBell?: ChimePlayer;
  private optical?: ProjectorSound;
  private ventilator?: VentilatorSound;
  private buffers = new Map<string, AudioBuffer>();
  private sources = new Set<SoundSource | PersonalSound>();
  private slats = 0;
  private purrUntil = 0;
  private cat?: Vec;
  private foley?: FoleyBank;
  private nextDrop = 0;
  private nextDrip = 0;
  private disposed = false;
  private last = -1;
  private lastWeather = -1;
  private lastRail = -1;
  private rnd = random(307);
  private muted = false;
  private block = 1;
  private inRoom = false;
  unlock() {
    if (this.disposed || terminalSounds.isMuted()) return;
    const ctx = terminalSounds.ensureContext();
    if (!ctx || this.ctx) return;
    this.ctx = ctx;
    const bus = (this.bus = ctx.createGain());
    bus.gain.value = 0.0001;
    // The earcups shield external sound but leave the wearer's breath,
    // clothes and hand-held objects audible through the seal.
    const filter = this.cupFilter = ctx.createBiquadFilter();
    filter.type = 'highshelf';
    filter.frequency.value = 1180;
    bus.connect(filter).connect(ctx.destination);
    const body = this.body = ctx.createGain();
    body.gain.value = 0;
    body.connect(ctx.destination);
    document.addEventListener('visibilitychange', this.visibility);
    this.foley = new FoleyBank(ctx, this.buffers, this.background);
    this.tail = roomTail(ctx);
    this.tail.connect(bus);
    this.water = new SinkSound(ctx, (input, at) => this.connect(input, at));
    this.building = new BuildingSound(ctx, this.bus, this.tail);
    this.friction = new GlassFriction(ctx, this.foley, (input, at) => this.connect(input, at));
    this.platformBell = new ChimePlayer(ctx, this.foley, (input, at) => this.connect(input, at));
    this.printBell = new ChimePlayer(ctx, this.foley, (input, at) => this.connect(input, at));
    this.optical = new ProjectorSound(ctx, (input, at) => this.connect(input, at),
      (name, at, delay, pitch, gain) => this.play(name, at, delay, pitch, gain));
    this.ventilator = new VentilatorSound(ctx, (input, at) => this.connect(input, at),
      (at, on) => this.play('detent', at, 0, on ? .944 : 1.06, 1.23));
    terminalSounds.roomKnock = this.knock;
    terminalSounds.roomPing = this.ping;
    terminalSounds.dialogue.route = this.dialogue;
    // Load a small bank of mono contact sounds in parallel. Every event has
    // a procedural layer and can play before these decodes complete.
    for (const id of ['transformer', 'thunder', ...recordings, ...beds]) {
      void fetch('/audio/room/' + id + '.mp3').then(response => {
        if (!response.ok) throw Error(response.statusText);
        return response.arrayBuffer();
      }).then(data => ctx.decodeAudioData(data)).then(audio => {
        if (!this.disposed) this.buffers.set(id, audio);
      }).catch(() => undefined);
    }
  }

  private background = (noise: AudioBuffer, seed: number) => {
    const ctx = this.ctx, bus = this.bus;
    if (!ctx || !bus || this.disposed) return;
    this.noise = noise;
    this.rnd = random(seed);
    for (const frequency of [0, 0, 0, 58, 78, 0, 0, 0, 0, 0, 101, 105, 211, 0]) {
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
      this.layers.push({ source, pan, filter, level, volume: 0, cutoff: 0, at: [0, 0, 0] });
    }
  };

  private visibility = () => {
    // The browser may stop presenting frames before the next update.
    if (document.hidden && this.ctx) {
      if (!this.muted) lofiMusic.place(0);
      this.muted = true;
      this.last = -1;
      this.mix(this.ctx.currentTime, -1);
      this.stroke();
    }
  };

  private mix(now: number, seal: number) {
    if (seal === this.previousSeal) return;
    this.previousSeal = seal;
    const off = seal < 0;
    if (off) {
      this.water?.stopTip();
      this.platformBell?.stop();
      this.printBell?.stop();
    }
    this.bus!.gain.setTargetAtTime(off ? 0 : 1 - .61 * seal, now, off ? .012 : .043);
    this.body!.gain.setTargetAtTime(off ? 0 : 1 - .16 * seal, now, off ? .012 : .043);
    this.cupFilter!.gain.setTargetAtTime(off ? 0 : -12.3 * seal, now, .039);
  }

  private headset(dt: number, wearing: boolean, still: boolean) {
    const previous = this.wear;
    const reset = this.last < 0 || dt < 0 || dt > .25;
    this.wear = reset || still ? Number(wearing) : clamp(previous + (wearing ? 1 : -1) * dt / .63);
    if (!reset) {
      if (this.phones !== wearing) this.play('cloth', this.pose.eye, 0, wearing ? .87 : 1.21, .63);
      if ((previous > .824) !== (this.wear > .824))
        this.play('pads', this.pose.eye, 0, wearing ? .94 : 1.18, wearing ? .95 : .63);
    }
    this.phones = wearing;
    return range(this.wear, .67, .972);
  }

  // The unanswered message is physically on the desk. In the terminal
  // and the illustrated fallback it retains its usual centred presentation.
  private ping = (voice: GainNode) => {
    if (!this.inRoom || !this.bus || this.muted) return;
    voice.gain.value *= 1.15;
    return this.connect(voice, phone);
  };

  private knock = () => {
    if (!this.bus || this.muted) return false;
    this.play('knock', door);
    return true;
  };

  private connect(input: AudioNode, at: Vec, dialogue: boolean | 'phone' = false, pan?: number) {
    const source = pan !== undefined
      ? new PersonalSound(this.ctx!, input, this.body!, this.tail!, pan)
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
    // The small speakerphone on the desk has very little bass and a
    // narrow presence peak. Keep both voices legible during head turns.
    const body = ctx.createBiquadFilter(), cone = ctx.createBiquadFilter(), edge = ctx.createBiquadFilter();
    body.type = 'lowshelf';
    body.frequency.value = 516;
    body.gain.value = -5.8;
    cone.type = 'peaking';
    cone.frequency.value = 1730;
    cone.Q.value = 1.46;
    cone.gain.value = 2.71;
    edge.type = 'highshelf';
    edge.frequency.value = 3540;
    edge.gain.value = -4.7;
    voice.gain.value *= 1.141;
    voice.connect(body).connect(cone).connect(edge);
    return this.connect(edge, phone, 'phone');
  };

  footstep(at: Vec, side: number, speed: number) {
    if (!this.ctx || this.muted) return;
    const material = floorAt(at);
    const strength = clamp(0.44 + 0.34 * speed, 0.41, 1.31);
    this.play(material, at, 0, (1 + side * 0.031) * (0.956 + this.rnd() * 0.12), strength);
    if (material === 'wood' && speed > .65) {
      // Same row spacing and offset as plankCoord in finishes.ts. A
      // given loose joint always complains under a returning foot.
      const row = Math.floor((at[2] + .088) / .163);
      const joint = Math.abs(row * 71 + Math.floor(at[0] * .68) * 157);
      if (joint % 7 === 3) this.play('creak', at, .084, .78 + .034 * (joint % 13), strength * .96);
    }
    if (side > 0 || this.rnd() > 0.49) {
      this.play('cloth', [at[0], 1.19, at[2]], 0.047, 0.87 + this.rnd() * 0.27, .77 * strength);
    }
  }

  breathe(effort: number, cycle: number) {
    if (terminalSounds.dialogue.speaking) return;
    this.play('breath', this.pose.eye, 0, 3.63 / cycle, .167 + .54 * effort);
  }

  tip(at: Vec, seconds: number, strength: number, wash: number) {
    if (!this.foley || this.disposed || this.muted || terminalSounds.isMuted() || seconds <= 0 || strength <= 0) return;
    this.water?.tip(this.foley.fixed('tip'), at, seconds, strength, wash);
  }

  stopTip() {
    this.water?.stopTip();
  }

  stroke(contact?: PaneContact) {
    if (this.disposed || this.muted || terminalSounds.isMuted()) contact = undefined;
    this.friction?.update(contact);
    if (contact?.answerSound) {
      const at = bearings[1]!.point, eye = this.pose.eye;
      const delay = Math.hypot(at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]) / 343;
      // The board starts tracing a quarter second after its relay closes.
      this.platformBell?.play(stationChime(contact.field.data, contact.replySeconds), at, .25 + delay, false);
    } else if (contact && !contact.signal[0]) this.platformBell?.stop();
    const now = this.ctx?.currentTime ?? 0;
    const pressure = contact?.drawing ? Math.sqrt(contact.rubbing) * contact.hand[3] : 0;
    if (contact && pressure > .31 && this.rubbing <= .31 && now - this.lastCatch > .246) {
      this.lastCatch = now;
      const dry = contact.dryness > .31;
      this.play(dry ? 'drypad' : 'wetpad', contact.pad, 0, .95 + .17 * contact.dryness, 1.23);
    }
    this.rubbing = pressure;
  }

  projector(at: Vec, running: boolean, slide?: SlideCue, chime?: string) {
    if (this.disposed) return;
    const muted = this.muted || terminalSounds.isMuted();
    if (!running || slide || muted) this.printBell?.stop();
    if (!muted && running && slide === 'load' && chime) this.printBell?.play(chime, at, .567, true);
    this.optical?.update(at, running, slide, this.buffers.get('transformer'), this.noise, this.pose.eye,
      muted, this.lastWeather);
  }

  fan(on: boolean, speed: number, angle: number) {
    if (this.disposed) return;
    this.ventilator?.update(on, this.power[3] > .32 ? this.power[3] : 0, speed, angle, this.pose.eye, this.noise,
      this.muted || terminalSounds.isMuted());
  }

  // A restored save can be on a different clock with different switch
  // positions. Keep the decoded bank, discard the old mechanical state.
  resetDevices() {
    this.water?.stopTip();
    this.platformBell?.stop();
    this.printBell?.stop();
    this.optical?.reset();
    this.ventilator?.reset();
    this.stroke();
    this.road = new RoadSound();
    this.last = this.lastRail = this.lastWeather = -1;
    this.nextDrop = this.nextDrip = this.purrUntil = 0;
  }

  play(name: Foley, at: Vec = name === 'buzz' ? phone : tv, delay = 0, pitch = 1, level = 1) {
    const ctx = this.ctx;
    if (!ctx || !this.bus || !this.tail || this.disposed || this.muted || terminalSounds.isMuted()
      || this.sources.size >= 24 || level <= 0) return;
    if (name === 'purr') {
      if (ctx.currentTime < this.purrUntil) return;
      this.purrUntil = ctx.currentTime + 2.53 + delay;
      this.cat = at;
    } else if (name === 'blinds') {
      // The control ratchets half a length on the way down and takes
      // the full weight of the stack as it comes back up.
      pitch *= this.slats > .9 ? .829 : this.slats > .1 ? 1.07 : 1.19;
      if (this.slats > .1) this.play('sash', [.36, 1.36, -2.91], delay + .49 / pitch, .89, .64);
    } else if (name === 'cup' || name === 'lift') {
      if (at[0] < -3) pitch *= 1.09;
      else if (at[2] < -2.5) pitch *= .966;
      else { pitch *= .907; level *= .78; }
    } else if (name === 'sit') {
      this.play('cloth', this.pose.eye, delay + .076, .78, .93);
    } else if (name === 'spill') {
      if (at[1] < .1) {
        if (floorAt(at) !== 'wood') name = 'soak';
        else pitch *= .85;
      } else if (at[1] > .91) {
        pitch *= 1.16;
      } else if (at[1] < .66) {
        pitch *= .945;
      }
    }
    if ((name === 'warning' || name === 'relay') && terminalSounds.dialogue.speaking) level *= .67;
    // The few milliseconds of a fingertip catching can disappear under
    // a loud consonant. Taper the extra presence down in gaps in speech.
    if (name === 'detent' || name === 'wetpad' || name === 'drypad')
      level *= 1 + .77 * Math.sqrt(terminalSounds.dialogue.level());
    const fixed = name === 'warning' || name === 'eject' || name === 'shutter';
    const rate = pitch * (fixed ? 1 : .966 + this.rnd() * .068);
    const gain = ctx.createGain();
    gain.gain.value = level;
    const detach = this.connect(gain, at, false, personal[name]);
    this.foley!.trigger(name, gain, ctx.currentTime + delay, rate, this.rnd(), detach);
  }

  private thunder(storm: Storm, volume: number, when: number) {
    const ctx = this.ctx, noise = this.noise;
    if (!ctx || !this.bus || !noise || !storm.intensity || terminalSounds.isMuted()) return;
    const strength = volume * storm.intensity / (1 + (storm.distance / 880) ** 2);
    const far = range(storm.distance, 427, 1580);
    const window: Vec = [storm.azimuth * 4.12, 2.43, -3.115];
    const wave = ctx.createGain();
    wave.gain.value = strength;
    const detach = this.connect(wave, window);
    let active = 0;
    const follow = (src: AudioBufferSourceNode) => {
      active++;
      src.onended = () => { if (--active === 0) detach(); };
    };
    // Let the crack through the same patch of glass as the flash.
    // The rolling low end arrives in longer, less directional waves.
    const sample = this.buffers.get('thunder');
    if (sample) {
      const src = ctx.createBufferSource(), air = ctx.createBiquadFilter(), level = ctx.createGain();
      src.buffer = sample;
      src.playbackRate.value = .92 - .154 * far + .07 * Number(storm.fork);
      air.frequency.value = 2810 - 2410 * far;
      air.Q.value = -2.7;
      level.gain.value = .939;
      src.connect(air).connect(level).connect(wave);
      follow(src);
      src.start(when);
    }
    if (strength > .23)
      this.play('sash', [window[0], 1.16, -2.928], when - ctx.currentTime + .067, .817, strength * 1.17);
    const pulse = (delay: number, hz: number, duration: number, level: number, q: number, attack: number) => {
      const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), env = ctx.createGain();
      const onset = when + delay;
      src.buffer = noise;
      src.playbackRate.value = .68 + .073 * this.rnd();
      filter.frequency.value = hz;
      filter.Q.value = q;
      env.gain.setValueAtTime(0, onset);
      env.gain.linearRampToValueAtTime(level, onset + attack);
      env.gain.exponentialRampToValueAtTime(.00001, onset + duration);
      src.connect(filter).connect(env).connect(wave);
      follow(src);
      src.start(onset, 3.8 * this.rnd());
      src.stop(onset + duration);
    };
    // The thin leading edges follow the same stroke train as the flash.
    // Distant thunder loses them, leaving just the longer pressure waves.
    const edge = .53 * (1 - far), tint = 1870 - 1430 * far;
    if (edge) {
      pulse(0, tint, .331, edge, -.3, .0027);
      pulse(.126, tint * .71, .273, edge * .71, -.1, .0031);
      if (storm.triple) pulse(.267, tint * .874, .32, edge * .46, .18, .0024);
    }
    const rumble = sample ? .746 : 1;
    pulse(.015, 136 - .038 * storm.distance, 1.3, .71 * rumble, .74, .067);
    pulse(.17, 47, 4.7, 1.12 * rumble, 1.06, .315);
    pulse(.69, 34, 3.8, .83 * rumble, 1.31, .257);
    pulse(1.13, 69, 3.3, .61 * rumble, .92, .416);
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
    this.inRoom = !focused;
    this.muted = muted;
    this.slats = s.blinds;
    const ctx = this.ctx;
    if (!ctx || !this.bus || this.disposed) return;
    const now = ctx.currentTime,
      t = storm.time;
    this.water?.update(muted ? undefined : sink, now, pose.eye);
    const seal = this.headset(t - this.lastWeather, s.phones, reduced || muted);
    this.mix(now, muted ? -1 : seal);
    // Schedule on the audio clock just ahead of arrival. Crossing this
    // short window only once avoids duplicates when the visuals pause.
    const speech = terminalSounds.dialogue.speaking;
    this.platformBell?.dialogue(speech);
    this.printBell?.dialogue(speech);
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
      const level = event.gain * out * rail;
      this.play(event.cue, event.at, distance / 343, event.pitch, level * (event.cue === 'wheel' ? 1.34 : 1));
      if (event.cue === 'brake') {
        this.play('pressure', event.at, distance / 343 + .276, event.pitch * .91, level * 1.46);
        if (event.time < 7) {
          this.play('disc', event.at, distance / 343, 1, level);
          this.play('sash', [-.92, .74, -2.892], distance / 343 + .37, .82, level * .47);
        }
      }
    });
    if (!this.noise) return;
    if (t >= this.last && t - this.last < .029) return;
    const last = this.last;
    this.last = t;
    // Audio parameters continue converging on the audio thread. While
    // stationary only moving sources need another set of acoustic rays.
    const prior = this.listener, eye = pose.eye;
    const moved = last < 0 || this.lastSlats !== this.slats || prior.yaw !== pose.yaw || prior.pitch !== pose.pitch ||
      prior.eye[0] !== eye[0] || prior.eye[1] !== eye[1] || prior.eye[2] !== eye[2];
    if (moved) {
      prior.yaw = pose.yaw;
      prior.pitch = pose.pitch;
      prior.eye[0] = eye[0];
      prior.eye[1] = eye[1];
      prior.eye[2] = eye[2];
      this.lastSlats = this.slats;
    }
    const [rain, fog] = storm.weather;
    this.road.update(t, rain, (cue, at, pitch, gain) => {
      const distance = Math.hypot(at[0] - pose.eye[0], at[1] - pose.eye[1], at[2] - pose.eye[2]);
      this.play(cue, at, distance / 343, pitch, gain * out);
    });
    for (const source of this.sources) if (source instanceof SoundSource) source.update(pose, this.slats, now, moved);
    const layer = (i: number, at: Vec, amp: number, cutoff: number) => {
      const l = this.layers[i]!;
      if (moved || !l.path || l.at[0] !== at[0] || l.at[1] !== at[1] || l.at[2] !== at[2]) {
        l.at[0] = at[0];
        l.at[1] = at[1];
        l.at[2] = at[2];
        l.path = soundPath(pose, at, s.blinds);
        l.pan.pan.setTargetAtTime(l.path.pan, now, .09);
      }
      const hz = Math.min(l.path.cutoff, cutoff), volume = amp * l.path.gain;
      if (hz !== l.cutoff) l.filter.frequency.setTargetAtTime(l.cutoff = hz, now, .1);
      if (volume !== l.volume) l.level.gain.setTargetAtTime(l.volume = volume, now, i === 3 ? .6 : .16);
    };
    const train = trains(railTime);
    const speed = railSpeed(railTime);
    // At arm's length the purr and the trucks below the platform
    // overlap. Leave the warning bell and the wheel contacts intact.
    const cat = this.cat;
    const close = cat && now < this.purrUntil ? range(this.purrUntil - now, 0, .51) *
      (1 - range(Math.hypot(pose.eye[0] - cat[0], pose.eye[1] - cat[1], pose.eye[2] - cat[2]), .53, 1.72)) : 0;
    const rolling = rail * (1 - .32 * close);
    const motor: Vec = [train * 0.73, -1.74, -11.57];
    const tunnel = 1 - range(Math.abs(train), 47, 68);
    const traction = tunnel * rolling * out * Math.exp(-Math.abs(train) * 0.072) * Math.min(1, speed * 0.46);
    const gust = 0.9 + 0.08 * Math.sin(t * 0.461) + 0.06 * Math.sin(t * 1.524);
    this.building?.update(this.buffers, now, t, pose, s, out, rain * gust, storm.weather[2], block, train, speed, rolling,
      this.rubbing);
    const rainLevel = (this.buffers.has('gutter') ? .39 : 1) * (1 - .25 * this.rubbing);
    layer(0, [-1, 1.42, -3], rainLevel * rain * 0.069 * out * gust, 3950 - 1570 * this.slats);
    layer(1, [2.64, 0.3, -3], rainLevel * rain * 0.087 * out * (0.87 + 0.13 * Math.sin(t * 0.94)), 1120);
    layer(2, [1, -3, -5], out * 0.067 * (0.46 + 0.54 * crown), 412 - fog * 149);
    layer(3, [-3, 0.35, -1.23], block * 0.014, 235);
    layer(
      4,
      [-1, -1.7, -0.7],
      block *
        (0.009 + 0.006 * Math.sin(t * 7.9)) *
        (washerRunning(s) ? washerSpin(t) * (this.buffers.has('drum') ? .43 : 1) : 0),
      95,
    );
    layer(5, tv, off ? 0 : 0.033 + 0.006 * load + 0.038 * pull, 788 + load * 101 + 955 * pull);
    layer(
      6,
      motor,
      tunnel * rolling * out * 0.057 * Math.exp(-Math.abs(train) * 0.095) +
        traction * (this.buffers.has('railbed') ? .294 : .618),
      274 + speed * 47,
    );
    const brewing = s.brew >= 0 && s.time - s.brew < 6 && block > 0;
    const pour = s.time - s.poured;
    const pouring = s.drawn >= .999 && pour > coffeeTiming.first && pour < coffeeTiming.last;
    layer(
      7,
      kettle,
      brewing ? 0.175 * (0.73 + 0.19 * Math.sin(t * 15) + 0.14 * Math.sin(t * 10.1)) : pouring ? 0.043 : 0,
      pouring ? 1240 + 860 * pour : 971,
    );
    layer(8, [-1, -3, -3], rain * .117 * out, 206);
    layer(9, radio, block * (s.radio === 1 || s.radio === 2 ? 0.042 : 0), 1784);
    // The ballast in the stairwell becomes audible through the door.
    layer(10, [2.82, 2.38, 4.23], peek * block * (0.014 + 0.003 * Math.sin(t * 7)), 342);
    for (const i of [11, 12]) {
      const hz = (89 + 32.6 * speed) * (i === 11 ? 1 : 2.012);
      (this.layers[i]!.source as OscillatorNode).frequency.setTargetAtTime(hz, now, 0.091);
      layer(i, motor, traction * (i === 11 ? 0.043 : 0.017), hz * 1.46);
    }
    const diesel = this.road.load;
    layer(13, this.road.bus, out * diesel * (.37 + .042 * Math.sin(t * 11.57)), 133 + diesel * 162);
    if (moved || !this.stage || this.stage.room !== 1 - seal) this.stage = deckSpace(pose, seal);
    const space = this.stage;
    const music = !quiet && s.radio === 0 ? (seal + block * space.gain * .934) * (speech ? .65 : 1) : 0;
    lofiMusic.place(music * (1 - .16 * close), space);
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
    if (this.ctx) document.removeEventListener('visibilitychange', this.visibility);
    if (terminalSounds.roomKnock === this.knock) terminalSounds.roomKnock = undefined;
    if (terminalSounds.roomPing === this.ping) terminalSounds.roomPing = undefined;
    if (terminalSounds.dialogue.route === this.dialogue) terminalSounds.dialogue.route = undefined;
    this.foley?.dispose();
    this.water?.dispose();
    this.printBell?.stop();
    this.platformBell?.stop();
    this.optical?.dispose();
    this.ventilator?.reset();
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
    this.cupFilter?.disconnect();
    this.body?.disconnect();
    lofiMusic.place(1);
  }
}

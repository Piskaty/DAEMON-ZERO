import { describe, expect, it, vi } from 'vitest';
import { diffuseTail } from '../audio/ambience';
import { Dialogue } from '../audio/dialogue';
import { excitation, foleyCues, skinGrain, variations } from '../audio/foley';
import { loopEnd } from '../audio/seam';
import { deckSpace, earDelay, reflections, soundPath } from '../world/acoustics';
import { washerSpin } from '../world/buildingSound';
import { ProjectorDrive } from '../world/projectorSound';
import { busPosition } from '../world/railEvents';
import { RoadSound } from '../world/roadSound';
import { add, fan, fanAngle, rotate, start, type Pose, type Vec } from '../world/space';
import { fanRPM, Ventilator } from '../world/ventilator';
import { bladeHarmonics, fanResponse } from '../world/ventilatorSound';

const listener: Pose = { eye: [0, 1.52, 0], yaw: 0, pitch: 0 };

describe('ear and room paths', () => {
  it('mirrors arrival times at ear height and keeps the footfall underneath the listener', () => {
    const time = (at: Vec) => earDelay(soundPath(listener, at).pan);
    const right = time([2, 1.52, 0]);
    expect(right).toBeGreaterThan(.00062);
    expect(right).toBeLessThan(.00069);
    expect(time([-2, 1.52, 0])).toBe(-right);
    expect(time([0, 1.52, -2])).toBe(0);
    expect(time([0, 1.52, 2])).toBe(0);
    expect(time([.11, .03, -.16])).toBeLessThan(.00005);
    expect(time([0, 1.52, 0])).toBe(0);
  });

  it('responds to partial obstruction at the desk edge and preserves the sound above the sill', () => {
    const clear = soundPath(listener, [.4, .04, -2.28]);
    const edge = soundPath(listener, [.6, .04, -2.28]);
    const inside = soundPath(listener, [1.84, .04, -2.28]);
    expect(edge.occlusion).toBeGreaterThan(clear.occlusion);
    expect(edge.occlusion).toBeLessThan(inside.occlusion);
    expect(edge.cutoff).toBeLessThan(clear.cutoff);
    expect(edge.cutoff).toBeGreaterThan(inside.cutoff);
    const track: Vec = [-2.7, -1.84, -11.49];
    const brake = soundPath(start(), track);
    expect(brake.cutoff).toBeGreaterThan(1100);
    expect(brake.cutoff).toBeLessThanOrEqual(brake.transmission);
    expect(soundPath(start(), track, 1).cutoff).toBeLessThan(brake.cutoff);
    const cab = soundPath(listener, [7, -12.8, -8.22]);
    expect(cab.distance).toBeGreaterThan(Math.hypot(7, 14.32, 8.22));
  });

  it('changes the glass reflection independently when the slats come down', () => {
    const at: Vec = [0, 1.52, -2];
    const echoes = reflections(listener, at);
    const glass = echoes.find(e => Math.abs(e.delay - 2 / 343) < .00001)!;
    const floor = echoes.find(e => e !== glass)!;
    const open = echoes.map(e => ({ cutoff: e.cutoff, gain: e.gain }));
    const first = open[echoes.indexOf(glass)]!;
    const second = open[echoes.indexOf(floor)]!;
    for (const echo of echoes) echo.follow(listener, 2, 1);
    expect(glass.gain).toBeLessThan(first.gain);
    expect(glass.cutoff).toBeLessThan(first.cutoff);
    expect(floor.cutoff).toBe(second.cutoff);
    expect(floor.gain).toBe(second.gain);
  });

  it('keeps the deck attached to the two speakers until the headphones seal', () => {
    const window: Pose = { eye: [-.2, 1.52, -2.35], yaw: .18, pitch: 0 };
    const front = deckSpace(window, 0), back = deckSpace({ ...window, yaw: Math.PI + .18 }, 0);
    expect(front.pan).toBeGreaterThan(.7);
    expect(back.pan).toBeLessThan(-.7);
    const [left, right] = front.speakers;
    expect(left.returnDelay).not.toBe(right.returnDelay);
    expect(left.returnPan).toBeLessThan(right.returnPan);
    expect(left.returnDelay).toBeCloseTo(back.speakers[0].returnDelay, 5);
    expect(left.returnPan).toBeCloseTo(-back.speakers[0].returnPan, 5);
    const phones = deckSpace(window, 1);
    expect(phones.room).toBe(0);
    expect(phones.pan).toBe(0);
    expect(phones.gain).toBe(0);
  });

  it.each([24000, 44100, 48000, 96000])('keeps decay energy and first reflections stable at %i Hz', rate => {
    const left = new Float32Array(Math.ceil(.54 * rate));
    const right = left.slice(), repeat = left.slice();
    diffuseTail(left, rate, 0);
    diffuseTail(right, rate, 1);
    diffuseTail(repeat, rate, 0);
    const energy = (x: Float32Array) => x.reduce((sum, v) => sum + v * v, 0);
    expect(left.every((x, i) => x === repeat[i])).toBe(true);
    expect(left.findIndex(x => x !== 0)).toBe(Math.floor(.017 * rate) + 1);
    expect(energy(left)).toBeCloseTo(.116 ** 2, 6);
    expect(energy(right)).toBeCloseTo(.116 ** 2, 6);
    expect(Math.abs(left.reduce((sum, v, i) => sum + v * right[i]!, 0))).toBeLessThan(.002);
    expect(energy(left.slice(Math.ceil(.32 * rate)))).toBeLessThan(.00001);
  });
});

describe('room sample preparation', () => {
  it('prepares a bounded and repeatable dry finger loop with a smooth seam', () => {
    const sample = skinGrain(), again = skinGrain();
    expect(sample.every((v, i) => Math.abs(v) <= .921 && v === again[i])).toBe(true);
    expect(Math.abs(sample[0]!)).toBe(0);
    expect(Math.abs(sample.at(-1)!)).toBe(0);
    expect(sample.some(v => v > .5)).toBe(true);
  });

  it('splices a shared loop once and preserves the adjacent samples at the join', () => {
    const pcm = Float32Array.from({ length: 2400 }, (_, i) => Math.sin(i / 31));
    const original = pcm.slice();
    const clip = {
      length: pcm.length, sampleRate: 1000, numberOfChannels: 1, getChannelData: () => pcm,
    };
    const end = loopEnd(clip);
    expect(pcm[0]).toBe(original[Math.round(end * clip.sampleRate)]);
    const once = pcm.slice();
    expect(loopEnd(clip)).toBe(end);
    expect(pcm.every((v, i) => v === once[i])).toBe(true);
  });

  it('renders every worker variation with finite headroom and silent endpoints', () => {
    for (const cue of foleyCues) {
      for (let take = 0; take < variations(cue); take++) {
        const samples = excitation(cue, 37 + take * 23);
        const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
        expect(peak, cue).toBeGreaterThan(.025);
        expect(peak, cue).toBeLessThan(.31);
        expect(Math.abs(samples[0]!), cue).toBe(0);
        expect(Math.abs(samples.at(-1)!), cue).toBe(0);
      }
    }
  });
});

describe('projector mechanics', () => {
  it.each([30, 60, 144])('keeps switch, lamp and flywheel in sequence at %i Hz', rate => {
    const drive = new ProjectorDrive();
    const contacts: number[] = [], iris: number[] = [];
    for (let frame = 0; frame < 5 * rate; frame++) {
      const t = frame / rate;
      drive.advance(t, t >= 1 && t < 3);
      if (drive.switch) contacts.push(t);
      if (drive.iris) iris.push(t);
      if (frame === rate) expect(drive.mains).toBe(0);
      if (frame === 2 * rate) expect(drive.mains).toBe(1);
      if (frame === 3 * rate) {
        expect(drive.mains).toBe(0);
        expect(drive.rpm).toBe(1);
      }
    }
    expect(contacts).toEqual([1, 3]);
    expect(iris).toHaveLength(2);
    expect(Math.abs(iris[0]! - 1.381)).toBeLessThanOrEqual(1 / rate);
    expect(Math.abs(iris[1]! - 3.042)).toBeLessThanOrEqual(1 / rate);
    expect(drive.rpm).toBe(0);
  });

  it('restores a running machine silently and reverses the rotor from its current speed', () => {
    const drive = new ProjectorDrive();
    drive.advance(12, true);
    expect(drive.switch || drive.iris).toBe(false);
    expect(drive.rpm).toBe(1);
    drive.advance(12.1, false);
    drive.advance(12.4, false);
    const turning = drive.rpm;
    expect(turning).toBeGreaterThan(0);
    expect(turning).toBeLessThan(1);
    drive.advance(12.41, true);
    expect(drive.rpm).toBe(turning);
    drive.advance(12.55, false);
    drive.advance(12.61, false);
    expect(drive.iris).toBe(true);
    drive.advance(12.85, false);
    expect(drive.iris).toBe(false);
  });

  it('reopens after the carriage clears and cancels that opening if power drops', () => {
    const drive = new ProjectorDrive();
    drive.advance(0, true);
    drive.advance(1, true, 'load');
    drive.advance(1.38, true);
    expect(drive.iris).toBe(false);
    drive.advance(1.39, true);
    expect(drive.iris).toBe(true);
    drive.advance(2, true, 'unload');
    drive.advance(2.2, false);
    drive.advance(2.25, false);
    expect(drive.iris).toBe(true);
    drive.advance(2.39, false);
    expect(drive.iris).toBe(false);
  });
});

describe('fan sound', () => {
  const front = add(fan, rotate([0, 0, .6], fanAngle));
  const side = add(fan, rotate([.6, 0, 0], fanAngle));
  it('directs air along the shaft and ties the pulses to the four blades', () => {
    const face = fanResponse(true, 1, 1, 0, front);
    const profile = fanResponse(true, 1, 1, 0, side);
    expect(face.hz).toBe(fanRPM / 60 * 4);
    expect(face.wind).toBeGreaterThan(profile.wind);
    expect(face.tint).toBeGreaterThan(profile.tint);
    // At 1090 rpm, sampling at display rate would turn 72.67 Hz into a
    // false slow beat. Check the phase of the audio oscillator directly.
    const start = bladeHarmonics(face.phase);
    const eighth = bladeHarmonics(Math.PI / 4), quarter = bladeHarmonics(Math.PI / 2);
    expect(start.real[4]).toBeGreaterThan(start.real[1]!);
    expect(start.real[4]).toBeGreaterThan(start.real[8]!);
    expect(eighth.real[4]).toBeCloseTo(-start.real[4]!, 5);
    expect(quarter.real[4]).toBeCloseTo(start.real[4]!, 5);
  });

  it('cuts the hum on power loss and coasts with the rendered rotor', () => {
    const motor = new Ventilator();
    const live = fanResponse(true, 1, motor.speed, motor.angle, front);
    motor.advance(.4, false);
    const cut = fanResponse(true, 0, motor.speed, motor.angle, front);
    expect(live.coil).toBeGreaterThan(0);
    expect(cut.coil).toBe(0);
    expect(cut.hz).toBeCloseTo(live.hz * Math.exp(-.4 / 1.28), 5);
    expect(cut.wind).toBeGreaterThan(0);
    expect(cut.wind).toBeLessThan(live.wind);
    const stopped = fanResponse(false, 1, 0, 0, front);
    expect(stopped.wind + stopped.coil + stopped.bearing).toBe(0);
  });
});

it('meters the audible portion of the requested dialogue channel and resets on mute', async () => {
  const pcm = new Float32Array(9600);
  pcm.fill(.22, 2400, 4800);
  const clock = { currentTime: 5 };
  const start = vi.fn();
  const source = { start, context: clock, connect: vi.fn(), stop: vi.fn() };
  const context = {
    createBufferSource: () => source,
    createGain: () => ({ connect: vi.fn(), gain: { setTargetAtTime: vi.fn() } }),
    decodeAudioData: async () => ({ sampleRate: 24000, length: pcm.length, getChannelData: () => pcm }),
    get currentTime() { return clock.currentTime; },
  } as unknown as AudioContext;
  vi.stubGlobal('document', { hidden: false });
  vi.stubGlobal('fetch', async () => new Response(new Uint8Array(1)));
  try {
    const voice = new Dialogue(() => context);
    voice.play('phone', 'kieran_01_a');
    expect(voice.level()).toBe(0);
    await vi.waitFor(() => expect(start).toHaveBeenCalledOnce());
    clock.currentTime = 5.18;
    expect(voice.level('phone')).toBeGreaterThan(.7);
    expect(voice.level('radio')).toBe(0);
    clock.currentTime = 5.32;
    expect(voice.level()).toBe(0);
    voice.stop();
    expect(voice.level()).toBe(0);
  } finally { vi.unstubAllGlobals(); }
});

describe('street and building clocks', () => {
  it.each([15, 30, 144])('emits contacts once per vehicle pass at %i Hz', fps => {
    const road = new RoadSound();
    const arrivals: number[] = [], passing: number[] = [];
    for (let frame = 0; frame <= 49 * fps; frame++) {
      const t = frame / fps;
      road.update(t, .93, (cue, at) => {
        if (cue === 'spray') passing.push(at[0]);
        if (cue === 'pressure') {
          expect(at[0]).toBe(busPosition(t));
          arrivals.push(t);
        }
      });
    }
    expect(arrivals).toHaveLength(2);
    expect(arrivals[0]).toBeCloseTo(15, 0);
    expect(arrivals[1]).toBeCloseTo(23, 0);
    expect(passing).toHaveLength(4);
    expect(passing[0]).toBeCloseTo(6.72, 0);
    expect(passing[1]).toBeCloseTo(-12.73, 0);
    expect(passing[2]).toBeCloseTo(3.75, 0);
    expect(passing[3]).toBeCloseTo(6.72, 0);
  });

  it('skips seeks, holds and dry tyre spray', () => {
    const road = new RoadSound();
    const events: string[] = [];
    for (const t of [3, 10, 15, 15, 10, 24, 2, 7.92, 7.97, 8, 8.03, 14.96])
      road.update(t, 0, cue => events.push(cue));
    expect(events).toHaveLength(0);
    expect(washerSpin(0)).toBe(1);
    expect(washerSpin(31)).toBe(0);
  });
});

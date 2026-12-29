import { describe, expect, it } from 'vitest';
import { excitation, type Foley } from '../audio/foley';
import { floorAt, reflections, soundPath } from '../world/acoustics';
import { railArcTimes } from '../world/railEvents';
import { railCrossings, railSpeed } from '../world/railSound';
import { desk, type Pose, type Vec } from '../world/space';

const listener: Pose = { eye: [0, 1.52, 0], yaw: 0, pitch: 0 };

describe('room acoustics', () => {
  it('distinguishes the tilted desk rug, doormat and planks', () => {
    expect(floorAt(desk(0, 0, 1.73))).toBe('rug');
    expect(floorAt(desk(0, 0, 1.97))).toBe('wood');
    expect(floorAt([2.62, 0, 2.4])).toBe('mat');
    expect(floorAt([2.62, 0, 1.81])).toBe('wood');
  });
  it('follows heading, closes the glass and attenuates occluded rather than near sources', () => {
    const source: Vec = [1.71, 0.91, -2.72];
    const front = soundPath(listener, source);
    const back = soundPath({ ...listener, yaw: Math.PI }, source);
    expect(front.pan).toBeGreaterThan(0.35);
    expect(front.pan).toBeCloseTo(-back.pan, 6);
    expect(front.cutoff).toBeGreaterThan(back.cutoff);
    const rail: Vec = [-2, 1.2, -11.57];
    expect(soundPath(listener, rail, 1).cutoff).toBeLessThan(soundPath(listener, rail).cutoff);
    const muffled = soundPath(listener, [1.84, 0.03, -2.28]);
    expect(muffled.blocked).toBe(true);
    expect(muffled.gain).toBeLessThan(front.gain);
  });
  it('derives distinct early return times from the physical walls', () => {
    const echoes = reflections(listener, [0.23, 0.88, -2.7]);
    expect(echoes).toHaveLength(2);
    expect(echoes[0]!.delay).not.toEqual(echoes[1]!.delay);
    for (const echo of echoes) {
      expect(echo.delay).toBeGreaterThan(0.00055);
      expect(echo.delay).toBeLessThan(0.035);
      expect(echo.gain).toBeLessThan(0.35);
    }
  });
  it('steers persistent image sources with the listener while keeping the same wall', () => {
    const source: Vec = [-3.67, 1.03, -.39];
    const image = reflections(listener, source)[0]!;
    const initial = { pan: image.pan, delay: image.delay };
    const distance = Math.hypot(source[0], source[1] - 1.52, source[2]);
    image.follow({ ...listener, yaw: Math.PI }, distance);
    expect(image.pan).toBeCloseTo(-initial.pan, 6);
    expect(image.delay).toBeCloseTo(initial.delay, 6);
    const next: Pose = { ...listener, eye: [.95, 1.52, -.65] };
    image.follow(next, soundPath(next, source).distance);
    expect(image.delay).not.toEqual(initial.delay);
  });
  it('synthesizes bounded, finite, repeatable dry cues with silent endpoints', () => {
    const cues: Foley[] = ['wood', 'rug', 'mat', 'cloth', 'breath', 'sit', 'weight', 'switch',
      'relay', 'tap', 'plug', 'tape', 'buzz', 'drawer', 'knock', 'blinds', 'glass', 'swipe',
      'purr', 'brush', 'cup', 'lift', 'pot', 'sip', 'pour', 'drip', 'pane', 'wheel', 'doors', 'brake', 'warning', 'arc',
      'shutter', 'eject'];
    for (const cue of cues) {
      const clip = excitation(cue, 84);
      let peak = 0;
      for (const v of clip) peak = Math.max(peak, Math.abs(v));
      expect(peak, cue).toBeGreaterThan(0.025);
      expect(peak, cue).toBeLessThan(0.31);
      expect(Math.abs(clip[0]!)).toBe(0);
      expect(Math.abs(clip.at(-1)!)).toBe(0);
    }
    expect(excitation('wood', 42).every((v, i) => v === excitationSample[i])).toBe(true);
    expect(excitation('wood', 43).some((v, i) => v !== excitationSample[i])).toBe(true);
  });
});
const excitationSample = excitation('wood', 42);

describe('train to room timing', () => {
  it.each([30, 60, 144])('crosses each joint and both arcs just once at %i Hz', fps => {
    const events: Foley[] = [], arcs: number[] = [];
    for (let i = 0; i < fps * 24; i++) {
      railCrossings(i / fps, (i + 1) / fps, event => {
        events.push(event.cue);
        if (event.cue === 'arc') arcs.push(event.time);
      });
    }
    expect(events.filter(event => event === 'wheel')).toHaveLength(32);
    expect(events.filter(event => event === 'doors')).toHaveLength(4);
    expect(events.filter(event => event === 'warning')).toHaveLength(3);
    expect(arcs).toEqual(railArcTimes);
  });
  it('stays quiet during seeks and station holds', () => {
    const events: Foley[] = [];
    for (const [a, b] of [[7, 13.45], [12.4, 12.4], [63, 0], [22.1, 21.8]] as const)
      railCrossings(a, b, event => events.push(event.cue));
    expect(events).toHaveLength(0);
    expect(railSpeed(10.3)).toBe(0);
    expect(railSpeed(57)).toBe(0);
    expect(railSpeed(58)).toBe(8);
    expect(railSpeed(62.99)).toBe(railSpeed(63));
    expect(railSpeed(19)).toBeGreaterThan(railSpeed(15));
  });
});

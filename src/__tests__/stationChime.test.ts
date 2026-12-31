import { describe, expect, it, vi } from 'vitest';
import type { FoleyBank } from '../audio/foleyBank';
import { Condensation } from '../world/condensation';
import { ChimePlayer, stationChime, validChime } from '../world/stationChime';
import type { Vec } from '../world/space';

function mark(points: [number, number, number][], duration: number) {
  const field = new Condensation();
  expect(field.remember(points.map(([x, y, t]) => ({ x, y, t })))).toBe(true);
  const code = stationChime(field.data, duration);
  expect(validChime(code)).toBe(true);
  return [...code.slice(code.indexOf(':') + 1)].map(c => parseInt(c, 16) - 1);
}

describe('4B return signal', () => {
  it('uses the vertical contour for pitch and horizontal travel for strike strength', () => {
    const rising = mark([[0, 0, 0], [.23, .42, 1]], 1.55);
    const falling = mark([[.23, .42, 0], [0, 0, 1]], 1.55);
    expect(rising[0]! % 5).toBeLessThan(rising.at(-1)! % 5);
    expect(falling[0]! % 5).toBeGreaterThan(falling.at(-1)! % 5);
    const right = mark([[0, 0, 0], [.33, 0, 1]], 1.55);
    const left = mark([[.33, 0, 0], [0, 0, 1]], 1.55);
    expect(right[0]! % 5).toBe(right.at(-1)! % 5);
    expect(right[0]).toBeLessThan(right.at(-1)!);
    expect(left[0]).toBeGreaterThan(left.at(-1)!);
  });

  it('retains the pause between two strokes and ignores an empty film', () => {
    const phrase = mark([[0, 0, 0], [.11, .13, .2], [.11, .13, .8], [.3, .15, 1]], 3.2);
    expect(phrase).toHaveLength(10);
    expect(phrase.slice(3, 7)).toEqual([-1, -1, -1, -1]);
    expect(stationChime(undefined, 1)).toBe('');
    expect(stationChime(new Uint8Array(64), .84)).toBe('');
    expect(stationChime(new Uint8Array(64), NaN)).toBe('');
  });

  it('bounds time, strikes and output values from a restored roll', () => {
    for (const value of [undefined, 1, null, {}, '', '84:000', '84:2100', '320:123', '84:20G',
      '083:ffe', '83:def', '321:0123456789', '320:ffffff00000', '320:fff0fe8021\n'])
      expect(validChime(value)).toBe(false);
    expect(validChime('84:abc')).toBe(true);
    expect(validChime('320:fff0fe8021')).toBe(true);
  });

  it('slows both pitch and timing for film and fades all queued notes together', () => {
    const param = () => ({ value: 1, setTargetAtTime: vi.fn(), setValueCurveAtTime: vi.fn() });
    const node = () => ({ gain: param(), connect: (destination: unknown) => destination, disconnect: vi.fn() });
    const voice = () => ({
      ...node(), playbackRate: param(), detune: param(), start: vi.fn(), stop: vi.fn(), onended: () => {},
    });
    const sources: ReturnType<typeof voice>[] = [];
    const ctx = {
      currentTime: 2,
      createGain: node,
      createBufferSource: () => {
        const source = voice();
        sources.push(source);
        return source;
      },
    } as unknown as AudioContext;
    const detach = vi.fn(), attach = vi.fn(() => detach);
    const bell = new ChimePlayer(ctx, { fixed: () => ({}) } as unknown as FoleyBank, attach);
    const point: Vec = [1, 2, 3];
    bell.play('84:b0f', point, .567, true);
    expect(attach).toHaveBeenCalledWith(expect.anything(), point);
    expect(sources).toHaveLength(2);
    expect(sources[0]!.playbackRate.value).toBeCloseTo(2 / 3);
    expect(sources[1]!.playbackRate.value).toBeCloseTo(2 / 3 * 2 ** (10 / 12));
    expect(sources[0]!.start.mock.calls[0]![0]).toBeCloseTo(2.567);
    expect(sources[1]!.start.mock.calls[0]![0]).toBeCloseTo(2.567 + .84);
    bell.stop();
    bell.stop();
    for (const source of sources) {
      expect(source.stop).toHaveBeenCalledOnce();
      source.onended();
    }
    expect(detach).toHaveBeenCalledOnce();
  });
});

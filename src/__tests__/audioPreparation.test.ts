import { afterEach, describe, expect, it, vi } from 'vitest';
import { ambience } from '../audio/ambience';
import { excitation, foleyRate, roomNoise } from '../audio/foley';
import { FoleyBank } from '../audio/foleyBank';
import { renderAmbience } from '../audio/renderAmbience';
import { random } from '../world/space';

function context(sampleRate: number) {
  return {
    sampleRate,
    createBuffer(numberOfChannels: number, length: number, sampleRate: number) {
      const channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
      return { sampleRate, numberOfChannels, length, getChannelData: (i: number) => channels[i] };
    },
  } as unknown as AudioContext;
}

function workers() {
  const jobs: Job[] = [];
  class Job {
    constructor() { jobs.push(this); }
    postMessage = vi.fn();
    terminate = vi.fn();
    onmessage!: (event: { data: unknown }) => void;
    onerror!: (event: Event) => void;
    reply(data: unknown) { this.onmessage({ data }); }
    fail() { this.onerror(new Event('error')); }
  }
  vi.stubGlobal('Worker', Job);
  return jobs;
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('audio activation', () => {
  it('continues the room random sequence after rendering noise away from the main thread', () => {
    const { pcm, seed } = roomNoise(44100), next = random(307);
    expect(pcm).toHaveLength(8 * 44100);
    expect(pcm.every(s => s === Math.fround(next() * 2 - 1))).toBe(true);
    expect(random(seed)()).toBe(next());
  });

  it.each(['rain', 'tape', 'drone'] as const)('builds a finite stereo %s bed with a silent lead-in', kind => {
    const [left, right] = ambience(kind, 24000);
    expect(left).toHaveLength(6 * 24000);
    expect(right.length).toBe(left.length);
    expect(left.some((v, i) => v !== right[i])).toBe(true);
    for (const ear of [left, right]) {
      expect(Math.abs(ear[0]!)).toBe(0);
      expect(ear.every(Number.isFinite)).toBe(true);
      expect(Math.abs(ear.at(-1)!)).toBeLessThan(.001);
    }
  });

  it('shares one job across audio contexts, keeps their sample rates and accepts either reply order', async () => {
    const jobs = workers();
    const room = renderAmbience(context(44100), 'room');
    const song = renderAmbience(context(48000), 'rain');
    expect(jobs).toHaveLength(1);
    const worker = jobs[0]!, calls = worker.postMessage.mock.calls;
    const a = calls[0]![0], b = calls[1]![0];
    expect(a).toMatchObject({ kind: 'room', rate: 44100 });
    expect(b).toMatchObject({ kind: 'rain', rate: 48000 });
    worker.reply({ id: b.id, channels: [Float32Array.of(.25), Float32Array.of(.5)] });
    expect((await song).sampleRate).toBe(48000);
    expect((await song).getChannelData(1)[0]).toBe(.5);
    expect(worker.terminate).not.toHaveBeenCalled();
    worker.reply({ id: a.id, channels: [Float32Array.of(.75), Float32Array.of(0)] });
    expect((await room).sampleRate).toBe(44100);
    expect((await room).getChannelData(0)[0]).toBe(.75);
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('recovers all pending buffers on a worker error and ignores stale replies', async () => {
    const jobs = workers(), ctx = context(48000);
    const a = renderAmbience(ctx, 'room'), b = renderAmbience(ctx, 'tape');
    jobs[0]!.fail();
    expect((await a).length).toBe(Math.ceil(.54 * ctx.sampleRate));
    expect((await b).length).toBe(6 * ctx.sampleRate);
    const c = renderAmbience(ctx, 'room');
    expect(jobs).toHaveLength(2);
    const id = jobs[1]!.postMessage.mock.calls[0]![0].id;
    jobs[0]!.reply({ id, channels: [new Float32Array(2), new Float32Array(2)] });
    jobs[1]!.reply({ id, channels: [new Float32Array(4), new Float32Array(4)] });
    expect((await c).length).toBe(4);
  });

  it('keeps contacts available before the first batch and falls back once if the worker fails', () => {
    const jobs = workers(), ready = vi.fn();
    const bank = new FoleyBank(context(48000), new Map(), ready);
    const early = bank.fixed('bell');
    expect(early.sampleRate).toBe(foleyRate);
    expect(early.length).toBe(excitation('bell', 37).length);
    const job = jobs[0]!;
    job.reply({ dry: { bell0: Float32Array.of(0) }, done: false });
    expect(bank.fixed('bell')).toBe(early);
    job.fail();
    job.reply(roomNoise(24000));
    expect(ready).toHaveBeenCalledTimes(1);
    expect(ready.mock.calls[0]![0].length).toBe(48000 * 8);
    expect(job.terminate).toHaveBeenCalledTimes(1);
    bank.dispose();
  });

  it('discards late callbacks after leaving the room, even before the first render', () => {
    const jobs = workers(), ready = vi.fn();
    const bank = new FoleyBank(context(48000), new Map(), ready);
    bank.dispose();
    jobs[0]!.reply({ pcm: Float32Array.of(.3), seed: 1 });
    jobs[0]!.fail();
    expect(ready).not.toHaveBeenCalled();
    expect(jobs[0]!.terminate).toHaveBeenCalledTimes(1);
  });
});

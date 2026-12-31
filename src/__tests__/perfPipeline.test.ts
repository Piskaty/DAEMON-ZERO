import { describe, expect, it, vi } from 'vitest';
import { glState } from '../render/glState';
import { GpuProfiler, queryLatency } from '../render/gpuProfiler';
import { computeUploadRangesInto, type UploadRange } from '../render/cellUploads';
import { AsciiFramebuffer } from '../tui/framebuffer';
import { FrameDamageTracker } from '../tui/damage';
import { carry, carryInto } from '../world/carry';
import { frameBlock, frameFloats, jitter, offset } from '../world/frameUniforms';
import { StillSamples } from '../world/temporal';
import { apartment, climateInto, lightsInto } from '../world/state';
import { chair, headsetPose, headsetPoseInto, random, start } from '../world/space';
import { pixelsInto, WindowProjection, windowRectsInto } from '../world/visibility';
import { ScopeSignal } from '../world/scope';
import type { NightShift } from '../game/night';

function context() {
  const mock = {
    TEXTURE0: 100, TEXTURE_2D: 2, TEXTURE_3D: 3, TEXTURE_2D_ARRAY: 4, ELEMENT_ARRAY_BUFFER: 5,
    QUERY_RESULT_AVAILABLE: 6, QUERY_RESULT: 7, FRAMEBUFFER: 8,
    useProgram: vi.fn(), bindVertexArray: vi.fn(), bindBuffer: vi.fn(), bindFramebuffer: vi.fn(),
    viewport: vi.fn(), activeTexture: vi.fn(), bindTexture: vi.fn(), disable: vi.fn(), enable: vi.fn(),
    drawArrays: vi.fn(), drawElements: vi.fn(), drawArraysInstanced: vi.fn(), drawElementsInstanced: vi.fn(),
    getExtension: vi.fn(() => ({ TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 }) as object | null),
    createQuery: vi.fn(() => ({})), deleteQuery: vi.fn(), beginQuery: vi.fn(), endQuery: vi.fn(),
    getParameter: vi.fn(() => false),
    getQueryParameter: vi.fn((_q: object, key: number): number | boolean => key === 6 ? true : 2_500_000),
  };
  const gl = mock as unknown as WebGL2RenderingContext;
  return { gl, mock, state: glState(gl) };
}

describe('shared WebGL state', () => {
  it('deduplicates across passes but keeps contexts, texture targets and VAO element bindings distinct', () => {
    const { gl, state, mock } = context();
    const tex = {}, vao = {}, buffer = {};
    expect(glState(gl)).toBe(state);
    expect(context().state).not.toBe(state);
    for (let i = 0; i < 2; i++) {
      state.bindFramebuffer(gl.FRAMEBUFFER, null);
      state.viewport(0, 0, 1280, 800);
      state.bindVertexArray(vao);
      state.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer);
      state.sample(15, tex);
      state.bindTexture(gl.TEXTURE_3D, null);
      state.bindTexture(gl.TEXTURE_2D_ARRAY, null);
    }
    state.bindVertexArray(null);
    state.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer);
    state.sample(0, tex);
    state.sample(15, tex);
    expect(mock.bindFramebuffer).toHaveBeenCalledTimes(1);
    expect(mock.viewport).toHaveBeenCalledTimes(1);
    expect(mock.bindVertexArray).toHaveBeenCalledTimes(2);
    expect(mock.bindBuffer).toHaveBeenCalledTimes(2);
    expect(mock.bindTexture).toHaveBeenCalledTimes(4);
    expect(mock.activeTexture.mock.calls).toEqual([[115], [100]]);
  });

  it('counts each direct and instanced draw once per frame', () => {
    const { state } = context();
    state.beginFrame();
    state.drawArrays(4, 0, 3);
    state.drawElements(4, 6, 0, 0);
    state.drawArraysInstanced(4, 0, 3, 500);
    state.drawElementsInstanced(4, 6, 0, 0, 300);
    expect(state.endFrame()).toBe(4);
    state.beginFrame();
    expect(state.endFrame()).toBe(0);
  });
});

describe('F9 timing', () => {
  it('makes no queries when disabled and still reports CPU work without the extension', () => {
    const { gl, mock, state } = context();
    const p = new GpuProfiler(gl);
    state.drawArrays(4, 0, 3);
    p.beginFrame(false);
    expect(state.drawCount).toBe(0);
    p.phase('tui');
    p.endFrame();
    expect(mock.getExtension).not.toHaveBeenCalled();
    mock.getExtension.mockReturnValue(null);
    p.beginFrame(true);
    p.phase('world');
    state.drawArrays(4, 0, 3);
    p.endFrame();
    expect(p.sample).toMatchObject({ supported: false, frame: 1, worldMs: null, drawCalls: 1 });
    p.beginFrame(false);
    p.endFrame();
    expect(p.sample).toMatchObject({ enabled: false, frame: 0, cpuMs: 0, drawCalls: 0 });
    expect(mock.getParameter).not.toHaveBeenCalled();
    expect(mock.beginQuery).not.toHaveBeenCalled();
  });

  it('keeps CPU, draw count and GPU timings together and never reads a busy query', () => {
    const { gl, mock, state } = context();
    const p = new GpuProfiler(gl);
    for (let i = 0; i < queryLatency; i++) {
      p.beginFrame(true);
      p.phase('world');
      p.phase('world');
      if (i === 1) state.drawArrays(4, 0, 3);
      p.phase('post');
      p.endFrame();
    }
    expect(mock.beginQuery).toHaveBeenCalledTimes(2 * queryLatency);
    expect(mock.getQueryParameter).not.toHaveBeenCalled();
    mock.getQueryParameter.mockReturnValueOnce(false);
    p.beginFrame(true);
    p.phase('world');
    p.endFrame();
    expect(mock.getQueryParameter).toHaveBeenCalledTimes(1);
    expect(mock.getQueryParameter).toHaveBeenCalledWith(expect.anything(), gl.QUERY_RESULT_AVAILABLE);
    expect(mock.beginQuery).toHaveBeenCalledTimes(2 * queryLatency);
    p.beginFrame(true);
    p.phase('world');
    p.endFrame();
    expect(p.sample).toMatchObject({ frame: 2, worldMs: 2.5, postMs: 2.5, tuiMs: 0, drawCalls: 1 });
    expect(mock.createQuery).toHaveBeenCalledTimes(2 * queryLatency);
    mock.getParameter.mockReturnValueOnce(true);
    mock.getQueryParameter.mockClear();
    for (let i = 0; i < queryLatency; i++) {
      p.beginFrame(true);
      p.phase('world');
      p.endFrame();
    }
    expect(mock.getQueryParameter).not.toHaveBeenCalled();
    expect(p.sample.worldMs).toBeNull();
    p.dispose();
    expect(mock.deleteQuery).toHaveBeenCalledTimes(2 * queryLatency);
    expect(mock.endQuery.mock.calls.length).toBe(mock.beginQuery.mock.calls.length);
  });
});

describe('frame data layout and reuse', () => {
  it('matches std140 member alignment for every GLSL declaration including the final sample offset', () => {
    let bytes = 0;
    const offsets = { ...offset, sampleOffset: jitter };
    const seen: string[] = [];
    for (const [, type, names] of frameBlock.matchAll(/(vec[234]|float) ([\w,]+);/g)) {
      const size = type === 'float' ? 4 : Number(type![3]) * 4;
      const alignment = size === 12 ? 16 : size;
      for (const name of names!.split(',')) {
        bytes = Math.ceil(bytes / alignment) * alignment;
        expect(offsets[name as keyof typeof offsets] * 4, name).toBe(bytes);
        seen.push(name);
        bytes += size;
      }
    }
    expect(seen).toEqual(Object.keys(offsets));
    // Five vec4s carry the cheek, ears, whiskers, mouth and wash.
    expect(bytes).toBe(1152);
    expect(frameFloats * Float32Array.BYTES_PER_ELEMENT).toBe(bytes);
  });

  it('uses independent damage baselines for both screens, including odd strides and swatch removal', () => {
    const tube = new AsciiFramebuffer(37, 7), native = new AsciiFramebuffer(81, 31);
    const a = new FrameDamageTracker(), b = new FrameDamageTracker();
    tube.addSwatch(34, 3, '#4fa', 3);
    expect(a.diff(tube).full).toBe(true);
    expect(b.diff(native).full).toBe(true);
    native.resize(77, 30);
    expect(b.diff(native).full).toBe(true);
    expect(a.diff(tube).changedCells).toBe(0);
    tube.customSwatches.length = 0;
    const damage = a.diff(tube);
    expect(damage.changedCells).toBe(3);
    const ranges: UploadRange[] = [];
    expect(computeUploadRangesInto(damage, 37, tube.size, ranges)).toBe(1);
    const first = ranges[0];
    expect(first).toEqual({ start: 145, end: 148 });
    expect(computeUploadRangesInto(a.diff(tube), 37, tube.size, ranges)).toBe(0);
    tube.charBuf[tube.size - 1] = 90;
    expect(computeUploadRangesInto(a.diff(tube), 37, tube.size, ranges)).toBe(1);
    expect(ranges[0]).toBe(first);
    expect(first).toEqual({ start: 258, end: 259 });
    expect(b.diff(native).changedCells).toBe(0);
  });

  it('keeps pose, carried objects and viewport storage stable across camera changes', () => {
    const s = apartment(), pose = chair();
    const scratch = carry(start(), s, 0, 0, 0, 0, false);
    const { mug, elbow, lag } = scratch;
    const args = [pose, s, 0.9, 0.12, 0.39, 0.12, false] as const;
    expect(carryInto(scratch, ...args)).toEqual(carry(...args));
    expect(scratch.mug).toBe(mug);
    expect(scratch.elbow).toBe(elbow);
    expect(scratch.lag).toBe(lag);
    const values = headsetPose(start(), 0, 0, 0);
    expect(headsetPoseInto(values, pose, 0.4, 0.6, 0.01)).toBe(values);
    expect(values).toEqual(headsetPose(pose, 0.4, 0.6, 0.01));
    const projection = new WindowProjection();
    expect(windowRectsInto(projection, pose, 1.5, 1.6).main).toBe(projection.front);
    expect(pixelsInto(values, [0.2, 0.3, 0.7, 0.8], 81, 41)).toBe(values);
    expect(values).toEqual([16, 12, 41, 21]);
    windowRectsInto(projection, { ...start(), yaw: Math.PI }, 1.5, 1.6);
    expect(projection.main).toBeNull();
  });

  it('retains the weather random sequence for dry, mixed and stormy periods', () => {
    const out = lightsInto([0, 0, 0, 0], apartment());
    expect(out).toEqual([1, 1, 1, 1]);
    for (const seed of [14, 1830, 2010, 94362]) {
      const rng = random(seed);
      const v = rng();
      const rain = v < 0.09 ? 0.035 : v > 0.93 ? 1 : 0.73 + rng() * 0.24;
      expect(climateInto(out, seed, 0)).toBe(out);
      expect(out).toEqual([rain, 0.47 + rng() * 0.513, (rng() - 0.5) * 0.49, Math.max(rain, 0.58 + rain * 0.39)]);
    }
  });

  it('only refreshes a static scope on changes, including in-place history edits', () => {
    const scope = new ScopeSignal(), s = apartment();
    const history = [0.5, 1, 0.75];
    const night = {
      data: { monitors: ['test'] }, samples: new Map([['test', { history, alert: false, value: 1 }]]),
      game: { defense: { trace: 0, maxTraceSeen: 0 }, packetBus: { totalTicks: 7 }, crtSettings: {} },
      route: 'direct', clockLabel: 'open', target: 'A',
    } as unknown as NightShift;
    const levels = [1, 1, 1, 1];
    expect(scope.update(night, s, 0, levels)).toBe(true);
    expect(scope.update(night, s, 0, levels)).toBe(false);
    history[1] = 0.25;
    expect(scope.update(night, s, 0, levels)).toBe(true);
    expect(scope.history[1]).toBe(0.25);
    expect(scope.update(night, s, 0, levels)).toBe(false);
  });

  it('centres stationary samples and drops history on movement, resize, a time gap or disabled AA', () => {
    const samples = new StillSamples(), p = start();
    let x = 0, y = 0;
    for (let i = 0; i <= 8; i++) {
      samples.advance(true, p, 1920, 1080, 1.4, i / 60);
      expect(samples.count).toBe(i);
      x += samples.dx;
      y += samples.dy;
    }
    expect(x).toBeCloseTo(0, 10);
    expect(y).toBeCloseTo(0, 10);
    p.yaw += 0.00001;
    samples.advance(true, p, 1920, 1080, 1.4, 0.15);
    expect(samples.count).toBe(0);
    for (const args of [[true, 1536, 0.2], [true, 1536, 0.6], [false, 1536, 0.61]] as const) {
      samples.advance(args[0], p, args[1], 1080, 1.4, args[2]);
      expect([samples.count, samples.dx, samples.dy]).toEqual([0, 0, 0]);
    }
  });
});

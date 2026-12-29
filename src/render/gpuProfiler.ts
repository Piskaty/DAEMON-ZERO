import { glState } from './glState';

type Timer = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };
type Phase = 'tui' | 'world' | 'post';
const phases = ['tui', 'world', 'post'] as const;
type Slot = {
  queries: Record<Phase, WebGLQuery | null>;
  used: Record<Phase, boolean>;
  frame: number;
  cpuMs: number;
  drawCalls: number;
};

function slot(): Slot {
  return {
    queries: { tui: null, world: null, post: null },
    used: { tui: false, world: false, post: false },
    frame: 0, cpuMs: 0, drawCalls: 0,
  };
}

// Include the compositor queue and the async delivery of all three
// intervals. Reuse slots only after QUERY_RESULT_AVAILABLE succeeds.
export const queryLatency = 10;
export class GpuProfiler {
  private state = glState(this.gl);
  private timer?: Timer | null;
  private ring = Array.from({ length: queryLatency }, slot);
  private current?: Slot;
  private active?: Phase;
  private started = 0;
  private frame = 0;
  private measuring = false;
  readonly sample = {
    enabled: false, supported: false, frame: 0, cpuMs: 0, drawCalls: 0,
    worldMs: null as number | null, tuiMs: null as number | null, postMs: null as number | null,
  };

  constructor(private gl: WebGL2RenderingContext) {}

  beginFrame(enabled: boolean) {
    // The reflection budget needs the actual number of earlier draws even
    // when F9 is off. Resetting the counter doesn't issue a GL call.
    this.state.beginFrame();
    if (!enabled) {
      if (this.sample.enabled) {
        this.sample.enabled = false;
        this.sample.frame = this.sample.drawCalls = this.sample.cpuMs = 0;
        this.sample.worldMs = this.sample.tuiMs = this.sample.postMs = null;
      }
      return;
    }
    const gl = this.gl;
    if (this.timer === undefined) this.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.sample.supported = !!this.timer;
    if (!this.sample.enabled || (this.timer && gl.getParameter(this.timer.GPU_DISJOINT_EXT))) {
      // No part of a frame crossing a disjoint interval may be reported.
      for (const s of this.ring) s.frame = 0;
      this.sample.worldMs = this.sample.tuiMs = this.sample.postMs = null;
      this.sample.frame = 0;
      this.sample.enabled = true;
    }
    this.measuring = true;
    this.started = performance.now();
    const s = this.ring[this.frame++ % this.ring.length]!;
    if (!this.timer) return;
    // Revisit a slot only after the full ring. Skip the new measurement if
    // even one interval is still in flight, never wait on QUERY_RESULT.
    if (s.frame) {
      for (const phase of phases) {
        if (s.used[phase] && !gl.getQueryParameter(s.queries[phase]!, gl.QUERY_RESULT_AVAILABLE)) return;
      }
      if (s.frame > this.sample.frame) {
        this.sample.worldMs = this.elapsed(s, 'world');
        this.sample.tuiMs = this.elapsed(s, 'tui');
        this.sample.postMs = this.elapsed(s, 'post');
        this.sample.cpuMs = s.cpuMs;
        this.sample.drawCalls = s.drawCalls;
        this.sample.frame = s.frame;
      }
    }
    this.current = s;
    s.used.tui = s.used.world = s.used.post = false;
    s.frame = this.frame;
  }

  private elapsed(s: Slot, phase: Phase) {
    return s.used[phase] ? this.gl.getQueryParameter(s.queries[phase]!, this.gl.QUERY_RESULT) / 1e6 : 0;
  }

  phase(phase: Phase) {
    const s = this.current;
    if (!s || !this.timer || this.active === phase) return;
    if (this.active) this.gl.endQuery(this.timer.TIME_ELAPSED_EXT);
    this.active = undefined;
    const q = s.queries[phase] ??= this.gl.createQuery();
    if (!q) return;
    this.gl.beginQuery(this.timer.TIME_ELAPSED_EXT, q);
    s.used[phase] = true;
    this.active = phase;
  }

  endFrame() {
    if (!this.measuring) return;
    if (this.active) this.gl.endQuery(this.timer!.TIME_ELAPSED_EXT);
    this.active = undefined;
    this.measuring = false;
    const cpuMs = performance.now() - this.started;
    const drawCalls = this.state.endFrame();
    if (this.current) {
      this.current.cpuMs = cpuMs;
      this.current.drawCalls = drawCalls;
      this.current = undefined;
    }
    if (!this.timer || !this.sample.frame) {
      if (!this.timer) this.sample.frame = this.frame;
      this.sample.drawCalls = drawCalls;
      this.sample.cpuMs = cpuMs;
    }
  }

  dispose() {
    this.endFrame();
    for (const s of this.ring)
      for (const phase of phases) if (s.queries[phase]) this.gl.deleteQuery(s.queries[phase]);
  }
}

import { Runoff, dropCapacity } from './runoff';

export interface RainJob {
  seed: number;
  time: number;
  rain: number;
  wind: number;
  buffer: Float32Array;
}

// At most one integration in flight. Alternate the two transfer buffers so
// the last complete draw list remains valid through the next buffer upload.
export class RainQueue {
  instances = new Float32Array(dropCapacity);
  visible = 0;
  private spare = new Float32Array(dropCapacity);
  private worker?: Worker;
  private local?: Runoff;
  private ready = false;
  private pending = false;
  private seed = NaN;
  private time = -1;

  constructor() {
    try {
      this.worker = new Worker(new URL('./rain.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onerror = this.worker.onmessageerror = (e: Event) => {
        e.preventDefault();
        this.dispose();
      };
      this.worker.onmessage = ({ data }: MessageEvent<{ buffer: Float32Array; count: number }>) => {
        this.pending = false;
        if (Number.isNaN(this.seed) || data.count < 0) {
          this.spare = data.buffer;
          return;
        }
        this.spare = this.instances;
        this.instances = data.buffer;
        this.visible = data.count;
        this.ready = true;
      };
    } catch { this.dispose(); }
  }

  update(seed: number, time: number, rain: number, wind: number) {
    if (!this.worker) {
      const sim = this.local ??= new Runoff();
      if (!sim.update(seed, time, rain, wind)) return false;
      this.instances = sim.instances;
      this.visible = sim.visible;
      return true;
    }
    const reset = seed !== this.seed || time < this.time;
    if (reset) {
      // On a time cut the worker may still own the transfer buffer.
      // Reclaim that buffer without ever displaying the previous storm.
      this.seed = NaN;
      this.ready ||= !this.pending || this.visible > 0;
      this.visible = 0;
    }
    if (!this.pending && (reset || time !== this.time)) {
      this.seed = seed;
      this.time = time;
      this.pending = true;
      const job: RainJob = { seed, time, rain, wind, buffer: this.spare };
      this.worker.postMessage(job, [job.buffer.buffer]);
    }
    const updated = this.ready;
    this.ready = false;
    return updated;
  }

  dispose() {
    this.worker?.terminate();
    this.worker = undefined;
  }
}

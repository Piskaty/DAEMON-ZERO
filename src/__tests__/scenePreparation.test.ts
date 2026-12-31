import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Preparation } from '../world/prepare';

class MockWorker {
  static current: MockWorker;
  onmessage?: (event: { data: null }) => void;
  postMessage = vi.fn();
  terminate = vi.fn();
  constructor() { MockWorker.current = this; }
}

describe('4B scene startup', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('Worker', MockWorker);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('lets the shader queue start on acknowledgement, independently of mesh completion', () => {
    const prep = new Preparation();
    const worker = MockWorker.current;
    expect(worker.postMessage).toHaveBeenCalledWith('world');
    expect(prep.mayCompile).toBe(false);
    worker.onmessage!({ data: null });
    expect(prep.mayCompile).toBe(true);
    expect(prep.scene).toBeUndefined();
    expect(worker.terminate).not.toHaveBeenCalled();
    prep.dispose();
    vi.advanceTimersByTime(10000);
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it('caps the shader wait and falls back after eight unanswered checks', () => {
    const prep = new Preparation();
    const worker = MockWorker.current;
    vi.advanceTimersByTime(249);
    expect(prep.mayCompile).toBe(false);
    vi.advanceTimersByTime(1);
    expect(prep.mayCompile).toBe(true);
    vi.advanceTimersByTime(7749);
    expect(worker.terminate).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(worker.terminate).toHaveBeenCalledOnce();
    prep.dispose();
  });
});

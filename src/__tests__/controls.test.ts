import { describe, expect, it, vi } from 'vitest';
import { GameEngine } from '../game/store';
import { GameDisplay } from '../ui/display';
import { computeGridMetrics } from '../tui/grid';
import { GameMenu, menuItems } from '../ui/gameMenu';
import { lightTrack, menuLayout } from '../ui/menuArt';
import { WalkMotion, type Movement } from '../world/motion';
import type { Pose } from '../world/space';
import { adjustBlinds, adjustLight, lights, normalizeFlat } from '../world/state';
import { home } from '../world/story';

const idle: Movement = { forward: 0, strafe: 0, turn: 0, tilt: 0, hurry: false };
const forward = { ...idle, forward: 1 };
const origin = (): Pose => ({ eye: [0, 1.52, 0], yaw: 0, pitch: 0 });

function walk(fps: number, input = forward, start = origin(), seconds = 1) {
  const motion = new WalkMotion(),
    step = vi.fn();
  let pose = start;
  for (let i = 0; i < fps * seconds; i++) pose = motion.advance(pose, input, 1 / fps, true, false, step);
  return { motion, pose, step };
}

describe('first person motion', () => {
  it.each([30, 60, 144])('covers the same distance at %i fps and brakes without drifting', (fps) => {
    const { motion, pose, step } = walk(fps);
    expect(-pose.eye[2]).toBeCloseTo(1.55 * (1 - 0.085 * (1 - Math.exp(-1 / 0.085))), 6);
    expect(step).toHaveBeenCalledTimes(2);
    let stopped = pose;
    for (let i = 0; i < fps; i++) stopped = motion.advance(stopped, idle, 1 / fps, true, false, step);
    expect(pose.eye[2] - stopped.eye[2]).toBeCloseTo(0.052 * 1.55, 4);
    expect(stopped.eye[1]).toBeCloseTo(1.52, 5);
    expect(motion.advance(stopped, idle, 0.05, true, false, step).eye).toEqual(stopped.eye);
  });
  it('eases the first frame and keeps diagonal and analog speeds proportional', () => {
    const first = walk(60, forward, origin(), 1 / 60);
    expect(-first.pose.eye[2]).toBeGreaterThan(0);
    expect(-first.pose.eye[2]).toBeLessThan(1.55 / 60 / 4);
    expect(first.step).not.toHaveBeenCalled();
    const distance = -walk(60, forward, origin(), 0.5).pose.eye[2];
    const diagonal = walk(60, { ...forward, strafe: -1 }, origin(), 0.5).pose.eye;
    expect(Math.hypot(diagonal[0], diagonal[2])).toBeCloseTo(distance, 6);
    expect(-walk(60, { ...forward, forward: 0.5 }, origin(), 0.5).pose.eye[2]).toBeCloseTo(distance / 2, 6);
  });
  it('stops at a wall, suppresses steps there and still slides along it', () => {
    const { motion, pose, step } = walk(60, forward, { ...origin(), eye: [0, 1.52, -2.67] });
    expect(step).not.toHaveBeenCalled();
    expect(pose.eye).toEqual([0, 1.52, -2.67]);
    const sliding = motion.advance(pose, { ...forward, strafe: 1 }, 0.05, true, false, step);
    expect(sliding.eye[0]).toBeGreaterThan(0);
    expect(sliding.eye[2]).toBeCloseTo(-2.67, 6);
  });
  it('spends all mouse and swipe deltas once, even while seated, and clears motion on pause', () => {
    const motion = new WalkMotion(),
      step = vi.fn();
    motion.look(0.4, -0.2);
    motion.look(0.08, -0.1);
    let pose = motion.advance(origin(), forward, 0.008, false, false, step);
    expect(pose.yaw).toBeGreaterThan(0);
    expect(pose.yaw).toBeLessThan(0.48);
    for (let i = 0; i < 45; i++) pose = motion.advance(pose, forward, 1 / 60, false, false, step);
    expect(pose.yaw).toBeCloseTo(0.48, 6);
    expect(pose.pitch).toBeCloseTo(-0.3, 6);
    expect(pose.eye).toEqual(origin().eye);
    expect(step).not.toHaveBeenCalled();
    motion.look(1, 1);
    motion.reset();
    expect(motion.advance(pose, idle, 0.04, true, false, step)).toEqual(pose);
  });
  it('limits long frames, removes head bob in reduced motion and clamps pitch', () => {
    const motion = new WalkMotion();
    motion.look(0, 4);
    const pose = motion.advance(origin(), forward, 3, true, true, vi.fn());
    expect(-pose.eye[2]).toBeLessThan(0.08 * 1.55);
    expect(pose.eye[1]).toBe(1.52);
    expect(pose.pitch).toBe(1.38);
  });
});

function browser() {
  const escape = vi.fn();
  const doc = Object.assign(new EventTarget(), {
    pointerLockElement: null as HTMLCanvasElement | null,
    fullscreenElement: null as HTMLElement | null,
    fullscreenEnabled: true,
    exitPointerLock: vi.fn(() => lock(null)),
    exitFullscreen: vi.fn(async () => full(null)),
  });
  const request = vi.fn<() => Promise<void> | void>();
  const canvas = { requestPointerLock: request } as unknown as HTMLCanvasElement;
  const stage = {
    ownerDocument: doc,
    requestFullscreen: vi.fn(async () => full(stage)),
  } as unknown as HTMLElement;
  function lock(target: HTMLCanvasElement | null) {
    doc.pointerLockElement = target;
    doc.dispatchEvent(new Event('pointerlockchange'));
  }
  function full(target: HTMLElement | null) {
    doc.fullscreenElement = target;
    doc.dispatchEvent(new Event('fullscreenchange'));
  }
  const display = new GameDisplay(stage, escape);
  display.attach();
  return { display, escape, request, canvas, lock, full, doc };
}

describe('browser display controls', () => {
  it('distinguishes browser Escape from deliberate release at the terminal', () => {
    const { display, escape, request, canvas, lock } = browser();
    display.capture(canvas);
    display.capture(canvas);
    expect(request).toHaveBeenCalledOnce();
    lock(canvas);
    expect(display.locked).toBe(true);
    display.release();
    expect(display.locked).toBe(false);
    expect(escape).not.toHaveBeenCalled();
    display.capture(canvas);
    lock(canvas);
    lock(null);
    expect(escape).toHaveBeenCalledOnce();
  });
  it('releases a late pointer grant if settings opened during the request', () => {
    const { display, escape, canvas, doc, lock } = browser();
    display.capture(canvas);
    display.release();
    lock(canvas);
    expect(doc.exitPointerLock).toHaveBeenCalledOnce();
    expect(display.locked).toBe(false);
    expect(escape).not.toHaveBeenCalled();
  });
  it('leaves drag available on unsupported browsers and on a permission rejection', async () => {
    const { display, escape, canvas, request } = browser();
    request.mockRejectedValueOnce(new Error('blocked'));
    display.capture(canvas);
    await Promise.resolve();
    expect(display.denied).toBe(true);
    display.capture(canvas);
    expect(request).toHaveBeenCalledOnce();
    display.denied = false;
    display.capture({} as HTMLCanvasElement);
    expect(display.denied).toBe(true);
    expect(escape).not.toHaveBeenCalled();
  });
  it.each([true, false])('does not also pause on a native exit, pointer first = %s', async (pointerFirst) => {
    vi.useFakeTimers();
    const { display, escape, canvas, lock, full } = browser();
    try {
      await display.toggleFull();
      display.capture(canvas);
      lock(canvas);
      display.gameEscape();
      if (pointerFirst) lock(null);
      full(null);
      if (!pointerFirst) lock(null);
      expect(display.justExited).toBe(true);
      vi.advanceTimersByTime(180);
      expect(display.justExited).toBe(false);
      expect(escape.mock.calls).toEqual([['fullscreen']]);
    } finally {
      display.dispose();
      vi.useRealTimers();
    }
  });
  it('coalesces a windowed interaction key and the browser dropping pointer lock', () => {
    vi.useFakeTimers();
    const { display, escape, canvas, lock } = browser();
    try {
      display.capture(canvas);
      lock(canvas);
      // The detail consumes Escape first. Unlock must not open settings as well.
      display.gameEscape();
      lock(null);
      expect(escape.mock.calls).toEqual([['pointer']]);
      expect(display.justExited).toBe(true);
      vi.advanceTimersByTime(180);
      expect(display.justExited).toBe(false);
      display.capture(canvas);
      lock(canvas);
      lock(null);
      expect(display.justExited).toBe(true);
      expect(escape).toHaveBeenCalledTimes(2);
    } finally {
      display.dispose();
      vi.useRealTimers();
    }
  });
  it('only captures Escape during fullscreen and releases it on exit', async () => {
    const { display, doc, escape } = browser();
    const keyboard = { lock: vi.fn(async () => {}), unlock: vi.fn() };
    Object.assign(doc, { defaultView: { navigator: { keyboard } } });
    expect(keyboard.lock).not.toHaveBeenCalled();
    await display.toggleFull();
    expect(keyboard.lock).toHaveBeenCalledWith(['Escape']);
    display.gameEscape();
    expect(escape.mock.calls).toEqual([['pointer']]);
    expect(display.full).toBe(true);
    await display.toggleFull();
    display.dispose();
    expect(keyboard.unlock).toHaveBeenCalledOnce();
  });
  it('waits for fullscreenchange if the browser overrides a granted keyboard lock', async () => {
    const { display, doc, lock, canvas, full, escape } = browser();
    Object.assign(doc, {
      defaultView: { navigator: { keyboard: { lock: async () => {}, unlock: vi.fn() } } },
    });
    await display.toggleFull();
    display.capture(canvas);
    lock(canvas);
    lock(null);
    full(null);
    expect(escape.mock.calls).toEqual([['fullscreen']]);
    display.dispose();
  });
  it('coalesces reports of Escape when keyboard capture is refused and cleans up pending input', async () => {
    vi.useFakeTimers();
    const { display, doc, escape, lock, canvas } = browser();
    const keyboard = {
      lock: vi.fn(async () => {
        throw new Error('reserved');
      }),
      unlock: vi.fn(),
    };
    Object.assign(doc, { defaultView: { navigator: { keyboard } } });
    try {
      await display.toggleFull();
      display.capture(canvas);
      lock(canvas);
      lock(null);
      display.gameEscape();
      expect(escape).not.toHaveBeenCalled();
      vi.runAllTimers();
      expect(escape.mock.calls).toEqual([['pointer']]);
      display.gameEscape();
      display.dispose();
      vi.runAllTimers();
      expect(escape).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });
  it('tracks native fullscreen exits without pausing on an intentional toggle', async () => {
    const { display, escape, full, doc } = browser();
    await display.toggleFull();
    expect(display.full).toBe(true);
    await display.toggleFull();
    expect(display.full).toBe(false);
    expect(escape).not.toHaveBeenCalled();
    await display.toggleFull();
    full(null);
    expect(escape).toHaveBeenCalledOnce();
    doc.fullscreenEnabled = false;
    await display.toggleFull();
    expect(display.message).toMatch(/unavailable/);
    display.dispose();
    full({} as HTMLElement);
    full(null);
    expect(escape).toHaveBeenCalledOnce();
  });
});

describe('canvas menus', () => {
  const game = new GameEngine({ persist: false, skipBoot: true });
  const { display } = browser();
  it('offers Continue for an existing game and separate touch and mouse settings', () => {
    const flat = home(game.night);
    expect(menuItems(game, display, true, false, false)[0]?.label).toBe('Start game');
    flat.used = true;
    expect(menuItems(game, display, true, false, false)[0]?.label).toBe('Continue');
    const touch = menuItems(game, display, false, true, true);
    expect(touch.map((b) => b.id)).toContain('instant');
    expect(touch.at(-1)?.label).toBe('Back to title');
    const mouse = menuItems(game, display, false, false, false);
    expect(mouse.map((b) => b.id)).toContain('capture');
    expect(mouse.at(-1)?.label).toBe('Resume game');
  });
  it.each([
    [320, 568],
    [390, 844],
    [568, 320],
    [844, 390],
    [460, 320],
    [1024, 600],
    [1366, 768],
    [1280, 720],
  ])('keeps controls separate and reachable at %ix%i', (w, h) => {
    for (const title of [true, false])
      for (const touch of [true, false]) {
        const { buttons } = menuLayout(w, h, menuItems(game, display, title, false, touch));
        for (const [i, b] of buttons.entries()) {
          expect(b.x).toBeGreaterThanOrEqual(0);
          expect(b.y).toBeGreaterThanOrEqual(0);
          expect(b.x + b.w).toBeLessThanOrEqual(w);
          expect(b.y + b.h).toBeLessThanOrEqual(h);
          expect(b.h).toBeGreaterThanOrEqual(44);
          for (const other of buttons.slice(i + 1))
            expect(b.y + b.h <= other.y || b.x + b.w <= other.x).toBe(true);
        }
      }
  });
  it('adjusts light and blinds without switching the task lamp or changing power allocation', () => {
    const s = normalizeFlat({ lamp: false, phase: 'dark' });
    expect(s).toMatchObject({ antialias: 'fxaa', roomLight: 100 });
    expect([adjustBlinds(s), adjustBlinds(s), adjustBlinds(s)]).toEqual(['HALF', 'CLOSED', 'OPEN']);
    expect(adjustBlinds(s, -1)).toBe('CLOSED');
    for (let i = 0; i < 12; i++) adjustLight(s, -1);
    expect(s.roomLight).toBe(0);
    for (let i = 0; i < 12; i++) adjustLight(s, 1);
    expect(s.roomLight).toBe(100);
    expect(s.lamp).toBe(false);
    expect(lights(s)).toEqual([0, 0, 0, 0]);
    expect(normalizeFlat({ antialias: 'unknown', roomLight: NaN })).toMatchObject({
      antialias: 'fxaa',
      roomLight: 100,
    });
    expect(normalizeFlat({ roomLight: -33 }).roomLight).toBe(0);
    expect(normalizeFlat({ roomLight: 288 }).roomLight).toBe(100);
    for (const mode of ['off', 'fxaa', 'high'])
      expect(normalizeFlat({ antialias: mode, roomLight: 40 })).toMatchObject({
        antialias: mode,
        roomLight: 40,
      });
  });
  it('uses the same settings for mouse drag, hotkeys and keyboard selection on the live canvas menu', () => {
    const g = new GameEngine({ persist: false, skipBoot: true });
    const flat = home(g.night);
    const stage = Object.assign(new EventTarget(), {
      style: {},
      setPointerCapture: vi.fn(),
      getBoundingClientRect: () => ({ left: 0, top: 0 }),
    });
    const ctx = new Proxy({}, { get: () => () => {} });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
    try {
      const menu = new GameMenu(g, display, stage as unknown as HTMLElement, vi.fn());
      const detach = menu.attach();
      menu.settings();
      const metrics = computeGridMetrics(1280, 720, 1);
      const frame = () => menu.frame(metrics, false, true, 0);
      const key = (key: string) =>
        menu.key({
          key,
          preventDefault: vi.fn(),
          stopImmediatePropagation: vi.fn(),
        } as unknown as KeyboardEvent);
      frame();
      key('q');
      key('z');
      expect(flat).toMatchObject({ blinds: 0.5, roomLight: 90 });
      key('ArrowUp');
      key('ArrowRight');
      expect(flat.antialias).toBe('high');
      key('ArrowRight');
      expect(flat.antialias).toBe('off');
      key('ArrowLeft');
      expect(flat.antialias).toBe('high');
      key('ArrowUp');
      for (const mode of ['eco', 'high', 'auto']) {
        key('ArrowRight');
        expect(flat.graphics).toBe(mode);
        expect(menuItems(g, display, false, false, true).find((b) => b.id === 'quality')?.value)
          .toBe(mode.toUpperCase());
      }
      key('ArrowLeft');
      expect(flat.graphics).toBe('high');
      key('g');
      expect(flat).toMatchObject({ graphics: 'auto', antialias: 'high' });
      const b = menuLayout(1280, 720, menuItems(g, display, false, false, false)).buttons.find(
        (b) => b.id === 'roomLight',
      )!;
      const track = lightTrack(b);
      const drag = (type: string, fraction: number) =>
        stage.dispatchEvent(
          Object.assign(new Event(type), {
            pointerId: 23,
            button: 0,
            isPrimary: true,
            clientY: b.y + b.h / 2,
            clientX: track.x + fraction * track.w,
          }),
        );
      drag('pointerdown', 0.6);
      expect(flat.roomLight).toBe(60);
      drag('pointermove', 0.21);
      expect(flat.roomLight).toBe(20);
      drag('pointerup', 0.3);
      expect(flat.roomLight).toBe(30);
      key('x');
      expect(flat.roomLight).toBe(40);
      expect(frame()?.changed).toBe(true);
      expect(frame()?.changed).toBe(false);
      key('Escape');
      expect(menu.screen).toBe(null);
      detach();
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('preserves preferences and safely upgrades old saves', () => {
    expect(normalizeFlat({ capture: false, economy: true })).toMatchObject({ capture: false, graphics: 'eco' });
    expect(normalizeFlat({ economy: false }).graphics).toBe('auto');
    expect(normalizeFlat({ graphics: 'invalid' }).graphics).toBe('auto');
    for (const graphics of ['eco', 'high', 'auto']) {
      expect(normalizeFlat({ graphics, economy: graphics !== 'eco' }).graphics).toBe(graphics);
    }
    expect(normalizeFlat({ sensitivity: 1.75 })).toMatchObject({
      capture: true,
      graphics: 'auto',
      sensitivity: 1.75,
    });
  });
});

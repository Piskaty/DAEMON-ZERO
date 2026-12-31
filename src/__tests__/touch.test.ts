import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameEngine } from '../game/store';
import { HudTexture } from '../render/hudTexture';
import { AsciiFramebuffer } from '../tui/framebuffer';
import { THEMES } from '../tui/palette';
import { clientToCell, computeGridMetrics } from '../tui/grid';
import { HitTestRegistry } from '../tui/hitTest';
import { InputRouter } from '../ui/inputRouter';
import { renderActiveModal } from '../ui/modals';
import { NightCanvas } from '../ui/nightCanvas';
import { stickVector, TouchContacts } from '../ui/touch';
import { TouchCanvas } from '../ui/touchCanvas';
import { apartmentDeck, codaActions, dockHeight, menuDeck, terminalDeck, type Deck } from '../ui/touchLayout';
import { computeWorkspaceLayout } from '../ui/workspaceLayout';
import { advance } from '../world/state';
import { codaKey, home, verified } from '../world/story';
import type { Walk } from '../world/walk';

const play = (startMissionId = 'm01-shift-zero') =>
  new GameEngine({ persist: false, skipBoot: true, startMissionId });
const free: Walk['touchState'] = {
  hit: 'Brew coffee',
  camera: 'away',
  winding: false,
  prints: 0,
  projecting: false,
  framing: false,
  shadowPlay: '',
  header: '',
  title: '',
  paused: false,
  panel: null,
  seated: false,
  resting: false,
  watchingCat: false,
  cupBusy: false,
  petting: false,
  atMonitor: false,
  direction: 0,
  stopping: false,
  loopback: false,
  pulling: false,
  learning: true,
};
const keys = (d: Deck) => d.buttons.map((b) => b.action[1]);

describe('canvas controls', () => {
  it('keeps the sill lean stick clear of petting and Get up on both screen orientations', () => {
    const g = play();
    for (const [w, h] of [[320, 480], [844, 390]] as const) {
      let restY: number | undefined;
      for (const hit of ['Pet cat', 'Offer a finger', '', 'Another stroke', 'Put mug down']) {
        const deck = apartmentDeck(w, h, g, { ...free, hit, resting: true, watchingCat: true, petting: !hit });
        expect(deck.stick).toBeDefined();
        const { x, radius } = deck.stick!;
        const up = deck.buttons.find(b => b.action[1] === 'Escape')!;
        restY ??= up.y;
        expect(up.y).toBe(restY);
        expect(up.x).toBeGreaterThan(x + radius * 1.35);
        const use = deck.buttons.find(b => b.action[1] === 'e');
        if (hit) expect(use!.x).toBeGreaterThan(x + radius * 1.35);
        else expect(use).toBeUndefined();
      }
    }
  });

  it('caches a device-pixel key strip and redraws with the room, theme and pressed keys', () => {
    const g = play();
    const ctx = {
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      drawImage: vi.fn(),
      fillText: vi.fn(),
    };
    const surface = { getContext: () => ctx };
    vi.stubGlobal('document', { createElement: () => surface });
    const controls = new TouchCanvas();
    const deck = terminalDeck(390, 844, g, false, false, false);
    const draw = (pressed: string[] = [], theme = THEMES[0]!) =>
      controls.draw(390, 844, 2, deck, pressed, 0, 0, theme);
    const first = draw();
    expect(first.pixels).toBe(surface);
    expect(first.pixels.width).toBe(780);
    expect(first.pixels.height).toBe(192);
    expect(ctx.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, -1496);
    expect(ctx.fillText.mock.calls.map(([text]) => text)).toContain('SHELL');
    expect(draw().changed).toBe(false);
    expect(draw(['F3']).changed).toBe(true);
    expect(draw(['F3'], THEMES[1]!).changed).toBe(true);
    const base = document.createElement('canvas');
    const room = (changed: boolean) =>
      controls.draw(390, 844, 2, { buttons: [] }, [], 0, 0, g.activeTheme, base, changed);
    expect(room(false).pixels.height).toBe(1688);
    expect(room(false).changed).toBe(false);
    expect(room(true).changed).toBe(true);
    expect(ctx.drawImage).toHaveBeenCalledTimes(2);
    expect(draw().pixels.height).toBe(192);
  });

  it('reuses GPU storage for motion, skips idle uploads and restores the strip after menus', () => {
    const gl = {
      createTexture: () => ({}),
      bindTexture: vi.fn(),
      texParameteri: vi.fn(),
      texImage2D: vi.fn(),
      texSubImage2D: vi.fn(),
    };
    const texture = new HudTexture(gl as unknown as WebGL2RenderingContext);
    gl.texImage2D.mockClear();
    const pixels = { width: 390, height: 96 } as HTMLCanvasElement;
    texture.bind({ pixels, changed: false });
    texture.bind({ pixels, changed: false });
    expect(gl.texImage2D).toHaveBeenCalledTimes(1);
    expect(gl.texSubImage2D).not.toHaveBeenCalled();
    texture.bind({ pixels, changed: true });
    expect(gl.texSubImage2D).toHaveBeenCalledTimes(1);
    pixels.height = 844;
    texture.bind({ pixels, changed: true });
    pixels.height = 96;
    texture.bind({ pixels, changed: true });
    expect(gl.texImage2D).toHaveBeenCalledTimes(3);
  });
});

describe('thumb controls', () => {
  it('scales walking from a dead zone to a bounded circle, including diagonal drags', () => {
    const s = { x: 72, y: 560, radius: 50 };
    expect(stickVector(s, 72, 560)).toEqual({ x: 0, z: 0 });
    expect(stickVector(s, 76, 560).x).toBe(0);
    expect(stickVector(s, 72, 535).z).toBeCloseTo(-0.54, 1);
    const v = stickVector(s, 272, 360);
    expect(v.z).toBeLessThan(0);
    expect(Math.hypot(v.x, v.z)).toBeCloseTo(1);
  });

  it('keeps walking, looking and tapping independent, cancels drags and releases all contacts', () => {
    const deck = apartmentDeck(390, 844, play(), free);
    const contacts = new TouchContacts();
    expect(contacts.begin(12, 80, 760, deck, true).role).toBe('stick');
    expect(contacts.begin(23, 300, 350, deck, true).role).toBe('look');
    expect(contacts.begin(32, 300, 803, deck, true).key).toBe('e');
    expect(contacts.pressed).toEqual(['e']);
    expect(contacts.move(12, 115, 600)?.t.role).toBe('stick');
    expect(contacts.move(23, 305, 802)?.t.role).toBe('look');
    expect(contacts.move(32, 200, 600)?.t.moved).toBe(true);
    expect(contacts.pressed).toEqual([]);
    expect(contacts.end(23)?.moved).toBe(true);
    expect(contacts.end(23)).toBeUndefined();
    expect(contacts.begin(43, 75, 763, deck, true).role).toBe('ignore');
    contacts.clear();
    expect(contacts.move(12, 80, 770)).toBeUndefined();
    expect(contacts.begin(51, 80, 760, deck, true).role).toBe('stick');
  });

  it('never promotes a scroll into a tap, even if it ends at the starting point', () => {
    const contacts = new TouchContacts(),
      g = play();
    const deck = terminalDeck(375, 660, g, false, false, false);
    expect(contacts.begin(11, 159, 230, deck, false).role).toBe('screen');
    expect(contacts.move(11, 162, 233)?.t.moved).toBe(false);
    expect(contacts.move(11, 80, 234)?.t.axis).toBe('x');
    contacts.move(11, 159, 230);
    expect(contacts.end(11)?.moved).toBe(true);
  });

  it.each([
    [320, 568],
    [390, 844],
    [844, 390],
    [568, 320],
    [430, 932],
  ])('fits apartment, menu and keyboard at %ix%i', (w, h) => {
    const g = play();
    for (const deck of [
      apartmentDeck(w, h, g, free),
      apartmentDeck(w, h, g, { ...free, panel: 'reply' }),
      apartmentDeck(w, h, g, { ...free, panel: 'door' }),
      apartmentDeck(w, h, g, { ...free, panel: 'peek' }),
      menuDeck(w, h, g, true, false),
      menuDeck(w, h, g, false, false),
      terminalDeck(w, h, g, false, false, false),
      terminalDeck(w, h, g, false, true, false),
      terminalDeck(w, h, g, false, true, false, true),
      terminalDeck(w, h, g, true, false, true),
    ]) {
      for (const b of deck.buttons) {
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.w).toBeGreaterThanOrEqual(44);
        expect(b.h).toBeGreaterThanOrEqual(40);
        expect(b.x + b.w).toBeLessThanOrEqual(w + 0.001);
        expect(b.y + b.h).toBeLessThanOrEqual(h + 0.001);
        const t = new TouchContacts().begin(1, b.x + b.w / 2, b.y + b.h / 2, deck, false);
        expect(t.key).toBe(b.action[1]);
      }
    }
  });

  it('keeps the cup action and Sip reachable without moving exit controls', () => {
    const g = play();
    Object.assign(g.save.apartment!, { cup: 'hand', sips: 3 });
    for (const [w, h] of [[320, 480], [844, 390]] as const) for (const seated of [true, false]) {
      const deck = (hit: string) => apartmentDeck(w, h, g, { ...free, hit, seated, resting: !seated });
      const idle = deck(''), action = deck('Put mug down');
      expect(action.stick).toBeUndefined();
      expect(keys(action)).toEqual(expect.arrayContaining(['c', 'e', seated ? ' ' : 'Escape']));
      for (const b of action.buttons) {
        const tap = new TouchContacts().begin(1, b.x + b.w / 2, b.y + b.h / 2, action, true);
        expect(tap.key).toBe(b.action[1]);
        if ([' ', 'Escape', 'F3'].includes(b.action[1])) {
          const previous = idle.buttons.find(v => v.action[1] === b.action[1])!;
          expect([b.x, b.y]).toEqual([previous.x, previous.y]);
        }
      }
    }
  });

  it('exposes the tap while emptying a held cup without advertising a second sip', () => {
    const g = play();
    Object.assign(g.save.apartment!, { cup: 'hand', sips: 2 });
    for (const [w, h] of [[320, 480], [844, 390]] as const) {
      const deck = apartmentDeck(w, h, g, { ...free, hit: 'Rinse sink', cupBusy: true });
      expect(keys(deck)).not.toContain('c');
      expect(keys(deck)).toContain('e');
      const button = deck.buttons.find(b => b.action[1] === 'e')!;
      expect(new TouchContacts().begin(1, button.x + button.w / 2, button.y + button.h / 2, deck, true).key).toBe('e');
    }
  });

  it('exposes calls, the chair, evidence and loopback without movement behind them', () => {
    const g = play();
    const state = (changes: Partial<Walk['touchState']>) =>
      apartmentDeck(390, 844, g, { ...free, ...changes });
    for (const panel of ['door', 'peek'] as const) {
      const deck = state({ panel });
      expect(deck.look).toBe(true);
      expect(deck.stick).toBeUndefined();
      expect(keys(deck)).toEqual(panel === 'door' ? ['1', '2', 'Escape'] : ['Escape']);
    }
    expect(state({ panel: 'close' }).look).toBeFalsy();
    expect(keys(state({ projecting: true }))).toEqual(expect.arrayContaining(['o', 'y']));
    const framing = state({ projecting: true, framing: true });
    expect(keys(framing)).toEqual(['r', '-', '+', 'y']);
    expect(framing.look).toBe(true);
    expect(framing.stick).toBeUndefined();
    expect(keys(state({ panel: 'reply' }))).toEqual(['1', '2', 'Escape']);
    expect(keys(state({ panel: 'inbox' }))).toEqual(['n', 'k', 'Escape']);
    expect(keys(state({ direction: 1 }))).toEqual([' ']);
    expect(keys(state({ direction: 1, stopping: true }))).toEqual([]);
    expect(keys(state({ hit: 'Sit down' }))).toEqual(expect.arrayContaining(['e', 'F3']));
    expect(keys(state({ hit: 'Use terminal' }))).not.toContain('F3');
    expect(keys(state({ seated: true }))).toEqual(expect.arrayContaining([' ', 'F3']));
    expect(state({ resting: true }).stick).toBeUndefined();
    for (const hit of ['Pet cat', 'Offer a finger', 'Another stroke']) {
      const buttons = state({ resting: true, hit }).buttons;
      const actions = buttons.map(b => b.action);
      expect(actions).toContainEqual([hit, 'e', true]);
      expect(actions).toContainEqual(['Get up', 'Escape']);
      const reply = state({ resting: true, petting: true, hit: '' }).buttons;
      expect(reply.find(b => b.action[0] === 'Get up')?.y).toBe(buttons.find(b => b.action[0] === 'Get up')?.y);
      expect(reply.some(b => b.action[1] === 'e')).toBe(false);
    }
    expect(keys(state({ paused: true }))).toEqual(['Escape']);
    expect(state({ loopback: true }).stick).toBeUndefined();
    expect(keys(state({ loopback: true }))).toEqual(['Escape', 'a', 's', 'd']);
    g.night.notes = [1];
    expect(keys(state({ loopback: true }))).toContain('c');
    g.night.offline = true;
    expect(keys(state({ loopback: true }))).toEqual(['Escape', '1', '2']);
  });

  it('keeps the same finger on shadow play across aim and curl changes', () => {
    const game = play();
    const state = { ...free, projecting: true };
    const deck = apartmentDeck(390, 844, game, { ...state, shadowPlay: 'ready' });
    const hand = deck.buttons.find(b => b.action[1] === '@shadow')!;
    const contacts = new TouchContacts();
    const x = hand.x + hand.w / 2, y = hand.y + hand.h / 2;
    expect(contacts.begin(1, x, y, deck, true).key).toBe('@shadow');
    expect(contacts.begin(2, 99, 325, deck, true).role).toBe('look');
    expect(contacts.move(1, x, y - 53)?.t.key).toBe('@shadow');
    expect(contacts.pressed).toContain('@shadow');
    for (const shadowPlay of ['raised', 'ears']) {
      const changed = apartmentDeck(390, 844, game, { ...state, hit: '', shadowPlay });
      const button = changed.buttons.find(b => b.action[1] === '@shadow')!;
      expect([button.x, button.y]).toEqual([hand.x, hand.y]);
    }
    contacts.end(1);
    expect(contacts.pressed).toEqual([]);
    expect(keys(apartmentDeck(390, 844, game, { ...state, framing: true }))).not.toContain('@shadow');
  });
});

describe('touch workstation', () => {
  it('keeps coding punctuation and keyboard dismissal available in both orientations', () => {
    const g = play();
    g.activePane = 'editor';
    for (const [w, h] of [
      [320, 394],
      [844, 155],
    ] as const) {
      const editing = keys(terminalDeck(w, h, g, false, true, false));
      expect(editing).toEqual(expect.arrayContaining(['@symbols', '^Enter', 'Enter', '@hide']));
      const symbols = keys(terminalDeck(w, h, g, false, true, false, true));
      expect(symbols).toEqual(
        expect.arrayContaining(['@insert{', '@insert}', '@insert=>', '@symbols', '@hide']),
      );
    }
  });
  it.each([
    [320, 540],
    [390, 397],
    [844, 155],
    [740, 112],
    [1024, 684],
  ])('keeps the active pane above the dock at %ix%i', (w, h) => {
    const dock = dockHeight(h);
    const m = computeGridMetrics(w, h, 3, dock);
    expect(m.pixelH).toBe(h * 2);
    expect(m.offsetY).toBeGreaterThanOrEqual(0);
    expect(m.offsetY + m.rows * m.cellH).toBeLessThanOrEqual(h - dock);
    for (const pane of ['editor', 'shell', 'context', 'explorer'] as const) {
      const layout = computeWorkspaceLayout(m.cols, m.rows, 'DEFAULT', false, pane);
      const rect = layout[pane]!;
      expect(rect.w).toBe(m.cols);
      expect(rect.h + layout.topBar.h + layout.statusRail.h).toBe(m.rows);
      expect(clientToCell(m, m.offsetX + 12 * m.cellW, m.offsetY + 3 * m.cellH)).toEqual({ col: 12, row: 3 });
    }
  });

  it('keeps the complete campaign picker and its touch targets on screen', () => {
    const g = play();
    g.modal = 'missions';
    const m = computeGridMetrics(360, 740, 2, dockHeight(740, g.modal));
    const fb = new AsciiFramebuffer(m.cols, m.rows),
      hits = new HitTestRegistry();
    renderActiveModal(fb, hits, g, false);
    expect(String.fromCharCode(...fb.charBuf)).toContain('CAMPAIGN MAP');
    const target = Array.from({ length: fb.rows }, (_, i) => hits.hitAt(7, i)).find(
      (r) => r?.id === 'map:m:1',
    )!;
    expect(target.col).toBeGreaterThanOrEqual(0);
    expect(target.col + target.wCols).toBeLessThanOrEqual(m.cols);
    target.onClick!(target.col, target.row, false);
    expect(g.night.op).toBe(2);
  });
});

// No DOM or additional test dependency required. Feed the native event sequence
// into the real input router and inspect the actual game buffers.
function keyboard(g: GameEngine, before: (e: KeyboardEvent) => boolean = () => false) {
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal(
    'KeyboardEvent',
    class extends Event {
      constructor(type: string, init: KeyboardEventInit) {
        super(type, init);
        Object.assign(this, {
          key: init.key,
          code: init.code,
          ctrlKey: init.ctrlKey,
          shiftKey: init.shiftKey,
        });
      }
    },
  );
  const field = Object.assign(new EventTarget(), { value: '', focus: () => {}, blur: () => {} });
  const input = new InputRouter(g, field as unknown as HTMLTextAreaElement, new NightCanvas(g.night), before);
  input.touchMode = true;
  const detach = input.attach();
  input.focusIme();
  function fire(type: string, inputType = '', cancelable = true) {
    return field.dispatchEvent(Object.assign(new Event(type, { cancelable }), { inputType }));
  }
  return { input, field, fire, detach };
}
afterEach(() => vi.unstubAllGlobals());

describe('native keyboard and button routing', () => {
  it('commits composed text once and routes both cancelable and native deletion events', () => {
    const g = play();
    g.night.open('desk');
    g.activePane = 'shell';
    const { fire, field, detach } = keyboard(g);
    fire('compositionstart');
    field.value += '雨a';
    fire('input', 'insertCompositionText');
    expect(g.shellInput).toBe('');
    fire('compositionend');
    fire('input', 'insertText');
    expect(g.shellInput).toBe('雨a');
    expect(fire('beforeinput', 'deleteContentBackward')).toBe(false);
    expect(g.shellInput).toBe('雨');
    fire('beforeinput', 'deleteContentBackward', false);
    field.value = '';
    fire('input', 'deleteContentBackward', false);
    expect(g.shellInput).toBe('');
    expect(field.value.length).toBe(1);
    detach();
  });
  it('submits a native line break once, never inserting it into a shell command', () => {
    const g = play();
    g.night.open('desk');
    g.activePane = 'shell';
    const submit = vi.spyOn(g, 'submitShellCommand').mockResolvedValue(undefined);
    const { fire, field, detach } = keyboard(g);
    field.value += 'pwd';
    fire('input', 'insertText');
    expect(fire('beforeinput', 'insertLineBreak')).toBe(false);
    expect(submit).toHaveBeenCalledExactlyOnceWith('pwd');
    expect(g.shellInput).toBe('');
    detach();
  });
  it('does not send a story confirmation through to the underlying debrief', () => {
    const g = play('m15-containment-breach');
    g.missionCompleted = true;
    g.modal = 'debrief';
    const n = g.night,
      s = home(n);
    verified(n);
    const { input, detach } = keyboard(g, (e) => codaKey(n, e.key.toLowerCase()));
    const tap = (label: string) => input.press(codaActions(g).find((a) => a[0] === label)![1]);
    tap('Homes first');
    tap('Commit');
    expect(g.modal).toBe('debrief');
    expect(n.op).toBe(15);
    expect(s.phase).toBe('wave');
    advance(s, 9);
    tap('Save still');
    tap('Restore');
    expect(s.witness).toBe(true);
    expect(s.phase).toBe('recover');
    expect(g.modal).toBe('debrief');
    detach();
  });
});

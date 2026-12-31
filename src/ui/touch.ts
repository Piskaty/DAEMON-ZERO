import type { GameEngine } from '../game/store';
import type { Walk } from '../world/walk';
import type { HitTestRegistry } from '../tui/hitTest';
import { clientToCell, type GridMetrics } from '../tui/grid';
import { lofiMusic } from '../audio/lofiEngine';
import type { InputRouter } from './inputRouter';
import type { NightCanvas } from './nightCanvas';
import { TouchCanvas } from './touchCanvas';
import { apartmentDeck, menuDeck, terminalDeck, type Deck, type Stick } from './touchLayout';

function buttonAt(deck: Deck, x: number, y: number) {
  return deck.buttons.find((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h)?.action[1];
}

export function stickVector(stick: Stick, x: number, y: number) {
  const dx = x - stick.x,
    dy = y - stick.y,
    length = Math.hypot(dx, dy);
  const reach = length / stick.radius;
  const scale = reach <= 0.13 ? 0 : Math.min(1, (reach - 0.13) / 0.68) / length;
  return { x: scale * dx, z: scale * dy };
}

type Contact = {
  role: 'stick' | 'look' | 'screen' | 'button' | 'ignore';
  key?: string;
  x: number;
  y: number;
  startX: number;
  startY: number;
  moved: boolean;
  drawing?: boolean;
  axis?: 'x' | 'y';
};

// A pointer owns its original control until release. Crossing a button while
// turning or sliding off the stick must never change its role mid-gesture.
export class TouchContacts {
  private contacts = new Map<number, Contact>();
  get pressed() {
    return Array.from(this.contacts.values()).flatMap((c) => (c.key && (!c.moved || c.key === '@shadow') ? [c.key] : []));
  }
  begin(id: number, x: number, y: number, deck: Deck, world: boolean) {
    const key = buttonAt(deck, x, y);
    const stick = deck.stick;
    let role: Contact['role'];
    if (key) role = 'button';
    else if (deck.sheet || (deck.dock && !deck.buttons.length)) role = 'ignore';
    else if (stick && Math.hypot(x - stick.x, y - stick.y) < stick.radius * 1.35) role = 'stick';
    else if (deck.look) role = 'look';
    else role = world ? 'ignore' : 'screen';
    const owners = [...this.contacts.values()];
    // One exception to single-button ownership. While a finger sets the
    // shape of a shadow, a second finger can raise the instant camera.
    if (owners.some(t => t.role === role && !(t.key === '@shadow' && key === 'f'))) role = 'ignore';
    const contact: Contact = {
      role,
      key: role === 'button' ? key : undefined,
      x,
      y,
      startX: x,
      startY: y,
      moved: false,
    };
    this.contacts.set(id, contact);
    return contact;
  }
  move(id: number, x: number, y: number) {
    const t = this.contacts.get(id);
    if (!t) return;
    const dx = x - t.x,
      dy = y - t.y;
    if (Math.hypot(x - t.startX, y - t.startY) > 8) {
      t.moved = true;
      t.axis ??= Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
    if (t.moved || t.role === 'stick') {
      t.x = x;
      t.y = y;
    }
    return { t, dx, dy };
  }
  end(id: number) {
    const t = this.contacts.get(id);
    this.contacts.delete(id);
    return t;
  }
  clear() {
    this.contacts.clear();
  }
}

export class TouchController {
  private canvas?: TouchCanvas;
  private deck: Deck = { buttons: [] };
  private contacts = new TouchContacts();
  private sheet = false;
  private symbols = false;
  private mode = '';
  private dx = 0;
  private dz = 0;
  private scroll = 0;
  private left = 0;
  private top = 0;
  private readonly preference = new URLSearchParams(location.search).get('touch');

  constructor(
    private stage: HTMLElement,
    private game: GameEngine,
    private world: Walk,
    private scenes: NightCanvas,
    private hits: HitTestRegistry,
    private input: InputRouter,
    private metrics: () => GridMetrics,
    private resize: () => void,
    private dismissTitle: () => void,
    private settings: () => void,
  ) {}

  get enabled() {
    return !!this.canvas;
  }

  attach() {
    // Detect a hybrid device's first tap even when a menu consumes the event.
    this.stage.addEventListener('pointerdown', this.detectTouch, true);
    this.stage.addEventListener('pointerdown', this.down);
    this.stage.addEventListener('pointermove', this.move);
    this.stage.addEventListener('pointerup', this.up);
    this.stage.addEventListener('pointercancel', this.cancel);
    this.stage.addEventListener('lostpointercapture', this.cancel);
    window.addEventListener('blur', this.reset);
    document.addEventListener('visibilitychange', this.reset);
    if (
      this.preference === '1' ||
      (this.preference !== '0' && navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches)
    )
      this.enable();
  }
  private enable() {
    this.input.hideIme();
    this.input.touchMode = this.world.touchMode = this.scenes.ui.touchMode = true;
    this.canvas = new TouchCanvas();
    window.visualViewport?.addEventListener('resize', this.fit);
    window.visualViewport?.addEventListener('scroll', this.fit);
    window.addEventListener('resize', this.fit);
    this.fit();
  }
  private fit = () => {
    const v = window.visualViewport;
    if (v && Math.abs(v.scale - 1) > 0.02) return;
    const width = Math.floor(v?.width ?? window.innerWidth),
      height = Math.floor(v?.height ?? window.innerHeight);
    const m = this.metrics();
    if (width !== m.viewportW || height !== m.viewportH) this.reset();
    this.left = v?.offsetLeft ?? 0;
    this.top = v?.offsetTop ?? 0;
    Object.assign(this.stage.style, {
      position: 'absolute',
      left: this.left + 'px',
      top: this.top + 'px',
      width: width + 'px',
      height: height + 'px',
    });
    this.scenes.ui.revealField();
    this.resize();
  };
  private stick(x = 0, z = 0) {
    this.dx = x;
    this.dz = z;
    this.world.setStick(x, z);
  }
  suspend() {
    this.sheet = this.symbols = false;
    this.reset();
  }
  private reset = () => {
    this.world.touchPane(false);
    this.world.touchShadow();
    this.contacts.clear();
    this.stick();
    this.scroll = 0;
  };
  private detectTouch = (e: PointerEvent) => {
    if (!this.enabled && e.pointerType === 'touch' && this.preference !== '0') {
      this.enable();
      this.draw();
    }
  };
  private down = (e: PointerEvent) => {
    if (!this.enabled || e.button !== 0) return;
    e.preventDefault();
    this.stage.setPointerCapture(e.pointerId);
    lofiMusic.unlockFromGesture();
    this.world.gesture();
    this.scenes.gesture();
    this.dismissTitle();
    const x = e.clientX - this.left,
      y = e.clientY - this.top;
    const t = this.contacts.begin(e.pointerId, x, y, this.deck, this.world.active);
    if (t.key === 'e') t.drawing = this.world.touchPane(true);
    if (t.key === '@shadow') this.world.touchShadow(0);
    if (t.role === 'screen') this.scroll = 0;
    if (t.role === 'stick') this.updateStick(x, y);
  };
  private updateStick(x: number, y: number) {
    if (!this.deck.stick) return;
    const v = stickVector(this.deck.stick, x, y);
    this.stick(v.x, v.z);
  }
  private move = (e: PointerEvent) => {
    const x = e.clientX - this.left,
      y = e.clientY - this.top;
    const delta = this.contacts.move(e.pointerId, x, y);
    if (!delta) return;
    const { t, dx, dy } = delta;
    if (t.key === '@shadow') this.world.touchShadow(t.startY - y);
    else if (t.role === 'stick') this.updateStick(x, y);
    else if (t.moved && (t.role === 'look' || t.drawing)) {
      const m = this.metrics();
      this.world.swipe(dx, dy, Math.min(m.viewportW, m.viewportH));
    } else if (t.moved && t.role === 'screen') {
      this.scrollAt(t, t.axis === 'x' ? -dx : -dy);
    }
  };
  private scrollAt(t: Contact, delta: number) {
    const m = this.metrics(),
      horizontal = t.axis === 'x';
    this.scroll += delta;
    const ui = this.scenes.ui;
    const wide = this.scenes.active && ui.narrow;
    const step = horizontal ? m.cellW : m.cellH;
    const cells = Math.trunc(this.scroll / step);
    if (wide && cells && ui.pan(horizontal ? cells : 0, horizontal ? 0 : cells)) {
      this.scroll -= step * cells;
      this.game.markDirty();
      return;
    }
    if (Math.abs(this.scroll) < step * 2.5) return;
    const { col, row } = clientToCell(m, t.startX, t.startY);
    const hit = this.hits.hitWheelAt(col, row);
    const modal = this.game.modal !== 'none' && !this.scenes.active;
    if (modal && !hit?.id.startsWith('modal:')) {
      if (!horizontal) this.input.press(this.scroll > 0 ? 'ArrowDown' : 'ArrowUp');
    } else if (!horizontal || hit?.id === 'pane:editor') {
      hit?.onWheel?.(horizontal ? 0 : this.scroll, col, row, horizontal ? this.scroll : 0);
    }
    this.scroll = 0;
  }
  private cancel = (e: PointerEvent) => {
    const t = this.contacts.end(e.pointerId);
    if (t?.drawing) this.world.touchPane(false);
    if (t?.key === '@shadow') this.world.touchShadow();
    if (t?.role === 'stick') this.stick();
  };
  private up = (e: PointerEvent) => {
    const t = this.contacts.end(e.pointerId);
    if (!t) return;
    if (t.key === '@shadow') return this.world.touchShadow();
    if (t.drawing) {
      this.world.touchPane(false);
      return;
    }
    if (t.role === 'stick') {
      this.stick();
      return;
    }
    const x = e.clientX - this.left,
      y = e.clientY - this.top;
    if (t.moved || Math.hypot(x - t.startX, y - t.startY) > 8) return;
    if (t.key && buttonAt(this.deck, x, y) === t.key) this.action(t.key);
    else if (t.role === 'look' && this.deck.look && this.world.active) this.input.press('e');
    else if (t.role === 'screen' && !this.world.active) this.tap(x, y);
    this.game.markDirty();
  };
  private tap(x: number, y: number) {
    const m = this.metrics();
    if (y >= m.viewportH - (this.deck.dock ?? 0)) return;
    if (this.game.modal === 'boot') {
      this.input.press('Enter');
      return;
    }
    const { col, row } = clientToCell(m, x, y);
    const hit = this.hits.hitAt(col, row);
    hit?.onClick?.(col, row, false);
    if (hit?.cursor === 'text' && this.canType()) this.type();
    else this.input.hideIme();
  }
  private canType() {
    const g = this.game;
    if (this.world.active) return false;
    if (this.scenes.active) return !!this.scenes.ui.field;
    if (g.modal !== 'none') return g.modal === 'palette';
    return (
      g.exMode ||
      g.activePane === 'shell' ||
      (g.activePane === 'editor' && !!g.activeBuffer && !g.activeBuffer.readOnly)
    );
  }
  private type() {
    if (!this.canType()) return;
    const g = this.game;
    if (
      !this.scenes.active &&
      !g.exMode &&
      g.modal === 'none' &&
      g.activePane === 'editor' &&
      g.vimMode &&
      g.activeBuffer?.vimMode === 'normal'
    )
      this.input.press('i');
    this.input.focusIme();
    this.scenes.ui.revealField();
  }
  private action(key: string) {
    const g = this.game;
    if (key === '@menu') {
      this.input.hideIme();
      this.sheet = !this.sheet;
      this.reset();
      return;
    }
    this.sheet = false;
    if (key.startsWith('@insert')) {
      this.input.insertTypedText(key.slice('@insert'.length));
      return;
    }
    switch (key) {
      case '@settings':
        this.settings();
        return;
      case '@symbols':
        this.symbols = !this.symbols;
        return;
      case '@type':
        this.type();
        return;
      case '@hide':
        this.input.hideIme();
        return;
      case '@desk':
        g.night.open('desk');
        return;
      case '@sound':
        g.toggleSound();
        return;
      case '@prev':
        this.input.press('Tab', false, true);
        return;
      case '@ex':
        g.exMode = true;
        g.exInput = '';
        this.type();
        return;
      case '@editor':
      case '@shell':
      case '@explorer':
      case '@context':
        g.activePane = key.slice(1) as GameEngine['activePane'];
        return;
    }
    if (key.startsWith(':')) g.executeExCommand(key.slice(1));
    else if (key.startsWith('^')) this.input.press(key.slice(1), true);
    else this.input.press(key);
    if (key === '^k') this.type();
    if (key === '^Enter' && g.modal === 'none' && !g.night.show) g.activePane = 'shell';
    if (key === '^Enter' || key === 'Escape' || (key === 'Tab' && this.scenes.active) || !this.canType())
      this.input.hideIme();
  }
  draw = (base?: HTMLCanvasElement, changed = false) => {
    if (!this.canvas) return;
    const { viewportW: w, viewportH: h, dpr } = this.metrics(),
      g = this.game;
    const walking = this.world.active,
      scene = this.scenes.active;
    const state = walking ? this.world.touchState : null;
    const mode = walking
      ? [
          state!.paused,
          state!.camera,
          state!.projecting,
          state!.panel,
          state!.direction,
          state!.seated,
          state!.resting,
          state!.watchingCat,
          state!.atMonitor,
          state!.loopback,
          g.modal,
        ].join('/')
      : [g.night.view, g.modal, g.activePane, g.exMode].join('/');
    if (this.mode !== mode) {
      this.mode = mode;
      this.sheet = false;
      this.symbols = false;
      this.reset();
    }
    if (this.input.focused && !this.canType()) this.input.hideIme();
    if (!this.input.focused) this.symbols = false;
    this.deck = this.sheet
      ? menuDeck(w, h, g, walking, scene)
      : state
        ? apartmentDeck(w, h, g, state)
        : terminalDeck(w, h, g, scene, this.input.focused, !!this.scenes.ui.field, this.symbols);
    return this.canvas.draw(
      w,
      h,
      dpr,
      this.deck,
      this.contacts.pressed,
      this.dx,
      this.dz,
      g.activeTheme,
      base,
      changed,
    );
  };
  dispose() {
    this.reset();
    this.stage.removeEventListener('pointerdown', this.detectTouch, true);
    this.stage.removeEventListener('pointerdown', this.down);
    this.stage.removeEventListener('pointermove', this.move);
    this.stage.removeEventListener('pointerup', this.up);
    this.stage.removeEventListener('pointercancel', this.cancel);
    this.stage.removeEventListener('lostpointercapture', this.cancel);
    window.removeEventListener('blur', this.reset);
    document.removeEventListener('visibilitychange', this.reset);
    window.removeEventListener('resize', this.fit);
    window.visualViewport?.removeEventListener('resize', this.fit);
    window.visualViewport?.removeEventListener('scroll', this.fit);
    if (this.canvas) {
      this.input.hideIme();
      for (const prop of ['position', 'top', 'left', 'width', 'height'])
        this.stage.style.removeProperty(prop);
    }
  }
}

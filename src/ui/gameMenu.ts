import type { GameEngine } from '../game/store';
import type { HudFrame } from '../render/types';
import type { GridMetrics } from '../tui/grid';
import { adjustBlinds, adjustGraphics, adjustLight, antialiasModes, blindPositions } from '../world/state';
import { clamp } from '../world/space';
import { clock, home } from '../world/story';
import { createApartment } from './apartment';
import type { GameDisplay } from './display';
import { drawMenu, menuFieldWidth, lightTrack, menuLayout, type MenuButton, type MenuItem } from './menuArt';

type Screen = 'title' | 'settings' | null;
const toggle = (on: boolean) => (on ? 'ON' : 'OFF');

export function menuItems(
  game: GameEngine,
  display: GameDisplay,
  title: boolean,
  fromTitle: boolean,
  touch: boolean,
): MenuItem[] {
  const s = home(game.night);
  const supported = display.supportsFull || display.full;
  if (title) {
    const resume = game.mission.number !== 1 || s.used || s.time > 5 || game.missionCompleted;
    return [
      { id: 'play', label: resume ? 'Continue' : 'Start game' },
      { id: 'settings', label: 'Settings' },
      {
        id: 'full',
        label: display.full ? 'Exit fullscreen' : supported ? 'Fullscreen' : 'Fullscreen unavailable',
        disabled: !supported,
      },
    ];
  }
  return [
    {
      id: 'full',
      label: 'Fullscreen',
      value: supported ? toggle(display.full) : 'N/A',
      disabled: !supported,
    },
    { id: 'quality', label: touch ? 'Graphics' : 'Graphics   G', value: s.graphics.toUpperCase() },
    { id: 'antialias', label: 'Anti-aliasing', value: s.antialias.toUpperCase() },
    { id: 'roomLight', label: touch ? 'Room light' : 'Room light   Z / X', value: s.roomLight + '%' },
    {
      id: 'blinds',
      label: touch ? 'Window blinds' : 'Window blinds   Q',
      value: blindPositions[Math.round(s.blinds * 2)],
    },
    { id: 'look', label: 'Look sensitivity', value: Math.round(s.sensitivity * 100) + '%' },
    { id: 'fov', label: 'Field of view', value: s.fov + '°' },
    touch
      ? { id: 'instant', label: 'Instant seating', value: toggle(s.instant) }
      : {
          id: 'capture',
          label: 'Mouse capture',
          value: s.capture && display.denied ? 'BLOCKED' : toggle(s.capture),
        },
    { id: 'dot', label: 'Aim dot', value: toggle(s.dot) },
    { id: 'motion', label: 'Reduced motion', value: toggle(game.crtSettings.reducedMotion) },
    { id: 'sound', label: 'Sound', value: toggle(!game.save.soundMuted) },
    { id: 'resume', label: fromTitle ? 'Back to title' : 'Resume game' },
  ];
}

export class GameMenu {
  screen: Screen = null;
  private fromTitle = false;
  private selected = 0;
  private pressed = -1;
  private contact?: number;
  private draggingLight = false;
  private buttons: MenuButton[] = [];
  private pixels = document.createElement('canvas');
  private fallback?: ReturnType<typeof createApartment>;
  private stamp = '';
  private lastEscape = -Infinity;

  constructor(
    private game: GameEngine,
    private display: GameDisplay,
    private stage: HTMLElement,
    private changed: () => void,
  ) {}

  private show(next: Screen) {
    this.screen = next;
    this.display.message = '';
    this.selected = next === 'settings' ? -1 : next === 'title' && this.fromTitle ? 1 : 0;
    this.pressed = -1;
    this.contact = undefined;
    this.draggingLight = false;
    this.buttons = [];
    this.stamp = '';
    this.changed();
  }
  start() {
    this.show('title');
  }
  settings(fromBrowser = false) {
    if (this.screen === 'settings') return;
    if (fromBrowser) this.lastEscape = performance.now();
    this.fromTitle = this.screen === 'title';
    this.show('settings');
  }
  private close() {
    this.show(this.fromTitle ? 'title' : null);
  }

  private apply(index: number, dir = 1) {
    const button = this.buttons[index];
    if (!button || button.disabled) return;
    const g = this.game,
      s = home(g.night);
    switch (button.id) {
      case 'play':
        return this.show(null);
      case 'settings':
        return this.settings();
      case 'resume':
        return this.close();
      case 'full':
        void this.display.toggleFull();
        return;
      case 'capture':
        s.capture = !s.capture;
        this.display.denied = false;
        break;
      case 'instant':
        s.instant = !s.instant;
        break;
      case 'quality':
        adjustGraphics(s, dir);
        break;
      case 'antialias': {
        const modes = antialiasModes;
        s.antialias = modes[(modes.indexOf(s.antialias) + dir + modes.length) % modes.length]!;
        break;
      }
      case 'roomLight':
        adjustLight(s, dir);
        break;
      case 'blinds':
        adjustBlinds(s, dir);
        break;
      case 'sound':
        g.toggleSound();
        return;
      case 'motion':
        g.crtSettings.reducedMotion = !g.crtSettings.reducedMotion;
        break;
      case 'dot':
        s.dot = !s.dot;
        break;
      case 'look':
        s.sensitivity = clamp(s.sensitivity + dir * 0.125, 0.25, 3);
        break;
      case 'fov':
        s.fov = clamp(s.fov + dir * 2, 44, 82);
        break;
    }
    g.persistSave();
    g.markDirty();
  }

  key(e: KeyboardEvent) {
    if (!this.screen) return false;
    const key = e.key;
    if (e.ctrlKey || e.metaKey || e.altKey || key === 'F5' || key === 'F11' || key === 'F12') return true;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (key === 'Escape') {
      // Some engines send both the browser's unlock event and a keydown.
      if (e.repeat || (e.isTrusted && performance.now() - this.lastEscape < 180)) return true;
      if (this.screen === 'title') this.settings();
      else this.close();
    } else if (this.screen === 'settings' && /^(g|q|z|x)$/i.test(key)) {
      if (!e.repeat) {
        const k = key.toLowerCase();
        const id = k === 'g' ? 'quality' : k === 'q' ? 'blinds' : 'roomLight';
        this.selected = this.buttons.findIndex((b) => b.id === id);
        this.apply(this.selected, k === 'z' ? -1 : 1);
      }
    } else if (this.buttons.length) {
      const n = this.buttons.length;
      const prev = key === 'ArrowUp' || (key === 'Tab' && e.shiftKey);
      if (prev || key === 'ArrowDown' || key === 'Tab') {
        do {
          this.selected = (this.selected + (prev ? -1 : 1) + n) % n;
        } while (this.buttons[this.selected]?.disabled);
      } else if (key === 'Enter' || key === ' ') {
        if (!e.repeat) {
          // Enter steps down the dimmer, wrapping back to full at zero.
          if (this.buttons[this.selected]?.id === 'roomLight')
            this.apply(this.selected, home(this.game.night).roomLight ? -1 : 10);
          else this.apply(this.selected);
        }
      } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
        const b = this.buttons[this.selected];
        if (b?.value && (!e.repeat || b.id === 'look' || b.id === 'fov' || b.id === 'roomLight'))
          this.apply(this.selected, key === 'ArrowLeft' ? -1 : 1);
      }
    }
    return true;
  }

  private pointer = (e: PointerEvent) => {
    if (!this.screen) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === 'lostpointercapture' && this.contact === undefined) return;
    if (!e.isPrimary || (this.contact !== undefined && this.contact !== e.pointerId)) return;
    const rect = this.stage.getBoundingClientRect();
    const x = e.clientX - rect.left,
      y = e.clientY - rect.top;
    const at = this.buttons.findIndex(
      (b) => !b.disabled && x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h,
    );
    this.stage.style.cursor = at < 0 ? 'default' : 'pointer';
    if (at >= 0) this.selected = at;
    if (e.type === 'pointerdown' && e.button === 0) {
      this.stage.setPointerCapture(e.pointerId);
      this.contact = e.pointerId;
      this.pressed = at;
      const b = this.buttons[at];
      this.draggingLight = b?.id === 'roomLight' && x < b.x + b.w - menuFieldWidth(b.w);
    }
    if (this.contact !== e.pointerId) return;
    if (this.draggingLight) {
      this.selected = this.pressed;
      const b = this.buttons[this.pressed]!;
      const track = lightTrack(b);
      if (e.type !== 'pointercancel' && e.type !== 'lostpointercapture') {
        home(this.game.night).roomLight = Math.round(clamp((x - track.x) / track.w) * 10) * 10;
      }
      if (e.type !== 'pointerdown' && e.type !== 'pointermove') {
        this.draggingLight = false;
        this.contact = undefined;
        this.pressed = -1;
        this.game.persistSave();
        this.game.markDirty();
      }
    } else if (e.type !== 'pointermove' && e.type !== 'pointerdown') {
      const button = this.buttons[at];
      const activate = e.type === 'pointerup' && at === this.pressed && button;
      this.contact = undefined;
      this.pressed = -1;
      if (activate) {
        const field = menuFieldWidth(button.w);
        const dx = x - (button.x + button.w - field);
        const cycle = button.id === 'quality' || button.id === 'antialias' || button.id === 'blinds';
        this.apply(at, dx < field / 2 && (!cycle || dx >= 0) ? -1 : 1);
      }
    }
  };
  attach() {
    const events = [
      'pointerdown',
      'pointermove',
      'pointerup',
      'pointercancel',
      'lostpointercapture',
    ] as const;
    for (const type of events) this.stage.addEventListener(type, this.pointer, true);
    return () => {
      for (const type of events) this.stage.removeEventListener(type, this.pointer, true);
    };
  }

  frame(m: GridMetrics, touch: boolean, spatial: boolean, now: number): HudFrame | undefined {
    if (!this.screen) return;
    const title = this.screen === 'title';
    const { viewportW: w, viewportH: h, dpr, pixelW, pixelH } = m;
    const g = this.game,
      theme = g.activeTheme;
    const items = menuItems(g, this.display, title, this.fromTitle, touch);
    if (this.selected < 0) this.selected = items.length - 1;
    const art = title && !spatial;
    const tick = art && !g.crtSettings.reducedMotion ? Math.floor(now / 100) : 0;
    const stamp = JSON.stringify([
      this.screen,
      items,
      this.selected,
      this.pressed,
      theme.id,
      touch,
      w,
      h,
      dpr,
      art,
      tick,
      this.display.message,
      document.fonts?.status,
    ]);
    const pixels = this.pixels;
    if (this.stamp === stamp) return { pixels, changed: false };
    this.stamp = stamp;
    if (pixels.width !== pixelW || pixels.height !== pixelH) {
      pixels.width = pixelW;
      pixels.height = pixelH;
    }
    const c = pixels.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    if (art) {
      const image = (this.fallback ??= createApartment(g.night))(tick * 100);
      const scale = Math.max(w / image.width, h / image.height);
      c.imageSmoothingEnabled = false;
      c.drawImage(
        image,
        (w - image.width * scale) * 0.61,
        (h - image.height * scale) / 2,
        image.width * scale,
        image.height * scale,
      );
    }
    const layout = menuLayout(w, h, items);
    this.buttons = layout.buttons;
    const detail = title
      ? clock(g.night) + '    /    ' + g.mission.codeName
      : this.fromTitle
        ? '4B   /   SYSTEM'
        : !touch
          ? 'RIGHT CLICK / F10   BACK'
          : '4B   /   PAUSED';
    drawMenu(c, w, h, layout, theme, this.selected, this.pressed, touch, detail, this.display.message);
    return { pixels, changed: true };
  }
}

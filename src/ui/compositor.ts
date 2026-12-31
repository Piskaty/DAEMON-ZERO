import { Walk } from '../world/walk';
import { discardPreparation } from '../world/prepare';
import { tubeSize } from '../world/space';
import { NightCanvas } from './nightCanvas';
import { sharedTsEngine } from '../langs/tsEngine';
import { GameEngine } from '../game/store';
import { RendererManager } from '../render/manager';
import type { WebGL2Renderer } from '../render/webgl2';
import { AmbientVoidField } from '../tui/ambient';
import { FrameDamageTracker } from '../tui/damage';
import { AsciiFramebuffer, ATTR_BOLD } from '../tui/framebuffer';
import { clientToCell, computeGridMetrics, gridAtScale, type CellRect, type GridMetrics } from '../tui/grid';
import { HitTestRegistry } from '../tui/hitTest';
import { BG, FG } from '../tui/palette';
import { syncFavicon } from '../tui/favicon';
import { TransitionController, type TransitionKind } from '../tui/transitions';
import { VisualFxController } from '../tui/visualFx';
import { lofiMusic } from '../audio/lofiEngine';
import { terminalSounds } from '../audio/terminalSounds';
import { StoryDialogue } from '../audio/storyDialogue';
import { renderContextPane } from './contextPane';
import { renderEditorPane } from './editorPane';
import { renderExplorerPane } from './explorerPane';
import { InputRouter } from './inputRouter';
import { GameDisplay } from './display';
import { GameMenu } from './gameMenu';
import { TouchController } from './touch';
import { dockHeight } from './touchLayout';
import { renderActiveModal } from './modals';
import { renderShellPane } from './shellPane';
import { renderStatusRail } from './statusRail';
import { renderTopBar } from './topBar';
import { computeWorkspaceLayout } from './workspaceLayout';

// Both textures show the same 95 × 30 cells on the curved glass.
const tubeMetrics = gridAtScale(tubeSize.width * 1000, tubeSize.height * 1000, 4);
const ecoTubeMetrics = gridAtScale(tubeSize.width * 1000, tubeSize.height * 1000, 2);

export class TuiCompositor {
  readonly game: GameEngine;
  private readonly stageEl: HTMLElement;
  private readonly imeInput: HTMLTextAreaElement;

  private metrics: GridMetrics;
  private fb: AsciiFramebuffer;
  private readonly tube = new AsciiFramebuffer(tubeMetrics.cols, tubeMetrics.rows);
  private onTube = false;
  private readonly tubeDamage = new FrameDamageTracker();
  private readonly damage = new FrameDamageTracker();
  private readonly hits = new HitTestRegistry();
  private readonly renderer = new RendererManager();
  private readonly transitions = new TransitionController();
  private readonly ambient = new AmbientVoidField();
  private readonly fx = new VisualFxController();
  private readonly input: InputRouter;
  private readonly touch: TouchController;
  private readonly display: GameDisplay;
  private readonly menu: GameMenu;
  private readonly narration = new StoryDialogue();
  private readonly skipTitle: boolean;
  private detachMenu?: () => void;
  private readonly scenes: NightCanvas;
  private readonly world: Walk;
  private showingWorld = false;
  private dock = 0;
  private readonly inertHits = new HitTestRegistry();
  private lastSceneMs = 0;

  private rafId = 0;
  private resizeObserver: ResizeObserver | null = null;
  private detachInput: (() => void) | null = null;
  private detachPointer: (() => void) | null = null;

  private dirty = true;
  private lastTickMs = 0;
  private lastBlinkMs = 0;
  private cursorVisible = true;
  private fps = 60;
  private fpsFrames = 0;
  private fpsWindowStart = 0;
  private lastAmbientTickMs = 0;
  private isPointerDown = false;
  private disposed = false;
  private lastFrameError: { message: string; at: number } | null = null;
  private lastFrameErrorNoticeAt = 0;

  constructor(
    stageEl: HTMLElement,
    imeInput: HTMLTextAreaElement,
    opts?: { skipBoot?: boolean; persist?: boolean },
  ) {
    this.stageEl = stageEl;
    this.imeInput = imeInput;

    this.game = new GameEngine({ skipBoot: opts?.skipBoot, persist: opts?.persist });

    const rect = stageEl.getBoundingClientRect();
    const w = Math.max(320, rect.width || window.innerWidth);
    const h = Math.max(240, rect.height || window.innerHeight);
    this.metrics = computeGridMetrics(w, h, window.devicePixelRatio || 1);
    this.fb = new AsciiFramebuffer(this.metrics.cols, this.metrics.rows);
    this.damage.invalidate();

    this.skipTitle = !!opts?.skipBoot;
    this.world = new Walk(this.game);
    this.display = new GameDisplay(stageEl, (reason) => {
      if (reason === 'fullscreen') return;
      if (!this.menu.screen && this.canPause()) this.menu.settings(true);
      else this.input.press('Escape');
    });
    this.menu = new GameMenu(this.game, this.display, stageEl, this.menuChanged);
    this.scenes = new NightCanvas(this.game.night);
    this.input = new InputRouter(this.game, this.imeInput, this.scenes, this.beforeKey);
    this.touch = new TouchController(
      stageEl, this.game, this.world, this.scenes, this.hits, this.input,
      () => this.metrics, () => this.handleResize(),
      () => { if (this.fx.hasActiveTitleCard(performance.now())) this.fx.dismissTitleCard(); },
      () => this.menu.settings(),
    );

    // Wire GameEngine visual hooks
    this.game.onDirty = () => {
      this.dirty = true;
    };
    this.game.onTransition = (kind: TransitionKind) => {
      const snap = this.fb.cloneSnapshot();
      this.transitions.setReducedMotion(this.game.crtSettings.reducedMotion);
      this.transitions.start(kind, snap, performance.now());
      this.dirty = true;
    };
    this.game.onGlitchSurge = (strength: number) => {
      this.renderer.terminal.triggerGlitchSurge(strength);
      this.dirty = true;
    };
    this.game.onThemeChanged = (theme) => {
      this.renderer.setTheme(theme);
      this.tubeDamage.invalidate();
      syncFavicon(theme);
      this.damage.invalidate();
      this.dirty = true;
      this.syncBodyDataset();
    };
    this.game.onBackendRequested = (mode) => {
      this.renderer.setMode(mode);
      this.tubeDamage.invalidate();
      this.damage.invalidate();
      this.dirty = true;
      this.syncBodyDataset();
    };
    this.game.onPacketPulse = (fromHost, toHost, kind) => {
      this.fx.emitPacketPulse(fromHost, toHost, kind, performance.now());
      this.dirty = true;
    };
    this.game.onActionFx = (kind, label) => {
      this.fx.triggerAction(kind, label, performance.now());
      this.dirty = true;
    };
    this.game.onTitleCard = (spec) => {
      this.fx.showTitleCard(spec);
      this.dirty = true;
    };
  }

  start(): void {
    document.addEventListener('visibilitychange', this.visibilityChanged);
    this.renderer.attach(this.stageEl, this.metrics, this.game.activeTheme, this.game.renderMode);

    if (this.renderer.gridGL) this.world.prepare();
    else discardPreparation();
    this.detachInput = this.input.attach();
    this.touch.attach();
    this.detachPointer = this.attachPointerListeners();
    this.display.attach();
    this.detachMenu = this.menu.attach();
    if (!this.skipTitle) {
      // The title replaces the auto-advancing boot in the browser. Preserve
      // any saved debrief or ending that already owns the game modal.
      if (this.game.modal === 'boot') this.game.modal = 'none';
      this.menu.start();
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.stageEl);

    // Rebuild crisp JetBrains Mono glyph atlas once bundled fonts finish loading
    if (document.fonts && document.fonts.ready) {
      void document.fonts.ready.then(() => {
        if (this.disposed) return;
        this.renderer.rebuildAtlas();
        this.tubeDamage.invalidate();
        this.damage.invalidate();
        this.dirty = true;
      }).catch(() => undefined);
    }

    // Expose read-only debug handle for headless verification
    (window as unknown as Record<string, unknown>).__DAEMON_ZERO__ = {
      game: this.game,
      getBackend: () => this.renderer.activeBackend,
      getMetrics: () => this.metrics,
      getStats: () => this.renderer.stats,
      getProfile: () => ({
        ...this.renderer.profiler?.sample,
        scale: this.world.gpu?.sceneScale,
        graphics: this.world.s.graphics,
        aa: this.world.s.antialias,
        width: this.metrics.pixelW,
        height: this.metrics.pixelH,
      }),
    };

    this.syncBodyDataset();
    syncFavicon(this.game.activeTheme);
    this.lastTickMs = performance.now();
    this.fpsWindowStart = this.lastTickMs;
    this.dirty = true;
    // Give module workers and font loads a turn before the first atlas
    // and editor upload. Use the same presentation clock as later frames.
    this.rafId = requestAnimationFrame(this.loop);
    void sharedTsEngine.preload().then(() => { this.dirty = true; }).catch(() => {
      if (this.disposed) return;
      this.game.appendShellLine({ text: 'TypeScript compiler unavailable. Run ts-check to retry.', tone: 'yellow' });
      this.dirty = true;
    });
  }

  private get captureWanted() {
    return !this.menu.screen && !this.touch.enabled && this.world.canCapture && this.world.s.capture;
  }

  private capture() {
    // Esc can close a menu without granting user activation. Leave the click
    // prompt available instead of treating that as a permission refusal.
    if (this.captureWanted && navigator.userActivation?.isActive !== false)
      this.display.capture(this.renderer.getCanvas());
  }

  private visibilityChanged = () => {
    if (document.hidden) terminalSounds.dialogue.stop();
  };

  private menuChanged = () => {
    this.world.blur();
    this.touch.suspend();
    this.isPointerDown = false;
    this.hits.clear();
    this.input.suspended = !!this.menu.screen;
    this.lastTickMs = performance.now();
    this.dirty = true;
    if (this.menu.screen) {
      terminalSounds.dialogue.stop();
      this.display.release();
      this.stageEl.style.cursor = 'default';
      this.input.hideIme();
    } else {
      this.world.gesture();
      this.scenes.gesture();
      lofiMusic.unlockFromGesture();
      if (!this.touch.enabled) this.input.focusIme();
      this.stageEl.style.cursor = this.world.active ? 'none' : '';
      this.display.denied = false;
      this.capture();
    }
    this.syncBodyDataset();
  };

  private canPause() {
    const g = this.game;
    if (this.world.active) return !this.world.escapeInUse;
    if (g.modal !== 'none' || g.exMode) return false;
    if (this.scenes.active) return g.night.view === 'room' && !this.scenes.ui.escapeInUse;
    const b = g.activePane === 'editor' && g.activeBuffer;
    return !b || (!b.showCompletions && !(g.vimMode && b.vimMode === 'insert'));
  }

  private beforeKey = (event: KeyboardEvent): boolean => {
    const { key, repeat } = event;
    // These are game commands. Never dispatch a physical Escape to the browser.
    const back = key === 'F10' || (event.ctrlKey && key === '[');
    if (back && !event.shiftKey && !event.altKey && !event.metaKey && !event.isComposing) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!repeat) this.input.press('Escape');
      return true;
    }
    if (event.altKey && key === 'Enter') {
      event.preventDefault();
      if (!repeat) void this.display.toggleFull();
      return true;
    }
    if (key === 'Escape' && event.isTrusted && !event.isComposing &&
        (this.display.full || this.display.locked || this.display.justExited)) {
      // Wait for a possible native exit even inside an interaction. Otherwise
      // one physical key can dismiss the detail AND open the pause screen.
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!repeat && !this.display.justExited) this.display.gameEscape();
      return true;
    }
    if (this.menu.key(event)) return true;
    if (event.isComposing) return false;
    if ((key === 'Escape' && this.canPause()) || key === 'Pause' || (key === 'F1' && this.world.active)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!repeat) this.menu.settings();
      return true;
    }
    if (key.toLowerCase() === 'p' && this.world.canCapture && !event.ctrlKey && !event.altKey && !event.metaKey) {
      event.preventDefault();
      if (!repeat) {
        const s = this.world.s;
        s.capture = !s.capture || this.display.denied;
        this.display.denied = false;
        if (s.capture) this.capture();
        else this.display.release();
        this.game.persistSave();
      }
      return true;
    }
    // Escape alone need not grant activation. The first movement gesture
    // after resuming can complete the capture without losing the key press.
    if (!repeat && !event.ctrlKey && !event.metaKey && !event.altKey &&
        /^(w|a|s|d|ArrowLeft|ArrowRight|ArrowUp|ArrowDown)$/i.test(key)) this.capture();
    // A view change may happen later in this very key event. Retain the
    // activation for returning to the room from F3 or closing a detail.
    if (!repeat && !this.world.canCapture && ['F3','Escape','Enter','1','2'].includes(key))
      queueMicrotask(() => { if (!this.disposed) this.capture(); });

    if (this.world.key(event)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      // Walk polls held keys every frame and consumes OS repeats without acting on them.
      if (!repeat) this.dirty = true;
      return true;
    }
    // A shortcut can arrive before the first animation frame of a new scene.
    if (!this.world.active && this.dirty && this.scenes.active) this.compose(performance.now());
    if (this.fx.hasActiveTitleCard(performance.now())) {
      this.fx.dismissTitleCard();
      this.dirty = true;
    }
    return false;
  };

  private handleResize(): void {
    const rect = this.stageEl.getBoundingClientRect();
    const w = rect.width || window.innerWidth;
    const h = rect.height || window.innerHeight;
    this.dock = this.touch.enabled ? dockHeight(h, this.game.modal) : 0;
    const next = computeGridMetrics(w, h, window.devicePixelRatio || 1, this.dock);
    if (
      next.cols === this.metrics.cols &&
      next.rows === this.metrics.rows &&
      next.cellH === this.metrics.cellH &&
      next.offsetY === this.metrics.offsetY &&
      next.pixelW === this.metrics.pixelW &&
      next.pixelH === this.metrics.pixelH
    ) {
      return;
    }
    this.world.resize(this.metrics.pixelW * this.metrics.pixelH, next.pixelW * next.pixelH);
    this.metrics = next;
    if (this.touch.enabled && this.game.activeBuffer) this.game.activeBuffer.cursorNeedsReveal = true;
    this.fb.resize(next.cols, next.rows);
    this.damage.invalidate();
    this.renderer.resize(next);
    this.dirty = true;
  }

  private attachPointerListeners(): () => void {
    let activeDrag: ReturnType<HitTestRegistry['hitAt']> = null;

    const getCell = (ev: MouseEvent | WheelEvent) => {
      const rect = this.stageEl.getBoundingClientRect();
      return clientToCell(this.metrics, ev.clientX - rect.left, ev.clientY - rect.top);
    };

    // Capture before the canvas menu consumes pointerdown. Use the same
    // path for a held mouse, a terminal popup and a keyboard-only player.
    const onBack = (e: PointerEvent) => {
      if (this.touch.enabled || e.pointerType !== 'mouse' || e.button !== 2 || e.shiftKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.input.press('Escape');
    };
    const onContextMenu = (e: MouseEvent) => {
      if (!this.touch.enabled && !e.shiftKey) e.preventDefault();
    };

    const onMouseDown = (e: MouseEvent) => {
      if (this.touch.enabled || this.menu.screen || e.button !== 0) return;
      if (this.captureWanted && !this.display.locked && !this.display.denied) {
        e.preventDefault();
        this.capture();
        return;
      }
      this.isPointerDown = true;
      lofiMusic.unlockFromGesture();
      this.scenes.gesture();
      if (this.fx.hasActiveTitleCard(performance.now())) {
        this.fx.dismissTitleCard();
      }
      // Keep native text input focused after a canvas click.
      e.preventDefault();
      this.input.focusIme();
      if (this.world.down(e)) return;
      const { col, row } = getCell(e);
      this.ambient.triggerRipple(col, row, performance.now());
      if (this.dirty && (this.scenes.active || this.fb.scene)) this.compose(performance.now());
      const hit = this.hits.hitAt(col, row);
      activeDrag = hit?.onDrag ? hit : null;
      hit?.onClick?.(col, row, e.shiftKey);
      this.capture();
      this.dirty = true;
    };

    const onMouseMove = (e: MouseEvent) => {
      if (this.touch.enabled || this.menu.screen) return;
      if (this.world.move(e)) return;
      const { col, row } = getCell(e);
      if (this.isPointerDown && activeDrag?.onDrag) {
        activeDrag.onDrag(col, row);
        this.dirty = true;
        return;
      }
      const { changed, cursor } = this.hits.updateHover(col, row);
      this.stageEl.style.cursor = cursor;
      if (changed) {
        this.dirty = true;
      }
    };

    const onMouseUp = () => {
      if (this.touch.enabled || this.menu.screen) return;
      this.world.release();
      this.isPointerDown = false;
      activeDrag = null;
    };

    const onWheel = (e: WheelEvent) => {
      if (this.menu.screen || this.world.active) return;
      e.preventDefault();
      const { col, row } = getCell(e);
      const hit = this.hits.hitWheelAt(col, row);
      if (hit?.onWheel) {
        hit.onWheel(e.deltaY, col, row, e.deltaX, e.shiftKey);
        this.dirty = true;
      }
    };

    this.stageEl.addEventListener('pointerdown', onBack, true);
    this.stageEl.addEventListener('contextmenu', onContextMenu);
    this.stageEl.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    this.stageEl.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      this.stageEl.removeEventListener('pointerdown', onBack, true);
      this.stageEl.removeEventListener('contextmenu', onContextMenu);
      this.stageEl.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      this.stageEl.removeEventListener('wheel', onWheel);
    };
  }

  private syncBodyDataset(): void {
    const ds = document.body.dataset;
    const scene = this.game.night.resolution
      ? 'resolution'
      : this.game.night.show
        ? this.game.night.view
        : 'desk';
    if (ds.scene !== scene) {
      ds.scene = scene;
      if (!this.touch.enabled && !this.menu.screen) this.input.focusIme();
    }
    const state = this.menu.screen ?? (
      this.game.modal === 'boot'
        ? 'boot'
        : this.game.modal === 'burned'
          ? 'gameover'
          : this.game.modal !== 'none'
            ? 'modal'
            : 'playing');
    if (ds.state !== state) ds.state = state;
    if (ds.mission !== this.game.mission.id) ds.mission = this.game.mission.id;
    if (ds.pane !== this.game.activePane) ds.pane = this.game.activePane;
    if (ds.modal !== this.game.modal) ds.modal = this.game.modal;
    if (ds.backend !== this.renderer.activeBackend) ds.backend = this.renderer.activeBackend;
    if (ds.theme !== this.game.activeTheme.id) ds.theme = this.game.activeTheme.id;
    const trace = String(Math.round(this.game.defense.trace));
    if (ds.trace !== trace) ds.trace = trace;
  }

  private compose(nowMs: number, monitor = false, fb = this.fb): void {
    const touch = this.touch.enabled && fb !== this.tube;
    fb.clear(BG.VOID, FG.BODY);
    const hits = monitor ? this.inertHits : this.hits;
    hits.clear();
    if (!monitor && this.scenes.active) {
      this.scenes.render(fb, hits, nowMs, this.cursorVisible);
      this.lastSceneMs = nowMs;
      return;
    }

    const layout = computeWorkspaceLayout(
      fb.cols,
      fb.rows,
      this.game.layout,
      this.game.explorerVisible,
      touch ? this.game.activePane : undefined,
    );

    if (this.game.modal === 'boot') {
      renderActiveModal(fb, hits, this.game, this.cursorVisible);
    } else {
      if (touch) {
        const n = this.game.night;
        const status = n.clockLabel + '   TRACE ' + Math.round(this.game.defense.trace) + '% ';
        if (layout.topBar.h) {
          fb.drawText(1, 0, this.game.mission.codeName, FG.BRIGHT, BG.VOID, ATTR_BOLD, fb.cols - status.length - 2);
          fb.drawText(fb.cols - status.length, 0, status, FG.CYAN, BG.VOID, ATTR_BOLD);
        }
      } else renderTopBar(
        fb,
        hits,
        layout.topBar,
        this.game,
        this.fps,
        this.renderer.activeBackend,
        nowMs,
      );

      if (layout.explorer) {
        renderExplorerPane(fb, hits, layout.explorer, this.game, nowMs, this.fx.getActivePulses(nowMs));
      }
      if (layout.editor) {
        renderEditorPane(fb, hits, layout.editor, this.game, this.cursorVisible);
      }
      if (!touch || this.game.activePane === 'shell') {
        renderShellPane(fb, hits, layout.shell, this.game, this.cursorVisible);
      }
      if (layout.context) {
        renderContextPane(fb, hits, layout.context, this.game, nowMs);
      }

      if (layout.statusRail.h || this.game.exMode) {
        renderStatusRail(fb, layout.statusRail, this.game, this.cursorVisible, touch);
      }
    }

    // Subtle music-style-matched ambient backdrop in unoccupied void/well cells
    const reduced = this.game.crtSettings.reducedMotion;
    this.ambient.setReducedMotion(reduced);
    this.ambient.setEnabled(this.game.ambientEnabled);
    this.fx.setReducedMotion(reduced);

    const glitchPulse = this.game.defense.trace >= 75 ? 0.6 : 0;
    const beatPulse = lofiMusic.getBeatPulse(nowMs);
    this.ambient.render(
      fb,
      nowMs,
      glitchPulse,
      this.game.save.music.style,
      beatPulse,
      this.game.modal === 'boot' ? [] : [layout.editor, layout.shell, layout.context].filter((r): r is CellRect => r !== null),
    );

    if (this.game.modal === 'none') {
      // Real-CRT phosphor afterglow decay on newly typed/updated Editor & Shell cells
      this.fx.applyPhosphorAfterglow(fb, layout.editor, layout.shell, nowMs);
      // Tactile border sweeps & floating ASCII action stamps
      this.fx.renderActionOverlays(fb, layout.editor, layout.shell, nowMs);
      // Non-blocking cinematic Act / Mission title card wipe
      if (!monitor) this.fx.renderTitleCard(fb, nowMs);
    }

    if (!monitor && this.game.modal !== 'none' && this.game.modal !== 'boot') {
      // Only the modal owns touch targets while it is open.
      if (this.touch.enabled) hits.clear();
      renderActiveModal(fb, hits, this.game, this.cursorVisible);
    }

    // Apply any active screen-space character transition
    if (!monitor && this.transitions.apply(fb, nowMs)) {
      this.dirty = true;
    }
  }

  private renderMonitor(grid: WebGL2Renderer, nowMs: number, onTube: boolean) {
    const gpu = this.world.gpu!;
    const display = onTube ? gpu.terminal : gpu.focusedTerminal;
    const eco = this.world.s.graphics === 'eco' || gpu.maxSceneSize < tubeMetrics.pixelW;
    const metrics = onTube ? (eco ? ecoTubeMetrics : tubeMetrics) : this.metrics;
    const fb = onTube ? this.tube : this.fb;
    // Pane renderers clamp scroll positions to their layout. The glass must
    // never move the player's editor or scrollback on a smaller device.
    const { activeBuffer, shellScrollOffset, explorerScroll, contextScroll } = this.game;
    const scrollX = activeBuffer?.scrollX, scrollY = activeBuffer?.scrollY;
    const reveal = activeBuffer?.cursorNeedsReveal;
    this.compose(nowMs, true, fb);
    if (onTube) {
      this.game.shellScrollOffset = shellScrollOffset;
      this.game.explorerScroll = explorerScroll;
      this.game.contextScroll = contextScroll;
      if (activeBuffer) {
        activeBuffer.scrollX = scrollX!;
        activeBuffer.scrollY = scrollY!;
        activeBuffer.cursorNeedsReveal = reveal!;
      }
    }
    const tracker = onTube ? this.tubeDamage : this.damage;
    // bind() replaces the texture storage on resize, even when the cells are identical.
    if (display.w !== metrics.pixelW || display.h !== metrics.pixelH) tracker.invalidate();
    const dmg = tracker.diff(fb);
    if (!dmg.full && !dmg.changedCells) return;
    this.renderer.profiler?.phase('tui');
    display.bind(metrics.pixelW, metrics.pixelH);
    grid.render(fb, dmg, display.fb, metrics);
    display.finish();
  }

  private loop = (nowMs: number): void => {
    if (this.disposed) return;
    const profiler = this.renderer.profiler;
    try {
      profiler?.beginFrame(this.world.stats);
      this.frame(nowMs);
    } catch (error) {
      this.reportFrameError(error, nowMs);
    } finally {
      profiler?.endFrame();
      // Always keep the loop alive: one bad frame must not freeze the game.
      if (!this.disposed) this.rafId = requestAnimationFrame(this.loop);
    }
  };

  private frame(nowMs: number): void {
    const delta = Math.max(0, nowMs - this.lastTickMs);
    const dtMs = document.hidden ? 0 : Math.min(50, delta);
    this.lastTickMs = nowMs;

    // Step game simulation (boot timer, live packet bus, active defense sweeps)
    if (!this.menu.screen) this.game.tick(dtMs);
    if (this.touch.enabled && this.dock !== dockHeight(this.metrics.viewportH, this.game.modal)) {
      this.handleResize();
    }
    const grid = this.renderer.gridGL;
    const screen = this.menu.screen;
    const inWorld = this.world.update(grid?.context ?? null, delta, screen, this.renderer.profiler);
    if (!screen && !document.hidden) this.narration.sync(this.game.night);
    if (!this.captureWanted) this.display.release();
    this.world.mouseLook = this.display.locked ? 'locked'
      : this.captureWanted && !this.display.denied ? 'pending' : 'drag';
    // Keep the last boot frame during a direct restore. Showing the
    // illustrated fallback for 200 ms would also expose its input targets.
    if (grid && this.world.loading && !screen) return;
    const enteringRoom = inWorld && !this.showingWorld;
    const onTube = inWorld && !this.world.focusing;
    if (inWorld !== this.showingWorld || onTube !== this.onTube) {
      this.showingWorld = inWorld;
      this.onTube = onTube;
      if (!screen) this.stageEl.style.cursor = inWorld ? 'none' : '';
      this.hits.clear();
      this.damage.invalidate();
      this.dirty = true;
    }
    this.scenes.spatial = !!this.world.gpu;
    this.scenes.sync();
    if (!inWorld && this.scenes.needsAnimation && nowMs - this.lastSceneMs >= 50) this.dirty = true;

    // Blinking cursor timer (~530ms)
    if (nowMs - this.lastBlinkMs >= 530) {
      this.lastBlinkMs = nowMs;
      this.cursorVisible = !this.cursorVisible;
      this.dirty = true;
    }

    // Keep animations (transitions, packet pulses, phosphor afterglow, live EQ, ambient field) crisp
    const hasFxAnim = !this.scenes.active && this.fx.hasActiveAnimations(nowMs);
    const ambientInterval = inWorld && onTube ? 350 : 95;
    const ambientTickNeeded =
      !this.game.crtSettings.reducedMotion &&
      (lofiMusic.isPlaying() || this.game.ambientEnabled || this.game.modal === 'none') &&
      nowMs - this.lastAmbientTickMs >= ambientInterval;

    if (
      (!this.scenes.active && this.transitions.isActive()) ||
      (!this.scenes.active && this.ambient.hasActiveRipples(nowMs)) ||
      this.game.modal === 'boot' ||
      (hasFxAnim && nowMs - this.lastAmbientTickMs >= 32) ||
      (this.game.modal === 'music' && nowMs - this.lastAmbientTickMs >= 55) ||
      (!this.scenes.active && ambientTickNeeded) ||
      (this.game.defense.trace >= 75 && nowMs - this.lastAmbientTickMs >= 160)
    ) {
      this.lastAmbientTickMs = nowMs;
      this.dirty = true;
    }

    // Update FPS gauge every 500ms
    this.fpsFrames++;
    if (nowMs - this.fpsWindowStart >= 500) {
      const elapsed = nowMs - this.fpsWindowStart;
      this.fps = Math.min(999, Math.round((this.fpsFrames * 1000) / Math.max(1, elapsed)));
      this.fpsFrames = 0;
      this.fpsWindowStart = nowMs;
    }

    const menu = this.menu.frame(this.metrics, this.touch.enabled, inWorld, nowMs);
    // A paused frame can be reused until a setting, layout or backend changes.
    if (screen === 'settings' && !menu?.changed && !this.dirty) return;
    if (inWorld && grid?.context) {
      if (this.dirty) {
        this.dirty = false;
        // Refresh the glass once before the reverse sweep reveals it.
        if (onTube || enteringRoom) this.renderMonitor(grid, nowMs, true);
        if (!onTube) this.renderMonitor(grid, nowMs, false);
        this.syncBodyDataset();
      }
      this.renderer.profiler?.phase('world');
      if (menu) this.world.renderMenu(menu);
      else this.world.render(this.touch.draw);
      return;
    }
    const hud = menu ?? this.touch.draw();
    if (this.dirty || hud?.changed) {
      this.dirty = false;
      this.compose(nowMs);
      const dmg = this.damage.diff(this.fb);
      this.renderer.render(this.fb, dmg, this.game.crtSettings, nowMs, this.game.defense.trace / 100, hud);
      this.syncBodyDataset();
    }
  }

  /**
   * Surfaces a frame exception without killing the animation loop.
   * The banner is drawn directly into the framebuffer so it is visible even
   * when `compose()` itself is what failed.
   */
  private reportFrameError(error: unknown, nowMs: number): void {
    // A monitor diff may already have advanced past an interrupted draw.
    this.tubeDamage.invalidate();
    this.damage.invalidate();
    const message = error instanceof Error ? error.message : String(error);
    const isNewError = this.lastFrameError?.message !== message;
    this.lastFrameError = { message, at: nowMs };

    // Throttle logging/shell spam when the same error fires every frame.
    if (isNewError || nowMs - this.lastFrameErrorNoticeAt >= 2000) {
      this.lastFrameErrorNoticeAt = nowMs;
      console.error('[DAEMON://ZERO] Unhandled frame error:', error);
      try {
        this.game.appendShellLine({
          text: `✗ internal error: ${message}`,
          tone: 'red',
          bold: true,
        });
        this.game.markDirty();
      } catch {
        // The game state itself is broken; the banner below still runs.
      }
    }

    try {
      this.drawFrameErrorBanner(nowMs);
    } catch (drawError) {
      console.error('[DAEMON://ZERO] Could not draw error banner:', drawError);
    }
  }

  private drawFrameErrorBanner(nowMs: number): void {
    const err = this.lastFrameError;
    if (!err) return;
    const row = Math.max(0, this.fb.rows - 1);
    const label = ` INTERNAL ERROR: ${err.message} `.replace(/[\r\n]+/g, ' ');
    this.fb.fillRect(0, row, this.fb.cols, 1, BG.SELECTION, FG.RED);
    this.fb.drawText(0, row, label, FG.BRIGHT, BG.SELECTION, ATTR_BOLD, this.fb.cols);

    this.damage.invalidate();
    const dmg = this.damage.diff(this.fb);
    this.renderer.render(this.fb, dmg, this.game.crtSettings, nowMs, this.game.defense.trace / 100);
  }

  dispose(): void {
    document.removeEventListener('visibilitychange', this.visibilityChanged);
    terminalSounds.dialogue.stop();
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.detachMenu?.();
    this.display.dispose();
    this.touch.dispose();
    this.world.dispose();
    this.scenes.dispose();
    this.detachInput?.();
    this.detachPointer?.();
    lofiMusic.setSilence(false);
    this.renderer.dispose();
  }
}

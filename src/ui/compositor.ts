import { sharedTsEngine } from '../langs/tsEngine';
import { GameEngine } from '../game/store';
import { CrtOverlayRenderer } from '../render/crt';
import { RendererManager } from '../render/manager';
import { AmbientVoidField } from '../tui/ambient';
import { FrameDamageTracker } from '../tui/damage';
import { AsciiFramebuffer, ATTR_BOLD } from '../tui/framebuffer';
import { clientToCell, computeGridMetrics, type CellRect, type GridMetrics } from '../tui/grid';
import { HitTestRegistry } from '../tui/hitTest';
import { BG, FG } from '../tui/palette';
import { syncFavicon } from '../tui/favicon';
import { TransitionController, type TransitionKind } from '../tui/transitions';
import { VisualFxController } from '../tui/visualFx';
import { lofiMusic } from '../audio/lofiEngine';
import { renderContextPane } from './contextPane';
import { renderEditorPane } from './editorPane';
import { renderExplorerPane } from './explorerPane';
import { InputRouter } from './inputRouter';
import { renderActiveModal } from './modals';
import { renderShellPane } from './shellPane';
import { renderStatusRail } from './statusRail';
import { renderTopBar } from './topBar';
import { computeWorkspaceLayout } from './workspaceLayout';

export class TuiCompositor {
  readonly game: GameEngine;
  private readonly stageEl: HTMLElement;
  private readonly crtCanvas: HTMLCanvasElement;
  private readonly imeInput: HTMLTextAreaElement;

  private metrics: GridMetrics;
  private fb: AsciiFramebuffer;
  private readonly damage = new FrameDamageTracker();
  private readonly hits = new HitTestRegistry();
  private readonly renderer = new RendererManager();
  private readonly crt = new CrtOverlayRenderer();
  private readonly transitions = new TransitionController();
  private readonly ambient = new AmbientVoidField();
  private readonly fx = new VisualFxController();
  private readonly input: InputRouter;
  private detachTitleDismiss: (() => void) | null = null;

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
    crtCanvas: HTMLCanvasElement,
    imeInput: HTMLTextAreaElement,
    opts?: { skipBoot?: boolean },
  ) {
    this.stageEl = stageEl;
    this.crtCanvas = crtCanvas;
    this.imeInput = imeInput;

    this.game = new GameEngine({ skipBoot: opts?.skipBoot });

    const rect = stageEl.getBoundingClientRect();
    const w = Math.max(320, rect.width || window.innerWidth);
    const h = Math.max(240, rect.height || window.innerHeight);
    this.metrics = computeGridMetrics(w, h, window.devicePixelRatio || 1);
    this.fb = new AsciiFramebuffer(this.metrics.cols, this.metrics.rows);
    this.damage.invalidate();

    this.input = new InputRouter(this.game, this.imeInput);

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
      this.crt.triggerGlitchSurge(strength);
      this.dirty = true;
    };
    this.game.onThemeChanged = (theme) => {
      this.renderer.setTheme(theme);
      syncFavicon(theme);
      this.damage.invalidate();
      this.dirty = true;
      this.syncBodyDataset();
    };
    this.game.onBackendRequested = (mode) => {
      this.renderer.setMode(mode);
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
    this.renderer.attach(this.stageEl, this.metrics, this.game.activeTheme, this.game.renderMode);
    this.crt.attach(this.crtCanvas);
    this.crt.resize(this.metrics.pixelW, this.metrics.pixelH);

    this.detachInput = this.input.attach();
    this.detachPointer = this.attachPointerListeners();
    const onKeyDismiss = () => {
      if (this.fx.hasActiveTitleCard(performance.now())) {
        this.fx.dismissTitleCard();
        this.dirty = true;
      }
    };
    window.addEventListener('keydown', onKeyDismiss, { capture: true });
    this.detachTitleDismiss = () => window.removeEventListener('keydown', onKeyDismiss, { capture: true });

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.stageEl);

    // Rebuild crisp JetBrains Mono glyph atlas once bundled fonts finish loading
    if (document.fonts && document.fonts.ready) {
      void document.fonts.ready.then(() => {
        if (this.disposed) return;
        this.renderer.rebuildAtlas();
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
    };

    this.syncBodyDataset();
    syncFavicon(this.game.activeTheme);
    this.lastTickMs = performance.now();
    this.fpsWindowStart = this.lastTickMs;
    this.dirty = true;
    this.loop(this.lastTickMs);
    void sharedTsEngine.preload().then(() => { this.dirty = true; }).catch(() => {
      if (this.disposed) return;
      this.game.appendShellLine({ text: 'TypeScript compiler unavailable. Run ts-check to retry.', tone: 'yellow' });
      this.dirty = true;
    });
  }

  private handleResize(): void {
    const rect = this.stageEl.getBoundingClientRect();
    const w = Math.max(320, rect.width || window.innerWidth);
    const h = Math.max(240, rect.height || window.innerHeight);
    const next = computeGridMetrics(w, h, window.devicePixelRatio || 1);
    if (
      next.cols === this.metrics.cols &&
      next.rows === this.metrics.rows &&
      next.pixelW === this.metrics.pixelW &&
      next.pixelH === this.metrics.pixelH
    ) {
      return;
    }
    this.metrics = next;
    this.fb.resize(next.cols, next.rows);
    this.damage.invalidate();
    this.renderer.resize(next);
    this.crt.resize(next.pixelW, next.pixelH);
    this.dirty = true;
  }

  private attachPointerListeners(): () => void {
    let activeDrag: ReturnType<HitTestRegistry['hitAt']> = null;

    const getCell = (ev: MouseEvent | WheelEvent) => {
      const rect = this.stageEl.getBoundingClientRect();
      return clientToCell(this.metrics, ev.clientX - rect.left, ev.clientY - rect.top);
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      this.isPointerDown = true;
      lofiMusic.unlockFromGesture();
      if (this.fx.hasActiveTitleCard(performance.now())) {
        this.fx.dismissTitleCard();
      }
      // Keep native text input focused after a canvas click.
      e.preventDefault();
      this.input.focusIme();
      const { col, row } = getCell(e);
      this.ambient.triggerRipple(col, row, performance.now());
      const hit = this.hits.hitAt(col, row);
      activeDrag = hit?.onDrag ? hit : null;
      hit?.onClick?.(col, row, e.shiftKey);
      this.dirty = true;
    };

    const onMouseMove = (e: MouseEvent) => {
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
      this.isPointerDown = false;
      activeDrag = null;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { col, row } = getCell(e);
      const hit = this.hits.hitWheelAt(col, row);
      if (hit?.onWheel) {
        hit.onWheel(e.deltaY, col, row, e.deltaX, e.shiftKey);
        this.dirty = true;
      }
    };

    this.stageEl.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    this.stageEl.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      this.stageEl.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      this.stageEl.removeEventListener('wheel', onWheel);
    };
  }

  private syncBodyDataset(): void {
    const ds = document.body.dataset;
    ds.state =
      this.game.modal === 'boot'
        ? 'boot'
        : this.game.modal === 'burned'
          ? 'gameover'
          : this.game.modal !== 'none'
            ? 'modal'
            : 'playing';
    ds.mission = this.game.mission.id;
    ds.pane = this.game.activePane;
    ds.modal = this.game.modal;
    ds.backend = this.renderer.activeBackend;
    ds.theme = this.game.activeTheme.id;
    ds.trace = String(Math.round(this.game.defense.trace));
  }

  private compose(nowMs: number): void {
    const fb = this.fb;
    fb.clear(BG.VOID, FG.BODY);
    this.hits.clear();

    const layout = computeWorkspaceLayout(
      fb.cols,
      fb.rows,
      this.game.layout,
      this.game.explorerVisible,
    );

    if (this.game.modal === 'boot') {
      renderActiveModal(fb, this.hits, this.game, this.cursorVisible);
    } else {
      renderTopBar(
        fb,
        this.hits,
        layout.topBar,
        this.game,
        this.fps,
        this.renderer.activeBackend,
        nowMs,
      );

      if (layout.explorer) {
        renderExplorerPane(fb, this.hits, layout.explorer, this.game, nowMs, this.fx.getActivePulses(nowMs));
      }
      if (layout.editor) {
        renderEditorPane(fb, this.hits, layout.editor, this.game, this.cursorVisible);
      }
      renderShellPane(fb, this.hits, layout.shell, this.game, this.cursorVisible);
      if (layout.context) {
        renderContextPane(fb, this.hits, layout.context, this.game, nowMs);
      }

      renderStatusRail(fb, layout.statusRail, this.game, this.cursorVisible);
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
      this.fx.renderTitleCard(fb, nowMs);
    }

    if (this.game.modal !== 'none' && this.game.modal !== 'boot') {
      renderActiveModal(fb, this.hits, this.game, this.cursorVisible);
    }

    // Apply any active screen-space character transition
    if (this.transitions.apply(fb, nowMs)) {
      this.dirty = true;
    }
  }

  private loop = (nowMs: number): void => {
    if (this.disposed) return;
    try {
      this.frame(nowMs);
    } catch (error) {
      this.reportFrameError(error, nowMs);
    } finally {
      // Always keep the loop alive: one bad frame must not freeze the game.
      if (!this.disposed) this.rafId = requestAnimationFrame(this.loop);
    }
  };

  private frame(nowMs: number): void {
    const dtMs = Math.min(50, Math.max(0, nowMs - this.lastTickMs));
    this.lastTickMs = nowMs;

    // Step game simulation (boot timer, live packet bus, active defense sweeps)
    this.game.tick(dtMs);

    // Blinking cursor timer (~530ms)
    if (nowMs - this.lastBlinkMs >= 530) {
      this.lastBlinkMs = nowMs;
      this.cursorVisible = !this.cursorVisible;
      this.dirty = true;
    }

    // Keep animations (transitions, packet pulses, phosphor afterglow, live EQ, ambient field) crisp
    const hasFxAnim = this.fx.hasActiveAnimations(nowMs);
    const ambientTickNeeded =
      !this.game.crtSettings.reducedMotion &&
      (lofiMusic.isPlaying() || this.game.ambientEnabled || this.game.modal === 'none') &&
      nowMs - this.lastAmbientTickMs >= 95;

    if (
      this.transitions.isActive() ||
      this.ambient.hasActiveRipples(nowMs) ||
      this.game.modal === 'boot' ||
      (hasFxAnim && nowMs - this.lastAmbientTickMs >= 32) ||
      (this.game.modal === 'music' && nowMs - this.lastAmbientTickMs >= 55) ||
      ambientTickNeeded ||
      (this.game.defense.trace >= 75 && nowMs - this.lastAmbientTickMs >= 160)
    ) {
      this.lastAmbientTickMs = nowMs;
      this.dirty = true;
    }

    // Update FPS gauge every 500ms
    this.fpsFrames++;
    if (nowMs - this.fpsWindowStart >= 500) {
      const elapsed = nowMs - this.fpsWindowStart;
      this.fps = Math.min(60, Math.round((this.fpsFrames * 1000) / Math.max(1, elapsed)));
      this.fpsFrames = 0;
      this.fpsWindowStart = nowMs;
    }

    if (this.dirty) {
      this.dirty = false;
      this.compose(nowMs);
      const dmg = this.damage.diff(this.fb);
      if (dmg.full || dmg.changedCells > 0 || dmg.hasSwatches) {
        this.renderer.render(this.fb, dmg);
      }
      this.crt.render(
        this.game.crtSettings,
        this.game.activeTheme,
        nowMs,
        this.game.defense.trace / 100,
      );
      this.syncBodyDataset();
    }
  }

  /**
   * Surfaces a frame exception without killing the animation loop.
   * The banner is drawn directly into the framebuffer so it is visible even
   * when `compose()` itself is what failed.
   */
  private reportFrameError(error: unknown, nowMs: number): void {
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
    if (dmg.full || dmg.changedCells > 0 || dmg.hasSwatches) {
      this.renderer.render(this.fb, dmg);
    }
    this.crt.render(this.game.crtSettings, this.game.activeTheme, nowMs, this.game.defense.trace / 100);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.detachInput?.();
    this.detachPointer?.();
    this.detachTitleDismiss?.();
    this.renderer.dispose();
    this.crt.dispose();
  }
}

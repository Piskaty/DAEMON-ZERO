// Both permissions require a user gesture. Never try to recapture on a timer
// or merely because the tab regained focus. Browsers can consume Esc before
// the game sees a keydown, so watch the actual lock and fullscreen state.
type EscapeKeyboard = { lock(keys: string[]): Promise<void>; unlock(): void };
type ScreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type ScreenElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

export class GameDisplay {
  private doc: ScreenDocument;
  private target?: HTMLCanvasElement;
  private waiting = false;
  private held = false;
  private releasing = false;
  private wasFull = false;
  private keyboard?: EscapeKeyboard;
  private pendingEscape?: ReturnType<typeof setTimeout>;
  private escapeLocked = false;
  private exiting = false;
  private nativeExitAt = -Infinity;
  private gameKeyAt = -Infinity;
  denied = false;
  message = '';

  constructor(
    private stage: ScreenElement,
    private escape: (reason: 'pointer' | 'fullscreen') => void,
  ) {
    this.doc = stage.ownerDocument;
    this.wasFull = this.full;
  }

  get full() {
    return (this.doc.fullscreenElement ?? this.doc.webkitFullscreenElement) === this.stage;
  }
  get supportsFull() {
    return !!(this.doc.fullscreenEnabled ?? this.doc.webkitFullscreenEnabled);
  }
  get locked() {
    return !!this.target && this.doc.pointerLockElement === this.target;
  }

  attach() {
    this.doc.addEventListener('pointerlockchange', this.lockChange);
    this.doc.addEventListener('pointerlockerror', this.lockError);
    for (const prefix of ['', 'webkit']) {
      this.doc.addEventListener(prefix + 'fullscreenchange', this.fullChange);
      this.doc.addEventListener(prefix + 'fullscreenerror', this.fullError);
    }
  }

  private lockChange = () => {
    this.waiting = false;
    if (this.locked && this.releasing) {
      this.doc.exitPointerLock();
      return;
    }
    const escaped = this.held && !this.locked && !this.releasing;
    this.held = this.locked;
    this.releasing = false;
    if (this.held) this.denied = false;
    if (escaped) {
      // Pointer lock can drop either before or after a windowed keydown.
      this.nativeExitAt = performance.now();
      if (this.nativeExitAt - this.gameKeyAt >= 140) this.gameEscape(true);
    }
  };

  private lockError = () => {
    if (!this.waiting) return;
    this.waiting = false;
    this.denied = !this.releasing;
    this.releasing = false;
  };

  capture(canvas: HTMLCanvasElement | null) {
    if (!canvas || this.locked || this.waiting || this.denied) return;
    this.target = canvas;
    if (!canvas.requestPointerLock) {
      this.denied = true;
      return;
    }
    this.waiting = true;
    this.releasing = false;
    try {
      void canvas.requestPointerLock()?.catch(this.lockError);
    } catch {
      this.lockError();
    }
  }

  release() {
    if (this.releasing) return;
    this.releasing = this.waiting || this.locked;
    this.held = false;
    if (this.locked) this.doc.exitPointerLock();
  }

  // Some engines deliver a trailing keydown after both native exits.
  get justExited() {
    return performance.now() - this.nativeExitAt < 140;
  }

  // The keyboard, pointer lock and fullscreen listeners can all report one
  // physical Escape. If the browser owns the key, let its exit settle first.
  gameEscape(pointerLost = false) {
    if (!pointerLost) this.gameKeyAt = performance.now();
    if ((!this.wasFull && !this.full) || (this.escapeLocked && !pointerLost)) {
      clearTimeout(this.pendingEscape);
      this.pendingEscape = undefined;
      this.escape('pointer');
    } else if (this.pendingEscape === undefined) {
      this.pendingEscape = setTimeout(() => {
        this.pendingEscape = undefined;
        if (this.full) this.escape('pointer');
      }, 120);
    }
  }

  private releaseKeyboard() {
    clearTimeout(this.pendingEscape);
    this.pendingEscape = undefined;
    this.keyboard?.unlock?.();
    this.keyboard = undefined;
    this.escapeLocked = false;
  }

  private async lockEscape(keyboard: EscapeKeyboard) {
    try {
      await keyboard.lock(['Escape']);
      if (this.full && this.keyboard === keyboard) this.escapeLocked = true;
    } catch {
      // The browser may reserve Escape or the player may decline capture.
    }
  }

  private fullChange = () => {
    if (this.full === this.wasFull) return;
    const escaped = this.wasFull && !this.full && !this.exiting;
    this.wasFull = this.full;
    this.exiting = false;
    this.message = '';
    if (this.full) {
      // Only request Esc, only in user-requested fullscreen. A long press
      // still belongs to the browser. F10 works without this permission.
      const keyboard = (
        this.doc.defaultView?.navigator as (Navigator & { keyboard?: EscapeKeyboard }) | undefined
      )?.keyboard;
      if (keyboard?.lock) {
        this.keyboard = keyboard;
        void this.lockEscape(keyboard);
      }
    } else {
      this.releaseKeyboard();
      if (escaped) {
        // Some browsers deliver pointerlockchange *after* fullscreenchange.
        this.nativeExitAt = performance.now();
        this.release();
        this.escape('fullscreen');
      }
    }
  };
  private fullError = () => {
    this.exiting = false;
    this.message = 'Fullscreen blocked by browser';
  };

  async toggleFull() {
    this.message = '';
    try {
      if (this.full) {
        this.exiting = true;
        if (this.doc.exitFullscreen) await this.doc.exitFullscreen();
        else await this.doc.webkitExitFullscreen?.();
      } else if (!this.supportsFull) {
        this.message = 'Fullscreen unavailable in this browser';
      } else if (this.stage.requestFullscreen) await this.stage.requestFullscreen();
      else await this.stage.webkitRequestFullscreen?.();
    } catch {
      this.fullError();
    }
  }

  dispose() {
    this.releaseKeyboard();
    this.release();
    this.doc.removeEventListener('pointerlockchange', this.lockChange);
    this.doc.removeEventListener('pointerlockerror', this.lockError);
    for (const prefix of ['', 'webkit']) {
      this.doc.removeEventListener(prefix + 'fullscreenchange', this.fullChange);
      this.doc.removeEventListener(prefix + 'fullscreenerror', this.fullError);
    }
  }
}

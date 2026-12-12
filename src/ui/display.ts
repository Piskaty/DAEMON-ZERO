// Both permissions require a user gesture. Never try to recapture on a timer
// or merely because the tab regained focus. Browsers can consume Esc before
// the game sees a keydown, so watch the actual lock and fullscreen state.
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
  private exiting = false;
  denied = false;
  message = '';

  constructor(
    private stage: ScreenElement,
    private escape: () => void,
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
    if (escaped) this.escape();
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

  private fullChange = () => {
    const escaped = this.wasFull && !this.full && !this.exiting;
    this.wasFull = this.full;
    this.exiting = false;
    this.message = '';
    if (escaped) this.escape();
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
    this.release();
    this.doc.removeEventListener('pointerlockchange', this.lockChange);
    this.doc.removeEventListener('pointerlockerror', this.lockError);
    for (const prefix of ['', 'webkit']) {
      this.doc.removeEventListener(prefix + 'fullscreenchange', this.fullChange);
      this.doc.removeEventListener(prefix + 'fullscreenerror', this.fullError);
    }
  }
}

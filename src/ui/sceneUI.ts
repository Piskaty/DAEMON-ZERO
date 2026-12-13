import { CodeBuffer } from '../editor/codeBuffer';
import { AsciiFramebuffer, ATTR_BOLD, SCENE_BG } from '../tui/framebuffer';
import { MIN_SCENE_COLS, MIN_SCENE_ROWS } from '../tui/grid';
import { drawModalDimmer } from '../tui/widgets';
import { BG, FG } from '../tui/palette';
import type { HitTestRegistry } from '../tui/hitTest';
import type { NightShift } from '../game/night';
import { terminalSounds } from '../audio/terminalSounds';

type Box = { x: number; y: number; w: number; h: number };
type Control = Box & { id: string; run: (x?: number, y?: number) => void; key?: string; field?: Field };
type Field = {
  buf: CodeBuffer;
  limit: number;
  multiline: boolean;
  onSubmit?: () => void;
  change?: () => void;
};
type Button = {
  key?: string;
  fg?: number;
  primary?: boolean;
  active?: boolean;
  disabled?: boolean;
  width?: number;
  height?: number;
};
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));
export const pad = (v: number) => String(v).padStart(2, '0');

// Immediate-mode scene widgets. Layout, focus and hit tests all use terminal cells.
// A small viewport is a movable window onto the same layout, never a scaled bitmap.
export class SceneUI {
  touchMode = false;
  fb!: AsciiFramebuffer;
  private overscan?: AsciiFramebuffer;
  private art?: HTMLCanvasElement;
  private cropped?: HTMLCanvasElement;
  private target!: AsciiFramebuffer;
  private hits!: HitTestRegistry;
  private controls: Control[] = [];
  private wheels: (Box & { scroll: (dir: number) => void })[] = [];
  private offsetX = 0;
  private offsetY = 0;
  focus = '';
  private editing = '';
  private reveal = false;
  private escape?: () => void;
  time = 0;
  blink = true;
  constructor(readonly n: NightShift) {}
  get w() {
    return this.fb.cols;
  }
  get h() {
    return this.fb.rows;
  }
  get g() {
    return this.n.game;
  }
  get motion() {
    return !this.g.crtSettings.reducedMotion;
  }
  get field() {
    return this.controls.find((c) => c.id === this.editing)?.field;
  }
  get escapeInUse() {
    return !!this.field || !!this.escape;
  }
  get narrow() {
    return this.target.cols < this.w || this.target.rows < this.h;
  }
  reset() {
    this.offsetX = this.offsetY = 0;
    this.focus = this.editing = '';
    this.controls = [];
    this.reveal = false;
    this.escape = undefined;
  }
  begin(target: AsciiFramebuffer, hits: HitTestRegistry, time: number, blink: boolean) {
    this.target = target;
    this.hits = hits;
    this.time = this.motion ? time : 0;
    this.blink = !this.motion || blink;
    // Draw straight into the workstation framebuffer whenever the entire scene fits.
    if (target.cols >= MIN_SCENE_COLS && target.rows >= MIN_SCENE_ROWS) {
      this.fb = target;
    } else {
      this.fb = this.overscan ??= new AsciiFramebuffer(MIN_SCENE_COLS, MIN_SCENE_ROWS);
      this.fb.resize(Math.max(MIN_SCENE_COLS, target.cols), Math.max(MIN_SCENE_ROWS, target.rows));
    }
    this.controls = [];
    this.wheels = [];
    this.escape = undefined;
    this.pan(0, 0);
  }
  // Raster space is 4 × 8 pixels per cell. The glyph atlas remains full resolution.
  paint(
    x: number,
    y: number,
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
  ) {
    this.fb.fillRect(x, y, w, h, SCENE_BG);
    if (typeof document === 'undefined') return;
    const c = (this.art ??= document.createElement('canvas'));
    if (c.width !== this.w * 4 || c.height !== this.h * 8) {
      c.width = this.w * 4;
      c.height = this.h * 8;
    }
    const ctx = c.getContext('2d', { alpha: false })!;
    if (!this.fb.scene) {
      ctx.fillStyle = this.g.activeTheme.bg[BG.VOID];
      ctx.fillRect(0, 0, c.width, c.height);
      this.fb.scene = c;
    }
    ctx.save();
    ctx.translate(x * 4, y * 8);
    ctx.beginPath();
    ctx.rect(0, 0, w * 4, h * 8);
    ctx.clip();
    ctx.imageSmoothingEnabled = false;
    try {
      draw(ctx, w * 4, h * 8);
    } finally {
      ctx.restore();
    }
  }
  text(
    x: number,
    y: number,
    str: string,
    fg: number = FG.BODY,
    width = this.w - x,
    bg?: number,
    bold = false,
  ) {
    return this.fb.drawText(x, y, str, fg, bg, bold ? ATTR_BOLD : 0, width);
  }
  para(x: number, y: number, w: number, rows: number, str: string, fg: number = FG.BODY) {
    return this.fb.drawWrappedText(x, y, w, rows, str, fg);
  }
  box(
    x: number,
    y: number,
    w: number,
    h: number,
    title: string,
    fg: number = FG.ACCENT,
    edge: number = FG.BORDER,
    bg: number = BG.WELL,
  ) {
    this.fb.drawBox(x, y, w, h, edge, bg, 'single', title, fg);
  }
  hot(id: string) {
    return this.focus === id || this.hits.hoveredId === 'scene:' + id;
  }
  control(
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    run: Control['run'],
    key?: string,
    field?: Field,
  ) {
    this.controls.push({ id, x, y, w, h, run, key, field });
  }
  button(id: string, x: number, y: number, label: string, run: () => void, opts: Button = {}) {
    const w = opts.width ?? label.length + 2,
      h = opts.height ?? 1;
    const hot = this.hot(id) && !opts.disabled;
    const bg = opts.disabled
      ? BG.WELL
      : hot
        ? BG.BRIGHT
        : opts.primary
          ? BG.ACCENT
          : opts.active
            ? BG.SELECTION
            : BG.ELEVATED;
    const fg = opts.disabled ? FG.DIM : hot || opts.primary ? FG.INVERT_FG : (opts.fg ?? FG.BRIGHT);
    this.fb.fillRect(x, y, w, h, bg);
    this.fb.drawAlignedText(
      x,
      y + Math.floor(h / 2),
      w,
      label,
      'center',
      fg,
      bg,
      hot || opts.primary ? ATTR_BOLD : 0,
    );
    if (!opts.disabled) this.control(id, x, y, w, h, run, opts.key);
    return x + w + 1;
  }
  wheel(x: number, y: number, w: number, h: number, scroll: (dir: number) => void) {
    this.wheels.push({ x, y, w, h, scroll });
  }
  pager(id: string, x: number, y: number, page: number, count: number, set: (p: number) => void) {
    this.button(id + '-back', x, y, '◀', () => set(page - 1), { disabled: page === 0 });
    this.fb.drawAlignedText(x + 3, y, 9, `${page + 1}/${count}`, 'center', FG.MUTED);
    this.button(id + '-next', x + 12, y, '▶', () => set(page + 1), { disabled: page >= count - 1 });
  }
  popup(w: number, h: number, title: string, back: () => void) {
    const x = (this.w - w) >> 1,
      y = (this.h - h) >> 1;
    this.controls = [];
    this.wheels = [];
    this.escape = back;
    drawModalDimmer(this.fb);
    this.fb.scene = null;
    this.fb.fillRect(x - 1, y - 1, w + 2, h + 2, BG.VOID);
    this.box(x, y, w, h, title, FG.ACCENT, FG.ACCENT);
    this.button('close', x + w - 10, y, 'F10 ×', back);
    return { x: x + 2, y: y + 2, w: w - 4, h: h - 4 };
  }
  edit(id: string) {
    this.focus = this.editing = id;
    this.reveal = true;
  }
  input(
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    buf: CodeBuffer,
    limit: number,
    onSubmit?: () => void,
    change?: () => void,
  ) {
    const active = this.editing === id;
    const field: Field = { buf, limit, multiline: h > 1, onSubmit, change };
    if (active) {
      if (buf.cursorNeedsReveal) this.reveal = true;
      buf.ensureCursorVisible(h, w);
    }
    const bg = active ? BG.SURFACE : BG.VOID;
    this.fb.fillRect(x, y, w, h, bg);
    this.text(x - 1, y, active ? '▸' : '│', this.hot(id) ? FG.ACCENT : FG.MUTED);
    const bounds = buf.getSelectionBounds();
    for (let i = 0; i < h; i++) {
      const row = buf.scrollY + i,
        line = buf.lines[row] ?? '';
      const frag = line.slice(buf.scrollX, buf.scrollX + w);
      this.text(x, y + i, frag, line.trimStart().startsWith('//') ? FG.MUTED : FG.BRIGHT, w, bg);
      if (bounds && row >= bounds.start.line && row <= bounds.end.line) {
        const l = Math.max(0, (row === bounds.start.line ? bounds.start.col : 0) - buf.scrollX);
        const r = Math.min(w, (row === bounds.end.line ? bounds.end.col : line.length) - buf.scrollX);
        if (r > l) this.text(x + l, y + i, frag.slice(l, r), FG.SELECTION_FG, r - l, BG.SELECTION);
      }
      const col = buf.cursor.col - buf.scrollX;
      if (active && this.blink && row === buf.cursor.line && col >= 0 && col < w)
        this.text(x + col, y + i, frag[col] ?? ' ', FG.INVERT_FG, 1, BG.ACCENT);
    }
    this.control(
      id,
      x,
      y,
      w,
      h,
      (col, row) => {
        this.edit(id);
        if (col !== undefined && row !== undefined) {
          buf.cursor = { line: buf.scrollY + row - y, col: buf.scrollX + col - x };
          buf.selectionAnchor = null;
          buf.clampCursor();
        }
        buf.cursorNeedsReveal = true;
      },
      undefined,
      field,
    );
    if (h > 1)
      this.wheel(x, y, w, h, (d) => {
        buf.scrollY = clamp(buf.scrollY + d * 3, 0, buf.lines.length - h);
      });
  }
  insert(text: string) {
    const f = this.field;
    if (!f) return;
    const available = f.limit - f.buf.getContent().length + f.buf.getSelectedText().length;
    const value = text
      .replace(f.multiline ? /\r/g : /[\r\n]/g, '')
      .replace(/\t/g, '  ')
      .slice(0, Math.max(0, available));
    if (!value) return;
    f.buf.insertText(value);
    this.reveal = true;
    f.change?.();
    this.g.markDirty();
  }
  private activate(c: Control, x?: number, y?: number) {
    this.focus = '';
    this.editing = '';
    if (!c.field && this.n.view !== 'signal') terminalSounds.play('navigate');
    c.run(x, y);
    this.g.markDirty();
  }
  pan(dx: number, dy: number) {
    const x = this.offsetX, y = this.offsetY;
    this.offsetX = clamp(this.offsetX + dx, 0, this.w - this.target.cols);
    this.offsetY = clamp(this.offsetY + dy, 0, this.h - this.target.rows);
    return this.offsetX !== x || this.offsetY !== y;
  }
  revealField() {
    if (this.editing) this.reveal = true;
  }
  // Return false for native text composition and clipboard events.
  key(e: KeyboardEvent): boolean {
    const key = e.key,
      mod = e.ctrlKey || e.metaKey,
      f = this.field;
    if (key === 'Escape') {
      if (f) {
        this.editing = '';
        this.focus = '';
      } else if (this.escape) this.escape();
      else if (this.n.resolution) {
        this.g.modal = 'none';
        this.n.open('desk');
      } else this.n.open(this.n.view === 'signal' || this.n.view === 'handset' ? 'room' : 'desk');
      return true;
    }
    if (f && key !== 'Tab') {
      const b = f.buf;
      if (mod) {
        switch (key.toLowerCase()) {
          case 'a':
            b.selectAll();
            break;
          case 'v':
            return false;
          case 'c':
          case 'x': {
            const text = b.getSelectedText();
            if (text && navigator.clipboard)
              void navigator.clipboard
                .writeText(text)
                .then(() => {
                  if (key.toLowerCase() === 'x' && b.getSelectedText() === text) {
                    b.backspace();
                    f.change?.();
                    this.g.markDirty();
                  }
                })
                .catch(() => this.n.fail('Clipboard is unavailable.'));
            break;
          }
          case 'z':
            if (e.shiftKey) b.redo();
            else b.undo();
            f.change?.();
            break;
          case 'y':
            b.redo();
            f.change?.();
            break;
          case 'enter':
          case 's':
            this.editing = '';
            f.onSubmit?.();
            break;
          case 'arrowleft':
            b.moveCursor(0, -b.cursor.col, e.shiftKey);
            break;
          case 'arrowright':
            b.moveCursor(0, b.lines[b.cursor.line]!.length - b.cursor.col, e.shiftKey);
            break;
          default:
            return false;
        }
        return true;
      }
      switch (key) {
        case 'ArrowLeft':
          b.moveCursor(0, -1, e.shiftKey);
          break;
        case 'ArrowRight':
          b.moveCursor(0, 1, e.shiftKey);
          break;
        case 'ArrowUp':
          b.moveCursor(-1, 0, e.shiftKey);
          break;
        case 'ArrowDown':
          b.moveCursor(1, 0, e.shiftKey);
          break;
        case 'Home':
          b.moveCursor(0, -b.cursor.col, e.shiftKey);
          break;
        case 'End':
          b.moveCursor(0, b.lines[b.cursor.line]!.length - b.cursor.col, e.shiftKey);
          break;
        case 'Backspace':
          b.backspace();
          f.change?.();
          break;
        case 'Delete':
          b.deleteForward();
          f.change?.();
          break;
        case 'Enter':
          if (f.multiline) this.insert('\n');
          else {
            this.editing = '';
            f.onSubmit?.();
          }
          break;
        default:
          return false;
      }
      return true;
    }
    if (mod || e.altKey) return false;
    const list = this.controls,
      index = list.findIndex((c) => c.id === this.focus);
    if (key === 'Tab' || key.startsWith('Arrow')) {
      const delta = (e.shiftKey && key === 'Tab') || key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
      this.editing = '';
      const origin = list[index];
      let next =
        list[index < 0 ? (delta === 1 ? 0 : list.length - 1) : (index + delta + list.length) % list.length];
      if (origin && key !== 'Tab') {
        const vertical = key === 'ArrowDown' || key === 'ArrowUp';
        let best = Infinity;
        for (const c of list) {
          const dx = c.x + c.w / 2 - origin.x - origin.w / 2,
            dy = (c.y + c.h / 2 - origin.y - origin.h / 2) * 2;
          const along = (vertical ? dy : dx) * delta,
            across = Math.abs(vertical ? dx : dy);
          const score = along + across * 2;
          if (along > 0 && score < best) {
            best = score;
            next = c;
          }
        }
      }
      if (next) {
        this.focus = next.id;
        this.reveal = true;
        if (next.field) this.editing = next.id;
      }
      return true;
    }
    if (key === 'PageUp' || key === 'PageDown') {
      const d = key === 'PageDown' ? 1 : -1;
      if (this.narrow) {
        if (e.shiftKey || this.target.rows >= this.h) this.pan(d * (this.target.cols - 5), 0);
        else this.pan(0, d * (this.target.rows - 4));
      } else this.wheels[0]?.scroll(d);
      return true;
    }
    const selected = key === 'Enter' || key === ' ' ? list[index] : undefined;
    const hit = selected ?? list.find((c) => c.key?.toLowerCase() === key.toLowerCase());
    if (hit && !e.repeat) this.activate(hit);
    return true;
  }
  present() {
    const out = this.target,
      fb = this.fb;
    const chosen = this.controls.find((c) => c.id === this.focus);
    if (!chosen) {
      this.focus = '';
      this.editing = '';
    }
    if (chosen && this.reveal) {
      const buf = chosen.field?.buf;
      const x = chosen.x - this.offsetX + (buf ? buf.cursor.col - buf.scrollX : 0);
      const y = chosen.y - this.offsetY + (buf ? buf.cursor.line - buf.scrollY : 0);
      const right = x + (buf ? 1 : Math.min(chosen.w, out.cols - 2));
      const bottom = y + (buf ? 1 : Math.min(chosen.h, out.rows - 2));
      this.pan(
        x < 1 ? x - 1 : Math.max(0, right - out.cols + 1),
        y < 1 ? y - 1 : Math.max(0, bottom - out.rows + 1),
      );
    }
    this.reveal = false;
    const ox = this.offsetX,
      oy = this.offsetY;
    for (const c of this.controls) {
      this.hits.register({
        id: 'scene:' + c.id,
        col: c.x - ox,
        row: c.y - oy,
        wCols: c.w,
        hRows: c.h,
        zIndex: 10,
        cursor: c.field ? 'text' : 'pointer',
        onClick: (x, y) => this.activate(c, x + ox, y + oy),
        onDrag: c.field
          ? (x, y) => {
              const b = c.field!.buf;
              if (!b.selectionAnchor) b.selectionAnchor = { ...b.cursor };
              b.cursor = { line: y + oy - c.y + b.scrollY, col: x + ox - c.x + b.scrollX };
              b.clampCursor();
            }
          : undefined,
      });
    }
    this.hits.register({
      id: 'scene:area',
      col: 0,
      row: 0,
      wCols: out.cols,
      hRows: out.rows,
      zIndex: 0,
      onClick: () => {
        this.focus = this.editing = '';
      },
      onWheel: (dy, x, y, dx = 0, shift) => {
        if (this.narrow && (shift || Math.abs(dx) > Math.abs(dy))) {
          this.pan(Math.sign(shift ? dy : dx) * 6, 0);
          return;
        }
        const zone = [...this.wheels]
          .reverse()
          .find((r) => x + ox >= r.x && y + oy >= r.y && x + ox < r.x + r.w && y + oy < r.y + r.h);
        if (zone) zone.scroll(Math.sign(dy));
        else this.pan(0, Math.sign(dy) * 3);
      },
    });
    if (out === fb) return;
    for (let row = 0; row < out.rows; row++) {
      const start = (row + oy) * this.w + ox;
      for (const field of ['charBuf', 'fgBuf', 'bgBuf', 'attrBuf', 'contentMask'] as const)
        out[field].set(fb[field].subarray(start, start + out.cols), row * out.cols);
    }
    if (fb.scene) {
      const c = (this.cropped ??= document.createElement('canvas'));
      if (c.width !== out.cols * 4) c.width = out.cols * 4;
      if (c.height !== out.rows * 8) c.height = out.rows * 8;
      c.getContext('2d')!.drawImage(fb.scene, -ox * 4, -oy * 8);
      out.scene = c;
    } else out.scene = fb.scene;
    this.drawPanBar(out);
  }

  private drawPanBar(out: AsciiFramebuffer) {
    const row = out.rows - 1,
      cols = out.cols;
    out.fillRect(0, row, cols, 1, BG.STATUS_BG);
    this.hits.register({ id: 'scene:pan', col: 0, row, wCols: cols, hRows: 1, zIndex: 15 });
    const stepX = cols - 5,
      stepY = out.rows - 4;
    const buttons = [
      ['left', '◀ Left', -stepX, 0, this.offsetX > 0],
      ['up', '↑ Up', 0, -stepY, this.offsetY > 0],
      ['down', '↓ Down', 0, stepY, this.offsetY + out.rows < this.h],
      ['right', 'Right ▶', stepX, 0, this.offsetX + cols < this.w],
    ] as const;
    const size = Math.min(12, Math.floor(cols / 4));
    if (cols > 65)
      out.drawAlignedText(size * 2, row, cols - size * 4, this.touchMode ? 'Swipe to pan' : 'Pan view · PgUp / PgDn', 'center', FG.MUTED);
    buttons.forEach(([id, label, dx, dy, enabled], i) => {
      const x = i < 2 ? i * size : cols - (4 - i) * size;
      const hot = enabled && this.hot('pan-' + id);
      out.drawAlignedText(
        x,
        row,
        size,
        label,
        'center',
        hot ? FG.INVERT_FG : enabled ? FG.CYAN : FG.DIM,
        hot ? BG.BRIGHT : BG.STATUS_BG,
      );
      if (enabled)
        this.hits.register({
          id: 'scene:pan-' + id,
          col: x,
          row,
          wCols: size,
          hRows: 1,
          zIndex: 16,
          cursor: 'pointer',
          onClick: () => {
            this.pan(dx, dy);
            this.g.markDirty();
          },
        });
    });
  }
}

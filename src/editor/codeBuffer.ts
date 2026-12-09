import type { TsCompletionItem, TsDiagnosticItem } from '../langs/tsEngine';
import { parseJsonOrJsonl } from '../util/json';

export interface CursorPos {
  line: number; // 0-based
  col: number;  // 0-based
}

export type VimMode = 'normal' | 'insert';

interface UndoEntry {
  lines: string[];
  cursor: CursorPos;
}

export class CodeBuffer {
  readonly path: string;
  readonly host: string;
  readonly readOnly: boolean;
  lines: string[];
  cursor: CursorPos = { line: 0, col: 0 };
  selectionAnchor: CursorPos | null = null;
  scrollY = 0;
  scrollX = 0;
  wordWrap: boolean;
  prettyJsonView = false;
  cursorNeedsReveal = true;
  dirty = false;
  diagnostics: TsDiagnosticItem[] = [];
  completions: TsCompletionItem[] = [];
  completionIndex = 0;
  showCompletions = false;
  vimMode: VimMode = 'insert';

  private undoStack: UndoEntry[] = [];
  private redoStack: UndoEntry[] = [];
  private readonly maxUndo = 80;

  constructor(path: string, content: string, host = 'localhost', readOnly = false) {
    this.path = path;
    this.host = host;
    this.readOnly = readOnly;
    this.lines = content.replace(/\r\n/g, '\n').split('\n');
    if (this.lines.length === 0) this.lines = [''];
    // Auto-enable soft word-wrap for logs, JSON/JSONL, text/markdown, and read-only audit files
    this.wordWrap =
      readOnly ||
      /\.(jsonl|json|log|txt|md|cfg|conf|ini|enc)$/i.test(path);
  }

  isJsonLike(): boolean {
    return this.path.endsWith('.json') || this.path.endsWith('.jsonl');
  }

  toggleWordWrap(): boolean {
    this.wordWrap = !this.wordWrap;
    this.scrollX = 0;
    this.scrollY = 0;
    this.cursorNeedsReveal = true;
    return this.wordWrap;
  }

  togglePrettyJson(): boolean {
    if (!this.isJsonLike()) return false;
    this.prettyJsonView = !this.prettyJsonView;
    this.scrollY = 0;
    this.scrollX = 0;
    return this.prettyJsonView;
  }

  /**
   * Returns lines for display. When `prettyJsonView` is active on a JSON/JSONL buffer,
   * formats each JSON record with 2-space indentation without mutating underlying content.
   */
  getDisplayLines(): readonly string[] {
    if (!this.prettyJsonView || !this.isJsonLike()) {
      return this.lines;
    }
    const raw = this.getContent().trim();
    if (!raw) return this.lines;
    try {
      const docs = parseJsonOrJsonl(raw);
      const out: string[] = [];
      docs.forEach((doc, i) => {
        if (i > 0) out.push('');
        out.push(...JSON.stringify(doc, null, 2).split('\n'));
      });
      return out.length > 0 ? out : this.lines;
    } catch {
      // Lenient JSONL view: keep unparseable lines verbatim.
      const out: string[] = [];
      for (let i = 0; i < this.lines.length; i++) {
        const t = this.lines[i].trim();
        if (!t) continue;
        try {
          const obj = JSON.parse(t);
          if (out.length > 0) out.push('');
          out.push(...JSON.stringify(obj, null, 2).split('\n'));
        } catch {
          out.push(this.lines[i]);
        }
      }
      return out.length > 0 ? out : this.lines;
    }
  }

  getContent(): string {
    return this.lines.join('\n');
  }

  setContent(content: string, markDirty = true): void {
    this.pushUndo();
    this.lines = content.replace(/\r\n/g, '\n').split('\n');
    if (this.lines.length === 0) this.lines = [''];
    this.clampCursor();
    this.selectionAnchor = null;
    this.dirty = markDirty;
  }

  getOffset(): number {
    let off = 0;
    for (let i = 0; i < this.cursor.line && i < this.lines.length; i++) {
      off += this.lines[i].length + 1;
    }
    return off + this.cursor.col;
  }

  clampCursor(): void {
    this.cursor.line = Math.max(0, Math.min(this.lines.length - 1, this.cursor.line));
    const maxCol = this.lines[this.cursor.line]?.length ?? 0;
    this.cursor.col = Math.max(0, Math.min(maxCol, this.cursor.col));
  }

  private pushUndo(): void {
    this.undoStack.push({
      lines: [...this.lines],
      cursor: { ...this.cursor },
    });
    if (this.undoStack.length > this.maxUndo) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  undo(): boolean {
    if (this.readOnly || this.undoStack.length === 0) return false;
    this.redoStack.push({ lines: [...this.lines], cursor: { ...this.cursor } });
    const entry = this.undoStack.pop()!;
    this.lines = entry.lines;
    this.cursor = entry.cursor;
    this.selectionAnchor = null;
    this.cursorNeedsReveal = true;
    this.dirty = true;
    return true;
  }

  redo(): boolean {
    if (this.readOnly || this.redoStack.length === 0) return false;
    this.undoStack.push({ lines: [...this.lines], cursor: { ...this.cursor } });
    const entry = this.redoStack.pop()!;
    this.lines = entry.lines;
    this.cursor = entry.cursor;
    this.selectionAnchor = null;
    this.cursorNeedsReveal = true;
    this.dirty = true;
    return true;
  }

  getSelectionBounds(): { start: CursorPos; end: CursorPos } | null {
    if (!this.selectionAnchor) return null;
    const a = this.selectionAnchor;
    const b = this.cursor;
    if (a.line === b.line && a.col === b.col) return null;
    if (a.line < b.line || (a.line === b.line && a.col < b.col)) {
      return { start: a, end: b };
    }
    return { start: b, end: a };
  }

  getSelectedText(): string {
    const sel = this.getSelectionBounds();
    if (!sel) return '';
    if (sel.start.line === sel.end.line) {
      return this.lines[sel.start.line].slice(sel.start.col, sel.end.col);
    }
    const out: string[] = [this.lines[sel.start.line].slice(sel.start.col)];
    for (let l = sel.start.line + 1; l < sel.end.line; l++) {
      out.push(this.lines[l]);
    }
    out.push(this.lines[sel.end.line].slice(0, sel.end.col));
    return out.join('\n');
  }

  selectAll(): void {
    this.selectionAnchor = { line: 0, col: 0 };
    const last = this.lines.length - 1;
    this.cursor = { line: last, col: this.lines[last].length };
  }

  private deleteSelectionInternal(): boolean {
    const sel = this.getSelectionBounds();
    if (!sel) return false;
    const prefix = this.lines[sel.start.line].slice(0, sel.start.col);
    const suffix = this.lines[sel.end.line].slice(sel.end.col);
    this.lines.splice(sel.start.line, sel.end.line - sel.start.line + 1, prefix + suffix);
    this.cursor = { ...sel.start };
    this.selectionAnchor = null;
    return true;
  }

  insertText(raw: string): boolean {
    if (this.readOnly) return false;
    this.pushUndo();
    this.deleteSelectionInternal();
    const text = raw.replace(/\r\n/g, '\n');
    const parts = text.split('\n');
    const curLine = this.lines[this.cursor.line];
    const before = curLine.slice(0, this.cursor.col);
    const after = curLine.slice(this.cursor.col);

    if (parts.length === 1) {
      this.lines[this.cursor.line] = before + parts[0] + after;
      this.cursor.col += parts[0].length;
    } else {
      const inserted = [before + parts[0], ...parts.slice(1, -1), parts[parts.length - 1] + after];
      this.lines.splice(this.cursor.line, 1, ...inserted);
      this.cursor.line += parts.length - 1;
      this.cursor.col = parts[parts.length - 1].length;
    }
    this.cursorNeedsReveal = true;
    this.dirty = true;
    return true;
  }

  insertNewlineWithIndent(): boolean {
    if (this.readOnly) return false;
    this.pushUndo();
    this.deleteSelectionInternal();
    const curLine = this.lines[this.cursor.line];
    const before = curLine.slice(0, this.cursor.col);
    const after = curLine.slice(this.cursor.col);
    const indentMatch = before.match(/^(\s*)/);
    let indent = indentMatch ? indentMatch[1] : '';
    if (/[{([]\s*$/.test(before)) {
      indent += '  ';
    }
    this.lines.splice(this.cursor.line, 1, before, indent + after.trimStart());
    this.cursor.line += 1;
    this.cursor.col = indent.length;
    this.cursorNeedsReveal = true;
    this.dirty = true;
    return true;
  }

  backspace(): boolean {
    if (this.readOnly) return false;
    this.pushUndo();
    if (this.deleteSelectionInternal()) {
      this.cursorNeedsReveal = true;
      this.dirty = true;
      return true;
    }
    if (this.cursor.col > 0) {
      const cur = this.lines[this.cursor.line];
      this.lines[this.cursor.line] = cur.slice(0, this.cursor.col - 1) + cur.slice(this.cursor.col);
      this.cursor.col -= 1;
      this.cursorNeedsReveal = true;
      this.dirty = true;
      return true;
    }
    if (this.cursor.line > 0) {
      const prevLen = this.lines[this.cursor.line - 1].length;
      this.lines[this.cursor.line - 1] += this.lines[this.cursor.line];
      this.lines.splice(this.cursor.line, 1);
      this.cursor.line -= 1;
      this.cursor.col = prevLen;
      this.cursorNeedsReveal = true;
      this.dirty = true;
      return true;
    }
    return false;
  }

  deleteForward(): boolean {
    if (this.readOnly) return false;
    this.pushUndo();
    if (this.deleteSelectionInternal()) {
      this.cursorNeedsReveal = true;
      this.dirty = true;
      return true;
    }
    const cur = this.lines[this.cursor.line];
    if (this.cursor.col < cur.length) {
      this.lines[this.cursor.line] = cur.slice(0, this.cursor.col) + cur.slice(this.cursor.col + 1);
      this.cursorNeedsReveal = true;
      this.dirty = true;
      return true;
    }
    if (this.cursor.line < this.lines.length - 1) {
      this.lines[this.cursor.line] += this.lines[this.cursor.line + 1];
      this.lines.splice(this.cursor.line + 1, 1);
      this.cursorNeedsReveal = true;
      this.dirty = true;
      return true;
    }
    return false;
  }

  indent(dedent = false): boolean {
    if (this.readOnly) return false;
    this.pushUndo();
    const sel = this.getSelectionBounds();
    const startLine = sel ? sel.start.line : this.cursor.line;
    const endLine = sel ? sel.end.line : this.cursor.line;

    for (let l = startLine; l <= endLine; l++) {
      if (dedent) {
        if (this.lines[l].startsWith('  ')) {
          this.lines[l] = this.lines[l].slice(2);
          if (l === this.cursor.line) this.cursor.col = Math.max(0, this.cursor.col - 2);
        } else if (this.lines[l].startsWith(' ')) {
          this.lines[l] = this.lines[l].slice(1);
          if (l === this.cursor.line) this.cursor.col = Math.max(0, this.cursor.col - 1);
        }
      } else {
        this.lines[l] = '  ' + this.lines[l];
        if (l === this.cursor.line) this.cursor.col += 2;
      }
    }
    this.dirty = true;
    return true;
  }

  toggleComment(): boolean {
    if (this.readOnly) return false;
    this.pushUndo();
    const prefix = this.path.endsWith('.sieve') || this.path.endsWith('.sh') ? '# ' : '// ';
    const sel = this.getSelectionBounds();
    const startLine = sel ? sel.start.line : this.cursor.line;
    const endLine = sel ? sel.end.line : this.cursor.line;
    const allCommented = this.lines
      .slice(startLine, endLine + 1)
      .every((l) => l.trimStart().startsWith(prefix.trim()));

    for (let l = startLine; l <= endLine; l++) {
      if (allCommented) {
        this.lines[l] = this.lines[l].replace(new RegExp(`^(\\s*)${prefix.trim().replace('/', '\\/')}\\s?`), '$1');
      } else {
        this.lines[l] = prefix + this.lines[l];
      }
    }
    this.clampCursor();
    this.dirty = true;
    return true;
  }

  moveCursor(
    dLine: number,
    dCol: number,
    keepSelection = false,
  ): void {
    if (keepSelection) {
      if (!this.selectionAnchor) this.selectionAnchor = { ...this.cursor };
    } else {
      this.selectionAnchor = null;
    }

    if (dLine !== 0) {
      this.cursor.line = Math.max(0, Math.min(this.lines.length - 1, this.cursor.line + dLine));
      this.cursor.col = Math.min(this.cursor.col, this.lines[this.cursor.line].length);
    }

    if (dCol < 0) {
      if (this.cursor.col + dCol >= 0) {
        this.cursor.col += dCol;
      } else if (this.cursor.line > 0) {
        this.cursor.line -= 1;
        this.cursor.col = this.lines[this.cursor.line].length;
      }
    } else if (dCol > 0) {
      const len = this.lines[this.cursor.line].length;
      if (this.cursor.col + dCol <= len) {
        this.cursor.col += dCol;
      } else if (this.cursor.line < this.lines.length - 1) {
        this.cursor.line += 1;
        this.cursor.col = 0;
      }
    }
    this.cursorNeedsReveal = true;
  }

  ensureCursorVisible(viewRows: number, viewCols: number): void {
    if (!this.cursorNeedsReveal) return;
    this.cursorNeedsReveal = false;
    const safeRows = Math.max(1, viewRows);
    const safeCols = Math.max(8, viewCols);
    if (this.cursor.line < this.scrollY) {
      this.scrollY = this.cursor.line;
    } else if (this.cursor.line >= this.scrollY + safeRows) {
      this.scrollY = this.cursor.line - safeRows + 1;
    }
    if (this.wordWrap) {
      this.scrollX = 0;
    } else if (this.cursor.col < this.scrollX) {
      this.scrollX = this.cursor.col;
    } else if (this.cursor.col >= this.scrollX + safeCols) {
      this.scrollX = this.cursor.col - safeCols + 1;
    }
  }

  acceptCompletion(): boolean {
    if (!this.showCompletions || this.completions.length === 0 || this.readOnly) return false;
    const item = this.completions[this.completionIndex] ?? this.completions[0];
    const line = this.lines[this.cursor.line];
    let start = this.cursor.col;
    while (start > 0 && /[A-Za-z0-9_$]/.test(line[start - 1])) start--;
    this.pushUndo();
    this.lines[this.cursor.line] =
      line.slice(0, start) + item.insertText + line.slice(this.cursor.col);
    this.cursor.col = start + item.insertText.length;
    this.showCompletions = false;
    this.dirty = true;
    return true;
  }
}

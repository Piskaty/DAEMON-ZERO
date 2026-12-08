import { sharedTsEngine } from '../langs/tsEngine';
import { BG, FG } from '../tui/palette';
import {
  ATTR_BOLD,
  ATTR_DIM,
  ATTR_NONE,
  ATTR_UNDERLINE,
  type AsciiFramebuffer,
} from '../tui/framebuffer';
import { buildSoftWrappedLines, truncateText, type CellRect, type SoftWrapRow } from '../tui/grid';
import type { HitTestRegistry } from '../tui/hitTest';
import { drawHorizontalScrollbar, drawScrollbar } from '../tui/widgets';
import { highlightCodeLine } from '../langs/tsHighlight';
import type { HighlightSpan } from '../langs/sieveHighlight';
import type { GameEngine } from '../game/store';
import { terminalSounds } from '../audio/terminalSounds';

export function renderEditorPane(
  fb: AsciiFramebuffer,
  hits: HitTestRegistry,
  rect: CellRect,
  game: GameEngine,
  cursorVisible: boolean,
): void {
  const { col, row, w, h } = rect;
  const focused = game.activePane === 'editor';
  const buf = game.activeBuffer;

  const borderFg = focused ? FG.ACCENT : FG.BORDER;
  const title = buf
    ? `${buf.host === 'localhost' ? '' : buf.host + ':'}${buf.path.split('/').pop() ?? ''}${buf.prettyJsonView ? ' [PRETTY JSON]' : buf.readOnly ? ' [READ-ONLY AUDIT]' : buf.dirty ? '*' : ''}`
    : 'EDITOR';

  fb.drawBox(col, row, w, h, borderFg, BG.WELL, 'single', title, focused ? FG.ACCENT : FG.BRIGHT);
  if (focused) {
    fb.drawAccentBar(col, row + 1, h - 2, FG.ACCENT);
  }

  const innerCol = col + 1;
  const innerW = Math.max(4, w - 2);
  const tabRow = row + 1;
  const codeTop = row + 2;
  const diagRow = row + h - 2;
  const totalCodeRows = Math.max(1, diagRow - codeTop);

  // 1. Multi-tab bar (strictly bounded within innerW)
  fb.fillRect(innerCol, tabRow, innerW, 1, BG.SURFACE, FG.MUTED);
  let tx = innerCol + 1;
  const maxTabNameW = Math.max(8, Math.min(24, Math.floor(innerW / Math.max(1, Math.min(3, game.buffers.length))) - 3));
  game.buffers.forEach((b, idx) => {
    const rawName = (b.path.split('/').pop() ?? 'file') + (b.dirty ? '*' : '');
    const name = truncateText(rawName, maxTabNameW);
    const plate = ` ${name} `;
    if (tx + plate.length > innerCol + innerW - 1) return;
    const isActive = idx === game.activeBufferIndex;
    const hitId = `ed:tab:${idx}`;
    const isHover = hits.hoveredId === hitId;
    fb.drawText(
      tx,
      tabRow,
      plate,
      isActive ? FG.INVERT_FG : isHover ? FG.BRIGHT : FG.MUTED,
      isActive ? BG.ACCENT : isHover ? BG.ELEVATED : BG.SURFACE,
      isActive ? ATTR_BOLD : ATTR_NONE,
    );
    hits.register({
      id: hitId,
      col: tx,
      row: tabRow,
      wCols: plate.length,
      hRows: 1,
      zIndex: 4,
      cursor: 'pointer',
      onClick: () => {
        terminalSounds.play('navigate');
        game.activeBufferIndex = idx;
        game.activePane = 'editor';
        game.markDirty();
      },
    });
    tx += plate.length + 1;
  });

  if (!buf) {
    fb.drawText(
      innerCol + 2,
      codeTop + 1,
      'Open a file from Explorer or run `edit <file>` in Shell.',
      FG.MUTED,
      BG.WELL,
      ATTR_NONE,
      Math.max(4, innerW - 4),
    );
    return;
  }

  const gutterW = 6; // e.g. "✕ 12 │"
  const textCol = innerCol + gutterW;
  const textW = Math.max(8, innerW - gutterW - 1);
  const displayLines = buf.getDisplayLines();
  const isPretty = buf.prettyJsonView && buf.isJsonLike();

  // Map diagnostics by 0-based line (only applies to raw editable view)
  const diagByLine = new Map<number, typeof buf.diagnostics>();
  if (!isPretty) {
    for (const d of buf.diagnostics) {
      const l = d.line - 1;
      const arr = diagByLine.get(l) ?? [];
      arr.push(d);
      diagByLine.set(l, arr);
    }
  }

  const sel = isPretty ? null : buf.getSelectionBounds();
  const highlightCache = new Map<number, { fg: Uint8Array; attr: Uint8Array; leadSpaces: number }>();

  const getLineStyle = (lineIdx: number, rawLine: string) => {
    const cached = highlightCache.get(lineIdx);
    if (cached) return cached;
    const spans: HighlightSpan[] = highlightCodeLine(buf.path, rawLine);
    const charFg = new Uint8Array(rawLine.length);
    const charAttr = new Uint8Array(rawLine.length);
    charFg.fill(FG.BODY);
    for (const sp of spans) {
      const s0 = Math.max(0, sp.start);
      const s1 = Math.min(rawLine.length, sp.end);
      for (let k = s0; k < s1; k++) {
        charFg[k] = sp.fg;
        if (sp.bold) charAttr[k] |= ATTR_BOLD;
      }
    }
    const lineDiags = diagByLine.get(lineIdx);
    if (lineDiags) {
      for (const d of lineDiags) {
        const s0 = Math.max(0, d.col - 1);
        const s1 = Math.min(rawLine.length, s0 + Math.max(1, d.length));
        for (let k = s0; k < s1; k++) {
          charAttr[k] |= ATTR_UNDERLINE;
          charFg[k] = d.severity === 'error' ? FG.RED : FG.YELLOW;
        }
      }
    }
    const leadMatch = rawLine.match(/^(\s+)/);
    const leadSpaces = leadMatch ? leadMatch[1].length : 0;
    const entry = { fg: charFg, attr: charAttr, leadSpaces };
    highlightCache.set(lineIdx, entry);
    return entry;
  };

  let curScreenRow = -1;
  let curScreenCol = textCol;

  if (buf.wordWrap) {
    // ── SOFT WORD-WRAP MODE (zero horizontal clipping!) ──
    const codeRows = totalCodeRows;
    const wrappedRows: SoftWrapRow[] = buildSoftWrappedLines(displayLines, textW);
    const maxScroll = Math.max(0, wrappedRows.length - codeRows);

    // Reveal cursor row when cursor moved via keyboard/edit
    if (buf.cursorNeedsReveal && !isPretty) {
      buf.cursorNeedsReveal = false;
      const targetVisualIdx = findVisualRowForCursor(wrappedRows, buf.cursor.line, buf.cursor.col);
      if (targetVisualIdx < buf.scrollY) {
        buf.scrollY = targetVisualIdx;
      } else if (targetVisualIdx >= buf.scrollY + codeRows) {
        buf.scrollY = targetVisualIdx - codeRows + 1;
      }
      buf.scrollX = 0;
    }
    buf.scrollY = Math.max(0, Math.min(maxScroll, buf.scrollY));
    buf.scrollX = 0;

    hits.register({
      id: 'pane:editor',
      col: innerCol,
      row: codeTop,
      wCols: innerW,
      hRows: codeRows,
      zIndex: 2,
      cursor: isPretty ? 'default' : 'text',
      onClick: (clickCol, clickRow, shiftKey) => {
        game.activePane = 'editor';
        if (!isPretty) {
          const vIdx = Math.max(0, Math.min(wrappedRows.length - 1, buf.scrollY + (clickRow - codeTop)));
          const seg = wrappedRows[vIdx];
          if (seg) {
            const targetCol = Math.max(
              seg.startCol,
              Math.min(seg.endCol, seg.startCol + Math.max(0, clickCol - textCol)),
            );
            if (shiftKey) {
              if (!buf.selectionAnchor) buf.selectionAnchor = { ...buf.cursor };
            } else {
              buf.selectionAnchor = null;
            }
            buf.cursor = {
              line: seg.lineIdx,
              col: Math.min(buf.lines[seg.lineIdx]?.length ?? 0, targetCol),
            };
            buf.showCompletions = false;
          }
        }
        game.markDirty();
      },
      onWheel: (dy) => {
        buf.scrollY = Math.max(0, Math.min(maxScroll, buf.scrollY + (dy > 0 ? 3 : -3)));
        game.markDirty();
      },
    });

    for (let i = 0; i < codeRows; i++) {
      const vIdx = buf.scrollY + i;
      const screenRow = codeTop + i;
      const seg = wrappedRows[vIdx];

      if (!seg) {
        fb.drawText(innerCol + 2, screenRow, '~', FG.GHOST, BG.WELL, ATTR_DIM);
        continue;
      }

      const lineIdx = seg.lineIdx;
      const isCurLine = focused && !isPretty && lineIdx === buf.cursor.line;
      const rowBg = isCurLine ? BG.SURFACE : BG.WELL;

      if (isCurLine) {
        fb.fillRect(innerCol, screenRow, innerW - 1, 1, rowBg, FG.BODY);
      }

      if (!seg.isContinuation) {
        const lineDiags = diagByLine.get(lineIdx);
        const hasErr = lineDiags?.some((d) => d.severity === 'error');
        const hasWarn = lineDiags && !hasErr;
        const marker = hasErr ? '✕' : hasWarn ? '▲' : ' ';
        const markerFg = hasErr ? FG.RED : hasWarn ? FG.YELLOW : FG.DIM;

        fb.setChar(innerCol, screenRow, marker, markerFg, rowBg, hasErr ? ATTR_BOLD : ATTR_NONE);
        fb.drawText(
          innerCol + 1,
          screenRow,
          String(lineIdx + 1).padStart(3, ' '),
          isCurLine ? FG.BRIGHT : FG.DIM,
          rowBg,
        );
      } else {
        // Continuation wrap indicator in gutter
        fb.drawText(innerCol + 1, screenRow, '  ↪', FG.DIM, rowBg, ATTR_DIM);
      }
      fb.setCell(innerCol + 5, screenRow, 0x2502, FG.GHOST, rowBg); // │

      const rawLine = displayLines[lineIdx];
      const style = getLineStyle(lineIdx, rawLine);
      const segLen = seg.endCol - seg.startCol;

      for (let vx = 0; vx < textW; vx++) {
        const charIdx = seg.startCol + vx;
        const sc = textCol + vx;
        const inSeg = vx < segLen && charIdx < rawLine.length;

        let inSel = false;
        if (sel && (inSeg || (vx === segLen && seg.endCol === rawLine.length))) {
          if (lineIdx > sel.start.line && lineIdx < sel.end.line) inSel = true;
          else if (lineIdx === sel.start.line && lineIdx === sel.end.line) {
            inSel = charIdx >= sel.start.col && charIdx < sel.end.col;
          } else if (lineIdx === sel.start.line) {
            inSel = charIdx >= sel.start.col;
          } else if (lineIdx === sel.end.line) {
            inSel = charIdx < sel.end.col;
          }
        }

        const cellBg = inSel ? BG.SELECTION : rowBg;

        if (inSeg) {
          const cp = rawLine.charCodeAt(charIdx);
          if (
            cp === 32 &&
            !seg.isContinuation &&
            charIdx < style.leadSpaces &&
            charIdx > 0 &&
            charIdx % 2 === 0 &&
            !inSel
          ) {
            fb.setCell(sc, screenRow, 0x2506, FG.GHOST, cellBg, ATTR_DIM); // ┆
          } else {
            fb.setCell(
              sc,
              screenRow,
              cp === 9 ? 32 : cp,
              inSel ? FG.SELECTION_FG : style.fg[charIdx],
              cellBg,
              style.attr[charIdx],
            );
          }
        } else if (inSel) {
          fb.setCell(sc, screenRow, 32, FG.SELECTION_FG, cellBg);
        }
      }

      // Cursor (shown on editable files AND subtle cyan cursor on read-only audit files)
      if (isCurLine && cursorVisible) {
        const isLastSegOfLine = seg.endCol >= rawLine.length;
        const cursorInSeg =
          buf.cursor.col >= seg.startCol &&
          (buf.cursor.col < seg.endCol || (isLastSegOfLine && buf.cursor.col === seg.endCol));
        if (cursorInSeg) {
          const cx = textCol + Math.min(textW - 1, buf.cursor.col - seg.startCol);
          curScreenRow = screenRow;
          curScreenCol = cx;
          const curChar = buf.cursor.col < rawLine.length ? rawLine.charCodeAt(buf.cursor.col) : 32;
          fb.setCell(
            cx,
            screenRow,
            curChar,
            buf.readOnly ? FG.BRIGHT : FG.INVERT_FG,
            buf.readOnly ? BG.SELECTION : BG.ACCENT,
            ATTR_BOLD,
          );
        }
      }
    }

    drawScrollbar(fb, col + w - 2, codeTop, codeRows, buf.scrollY, codeRows, wrappedRows.length, BG.WELL);
  } else {
    // ── HORIZONTAL SCROLL MODE (with scrollbar, overflow chevrons, and trackpad/Shift+Wheel X-scroll) ──
    let maxLineLen = 0;
    for (let i = 0; i < displayLines.length; i++) {
      if (displayLines[i].length > maxLineLen) maxLineLen = displayLines[i].length;
    }
    const needsHScroll = maxLineLen > textW && totalCodeRows >= 3;
    const codeRows = needsHScroll ? totalCodeRows - 1 : totalCodeRows;
    const hScrollRow = codeTop + codeRows;
    const maxScrollX = Math.max(0, maxLineLen - textW + 2);
    const maxScrollY = Math.max(0, displayLines.length - codeRows);

    if (!isPretty) {
      buf.ensureCursorVisible(codeRows, textW);
    }
    buf.scrollY = Math.max(0, Math.min(maxScrollY, buf.scrollY));
    buf.scrollX = Math.max(0, Math.min(maxScrollX, buf.scrollX));

    hits.register({
      id: 'pane:editor',
      col: innerCol,
      row: codeTop,
      wCols: innerW,
      hRows: codeRows,
      zIndex: 2,
      cursor: isPretty ? 'default' : 'text',
      onClick: (clickCol, clickRow, shiftKey) => {
        game.activePane = 'editor';
        if (!isPretty) {
          const targetLine = Math.max(0, Math.min(buf.lines.length - 1, buf.scrollY + (clickRow - codeTop)));
          const targetCol = Math.max(0, Math.min(buf.lines[targetLine].length, buf.scrollX + Math.max(0, clickCol - textCol)));
          if (shiftKey) {
            if (!buf.selectionAnchor) buf.selectionAnchor = { ...buf.cursor };
          } else {
            buf.selectionAnchor = null;
          }
          buf.cursor = { line: targetLine, col: targetCol };
          buf.showCompletions = false;
        }
        game.markDirty();
      },
      onWheel: (dy, _c, _r, dx = 0, shiftKey = false) => {
        if (shiftKey || Math.abs(dx) > Math.abs(dy)) {
          const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
          buf.scrollX = Math.max(0, Math.min(maxScrollX, buf.scrollX + (delta > 0 ? 6 : -6)));
        } else {
          buf.scrollY = Math.max(0, Math.min(maxScrollY, buf.scrollY + (dy > 0 ? 3 : -3)));
        }
        game.markDirty();
      },
    });

    for (let i = 0; i < codeRows; i++) {
      const lineIdx = buf.scrollY + i;
      const screenRow = codeTop + i;
      const isCurLine = focused && !isPretty && lineIdx === buf.cursor.line;
      const rowBg = isCurLine ? BG.SURFACE : BG.WELL;

      if (lineIdx >= displayLines.length) {
        fb.drawText(innerCol + 2, screenRow, '~', FG.GHOST, BG.WELL, ATTR_DIM);
        continue;
      }

      if (isCurLine) {
        fb.fillRect(innerCol, screenRow, innerW - 1, 1, rowBg, FG.BODY);
      }

      const lineDiags = diagByLine.get(lineIdx);
      const hasErr = lineDiags?.some((d) => d.severity === 'error');
      const hasWarn = lineDiags && !hasErr;
      const marker = hasErr ? '✕' : hasWarn ? '▲' : ' ';
      const markerFg = hasErr ? FG.RED : hasWarn ? FG.YELLOW : FG.DIM;

      fb.setChar(innerCol, screenRow, marker, markerFg, rowBg, hasErr ? ATTR_BOLD : ATTR_NONE);
      fb.drawText(
        innerCol + 1,
        screenRow,
        String(lineIdx + 1).padStart(3, ' '),
        isCurLine ? FG.BRIGHT : FG.DIM,
        rowBg,
      );
      fb.setCell(innerCol + 5, screenRow, 0x2502, FG.GHOST, rowBg); // │

      const rawLine = displayLines[lineIdx];
      const style = getLineStyle(lineIdx, rawLine);

      for (let vx = 0; vx < textW; vx++) {
        const charIdx = buf.scrollX + vx;
        const sc = textCol + vx;

        let inSel = false;
        if (sel) {
          if (lineIdx > sel.start.line && lineIdx < sel.end.line) inSel = true;
          else if (lineIdx === sel.start.line && lineIdx === sel.end.line) {
            inSel = charIdx >= sel.start.col && charIdx < sel.end.col;
          } else if (lineIdx === sel.start.line) {
            inSel = charIdx >= sel.start.col;
          } else if (lineIdx === sel.end.line) {
            inSel = charIdx < sel.end.col;
          }
        }

        const cellBg = inSel ? BG.SELECTION : rowBg;

        if (charIdx < rawLine.length) {
          const cp = rawLine.charCodeAt(charIdx);
          if (cp === 32 && charIdx < style.leadSpaces && charIdx > 0 && charIdx % 2 === 0 && !inSel) {
            fb.setCell(sc, screenRow, 0x2506, FG.GHOST, cellBg, ATTR_DIM);
          } else {
            fb.setCell(
              sc,
              screenRow,
              cp === 9 ? 32 : cp,
              inSel ? FG.SELECTION_FG : style.fg[charIdx],
              cellBg,
              style.attr[charIdx],
            );
          }
        } else if (inSel) {
          fb.setCell(sc, screenRow, 32, FG.SELECTION_FG, cellBg);
        }
      }

      // Overflow chevrons so clipped lines are never silent
      if (buf.scrollX > 0 && rawLine.length > 0) {
        fb.setChar(textCol, screenRow, '◂', FG.ACCENT, rowBg, ATTR_BOLD);
      }
      if (rawLine.length > buf.scrollX + textW) {
        fb.setChar(textCol + textW - 1, screenRow, '▸', FG.ACCENT, rowBg, ATTR_BOLD);
      }

      if (isCurLine && cursorVisible) {
        const cx = textCol + (buf.cursor.col - buf.scrollX);
        if (cx >= textCol && cx < textCol + textW) {
          curScreenRow = screenRow;
          curScreenCol = cx;
          const curChar = buf.cursor.col < rawLine.length ? rawLine.charCodeAt(buf.cursor.col) : 32;
          fb.setCell(
            cx,
            screenRow,
            curChar,
            buf.readOnly ? FG.BRIGHT : FG.INVERT_FG,
            buf.readOnly ? BG.SELECTION : BG.ACCENT,
            ATTR_BOLD,
          );
        }
      }
    }

    drawScrollbar(fb, col + w - 2, codeTop, codeRows, buf.scrollY, codeRows, displayLines.length, BG.WELL);

    if (needsHScroll) {
      fb.drawText(innerCol + 1, hScrollRow, `X:${String(buf.scrollX).padStart(2, '0')}`, FG.DIM, BG.WELL, ATTR_DIM);
      drawHorizontalScrollbar(
        fb,
        hits,
        'ed:hscroll',
        textCol,
        hScrollRow,
        textW,
        buf.scrollX,
        textW,
        maxLineLen + 2,
        (nextX) => {
          buf.scrollX = Math.max(0, Math.min(maxScrollX, nextX));
          game.markDirty();
        },
        5,
        BG.WELL,
      );
    }
  }

  // 3. Inline Canvas Autocomplete Popup
  if (focused && !isPretty && buf.showCompletions && buf.completions.length > 0 && curScreenRow >= 0) {
    const popH = Math.min(8, buf.completions.length + 2);
    const popW = Math.min(34, textW);
    const popRow =
      curScreenRow + 1 + popH <= diagRow
        ? curScreenRow + 1
        : Math.max(codeTop, curScreenRow - popH);
    const popCol = Math.min(textCol + textW - popW, Math.max(textCol, curScreenCol));

    fb.drawBox(popCol, popRow, popW, popH, FG.CYAN, BG.ELEVATED, 'rounded', 'COMPLETE', FG.CYAN);
    const visible = Math.min(popH - 2, buf.completions.length);
    for (let i = 0; i < visible; i++) {
      const item = buf.completions[i];
      const selected = i === buf.completionIndex;
      const r = popRow + 1 + i;
      const bg = selected ? BG.ACCENT : BG.ELEVATED;
      fb.fillRect(popCol + 1, r, popW - 2, 1, bg, selected ? FG.INVERT_FG : FG.BODY);
      fb.drawText(
        popCol + 2,
        r,
        item.label,
        selected ? FG.INVERT_FG : FG.BRIGHT,
        bg,
        selected ? ATTR_BOLD : ATTR_NONE,
        popW - 4,
      );
      hits.register({
        id: `ed:comp:${i}`,
        col: popCol + 1,
        row: r,
        wCols: popW - 2,
        hRows: 1,
        zIndex: 8,
        cursor: 'pointer',
        onClick: () => {
          buf.completionIndex = i;
          buf.acceptCompletion();
          game.saveBufferToVfs(buf);
          game.validateBuffer(buf);
          game.markDirty();
        },
      });
    }
  }

  // 4. Bottom Diagnostic & Action Bar (all buttons strictly right-packed with guaranteed clearance)
  fb.fillRect(innerCol, diagRow, innerW, 1, BG.SURFACE, FG.BODY);
  const firstErr = isPretty ? undefined : buf.diagnostics[0];

  const runBtn = innerW >= 66 ? ' [Ctrl+Enter RUN] ' : ' [RUN] ';
  const resetBtn = ' [RST] ';
  const wrapBtn = buf.wordWrap ? ' [WRAP] ' : ' [wrap] ';
  const fmtBtn = buf.isJsonLike() ? (buf.prettyJsonView ? ' [RAW] ' : ' [FMT] ') : '';

  let rightCursor = innerCol + innerW;

  // Clickable RUN button
  const runCol = rightCursor - runBtn.length;
  const runHover = hits.hoveredId === 'ed:run';
  fb.drawText(
    runCol,
    diagRow,
    runBtn,
    runHover ? FG.INVERT_FG : FG.GREEN,
    runHover ? BG.ACCENT : BG.ELEVATED,
    ATTR_BOLD,
  );
  hits.register({
    id: 'ed:run',
    col: runCol,
    row: diagRow,
    wCols: runBtn.length,
    hRows: 1,
    zIndex: 5,
    cursor: 'pointer',
    onClick: () => {
      terminalSounds.play('navigate');
      void game.runActiveBuffer();
    },
  });
  rightCursor = runCol - 1;

  // Clickable RESET button (editable buffers only)
  if (!buf.readOnly && rightCursor - resetBtn.length > innerCol + 16) {
    const rstCol = rightCursor - resetBtn.length;
    const rstHover = hits.hoveredId === 'ed:reset';
    fb.drawText(
      rstCol,
      diagRow,
      resetBtn,
      rstHover ? FG.INVERT_FG : FG.MUTED,
      rstHover ? BG.ACCENT : BG.SURFACE,
    );
    hits.register({
      id: 'ed:reset',
      col: rstCol,
      row: diagRow,
      wCols: resetBtn.length,
      hRows: 1,
      zIndex: 5,
      cursor: 'pointer',
      onClick: () => {
        terminalSounds.play('adjust');
        game.resetActiveFileTemplate();
      },
    });
    rightCursor = rstCol - 1;
  }

  // Clickable WORD-WRAP toggle button
  if (rightCursor - wrapBtn.length > innerCol + 14) {
    const wrapCol = rightCursor - wrapBtn.length;
    const wrapHover = hits.hoveredId === 'ed:wrap';
    fb.drawText(
      wrapCol,
      diagRow,
      wrapBtn,
      wrapHover ? FG.INVERT_FG : buf.wordWrap ? FG.CYAN : FG.MUTED,
      wrapHover ? BG.ACCENT : buf.wordWrap ? BG.ELEVATED : BG.SURFACE,
      buf.wordWrap ? ATTR_BOLD : ATTR_NONE,
    );
    hits.register({
      id: 'ed:wrap',
      col: wrapCol,
      row: diagRow,
      wCols: wrapBtn.length,
      hRows: 1,
      zIndex: 5,
      cursor: 'pointer',
      onClick: () => {
        const next = buf.toggleWordWrap();
        game.exFeedback = `Editor word-wrap: ${next ? 'ON' : 'OFF'}`;
        terminalSounds.play('adjust');
        game.markDirty();
      },
    });
    rightCursor = wrapCol - 1;
  }

  // Clickable JSON Pretty-Format toggle button (for .json / .jsonl files)
  if (fmtBtn && rightCursor - fmtBtn.length > innerCol + 12) {
    const fmtCol = rightCursor - fmtBtn.length;
    const fmtHover = hits.hoveredId === 'ed:fmt';
    fb.drawText(
      fmtCol,
      diagRow,
      fmtBtn,
      fmtHover ? FG.INVERT_FG : buf.prettyJsonView ? FG.YELLOW : FG.CYAN,
      fmtHover ? BG.ACCENT : BG.ELEVATED,
      ATTR_BOLD,
    );
    hits.register({
      id: 'ed:fmt',
      col: fmtCol,
      row: diagRow,
      wCols: fmtBtn.length,
      hRows: 1,
      zIndex: 5,
      cursor: 'pointer',
      onClick: () => {
        const next = buf.togglePrettyJson();
        game.exFeedback = `JSON pretty view: ${next ? 'ON' : 'OFF'}`;
        terminalSounds.play('adjust');
        game.markDirty();
      },
    });
    rightCursor = fmtCol - 1;
  }

  const diagAvail = Math.max(8, rightCursor - (innerCol + 1));

  if (firstErr) {
    const errText = `✕ Ln ${firstErr.line}:${firstErr.col} ${firstErr.message}`;
    fb.drawText(innerCol + 1, diagRow, errText, FG.RED, BG.SURFACE, ATTR_BOLD, diagAvail);
  } else if (buf.path.endsWith('.ts') && !sharedTsEngine.isReady()) {
    fb.drawText(innerCol + 1, diagRow, 'TS: loading compiler', FG.MUTED, BG.SURFACE, ATTR_NONE, diagAvail);
  } else if (isPretty) {
    fb.drawText(
      innerCol + 1,
      diagRow,
      `JSON PRETTY (${buf.lines.length} rec · ${displayLines.length} lines)`,
      FG.YELLOW,
      BG.SURFACE,
      ATTR_NONE,
      diagAvail,
    );
  } else if (buf.readOnly) {
    fb.drawText(
      innerCol + 1,
      diagRow,
      `AUDIT · Ln ${buf.cursor.line + 1}:${buf.cursor.col + 1}`,
      FG.CYAN,
      BG.SURFACE,
      ATTR_NONE,
      diagAvail,
    );
  } else {
    const langTag = buf.path.endsWith('.ts')
      ? 'TS: 0 err'
      : buf.path.endsWith('.sieve')
        ? 'SIEVE OK'
        : 'READY';
    fb.drawText(
      innerCol + 1,
      diagRow,
      `✓ ${langTag} · Ln ${buf.cursor.line + 1}:${buf.cursor.col + 1}`,
      FG.GREEN,
      BG.SURFACE,
      ATTR_NONE,
      diagAvail,
    );
  }
}

function findVisualRowForCursor(
  rows: readonly SoftWrapRow[],
  line: number,
  col: number,
): number {
  let fallback = 0;
  for (let i = 0; i < rows.length; i++) {
    const seg = rows[i];
    if (seg.lineIdx !== line) continue;
    fallback = i;
    if (col >= seg.startCol && col < seg.endCol) return i;
  }
  return fallback;
}

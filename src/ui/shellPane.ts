import { BG, FG } from '../tui/palette';
import { ATTR_BOLD, ATTR_DIM, ATTR_NONE, type AsciiFramebuffer } from '../tui/framebuffer';
import { wrapText, type CellRect } from '../tui/grid';
import type { HitTestRegistry } from '../tui/hitTest';
import { drawScrollbar } from '../tui/widgets';
import type { ShellOutputLine } from '../sim/bashRuntime';
import type { GameEngine } from '../game/store';
import { classifyHostZone } from '../tui/hostSignatures';

function toneToFg(tone: ShellOutputLine['tone']): number {
  switch (tone) {
    case 'accent':
      return FG.ACCENT;
    case 'bright':
      return FG.BRIGHT;
    case 'muted':
      return FG.MUTED;
    case 'green':
      return FG.GREEN;
    case 'yellow':
      return FG.YELLOW;
    case 'red':
      return FG.RED;
    case 'cyan':
      return FG.CYAN;
    case 'body':
    default:
      return FG.BODY;
  }
}

interface WrappedShellRow {
  readonly text: string;
  readonly fg: number;
  readonly attr: number;
}

export function renderShellPane(
  fb: AsciiFramebuffer,
  hits: HitTestRegistry,
  rect: CellRect,
  game: GameEngine,
  cursorVisible: boolean,
): void {
  const { col, row, w, h } = rect;
  const focused = game.activePane === 'shell';
  const frame = game.network.currentFrame;
  const curHost = game.network.currentHost;
  const zone = classifyHostZone(curHost.hostname, curHost.role, frame.user, curHost.isHoneypot);
  const isRemote = frame.host !== 'localhost';
  const borderFg = focused ? (isRemote ? zone.borderFg : FG.ACCENT) : isRemote ? zone.borderFg : FG.BORDER;
  const titleFg = focused ? (isRemote ? zone.accentFg : FG.ACCENT) : isRemote ? zone.accentFg : FG.BRIGHT;
  const displayCwd = curHost.vfs.displayPath(frame.cwd);
  const title = isRemote
    ? `BASH · ${zone.emblem} [${zone.tag}] ${frame.user}@${frame.host}:${displayCwd}`
    : `BASH · ${frame.user}@${frame.host}:${displayCwd}`;

  fb.drawBox(col, row, w, h, borderFg, BG.WELL, 'single', title, titleFg);
  if (focused || isRemote) {
    fb.drawAccentBar(col, row + 1, h - 2, isRemote ? zone.borderFg : FG.ACCENT);
  }

  const innerCol = col + 1;
  const innerRow = row + 1;
  const innerW = Math.max(8, w - 3);
  const innerH = Math.max(2, h - 2);
  const logH = Math.max(1, innerH - 1);
  const inputRow = innerRow + innerH - 1;

  // Wrap shell scrollback lines to fit pane width
  const wrapped: WrappedShellRow[] = [];
  for (const line of game.shellLines) {
    const fg = toneToFg(line.tone);
    const attr = line.bold ? ATTR_BOLD : line.tone === 'muted' ? ATTR_DIM : ATTR_NONE;
    if (line.text.length <= innerW) {
      wrapped.push({ text: line.text, fg, attr });
    } else {
      const parts = wrapText(line.text, innerW);
      for (const p of parts) {
        wrapped.push({ text: p, fg, attr });
      }
    }
  }

  const maxScroll = Math.max(0, wrapped.length - logH);
  game.shellScrollOffset = Math.max(0, Math.min(maxScroll, game.shellScrollOffset));

  // Register pane click & wheel scrolling
  hits.register({
    id: 'pane:shell',
    col,
    row,
    wCols: w,
    hRows: h,
    zIndex: 1,
    cursor: 'text',
    onClick: () => {
      game.activePane = 'shell';
      game.markDirty();
    },
    onWheel: (dy) => {
      // shellScrollOffset = 0 is bottom (latest output), increasing scrolls UP
      game.shellScrollOffset = Math.max(
        0,
        Math.min(maxScroll, game.shellScrollOffset + (dy > 0 ? -3 : 3)),
      );
      game.markDirty();
    },
  });

  // Render visible scrollback rows (anchored at bottom)
  const startIdx = Math.max(0, wrapped.length - logH - game.shellScrollOffset);
  for (let i = 0; i < logH; i++) {
    const item = wrapped[startIdx + i];
    if (!item) break;
    fb.drawText(innerCol, innerRow + i, item.text, item.fg, BG.WELL, item.attr, innerW);
  }

  // Scrollbar (convert bottom-anchored offset to top-anchored)
  if (wrapped.length > logH) {
    const topOffset = maxScroll - game.shellScrollOffset;
    drawScrollbar(fb, col + w - 2, innerRow, logH, topOffset, logH, wrapped.length, BG.WELL);
  }

  // Live Prompt & Command Input Row
  const promptBg = focused ? BG.SURFACE : BG.WELL;
  fb.fillRect(innerCol, inputRow, innerW, 1, promptBg, FG.BRIGHT);
  const promptStr = game.bash.getPrompt() + ' ';
  const promptFg = frame.user === 'root' ? FG.RED : zone.accentFg;
  const maxPromptW = Math.min(promptStr.length, Math.floor(innerW * 0.45));
  const drawnPromptW = fb.drawText(innerCol, inputRow, promptStr, promptFg, promptBg, ATTR_BOLD, maxPromptW);

  const inputCol = innerCol + drawnPromptW;
  const inputAvailW = Math.max(4, innerW - drawnPromptW);

  // Horizontal scroll window if shellInput exceeds available width
  let viewStart = 0;
  if (game.shellCursor >= inputAvailW - 1) {
    viewStart = game.shellCursor - (inputAvailW - 2);
  }
  const visibleInput = game.shellInput.slice(viewStart, viewStart + inputAvailW);
  fb.drawText(inputCol, inputRow, visibleInput, FG.BRIGHT, promptBg, ATTR_NONE, inputAvailW);

  if (focused && cursorVisible && !game.exMode && game.modal === 'none') {
    const cx = inputCol + (game.shellCursor - viewStart);
    if (cx >= inputCol && cx < inputCol + inputAvailW) {
      const ch = game.shellCursor < game.shellInput.length ? game.shellInput.charCodeAt(game.shellCursor) : 32;
      fb.setCell(cx, inputRow, ch, FG.INVERT_FG, BG.ACCENT, ATTR_BOLD);
    }
  } else if (!focused && game.shellInput.length === 0) {
    fb.drawText(inputCol, inputRow, 'click or [Tab] to type bash commands...', FG.DIM, promptBg, ATTR_DIM, inputAvailW);
  }
}

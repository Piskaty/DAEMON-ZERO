import { BG, FG } from '../tui/palette';
import { ATTR_BOLD, ATTR_NONE, type AsciiFramebuffer } from '../tui/framebuffer';
import type { CellRect } from '../tui/grid';
import type { GameEngine } from '../game/store';
import { CAMPAIGN_MISSIONS } from '../game/campaign';

export function renderStatusRail(
  fb: AsciiFramebuffer,
  rect: CellRect,
  game: GameEngine,
  cursorVisible: boolean,
  touch = false,
): void {
  const { col, row, w } = rect;

  // Optional inline `:` Ex command bar pinned directly above status rail
  if (game.exMode) {
    const exRow = Math.max(2, row - 1);
    fb.fillRect(col, exRow, w, 1, BG.ELEVATED, FG.BRIGHT);
    fb.drawText(col + 1, exRow, ':' + game.exInput, FG.BRIGHT, BG.ELEVATED, ATTR_BOLD, w - 4);
    if (cursorVisible) {
      const cCol = Math.min(col + w - 2, col + 2 + game.exInput.length);
      fb.setCell(cCol, exRow, 0x2588, FG.ACCENT, BG.ELEVATED, ATTR_NONE, true);
    }
    const hint = 'Enter: run  F10: cancel  (:music :theme :crt :missions :contracts :vim :hint)';
    if (w > game.exInput.length + hint.length + 6) {
      fb.drawText(col + w - hint.length - 1, exRow, hint, FG.MUTED, BG.ELEVATED);
    }
  }

  fb.fillRect(col, row, w, 1, BG.STATUS_BG, FG.MUTED);

  let x = col + 1;
  const paneLabel =
    game.activePane === 'editor' && game.vimMode
      ? `EDITOR · ${(game.activeBuffer?.vimMode ?? 'normal').toUpperCase()}`
      : game.activePane.toUpperCase();
  const paneBg =
    game.activePane === 'shell'
      ? BG.ACCENT
      : game.activePane === 'editor'
        ? BG.BRIGHT
        : BG.ELEVATED;
  const paneFg =
    game.activePane === 'shell' || game.activePane === 'editor'
      ? FG.INVERT_FG
      : FG.BRIGHT;

  x += fb.drawInvertedPlate(x, row, paneLabel, paneBg, paneFg, true) + 1;

  const doneCount = CAMPAIGN_MISSIONS.filter(
    (m) => game.save.completedMissions[m.id]?.completed,
  ).length;
  const progStr = `${doneCount}/${CAMPAIGN_MISSIONS.length} OPS`;
  fb.drawText(x, row, progStr, FG.CYAN, BG.STATUS_BG, ATTR_BOLD);
  x += progStr.length + 2;

  if (game.exFeedback) {
    fb.drawText(x, row, `│ ${game.exFeedback}`, FG.YELLOW, BG.STATUS_BG, ATTR_NONE, w - x - 2);
    return;
  }

  if (touch) {
    const message = game.night.pulseCue || (game.activePane === 'shell' ? 'Tap to type' : 'Swipe to scroll');
    fb.drawText(x, row, message, FG.MUTED, BG.STATUS_BG, ATTR_NONE, w - x - 1);
    return;
  }
  const shortcuts =
    w >= 115
      ? '[Tab] Pane  [Ctrl+Enter] Run/Verify  [Ctrl+K] Palette  [:] Cmd  [F1] Hint  [F2] Layout  [?] Help'
      : '[Tab] Pane  [Ctrl+Enter] Run  [Ctrl+K] Palette  [F1] Hint';
  fb.drawText(x, row, '│ ' + shortcuts, FG.MUTED, BG.STATUS_BG, ATTR_NONE, w - x - 1);
}

import type { CellRect } from '../tui/grid';
import type { LayoutPreset } from '../game/types';
import type { ActivePane } from '../game/store';

export interface WorkspaceLayout {
  readonly compact: boolean;
  readonly topBar: CellRect;
  readonly statusRail: CellRect;
  readonly explorer: CellRect | null;
  readonly editor: CellRect | null;
  readonly shell: CellRect;
  readonly context: CellRect | null;
}

export function computeWorkspaceLayout(
  cols: number,
  rows: number,
  preset: LayoutPreset,
  explorerVisible: boolean,
  touchPane?: ActivePane,
): WorkspaceLayout {
  if (touchPane) {
    const rail = rows >= 10 ? 1 : 0;
    const pane = { col: 0, row: rail, w: cols, h: rows - rail * 2 };
    return {
      compact: true,
      topBar: { col: 0, row: 0, w: cols, h: rail },
      statusRail: { col: 0, row: rows - rail, w: cols, h: rail },
      shell: pane,
      editor: touchPane === 'editor' ? pane : null,
      explorer: touchPane === 'explorer' ? pane : null,
      context: touchPane === 'context' ? pane : null,
    };
  }
  const topH = 2;
  const statusH = 1;
  const bodyRow = topH;
  const bodyH = Math.max(10, rows - topH - statusH);
  const compact = cols < 116;

  const topBar: CellRect = { col: 0, row: 0, w: cols, h: topH };
  const statusRail: CellRect = { col: 0, row: rows - 1, w: cols, h: statusH };

  if (compact) {
    // 2-column responsive layout: left Editor/Shell split, right Context pane (no Explorer)
    const contextW = cols >= 84 ? Math.max(28, Math.floor(cols * 0.34)) : 0;
    const mainW = cols - contextW;
    const editorH = Math.max(7, Math.floor(bodyH * 0.56));
    const shellH = Math.max(5, bodyH - editorH);

    return {
      compact: true,
      topBar,
      statusRail,
      explorer: null,
      editor: { col: 0, row: bodyRow, w: mainW, h: editorH },
      shell: { col: 0, row: bodyRow + editorH, w: mainW, h: shellH },
      context: contextW > 0 ? { col: mainW, row: bodyRow, w: contextW, h: bodyH } : null,
    };
  }

  if (preset === 'FOCUS_CODE') {
    const contextW = Math.max(32, Math.floor(cols * 0.24));
    const mainW = cols - contextW;
    const editorH = Math.max(10, Math.floor(bodyH * 0.68));
    const shellH = Math.max(6, bodyH - editorH);
    return {
      compact: false,
      topBar,
      statusRail,
      explorer: null,
      editor: { col: 0, row: bodyRow, w: mainW, h: editorH },
      shell: { col: 0, row: bodyRow + editorH, w: mainW, h: shellH },
      context: { col: mainW, row: bodyRow, w: contextW, h: bodyH },
    };
  }

  if (preset === 'FOCUS_SHELL') {
    const contextW = Math.max(36, Math.floor(cols * 0.30));
    const mainW = cols - contextW;
    return {
      compact: false,
      topBar,
      statusRail,
      explorer: null,
      editor: null,
      shell: { col: 0, row: bodyRow, w: mainW, h: bodyH },
      context: { col: mainW, row: bodyRow, w: contextW, h: bodyH },
    };
  }

  // DEFAULT desktop 3-column workspace
  const explorerW = explorerVisible ? Math.min(30, Math.max(24, Math.floor(cols * 0.19))) : 0;
  const contextW = Math.min(44, Math.max(32, Math.floor(cols * 0.27)));
  const centerW = Math.max(40, cols - explorerW - contextW);
  const editorH = Math.max(9, Math.floor(bodyH * 0.56));
  const shellH = Math.max(6, bodyH - editorH);

  return {
    compact: false,
    topBar,
    statusRail,
    explorer: explorerW > 0 ? { col: 0, row: bodyRow, w: explorerW, h: bodyH } : null,
    editor: { col: explorerW, row: bodyRow, w: centerW, h: editorH },
    shell: { col: explorerW, row: bodyRow + editorH, w: centerW, h: shellH },
    context: { col: explorerW + centerW, row: bodyRow, w: contextW, h: bodyH },
  };
}

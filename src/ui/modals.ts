import { BG, FG, THEMES } from '../tui/palette';
import { ATTR_BOLD, ATTR_DIM, ATTR_NONE, type AsciiFramebuffer } from '../tui/framebuffer';
import { wrapText } from '../tui/grid';
import type { HitTestRegistry } from '../tui/hitTest';
import { drawModalDimmer, drawScrollbar, drawSliderRow } from '../tui/widgets';
import { CAMPAIGN_MISSIONS } from '../game/campaign';
import { CONTRACT_MISSIONS, SANDBOX_MISSION } from '../game/contracts';
import type { GameEngine } from '../game/store';
import type { RenderMode } from '../render/types';
import { terminalSounds } from '../audio/terminalSounds';
import { getLofiStyleById, LOFI_STYLES } from '../audio/lofiComposer';
import { lofiMusic } from '../audio/lofiEngine';

export interface PaletteCommandItem {
  readonly id: string;
  readonly category: string;
  readonly label: string;
  readonly detail: string;
  readonly previewThemeId?: string;
  readonly swatchHexes?: readonly [string, string, string];
  readonly run: () => void;
}

export function getPaletteItems(game: GameEngine): PaletteCommandItem[] {
  const all: PaletteCommandItem[] = [];

  // 10 Themes with live preview & true-hex swatches
  for (const t of THEMES) {
    const active = game.save.themeId === t.id;
    all.push({
      id: `theme:${t.id}`,
      category: 'THEME',
      label: `${t.name}${active ? ' [ACTIVE]' : ''}`,
      detail: `theme ${t.id}`,
      previewThemeId: t.id,
      swatchHexes: [t.fg[FG.ACCENT], t.fg[FG.CYAN], t.fg[FG.GREEN]],
      run: () => {
        game.setTheme(t.id);
        game.modal = 'none';
        game.exFeedback = `Theme: ${t.name}`;
        terminalSounds.play('adjust');
      },
    });
  }

  // Core tools & settings
  all.push(
    {
      id: 'tool:crt',
      category: 'DISPLAY',
      label: 'CRT Shader & Display Tuner',
      detail: ':crt scanlines grain vignette backend',
      run: () => {
        game.modal = 'crt';
        game.crtRowIndex = 0;
        game.themePreviewId = null;
        game.onThemeChanged?.(game.activeTheme);
      },
    },
    {
      id: 'tool:missions',
      category: 'OPS',
      label: 'Campaign Map (6 Acts · 18 Missions)',
      detail: ':missions map campaign',
      run: () => {
        game.themePreviewId = null;
        game.onThemeChanged?.(game.activeTheme);
        game.executeExCommand('missions');
      },
    },
    {
      id: 'tool:contracts',
      category: 'OPS',
      label: 'Contract Board (6 Challenges)',
      detail: ':contracts bounties speedrun',
      run: () => {
        game.themePreviewId = null;
        game.onThemeChanged?.(game.activeTheme);
        game.executeExCommand('contracts');
      },
    },
    {
      id: 'tool:sandbox',
      category: 'OPS',
      label: 'Sandbox Lab (Free Play)',
      detail: ':sandbox freeplay lab',
      run: () => {
        game.themePreviewId = null;
        game.onThemeChanged?.(game.activeTheme);
        game.loadMission(SANDBOX_MISSION.id);
        game.modal = 'none';
        game.onTransition?.('raster');
      },
    },
    {
      id: 'tool:layout',
      category: 'LAYOUT',
      label: `Cycle Workspace Layout (${game.layout})`,
      detail: ':layout default focus code shell',
      run: () => {
        game.themePreviewId = null;
        game.onThemeChanged?.(game.activeTheme);
        game.exFeedback = `Layout: ${game.cycleLayout()}`;
        game.modal = 'none';
      },
    },
    {
      id: 'tool:vim',
      category: 'EDITOR',
      label: `Toggle Vim Keybindings (${game.vimMode ? 'ON' : 'OFF'})`,
      detail: ':vim editor modal',
      run: () => {
        game.themePreviewId = null;
        game.onThemeChanged?.(game.activeTheme);
        game.exFeedback = game.executeExCommand('vim');
        game.modal = 'none';
      },
    },
    {
      id: 'tool:wrap',
      category: 'EDITOR',
      label: `Toggle Editor Word-Wrap (${game.activeBuffer?.wordWrap ? 'ON' : 'OFF'})`,
      detail: ':wrap alt+z overflow line wrap',
      run: () => {
        game.themePreviewId = null;
        game.onThemeChanged?.(game.activeTheme);
        game.exFeedback = game.executeExCommand('wrap');
        game.modal = 'none';
      },
    },
    {
      id: 'tool:music-deck',
      category: 'MUSIC',
      label: `Lo-Fi Audio Deck (${getLofiStyleById(game.save.music.style).name})`,
      detail: ':music lofi bgm audio deck styles',
      run: () => {
        game.themePreviewId = null;
        game.onThemeChanged?.(game.activeTheme);
        game.modal = 'music';
        game.musicRowIndex = 0;
        game.markDirty();
      },
    },
    ...LOFI_STYLES.map((st) => ({
      id: `music:style:${st.id}`,
      category: 'MUSIC',
      label: `Style ${st.index}: ${st.name} (${st.bpm} BPM · ${st.keyLabel})${game.save.music.style === st.id ? ' [ACTIVE]' : ''}`,
      detail: `music lofi ${st.id} ${st.shortName} ${st.description}`,
      run: () => {
        game.themePreviewId = null;
        game.onThemeChanged?.(game.activeTheme);
        game.setMusicStyle(st.id);
        game.exFeedback = `Lo-Fi Style -> ${st.name} (${st.bpm} BPM)`;
        game.modal = 'none';
        terminalSounds.play('adjust');
      },
    })),
    {
      id: 'tool:music-toggle',
      category: 'MUSIC',
      label: `Toggle Lo-Fi Music (${game.save.music.enabled ? 'PLAYING' : 'PAUSED'})`,
      detail: ':music toggle play pause bgm',
      run: () => {
        game.themePreviewId = null;
        game.onThemeChanged?.(game.activeTheme);
        const on = game.toggleMusic();
        game.exFeedback = on ? 'Lo-Fi Deck PLAYING' : 'Lo-Fi Deck PAUSED';
        game.modal = 'none';
      },
    },
    {
      id: 'tool:ambient',
      category: 'VISUAL',
      label: `Toggle Ambient Backdrop (${game.ambientEnabled ? 'ON' : 'OFF'})`,
      detail: ':ambient rain vhs radar background fx',
      run: () => {
        game.themePreviewId = null;
        game.onThemeChanged?.(game.activeTheme);
        game.exFeedback = game.executeExCommand('ambient');
        game.modal = 'none';
      },
    },
    {
      id: 'tool:sound',
      category: 'AUDIO',
      label: `Toggle Master Sound (${game.save.soundMuted ? 'MUTED' : 'ON'})`,
      detail: ':sound audio sfx mute',
      run: () => {
        game.themePreviewId = null;
        game.onThemeChanged?.(game.activeTheme);
        game.exFeedback = game.executeExCommand('sound');
        game.modal = 'none';
      },
    },
    {
      id: 'tool:backend-gl2',
      category: 'RENDER',
      label: 'Switch Renderer -> WebGL2 Instanced',
      detail: ':backend webgl2 gpu',
      run: () => {
        game.themePreviewId = null;
        game.onThemeChanged?.(game.activeTheme);
        game.exFeedback = game.executeExCommand('backend webgl2');
        game.modal = 'none';
      },
    },
    {
      id: 'tool:backend-c2d',
      category: 'RENDER',
      label: 'Switch Renderer -> Canvas2D Fallback',
      detail: ':backend canvas2d cpu',
      run: () => {
        game.themePreviewId = null;
        game.onThemeChanged?.(game.activeTheme);
        game.exFeedback = game.executeExCommand('backend canvas2d');
        game.modal = 'none';
      },
    },
    {
      id: 'tool:hint',
      category: 'INTEL',
      label: 'Reveal Next Progressive Hint',
      detail: ':hint help stuck',
      run: () => {
        game.themePreviewId = null;
        game.onThemeChanged?.(game.activeTheme);
        game.revealHint();
        game.modal = 'none';
      },
    },
    {
      id: 'tool:export',
      category: 'SAVE',
      label: 'Export Save Data (Base64)',
      detail: ':export backup save',
      run: () => {
        game.themePreviewId = null;
        game.onThemeChanged?.(game.activeTheme);
        game.exFeedback = game.executeExCommand('export');
        game.modal = 'none';
      },
    },
    {
      id: 'tool:reset',
      category: 'OPS',
      label: 'Reset Current Mission Starter Files',
      detail: ':reset-mission restart',
      run: () => {
        game.themePreviewId = null;
        game.onThemeChanged?.(game.activeTheme);
        game.loadMission(game.mission.id, true);
        game.modal = 'none';
        game.onTransition?.('raster');
      },
    },
  );

  // Quick-jump to any campaign mission
  for (const m of CAMPAIGN_MISSIONS) {
    const done = game.save.completedMissions[m.id]?.completed;
    all.push({
      id: `mission:${m.id}`,
      category: `ACT 0${m.act}`,
      label: `${String(m.number).padStart(2, '0')} ${m.codeName} — ${m.title}${done ? ' [✓]' : ''}`,
      detail: `mission ${m.id} act ${m.act}`,
      run: () => {
        game.themePreviewId = null;
        game.onThemeChanged?.(game.activeTheme);
        game.loadMission(m.id, false);
        game.modal = 'none';
        game.onTransition?.('raster');
      },
    });
  }

  const q = game.paletteQuery.trim().toLowerCase();
  if (!q) return all;
  const terms = q.split(/\s+/);
  return all.filter((item) => {
    const hay = `${item.category} ${item.label} ${item.detail}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}

export function renderActiveModal(
  fb: AsciiFramebuffer,
  hits: HitTestRegistry,
  game: GameEngine,
  cursorVisible: boolean,
): void {
  if (game.modal === 'none') return;

  if (game.modal === 'boot') {
    renderBootOverlay(fb, hits, game);
    return;
  }

  drawModalDimmer(fb);

  // Clicking outside modal closes dismissible modals
  const dismissible =
    game.modal === 'palette' ||
    game.modal === 'crt' ||
    game.modal === 'music' ||
    game.modal === 'missions' ||
    game.modal === 'contracts' ||
    game.modal === 'help';
  if (dismissible) {
    hits.register({
      id: 'modal:backdrop',
      col: 0,
      row: 0,
      wCols: fb.cols,
      hRows: fb.rows,
      zIndex: 18,
      cursor: 'default',
      onClick: () => {
        closeModalClean(game);
      },
    });
  }

  switch (game.modal) {
    case 'palette':
      renderPaletteModal(fb, hits, game, cursorVisible);
      break;
    case 'crt':
      renderCrtModal(fb, hits, game);
      break;
    case 'music':
      renderMusicModal(fb, hits, game);
      break;
    case 'missions':
      renderMissionsModal(fb, hits, game);
      break;
    case 'contracts':
      renderContractsModal(fb, hits, game);
      break;
    case 'help':
      renderHelpModal(fb, hits, game);
      break;
    case 'debrief':
      renderDebriefModal(fb, hits, game);
      break;
    case 'burned':
      renderBurnedModal(fb, hits, game);
      break;
    case 'ending':
      renderEndingModal(fb, hits, game);
      break;
  }
}

export function closeModalClean(game: GameEngine): void {
  if (game.themePreviewId !== null) {
    game.themePreviewId = null;
    game.onThemeChanged?.(game.activeTheme);
  }
  game.modal = 'none';
  game.markDirty();
}

function renderBootOverlay(fb: AsciiFramebuffer, hits: HitTestRegistry, game: GameEngine): void {
  fb.clear(BG.VOID, FG.BODY);
  const cols = fb.cols;
  const rows = fb.rows;
  const cx = Math.max(2, Math.floor((cols - 64) / 2));
  const cy = Math.max(2, Math.floor((rows - 18) / 2));

  const logo = [
    ' ██████╗  █████╗ ███████╗███╗   ███╗ ██████╗ ███╗   ██╗   ██╗ ██╗ ███████╗███████╗██████╗  ██████╗ ',
    ' ██╔══██╗██╔══██╗██╔════╝████╗ ████║██╔═══██╗████╗  ██║   ╚═╝ ╚═╝ ╚══███╔╝██╔════╝██╔══██╗██╔═══██╗',
    ' ██║  ██║███████║█████╗  ██╔████╔██║██║   ██║██╔██╗ ██║   ██╗ ██╗   ███╔╝ █████╗  ██████╔╝██║   ██║',
    ' ██║  ██║██╔══██║██╔══╝  ██║╚██╔╝██║██║   ██║██║╚██╗██║   ╚═╝ ╚═╝  ███╔╝  ██╔══╝  ██╔══██╗██║   ██║',
    ' ██████╔╝██║  ██║███████╗██║ ╚═╝ ██║╚██████╔╝██║ ╚████║           ███████╗███████╗██║  ██║╚██████╔╝',
    ' ╚═════╝ ╚═╝  ╚═╝╚══════╝╚═╝     ╚═╝ ╚═════╝ ╚═╝  ╚═══╝           ╚══════╝╚══════╝╚═╝  ╚═╝ ╚═════╝ ',
  ];

  const useWideLogo = cols >= 104;
  if (useWideLogo) {
    const lx = Math.max(1, Math.floor((cols - logo[0].length) / 2));
    logo.forEach((line, i) => {
      fb.drawText(lx, cy + i, line, i < 3 ? FG.ACCENT : FG.BRIGHT, BG.VOID, ATTR_BOLD);
    });
  } else {
    fb.drawInvertedPlate(cx, cy + 1, '  DAEMON://ZERO  ', BG.ACCENT, FG.INVERT_FG, true, cols - cx - 2);
    fb.drawText(cx, cy + 3, 'A TypeScript & Shell Intrusion Thriller', FG.CYAN, BG.VOID, ATTR_BOLD, cols - cx - 2);
  }

  const bootLines = [
    { at: 0.05, tag: '[ OK ]', fg: FG.GREEN, text: 'Mounting encrypted container /dev/nullvec -> /home/kvale' },
    { at: 0.22, tag: '[ OK ]', fg: FG.GREEN, text: 'Initializing Canvas TUI framebuffer & procedural glyph atlas' },
    { at: 0.40, tag: '[ OK ]', fg: FG.GREEN, text: 'Booting in-browser TypeScript 5.8 strict compiler & sandbox' },
    { at: 0.58, tag: '[ OK ]', fg: FG.GREEN, text: 'Compiling SIEVE live packet-evasion engine' },
    { at: 0.74, tag: '[WARN]', fg: FG.YELLOW, text: 'Orphan process detected: PID 0000 (daemon0) — memory signature matches host' },
    { at: 0.88, tag: '[ >> ]', fg: FG.ACCENT, text: 'HELLO, FRIEND. SESSION READY.' },
  ];

  const listTop = cy + 8;
  for (let i = 0; i < bootLines.length; i++) {
    const bl = bootLines[i];
    if (game.bootProgress >= bl.at) {
      fb.drawText(cx, listTop + i, bl.tag, bl.fg, BG.VOID, ATTR_BOLD);
      fb.drawText(cx + 7, listTop + i, bl.text, bl.at > 0.8 ? FG.BRIGHT : FG.BODY, BG.VOID, bl.at > 0.8 ? ATTR_BOLD : ATTR_NONE, Math.max(8, cols - cx - 9));
    }
  }

  const barW = Math.min(58, Math.max(12, cols - cx * 2));
  fb.drawProgressBar(cx, listTop + 7, barW, game.bootProgress, FG.ACCENT, FG.GHOST, BG.VOID);
  fb.drawText(cx, listTop + 9, 'Press ANY KEY or CLICK anywhere to skip boot...', FG.MUTED, BG.VOID, ATTR_DIM, Math.max(10, cols - cx - 2));

  hits.register({
    id: 'boot:skip',
    col: 0,
    row: 0,
    wCols: cols,
    hRows: rows,
    zIndex: 30,
    cursor: 'pointer',
    onClick: () => {
      game.bootProgress = 1;
      game.modal = 'none';
      game.onTransition?.('raster');
      terminalSounds.play('flyback');
      game.markDirty();
    },
  });
}

function renderPaletteModal(
  fb: AsciiFramebuffer,
  hits: HitTestRegistry,
  game: GameEngine,
  cursorVisible: boolean,
): void {
  const w = Math.min(fb.cols, 76, Math.max(46, fb.cols - 8));
  const h = Math.min(fb.rows, 24, Math.max(14, fb.rows - 6));
  const col = Math.floor((fb.cols - w) / 2);
  const row = Math.floor((fb.rows - h) / 2);

  fb.drawBox(col, row, w, h, FG.ACCENT, BG.SURFACE, 'double', 'COMMAND PALETTE (Ctrl+K)', FG.ACCENT);

  // Stop backdrop clicks inside modal
  hits.register({ id: 'modal:body', col, row, wCols: w, hRows: h, zIndex: 20, cursor: 'default', onClick: () => {} });

  // Search box
  const searchRow = row + (h < 10 ? 1 : 2);
  fb.fillRect(col + 2, searchRow, w - 4, 1, BG.WELL, FG.BRIGHT);
  fb.drawText(col + 3, searchRow, '> ' + game.paletteQuery, FG.BRIGHT, BG.WELL, ATTR_BOLD, w - 8);
  if (cursorVisible) {
    const cx = Math.min(col + w - 4, col + 5 + game.paletteQuery.length);
    fb.setCell(cx, searchRow, 0x2588, FG.ACCENT, BG.WELL);
  }
  if (h >= 10) fb.drawRule(col + 1, row + 3, w - 2, FG.BORDER, 0x2500, BG.SURFACE);

  const items = getPaletteItems(game);
  const listTop = row + (h < 10 ? 2 : 4);
  const listH = Math.max(1, h - (h < 10 ? 3 : 6));
  if (items.length === 0) {
    fb.drawText(col + 3, listTop + 1, 'No matching commands or themes.', FG.MUTED, BG.SURFACE);
  } else {
    game.paletteIndex = Math.max(0, Math.min(items.length - 1, game.paletteIndex));
    const scrollStart = Math.max(0, Math.min(items.length - listH, game.paletteIndex - Math.floor(listH / 2)));

    // Sync live theme preview for selected item
    const curSel = items[game.paletteIndex];
    if (curSel?.previewThemeId && game.themePreviewId !== curSel.previewThemeId) {
      game.themePreviewId = curSel.previewThemeId;
      game.onThemeChanged?.(game.activeTheme);
    }

    for (let i = 0; i < listH; i++) {
      const idx = scrollStart + i;
      const item = items[idx];
      if (!item) break;
      const r = listTop + i;
      const selected = idx === game.paletteIndex;
      const bg = selected ? BG.ACCENT : BG.SURFACE;
      fb.fillRect(col + 2, r, w - 5, 1, bg, selected ? FG.INVERT_FG : FG.BODY);

      const catStr = item.category.padEnd(8, ' ');
      fb.drawText(col + 3, r, catStr, selected ? FG.INVERT_FG : FG.CYAN, bg, ATTR_BOLD);
      fb.drawText(
        col + 12,
        r,
        item.label,
        selected ? FG.INVERT_FG : FG.BRIGHT,
        bg,
        selected ? ATTR_BOLD : ATTR_NONE,
        w - 24,
      );

      // True-hex theme swatches rendered natively on canvas
      if (item.swatchHexes) {
        const sx = col + w - 10;
        fb.addSwatch(sx, r, item.swatchHexes[0], 2);
        fb.addSwatch(sx + 2, r, item.swatchHexes[1], 2);
        fb.addSwatch(sx + 4, r, item.swatchHexes[2], 2);
      }

      hits.register({
        id: `pal:${idx}`,
        col: col + 2,
        row: r,
        wCols: w - 5,
        hRows: 1,
        zIndex: 25,
        cursor: 'pointer',
        onClick: () => {
          item.run();
          game.markDirty();
        },
        onHover: () => {
          if (game.paletteIndex !== idx) {
            game.paletteIndex = idx;
            if (item.previewThemeId) {
              game.themePreviewId = item.previewThemeId;
              game.onThemeChanged?.(game.activeTheme);
            }
            game.markDirty();
          }
        },
      });
    }

    drawScrollbar(fb, col + w - 2, listTop, listH, scrollStart, listH, items.length, BG.SURFACE);
  }

  if (h >= 10) fb.drawText(col + 2, row + h - 2, '↑/↓ Navigate   Enter Select   F10 Cancel   Type to filter themes & ops', FG.MUTED, BG.SURFACE, ATTR_DIM, w - 4);
}

function renderCrtModal(fb: AsciiFramebuffer, hits: HitTestRegistry, game: GameEngine): void {
  const w = Math.min(fb.cols, 68, Math.max(48, fb.cols - 8));
  const h = 19;
  const col = Math.floor((fb.cols - w) / 2);
  const row = Math.floor((fb.rows - h) / 2);

  fb.drawBox(col, row, w, h, FG.CYAN, BG.SURFACE, 'double', 'CRT SHADER & DISPLAY TUNER (:crt)', FG.CYAN);
  hits.register({ id: 'modal:body', col, row, wCols: w, hRows: h, zIndex: 20, cursor: 'default', onClick: () => {} });

  const crt = game.crtSettings;
  let y = row + 2;

  const toggleRow = (idx: number, label: string, valueStr: string, onToggle: () => void) => {
    const sel = game.crtRowIndex === idx;
    const bg = sel ? BG.ELEVATED : BG.SURFACE;
    fb.fillRect(col + 2, y, w - 4, 1, bg, FG.BODY);
    fb.drawText(col + 3, y, (sel ? '▸ ' : '  ') + label.padEnd(20, ' '), sel ? FG.BRIGHT : FG.BODY, bg, sel ? ATTR_BOLD : ATTR_NONE);
    fb.drawText(col + 26, y, `[ ${valueStr} ]`, sel ? FG.ACCENT : FG.CYAN, bg, ATTR_BOLD);
    hits.register({
      id: `crt:row:${idx}`,
      col: col + 2,
      row: y,
      wCols: w - 4,
      hRows: 1,
      zIndex: 25,
      cursor: 'pointer',
      onClick: () => {
        game.crtRowIndex = idx;
        onToggle();
        game.persistSave();
        terminalSounds.play('adjust');
        game.markDirty();
      },
    });
    y++;
  };

  toggleRow(0, 'CRT Overlay', crt.enabled ? 'ENABLED' : 'DISABLED', () => {
    crt.enabled = !crt.enabled;
  });

  drawSliderRow(fb, hits, 'scanlines', col + 2, y++, w - 4, 'Scanlines', crt.scanlines, 0, 100, '%', game.crtRowIndex === 1, (v) => {
    game.crtRowIndex = 1;
    crt.scanlines = v;
    game.persistSave();
    game.markDirty();
  });
  drawSliderRow(fb, hits, 'pitch', col + 2, y++, w - 4, 'Line Pitch', crt.pitch, 2, 8, 'px', game.crtRowIndex === 2, (v) => {
    game.crtRowIndex = 2;
    crt.pitch = v;
    game.persistSave();
    game.markDirty();
  });
  drawSliderRow(fb, hits, 'grain', col + 2, y++, w - 4, 'Film Grain', crt.grain, 0, 100, '%', game.crtRowIndex === 3, (v) => {
    game.crtRowIndex = 3;
    crt.grain = v;
    game.persistSave();
    game.markDirty();
  });
  drawSliderRow(fb, hits, 'vignette', col + 2, y++, w - 4, 'Vignette', crt.vignette, 0, 100, '%', game.crtRowIndex === 4, (v) => {
    game.crtRowIndex = 4;
    crt.vignette = v;
    game.persistSave();
    game.markDirty();
  });
  drawSliderRow(fb, hits, 'glitches', col + 2, y++, w - 4, 'Glitches', crt.glitches, 0, 100, '%', game.crtRowIndex === 5, (v) => {
    game.crtRowIndex = 5;
    crt.glitches = v;
    game.persistSave();
    game.markDirty();
  });
  drawSliderRow(fb, hits, 'tint', col + 2, y++, w - 4, 'Phosphor Tint', crt.tint, 0, 100, '%', game.crtRowIndex === 6, (v) => {
    game.crtRowIndex = 6;
    crt.tint = v;
    game.persistSave();
    game.markDirty();
  });

  y++;
  toggleRow(7, 'Tint Mode', crt.tintMode.toUpperCase(), () => {
    const order: Array<'primary' | 'alternate' | 'mono'> = ['primary', 'alternate', 'mono'];
    crt.tintMode = order[(order.indexOf(crt.tintMode) + 1) % order.length];
  });
  toggleRow(8, 'Reduced Motion', crt.reducedMotion ? 'ON' : 'OFF', () => {
    crt.reducedMotion = !crt.reducedMotion;
  });
  toggleRow(9, 'Render Backend', game.renderMode.toUpperCase(), () => {
    const order: RenderMode[] = ['auto', 'webgl2', 'canvas2d'];
    const next = order[(order.indexOf(game.renderMode) + 1) % order.length];
    game.renderMode = next;
    game.onBackendRequested?.(next);
  });

  fb.drawText(col + 3, row + h - 3, '↑/↓ Select  ←/→ Slide  Enter Toggle  F10 Close', FG.MUTED, BG.SURFACE, ATTR_DIM, w - 6);
  const closeBtn = ' [CLOSE] ';
  fb.drawText(col + w - closeBtn.length - 3, row + h - 2, closeBtn, FG.INVERT_FG, BG.ACCENT, ATTR_BOLD);
  hits.register({
    id: 'crt:close',
    col: col + w - closeBtn.length - 3,
    row: row + h - 2,
    wCols: closeBtn.length,
    hRows: 1,
    zIndex: 25,
    cursor: 'pointer',
    onClick: () => closeModalClean(game),
  });
}

function renderMusicModal(fb: AsciiFramebuffer, hits: HitTestRegistry, game: GameEngine): void {
  const w = Math.min(fb.cols, 74, Math.max(52, fb.cols - 6));
  const compact = fb.rows < 23;
  const h = compact ? 18 : 23;
  const col = Math.floor((fb.cols - w) / 2);
  const row = Math.floor((fb.rows - h) / 2);

  const music = game.save.music;
  const activeStyle = getLofiStyleById(music.style);
  const isPlaying = lofiMusic.isPlaying();
  const isArmed = music.enabled && !game.save.soundMuted && music.volume > 0;
  const stateLabel = isPlaying ? 'LIVE' : isArmed ? 'READY' : 'PAUSED';

  fb.drawBox(
    col,
    row,
    w,
    h,
    FG.CYAN,
    BG.SURFACE,
    'double',
    `♪ LO-FI AUDIO DECK (:music) · ${stateLabel}`,
    FG.CYAN,
  );
  hits.register({ id: 'modal:body', col, row, wCols: w, hRows: h, zIndex: 20, cursor: 'default', onClick: () => {} });

  let y = row + 2;

  // 1. Live Braille Audio Spectrum Visualizer
  const specW = Math.max(20, w - 6);
  const specH = compact ? 1 : 3;
  const headerInfo = `♪ ${activeStyle.name.toUpperCase()}  ·  ${activeStyle.bpm} BPM  ·  ${activeStyle.keyLabel}  ·  BAR ${String(lofiMusic.getCurrentBar() + 1).padStart(2, '0')}`;
  fb.drawText(col + 3, y, headerInfo, isArmed ? FG.ACCENT : FG.MUTED, BG.SURFACE, ATTR_BOLD, specW);
  y++;

  const spectrum = lofiMusic.getSpectrum(Math.min(48, specW), Date.now());
  fb.fillRect(col + 3, y, specW, specH, BG.WELL, FG.GHOST);
  fb.drawBrailleChart(
    col + 3,
    y,
    specW,
    specH,
    spectrum,
    isPlaying ? FG.CYAN : isArmed ? FG.ACCENT_ALT : FG.GHOST,
    BG.WELL,
    1,
  );
  y += specH + 1;

  // 2. 3 Selectable Procedural Lo-Fi Styles
  fb.drawText(col + 3, y, '▸ SELECT PROCEDURAL LO-FI STYLE (1 / 2 / 3)', FG.MUTED, BG.SURFACE, ATTR_BOLD, w - 6);
  y++;

  LOFI_STYLES.forEach((st, idx) => {
    const isSelRow = game.musicRowIndex === idx;
    const isCurrent = music.style === st.id;
    const rowBg = isSelRow ? BG.ELEVATED : BG.SURFACE;
    fb.fillRect(col + 2, y, w - 4, compact ? 1 : 2, rowBg, FG.BODY);

    const prefix = isSelRow ? '▸ ' : '  ';
    const badge = isCurrent ? (isArmed ? '[PLAYING]' : '[ACTIVE]') : `[${st.index}]`;
    const mainLabel = `${prefix}[${st.index}] ${st.name.padEnd(15, ' ')} ${st.bpm} BPM · ${st.keyLabel}`;
    fb.drawText(
      col + 3,
      y,
      mainLabel,
      isCurrent ? FG.ACCENT : isSelRow ? FG.BRIGHT : FG.BODY,
      rowBg,
      isCurrent || isSelRow ? ATTR_BOLD : ATTR_NONE,
      w - badge.length - 7,
    );
    fb.drawText(
      col + w - 3 - badge.length,
      y,
      badge,
      isCurrent ? FG.GREEN : FG.MUTED,
      rowBg,
      isCurrent ? ATTR_BOLD : ATTR_NONE,
    );
    if (!compact) fb.drawText(col + 7, y + 1, st.description, FG.MUTED, rowBg, ATTR_DIM, w - 10);

    hits.register({
      id: `music:style:${idx}`,
      col: col + 2,
      row: y,
      wCols: w - 4,
      hRows: compact ? 1 : 2,
      zIndex: 25,
      cursor: 'pointer',
      onClick: () => {
        game.musicRowIndex = idx;
        game.setMusicStyle(st.id);
        terminalSounds.play('adjust');
      },
      onHover: () => {
        if (game.musicRowIndex !== idx) {
          game.musicRowIndex = idx;
          game.markDirty();
        }
      },
    });
    y += compact ? 1 : 2;
  });

  y++;

  // 3. Playback Toggle + Volume & Crackle Sliders + SFX Toggle
  const toggleRow = (idx: number, label: string, valueStr: string, valFg: number, onToggle: () => void) => {
    const sel = game.musicRowIndex === idx;
    const bg = sel ? BG.ELEVATED : BG.SURFACE;
    fb.fillRect(col + 2, y, w - 4, 1, bg, FG.BODY);
    fb.drawText(col + 3, y, (sel ? '▸ ' : '  ') + label.padEnd(16, ' '), sel ? FG.BRIGHT : FG.BODY, bg, sel ? ATTR_BOLD : ATTR_NONE, 18);
    fb.drawText(col + 22, y, `[ ${valueStr} ]`, valFg, bg, ATTR_BOLD, w - 25);
    hits.register({
      id: `music:row:${idx}`,
      col: col + 2,
      row: y,
      wCols: w - 4,
      hRows: 1,
      zIndex: 25,
      cursor: 'pointer',
      onClick: () => {
        game.musicRowIndex = idx;
        onToggle();
        terminalSounds.play('adjust');
      },
    });
    y++;
  };

  toggleRow(
    3,
    'Lo-Fi Deck',
    isArmed ? 'PLAYING' : 'PAUSED',
    isArmed ? FG.GREEN : FG.YELLOW,
    () => {
      game.toggleMusic();
    },
  );

  drawSliderRow(
    fb,
    hits,
    'music-vol',
    col + 2,
    y++,
    w - 4,
    'Music Volume',
    music.volume,
    0,
    100,
    '%',
    game.musicRowIndex === 4,
    (v) => {
      game.musicRowIndex = 4;
      game.setMusicVolume(v);
    },
  );

  drawSliderRow(
    fb,
    hits,
    'music-crackle',
    col + 2,
    y++,
    w - 4,
    'Tape & Rain',
    music.crackle,
    0,
    100,
    '%',
    game.musicRowIndex === 5,
    (v) => {
      game.musicRowIndex = 5;
      game.setMusicCrackle(v);
    },
  );

  toggleRow(
    6,
    'Master Audio',
    game.save.soundMuted ? 'MUTED' : 'ACTIVE',
    game.save.soundMuted ? FG.RED : FG.CYAN,
    () => {
      game.toggleSound();
    },
  );

  fb.drawText(
    col + 3,
    row + h - 2,
    '1/2/3 Style  ↑/↓ Row  ←/→ Slide  Space Play  F10 Close',
    FG.MUTED,
    BG.SURFACE,
    ATTR_DIM,
    w - 16,
  );
  const closeBtn = ' [CLOSE] ';
  fb.drawText(col + w - closeBtn.length - 3, row + h - 2, closeBtn, FG.INVERT_FG, BG.ACCENT, ATTR_BOLD);
  hits.register({
    id: 'music:close',
    col: col + w - closeBtn.length - 3,
    row: row + h - 2,
    wCols: closeBtn.length,
    hRows: 1,
    zIndex: 25,
    cursor: 'pointer',
    onClick: () => closeModalClean(game),
  });
}

function renderMissionsModal(fb: AsciiFramebuffer, hits: HitTestRegistry, game: GameEngine): void {
  const w = Math.min(fb.cols, 86, Math.max(54, fb.cols - 6));
  const h = Math.min(fb.rows, 26, Math.max(18, fb.rows - 4));
  const col = Math.floor((fb.cols - w) / 2);
  const row = Math.floor((fb.rows - h) / 2);

  const doneCount = CAMPAIGN_MISSIONS.filter((m) => game.save.completedMissions[m.id]?.completed).length;
  const title = `CAMPAIGN MAP · ${doneCount}/18 OPS · ENDINGS ${game.save.unlockedEndings.length}/3`;
  fb.drawBox(col, row, w, h, FG.ACCENT, BG.SURFACE, 'double', title, FG.ACCENT);
  hits.register({ id: 'modal:body', col, row, wCols: w, hRows: h, zIndex: 20, cursor: 'default', onClick: () => {} });

  const listTop = row + 2;
  const listH = Math.max(6, h - 5);
  game.modalSelection = Math.max(0, Math.min(CAMPAIGN_MISSIONS.length - 1, game.modalSelection));
  const scrollStart = Math.max(
    0,
    Math.min(CAMPAIGN_MISSIONS.length - listH, game.modalSelection - Math.floor(listH / 2)),
  );

  for (let i = 0; i < listH; i++) {
    const idx = scrollStart + i;
    const m = CAMPAIGN_MISSIONS[idx];
    if (!m) break;
    const r = listTop + i;
    const sel = idx === game.modalSelection;
    const prog = game.save.completedMissions[m.id];
    const isCur = m.id === game.mission.id;
    const bg = sel ? BG.ACCENT : BG.SURFACE;
    fb.fillRect(col + 2, r, w - 5, 1, bg, sel ? FG.INVERT_FG : FG.BODY);

    const statusIcon = prog?.completed ? '✓' : isCur ? '▶' : '○';
    const actTag = `A${m.act}`;
    const rankStr = prog?.completed ? `[${prog.bestRank}] ${prog.bestTimeSec}s` : isCur ? '[ACTIVE]' : '';
    const leftText = `${statusIcon} ${actTag} · ${String(m.number).padStart(2, '0')} ${m.codeName.padEnd(19, ' ')} ${m.title}`;
    fb.drawText(
      col + 3,
      r,
      leftText,
      sel ? FG.INVERT_FG : prog?.completed ? FG.GREEN : isCur ? FG.ACCENT : FG.BRIGHT,
      bg,
      sel || isCur ? ATTR_BOLD : ATTR_NONE,
      w - 22,
    );
    if (rankStr) {
      fb.drawText(
        col + w - 4 - rankStr.length,
        r,
        rankStr,
        sel ? FG.INVERT_FG : prog?.completed ? FG.CYAN : FG.YELLOW,
        bg,
      );
    }

    hits.register({
      id: `map:m:${idx}`,
      col: col + 2,
      row: r,
      wCols: w - 5,
      hRows: 1,
      zIndex: 25,
      cursor: 'pointer',
      onClick: () => {
        terminalSounds.play('navigate');
        game.loadMission(m.id, false);
        game.modal = 'none';
        game.onTransition?.('raster');
      },
      onHover: () => {
        if (game.modalSelection !== idx) {
          game.modalSelection = idx;
          game.markDirty();
        }
      },
    });
  }

  drawScrollbar(fb, col + w - 2, listTop, listH, scrollStart, listH, CAMPAIGN_MISSIONS.length, BG.SURFACE);

  // Footer quick buttons for Contract Board & Sandbox Lab
  const footRow = row + h - 2;
  const contractBtn = w < 44 ? ' [CONTRACTS] ' : ' [CONTRACT BOARD (6)] ';
  const sandboxBtn = ' [SANDBOX LAB] ';
  const conHover = hits.hoveredId === 'map:contracts';
  fb.drawText(
    col + 2,
    footRow,
    contractBtn,
    conHover ? FG.INVERT_FG : FG.ACCENT,
    conHover ? BG.ACCENT : BG.ELEVATED,
    ATTR_BOLD,
  );
  hits.register({
    id: 'map:contracts',
    col: col + 2,
    row: footRow,
    wCols: contractBtn.length,
    hRows: 1,
    zIndex: 25,
    cursor: 'pointer',
    onClick: () => {
      terminalSounds.play('navigate');
      game.modal = 'contracts';
      game.modalSelection = 0;
      game.markDirty();
    },
  });

  const sbCol = col + 3 + contractBtn.length;
  const sbHover = hits.hoveredId === 'map:sandbox';
  fb.drawText(
    sbCol,
    footRow,
    sandboxBtn,
    sbHover ? FG.INVERT_FG : FG.CYAN,
    sbHover ? BG.ACCENT : BG.ELEVATED,
    ATTR_BOLD,
  );
  hits.register({
    id: 'map:sandbox',
    col: sbCol,
    row: footRow,
    wCols: sandboxBtn.length,
    hRows: 1,
    zIndex: 25,
    cursor: 'pointer',
    onClick: () => {
      terminalSounds.play('navigate');
      game.loadMission(SANDBOX_MISSION.id);
      game.modal = 'none';
      game.onTransition?.('raster');
    },
  });

  if (col + w - 28 > sbCol + sandboxBtn.length + 1) {
    fb.drawText(col + w - 28, footRow, 'Enter: Launch   F10: Close', FG.MUTED, BG.SURFACE, ATTR_DIM);
  }
}

function renderContractsModal(fb: AsciiFramebuffer, hits: HitTestRegistry, game: GameEngine): void {
  const items = [...CONTRACT_MISSIONS, SANDBOX_MISSION];
  const w = Math.min(fb.cols, 82, Math.max(52, fb.cols - 8));
  const h = Math.min(fb.rows, 20, items.length * 2 + 6);
  const col = Math.floor((fb.cols - w) / 2);
  const row = Math.floor((fb.rows - h) / 2);

  fb.drawBox(col, row, w, h, FG.CYAN, BG.SURFACE, 'double', 'CONTRACT BOARD & SANDBOX LAB', FG.CYAN);
  hits.register({ id: 'modal:body', col, row, wCols: w, hRows: h, zIndex: 20, cursor: 'default', onClick: () => {} });

  game.modalSelection = Math.max(0, Math.min(items.length - 1, game.modalSelection));
  let y = row + 2;

  items.forEach((m, idx) => {
    if (y >= row + h - 3) return;
    const sel = idx === game.modalSelection;
    const prog = game.save.completedMissions[m.id];
    const bg = sel ? BG.ACCENT : BG.SURFACE;
    fb.fillRect(col + 2, y, w - 4, 1, bg, sel ? FG.INVERT_FG : FG.BODY);
    const badge = m.isSandbox ? 'LAB' : prog?.completed ? '✓  ' : '○  ';
    const title = `${badge} ${m.codeName.padEnd(16, ' ')} ${m.title}`;
    fb.drawText(col + 3, y, title, sel ? FG.INVERT_FG : prog?.completed ? FG.GREEN : FG.BRIGHT, bg, ATTR_BOLD, w - 20);
    if (prog?.completed) {
      const stat = `${prog.bestRank} ${prog.bestTimeSec}s`;
      fb.drawText(col + w - 3 - stat.length, y, stat, sel ? FG.INVERT_FG : FG.CYAN, bg);
    }
    hits.register({
      id: `con:${idx}`,
      col: col + 2,
      row: y,
      wCols: w - 4,
      hRows: 1,
      zIndex: 25,
      cursor: 'pointer',
      onClick: () => {
        terminalSounds.play('navigate');
        game.loadMission(m.id, false);
        game.modal = 'none';
        game.onTransition?.('raster');
      },
      onHover: () => {
        if (game.modalSelection !== idx) {
          game.modalSelection = idx;
          game.markDirty();
        }
      },
    });
    y++;
    if (y < row + h - 3) {
      fb.drawText(col + 7, y, m.brief.split('\n')[0] ?? '', FG.MUTED, BG.SURFACE, ATTR_DIM, w - 10);
      y++;
    }
  });

  fb.drawText(col + 3, row + h - 2, '↑/↓ Select   Enter Launch Contract   F10 Close', FG.MUTED, BG.SURFACE, ATTR_DIM);
}

function renderHelpModal(fb: AsciiFramebuffer, hits: HitTestRegistry, game: GameEngine): void {
  const w = Math.min(90, fb.cols - 4);
  const innerW = w - 6;
  const workflow = [
    '1. Read INTEL objectives on the right pane (click tabs for COMMS/PKT/DOCS).',
    '2. Use the BASH SHELL (bottom-center) to recon files, logs, git, & remote hosts.',
    '3. Write real TypeScript or SIEVE code in the EDITOR (top-center).',
    '4. Press Ctrl+Enter (or click RUN) to compile, run & verify against live targets.',
  ];
  const keys = [
    ['Tab / Shift+Tab', 'Cycle active pane'],
    ['Ctrl+K', 'Command Palette & Themes'],
    ['Ctrl+Enter', 'Run & Verify code'],
    ['Ctrl+Space', 'TS Autocomplete'],
    ['Alt+Z / [WRAP]', 'Toggle Editor Wrap'],
    ['[FMT]', 'Pretty-print JSON/JSONL'],
    ['Ctrl+S / Ctrl+/', 'Save / Toggle comment'],
    ['Shift+Wheel', 'Horizontal editor scroll'],
    ['F1 / F2 / F5', 'Hint / Layout / Reset'],
    ['F3 / F4 / F6', 'Apartment / Network / Evidence'],
    ['F7 / F8', 'Toolkit / Go live'],
    [':', 'Inline Ex command bar'],
  ];
  const lines = ['WORKFLOW', ...workflow.flatMap((item) => wrapText(item, innerW)), '', 'ESSENTIAL KEYS'];
  const columns = innerW >= 78 ? 2 : 1;
  const gap = 2;
  const columnW = Math.floor((innerW - (columns - 1) * gap) / columns);
  const keyW = Math.max(...keys.map(([key]) => key.length)) + 2;
  for (let i = 0; i < keys.length; i += columns) {
    const cells = keys.slice(i, i + columns).map(([key, description]) =>
      wrapText(description, columnW - keyW).map((part, line) =>
        (line === 0 ? key : '').padEnd(keyW) + part),
    );
    for (let row = 0; row < Math.max(...cells.map((cell) => cell.length)); row++) {
      lines.push(cells.map((cell) => (cell[row] ?? '').padEnd(columnW)).join(' '.repeat(gap)).trimEnd());
    }
  }
  lines.push('', 'EX COMMANDS (:)', ...wrapText(
    ':theme <id> | :crt | :music [1|2|3] | :missions | :wrap | :fmt | :vim | :sound', innerW,
  ));

  const h = Math.min(fb.rows - 4, lines.length + 5);
  const visible = h - 5;
  const col = Math.floor((fb.cols - w) / 2);
  const row = Math.floor((fb.rows - h) / 2);
  const maxScroll = lines.length - visible;
  game.helpScroll = Math.max(0, Math.min(maxScroll, game.helpScroll));
  fb.drawBox(col, row, w, h, FG.ACCENT, BG.SURFACE, 'double', 'OPERATOR MANUAL & KEYBINDINGS', FG.ACCENT);
  hits.register({
    id: 'modal:body', col, row, wCols: w, hRows: h, zIndex: 20, cursor: 'default', onClick: () => {},
    onWheel: (dy) => { game.helpScroll += 3 * Math.sign(dy); game.markDirty(); },
  });
  lines.slice(game.helpScroll, game.helpScroll + visible).forEach((line, i) => {
    const heading = ['WORKFLOW', 'ESSENTIAL KEYS', 'EX COMMANDS (:)'].includes(line);
    fb.drawText(col + 3, row + 2 + i, line, heading ? FG.CYAN : FG.BODY, BG.SURFACE, heading ? ATTR_BOLD : ATTR_NONE, innerW);
  });
  if (maxScroll > 0) fb.drawText(col + 3, row + h - 2, '↑/↓ Scroll', FG.MUTED, BG.SURFACE);

  const closeBtn = ' [CLOSE (F10)] ';
  fb.drawText(col + w - closeBtn.length - 3, row + h - 2, closeBtn, FG.INVERT_FG, BG.ACCENT, ATTR_BOLD);
  hits.register({
    id: 'help:close',
    col: col + w - closeBtn.length - 3,
    row: row + h - 2,
    wCols: closeBtn.length,
    hRows: 1,
    zIndex: 25,
    cursor: 'pointer',
    onClick: () => closeModalClean(game),
  });
}

function renderDebriefModal(fb: AsciiFramebuffer, hits: HitTestRegistry, game: GameEngine): void {
  const d = game.debrief;
  if (!d) return;
  const w = Math.min(fb.cols, 72, Math.max(48, fb.cols - 8));
  const h = Math.min(w < 60 ? 28 : 20, fb.rows - 2);
  const col = Math.floor((fb.cols - w) / 2);
  const row = Math.floor((fb.rows - h) / 2);

  fb.drawBox(col, row, w, h, FG.GREEN, BG.SURFACE, 'double', 'OPERATION COMPLETE', FG.GREEN);
  hits.register({ id: 'modal:body', col, row, wCols: w, hRows: h, zIndex: 20, cursor: 'default', onClick: () => {} });

  let y = row + 2;
  fb.drawInvertedPlate(col + 3, y, `${d.mission.codeName} — ${d.mission.title}`, BG.ACCENT, FG.INVERT_FG, true, w - 6);
  y += 2;

  const rankFg = d.rank === 'GHOST' ? FG.GREEN : d.rank === 'PHANTOM' ? FG.CYAN : d.rank === 'CLEAN' ? FG.YELLOW : FG.RED;
  const statsStr = `STEALTH RANK: ${d.rank}   TIME: ${d.elapsedSec}s   MAX TRACE: ${d.maxTrace}%   HINTS: ${d.hintsUsed}`;
  for (const sl of wrapText(statsStr, w - 6)) {
    fb.drawText(col + 3, y, sl, rankFg, BG.SURFACE, ATTR_BOLD, w - 6);
    y++;
  }
  y += 1;

  fb.drawRule(col + 2, y, w - 4, FG.BORDER, 0x2500, BG.SURFACE);
  y += 1;

  for (const dl of d.mission.debriefLines) {
    for (const wl of wrapText(dl, w - 6)) {
      if (y >= row + h - 4) break;
      fb.drawText(col + 3, y, wl, FG.BRIGHT, BG.SURFACE, ATTR_NONE, w - 6);
      y++;
    }
  }

  const nextLabel = d.nextMissionId ? ' [ENTER: NEXT OP] ' : ' [ENTER: CONTRACTS] ';
  const btnCol = col + 3;
  const btnRow = row + h - 2;
  fb.drawText(btnCol, btnRow, nextLabel, FG.INVERT_FG, BG.ACCENT, ATTR_BOLD, w - 6);
  hits.register({
    id: 'debrief:next',
    col: btnCol,
    row: btnRow,
    wCols: nextLabel.length,
    hRows: 1,
    zIndex: 25,
    cursor: 'pointer',
    onClick: () => {
      terminalSounds.play('flyback');
      if (d.nextMissionId) {
        game.loadMission(d.nextMissionId, false);
        game.modal = 'none';
        game.onTransition?.('raster');
      } else {
        game.modal = 'contracts';
        game.modalSelection = 0;
        game.markDirty();
      }
    },
  });

  const stayBtn = ' [STAY IN SHELL] ';
  const stayCol = btnCol + nextLabel.length + 2;
  if (stayCol + stayBtn.length <= col + w - 2) {
    fb.drawText(stayCol, btnRow, stayBtn, FG.MUTED, BG.ELEVATED);
    hits.register({
      id: 'debrief:stay',
      col: stayCol,
      row: btnRow,
      wCols: stayBtn.length,
      hRows: 1,
      zIndex: 25,
      cursor: 'pointer',
      onClick: () => closeModalClean(game),
    });
  }
}

function renderBurnedModal(fb: AsciiFramebuffer, hits: HitTestRegistry, game: GameEngine): void {
  const w = Math.min(fb.cols, 68, Math.max(46, fb.cols - 8));
  const h = 14;
  const col = Math.floor((fb.cols - w) / 2);
  const row = Math.floor((fb.rows - h) / 2);

  fb.drawBox(col, row, w, h, FG.RED, BG.SURFACE, 'double', 'CONNECTION SEVERED · TRACE 100%', FG.RED);
  hits.register({ id: 'modal:body', col, row, wCols: w, hRows: h, zIndex: 20, cursor: 'default', onClick: () => {} });

  fb.drawText(col + 3, row + 2, 'SIREN INCIDENT RESPONSE LOCKED YOUR RELAY IP.', FG.RED, BG.SURFACE, ATTR_BOLD, w - 6);
  fb.drawText(col + 3, row + 4, 'Your active tunnel was severed before extraction.', FG.BODY, BG.SURFACE, ATTR_NONE, w - 6);
  fb.drawText(col + 3, row + 5, 'All edited TypeScript & SIEVE code buffers have been preserved.', FG.GREEN, BG.SURFACE, ATTR_NONE, w - 6);
  fb.drawText(col + 3, row + 7, 'TIP: Use `scan -sS` instead of `-A`, activate SIEVE cloaking, and scrub logs.', FG.YELLOW, BG.SURFACE, ATTR_DIM, w - 6);

  const retryBtn = ' [ENTER: RETRY OPERATION (CODE PRESERVED)] ';
  fb.drawText(col + 3, row + h - 3, retryBtn, FG.INVERT_FG, BG.ACCENT, ATTR_BOLD);
  hits.register({
    id: 'burned:retry',
    col: col + 3,
    row: row + h - 3,
    wCols: retryBtn.length,
    hRows: 1,
    zIndex: 25,
    cursor: 'pointer',
    onClick: () => {
      terminalSounds.play('flyback');
      game.retryAfterBurned();
    },
  });
}

function renderEndingModal(fb: AsciiFramebuffer, hits: HitTestRegistry, game: GameEngine): void {
  const end = game.activeEnding;
  if (!end) return;
  const w = Math.min(fb.cols, 78, Math.max(52, fb.cols - 6));
  const h = Math.min(w < 60 ? 32 : 22, fb.rows - 2);
  const col = Math.floor((fb.cols - w) / 2);
  const row = Math.floor((fb.rows - h) / 2);

  fb.drawBox(col, row, w, h, FG.ACCENT, BG.SURFACE, 'double', `ENDING UNLOCKED (${game.save.unlockedEndings.length}/3)`, FG.ACCENT);
  hits.register({ id: 'modal:body', col, row, wCols: w, hRows: h, zIndex: 20, cursor: 'default', onClick: () => {} });

  let y = row + 2;
  fb.drawInvertedPlate(col + 3, y, end.title, BG.ACCENT, FG.INVERT_FG, true, w - 6);
  y += 2;
  fb.drawText(col + 3, y, end.subtitle, FG.CYAN, BG.SURFACE, ATTR_BOLD, w - 6);
  y += 2;

  for (const line of end.lines) {
    if (!line) {
      y++;
      continue;
    }
    for (const wl of wrapText(line, w - 6)) {
      if (y >= row + h - 4) break;
      fb.drawText(col + 3, y, wl, FG.BRIGHT, BG.SURFACE, ATTR_NONE, w - 6);
      y++;
    }
  }

  const btnRow = row + h - 2;
  const replayBtn = w >= 64 ? ' [REPLAY M18 FOR OTHER ENDINGS] ' : ' [REPLAY M18] ';
  fb.drawText(col + 3, btnRow, replayBtn, FG.INVERT_FG, BG.ACCENT, ATTR_BOLD, w - 6);
  hits.register({
    id: 'ending:replay',
    col: col + 3,
    row: btnRow,
    wCols: replayBtn.length,
    hRows: 1,
    zIndex: 25,
    cursor: 'pointer',
    onClick: () => {
      game.loadMission('m18-exit-code', false);
      game.modal = 'none';
      game.onTransition?.('raster');
    },
  });

  const conBtn = ' [CONTRACT BOARD] ';
  const conCol = col + 4 + replayBtn.length;
  if (conCol + conBtn.length <= col + w - 2) {
    fb.drawText(conCol, btnRow, conBtn, FG.CYAN, BG.ELEVATED, ATTR_BOLD);
    hits.register({
      id: 'ending:contracts',
      col: conCol,
      row: btnRow,
      wCols: conBtn.length,
      hRows: 1,
      zIndex: 25,
      cursor: 'pointer',
      onClick: () => {
        game.modal = 'contracts';
        game.modalSelection = 0;
        game.markDirty();
      },
    });
  }
}

import { BG, FG } from '../tui/palette';
import { ATTR_BOLD, ATTR_NONE, type AsciiFramebuffer } from '../tui/framebuffer';
import type { CellRect } from '../tui/grid';
import type { HitTestRegistry } from '../tui/hitTest';
import type { GameEngine } from '../game/store';
import type { BackendName } from '../render/types';
import { terminalSounds } from '../audio/terminalSounds';
import { getLofiStyleById } from '../audio/lofiComposer';
import { lofiMusic } from '../audio/lofiEngine';
import { classifyHostZone } from '../tui/hostSignatures';

const BRAILLE_COL_LEFT = [0x40, 0x04, 0x02, 0x01]; // bottom -> top
const BRAILLE_COL_RIGHT = [0x80, 0x20, 0x10, 0x08]; // bottom -> top

function buildMiniEqBraille(bands: readonly number[], cells: number): string {
  let out = '';
  for (let i = 0; i < cells; i++) {
    const lv = bands[i * 2] ?? 0;
    const rv = bands[i * 2 + 1] ?? lv;
    const lh = Math.max(0, Math.min(4, Math.round(lv * 4)));
    const rh = Math.max(0, Math.min(4, Math.round(rv * 4)));
    let bits = 0;
    for (let k = 0; k < lh; k++) bits |= BRAILLE_COL_LEFT[k];
    for (let k = 0; k < rh; k++) bits |= BRAILLE_COL_RIGHT[k];
    if (bits === 0) bits = 0x40 | 0x80; // crisp quiet baseline dots
    out += String.fromCharCode(0x2800 + bits);
  }
  return out;
}

export function renderTopBar(
  fb: AsciiFramebuffer,
  hits: HitTestRegistry,
  rect: CellRect,
  game: GameEngine,
  fps: number,
  backend: BackendName,
  nowMs: number,
): void {
  const { col, row, w } = rect;
  fb.fillRect(col, row, w, 1, BG.STATUS_BG, FG.BODY);
  fb.drawRule(col, row + 1, w, FG.BORDER, 0x2500, BG.VOID);

  const night = game.night;
  let left = col + 1;
  for (const [key, view, label] of [
    ['F3', 'room', 'Room'],
    ['F4', 'network', 'Network'],
    ['F6', 'case', 'Case'],
    ['F7', 'kit', 'Kit'],
    ['F8', 'live', 'Go live'],
  ] as const) {
    if (view === 'live' && (!night.story || night.live || game.missionCompleted)) continue;
    const id = 'night:' + view;
    const caption = w < 95 ? ` ${label} ` : ` ${key} ${label} `;
    const hover = hits.hoveredId === id;
    const n = fb.drawText(
      left,
      row + 1,
      caption,
      hover ? FG.INVERT_FG : view === 'live' ? FG.YELLOW : FG.CYAN,
      hover ? BG.ACCENT : BG.SURFACE,
    );
    hits.register({
      id,
      col: left,
      row: row + 1,
      wCols: n,
      hRows: 1,
      zIndex: 6,
      cursor: 'pointer',
      onClick: () => (view === 'live' ? night.launch() : night.open(view)),
    });
    left += n + 1;
  }
  const status = ` ${night.clockLabel} · ${Math.round(game.defense.trace)}% TRACE ${night.shield ? '+' + night.shield + ' ' : ''}`;
  left += fb.drawText(
    left,
    row + 1,
    status,
    game.defense.trace >= 40 ? FG.RED : FG.GREEN,
    BG.STATUS_BG,
    ATTR_BOLD,
    Math.max(0, w - left),
  );
  const cue =
    night.pulseCue ||
    night.alert ||
    (night.incoming
      ? 'Incoming call · F3'
      : night.hasClock && !night.live
        ? 'F8 starts the clock'
        : night.monitorReadout);
  if (w > left + 4) fb.drawText(left + 1, row + 1, cue, FG.BRIGHT, BG.STATUS_BG, ATTR_NONE, w - left - 2);
  let x = col + 1;

  // Brand plate
  const brandW = fb.drawInvertedPlate(x, row, 'DAEMON://ZERO', BG.ACCENT, FG.INVERT_FG, true);
  x += brandW + 1;

  // Mission badge
  const m = game.mission;
  const actTag = m.isContract
    ? 'BOUNTY'
    : m.isSandbox
      ? 'SANDBOX'
      : `ACT ${['I', 'II', 'III', 'IV', 'V', 'VI'][m.act - 1]}`;
  const missionStr = `${actTag} · ${String(m.number).padStart(2, '0')} ${m.codeName}`;
  fb.drawText(x, row, '│ ', FG.BORDER, BG.STATUS_BG);
  x += 2;
  const mW = fb.drawText(x, row, missionStr, FG.BRIGHT, BG.STATUS_BG, ATTR_BOLD, Math.max(12, Math.floor(w * 0.24)));
  hits.register({
    id: 'top:missions',
    col: x,
    row,
    wCols: mW,
    hRows: 1,
    zIndex: 5,
    cursor: 'pointer',
    onClick: () => {
      terminalSounds.play('navigate');
      game.executeExCommand('missions');
      game.markDirty();
    },
  });
  x += mW + 1;

  // Connected host indicator with per-host security-tier badge & color
  const frame = game.network.currentFrame;
  const curHost = game.network.currentHost;
  const zone = classifyHostZone(curHost.hostname, curHost.role, frame.user, curHost.isHoneypot);
  const hostStr =
    frame.host === 'localhost'
      ? `${zone.emblem} ${frame.user}@${frame.host}`
      : `${zone.emblem} [${zone.tag}] ${frame.user}@${frame.host}`;
  const hostFg = frame.user === 'root' ? FG.RED : zone.accentFg;
  const reserveRight = w >= 116 ? 58 : 51;
  const maxHostW = w - reserveRight - (x + 2);
  if (maxHostW >= 8) {
    fb.drawText(x, row, '│ ', FG.BORDER, BG.STATUS_BG);
    x += 2;
    const hW = fb.drawText(x, row, hostStr, hostFg, BG.STATUS_BG, ATTR_BOLD, maxHostW);
    x += hW + 1;
  }

  // Right-side utility buttons, miniature music-reactive Braille EQ & FPS badge
  const curStyle = getLofiStyleById(game.save.music.style);
  const musicOn = game.save.music.enabled && !game.save.soundMuted && game.save.music.volume > 0;
  const showMiniEq = w >= 116;

  interface TopBtn {
    id: string;
    label: string;
    activeFg?: number;
    bold?: boolean;
    onClick: () => void;
  }

  const buttons: TopBtn[] = [
    {
      id: 'top:map',
      label: '[MAP]',
      onClick: () => {
        terminalSounds.play('navigate');
        game.executeExCommand('missions');
        game.markDirty();
      },
    },
    {
      id: 'top:themes',
      label: '[THM]',
      onClick: () => {
        terminalSounds.play('navigate');
        game.modal = 'palette';
        game.paletteQuery = 'theme';
        game.paletteIndex = 0;
        game.markDirty();
      },
    },
    {
      id: 'top:crt',
      label: game.crtSettings.enabled ? '[CRT]' : '[crt]',
      onClick: () => {
        terminalSounds.play('navigate');
        game.executeExCommand('crt');
        game.markDirty();
      },
    },
    {
      id: 'top:music',
      label: musicOn ? `[♪${curStyle.index}]` : '[♪-]',
      activeFg: musicOn ? FG.CYAN : FG.MUTED,
      bold: musicOn,
      onClick: () => {
        terminalSounds.play('navigate');
        game.executeExCommand('music');
        game.markDirty();
      },
    },
  ];

  if (showMiniEq) {
    const eqCells = 5;
    const eqStr = musicOn
      ? buildMiniEqBraille(lofiMusic.getSpectrum(eqCells * 2, nowMs), eqCells)
      : '⣀⣀⣀⣀⣀';
    const beat = musicOn ? lofiMusic.getBeatPulse(nowMs) : 0;
    buttons.push({
      id: 'top:music-eq',
      label: eqStr,
      activeFg: !musicOn ? FG.DIM : beat > 0.55 ? FG.ACCENT : FG.CYAN,
      bold: musicOn && beat > 0.35,
      onClick: () => {
        terminalSounds.play('navigate');
        game.executeExCommand('music');
        game.markDirty();
      },
    });
  }

  buttons.push(
    {
      id: 'top:sfx',
      label: game.save.soundMuted ? '[MUTE]' : '[SFX]',
      onClick: () => {
        game.toggleSound();
        terminalSounds.play('adjust');
      },
    },
    {
      id: 'top:help',
      label: '[?]',
      onClick: () => {
        terminalSounds.play('navigate');
        game.modal = 'help';
        game.markDirty();
      },
    },
  );

  const perfText = `${backend === 'webgl2' ? 'GL2' : 'C2D'} ${String(Math.min(999, Math.round(fps))).padStart(2, ' ')}`;
  let rx = col + w - 1 - perfText.length;
  fb.drawText(rx, row, perfText, FG.MUTED, BG.STATUS_BG, ATTR_NONE);
  rx -= 2;

  for (let i = buttons.length - 1; i >= 0; i--) {
    const b = buttons[i];
    rx -= b.label.length;
    if (rx <= x + 16) break;
    const isHover = hits.hoveredId === b.id;
    fb.drawText(
      rx,
      row,
      b.label,
      isHover ? FG.INVERT_FG : (b.activeFg ?? FG.BODY),
      isHover ? BG.ACCENT : BG.STATUS_BG,
      isHover || b.bold ? ATTR_BOLD : ATTR_NONE,
    );
    hits.register({
      id: b.id,
      col: rx,
      row,
      wCols: b.label.length,
      hRows: 1,
      zIndex: 5,
      cursor: 'pointer',
      onClick: b.onClick,
    });
    rx -= 1;
  }

  // TRACE Gauge in the middle-right remaining space
  const tracePct = Math.round(game.defense.trace);
  const traceLvl = game.defense.level;
  const barW = 10;
  const traceTotalW = 6 + barW + 1 + 4 + 1 + traceLvl.length + 2;
  const traceX = rx - traceTotalW;
  if (traceX > x + 1) {
    const pulseRed = tracePct >= 75 && Math.floor(nowMs / 350) % 2 === 0;
    const traceFg =
      tracePct >= 75
        ? pulseRed
          ? FG.BRIGHT
          : FG.RED
        : tracePct >= 40
          ? FG.YELLOW
          : FG.GREEN;
    fb.drawText(traceX, row, 'TRACE ', FG.MUTED, BG.STATUS_BG);
    fb.drawProgressBar(traceX + 6, row, barW, tracePct / 100, traceFg, FG.GHOST, BG.STATUS_BG);
    fb.drawText(
      traceX + 6 + barW + 1,
      row,
      `${String(tracePct).padStart(2, ' ')}% ${traceLvl}`,
      traceFg,
      BG.STATUS_BG,
      tracePct >= 40 ? ATTR_BOLD : ATTR_NONE,
    );
  }
}

import { BG, FG } from '../tui/palette';
import { ATTR_BOLD, ATTR_DIM, ATTR_NONE, type AsciiFramebuffer } from '../tui/framebuffer';
import { wrapText, type CellRect } from '../tui/grid';
import type { HitTestRegistry } from '../tui/hitTest';
import { drawScrollbar, drawTabBar, type TabItem } from '../tui/widgets';
import { DOCS_PAGES, type DocsSectionId } from '../game/docsData';
import type { ContextTab, GameEngine } from '../game/store';
import { terminalSounds } from '../audio/terminalSounds';
import { hasRecording } from '../audio/dialogue';
import { hearMessage, monologue, recording } from '../audio/storyDialogue';
import { formatSignalMeter, getSenderPortrait } from '../tui/portraits';

interface ContextLine {
  readonly text: string;
  readonly fg: number;
  readonly bold?: boolean;
  readonly dim?: boolean;
  readonly actionId?: string;
  readonly onClick?: () => void;
  /** Optional left-side Braille portrait / badge column */
  readonly prefixText?: string;
  readonly prefixFg?: number;
  readonly prefixBg?: number;
  readonly prefixBold?: boolean;
}

function commsToneToFg(tone: string | undefined): number {
  switch (tone) {
    case 'accent':
      return FG.ACCENT;
    case 'cyan':
      return FG.CYAN;
    case 'green':
      return FG.GREEN;
    case 'yellow':
      return FG.YELLOW;
    case 'red':
      return FG.RED;
    case 'muted':
      return FG.MUTED;
    default:
      return FG.BODY;
  }
}

export function renderContextPane(
  fb: AsciiFramebuffer,
  hits: HitTestRegistry,
  rect: CellRect,
  game: GameEngine,
  nowMs = performance.now(),
): void {
  const { col, row, w, h } = rect;
  const focused = game.activePane === 'context';
  const borderFg = focused ? FG.ACCENT : FG.BORDER;

  fb.drawBox(col, row, w, h, borderFg, BG.WELL, 'single', `OPS · ${game.contextTab}`, focused ? FG.ACCENT : FG.BRIGHT);
  if (focused) {
    fb.drawAccentBar(col, row + 1, h - 2, FG.ACCENT);
  }

  const innerCol = col + 1;
  const tabRow = row + 1;
  const innerW = Math.max(10, w - 2);
  const contentCol = col + 2;
  const contentW = Math.max(8, w - 4);
  const bodyTop = row + 3;
  const bodyH = Math.max(3, h - 4);

  // Top tab bar
  const tabs: TabItem[] = [
    { id: 'INTEL', label: 'INTEL' },
    { id: 'COMMS', label: 'COMMS', badge: game.unreadComms > 0 ? String(game.unreadComms) : undefined },
    { id: 'PACKETS', label: 'PKT' },
    { id: 'DOCS', label: 'DOCS' },
  ];

  drawTabBar(
    fb,
    hits,
    innerCol,
    tabRow,
    innerW,
    tabs,
    game.contextTab,
    (id) => {
      terminalSounds.play('navigate');
      game.contextTab = id as ContextTab;
      game.contextScroll = 0;
      if (id === 'COMMS') game.unreadComms = 0;
      game.activePane = 'context';
      game.markDirty();
    },
    4,
    BG.SURFACE,
  );
  fb.drawRule(innerCol, row + 2, innerW, FG.BORDER, 0x2500, BG.WELL);

  // PACKETS tab has a dedicated fixed Braille chart header + rolling feed
  if (game.contextTab === 'PACKETS') {
    renderPacketsView(fb, hits, col, row, w, h, contentCol, bodyTop, contentW, bodyH, game);
    return;
  }

  // DOCS tab has a sub-tab bar row directly beneath the rule
  let effectiveBodyTop = bodyTop;
  let effectiveBodyH = bodyH;
  if (game.contextTab === 'DOCS') {
    const docTabs: TabItem[] = DOCS_PAGES.map((p) => ({ id: p.id, label: p.id }));
    drawTabBar(
      fb,
      hits,
      innerCol,
      bodyTop,
      innerW,
      docTabs,
      game.docsSection,
      (id) => {
        terminalSounds.play('navigate');
        game.docsSection = id as DocsSectionId;
        game.contextScroll = 0;
        game.markDirty();
      },
      4,
      BG.WELL,
    );
    effectiveBodyTop = bodyTop + 2;
    effectiveBodyH = Math.max(2, bodyH - 2);
  }

  // Build scrollable content lines for INTEL / COMMS / DOCS
  const lines: ContextLine[] = [];

  if (game.contextTab === 'INTEL') {
    const m = game.mission;
    const rtState = game.getRuntimeState();
    for (const wl of wrapText(`${m.codeName} — ${m.title}`, contentW)) {
      lines.push({ text: wl, fg: FG.ACCENT, bold: true });
    }
    const sub = m.isContract
      ? 'CONTRACT BOUNTY'
      : m.isSandbox
        ? 'FREE PRACTICE SANDBOX'
        : `ACT 0x0${m.act} · OPERATION ${String(m.number).padStart(2, '0')}`;
    for (const wl of wrapText(sub, contentW)) {
      lines.push({ text: wl, fg: FG.MUTED });
    }
    lines.push({ text: '', fg: FG.BODY });

    lines.push({ text: '▸ OBJECTIVES', fg: FG.CYAN, bold: true });
    if (game.night.hasClock && game.night.story && !game.night.live) {
      for (const text of wrapText('F4 · Plan a route. F8 starts live traffic when ready.', contentW))
        lines.push({ text, fg: FG.YELLOW, bold: true });
    }
    for (const obj of m.objectives) {
      const ok = obj.check(rtState);
      const prefix = ok ? '[✓] ' : obj.optional ? '[◦] ' : '[ ] ';
      const wrapped = wrapText(obj.label, Math.max(8, contentW - 4));
      wrapped.forEach((wl, idx) => {
        lines.push({
          text: (idx === 0 ? prefix : '    ') + wl,
          fg: ok ? FG.GREEN : obj.optional ? FG.MUTED : FG.BRIGHT,
          bold: idx === 0 && ok,
        });
      });
    }

    lines.push({ text: '', fg: FG.BODY });
    lines.push({ text: '▸ BRIEFING', fg: FG.CYAN, bold: true });
    for (const para of m.brief.split('\n')) {
      if (!para) {
        lines.push({ text: '', fg: FG.BODY });
      } else {
        for (const wl of wrapText(para, contentW)) {
          lines.push({ text: wl, fg: FG.BODY });
        }
      }
    }

    if (m.monologue.length > 0) {
      lines.push({ text: '', fg: FG.BODY });
      const clips = m.monologue.map((_, i) => monologue(m.number, i).filter(hasRecording));
      const all = clips.flat();
      lines.push({
        text: '▸ INTERNAL MONOLOGUE' + (all.length ? '  ▶' : ''),
        fg: FG.MAGENTA, bold: true,
        actionId: all.length ? 'play-monologue' : undefined,
        onClick: () => terminalSounds.dialogue.play('room', ...all),
      });
      for (const [i, ml] of m.monologue.entries()) {
        const recordings = clips[i]!;
        for (const wl of wrapText(ml, contentW)) {
          lines.push({
            text: wl, fg: FG.MUTED, dim: true,
            actionId: recordings.length ? 'play-thought-' + lines.length : undefined,
            onClick: () => terminalSounds.dialogue.play('room', ...recordings),
          });
        }
      }
    }

    // Hints section with clickable reveal button
    lines.push({ text: '', fg: FG.BODY });
    const moreHints = game.hintsRevealed < m.hints.length;
    lines.push({
      text: moreHints
        ? `[F1] REVEAL HINT (${game.hintsRevealed}/${m.hints.length})`
        : `HINTS REVEALED (${game.hintsRevealed}/${m.hints.length})`,
      fg: moreHints ? FG.YELLOW : FG.MUTED,
      bold: moreHints,
      actionId: moreHints ? 'ctx:reveal-hint' : undefined,
      onClick: moreHints
        ? () => {
            terminalSounds.play('adjust');
            game.revealHint();
          }
        : undefined,
    });

    for (let hIdx = 0; hIdx < game.hintsRevealed; hIdx++) {
      const hintTxt = m.hints[hIdx];
      if (!hintTxt) continue;
      lines.push({ text: `  TIER ${hIdx + 1}:`, fg: FG.YELLOW, bold: true });
      for (const rawLine of hintTxt.split('\n')) {
        for (const wl of wrapText(rawLine, Math.max(8, contentW - 2))) {
          lines.push({ text: '  ' + wl, fg: FG.BODY });
        }
      }
    }
  } else if (game.contextTab === 'COMMS') {
    if (game.comms.length === 0) {
      lines.push({ text: 'No intercepted signals yet.', fg: FG.MUTED });
    } else {
      for (const msg of game.comms) {
        const portrait = getSenderPortrait(msg.sender);
        const sigMeter = formatSignalMeter(portrait.signalBars, nowMs, portrait.glitchable);
        const hdrFg = commsToneToFg(msg.tone) === FG.BODY ? portrait.accentFg : commsToneToFg(msg.tone);

        if (contentW >= 28) {
          // Crisp side-by-side Braille portrait + metadata header card
          const pColW = 12;
          const metaW = Math.max(10, contentW - pColW - 1);
          const metaLines: { text: string; fg: number; bold?: boolean; dim?: boolean }[] = [
            { text: `${msg.sender}`, fg: hdrFg, bold: true },
            { text: `${portrait.roleTag} · ${sigMeter}`, fg: portrait.secondaryFg, bold: false },
            { text: `${msg.channel} · ${msg.timestamp}`, fg: FG.MUTED, dim: true },
            { text: '─'.repeat(Math.min(metaW, 20)), fg: FG.BORDER, dim: true },
          ];
          for (let rowIdx = 0; rowIdx < 4; rowIdx++) {
            const artRow = portrait.art[rowIdx] ?? '            ';
            const meta = metaLines[rowIdx] ?? { text: '', fg: FG.BODY };
            lines.push({
              prefixText: artRow.padEnd(pColW, ' ').slice(0, pColW),
              prefixFg: rowIdx === 2 ? portrait.secondaryFg : portrait.accentFg,
              prefixBg: BG.SURFACE,
              prefixBold: rowIdx === 1 || rowIdx === 2,
              text: ' ' + meta.text,
              fg: meta.fg,
              bold: meta.bold,
              dim: meta.dim,
            });
          }
        } else {
          const hdr = `[${msg.timestamp}] ${msg.sender} ${sigMeter}`;
          for (const hl of wrapText(hdr, contentW)) {
            lines.push({ text: hl, fg: hdrFg, bold: true });
          }
        }

        const voiced = hasRecording(recording(msg));
        let prefix = voiced ? '▶ ' : '  ';
        for (const wl of wrapText(msg.text, Math.max(8, contentW - 2))) {
          lines.push({
            text: prefix + wl, fg: FG.BODY,
            actionId: voiced ? 'play-message-' + lines.length : undefined,
            onClick: () => hearMessage(msg),
          });
          prefix = '  ';
        }
        lines.push({ text: '', fg: FG.BODY });
      }
    }
  } else if (game.contextTab === 'DOCS') {
    const page = DOCS_PAGES.find((p) => p.id === game.docsSection) ?? DOCS_PAGES[0];
    for (const tl of wrapText(page.title, contentW)) {
      lines.push({ text: tl, fg: FG.ACCENT, bold: true });
    }
    lines.push({ text: '', fg: FG.BODY });
    for (const raw of page.lines) {
      if (!raw) {
        lines.push({ text: '', fg: FG.BODY });
        continue;
      }
      const isHeading = raw === raw.toUpperCase() && !raw.startsWith('  ') && raw.length > 3;
      for (const wl of wrapText(raw, contentW)) {
        lines.push({
          text: wl,
          fg: isHeading ? FG.CYAN : raw.startsWith('  ') ? FG.BODY : FG.BRIGHT,
          bold: isHeading,
        });
      }
    }
  }

  const maxScroll = Math.max(0, lines.length - effectiveBodyH);
  game.contextScroll = Math.max(0, Math.min(maxScroll, game.contextScroll));

  hits.register({
    id: 'pane:context',
    col,
    row,
    wCols: w,
    hRows: h,
    zIndex: 1,
    cursor: 'default',
    onClick: () => {
      game.activePane = 'context';
      game.markDirty();
    },
    onWheel: (dy) => {
      game.contextScroll = Math.max(0, Math.min(maxScroll, game.contextScroll + (dy > 0 ? 3 : -3)));
      game.markDirty();
    },
  });

  for (let i = 0; i < effectiveBodyH; i++) {
    const line = lines[game.contextScroll + i];
    if (!line) break;
    const screenRow = effectiveBodyTop + i;
    const isHover = Boolean(line.actionId && hits.hoveredId === line.actionId);
    const bg = isHover ? BG.ACCENT : BG.WELL;
    if (isHover) {
      fb.fillRect(contentCol, screenRow, contentW, 1, bg, FG.INVERT_FG);
    }
    if (line.prefixText) {
      const pw = Math.min(contentW, line.prefixText.length);
      fb.drawText(
        contentCol,
        screenRow,
        line.prefixText,
        line.prefixFg ?? FG.CYAN,
        line.prefixBg ?? BG.SURFACE,
        line.prefixBold ? ATTR_BOLD : ATTR_NONE,
        pw,
      );
      const restW = Math.max(0, contentW - pw);
      if (restW > 0) {
        fb.drawText(
          contentCol + pw,
          screenRow,
          line.text,
          isHover ? FG.INVERT_FG : line.fg,
          bg,
          line.bold ? ATTR_BOLD : line.dim ? ATTR_DIM : ATTR_NONE,
          restW,
        );
      }
    } else {
      fb.drawText(
        contentCol,
        screenRow,
        line.text,
        isHover ? FG.INVERT_FG : line.fg,
        bg,
        line.bold ? ATTR_BOLD : line.dim ? ATTR_DIM : ATTR_NONE,
        contentW,
      );
    }
    if (line.actionId && line.onClick) {
      hits.register({
        id: line.actionId,
        col: contentCol,
        row: screenRow,
        wCols: Math.min(contentW, line.text.length + 1),
        hRows: 1,
        zIndex: 4,
        cursor: 'pointer',
        onClick: line.onClick,
      });
    }
  }

  drawScrollbar(fb, col + w - 2, effectiveBodyTop, effectiveBodyH, game.contextScroll, effectiveBodyH, lines.length, BG.WELL);
}

function renderPacketsView(
  fb: AsciiFramebuffer,
  hits: HitTestRegistry,
  paneCol: number,
  paneRow: number,
  paneW: number,
  paneH: number,
  contentCol: number,
  bodyTop: number,
  contentW: number,
  bodyH: number,
  game: GameEngine,
): void {
  hits.register({
    id: 'pane:context',
    col: paneCol,
    row: paneRow,
    wCols: paneW,
    hRows: paneH,
    zIndex: 1,
    cursor: 'default',
    onClick: () => {
      game.activePane = 'context';
      game.markDirty();
    },
  });

  const bus = game.packetBus;
  const sieve = bus.sieve;
  let y = bodyTop;

  // 1. SIEVE Engine Status
  const rules = sieve.program?.rules ?? [];
  const bottom = bodyTop + bodyH;
  const writeLine = (text: string, fg: number, attr = ATTR_NONE) => {
    for (const part of wrapText(text, contentW)) {
      if (y >= bottom) break;
      fb.drawText(contentCol, y++, part, fg, BG.WELL, attr, contentW);
    }
  };
  if (sieve.isActive()) {
    writeLine(`SIEVE: ACTIVE · ${rules.length} rules`, FG.GREEN, ATTR_BOLD);
  } else {
    writeLine('SIEVE: STANDBY', FG.YELLOW, ATTR_BOLD);
    writeLine('Run: sieve load <file>', FG.MUTED);
  }

  const chartH = Math.min(4, Math.max(2, Math.floor(bodyH * 0.25)));
  const telemetry = `streak:${bus.cleanStreak} · ticks:${bus.totalTicks}`;
  if (y + chartH + 2 + wrapText(telemetry, contentW).length <= bottom) {
    writeLine('TRAFFIC SPARKLINE', FG.CYAN);
    writeLine(telemetry, FG.MUTED);
    const cleanSeries = bus.cleanRateHistory.length > 0 ? bus.cleanRateHistory : [0, 0.2, 0.1, 0.3];
    const leakSeries = bus.leakRateHistory.length > 0 ? bus.leakRateHistory : [0];
    const hasLeaks = leakSeries.some((v) => v > 0.1);
    fb.fillRect(contentCol, y, contentW, chartH, BG.SURFACE, FG.GHOST);
    fb.drawBrailleChart(contentCol, y, contentW, chartH, cleanSeries, FG.GREEN, BG.SURFACE);
    if (hasLeaks) {
      fb.drawBrailleChart(contentCol, y, contentW, chartH, leakSeries, FG.RED, BG.SURFACE);
    }
    y += chartH + 1;
  }

  // 3. Active SIEVE Rule Hit Counters
  if (rules.length > 0 && y + 2 < bodyTop + bodyH) {
    fb.drawText(contentCol, y, '▸ ACTIVE SIEVE RULES', FG.CYAN, BG.WELL, ATTR_BOLD, contentW);
    y++;
    const hitsMap = sieve.hitCounts;
    const maxRulesShow = Math.min(rules.length, 4);
    for (let i = 0; i < maxRulesShow && y < bodyTop + bodyH - 3; i++) {
      const r = rules[i];
      const count = hitsMap.get(r.name) ?? 0;
      const line = `  ${r.name} [${r.proto}:${r.port}]  hits:${count}`;
      writeLine(line, count > 0 ? FG.GREEN : FG.MUTED);
    }
    y++;
  }

  // 4. Rolling Packet Stream Log
  if (y < bodyTop + bodyH) {
    fb.drawText(contentCol, y, '▸ LIVE WIRE CAPTURE', FG.CYAN, BG.WELL, ATTR_BOLD, contentW);
    y++;
  }

  const remainingRows = Math.max(0, bodyTop + bodyH - y);
  const recent = remainingRows > 0 ? bus.history.slice(-remainingRows) : [];
  if (recent.length === 0 && remainingRows > 0) {
    writeLine(
      game.mission.packetScenario && !game.night.activeClock
        ? game.night.live
          ? 'Waiting for sync + filter'
          : 'F8 · Start live traffic'
        : 'No packets received.',
      FG.MUTED,
      ATTR_DIM,
    );
  } else {
    for (let i = 0; i < recent.length && y < bottom; i++) {
      const entry = recent[recent.length - 1 - i];
      const tag = entry.statusTag.padEnd(6, ' ');
      const tagFg =
        entry.statusTag === 'LEAK!'
          ? FG.RED
          : entry.statusTag === 'CLOAK' || entry.statusTag === 'DROP'
            ? FG.GREEN
            : entry.statusTag === 'MIRROR' || entry.statusTag === 'TAG'
              ? FG.MAGENTA
              : FG.CYAN;
      const line =
        game.mission.number === 15
          ? `${tag} ${entry.frame.flags.join(' ')}`
          : `${tag} ${entry.frame.proto}:${entry.frame.port} ${entry.frame.src} ttl=${entry.frame.header.ttl}`;
      writeLine(line, tagFg, entry.statusTag === 'LEAK!' ? ATTR_BOLD : ATTR_NONE);
    }
  }
}

import { BG, FG } from '../tui/palette';
import { ATTR_BOLD, ATTR_DIM, ATTR_NONE, type AsciiFramebuffer } from '../tui/framebuffer';
import { truncateText, type CellRect } from '../tui/grid';
import type { HitTestRegistry } from '../tui/hitTest';
import { drawScrollbar } from '../tui/widgets';
import { classifyHostZone } from '../tui/hostSignatures';
import type { NetworkPacketPulse } from '../tui/visualFx';
import type { GameEngine } from '../game/store';
import type { VfsNode } from '../sim/vfs';
import { terminalSounds } from '../audio/terminalSounds';

interface ExplorerRow {
  readonly id: string;
  readonly text: string;
  readonly fg: number;
  readonly bold?: boolean;
  readonly readOnly?: boolean;
  readonly onClick?: () => void;
  /** Optional live mini-graph link metadata rendered with animated packet pulses */
  readonly linkHost?: string;
  readonly linkPrefix?: string;
  readonly linkActive?: boolean;
  readonly linkLocked?: boolean;
  readonly linkZoneFg?: number;
  readonly linkEmblem?: string;
}

export function renderExplorerPane(
  fb: AsciiFramebuffer,
  hits: HitTestRegistry,
  rect: CellRect,
  game: GameEngine,
  nowMs = performance.now(),
  activePulses: readonly NetworkPacketPulse[] = [],
): void {
  const { col, row, w, h } = rect;
  const focused = game.activePane === 'explorer';
  const borderFg = focused ? FG.ACCENT : FG.BORDER;

  fb.drawBox(col, row, w, h, borderFg, BG.WELL, 'single', 'NETWORK & FILES', focused ? FG.ACCENT : FG.BRIGHT);
  if (focused) {
    fb.drawAccentBar(col, row + 1, h - 2, FG.ACCENT);
  }

  const innerCol = col + 1;
  const innerRow = row + 1;
  const innerW = Math.max(1, w - 3);
  const innerH = Math.max(1, h - 2);

  // Build flat list of hosts + live mini-topology + active host directory tree
  const rows: ExplorerRow[] = [];
  const hasTx = activePulses.length > 0;
  const hostsHeader = hasTx ? '▼ HOSTS · TX⚡' : '▼ HOSTS';
  rows.push({ id: 'hdr:hosts', text: hostsHeader, fg: hasTx ? FG.CYAN : FG.MUTED, bold: true });

  const curHostName = game.network.currentFrame.host;
  const discoveredHosts = Array.from(game.network.hosts.values()).filter((host) => host.discovered);

  for (const host of discoveredHosts) {
    const isCur = host.hostname === curHostName;
    const zone = classifyHostZone(host.hostname, host.role, host.user, host.isHoneypot);
    const glyph = isCur ? '●' : host.locked ? '◌' : host.isHoneypot ? '▲' : zone.emblem;
    const tag = isCur ? 'LIVE' : host.locked ? 'LOCK' : host.compromised ? 'OPEN' : zone.tag;
    const fg = isCur ? zone.accentFg : host.locked ? FG.DIM : zone.borderFg;
    const badge = `[${tag}]`;
    const maxLabelW = Math.max(4, innerW - badge.length - 1);
    const label = truncateText(` ${glyph} ${host.hostname}`, maxLabelW);
    const pad = Math.max(1, innerW - label.length - badge.length);
    rows.push({
      id: `host:${host.hostname}`,
      text: `${label}${' '.repeat(pad)}${badge}`,
      fg,
      bold: isCur,
      onClick: () => {
        terminalSounds.play('navigate');
        if (host.hostname === curHostName) return;
        if (host.hostname === 'localhost') {
          while (game.network.sshStack.length > 1) {
            void game.submitShellCommand('exit');
          }
          return;
        }
        if (!host.locked) {
          void game.submitShellCommand(`ssh ${host.user}@${host.hostname}`);
        } else {
          game.appendShellLine({
            text: `Host ${host.hostname} (${host.ip}) is LOCKED. Complete objectives or port-knock to unlock.`,
            tone: 'yellow',
          });
          game.markDirty();
        }
      },
    });
  }

  // Live Network Mini-Graph (always-visible link map with animated packet pulses)
  const remotes = discoveredHosts.filter((h) => h.hostname !== 'localhost');
  if (remotes.length > 0 && innerW >= 18) {
    rows.push({ id: 'sep:topo', text: '', fg: FG.DIM });
    rows.push({
      id: 'hdr:topo',
      text: hasTx ? '▼ NET LINK · LIVE' : '▼ NET LINK',
      fg: hasTx ? FG.ACCENT : FG.MUTED,
      bold: true,
    });
    rows.push({
      id: 'topo:local',
      text: ` ◈ localhost${curHostName === 'localhost' ? ' ◄' : ''}`,
      fg: FG.GREEN,
      bold: curHostName === 'localhost',
    });

    remotes.forEach((host, idx) => {
      const isLast = idx === remotes.length - 1;
      const zone = classifyHostZone(host.hostname, host.role, host.user, host.isHoneypot);
      const isCur = host.hostname === curHostName;
      rows.push({
        id: `topo:node:${host.hostname}`,
        text: '',
        fg: host.locked ? FG.DIM : zone.accentFg,
        bold: isCur,
        linkHost: host.hostname,
        linkPrefix: isLast ? ' └' : ' ├',
        linkActive: isCur || host.compromised,
        linkLocked: host.locked,
        linkZoneFg: host.locked ? FG.DIM : zone.accentFg,
        linkEmblem: isCur ? '●' : host.locked ? '◌' : zone.emblem,
        onClick: () => {
          terminalSounds.play('navigate');
          if (!host.locked && host.hostname !== curHostName) {
            void game.submitShellCommand(`ssh ${host.user}@${host.hostname}`);
          }
        },
      });
    });
  }

  rows.push({ id: 'sep:1', text: '', fg: FG.DIM });
  const activeHost = game.network.currentHost;
  rows.push({
    id: 'hdr:files',
    text: `▼ FILES (${activeHost.hostname})`,
    fg: FG.MUTED,
    bold: true,
  });

  const walkTree = (node: VfsNode, absPath: string, depth: number) => {
    const kids = Array.from(node.children?.values() ?? []).sort((a, b) => {
      if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const ch of kids) {
      if (ch.name === '.keep') continue;
      const childPath = absPath === '/' ? '/' + ch.name : absPath + '/' + ch.name;
      const indent = ' '.repeat(depth * 2 + 1);
      if (ch.type === 'dir') {
        const expanded = game.explorerExpandedDirs.has(childPath);
        rows.push({
          id: `dir:${activeHost.hostname}:${childPath}`,
          text: `${indent}${expanded ? '▾' : '▸'} ${ch.name}/`,
          fg: FG.CYAN,
          onClick: () => {
            terminalSounds.play('navigate');
            if (game.explorerExpandedDirs.has(childPath)) {
              game.explorerExpandedDirs.delete(childPath);
            } else {
              game.explorerExpandedDirs.add(childPath);
            }
            game.markDirty();
          },
        });
        if (expanded) walkTree(ch, childPath, depth + 1);
      } else {
        const isOpen =
          game.activeBuffer?.host === activeHost.hostname &&
          game.activeBuffer?.path === childPath;
        const suffix = ch.readOnly ? ' R' : isOpen ? ' ●' : '';
        const prefix = indent.slice(0, Math.max(1, innerW - suffix.length - ch.name.length));
        const maxNameW = Math.max(4, innerW - prefix.length - (ch.readOnly ? 0 : suffix.length));
        const safeName = truncateText(ch.name, maxNameW);
        rows.push({
          id: `file:${activeHost.hostname}:${childPath}`,
          text: `${prefix}${safeName}${ch.readOnly ? '' : suffix}`,
          readOnly: ch.readOnly,
          fg: isOpen ? FG.ACCENT : ch.name.endsWith('.ts') ? FG.BRIGHT : ch.name.endsWith('.sieve') ? FG.MAGENTA : FG.BODY,
          bold: isOpen,
          onClick: () => {
            terminalSounds.play('navigate');
            game.openFileInEditor(activeHost.hostname, childPath, true);
            game.activePane = 'editor';
            game.markDirty();
          },
        });
      }
    }
  };

  // Start tree at user's home and interesting system roots
  const homeNode = activeHost.vfs.resolve(activeHost.vfs.homeDir, '/');
  if (homeNode) {
    rows.push({
      id: `dir:${activeHost.hostname}:home`,
      text: ` ▾ ~/`,
      fg: FG.BRIGHT,
    });
    walkTree(homeNode, activeHost.vfs.homeDir, 1);
  }

  for (const sysDir of ['/srv', '/var/log', '/etc', '/opt', '/tmp', '/proc']) {
    const sn = activeHost.vfs.resolve(sysDir, '/');
    if (sn && sn.type === 'dir' && sn.children && sn.children.size > 0) {
      const expanded = game.explorerExpandedDirs.has(sysDir);
      rows.push({
        id: `dir:${activeHost.hostname}:${sysDir}`,
        text: ` ${expanded ? '▾' : '▸'} ${sysDir}/`,
        fg: FG.CYAN,
        onClick: () => {
          terminalSounds.play('navigate');
          if (game.explorerExpandedDirs.has(sysDir)) game.explorerExpandedDirs.delete(sysDir);
          else game.explorerExpandedDirs.add(sysDir);
          game.markDirty();
        },
      });
      if (expanded) walkTree(sn, sysDir, 1);
    }
  }

  const maxScroll = Math.max(0, rows.length - innerH);
  game.explorerScroll = Math.max(0, Math.min(maxScroll, game.explorerScroll));

  // Pane hit region for wheel scrolling and focusing
  hits.register({
    id: 'pane:explorer',
    col,
    row,
    wCols: w,
    hRows: h,
    zIndex: 1,
    cursor: 'default',
    onClick: () => {
      game.activePane = 'explorer';
      game.markDirty();
    },
    onWheel: (dy) => {
      game.explorerScroll = Math.max(0, Math.min(maxScroll, game.explorerScroll + (dy > 0 ? 3 : -3)));
      game.markDirty();
    },
  });

  for (let i = 0; i < innerH; i++) {
    const r = rows[game.explorerScroll + i];
    if (!r) break;
    const screenRow = innerRow + i;
    const isHover = r.onClick && hits.hoveredId === r.id;
    const bg = isHover ? BG.ELEVATED : BG.WELL;
    if (isHover) {
      fb.fillRect(innerCol, screenRow, innerW, 1, bg, FG.BRIGHT);
    }

    if (r.linkHost) {
      renderMiniGraphRow(fb, innerCol, screenRow, innerW, bg, r, nowMs, activePulses, isHover, game.crtSettings.reducedMotion);
    } else {
      fb.drawText(
        innerCol,
        screenRow,
        r.text,
        isHover ? FG.BRIGHT : r.fg,
        bg,
        r.bold ? ATTR_BOLD : r.fg === FG.DIM ? ATTR_DIM : ATTR_NONE,
        innerW,
      );
    }

    if (r.readOnly) {
      const remaining = innerW - r.text.length;
      if (remaining > 0) fb.drawText(innerCol + r.text.length, screenRow, remaining > 1 ? ' R' : 'R', FG.DIM, bg);
      else if (maxScroll === 0) fb.drawText(col + w - 2, screenRow, 'R', FG.DIM, bg);
    }

    if (r.onClick) {
      hits.register({
        id: r.id,
        col: innerCol,
        row: screenRow,
        wCols: innerW,
        hRows: 1,
        zIndex: 3,
        cursor: 'pointer',
        onClick: r.onClick,
      });
    }
  }

  drawScrollbar(fb, col + w - 2, innerRow, innerH, game.explorerScroll, innerH, rows.length, BG.WELL);
}

function renderMiniGraphRow(
  fb: AsciiFramebuffer,
  x: number,
  y: number,
  maxW: number,
  bg: number,
  r: ExplorerRow,
  nowMs: number,
  pulses: readonly NetworkPacketPulse[],
  isHover: boolean | undefined,
  reducedMotion: boolean,
): void {
  const prefix = r.linkPrefix ?? ' ├';
  const wireLen = 5;
  const hostName = r.linkHost ?? '';
  const emblem = r.linkEmblem ?? '○';
  const zoneFg = isHover ? FG.BRIGHT : (r.linkZoneFg ?? FG.CYAN);

  // Branch stem
  fb.drawText(x, y, prefix, r.linkLocked ? FG.DIM : FG.BORDER, bg, ATTR_NONE, 2);

  // Find matching active pulse for this host link
  const matching = pulses.find((p) => p.toHost === hostName || p.fromHost === hostName);
  let pulseIdx = -1;
  let pulseChar = '●';
  let pulseFg: number = FG.CYAN;

  if (matching) {
    const frac = Math.min(0.999, Math.max(0, (nowMs - matching.startMs) / matching.durationMs));
    const inbound = matching.toHost === 'localhost';
    pulseIdx = inbound
      ? wireLen - 1 - Math.floor(frac * wireLen)
      : Math.floor(frac * wireLen);
    if (matching.kind === 'alert') {
      pulseChar = '⚡';
      pulseFg = FG.RED;
    } else if (matching.kind === 'scan') {
      pulseChar = '▸';
      pulseFg = FG.YELLOW;
    } else if (matching.kind === 'verify') {
      pulseChar = '◆';
      pulseFg = FG.GREEN;
    } else {
      pulseChar = '●';
      pulseFg = FG.ACCENT;
    }
  } else if (!reducedMotion && r.linkActive) {
    // Subtle keepalive heartbeat gliding slowly across active/compromised tunnel
    const phase = Math.floor((nowMs / 260) % (wireLen + 4));
    if (phase < wireLen) {
      pulseIdx = phase;
      pulseChar = '•';
      pulseFg = zoneFg;
    }
  }

  // Draw the animated wire
  const baseWireChar = r.linkLocked ? '·' : '─';
  const baseWireFg = r.linkLocked ? FG.GHOST : r.linkActive ? FG.MUTED : FG.DIM;
  for (let i = 0; i < wireLen; i++) {
    if (i === pulseIdx) {
      fb.setChar(x + 2 + i, y, pulseChar, pulseFg, bg, ATTR_BOLD);
    } else {
      fb.setChar(x + 2 + i, y, baseWireChar, baseWireFg, bg, ATTR_NONE);
    }
  }

  // Arrowhead + host node label
  const arrow = r.linkLocked ? '✕' : '▶';
  fb.setChar(x + 2 + wireLen, y, arrow, matching ? pulseFg : zoneFg, bg, matching ? ATTR_BOLD : ATTR_NONE);

  const labelStart = x + 3 + wireLen;
  const availW = Math.max(3, maxW - (3 + wireLen));
  const label = truncateText(` ${emblem} ${hostName}`, availW);
  fb.drawText(labelStart, y, label, zoneFg, bg, r.bold || Boolean(matching) ? ATTR_BOLD : ATTR_NONE, availW);
}

import { describe, expect, it } from 'vitest';
import { computeWorkspaceLayout } from '../ui/workspaceLayout';
import { AmbientVoidField } from '../tui/ambient';
import { AsciiFramebuffer, ATTR_BOLD } from '../tui/framebuffer';
import { buildHostMotdBanner, classifyHostZone } from '../tui/hostSignatures';
import { BG, FG } from '../tui/palette';
import { buildActTitleCard, formatSignalMeter, getSenderPortrait } from '../tui/portraits';
import { VisualFxController } from '../tui/visualFx';
import { CAMPAIGN_MISSIONS } from '../game/campaign';
import { GameEngine } from '../game/store';

describe('Visual Polish Systems (#1, #2, #4, #5, #6)', () => {
  it('classifies hosts into distinct security-tier zones and builds framed SSH MOTD crests', () => {
    expect(classifyHostZone('localhost', 'Workstation', 'kvale').zone).toBe('local');
    expect(classifyHostZone('edge-gw-01', 'Edge Gateway', 'ops').zone).toBe('dmz');
    expect(classifyHostZone('siem-log-02', 'SIEM Collector', 'svc').zone).toBe('corp');
    expect(classifyHostZone('helion-vault-01', 'Core Vault', 'root').zone).toBe('vault');
    expect(classifyHostZone('shadow-relay-9', 'Darknet Relay', 'ghost').zone).toBe('darknet');
    expect(classifyHostZone('decoy-01', 'Decoy', 'ops', true).zone).toBe('honeypot');

    const banner = buildHostMotdBanner({
      hostname: 'edge-gw-01',
      ip: '10.10.1.5',
      subnet: '10.10.1.0/24',
      role: 'Helion Edge Gateway',
      user: 'ops',
    });
    expect(banner.length).toBe(5);
    expect(banner[0].text.startsWith('╭')).toBe(true);
    expect(banner[4].text.startsWith('╰')).toBe(true);
    expect(banner.some((l) => l.text.includes('edge-gw-01'))).toBe(true);
    expect(banner.some((l) => l.text.includes('PERIMETER'))).toBe(true);
  });

  it('provides distinct 4-row Braille portraits for all cast senders and builds Act title cards', () => {
    const senders = [
      'ml1n (Maya)',
      'v3ctor (Nadia)',
      'siren_soc (Elena)',
      'ARCHITECT',
      '#bounties',
      'DAEMON://LAB',
    ];
    const seenIds = new Set<string>();
    for (const s of senders) {
      const p = getSenderPortrait(s);
      seenIds.add(p.id);
      expect(p.art).toHaveLength(4);
      expect(p.signalBars).toBeGreaterThanOrEqual(1);
      expect(p.signalBars).toBeLessThanOrEqual(5);
      const meter = formatSignalMeter(p.signalBars, 1000, p.glitchable);
      expect(meter).toHaveLength(5);
    }
    expect(seenIds.size).toBe(senders.length);

    const card = buildActTitleCard(2, 5, 'GLASS_HOUSE', 'Lateral Movement', 100);
    expect(card.kicker).toContain('ACT 0x02 (II)');
    expect(card.codeName).toBe('GLASS_HOUSE');

    const bountyCard = buildActTitleCard(1, 1, 'BOUNTY_01', 'Test Bounty', 100, { isContract: true });
    expect(bountyCard.kicker).toContain('DARKNET CONTRACT');
  });

  it('drives packet pulses, phosphor afterglow, action stamps, and Act title cards cleanly', () => {
    const fx = new VisualFxController();
    const fb = new AsciiFramebuffer(80, 26);
    const editorRect = { col: 0, row: 2, w: 80, h: 12 };
    const shellRect = { col: 0, row: 14, w: 80, h: 10 };

    // Packet pulse lifecycle
    fx.emitPacketPulse('localhost', 'edge-gw-01', 'ssh', 1000);
    expect(fx.getActivePulses(1200)).toHaveLength(1);
    expect(fx.getActivePulses(2500)).toHaveLength(0);

    // Phosphor afterglow detects a localized newly typed character and boosts ATTR_BOLD
    fb.clear(BG.WELL, FG.BODY);
    fx.applyPhosphorAfterglow(fb, editorRect, shellRect, 1000); // baseline snapshot
    fb.drawText(5, 5, 'const x = 1;', FG.CYAN, BG.WELL);
    fx.applyPhosphorAfterglow(fb, editorRect, shellRect, 1050);
    const cellIdx = 5 * fb.cols + 5;
    expect(fb.attrBuf[cellIdx] & ATTR_BOLD).toBe(ATTR_BOLD);

    // Action banner & border sweep
    fx.triggerAction('verify_pass', 'ACCESS GRANTED', 2000);
    expect(fx.hasActiveAnimations(2100)).toBe(true);
    fx.renderActionOverlays(fb, editorRect, shellRect, 2100);

    // Title card renders and dismisses cleanly
    fx.showTitleCard(buildActTitleCard(1, 1, 'SHIFT_ZERO', 'The Curtain', 3000));
    expect(fx.hasActiveTitleCard(3100)).toBe(true);
    fx.renderTitleCard(fb, 3200);
    fx.dismissTitleCard();
    expect(fx.hasActiveTitleCard(3250)).toBe(false);
  });

  it('paints subtle music-style ambience only in open whitespace without touching code cells', () => {
    const ambient = new AmbientVoidField();
    const fb = new AsciiFramebuffer(60, 20);
    const styles = ['midnight-rain', 'tokyo-tape', 'ghost-signal'] as const;

    for (const style of styles) {
      fb.clear(BG.VOID, FG.BODY);
      fb.drawText(6, 6, 'export const key = 42;', FG.BRIGHT, BG.WELL);
      ambient.render(fb, 12345, 0, style, 0.7);

      // Verify drawn code line is 100% untouched
      const rowStart = 6 * fb.cols + 6;
      const expected = 'export const key = 42;';
      for (let i = 0; i < expected.length; i++) {
        expect(fb.charBuf[rowStart + i]).toBe(expected.charCodeAt(i));
      }
      // Verify 1-cell halo immediately next to code remains space
      expect(fb.charBuf[rowStart - 1]).toBe(32);
      expect(fb.charBuf[rowStart + expected.length]).toBe(32);
    }
  });

  it.each(['midnight-rain', 'tokyo-tape', 'ghost-signal'] as const)(
    'excludes every editor, shell and context cell from %s particles and ripples',
    (style) => {
      const field = new AmbientVoidField();
      const fb = new AsciiFramebuffer(142, 44);
      const layout = computeWorkspaceLayout(fb.cols, fb.rows, 'DEFAULT', true);
      const panes = [layout.editor!, layout.shell, layout.context!];
      for (const time of [200, 320, 500, 1400]) {
        fb.clear(BG.VOID, FG.BODY); // even unmasked void inside a pane is protected
        field.triggerRipple(layout.shell.col, layout.shell.row, time - 150);
        field.render(fb, time, 0.8, style, 0.7, panes);
        expect(fb.charBuf.some((ch) => ch !== 32)).toBe(true);
        for (const { col, row, w, h } of panes) {
          for (let y = row; y < row + h; y++) {
            const start = y * fb.cols + col;
            expect(fb.charBuf.subarray(start, start + w).every((ch) => ch === 32)).toBe(true);
          }
        }
      }
    },
  );

  it('wires :ambient toggle, SSH MOTD crest, packet pulses, and Act title cards in GameEngine', async () => {
    const game = new GameEngine({ skipBoot: true, persist: false });
    const pulses: string[] = [];
    const actions: string[] = [];
    const cards: string[] = [];

    game.onPacketPulse = (from, to, kind) => pulses.push(`${from}->${to}:${kind}`);
    game.onActionFx = (kind) => actions.push(kind);
    game.onTitleCard = (spec) => cards.push(spec.codeName);

    // :ambient toggle
    expect(game.ambientEnabled).toBe(true);
    game.executeExCommand('ambient off');
    expect(game.ambientEnabled).toBe(false);
    game.executeExCommand('ambient on');
    expect(game.ambientEnabled).toBe(true);

    // Loading a mission fires Act title card
    const m2 = CAMPAIGN_MISSIONS[1];
    game.loadMission(m2.id, true);
    expect(cards).toContain(m2.codeName.toUpperCase());

    // Unlock and SSH into a remote host -> verifies MOTD crest + packet pulse + action stamp
    const remote = Array.from(game.network.hosts.values()).find((h) => h.hostname !== 'localhost');
    expect(remote).toBeDefined();
    if (remote) {
      remote.locked = false;
      await game.submitShellCommand(`ssh ${remote.user}@${remote.hostname}`);
      expect(game.shellLines.some((l) => l.text.includes('╭─'))).toBe(true);
      expect(pulses.some((p) => p.includes(remote.hostname) && p.endsWith(':ssh'))).toBe(true);
      expect(actions).toContain('ssh_connect');
    }
  });
});

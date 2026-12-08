import { describe, expect, it } from 'vitest';
import { AsciiFramebuffer } from '../tui/framebuffer';
import { FrameDamageTracker } from '../tui/damage';
import { buildSoftWrappedLines, computeGridMetrics, wrapText } from '../tui/grid';
import { BG, FG, THEMES, buildPaletteUniforms } from '../tui/palette';
import { computeUploadRanges } from '../render/cellUploads';
import { GameEngine } from '../game/store';
import { HitTestRegistry } from '../tui/hitTest';
import { renderActiveModal } from '../ui/modals';
import { renderContextPane } from '../ui/contextPane';
import { computeWorkspaceLayout } from '../ui/workspaceLayout';
import { CodeBuffer } from '../editor/codeBuffer';

describe('Canvas TUI Core Engine', () => {
  it('defines 10 curated dark themes with valid palette uniforms', () => {
    expect(THEMES.length).toBe(10);
    for (const t of THEMES) {
      expect(t.fg.length).toBe(16);
      expect(t.bg.length).toBe(10);
      const u = buildPaletteUniforms(t);
      expect(u.fg.length).toBe(64);
      expect(u.bg.length).toBe(40);
    }
  });

  it('computes pixel-snapped grid metrics cleanly for desktop and compact viewports', () => {
    const desktop = computeGridMetrics(1440, 900, 2);
    expect(desktop.cols).toBeGreaterThanOrEqual(116);
    expect(desktop.rows).toBeGreaterThanOrEqual(34);
    expect(desktop.colPx.length).toBe(desktop.cols + 1);
    expect(desktop.rowPx.length).toBe(desktop.rows + 1);
    expect(desktop.colPx[desktop.cols]).toBeLessThanOrEqual(desktop.pixelW);

    const compact = computeGridMetrics(1024, 700, 1);
    expect(compact.cols).toBeGreaterThanOrEqual(80);
    expect(compact.rows).toBeGreaterThanOrEqual(24);
  });

  it.each([[142, 44], [160, 50], [116, 44]])(
    'renders the complete Help manual and packet headers at %i × %i',
    (cols, rows) => {
      const fb = new AsciiFramebuffer(cols, rows);
      const hits = new HitTestRegistry();
      const game = new GameEngine({ skipBoot: true, persist: false });
      const screen = () => Array.from({ length: rows }, (_, row) =>
        String.fromCharCode(...fb.charBuf.subarray(row * cols, (row + 1) * cols)),
      ).join('\n');
      game.modal = 'help';
      renderActiveModal(fb, hits, game, false);
      const manual = screen();
      expect(manual).not.toMatch(/…|\.{3}/);
      for (const phrase of ['COMMS/PKT/DOCS', 'remote hosts.', 'live targets.', 'Command Palette & Themes',
        'TS Autocomplete', 'Pretty-print JSON/JSONL', 'Horizontal editor scroll', 'Inline Ex command bar', ':sound']) {
        expect(manual).toContain(phrase);
      }
      fb.clear();
      game.modal = 'none';
      game.contextTab = 'PACKETS';
      const rect = computeWorkspaceLayout(cols, rows, 'DEFAULT', true).context!;
      renderContextPane(fb, hits, rect, game);
      const packets = screen();
      expect(packets).not.toMatch(/…|\.{3}/);
      for (const phrase of ['SIEVE: STANDBY', 'Run: sieve load <file>', 'TRAFFIC SPARKLINE', 'streak:0 · ticks:0']) {
        expect(packets).toContain(phrase);
      }
    },
  );

  it('keeps wrapped Help rows reachable on a short single-column screen', () => {
    const fb = new AsciiFramebuffer(64, 18);
    const game = new GameEngine({ skipBoot: true, persist: false });
    game.modal = 'help';
    const rows = new Set<string>();
    for (let offset = 0; offset < 100; offset++) {
      game.helpScroll = offset;
      renderActiveModal(fb, new HitTestRegistry(), game, false);
      for (let y = 0; y < fb.rows; y++) {
        const line = String.fromCharCode(...fb.charBuf.subarray(y * fb.cols, (y + 1) * fb.cols));
        rows.add(line);
      }
      if (game.helpScroll < offset) break;
    }
    const manual = [...rows].join('\n');
    expect(manual).not.toMatch(/…|\.{3}/);
    expect(manual).toContain('Command Palette & Themes');
    expect(manual).toContain('Horizontal editor scroll');
    expect(manual).toContain(':sound');
  });

  it('draws box interior fill without bleeding outside border and renders Braille sparklines', () => {
    const fb = new AsciiFramebuffer(40, 15);
    fb.clear(BG.VOID, FG.BODY);
    fb.drawBox(4, 2, 16, 6, FG.ACCENT, BG.WELL, 'single', 'TEST', FG.BRIGHT);

    // Corner is ┌ (0x250C), interior cell is BG.WELL, cell outside remains BG.VOID
    expect(fb.charBuf[2 * 40 + 4]).toBe(0x250c);
    expect(fb.bgBuf[3 * 40 + 5]).toBe(BG.WELL);
    expect(fb.bgBuf[2 * 40 + 3]).toBe(BG.VOID);

    // Braille sparkline writes U+2800..U+28FF glyphs
    fb.drawBrailleChart(2, 10, 10, 3, [0, 2, 5, 3, 8, 6], FG.GREEN, BG.SURFACE);
    let brailleCount = 0;
    for (let r = 10; r < 13; r++) {
      for (let c = 2; c < 12; c++) {
        const ch = fb.charBuf[r * 40 + c];
        if (ch >= 0x2800 && ch <= 0x28ff) brailleCount++;
      }
    }
    expect(brailleCount).toBe(30);
  });

  it('tracks minimal dirty spans, promotes >28% changes to full, and coalesces upload ranges', () => {
    const fb = new AsciiFramebuffer(50, 20);
    const tracker = new FrameDamageTracker();

    fb.clear(BG.VOID, FG.BODY);
    const first = tracker.diff(fb);
    expect(first.full).toBe(true);

    // Unchanged frame -> zero damage
    const idle = tracker.diff(fb);
    expect(idle.full).toBe(false);
    expect(idle.changedCells).toBe(0);
    if (!idle.full) {
      expect(idle.spans.length).toBe(0);
    }

    // Localized edit -> small dirty span
    fb.drawText(5, 3, 'HELLO', FG.ACCENT, BG.WELL);
    const partial = tracker.diff(fb);
    expect(partial.full).toBe(false);
    expect(partial.changedCells).toBe(5);
    if (!partial.full) {
      expect(partial.spans.length).toBe(1);
      expect(partial.spans[0]).toEqual({ row: 3, startCol: 5, endCol: 10 });
    }

    // Coalescing nearby spans within gap <= 32
    const ranges = computeUploadRanges(
      {
        full: false,
        changedCells: 10,
        hasSwatches: false,
        spans: [
          { row: 2, startCol: 0, endCol: 5 },
          { row: 2, startCol: 10, endCol: 15 },
        ],
      },
      50,
      1000,
    );
    expect(ranges.length).toBe(1);
    expect(ranges[0]).toEqual({ start: 2 * 50, end: 2 * 50 + 15 });

    // >28% change triggers full promotion
    fb.fillRect(0, 0, 50, 10, BG.SURFACE, FG.BRIGHT);
    const big = tracker.diff(fb);
    expect(big.full).toBe(true);
  });

  it('wraps long strings without dropping words', () => {
    const lines = wrapText('alpha beta gamma delta epsilon', 12);
    expect(lines.length).toBeGreaterThanOrEqual(3);
    expect(lines.join(' ')).toBe('alpha beta gamma delta epsilon');
  });

  it('soft-wraps long JSONL audit lines losslessly within viewport width', () => {
    const jsonlLine =
      '{"seq":3,"timestamp":"2026-11-04T02:10:09Z","actor":"svc-maya","ip":"10.42.9.99","action":"EXPORT_MERIDIAN_KEYS","sig":"f49a01bc8e229940ab12cd34ef5678901234567890abcdef"}';
    const wrapped = buildSoftWrappedLines([jsonlLine], 48);
    expect(wrapped.length).toBeGreaterThanOrEqual(4);
    expect(wrapped[0].isContinuation).toBe(false);
    for (let i = 1; i < wrapped.length; i++) {
      expect(wrapped[i].isContinuation).toBe(true);
    }
    let reconstructed = '';
    for (const seg of wrapped) {
      const chunk = jsonlLine.slice(seg.startCol, seg.endCol);
      expect(chunk.length).toBeLessThanOrEqual(48);
      reconstructed += chunk;
    }
    expect(reconstructed).toBe(jsonlLine);
  });

  it('auto-wraps JSONL audit logs, formats pretty JSON non-destructively, and preserves manual scroll', () => {
    const raw =
      '{"seq":1,"actor":"svc-maya","sig":"abc123"}\n{"seq":2,"actor":"kvale","sig":"def456"}';
    const logBuf = new CodeBuffer('/var/log/audit-events.jsonl', raw, 'edge-gw-01', true);
    expect(logBuf.wordWrap).toBe(true);
    expect(logBuf.isJsonLike()).toBe(true);

    expect(logBuf.togglePrettyJson()).toBe(true);
    const prettyLines = logBuf.getDisplayLines();
    expect(prettyLines.length).toBeGreaterThan(8);
    expect(prettyLines.some((l) => l.includes('"actor": "svc-maya"'))).toBe(true);
    // Underlying content stays untouched
    expect(logBuf.getContent()).toBe(raw);

    const tsBuf = new CodeBuffer('/home/kvale/ops/verify.ts', 'const x = ' + 'a'.repeat(120) + ';', 'localhost', false);
    expect(tsBuf.wordWrap).toBe(false);
    tsBuf.ensureCursorVisible(10, 40);
    // Simulate manual horizontal wheel scroll — ensureCursorVisible must NOT snap it back
    tsBuf.scrollX = 30;
    tsBuf.ensureCursorVisible(10, 40);
    expect(tsBuf.scrollX).toBe(30);
    // Moving cursor triggers reveal again
    tsBuf.moveCursor(0, 1, false);
    tsBuf.ensureCursorVisible(10, 40);
    expect(tsBuf.scrollX).toBeLessThanOrEqual(1);
  });
});


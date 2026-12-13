import { describe, expect, it } from 'vitest';
import { GameEngine } from '../game/store';
import { AsciiFramebuffer, SCENE_BG } from '../tui/framebuffer';
import { computeGridMetrics } from '../tui/grid';
import { HitTestRegistry } from '../tui/hitTest';
import { NightCanvas } from '../ui/nightCanvas';
import { CAMPAIGN_MISSIONS } from '../game/campaign';

// Exercise the same cell layout and hit regions as both renderers, without a DOM.
function stage(startMissionId = 'm01-shift-zero', cols = 142, rows = 40) {
  const g = new GameEngine({ persist: false, skipBoot: true, startMissionId });
  const n = g.night,
    scenes = new NightCanvas(n);
  const hits = new HitTestRegistry(),
    fb = new AsciiFramebuffer(cols, rows);
  let time = 0;
  const draw = () => {
    hits.clear();
    fb.clear();
    scenes.sync();
    if (scenes.active) scenes.render(fb, hits, (time += 50), true);
  };
  function text() {
    return Array.from({ length: rows }, (_, i) =>
      String.fromCharCode(...fb.charBuf.subarray(i * cols, (i + 1) * cols)),
    ).join('\n');
  }
  function locate(id: string) {
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const region = hits.hitAt(x, y);
        if (region?.id === 'scene:' + id) return { x, y, region };
      }
    return undefined;
  }
  function click(id: string) {
    const target = locate(id);
    if (!target) throw new Error('Unreachable control ' + id + '\n' + text());
    target.region.onClick!(target.x, target.y, false);
    draw();
  }
  function key(key: string, ctrlKey = false) {
    scenes.ui.key({ key, ctrlKey } as KeyboardEvent);
    draw();
  }
  function insert(value: string) {
    scenes.ui.insert(value);
    draw();
  }
  n.open('room');
  draw();
  return { g, n, fb, scenes, draw, key, insert, click, locate, text };
}

describe('Night scenes in the terminal framebuffer', () => {
  it('finds the five physical landmarks without modifying the network plan', () => {
    const { n, draw, key, click, text } = stage();
    const [target, route] = [n.target, n.route];
    for (let i = 0; i < 5; i++) {
      n.open('network');
      draw();
      key('w');
      expect(text()).toContain('West House');
      if (i === 2) click('look:2');
      else key(String(i + 1));
      expect(n.view).toBe('room');
      expect(n.bearing).toBe(i);
      expect([n.target, n.route]).toEqual([target, route]);
      expect(n.live).toBe(false);
    }
  });
  it('links observed evidence via real hit regions and lets the player correct a theory', () => {
    const { g, n, fb, key, click, draw, text, locate } = stage();
    expect(text()).toContain('INCOMING CALL');
    expect(fb.bgBuf).toContain(SCENE_BG);
    key('1');
    expect(n.incoming).toBe(false);
    click('case');
    expect(locate('pin:sync')).toBeUndefined();
    key('Enter');
    expect(n.show).toBe(false);
    expect(g.activeBuffer?.path).toContain('soc-alerts.log');
    n.open('case');
    draw();
    click('pin:shadow');
    click('pin:sync');
    key('1');
    expect(n.report).toContain('source');
    expect(n.data.links).toHaveLength(0);
    click('theory:1');
    expect(g.network.flags.deduction).toBe(true);
    expect(n.data.links[0]).toEqual(['shadow', 'sync']);
    expect(g.missionCompleted).toBe(false);
  });

  it('lets the player pick up the handset, inspect the drawer and return to the same room', () => {
    const { n, fb, text, click, key, locate } = stage('m12-who-is-0x00');
    click('handset');
    expect(text()).toContain('PRIVATE LINE');
    expect(locate('monitor')).toBeUndefined();
    click('reply1');
    expect(n.incoming).toBe(false);
    click('drawer');
    expect(text()).toContain('BOTTOM DRAWER');
    expect(fb.bgBuf).toContain(SCENE_BG);
    key('Enter');
    expect(locate('monitor')).toBeDefined();
    expect(n.data.pins.filter((pin) => pin.id === 'drawer')).toHaveLength(1);
  });

  it('isolates popup targets, restores the board, and handles note edits without touching the workstation', () => {
    const { g, n, click, insert, key, text, locate } = stage('m03-framed-account', 96, 36);
    const source = g.activeBuffer!.getContent();
    click('case');
    click('photo');
    click('read:still');
    expect(locate('case')).toBeUndefined();
    expect(text()).toContain('INSPECT');
    click('select');
    expect(locate('case')).toBeDefined();
    click('note');
    insert('Late\nshift');
    key('a', true);
    insert('Two coffees');
    key('Enter');
    expect(n.data.pins.some((p) => p.body === 'Two coffees')).toBe(true);
    expect(g.activeBuffer!.getContent()).toBe(source);
    expect(g.shellInput).toBe('');
    key('Escape');
    expect(n.show).toBe(false);
  });

  it('shares route memory and CPU budgets with the canvas program shelf', () => {
    const { g, n, click, insert, key, text } = stage('m02-ghost-cron');
    click('network');
    key('2');
    expect(n.route).toBe('relay');
    click('kit');
    click('name');
    key('a', true);
    insert('pulse2.watch');
    key('Tab');
    key('a', true);
    insert('watch seconds >= 1 every 2s');
    click('start');
    expect(n.data.monitors).toEqual(['pulse2.watch']);
    expect(n.usage).toEqual({ cpu: 1, ram: 6 });
    expect(text()).toContain('1 RUNNING');
    const alerts: [string, boolean][] = [];
    n.onOutput = (name, preview) => alerts.push([name, preview]);
    const samples = n.samples.get('pulse2.watch');
    for (const output of ['lamp', 'pager', 'screen']) {
      click('route:pulse2.watch');
      expect(g.save.apartment?.output).toBe(output);
      click('test:pulse2.watch');
      expect(alerts.at(-1)).toEqual(['pulse2.watch', true]);
      expect(n.samples.get('pulse2.watch')).toBe(samples);
      expect(n.usage).toEqual({ cpu: 1, ram: 6 });
    }
    expect(alerts).toHaveLength(3);
    click('stop:pulse2.watch');
    expect(n.usage.ram).toBe(4);
    click('remove');
    expect(n.program('pulse2.watch')).toBeDefined();
    click('remove');
    expect(n.program('pulse2.watch')).toBeUndefined();
    expect(g.shellInput).toBe('');
  });

  it('preserves unsaved drafts across screens and cancels a replacement', () => {
    const { n, click, key, insert, text } = stage();
    click('kit');
    click('code');
    key('a', true);
    insert('watch leaks >= 3 every 2s');
    click('network');
    click('kit');
    click('script');
    expect(text()).toContain('Keep draft');
    key('Escape');
    click('save');
    expect(n.program('pulse.watch')?.source).toBe('watch leaks >= 3 every 2s');
  });

  it('plays the signal puzzle via number keys, letter keys and the handset', () => {
    const { n, key, click, text } = stage('m09-missing-hours', 96, 36);
    key('1');
    expect(text()).toContain('LOOPBACK TEST');
    key('a');
    key('s');
    key('d');
    expect(text()).toContain('ASD');
    key('c');
    expect(text()).toContain('NO CARRIER');
    click('note2');
    key('s');
    key('a');
    key('2');
    expect(n.signalSolved).toBe(true);
    expect(n.data.choices.signal).toBe('quiet');
    key('Escape');
    click('handset');
    expect(text()).toContain('Reconstruct timeline');
  });

  it('operates the blinds and dimmer from the illustrated room without moving to the desk', () => {
    const { g, n, key, click } = stage();
    key('q');
    key('z');
    expect(g.save.apartment).toMatchObject({ blinds: 0.5, roomLight: 90 });
    click('blinds');
    click('brighten');
    expect(g.save.apartment).toMatchObject({ blinds: 1, roomLight: 100 });
    expect(n.view).toBe('room');
  });
  it('fits a compact desktop window without panning', () => {
    const metrics = computeGridMetrics(800, 550, 1);
    const { locate } = stage('m01-shift-zero', metrics.cols, metrics.rows);
    expect(locate('pan')).toBeUndefined();
    expect(locate('desk')).toBeDefined();
    expect(locate('reply2')).toBeDefined();
  });

  it('pans small grids and shifts the clickable regions by the same amount', () => {
    const { n, click, text, locate } = stage('m01-shift-zero', 46, 21);
    expect(locate('desk')).toBeUndefined();
    click('pan-right');
    click('pan-right');
    expect(text()).toContain('F3 Terminal');
    click('pan-down');
    expect(locate('lead')).toBeDefined();
    click('lead');
    expect(n.view).toBe('case');
    expect(text()).toContain('What did the flood hide?');
  });

  it('keeps the portrait clear of the rank and supports keyboard continuation at 720p', () => {
    const { g, draw, key, text, fb } = stage();
    g.debrief = {
      mission: g.mission,
      elapsedSec: 45,
      rank: 'GHOST',
      maxTrace: 0,
      hintsUsed: 0,
      nextMissionId: 'm02-ghost-cron',
    };
    g.modal = 'debrief';
    draw();
    const rankRow = text()
      .split('\n')
      .findIndex((line) => line.includes('Peak 0%'));
    const lastPortraitRow =
      text()
        .split('\n')
        .findIndex((line) => line.includes('MAYA LIN')) + 5;
    expect(rankRow).toBeGreaterThan(lastPortraitRow);
    expect(
      fb.bgBuf
        .slice(lastPortraitRow * fb.cols + 3, lastPortraitRow * fb.cols + 15)
        .every((bg) => bg === SCENE_BG),
    ).toBe(true);
    expect(fb.bgBuf[rankRow * fb.cols + 3]).not.toBe(SCENE_BG);
    key('Enter');
    expect(g.mission.number).toBe(2);
  });

  it('lays out the room and navigation across all operations at the minimum scene size', () => {
    const { g, n, click, draw, locate } = stage('m01-shift-zero', 96, 36);
    for (const mission of CAMPAIGN_MISSIONS) {
      g.loadMission(mission.id);
      draw();
      expect(locate('enter-terminal'), mission.id).toBeDefined();
      if (n.incoming) expect(locate('reply2'), mission.id).toBeDefined();
      click('network');
      click('case');
      click('kit');
      click('room');
    }
  });

  it('clears scene textures on reuse and strips stale samples from transitions', () => {
    const fb = new AsciiFramebuffer(4, 3);
    fb.scene = {} as HTMLCanvasElement;
    fb.fillRect(0, 0, 4, 3, SCENE_BG);
    const snap = fb.cloneSnapshot();
    expect(snap.bgBuf).not.toContain(SCENE_BG);
    fb.clear();
    expect(fb.scene).toBeNull();
    expect(fb.bgBuf).not.toContain(SCENE_BG);
  });
});

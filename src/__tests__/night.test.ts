import { describe, expect, it } from 'vitest';
import { GameEngine } from '../game/store';
import { blankJournal, normalizeJournal, profile, type Run } from '../game/journal';
import { normalizeSaveState } from '../game/saveState';
import { SANDBOX_MISSION } from '../game/contracts';

const start = (startMissionId = 'm01-shift-zero') =>
  new GameEngine({ persist: false, skipBoot: true, startMissionId });
const memory = (details: Partial<Run>): Run => ({
  op: 1,
  route: 'direct',
  peak: 0,
  seconds: 30,
  actions: 3,
  burned: false,
  ...details,
});

describe('Night shift', () => {
  it('starts in the apartment and preserves unsaved code across views', () => {
    const g = new GameEngine({ persist: false });
    expect(g.night.show).toBe(false);
    g.tick(1800);
    expect(g.night.show).toBe(true);
    const b = g.activeBuffer!;
    b.insertText('// unfinished\n');
    for (const view of ['desk', 'room', 'network', 'case', 'kit', 'desk'] as const) g.night.open(view);
    expect(g.activeBuffer).toBe(b);
    expect(b.getContent()).toContain('// unfinished');
    expect(b.dirty).toBe(true);
  });

  it('requires a real observation in this playthrough, specific exhibits, a finding and a verified program', async () => {
    const g = start(),
      n = g.night;
    await g.submitShellCommand('echo /var/log/soc-alerts.log');
    expect(n.infer('sync', 'shadow', 1)).toBe(false);
    g.openFileInEditor('localhost', '/var/log/soc-alerts.log');
    expect(n.infer('health', 'shadow', 1)).toBe(false);
    expect(n.infer('sync', 'shadow', 0)).toBe(false);
    expect(n.report).toContain('source');
    expect(n.data.links).toHaveLength(0);
    expect(g.network.flags.deduction).toBeFalsy();
    expect(n.infer('shadow', 'sync', 1)).toBe(true);
    expect(g.missionCompleted).toBe(false);
    g.loadMission(g.mission.id, true);
    expect(n.visiblePins.some((p) => p.id === 'sync')).toBe(false);
    expect(n.infer('sync', 'shadow', 1)).toBe(false);
  });

  it('allows the lobby photo to be recovered on a replay even if Maya has been answered', () => {
    const g = start('m03-framed-account');
    g.night.reply(true);
    expect(g.night.discovered.has('still')).toBe(true);
    g.loadMission(g.mission.id);
    expect(g.night.incoming).toBe(false);
    g.night.inspectPhoto();
    expect(g.night.visiblePins.find((p) => p.id === 'still')?.photo).toBe(true);
    expect(g.night.infer('still', 'accusation', 1)).toBe(false);
  });

  it('keeps new cards and links with an exported save, and removes dangling connections', () => {
    const g = start(),
      n = g.night;
    n.clip('Working theory', 'Maya’s shift');
    const pin = n.data.pins[0]!;
    n.link(pin.id, 'ticket');
    const next = start();
    expect(next.importSaveBase64(g.exportSaveBase64())).toBe(true);
    expect(next.night.data.links).toEqual([[pin.id, 'ticket']]);
    expect(next.night.data.pins.find((p) => p.id === pin.id)?.body).toBe('Maya’s shift');
    next.night.removePin(pin.id);
    expect(next.night.data.links).toEqual([]);
  });

  it('recovers debriefs and known hosts from pre-journal saves without fabricating source', () => {
    const old = normalizeSaveState({
      version: 1,
      completedMissions: { 'm01-shift-zero': { completed: true } },
    });
    expect(old.journal?.known).toContain('edge-gw-01');
    expect(old.journal?.pins.map((p) => p.id)).toEqual(['op:1']);
    expect(old.journal?.programs).toEqual([]);
  });

  it('limits imported programs and resumes only valid meters within budget', () => {
    expect(normalizeSaveState({ version: 1 }).journal).toEqual(blankJournal());
    const programs = [
      { name: '../move.ts', source: 'hello' },
      { name: 'notes.ts', source: 'watch trace >= 2 every 1s' },
      { name: 'free.watch', source: 'watch trace >= 2 every 0s' },
      ...['a', 'b', 'c'].map((key) => ({ name: key + '.watch', source: 'watch leaks >= 1 every 1s' })),
    ];
    const journal = normalizeJournal({
      programs,
      monitors: programs.map((p) => p.name),
      pins: [null],
      links: [['a', 'b']],
      choices: { door: 'open', other: 'no' },
    });
    expect(journal.programs.map((p) => p.name)).not.toContain('../move.ts');
    expect(journal.monitors).toEqual(['a.watch', 'b.watch']);
    expect(journal.links).toEqual([]);
    expect(journal.choices).toEqual({ door: 'open' });
  });

  it('brings code back as an independent working copy and never executes it on load', async () => {
    const g = start(),
      n = g.night;
    expect(n.archive('old.sh', 'echo still-here')).toBe(true);
    g.loadMission('m02-ghost-cron');
    expect(g.shellLines.some((l) => l.text.includes('still-here'))).toBe(false);
    expect(n.useProgram('old.sh')).toBe(true);
    expect(g.activeBuffer?.path).toBe('/home/kvale/studio/old.sh');
    await g.runActiveBuffer();
    expect(g.shellLines.some((l) => l.text === 'still-here')).toBe(true);
    g.activeBuffer!.insertText('# changed\n');
    expect(n.program('old.sh')?.source).toBe('echo still-here');
    expect(n.useProgram('old.sh')).toBe(true);
    expect(g.activeBuffer?.path).toBe('/home/kvale/studio/1-old.sh');
  });

  it('keeps the envelope outcome visible when the case board pins the signed shift log', () => {
    const n = start('m06-clean-hands').night;
    n.answerDoor(false);
    expect(n.notice).toContain('envelope');
    expect(n.data.pins.some((pin) => pin.label === 'Signed shift log')).toBe(true);
    expect(n.knock).toBe(false);
  });

  it('runs monitors across operations and shares resources with routes and the door reward', () => {
    const g = start('m06-clean-hands'),
      n = g.night;
    n.archive('pulse.watch', 'watch trace >= 30 every 2s');
    n.archive('frames.watch', 'watch packets == 0 every 3s');
    expect(n.monitor('pulse.watch')).toBe(true);
    expect(n.monitor('frames.watch')).toBe(true);
    expect(n.plan('relay', 'localhost')).toBe(false);
    n.answerDoor(true);
    expect(n.plan('relay', 'localhost')).toBe(true);
    expect(n.usage).toEqual({ ram: 10, cpu: 2 });
    g.applyTrace(35);
    g.tick(2200);
    expect(n.samples.get('pulse.watch')?.alert).toBe(true);
    expect(n.archive('pulse.watch', 'watch seconds == 0 every 1s')).toBe(false);
    g.loadMission('m05-the-wire');
    g.tick(300);
    expect(n.samples.get('pulse.watch')?.value).toBe(0);
    expect(n.ramLimit).toBe(10);
    n.monitor('pulse.watch');
    expect(n.samples.has('pulse.watch')).toBe(false);
  });

  it('changes the counterplay based on previous runs', () => {
    expect(profile([])).toBe('listening');
    expect(profile([memory({ peak: 22 })])).toBe('pursuit');
    expect(profile([memory({ seconds: 120 })])).toBe('inside');
    expect(profile([memory({ actions: 7 })])).toBe('decoy');
    const g = start(),
      n = g.night;
    n.data.runs = [memory({}), memory({})];
    g.loadMission('m05-the-wire');
    expect(n.prediction).toBe(true);
    n.launch();
    n.launch();
    expect(g.defense.trace).toBe(10);
    expect(n.plan('relay', 'localhost')).toBe(false);
    g.applyTrace(100);
    expect(g.modal).toBe('burned');
    g.retryAfterBurned();
    expect(n.rival).toBe('pursuit');
    expect(n.speed).toBe(1.25);
    expect(g.defense.trace).toBe(0);
    expect(n.live).toBe(false);
  });

  it('exposes false dispatches only once, and covers both sweep and manual trace', () => {
    const g = start(),
      n = g.night;
    n.data.runs = [memory({ actions: 8 })];
    g.loadMission('m06-clean-hands');
    expect(n.decoy).toBe(true);
    n.reviewDispatch(false);
    n.reviewDispatch(true);
    expect(n.shield).toBe(5);
    expect(n.plan('witness', 'localhost')).toBe(true);
    g.tick(90000);
    expect(g.defense.trace).toBe(0);
    n.launch();
    expect(n.shield).toBe(17);
    expect(n.notice).not.toContain('Ready to launch');
    g.tick(45000);
    expect(n.shield).toBe(9);
    g.applyTrace(11);
    expect(g.defense.trace).toBe(2);
  });

  it('never counts down before commitment, then respects the chosen clock', () => {
    const g = start('m05-the-wire'),
      n = g.night;
    g.tick(600000);
    expect(g.packetBus.totalTicks).toBe(0);
    n.plan('relay', 'localhost');
    n.launch();
    const pulse = g.mission.packetScenario!.intervalMs;
    g.tick(pulse);
    expect(g.packetBus.totalTicks).toBe(0);
    g.tick(pulse);
    expect(g.packetBus.totalTicks).toBe(1);
  });

  it('requires notes on both sides of the cable pull and remembers the chosen confidant', () => {
    const g = start('m09-missing-hours'),
      n = g.night;
    n.reply(false);
    n.cable();
    expect(n.offline).toBe(false);
    n.sound(2);
    n.cable();
    n.decide('maya');
    expect(n.signalSolved).toBe(false);
    n.sound(1);
    n.sound(0);
    n.decide('maya');
    n.decide('quiet');
    expect(n.signalSolved).toBe(true);
    expect(n.data.pins.find((p) => p.id === 'recording')?.body).toContain('S A');
    expect(n.data.choices.signal).toBe('maya');
    expect(g.missionCompleted).toBe(false);
    g.loadMission('m10-honeytrap');
    expect(n.cover).toBe(18);
  });

  it('keeps story alterations in the fiction and leaves the original program alone', () => {
    const g = start(),
      n = g.night;
    n.archive('mine.ts', '// original');
    g.loadMission('m09-missing-hours');
    expect(g.bash.history.at(-1)).toContain('03:11');
    n.checkClock();
    n.sound(0);
    n.cable();
    n.sound(2);
    n.decide('quiet');
    g.loadMission('m12-who-is-0x00');
    n.drawer();
    expect(n.notice).toContain('daemon0.conf');
    g.openFileInEditor('localhost', '/home/kvale/ops/echo.ts');
    expect(g.activeBuffer?.getContent()).toContain('// original\n// You left this open.');
    expect(g.activeBuffer?.readOnly).toBe(true);
    expect(n.program('mine.ts')?.source).toBe('// original');
    g.loadMission('m17-fork');
    expect(n.silent).toBe(true);
    g.tick(9010);
    expect(n.silent).toBe(false);
    g.loadMission(SANDBOX_MISSION.id);
    expect(n.story).toBe(false);
    expect(n.show).toBe(false);
    expect(g.bash.history).toEqual([]);
  });
});

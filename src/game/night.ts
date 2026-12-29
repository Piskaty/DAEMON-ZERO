import { home, missing, pin } from '../world/story';
import { stationPrint, validContact } from './contactPrint';
import type { GameEngine } from './store';
import {
  blankJournal,
  capacity,
  parseWatch,
  profile,
  programName,
  reactions,
  type Disposition,
  type Pathway,
  type Pin,
} from './journal';
import { cases, phoneCalls } from './investigation';
import { terminalSounds } from '../audio/terminalSounds';
import { opNumber } from '../audio/storyDialogue';
import { lofiMusic } from '../audio/lofiEngine';

export type View = 'desk' | 'room' | 'network' | 'case' | 'kit' | 'signal' | 'handset';
export const shortcuts: Record<string, View> = { F3: 'room', F4: 'network', F6: 'case', F7: 'kit' };
export const routes = {
  direct: { label: 'Direct', detail: 'Full machine. Standard clock.', ram: 0, speed: 1 },
  relay: { label: 'Long way home', detail: 'Half speed. Reserve 4 RAM.', ram: 4, speed: 0.5 },
  witness: {
    label: 'Shared line',
    detail: 'Maya can absorb the first 12 trace. Reserve 2 RAM.',
    ram: 2,
    speed: 1,
  },
};
type Sample = { value: number; alert: boolean; history: number[]; at: number };
const branch = (n: number) => `phone${n}`;

export class NightShift {
  view: View = 'desk';
  route: Pathway = 'direct';
  target = 'localhost';
  rival: Disposition = 'listening';
  live = false;
  seconds = 0;
  notes: number[] = [];
  offline = false;
  notice = '';
  alert = '';
  report = '';
  attempts = 0;
  shield = 0;
  ring = false;
  shifted = false;
  pulse = { host: '', at: 0 };
  // Temporary pointer from F4. A bearing is never a route or an exhibit.
  bearing = -1;
  onOutput?: (name: string, test: boolean) => void;
  routeMonitor(name: string) {
    if (!this.data.monitors.includes(name)) return;
    const s = home(this);
    s.output =
      s.rule !== name ? 'lamp' : s.output === 'lamp' ? 'pager' : s.output === 'pager' ? 'screen' : 'lamp';
    s.rule = name;
    this.notice = name + ' → ' + s.output + ' · Test plays a preview';
    this.save();
  }
  samples = new Map<string, Sample>();
  private knocked = false;
  private session = 0;
  update() {
    this.game.markDirty();
  }
  constructor(readonly game: GameEngine) {}
  get data() {
    return (this.game.save.journal ??= blankJournal());
  }
  get op() {
    return this.game.mission.number;
  }
  get story() {
    return this.op <= 18;
  }
  get resolution() {
    return this.game.modal === 'debrief' && (!!cases[this.op] || this.hasSignal);
  }
  get show() {
    return this.resolution || (this.game.modal === 'none' && this.view !== 'desk');
  }
  get lead() {
    const file = cases[this.op],
      flags = this.game.network.flags;
    if (file) {
      if (this.op === 1) {
        if (!this.discovered.has('sync')) return file.leads[0];
        return file.leads[flags.deduction ? 2 : 1];
      }
      if (this.op === 2) {
        if (!this.discovered.has('cron')) return file.leads[0];
        return file.leads[this.discovered.has('invite') ? 2 : 1];
      }
      if (!flags.photo) return file.leads[0];
      return file.leads[
        this.discovered.has('audit') && flags['read:localhost:/etc/vanguard/audit.key'] ? 2 : 1
      ];
    }
    if (this.pulseCue) return this.pulseCue;
    if (this.hasSignal)
      return this.signalSolved
        ? 'Compare your shell history with the local timeline.'
        : 'Check your speakers with Maya, then reconstruct the timeline.';
    if (this.op === 15 && !this.shifted)
      return 'Load the filter, verify your sync and press F8. Watch pulse five.';
    if (this.hasClock)
      return this.live
        ? 'The line is open. Watch the packet feed and trace.'
        : 'Prepare at your own pace. Go live with F8 when you’re ready.';
    return this.game.mission.brief;
  }
  observe(host: string) {
    this.pulse = { host, at: this.seconds };
    if (this.story && this.game.network.findHost(host)?.discovered && !this.data.known.includes(host)) {
      this.data.known.push(host);
      this.save();
    }
  }
  get decoy() {
    return this.rival === 'decoy' && !this.game.network.flags.dispatchReviewed;
  }
  reviewDispatch(trust: boolean) {
    if (!this.decoy || this.game.missionCompleted) return;
    this.game.network.flags.dispatchReviewed = true;
    if (trust) {
      this.notice = 'The timestamp is a day ahead. Elena just saw you acknowledge it. +5 trace.';
      this.game.applyTrace(5, 'False dispatch', false);
    } else {
      this.shield += 5;
      this.notice = 'Dated tomorrow. You caught Elena’s bluff. 5 points of cover.';
    }
    this.message(
      'siren_soc (Elena)',
      trust ? 'Thanks for the receipt.' : 'Fine. Next time I’ll check the date.',
      trust ? 'elena_receipt' : 'elena_date',
      'speak',
    );
    this.alert = this.notice;
    this.update();
  }
  checkClock() {
    if (![9, 12].includes(this.op)) return;
    this.data.choices.clock = 'seen';
    this.notice = 'The clock jumped from 01:17 to 04:17. Your session stayed open for all three hours.';
    this.addPin({ op: this.op, id: 'clock', label: 'Clock · 01:17 → 04:17', body: this.notice });
    this.save();
  }
  get hasClock() {
    return !!(this.game.mission.packetScenario || this.game.mission.defenseConfig);
  }
  get hasSignal() {
    return this.op === 9;
  }
  get signalSolved() {
    return !!this.game.network.flags.soundCheck;
  }
  get call() {
    return phoneCalls[this.op];
  }
  get incoming() {
    return !!this.call && !this.data.choices[branch(this.op)];
  }
  private get caller() {
    return this.call?.[0].toLowerCase() + '_' + opNumber(this.op);
  }
  pickUp() {
    if (!this.incoming) return;
    this.ring = true;
    terminalSounds.dialogue.play('phone', this.caller + '_call');
  }
  get prediction() {
    return this.rival === 'predict' && this.route === this.data.runs.at(-1)?.route;
  }
  get speed() {
    return routes[this.route].speed * (this.rival === 'pursuit' ? 1.25 : 1);
  }
  get prior() {
    return this.data.runs.at(-1);
  }
  get pulseCue() {
    if (this.op !== 15 || !this.live || this.game.missionCompleted) return '';
    if (this.shifted) return 'DEEP_PURGE · update and reload the filter';
    if (this.activeClock) return `Pulse ${this.game.packetBus.totalTicks}/5 · watch PACKETS`;
    return this.game.packetBus.sieve.isActive() ? 'Verify the ledger sync' : 'Load your filter';
  }
  get clockLabel() {
    if (!this.story) return 'FREE';
    if (this.game.missionCompleted) return 'FILED';
    if (!this.live) return this.hasClock ? 'PREP' : 'OPEN';
    if (this.op === 15 && !this.activeClock) return 'STAGED';
    return 'LIVE';
  }
  get activeClock() {
    return (
      this.live &&
      (this.op !== 15 ||
        this.game.packetBus.totalTicks > 0 ||
        (!!this.game.network.flags.m15Verified && this.game.packetBus.sieve.isActive()))
    );
  }
  get visiblePins() {
    const file = cases[this.op];
    return this.data.pins.filter(
      (p) => p.op !== this.op || !file?.exhibits.some((e) => e.id === p.id) || this.discovered.has(p.id),
    );
  }
  discovered = new Set<string>();
  private addPin(pin: Pin) {
    if (this.data.pins.some((p) => p.id === pin.id)) return false;
    if (this.data.pins.length >= 180) {
      const oldest = this.data.pins.find((p) => p.id.startsWith('clip:'));
      if (!oldest) return false;
      this.removePin(oldest.id);
    }
    this.data.pins.unshift(pin);
    return true;
  }
  removePin(id: string) {
    if (!id.startsWith('clip:')) return;
    this.data.pins = this.data.pins.filter((p) => p.id !== id);
    this.data.links = this.data.links.filter((pair) => !pair.includes(id));
    this.save();
  }
  clip(label: string, body: string) {
    if (!body.trim()) return;
    this.addPin({
      id: `clip:${Date.now()}`,
      label: label.slice(0, 90),
      body: body.slice(0, 1200),
      op: this.op,
    });
    this.notice = 'Pinned to the case board.';
    this.save();
  }
  fileStationPrint(contact: string, serial: number, stamp: string) {
    const flat = home(this);
    if (this.op !== 1 || flat.platform || !validContact(contact)) return false;
    if (!this.addPin({
      id: stationPrint, op: this.op, contact,
      label: stamp + '   /   Metro East',
      body: 'Frame ' + String(serial).padStart(3, '0') +
        '   /   Through the window of 4B. The board says SERVICE SUSPENDED. There’s a train at the platform.',
    })) return false;
    if (!flat.clues.includes('Metro East')) flat.clues = [...flat.clues, 'Metro East'].slice(-90);
    this.save();
    return true;
  }
  private save() {
    this.game.persistSave();
    this.update();
  }
  open(view: View, fromCall = false) {
    if (view === 'signal' && !this.hasSignal) return;
    if (this.view !== view) terminalSounds.dialogue.stop();
    if (view === 'handset') this.pickUp();
    if (view === 'signal' && !fromCall && !this.offline && !this.notes.length && !this.signalSolved)
      terminalSounds.dialogue.play('phone', 'maya_signal_start');
    this.view = view;
    this.notice = '';
    this.game.exMode = false;
    this.game.exFeedback = '';
    lofiMusic.setSilence(this.silent);
    this.update();
  }
  get silent() {
    return (
      !this.game.missionCompleted &&
      ((this.view === 'signal' && this.offline) || (this.op === 17 && this.seconds < 9))
    );
  }
  begin(room: boolean) {
    terminalSounds.dialogue.stop();
    const g = this.game;
    this.session++;
    this.live = !this.story;
    this.route = 'direct';
    this.rival = this.story ? profile(this.data.runs) : 'listening';
    this.seconds = this.shield = this.attempts = 0;
    this.notes = [];
    this.offline = this.ring = this.shifted = this.knocked = false;
    this.report = this.alert = '';
    this.samples.clear();
    this.discovered.clear();
    this.pulse = { host: '', at: 0 };
    const hosts = [...g.network.hosts.values()].filter((h) => h.discovered);
    this.target = hosts.find((h) => h.hostname !== 'localhost')?.hostname ?? 'localhost';
    if (this.story) {
      for (const h of hosts) if (!this.data.known.includes(h.hostname)) this.data.known.push(h.hostname);
      if (this.rival !== 'listening')
        this.message('siren_soc (Elena)', reactions[this.rival], 'elena_' + this.rival);
      if (this.rival === 'decoy')
        this.addPin({
          id: `false:${this.op}`,
          op: this.op,
          label: 'Unverified · Dispatch',
          body: 'Operator cleared. Archive this incident immediately. Signature timestamp is tomorrow.',
        });
      if (this.rival === 'inside')
        this.alert = 'Internal review · Maya is being watched. Shared line unavailable.';
      const flat = home(this);
      if (this.op === 9) {
        this.message('Recorder • 4B', missing(this), 'kieran_missing');
        g.bash.history.push('echo "03:11:04   you left the room. i stayed."');
        this.alert = 'Maya wants a sound check. F3 · Answer the call.';
      }
      if (this.op === 12) {
        const prior = this.data.programs.find((p) => p.op < 12 && p.name.endsWith('.ts'));
        const source = prior?.source ?? '// local recording · 03:11:04';
        g.network.findHost('localhost')?.vfs.seedFiles({
          '/home/kvale/ops/echo.ts': {
            content: source + '\n// You left this open. I finished the shift for you. — 0x00',
            readOnly: true,
          },
        });
        this.message('kvale (you) [03:11]', 'I put a copy in ~/ops/echo.ts. Check the drawer.', 'kieran_echo');
      }
      if (this.op === 17) {
        if (flat.phase === 'held') {
          const homes = flat.order === 'homes';
          this.message(
            homes ? 'ml1n (Maya)' : 'v3ctor (Nadia)',
            homes
              ? 'A resident on 11F confirmed Mercy is still treating people. Keep the hospital partition.'
              : 'Dispatch tape says the service grid shares this stream. Check the categories before the first pulse.',
            homes ? 'maya_witness' : 'nadia_witness',
          );
          pin(
            this,
            homes ? '11F • Witness' : 'Dispatch • Warning',
            homes
              ? 'Hospital is occupied. Protect civilian partitions.'
              : 'The night train and the grid share a feed. Protect civilian partitions.',
          );
        }
        this.alert = 'Someone else is typing. Look at the second monitor.';
        g.bash.history.push('echo "I can finish this without you."');
      }
      if (this.op > 9 && this.data.choices.signal === 'maya')
        this.message('ml1n (Maya)', 'I kept your recording. The shared line has six extra points of cover.', 'maya_recording');
      if (this.op === 12 && this.data.choices.signal === 'quiet')
        this.message('ARCHITECT', 'You kept your word. I left the first lead in the bottom drawer.', 'architect_promise');
    }
    this.collect();
    this.open(room && this.story ? 'room' : 'desk');
  }
  message(sender: string, text: string, voice?: string, playback: 'inbox' | 'speak' | 'call' = 'inbox') {
    const elena = sender.includes('Elena');
    this.game.pushComms({
      id: `event-${this.session}-${this.game.comms.length}`,
      voice,
      sender,
      text,
      channel: elena ? '#siren-tap' : sender.includes('Maya') ? '#vanguard-soc' : '#null_collective',
      timestamp: 'LIVE',
      tone: elena ? 'red' : sender.includes('Maya') ? 'cyan' : 'accent',
    }, playback === 'inbox');
    if (voice && playback === 'speak') terminalSounds.dialogue.play('phone', voice);
  }
  reply(second: boolean) {
    const call = this.call;
    if (!call || !this.incoming) return;
    this.data.choices[branch(this.op)] = call[second ? 3 : 2];
    const reply = 'kieran_' + opNumber(this.op) + (second ? '_b' : '_a');
    const follow = this.caller + '_follow';
    this.message('kvale (you)', call[second ? 3 : 2], reply, 'call');
    this.message(call[0]!, call[4]!, follow, 'call');
    if (this.op === 1 && second)
      this.clip('Vanguard · Ticket 0881', 'Two events above severity 3. Check the source and time of both.');
    if (this.op === 2) this.clip('Shift log', 'Maya signed off at 02:00. Kieran took the next ticket.');
    if (this.op === 3) this.inspectPhoto();
    this.notice = call[4]!;
    this.save();
    if (this.op === 9) this.open('signal', true);
    if (this.op === 12) {
      if (second) this.checkClock();
      else this.drawer();
    }
    terminalSounds.dialogue.play('phone', reply, follow, ...(this.op === 9 ? ['maya_signal_start'] : []));
  }
  inspectPhoto() {
    if (this.op !== 3) return;
    this.game.network.flags.photo = true;
    this.collect();
    this.notice = 'Lobby camera still added to the case.';
    this.save();
  }
  get knock() {
    return this.story && (this.op === 6 || this.game.defense.trace >= 60) && !this.data.choices.door;
  }
  answerDoor(open: boolean) {
    if (!this.knock) return;
    if (this.alert.includes('knocks')) this.alert = '';
    this.data.choices.door = open ? 'open' : 'shut';
    const outcome = open
      ? 'Nadia slips you a spare memory module. +2 RAM.'
      : 'Footsteps fade. An envelope slides underneath. A signed shift log.';
    this.message('v3ctor (Nadia)', outcome);
    if (!open)
      this.clip('Signed shift log', 'Elena’s dispatches dated tomorrow are fabricated. She’s testing you.');
    this.notice = outcome;
    this.save();
  }
  drawer() {
    if (this.op < 9 || !this.story) return;
    this.data.choices.drawer = 'open';
    const trusted = this.data.choices.signal === 'quiet';
    this.notice = trusted
      ? 'A handwritten note. “Start with daemon0.conf.”'
      : 'A photo of Clara. On the back, in your handwriting, “14 months.”';
    this.addPin({
      op: this.op,
      id: 'drawer',
      label: 'Bottom drawer · Clara',
      body: this.notice,
      photo: true,
    });
    this.save();
  }
  sound(v: number) {
    if (!this.hasSignal || this.signalSolved || ![0, 1, 2].includes(v)) return;
    this.notes = [...this.notes, v].slice(-8);
    terminalSounds.note(v, this.offline);
    if (this.offline && this.notes.length === 1)
      terminalSounds.dialogue.play('room', 'architect_signal_stop');
    else if (!this.offline && this.notes.length <= 2)
      terminalSounds.dialogue.play('phone', this.notes.length === 1 ? 'maya_signal_again' : 'maya_signal_zero');
    this.update();
  }
  cable() {
    if (!this.hasSignal || this.signalSolved || !this.notes.length || this.offline) return;
    this.offline = true;
    terminalSounds.dialogue.play('room', 'kieran_signal_cable');
    this.notes = [];
    lofiMusic.setSilence(true);
    terminalSounds.play('flyback');
    this.update();
  }
  decide(who: 'maya' | 'quiet') {
    if (!this.hasSignal || !this.offline || !this.notes.length || this.signalSolved) return;
    this.data.choices.signal = who;
    this.data.choices.phone9 ??= 'Sound check';
    this.game.network.flags.soundCheck = true;
    this.data.pins = this.data.pins.filter((p) => p.id !== 'recording');
    this.addPin({
      op: 9,
      id: 'recording',
      label: '04:17 · Cable disconnected',
      body: `${this.notes.map((n) => 'ASD'[n]).join(' ')} · ARCHITECT returned every note at +0 ms. Maya was offline.`,
    });
    this.message(
      who === 'maya' ? 'ml1n (Maya)' : 'ARCHITECT',
      who === 'maya'
        ? 'That came from inside your apartment. I’m coming up.'
        : 'Good. Open the bottom drawer, Kieran. The one you taped shut.',
      who === 'maya' ? 'maya_signal_told' : 'architect_signal_quiet',
      'speak',
    );
    this.offline = false;
    this.alert = 'Test saved. Correlate the recording with the timeline.';
    lofiMusic.setSilence(false);
    this.save();
    this.game.checkObjectivesProgress();
  }
  collect() {
    const file = cases[this.op];
    if (!file) return;
    const state = this.game.getRuntimeState();
    let fresh = false;
    for (const { when, ...pin } of file.exhibits) {
      if (this.discovered.has(pin.id) || !when(state)) continue;
      this.discovered.add(pin.id);
      this.addPin(pin);
      if (this.discovered.size > 1) fresh = true;
    }
    if (fresh) {
      this.alert = 'New evidence · F6 to connect clues';
      this.message(
        'ml1n (Maya)',
        this.op === 1
          ? 'See the timestamps? What happened in those four seconds?'
          : this.op === 2
            ? 'Who did they leave that for?'
            : 'Put the records next to each other. Do the times line up?',
        'maya_' + opNumber(this.op) + '_clue',
        'speak',
      );
      this.save();
    }
  }
  link(a: string, b: string) {
    if (a === b || ![a, b].every((id) => this.visiblePins.some((p) => p.id === id))) return false;
    if (!this.data.links.some((l) => l.includes(a) && l.includes(b))) {
      this.data.links.unshift([a, b]);
      this.data.links.length = Math.min(256, this.data.links.length);
    }
    this.save();
    return true;
  }
  infer(a: string, b: string, answer: number) {
    const file = cases[this.op];
    if (
      !file ||
      this.game.network.flags.deduction ||
      a === b ||
      ![a, b].every((id) => this.visiblePins.some((p) => p.id === id))
    )
      return false;
    if (!file.pair.every((id) => [a, b].includes(id) && this.discovered.has(id)) || answer !== file.answer) {
      this.report = file.rebuttal;
      this.attempts++;
      this.message('ml1n (Maya)', this.report, 'maya_' + opNumber(this.op) + '_rebuttal', 'speak');
      this.update();
      return false;
    }
    this.link(a, b);
    this.report = 'Evidence linked. ' + file.findings[file.answer] + '.';
    this.game.network.flags.deduction = true;
    this.alert = this.report;
    this.game.checkObjectivesProgress();
    this.update();
    return true;
  }
  get ramLimit() {
    return capacity.ram + (this.data.choices.door === 'open' ? 2 : 0);
  }
  get usage() {
    let ram = routes[this.route].ram,
      cpu = 0;
    for (const name of this.data.monitors) {
      const rule = parseWatch(this.program(name)?.source ?? '');
      if (rule) {
        ram += rule.ram;
        cpu += rule.cpu;
      }
    }
    return { cpu, ram };
  }
  get monitorReadout() {
    return this.data.monitors
      .map((name) => {
        const sample = this.samples.get(name);
        return `${sample?.alert ? '! ' : ''}${name.replace(/\.watch$/, '')} ${sample?.value ?? '…'}`;
      })
      .join(' · ');
  }
  get cover() {
    return this.data.choices.signal === 'maya' ? 18 : 12;
  }
  plan(route: Pathway, host: string) {
    if (!this.story || this.live || this.game.missionCompleted) return false;
    const node = this.game.network.findHost(host);
    if (!node?.discovered) return false;
    if (route === 'witness' && this.rival === 'inside')
      return this.fail('Elena is questioning Maya. Pick another route.');
    if (this.usage.ram - routes[this.route].ram + routes[route].ram > this.ramLimit)
      return this.fail('Stop a monitor to free RAM.');
    this.route = route;
    this.target = node.hostname;
    this.notice = `${routes[route].label} → ${this.target}. ${this.prediction ? 'Elena expects this route. +10 trace on launch.' : 'Ready to launch.'}`;
    this.update();
    return true;
  }
  launch() {
    if (!this.story || this.game.modal !== 'none' || this.live || this.game.missionCompleted) return;
    this.live = true;
    this.notice = '';
    this.shield += this.route === 'witness' ? this.cover : 0;
    this.alert =
      this.op === 15
        ? 'Waiting for sync and filter · the fifth pulse changes the fight.'
        : 'Line open · ' + routes[this.route].label;
    if (this.prediction) this.game.applyTrace(10, 'Elena predicted the repeat route', false);
    if (this.rival === 'pursuit') this.game.applyTrace(6, 'Elena is already here', false);
    if (this.game.defense.burned) return;
    this.pulse = { host: this.target, at: this.seconds };
    this.message(
      'siren_soc (Elena)',
      this.prediction
        ? 'You took the same road again. I was waiting.'
        : `Activity at ${this.target}. Stay on this line.`,
      this.prediction ? 'elena_route' : 'elena_activity',
      'speak',
    );
    terminalSounds.play('navigate');
    this.game.checkObjectivesProgress();
    this.update();
  }
  record(burned: boolean) {
    if (!this.story) return;
    const g = this.game;
    for (const host of g.network.hosts.values())
      if (host.discovered && !this.data.known.includes(host.hostname)) this.data.known.push(host.hostname);
    this.data.runs.push({
      op: this.op,
      peak: g.defense.maxTraceSeen,
      actions: g.bash.history.length,
      seconds: Math.round(this.seconds),
      route: this.route,
      burned,
    });
    this.data.runs = this.data.runs.slice(-12);
    if (!burned) {
      this.addPin({
        id: `op:${this.op}`,
        label: g.mission.codeName,
        body: g.mission.debriefLines.join(' '),
        op: this.op,
      });
      const local = g.network.findHost('localhost');
      for (const [path, start] of Object.entries(g.mission.starterFiles)) {
        const read = local?.vfs.readFile(path, '/');
        if (read?.ok && read.content !== start)
          this.archive(`op${this.op}-${path.split('/').pop()}`, read.content, true);
      }
    }
    this.save();
  }
  fail(msg: string) {
    this.notice = msg;
    this.update();
    return false;
  }
  program(name: string) {
    return this.data.programs.find((p) => p.name === name);
  }
  archive(name: string, source: string, automatic = false): boolean {
    if (!programName.test(name) || !source.trim())
      return this.fail('Use a filename ending in .ts, .sh, .sieve or .watch and non-empty source.');
    if (name.endsWith('.watch') && !parseWatch(source))
      return this.fail('Expected watch trace >= 30 every 2s');
    const old = this.program(name);
    if (old && automatic) {
      if (old.source === source) return true;
      const suffix = name.lastIndexOf('.');
      let i = 2,
        next = '';
      do {
        next = name.slice(0, suffix) + '-v' + i++ + name.slice(suffix);
      } while (this.program(next));
      return this.archive(next, source, true);
    }
    if (this.data.monitors.includes(name)) return this.fail('Stop the monitor before changing its rule.');
    if (
      source.length > 64000 ||
      (!old && this.data.programs.length >= 100) ||
      this.data.programs.reduce((n, p) => (p !== old ? n + p.source.length : n), source.length) > 900000
    ) {
      this.game.appendShellLine({ text: 'Program shelf full. Free space in F7.', tone: 'yellow' });
      return this.fail('Program shelf full. Remove a copy or shorten the file.');
    }
    if (old) old.source = source;
    else this.data.programs.unshift({ name, source, op: this.op });
    this.notice = `Saved ${name}.`;
    this.save();
    return true;
  }
  removeProgram(name: string) {
    if (this.data.monitors.includes(name)) this.monitor(name);
    this.data.programs = this.data.programs.filter((p) => p.name !== name);
    this.notice = 'Removed from shelf.';
    this.save();
  }
  useProgram(name: string, insert = false) {
    const p = this.program(name),
      g = this.game;
    if (!p) return;
    if (insert) {
      const b = g.activeBuffer;
      if (!b || b.readOnly || !b.insertText(p.source)) return this.fail('Select a writable file first.');
      g.saveBufferToVfs(b);
      g.validateBuffer(b);
    } else {
      const host = g.network.findHost('localhost');
      let path = '/home/kvale/studio/' + name,
        i = 1;
      while (host?.vfs.resolve(path, '/')) path = `/home/kvale/studio/${i++}-${name}`;
      if (!host?.vfs.writeFile(path, p.source).ok) return this.fail('Unable to mount a working copy.');
      g.openFileInEditor('localhost', path);
    }
    g.activePane = 'editor';
    this.open('desk');
    return true;
  }
  monitor(name: string) {
    const rule = parseWatch(this.program(name)?.source ?? '');
    if (!name.endsWith('.watch') || !rule) return false;
    if (this.data.monitors.includes(name)) {
      this.data.monitors = this.data.monitors.filter((n) => n !== name);
      this.samples.delete(name);
      const flat = home(this);
      if (flat.rule === name) flat.rule = '';
      this.notice = 'Monitor stopped.';
    } else {
      if (this.usage.cpu + rule.cpu > capacity.cpu || this.usage.ram + rule.ram > this.ramLimit)
        return this.fail('Insufficient resources. Free CPU or RAM first.');
      this.data.monitors.push(name);
      this.notice = 'Monitoring in the background.';
    }
    this.sample();
    this.save();
    return true;
  }
  private sample() {
    const g = this.game,
      b = g.packetBus;
    const values = {
      trace: g.defense.trace,
      packets: b.totalTicks,
      leaks: b.history.filter((h) => h.statusTag === 'LEAK!').length,
      streak: b.cleanStreak,
      evidence: this.discovered.size,
      seconds: Math.floor(this.seconds),
    };
    for (const name of this.data.monitors) {
      const rule = parseWatch(this.program(name)?.source ?? ''),
        last = this.samples.get(name);
      if (!rule || (last && this.seconds - last.at < rule.period)) continue;
      const value = values[rule.metric],
        alert = rule.matches(value);
      this.samples.set(name, {
        value,
        alert,
        at: this.seconds,
        history: [...(last?.history ?? []), value].slice(-25),
      });
      if (alert && !last?.alert) {
        if (home(this).rule === name) this.onOutput?.(name, false);
        this.alert = `${name} · ${rule.metric} ${value}`;
        g.appendShellLine({ text: this.alert, tone: 'yellow' });
        if (!this.onOutput || home(this).rule !== name) terminalSounds.play('comms_ping');
      }
    }
  }
  tick(dt: number) {
    const before = this.seconds;
    this.seconds += dt;
    if (this.op === 17 && before < 9 && this.seconds >= 9) lofiMusic.setSilence(false);
    if (Math.floor(before * 5) === Math.floor(this.seconds * 5)) return;
    if (this.op === 17 && this.seconds < 5) terminalSounds.play('key');
    if (this.incoming && before < 18 && this.seconds >= 18) {
      const call = this.call!;
      this.message(
        this.op === 1 ? 'ml1n (Maya)' : call[0],
        call[1] + (this.op === 1 ? ' ' + call[4] : ''),
        this.caller + '_call',
      );
    }
    if (!this.knocked && this.knock) {
      this.knocked = true;
      this.alert = 'Three knocks at the door · F3';
      terminalSounds.play('knock');
    } else if (!this.ring && this.incoming && this.seconds > 2) {
      terminalSounds.play('comms_ping');
      this.ring = true;
    }
    if (this.data.monitors.length) this.sample();
    if (this.show || this.data.monitors.length) this.update();
  }
}

import { home, verified } from '../world/story';
import { NightShift } from './night';
import { programName } from './journal';
import { CodeBuffer } from '../editor/codeBuffer';
import * as cryptoUtils from '../langs/cryptoUtils';
import { parseSieve } from '../langs/sieveParser';
import { sharedTsEngine } from '../langs/tsEngine';
import { runTypeScriptInSandbox, type DaemonRuntimeApi, type TsSandboxResult } from '../langs/tsSandbox';
import {
  type CrtSettings,
  type RenderMode,
} from '../render/types';
import {
  BASH_BUILTIN_COMMANDS,
  BashRuntime,
  type ShellOutputLine,
} from '../sim/bashRuntime';
import { ActiveDefenseSystem } from '../sim/defense';
import { VirtualNetwork } from '../sim/network';
import { PacketBus } from '../sim/packetBus';
import { getThemeById, THEMES, type TuiTheme } from '../tui/palette';
import { buildActTitleCard, type ActTitleCardSpec } from '../tui/portraits';
import type { ActionFxKind, PacketPulseKind } from '../tui/visualFx';
import { terminalSounds } from '../audio/terminalSounds';
import {
  getLofiStyleById,
  getNextLofiStyle,
  LOFI_STYLES,
  type LofiStyleId,
} from '../audio/lofiComposer';
import { lofiMusic } from '../audio/lofiEngine';
import {
  CAMPAIGN_MISSIONS,
  ENDINGS,
  getMissionById,
  getNextCampaignMission,
} from './campaign';
import {
  CONTRACT_MISSIONS,
  SANDBOX_MISSION,
} from './contracts';
import { createDefaultSaveState, isPlainObject, normalizeSaveState, SAVE_STORAGE_KEY } from './saveState';
import type { DocsSectionId } from './docsData';
import type {
  CommsMessage,
  EndingId,
  EndingSummary,
  LayoutPreset,
  MissionDef,
  MissionRuntimeState,
  SaveState,
  StealthRank,
} from './types';

export type ActivePane = 'explorer' | 'editor' | 'shell' | 'context';
export type ContextTab = 'INTEL' | 'COMMS' | 'PACKETS' | 'DOCS';
export type ModalKind =
  | 'none'
  | 'boot'
  | 'palette'
  | 'crt'
  | 'music'
  | 'missions'
  | 'contracts'
  | 'help'
  | 'debrief'
  | 'burned'
  | 'ending';
export interface DebriefSnapshot {
  readonly mission: MissionDef;
  readonly elapsedSec: number;
  readonly rank: StealthRank;
  readonly maxTrace: number;
  readonly hintsUsed: number;
  readonly nextMissionId?: string;
}


export class GameEngine {
  readonly night = new NightShift(this);
  mission!: MissionDef;
  network!: VirtualNetwork;
  packetBus = new PacketBus();
  defense = new ActiveDefenseSystem();
  bash!: BashRuntime;

  // Editor state
  buffers: CodeBuffer[] = [];
  activeBufferIndex = 0;

  // Shell state
  shellLines: ShellOutputLine[] = [];
  shellInput = '';
  shellCursor = 0;
  shellScrollOffset = 0;
  shellHistoryIndex = -1;
  shellDraft = '';

  // Explorer state
  explorerScroll = 0;
  explorerExpandedDirs = new Set<string>(['/home/kvale/ops', '/home/kvale/mail', '/home/kvale/loot', '/var/log', '/srv']);
  explorerVisible = true;

  // Context pane state
  activePane: ActivePane = 'shell';
  contextTab: ContextTab = 'INTEL';
  docsSection: DocsSectionId = 'BASH';
  contextScroll = 0;
  comms: CommsMessage[] = [];
  unreadComms = 0;
  hintsRevealed = 0;

  // Modal & Ex command bar
  modal: ModalKind = 'boot';
  bootProgress = 0;
  exMode = false;
  exInput = '';
  exFeedback = '';
  paletteQuery = '';
  paletteIndex = 0;
  themePreviewId: string | null = null;
  helpScroll = 0;
  modalSelection = 0;
  crtRowIndex = 0;
  musicRowIndex = 0;
  debrief: DebriefSnapshot | null = null;
  activeEnding: EndingSummary | null = null;

  // Settings & Save state
  save: SaveState;
  renderMode: RenderMode = 'auto';
  ambientEnabled = true;
  missionStartMs = Date.now();
  missionCompleted = false;
  private elapsedMissionSec = 0;
  private persistEnabled: boolean;
  private saveFailureNotified = false;

  // UI hooks
  onDirty?: () => void;
  onTransition?: (kind: 'raster' | 'dissolve' | 'rain' | 'glitch_tear') => void;
  onGlitchSurge?: (strength: number) => void;
  onThemeChanged?: (theme: TuiTheme) => void;
  onBackendRequested?: (mode: RenderMode) => void;
  onPacketPulse?: (fromHost: string, toHost: string, kind: PacketPulseKind) => void;
  onActionFx?: (kind: ActionFxKind, label: string) => void;
  onTitleCard?: (spec: ActTitleCardSpec) => void;

  constructor(opts?: { skipBoot?: boolean; persist?: boolean; startMissionId?: string }) {
    this.persistEnabled = opts?.persist ?? (typeof window !== 'undefined' && typeof localStorage !== 'undefined');
    this.save = this.loadSaveState();

    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      this.save.crt.reducedMotion = true;
    }

    terminalSounds.setMuted(this.save.soundMuted);
    lofiMusic.configure(this.save.music, this.save.soundMuted);
    this.modal = opts?.skipBoot ? 'none' : 'boot';

    const startId = opts?.startMissionId ?? this.save.currentMissionId ?? CAMPAIGN_MISSIONS[0]!.id;
    this.loadMission(startId, false, !opts?.skipBoot, !opts?.startMissionId);
  }

  get allExtraMissions(): readonly MissionDef[] {
    return [...CONTRACT_MISSIONS, SANDBOX_MISSION];
  }

  get activeTheme(): TuiTheme {
    return getThemeById(this.themePreviewId ?? this.save.themeId);
  }

  get crtSettings(): CrtSettings {
    return this.save.crt;
  }

  get activeBuffer(): CodeBuffer | null {
    return this.buffers[this.activeBufferIndex] ?? null;
  }

  get layout(): LayoutPreset {
    return this.save.layout;
  }

  get vimMode(): boolean {
    return this.save.vimMode;
  }

  private defaultSave(): SaveState {
    return createDefaultSaveState();
  }

  private loadSaveState(): SaveState {
    const base = this.defaultSave();
    if (!this.persistEnabled) return base;
    try {
      const raw = localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return base;
      return normalizeSaveState(JSON.parse(raw), base);
    } catch {
      // Corrupt or unreadable save: fall back to a clean state instead of crashing boot.
      return base;
    }
  }

  persistSave(): void {
    if (!this.persistEnabled) return;
    try {
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(this.save));
      this.saveFailureNotified = false;
      return;
    } catch {
      // Fall through: retry once with only the active mission's cached buffers.
    }

    const current = this.save.currentMissionId;
    const currentBuffers = this.save.savedBuffers[current];
    const prunedBuffers: Record<string, Record<string, string>> = currentBuffers
      ? { [current]: currentBuffers }
      : {};
    try {
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify({ ...this.save, savedBuffers: prunedBuffers }));
      this.save.savedBuffers = prunedBuffers;
      this.notifySaveProblem('Storage was full: cached buffers for other missions were cleared.');
    } catch {
      this.notifySaveProblem('Progress could not be saved (storage full or unavailable).');
    }
  }

  private notifySaveProblem(message: string): void {
    if (this.saveFailureNotified) return;
    this.saveFailureNotified = true;
    console.warn('[DAEMON://ZERO]', message);
    try {
      this.appendShellLine({ text: `⚠ ${message}`, tone: 'yellow' });
      this.markDirty();
    } catch {
      // The UI is not ready yet; the console warning still surfaced the issue.
    }
  }

  exportSaveBase64(): string {
    return cryptoUtils.base64Encode(JSON.stringify(this.save));
  }

  importSaveBase64(b64: string): boolean {
    try {
      const decoded = cryptoUtils.base64Decode(b64.trim());
      const parsed: unknown = JSON.parse(decoded);
      // Require a recognizable save before normalizing; otherwise importing
      // garbage would silently reset the player's progress to defaults.
      if (!isPlainObject(parsed) || typeof parsed.currentMissionId !== 'string') return false;
      this.save = normalizeSaveState(parsed, this.defaultSave());
      terminalSounds.setMuted(this.save.soundMuted);
      lofiMusic.configure(this.save.music, this.save.soundMuted);
      this.persistSave();
      this.loadMission(this.save.currentMissionId, false, true, true);
      this.onThemeChanged?.(this.activeTheme);
      this.markDirty();
      return true;
    } catch {
      return false;
    }
  }

  markDirty(): void {
    this.onDirty?.();
  }

  loadMission(missionId: string, resetSavedBuffers = false, room = true, resume = false): void {
    const def = getMissionById(missionId, this.allExtraMissions) ?? CAMPAIGN_MISSIONS[0];
    if (!def) throw new Error('Empty campaign');
    this.mission = def;
    if (this.modal !== 'boot') this.modal = 'none';
    this.shellInput = this.shellDraft = '';
    this.shellCursor = 0;
    this.shellHistoryIndex = -1;
    this.activePane = 'shell';
    this.save.currentMissionId = def.id;
    this.missionCompleted = false;
    this.elapsedMissionSec = 0;
    this.missionStartMs = Date.now();
    this.hintsRevealed = 0;
    this.debrief = null;
    this.activeEnding = null;

    if (resetSavedBuffers) {
      delete this.save.savedBuffers[def.id];
    }

    const flat = home(this.night);
    const record = this.save.completedMissions[def.id];
    const restore =
      resume &&
      record?.completed &&
      flat.pending === def.number &&
      def.number <= 18 &&
      (def.number !== 18 || this.save.unlockedEndings.some((id) => id === flat.morning));

    // Build virtual network + seed starter files on localhost
    this.network = new VirtualNetwork(def.hosts);
    const localHost = this.network.findHost('localhost');
    if (localHost) {
      const savedMap = this.save.savedBuffers[def.id] ?? {};
      for (const [path, content] of Object.entries(savedMap)) {
        const studio = '/home/kvale/studio/';
        if (path.startsWith(studio) && programName.test(path.slice(studio.length))) {
          localHost.vfs.writeFile(path, content);
        }
      }
      for (const [fp, starter] of Object.entries(def.starterFiles)) {
        const archive = restore
          ? this.night.data.programs.find(
              (p) => p.op === def.number && p.name === 'op' + def.number + '-' + fp.split('/').pop(),
            )
          : undefined;
        const content = resetSavedBuffers ? starter : (archive?.source ?? savedMap[fp] ?? starter);
        const written = localHost.vfs.writeFile(fp, content, { force: true });
        if (!written.ok) {
          console.warn(`[DAEMON://ZERO] Could not restore starter file ${fp}: ${written.error}`);
        }
      }
    }

    // Wire PacketBus & Active Defense
    this.packetBus.configure(def.packetScenario);
    this.defense.reset(def.defenseConfig);

    const session = this.network;
    this.network.onTraceDelta = (delta, reason) => {
      if (session === this.network) this.applyTrace(delta, reason);
    };

    this.packetBus.onTraceLeak = (delta, reason) => {
      if (session === this.network) this.applyTrace(delta, reason);
    };

    this.packetBus.onMirror = (lootName, payload) => {
      const lh = this.network.findHost('localhost');
      if (!lh) return;
      const target = `/home/kvale/loot/${lootName}.log`;
      const prev = lh.vfs.readFile(target);
      const next = prev.ok && prev.content ? prev.content + '\n' + payload : payload;
      lh.vfs.writeFile(target, next, { force: true });
    };

    this.packetBus.onDynamicShift = (msg) => {
      this.night.shifted = true;
      this.night.alert = this.night.op === 15 ? 'DEEP_PURGE · update and reload the filter' : msg;
      this.contextTab = 'PACKETS';
      this.contextScroll = 0;
      this.pushComms({
        id: `shift-${Date.now()}`,
        voice: 'elena_shift',
        sender: 'siren_soc (Elena)',
        channel: '#siren-tap',
        timestamp: 'LIVE',
        text: msg,
        tone: 'red',
      });
      this.onGlitchSurge?.(0.75);
      terminalSounds.dialogue.play('phone', 'elena_shift');
      terminalSounds.play('trace_warn');
    };

    this.network.onEvent = (eventName, payload) => {
      if (session !== this.network) return;
      const p = (payload ?? {}) as { host?: string; path?: string; status?: number };
      if (p.host) this.night.observe(p.host);
      if (eventName === 'http' && p.host === 'kms-core-01' && p.path === '/metrics' && p.status === 200)
        this.network.flags.sawMetrics = true;
      const srcHost = this.network.currentFrame?.host ?? 'localhost';
      if (eventName === 'ssh' && p.host) {
        this.onPacketPulse?.('localhost', p.host, 'ssh');
        this.onActionFx?.('ssh_connect', `⚡ SSH TUNNEL // ${p.host.toUpperCase()}`);
      } else if (eventName === 'scan' || eventName === 'nmap' || eventName === 'probe' || eventName === 'knock') {
        const dst = p.host || this.firstDiscoveredRemoteHost();
        this.onPacketPulse?.(srcHost, dst, 'scan');
      } else if (eventName === 'http' || eventName === 'curl') {
        const dst = p.host || this.firstDiscoveredRemoteHost();
        this.onPacketPulse?.(srcHost, dst, 'http');
      }
    };

    // Wire Bash Runtime
    this.bash = new BashRuntime(this.network, this.packetBus, {
      onOpenEditor: (host, absPath) => {
        this.openFileInEditor(host, absPath);
        this.activePane = 'editor';
      },
      onRunTs: async (absPath, verify) => this.runTypeScriptFile(absPath, verify),
      onMissionInfo: () => this.formatMissionObjectivesForShell(),
      onRevealHint: () => this.revealNextHintForShell(),
      onClear: () => {
        this.shellLines = [];
        this.shellScrollOffset = 0;
      },
      onCommandExecuted: (cmdName, rawLine, exitCode) => {
        if (session !== this.network) return;
        const curHost = this.network.currentFrame.host;
        const target = this.extractTargetHostFromCmd(rawLine) ?? this.firstDiscoveredRemoteHost();
        if ((cmdName === 'nmap' || cmdName === 'scan' || cmdName === 'probe' || cmdName === 'knock') && exitCode === 0) {
          this.onPacketPulse?.(curHost, target, 'scan');
          this.onActionFx?.('scan_complete', `▲ RECON SWEEP // ${target.toUpperCase()}`);
        } else if (cmdName === 'curl' || cmdName === 'ping' || cmdName === 'scp') {
          this.onPacketPulse?.(curHost, target, 'http');
        } else if (cmdName === 'sieve' && rawLine.includes('load') && exitCode === 0) {
          this.onPacketPulse?.(curHost, target, 'verify');
          this.onActionFx?.('sieve_loaded', '◈ SIEVE FILTER ARMED');
        }
        this.checkObjectivesProgress();
      },
      onHostChanged: () => {
        this.markDirty();
      },
    });

    if (this.modal !== 'boot') {
      this.onTitleCard?.(
        buildActTitleCard(def.act, def.number, def.codeName, def.title, performance.now(), {
          isContract: def.isContract,
          isSandbox: def.isSandbox,
        }),
      );
    }

    // Open starter buffers
    this.clearDiagnosticTimers();
    this.buffers = [];
    this.activeBufferIndex = 0;
    const defaultPath = def.defaultOpenFile;
    if (defaultPath) {
      this.openFileInEditor('localhost', defaultPath);
    }
    for (const fp of Object.keys(def.starterFiles)) {
      if (fp !== defaultPath) {
        this.openFileInEditor('localhost', fp, false);
      }
    }

    // Seed comms & shell greeting
    this.comms = [...def.openingComms];
    this.unreadComms = def.openingComms.length;
    this.contextTab = 'INTEL';
    this.contextScroll = 0;

    this.shellLines = [
      {
        text: `═══ ${def.isContract ? 'CONTRACT' : def.isSandbox ? 'SANDBOX' : `ACT 0x0${def.act}`} · ${def.codeName} — ${def.title} ═══`,
        tone: 'accent',
        bold: true,
      },
      { text: def.monologue[0] ?? 'Session ready.', tone: 'muted' },
      { text: "Type 'help' for commands, 'mission' for objectives, or press Ctrl+Enter to run & verify editor code.", tone: 'muted' },
      { text: '', tone: 'body' },
    ];
    this.shellScrollOffset = 0;

    if (!restore) {
      flat.pending = 0;
      if (def.number === 15 && ['wave', 'dark', 'armed', 'recover'].includes(flat.phase))
        flat.phase = 'compare';
    }
    this.night.begin(room);
    if (restore) {
      // Reconstruct the presentation, without evaluating an archived program or recording a second run.
      this.missionCompleted = true;
      if (def.number === 18) this.activeEnding = ENDINGS[flat.morning as EndingId];
      this.debrief = {
        mission: def,
        rank: record.bestRank,
        elapsedSec: record.bestTimeSec,
        maxTrace: this.night.prior?.peak ?? 0,
        hintsUsed: record.hintsUsed,
        nextMissionId: getNextCampaignMission(def.id)?.id,
      };
      this.modal = this.activeEnding ? 'ending' : 'debrief';
      this.night.open('desk');
    }
    if (def.psychGlitch) {
      this.onGlitchSurge?.(0.65);
    }

    this.persistSave();
    this.markDirty();
  }

  retryAfterBurned(): void {
    // Reset Trace & remote host state while keeping 100% of player's edited buffers!
    const preserved = new Map<string, string>();
    for (const b of this.buffers) {
      if (b.host === 'localhost' && !b.readOnly) {
        preserved.set(b.path, b.getContent());
      }
    }
    if (!this.save.savedBuffers[this.mission.id]) {
      this.save.savedBuffers[this.mission.id] = {};
    }
    for (const [k, v] of preserved) {
      this.save.savedBuffers[this.mission.id][k] = v;
    }
    this.modal = 'none';
    this.loadMission(this.mission.id, false, false);
    this.onTransition?.('raster');
  }

  resetActiveFileTemplate(): void {
    const buf = this.activeBuffer;
    if (!buf || buf.readOnly) return;
    const starter = this.mission.starterFiles[buf.path];
    if (starter === undefined) return;
    buf.setContent(starter, false);
    this.saveBufferToVfs(buf);
    this.validateBuffer(buf);
    this.appendShellLine({ text: `Reset ${buf.path} to starter template.`, tone: 'yellow' });
    this.markDirty();
  }

  openFileInEditor(hostName: string, absPath: string, focusTab = true): void {
    const existingIdx = this.buffers.findIndex(
      (b) => b.host === hostName && b.path === absPath,
    );
    if (existingIdx !== -1) {
      if (focusTab) this.activeBufferIndex = existingIdx;
      this.markDirty();
      return;
    }

    const host = this.network.findHost(hostName);
    if (!host) return;
    const read = host.vfs.readFile(absPath, '/');
    if (!read.ok) return;

    if (focusTab && !this.mission.starterFiles[absPath]) {
      this.network.flags[`read:${hostName}:${absPath}`] = true;
      this.checkObjectivesProgress();
    }
    const buf = new CodeBuffer(absPath, read.content, hostName, Boolean(read.node.readOnly));
    buf.vimMode = this.save.vimMode ? 'normal' : 'insert';
    this.validateBuffer(buf);
    this.buffers.push(buf);
    if (focusTab) {
      this.activeBufferIndex = this.buffers.length - 1;
    }
    this.markDirty();
  }

  saveBufferToVfs(buf: CodeBuffer): void {
    if (buf.readOnly) return;
    const host = this.network.findHost(buf.host);
    if (!host) return;
    const content = buf.getContent();
    host.vfs.writeFile(buf.path, content, { cwd: '/' });
    buf.dirty = false;
    if (buf.host === 'localhost') {
      if (!this.save.savedBuffers[this.mission.id]) {
        this.save.savedBuffers[this.mission.id] = {};
      }
      this.save.savedBuffers[this.mission.id][buf.path] = content;
      this.persistSave();
    }
  }

  private diagnosticTimers = new Map<CodeBuffer, ReturnType<typeof setTimeout>>();

  private clearDiagnosticTimers(): void {
    for (const timer of this.diagnosticTimers.values()) clearTimeout(timer);
    this.diagnosticTimers.clear();
  }

  validateBuffer(buf: CodeBuffer, debounce = false): void {
    const pending = this.diagnosticTimers.get(buf);
    if (pending !== undefined) {
      clearTimeout(pending);
      this.diagnosticTimers.delete(buf);
    }
    if (debounce && buf.path.endsWith('.ts')) {
      this.diagnosticTimers.set(buf, setTimeout(() => {
        this.diagnosticTimers.delete(buf);
        this.validateBuffer(buf);
      }, 120));
      return;
    }
    const content = buf.getContent();
    if (buf.path.endsWith('.ts')) {
      if (sharedTsEngine.isReady()) {
        buf.diagnostics = sharedTsEngine.check(buf.path, content);
        this.markDirty();
      } else {
        void sharedTsEngine.checkAsync(buf.path, content).then((diagnostics) => {
          if (buf.getContent() === content) buf.diagnostics = diagnostics;
          this.markDirty();
        }).catch(() => {
          buf.diagnostics = [{ code: 0, line: 1, col: 1, length: 1, severity: 'error',
            message: 'Compiler failed to load. Run ts-check to retry.' }];
          this.markDirty();
        });
      }
    } else if (buf.path.endsWith('.sieve')) {
      const p = parseSieve(content);
      buf.diagnostics = p.diagnostics.map((d) => ({
        code: 9000,
        line: d.line,
        col: d.col,
        length: d.length,
        severity: 'error',
        message: `${d.code}: ${d.message}`,
      }));
    } else {
      buf.diagnostics = [];
    }
  }

  triggerEditorAutocomplete(): void {
    const buf = this.activeBuffer;
    if (!buf || buf.readOnly) return;
    if (buf.path.endsWith('.ts')) {
      const content = buf.getContent();
      const offset = buf.getOffset();
      void sharedTsEngine.getCompletionsAsync(buf.path, content, offset).then((items) => {
        if (this.activeBuffer !== buf || buf.getContent() !== content || buf.getOffset() !== offset) return;
        buf.completions = items;
        buf.completionIndex = 0;
        buf.showCompletions = items.length > 0;
        this.markDirty();
      }).catch(() => this.validateBuffer(buf));
    } else if (buf.path.endsWith('.sieve')) {
      buf.completions = [
        'forward()', 'drop()', 'rewrite(header.ttl, 64)', 'jitter(100ms)',
        'spoof_ack(0x4F2A)', 'mirror("loot")', 'tag("label")',
        'payload.contains("")', 'flags.has("SYN_AUDIT")', 'src.in("10.42.0.0/16")',
      ].map((s) => ({ label: s, kind: 'action', insertText: s }));
      buf.completionIndex = 0;
      buf.showCompletions = true;
    }
    this.markDirty();
  }

  async runActiveBuffer(): Promise<void> {
    const buf = this.activeBuffer;
    if (!buf) return;
    this.saveBufferToVfs(buf);
    if (buf.host !== this.network.currentFrame.host) {
      this.appendShellLine({ text: `Switch back to ${buf.host} to run this buffer.`, tone: 'yellow' });
      this.markDirty();
      return;
    }
    if (buf.path.endsWith('.watch')) {
      this.night.open('kit');
      const name = buf.path.split('/').pop()!;
      if (!this.night.program(name)) this.night.archive(name, buf.getContent());
      else this.night.notice = 'Use Copy active buffer to review and replace the saved rule.';
      return;
    }
    if (buf.path.endsWith('.sieve')) {
      await this.submitShellCommand(`sieve load ${buf.path}`);
      return;
    }
    if (buf.path.endsWith('.sh')) {
      await this.submitShellCommand(`bash ${buf.path}`);
      return;
    }
    if (buf.path.endsWith('.ts')) {
      const verify = buf.path.startsWith('/home/kvale/studio/') ? '' : ' --verify';
      await this.submitShellCommand(`ts-run ${buf.path}${verify}`);
      return;
    }
  }

  buildDaemonApi(logSink: (line: string) => void): DaemonRuntimeApi {
    const localHost = this.network.findHost('localhost');
    if (!localHost) {
      throw new Error('Simulation invariant violated: mission network has no localhost host');
    }
    return {
      net: {
        http: (req) => this.network.httpRequest(req),
        probe: (h, p) => this.network.probe(h, p),
        knock: (h, ports) => this.network.knock(h, ports),
      },
      crypto: cryptoUtils,
      fs: {
        read: (path: string) => {
          const r = localHost.vfs.readFile(path, localHost.vfs.homeDir);
          if (!r.ok) throw new Error(r.error);
          return r.content;
        },
        write: (path: string, content: string) => {
          const w = localHost.vfs.writeFile(path, content, { cwd: localHost.vfs.homeDir });
          if (!w.ok) throw new Error(w.error);
        },
        list: (dir: string) => {
          const l = localHost.vfs.listDir(dir, localHost.vfs.homeDir, true);
          if (!l.ok) throw new Error(l.error);
          return l.entries.map((e) => e.name);
        },
      },
      packets: {
        capture: async (tag?: string) => this.packetBus.getTaggedFrames(tag),
      },
      sieve: {
        load: (src: string) => this.packetBus.sieve.load(src, 'ts-inline.sieve'),
      },
      log: (...args: unknown[]) => {
        const msg = args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
        logSink(msg);
      },
    };
  }

  async runTypeScriptFile(
    absPath: string,
    verify: boolean,
  ): Promise<{ ok: boolean; lines: ShellOutputLine[] }> {
    const host = this.network.currentHost;
    const read = host.vfs.readFile(absPath, '/');
    if (!read.ok) {
      terminalSounds.play('error');
      return { ok: false, lines: [{ text: `ts-run: ${read.error}`, tone: 'red' }] };
    }

    const lines: ShellOutputLine[] = [
      { text: `▸ Compiling ${host.vfs.displayPath(absPath)} (TypeScript 5.8 strict)...`, tone: 'cyan' },
    ];
    const api = this.buildDaemonApi((line) => {
      lines.push({ text: `  [log] ${line}`, tone: 'muted' });
    });

    const runNetwork = this.network;
    const result = await runTypeScriptInSandbox(absPath, read.content, api, {
      strictCheck: true,
      timeoutMs: 5000,
    });

    try {
      if (this.network !== runNetwork) return { ok: false, lines: [] };
      return await this.applyTypeScriptResult(
        result,
        absPath,
        verify,
        host.hostname,
        read.content,
        lines,
        api,
      );
    } finally {
      // Timers and API access from the run must not outlive this invocation.
      result.dispose();
    }
  }

  private async applyTypeScriptResult(
    result: TsSandboxResult,
    absPath: string,
    verify: boolean,
    hostname: string,
    source: string,
    lines: ShellOutputLine[],
    api: DaemonRuntimeApi,
  ): Promise<{ ok: boolean; lines: ShellOutputLine[] }> {
    // Update diagnostics on open editor buffer if present
    const openBuf = this.buffers.find((b) => b.path === absPath && b.host === hostname);
    if (openBuf?.getContent() === source) {
      openBuf.diagnostics = [...result.diagnostics];
    }

    if (!result.ok) {
      terminalSounds.play('error');
      this.onActionFx?.('verify_fail', '✕ TYPE / RUNTIME ERROR');
      for (const d of result.diagnostics) {
        lines.push({ text: `  TS${d.code} Ln ${d.line}:${d.col} — ${d.message}`, tone: 'red' });
      }
      if (result.error) {
        lines.push({ text: `✗ ${result.error}`, tone: 'red', bold: true });
      }
      this.markDirty();
      return { ok: false, lines };
    }

    lines.push({
      text: `✓ Compiled & ran cleanly in ${Math.max(1, Math.round(result.durationMs))}ms`,
      tone: 'green',
    });

    this.onPacketPulse?.(this.network.currentFrame.host, this.firstDiscoveredRemoteHost(), 'verify');

    if (verify && this.mission.verifyScript) {
      const runNetwork = this.network;
      let report;
      try {
        report = await this.mission.verifyScript({
          filePath: absPath,
          source,
          sandboxResult: result,
          api,
          network: this.network,
          packetBus: this.packetBus,
          flags: this.network.flags,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        lines.push({ text: `✗ Verification failed: ${message}`, tone: 'red' });
        this.onActionFx?.('verify_fail', '✕ VERIFICATION FAILED');
        return { ok: false, lines };
      }

      if (this.network !== runNetwork) return { ok: false, lines: [] };
      for (const ch of report.checks) {
        lines.push({
          text: `  ${ch.pass ? '✓ PASS' : '✗ FAIL'}  ${ch.label}${ch.detail ? ` — ${ch.detail}` : ''}`,
          tone: ch.pass ? 'green' : 'red',
          bold: !ch.pass,
        });
      }

      if (report.unlockHosts) {
        for (const h of report.unlockHosts) this.network.unlockHost(h);
      }
      if (report.flagUpdates) {
        Object.assign(this.network.flags, report.flagUpdates);
      }

      lines.push({
        text: report.passed ? `★ ${report.summary}` : `✗ ${report.summary}`,
        tone: report.passed ? 'green' : 'yellow',
        bold: true,
      });

      if (report.passed) {
        terminalSounds.play('compile_ok');
        this.onActionFx?.('verify_pass', '✓ ACCESS GRANTED // VERIFIED');
        if (report.endingTriggered) {
          this.triggerEnding(report.endingTriggered);
        } else {
          this.checkObjectivesProgress();
          if (!this.missionCompleted && this.mission.act === 1 && this.night.story) {
            this.night.open('case');
            this.night.notice = report.summary;
          }
          if (!this.missionCompleted && this.night.hasSignal && !this.night.signalSolved)
            this.night.open('signal');
        }
      } else {
        terminalSounds.play('error');
        this.onActionFx?.('verify_fail', '✕ VERIFICATION FAILED');
      }
      this.markDirty();
      return { ok: report.passed, lines };
    }

    terminalSounds.play('compile_ok');
    this.onActionFx?.('verify_pass', '✓ SCRIPT EXECUTED CLEANLY');
    this.checkObjectivesProgress();
    this.markDirty();
    return { ok: true, lines };
  }

  async submitShellCommand(rawLine: string): Promise<void> {
    const shell = this.bash;
    const trimmed = rawLine.trim();
    try {
      const prompt = this.bash.getPrompt();
      this.appendShellLine({ text: `${prompt} ${rawLine}`, tone: 'bright', bold: true });

      if (!trimmed) return;

      const res = await shell.executeLine(trimmed, true);
      if (shell !== this.bash) return;
      for (const l of res.lines) {
        this.appendShellLine(l);
      }
      this.checkObjectivesProgress();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.appendShellLine({ text: `✗ internal shell error: ${message}`, tone: 'red', bold: true });
    } finally {
      this.shellScrollOffset = 0;
      this.shellHistoryIndex = -1;
      this.markDirty();
    }
  }

  appendShellLine(line: ShellOutputLine): void {
    this.shellLines.push(line);
    if (this.shellLines.length > 600) {
      this.shellLines.splice(0, this.shellLines.length - 600);
    }
  }

  shellTabComplete(): void {
    const before = this.shellInput.slice(0, this.shellCursor);
    const parts = before.split(/\s+/);
    const current = parts[parts.length - 1] ?? '';

    let candidates: string[] = [];
    if (parts.length <= 1) {
      candidates = BASH_BUILTIN_COMMANDS.filter((c) => c.startsWith(current));
    } else {
      const host = this.network.currentHost;
      const cwd = this.network.currentFrame.cwd;
      const slash = current.lastIndexOf('/');
      const dirPart = slash >= 0 ? current.slice(0, slash + 1) : '';
      const filePart = slash >= 0 ? current.slice(slash + 1) : current;
      const listed = host.vfs.listDir(dirPart || cwd, cwd, true);
      if (listed.ok) {
        candidates = listed.entries
          .filter((e) => e.name.startsWith(filePart))
          .map((e) => dirPart + e.name + (e.type === 'dir' ? '/' : ''));
      }
      // Also complete hostnames for ssh/scan/curl/scp
      for (const h of this.network.hosts.values()) {
        if (h.discovered && h.hostname.startsWith(current)) {
          candidates.push(h.hostname);
        }
      }
    }

    if (candidates.length === 1) {
      const replace = candidates[0];
      const prefix = before.slice(0, before.length - current.length);
      const after = this.shellInput.slice(this.shellCursor);
      this.shellInput = prefix + replace + after;
      this.shellCursor = (prefix + replace).length;
    } else if (candidates.length > 1) {
      this.appendShellLine({ text: candidates.join('  '), tone: 'muted' });
    }
    this.markDirty();
  }

  getRuntimeState(): MissionRuntimeState {
    return {
      network: this.network,
      packetBus: this.packetBus,
      trace: this.defense.trace,
      maxTrace: this.defense.maxTraceSeen,
      commandHistory: this.bash.history,
      flags: this.network.flags,
      elapsedSec: this.elapsedMissionSec,
    };
  }

  checkObjectivesProgress(): boolean {
    if (this.missionCompleted || this.mission.isSandbox || this.defense.burned) return false;
    this.night.collect();
    if (this.night.hasClock && !this.night.live) return false;
    const state = this.getRuntimeState();
    const required = this.mission.objectives.filter((o) => !o.optional);
    if (required.length === 0) return false;
    const allDone = required.every((o) => o.check(state));
    if (allDone) {
      this.completeCurrentMission();
      return true;
    }
    return false;
  }

  private computeRank(): StealthRank {
    const maxT = this.defense.maxTraceSeen;
    if (maxT <= 15 && this.hintsRevealed === 0) return 'GHOST';
    if (maxT <= 35) return 'PHANTOM';
    if (maxT < 75) return 'CLEAN';
    return 'DETECTED';
  }

  private completeCurrentMission(): void {
    if (this.missionCompleted) return;
    this.missionCompleted = true;
    lofiMusic.setSilence(false);
    const elapsedSec = Math.max(
      1,
      Math.round(this.night.story ? this.elapsedMissionSec : (Date.now() - this.missionStartMs) / 1000),
    );
    const rank = this.computeRank();

    const prev = this.save.completedMissions[this.mission.id];
    this.save.completedMissions[this.mission.id] = {
      completed: true,
      bestTimeSec: prev ? Math.min(prev.bestTimeSec, elapsedSec) : elapsedSec,
      bestRank: prev?.bestRank === 'GHOST' ? 'GHOST' : rank,
      hintsUsed: prev ? Math.min(prev.hintsUsed, this.hintsRevealed) : this.hintsRevealed,
    };
    // Completed missions no longer need their in-progress buffers cached.
    for (const id of Object.keys(this.save.savedBuffers)) {
      if (this.save.completedMissions[id]?.completed) delete this.save.savedBuffers[id];
    }
    this.night.record(false);
    verified(this.night);
    this.persistSave();

    const next = !this.mission.isContract ? getNextCampaignMission(this.mission.id) : undefined;
    this.debrief = {
      mission: this.mission,
      elapsedSec,
      rank,
      maxTrace: Math.round(this.defense.maxTraceSeen),
      hintsUsed: this.hintsRevealed,
      nextMissionId: next?.id,
    };

    if (!this.activeEnding) {
      this.night.open('desk');
      this.modal = 'debrief';
      this.night.update();
      this.onTransition?.('dissolve');
      terminalSounds.play('compile_ok');
    }
    this.markDirty();
  }

  private triggerEnding(endingId: EndingId): void {
    if (!this.save.unlockedEndings.includes(endingId)) {
      this.save.unlockedEndings.push(endingId);
    }
    this.activeEnding = ENDINGS[endingId];
    this.completeCurrentMission();
    this.modal = 'ending';
    this.onTransition?.(endingId === 'phase-zero' ? 'rain' : 'dissolve');
    terminalSounds.play('flyback');
    this.markDirty();
  }

  applyTrace(delta: number, reason?: string, protectedLine = true): void {
    this.handleDefenseEvent(this.defense.addTrace(protectedLine ? this.coverTrace(delta) : delta, reason));
  }

  private coverTrace(delta: number): number {
    if (delta > 0 && this.night.shield > 0) {
      const cover = Math.min(delta, this.night.shield);
      this.night.shield -= cover;
      delta -= cover;
      this.night.alert = `Covered ${cover} trace · ${this.night.shield} left`;
    }
    return delta;
  }
  private handleDefenseEvent(ev: ReturnType<ActiveDefenseSystem['addTrace']>): void {
    if (!ev) return;
    if (ev.kind === 'burned') {
      this.night.open('desk');
      this.modal = 'burned';
      lofiMusic.setSilence(false);
      this.night.record(true);
      this.onGlitchSurge?.(1.0);
      terminalSounds.play('error');
      this.markDirty();
      return;
    }
    const voice = ev.kind === 'threshold'
      ? ev.level === 'CRITICAL' ? 'elena_critical' : 'elena_elevated'
      : undefined;
    this.pushComms({
      id: `def-${Date.now()}-${Math.random()}`,
      voice,
      sender: 'siren_soc (Elena)',
      channel: '#siren-tap',
      timestamp: 'ALERT',
      text: ev.message,
      tone: ev.level === 'CRITICAL' ? 'red' : 'yellow',
    });
    if (voice) terminalSounds.dialogue.play('phone', voice);
    if (ev.level === 'CRITICAL') {
      this.onGlitchSurge?.(0.7);
      this.onActionFx?.('trace_spike', '▲ TRACE SPIKE DETECTED');
      this.onPacketPulse?.(this.firstDiscoveredRemoteHost(), 'localhost', 'alert');
      terminalSounds.play('trace_warn');
    }
  }

  private firstDiscoveredRemoteHost(): string {
    for (const h of this.network.hosts.values()) {
      if (h.discovered && h.hostname !== 'localhost') return h.hostname;
    }
    return 'localhost';
  }

  private extractTargetHostFromCmd(rawLine: string): string | null {
    for (const h of this.network.hosts.values()) {
      if (h.hostname !== 'localhost' && (rawLine.includes(h.hostname) || rawLine.includes(h.ip))) {
        return h.hostname;
      }
    }
    return null;
  }

  pushComms(msg: CommsMessage, ping = true): void {
    this.comms.push(msg);
    if (this.comms.length > 80) this.comms.shift();
    if (this.contextTab !== 'COMMS') {
      this.unreadComms++;
    }
    if (ping) terminalSounds.play('comms_ping');
    this.markDirty();
  }

  revealHint(): string | null {
    if (this.hintsRevealed < this.mission.hints.length) {
      this.hintsRevealed++;
      this.contextTab = 'INTEL';
      this.markDirty();
      return this.mission.hints[this.hintsRevealed - 1];
    }
    return this.mission.hints[this.mission.hints.length - 1] ?? null;
  }

  private formatMissionObjectivesForShell(): ShellOutputLine[] {
    const state = this.getRuntimeState();
    const lines: ShellOutputLine[] = [
      { text: `MISSION ${String(this.mission.number).padStart(2, '0')}: ${this.mission.codeName} — ${this.mission.title}`, tone: 'accent', bold: true },
    ];
    for (const o of this.mission.objectives) {
      const ok = o.check(state);
      lines.push({
        text: `  [${ok ? '✓' : ' '}] ${o.label}`,
        tone: ok ? 'green' : 'body',
      });
    }
    return lines;
  }

  private revealNextHintForShell(): ShellOutputLine[] {
    const text = this.revealHint();
    if (!text) return [{ text: 'No hints available.', tone: 'muted' }];
    return [
      { text: `HINT TIER ${this.hintsRevealed}/3:`, tone: 'yellow', bold: true },
      ...text.split('\n').map((l): ShellOutputLine => ({ text: `  ${l}`, tone: 'body' })),
    ];
  }

  tick(dtMs: number): void {
    if (this.modal === 'boot') {
      this.bootProgress = Math.min(1, this.bootProgress + dtMs / 1700);
      if (this.bootProgress >= 1) {
        this.modal = 'none';
        this.onTransition?.('raster');
        this.onTitleCard?.(
          buildActTitleCard(
            this.mission.act,
            this.mission.number,
            this.mission.codeName,
            this.mission.title,
            performance.now(),
            { isContract: this.mission.isContract, isSandbox: this.mission.isSandbox },
          ),
        );
      }
      this.markDirty();
      return;
    }

    if (this.modal !== 'none') return;

    if (this.missionCompleted) return;
    this.night.tick(dtMs / 1000);
    if (this.night.view !== 'room' || this.night.activeClock) this.elapsedMissionSec += dtMs / 1000;
    if (!this.night.activeClock) return;
    dtMs *= this.night.speed;

    // Step live packet bus
    const emitted = this.packetBus.tick(dtMs);
    if (emitted.length > 0) {
      this.checkObjectivesProgress();
      this.markDirty();
    }

    if (this.missionCompleted || this.defense.burned) return;
    // Step active defense sweeps / passive decay
    const jumpHost = this.network.findHost('jump-nyc-04');
    const hasDirtyLogs = Boolean(
      jumpHost?.vfs.readFile('/var/log/auth.log').ok &&
        (jumpHost.vfs.readFile('/var/log/auth.log') as { ok: true; content: string }).content.includes('nullvec'),
    );
    const defEv = this.defense.tick(dtMs / 1000, this.packetBus.sieve.isActive(), hasDirtyLogs, (delta) =>
      this.coverTrace(delta),
    );
    lofiMusic.setTraceTension(this.defense.trace / 100);
    if (defEv) {
      this.handleDefenseEvent(defEv);
      this.markDirty();
    }
  }

  // ── Settings & Ex Commands ──────────────────────────────────────────────────
  setTheme(themeId: string): boolean {
    const found = THEMES.find((t) => t.id === themeId || t.name.toLowerCase() === themeId.toLowerCase());
    if (!found) return false;
    this.save.themeId = found.id;
    this.themePreviewId = null;
    this.persistSave();
    this.onThemeChanged?.(found);
    this.markDirty();
    return true;
  }

  toggleSound(): boolean {
    this.save.soundMuted = terminalSounds.toggleMute();
    lofiMusic.configure(this.save.music, this.save.soundMuted);
    if (!this.save.soundMuted) {
      lofiMusic.unlockFromGesture();
    }
    this.persistSave();
    this.markDirty();
    return this.save.soundMuted;
  }

  setMusicStyle(styleId: LofiStyleId): void {
    this.save.music.style = styleId;
    this.save.music.enabled = true;
    if (this.save.soundMuted) {
      this.save.soundMuted = false;
      terminalSounds.setMuted(false);
    }
    lofiMusic.configure(this.save.music, this.save.soundMuted);
    lofiMusic.unlockFromGesture();
    this.persistSave();
    this.markDirty();
  }

  toggleMusic(): boolean {
    this.save.music.enabled = !this.save.music.enabled;
    if (this.save.music.enabled && this.save.soundMuted) {
      this.save.soundMuted = false;
      terminalSounds.setMuted(false);
    }
    lofiMusic.configure(this.save.music, this.save.soundMuted);
    if (this.save.music.enabled) {
      lofiMusic.unlockFromGesture();
    }
    this.persistSave();
    this.markDirty();
    return this.save.music.enabled;
  }

  setMusicVolume(vol: number): void {
    this.save.music.volume = Math.max(0, Math.min(100, Math.round(vol)));
    lofiMusic.configure(this.save.music, this.save.soundMuted);
    if (this.save.music.enabled && this.save.music.volume > 0) {
      lofiMusic.unlockFromGesture();
    }
    this.persistSave();
    this.markDirty();
  }

  setMusicCrackle(crackle: number): void {
    this.save.music.crackle = Math.max(0, Math.min(100, Math.round(crackle)));
    lofiMusic.configure(this.save.music, this.save.soundMuted);
    this.persistSave();
    this.markDirty();
  }

  cycleLayout(): LayoutPreset {
    const order: LayoutPreset[] = ['DEFAULT', 'FOCUS_CODE', 'FOCUS_SHELL'];
    const idx = order.indexOf(this.save.layout);
    this.save.layout = order[(idx + 1) % order.length];
    this.persistSave();
    this.markDirty();
    return this.save.layout;
  }

  executeExCommand(raw: string): string {
    const trimmed = raw.trim().replace(/^:/, '');
    const [cmd, ...rest] = trimmed.split(/\s+/);
    const arg = rest.join(' ');

    switch (cmd) {
      case 'desk':
      case 'room':
      case 'case':
      case 'network':
      case 'kit':
        this.night.open(cmd);
        return '';
      case 'live':
        this.night.launch();
        return this.night.clockLabel;
      case 'theme': {
        if (!arg) {
          this.modal = 'palette';
          this.paletteQuery = 'theme';
          this.paletteIndex = 0;
          return 'Opened Theme Picker';
        }
        return this.setTheme(arg) ? `Theme switched to ${arg}` : `Unknown theme '${arg}'`;
      }
      case 'crt':
        this.modal = 'crt';
        this.crtRowIndex = 0;
        return 'Opened CRT Tuner';
      case 'missions':
      case 'map':
        this.modal = 'missions';
        this.modalSelection = Math.max(
          0,
          CAMPAIGN_MISSIONS.findIndex((m) => m.id === this.mission.id),
        );
        return 'Opened Campaign Map';
      case 'contracts':
      case 'bounties':
        this.modal = 'contracts';
        this.modalSelection = 0;
        return 'Opened Contract Board';
      case 'sandbox':
        this.loadMission(SANDBOX_MISSION.id);
        this.modal = 'none';
        return 'Loaded Sandbox Lab';
      case 'help':
        this.helpScroll = 0;
        this.modal = 'help';
        return 'Opened Help';
      case 'hint':
        this.revealHint();
        return `Revealed hint ${this.hintsRevealed}/3`;
      case 'ambient': {
        this.ambientEnabled = arg === 'on' ? true : arg === 'off' ? false : !this.ambientEnabled;
        this.markDirty();
        return `Ambient Backdrop ${this.ambientEnabled ? 'ON' : 'OFF'}`;
      }
      case 'sound':
        if (arg === 'on') {
          this.save.soundMuted = false;
          terminalSounds.setMuted(false);
        } else if (arg === 'off') {
          this.save.soundMuted = true;
          terminalSounds.setMuted(true);
        } else {
          this.toggleSound();
        }
        lofiMusic.configure(this.save.music, this.save.soundMuted);
        this.persistSave();
        return `Sound ${this.save.soundMuted ? 'OFF' : 'ON'}`;
      case 'music':
      case 'lofi':
      case 'bgm': {
        if (!arg) {
          this.modal = 'music';
          this.musicRowIndex = 0;
          return 'Opened Lo-Fi Audio Deck';
        }
        const low = arg.toLowerCase();
        if (low === 'on' || low === 'play') {
          this.save.music.enabled = true;
          if (this.save.soundMuted) {
            this.save.soundMuted = false;
            terminalSounds.setMuted(false);
          }
          lofiMusic.configure(this.save.music, this.save.soundMuted);
          lofiMusic.unlockFromGesture();
          this.persistSave();
          return `Lo-Fi Deck PLAYING (${getLofiStyleById(this.save.music.style).name})`;
        }
        if (low === 'off' || low === 'pause' || low === 'stop') {
          this.save.music.enabled = false;
          lofiMusic.configure(this.save.music, this.save.soundMuted);
          this.persistSave();
          return 'Lo-Fi Deck PAUSED';
        }
        if (low === 'toggle') {
          const on = this.toggleMusic();
          return on
            ? `Lo-Fi Deck PLAYING (${getLofiStyleById(this.save.music.style).name})`
            : 'Lo-Fi Deck PAUSED';
        }
        if (low === 'next') {
          const next = getNextLofiStyle(this.save.music.style);
          this.setMusicStyle(next.id);
          return `Lo-Fi Style -> ${next.name} (${next.bpm} BPM)`;
        }
        const byNum = low === '1' ? LOFI_STYLES[0] : low === '2' ? LOFI_STYLES[1] : low === '3' ? LOFI_STYLES[2] : undefined;
        const matched =
          byNum ??
          LOFI_STYLES.find(
            (s) =>
              s.id === low ||
              s.shortName.toLowerCase() === low ||
              s.name.toLowerCase().includes(low),
          );
        if (matched) {
          this.setMusicStyle(matched.id);
          return `Lo-Fi Style -> ${matched.name} (${matched.bpm} BPM)`;
        }
        return 'Usage: :music [on|off|toggle|next|1|2|3|midnight-rain|tokyo-tape|ghost-signal]';
      }
      case 'vim':
        this.save.vimMode = arg === 'on' ? true : arg === 'off' ? false : !this.save.vimMode;
        for (const b of this.buffers) b.vimMode = this.save.vimMode ? 'normal' : 'insert';
        this.persistSave();
        return `Vim mode ${this.save.vimMode ? 'ON' : 'OFF'}`;
      case 'wrap': {
        const b = this.activeBuffer;
        if (!b) return 'No active editor buffer';
        const next = arg === 'on' ? true : arg === 'off' ? false : !b.wordWrap;
        b.wordWrap = next;
        b.scrollX = 0;
        b.scrollY = 0;
        b.cursorNeedsReveal = true;
        this.markDirty();
        return `Word wrap ${next ? 'ON' : 'OFF'} (${b.path.split('/').pop()})`;
      }
      case 'fmt': {
        const b = this.activeBuffer;
        if (!b || !b.isJsonLike()) return 'Pretty format is available for .json / .jsonl files';
        const next = b.togglePrettyJson();
        this.markDirty();
        return `JSON pretty view ${next ? 'ON' : 'OFF'}`;
      }
      case 'layout':
        return `Layout: ${this.cycleLayout()}`;
      case 'tree':
        this.explorerVisible = !this.explorerVisible;
        return `Explorer ${this.explorerVisible ? 'shown' : 'hidden'}`;
      case 'backend':
        if (arg === 'webgl2' || arg === 'canvas2d' || arg === 'auto') {
          this.renderMode = arg;
          this.onBackendRequested?.(arg);
          return `Renderer mode -> ${arg}`;
        }
        return 'Usage: :backend auto|webgl2|canvas2d';
      case 'reset-mission':
        this.loadMission(this.mission.id, true);
        return `Reset mission ${this.mission.codeName}`;
      case 'export': {
        const b64 = this.exportSaveBase64();
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
          void navigator.clipboard.writeText(b64).catch(() => undefined);
        }
        this.appendShellLine({ text: `SAVE EXPORT (copied to clipboard): ${b64.slice(0, 64)}...`, tone: 'cyan' });
        return 'Save exported to clipboard & Shell';
      }
      case 'import':
        return arg && this.importSaveBase64(arg) ? 'Save imported!' : 'Usage: :import <base64-save>';
      case 'q':
      case 'quit':
        this.modal = 'none';
        return '';
      default:
        return `Unknown command :${cmd} (try :theme, :crt, :missions, :contracts, :backend, :hint, :help)`;
    }
  }
}

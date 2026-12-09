import {
  SieveRuntime,
  type PacketFrame,
  type PacketProto,
  type SieveEvalResult,
} from '../langs/sieveRuntime';

export interface PacketTemplate {
  readonly src: string;
  readonly dst: string;
  readonly port: number;
  readonly proto: PacketProto;
  readonly size: number;
  readonly entropy: number;
  readonly ttl: number;
  readonly flags: readonly string[];
  readonly payload: string;
  readonly header?: Partial<PacketFrame['header']>;
  readonly isBlueTeamProbe?: boolean;
  readonly isMissionTarget?: boolean;
  readonly expectedSpoofAck?: number;
  readonly allowProbeForward?: boolean;
  readonly requiredTtl?: number;
  readonly minJitterMs?: number;
  readonly requiredMirror?: string;
  readonly requiredTag?: string;
  readonly tracePenalty?: number;
}

export interface PacketScenarioConfig {
  readonly intervalMs: number;
  readonly templates: readonly PacketTemplate[];
  readonly dynamicShiftAtTick?: number;
  readonly shiftedTemplates?: readonly PacketTemplate[];
  readonly shiftCommsMessage?: string;
}

export interface PacketLogEntry {
  readonly frame: PacketFrame;
  readonly evalResult: SieveEvalResult;
  readonly statusTag: 'CLOAK' | 'DROP' | 'PASS' | 'LEAK!' | 'TAG' | 'MIRROR';
}

export class PacketBus {
  readonly sieve = new SieveRuntime();
  readonly history: PacketLogEntry[] = [];
  readonly cleanRateHistory: number[] = [];
  readonly leakRateHistory: number[] = [];
  readonly capturedByTag = new Map<string, PacketFrame[]>();
  readonly mirroredCounts = new Map<string, number>();

  private scenario: PacketScenarioConfig | null = null;
  private accumMs = 0;
  private nextId = 1;
  private tickCount = 0;
  private cleanInWindow = 0;
  private leakInWindow = 0;
  private shifted = false;
  private cleanStreakTicks = 0;

  onMirror?: (lootName: string, payload: string) => void;
  onTraceLeak?: (delta: number, reason: string) => void;
  onDynamicShift?: (message: string) => void;

  configure(scenario?: PacketScenarioConfig): void {
    this.scenario = scenario ?? null;
    this.history.length = 0;
    this.cleanRateHistory.length = 0;
    this.leakRateHistory.length = 0;
    this.capturedByTag.clear();
    this.mirroredCounts.clear();
    this.accumMs = 0;
    this.tickCount = 0;
    this.cleanInWindow = 0;
    this.leakInWindow = 0;
    this.shifted = false;
    this.cleanStreakTicks = 0;
    this.sieve.stop();
  }

  get totalTicks(): number {
    return this.tickCount;
  }

  get cleanStreak(): number {
    return this.cleanStreakTicks;
  }

  get isShifted(): boolean {
    return this.shifted;
  }

  tick(dtMs: number): PacketLogEntry[] {
    if (!this.scenario || this.scenario.templates.length === 0) return [];
    this.accumMs += dtMs;
    const emitted: PacketLogEntry[] = [];
    const interval = Math.max(150, this.scenario.intervalMs);

    // Never emit an unbounded burst (e.g. after a long tab suspension).
    const maxEmitsPerTick = 240;
    let emits = 0;
    while (this.accumMs >= interval && emits < maxEmitsPerTick) {
      this.accumMs -= interval;
      emitted.push(this.emitOne());
      emits++;
    }
    // Drop any remaining backlog instead of replaying it over later frames.
    if (this.accumMs >= interval) this.accumMs = interval - 1;
    return emitted;
  }

  emitOne(): PacketLogEntry {
    const scenario = this.scenario;
    if (!scenario || scenario.templates.length === 0) {
      throw new Error('PacketBus has no configured scenario');
    }

    this.tickCount++;
    if (
      !this.shifted &&
      scenario.dynamicShiftAtTick !== undefined &&
      this.tickCount >= scenario.dynamicShiftAtTick &&
      scenario.shiftedTemplates &&
      scenario.shiftedTemplates.length > 0
    ) {
      this.shifted = true;
      if (scenario.shiftCommsMessage) {
        this.onDynamicShift?.(scenario.shiftCommsMessage);
      }
    }

    const pool =
      this.shifted && scenario.shiftedTemplates
        ? scenario.shiftedTemplates
        : scenario.templates;
    const tpl = pool[(this.tickCount - 1) % pool.length];

    const frame: PacketFrame = {
      id: this.nextId++,
      timestampMs: Date.now(),
      src: tpl.src,
      dst: tpl.dst,
      port: tpl.port,
      proto: tpl.proto,
      size: tpl.size,
      entropy: tpl.entropy,
      ttl: tpl.ttl,
      flags: [...tpl.flags],
      payload: tpl.payload.replace('{seq}', String(this.tickCount).padStart(4, '0')),
      header: {
        ttl: tpl.header?.ttl ?? tpl.ttl,
        host: tpl.header?.host,
        token: tpl.header?.token,
        agent: tpl.header?.agent,
      },
      isBlueTeamProbe: tpl.isBlueTeamProbe,
      isMissionTarget: tpl.isMissionTarget,
      expectedSpoofAck: tpl.expectedSpoofAck,
      allowProbeForward: tpl.allowProbeForward,
      requiredTtl: tpl.requiredTtl,
      minJitterMs: tpl.minJitterMs,
      requiredMirror: tpl.requiredMirror,
      requiredTag: tpl.requiredTag,
      tracePenalty: tpl.tracePenalty,
    };

    return this.ingestFrame(frame);
  }

  ingestFrame(frame: PacketFrame): PacketLogEntry {
    const evalResult = this.sieve.evaluate(frame);

    let statusTag: PacketLogEntry['statusTag'] = 'PASS';
    if (evalResult.traceDelta > 0) {
      statusTag = 'LEAK!';
      this.leakInWindow += evalResult.traceDelta;
      this.cleanStreakTicks = 0;
      this.onTraceLeak?.(
        evalResult.traceDelta,
        `Uncloaked ${frame.proto}:${frame.port} ${frame.src}->${frame.dst}`,
      );
    } else {
      this.cleanInWindow += 1;
      this.cleanStreakTicks += 1;
      if (evalResult.mirroredTo) {
        statusTag = 'MIRROR';
      } else if (evalResult.tags.length > 0) {
        statusTag = 'TAG';
      } else if (evalResult.disposition === 'drop') {
        statusTag = 'DROP';
      } else if (evalResult.matchedRule) {
        statusTag = 'CLOAK';
      }
    }

    for (const tag of evalResult.tags) {
      const list = this.capturedByTag.get(tag) ?? [];
      list.push(evalResult.mutatedFrame);
      if (list.length > 64) list.shift();
      this.capturedByTag.set(tag, list);
    }

    if (evalResult.mirroredTo) {
      const cur = this.mirroredCounts.get(evalResult.mirroredTo) ?? 0;
      this.mirroredCounts.set(evalResult.mirroredTo, cur + 1);
      this.onMirror?.(evalResult.mirroredTo, evalResult.mutatedFrame.payload);
    }

    const entry: PacketLogEntry = { frame: evalResult.mutatedFrame, evalResult, statusTag };
    this.history.push(entry);
    if (this.history.length > 120) this.history.shift();

    // Record sparkline point every packet tick
    this.cleanRateHistory.push(this.cleanInWindow);
    this.leakRateHistory.push(this.leakInWindow);
    if (this.cleanRateHistory.length > 48) this.cleanRateHistory.shift();
    if (this.leakRateHistory.length > 48) this.leakRateHistory.shift();
    this.cleanInWindow = Math.max(0, this.cleanInWindow * 0.65);
    this.leakInWindow = Math.max(0, this.leakInWindow * 0.65);

    return entry;
  }

  getTaggedFrames(tag?: string): readonly PacketFrame[] {
    if (tag) return this.capturedByTag.get(tag) ?? [];
    const all: PacketFrame[] = [];
    for (const list of this.capturedByTag.values()) {
      all.push(...list);
    }
    return all;
  }
}

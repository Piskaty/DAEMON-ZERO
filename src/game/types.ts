import type { DefenseTickConfig } from '../sim/defense';
import type { HostSeed, VirtualNetwork } from '../sim/network';
import type { PacketBus, PacketScenarioConfig } from '../sim/packetBus';
import type { DaemonRuntimeApi, TsSandboxResult } from '../langs/tsSandbox';
import type { LofiMusicSettings } from '../audio/lofiEngine';

export type StealthRank = 'GHOST' | 'PHANTOM' | 'CLEAN' | 'DETECTED';
export type EndingId = 'phase-zero' | 'glass-house' | 'sudo-su-0x00';
export type LayoutPreset = 'DEFAULT' | 'FOCUS_CODE' | 'FOCUS_SHELL';

export interface CommsMessage {
  readonly id: string;
  readonly voice?: string;
  readonly sender: string;
  readonly channel: '#null_collective' | '#vanguard-soc' | '#siren-tap' | 'INNER';
  readonly timestamp: string;
  readonly text: string;
  readonly tone?: 'body' | 'accent' | 'cyan' | 'green' | 'yellow' | 'red' | 'muted';
}

export interface VerifyCheckItem {
  readonly label: string;
  readonly pass: boolean;
  readonly detail?: string;
}

export interface VerifyReport {
  readonly passed: boolean;
  readonly checks: readonly VerifyCheckItem[];
  readonly summary: string;
  readonly endingTriggered?: EndingId;
  readonly unlockHosts?: readonly string[];
  readonly flagUpdates?: Record<string, unknown>;
}

export interface VerifyContext {
  readonly filePath: string;
  readonly source: string;
  readonly sandboxResult: TsSandboxResult;
  readonly api: DaemonRuntimeApi;
  readonly network: VirtualNetwork;
  readonly packetBus: PacketBus;
  readonly flags: Record<string, unknown>;
}

export interface MissionRuntimeState {
  readonly network: VirtualNetwork;
  readonly packetBus: PacketBus;
  readonly trace: number;
  readonly maxTrace: number;
  readonly commandHistory: readonly string[];
  readonly flags: Record<string, unknown>;
  readonly elapsedSec: number;
}

export interface ObjectiveDef {
  readonly id: string;
  readonly label: string;
  readonly optional?: boolean;
  readonly check: (state: MissionRuntimeState) => boolean;
}

export interface MissionDef {
  readonly id: string;
  readonly number: number; // 1..18 for campaign, 101..106 for contracts, 999 for sandbox
  readonly act: 1 | 2 | 3 | 4 | 5 | 6;
  readonly codeName: string;
  readonly title: string;
  readonly isContract?: boolean;
  readonly isSandbox?: boolean;
  readonly brief: string;
  readonly monologue: readonly string[];
  readonly openingComms: readonly CommsMessage[];
  readonly hosts: readonly HostSeed[];
  readonly starterFiles: Record<string, string>;
  readonly defaultOpenFile: string;
  readonly objectives: readonly ObjectiveDef[];
  readonly hints: readonly [string, string, string];
  readonly packetScenario?: PacketScenarioConfig;
  readonly defenseConfig?: DefenseTickConfig;
  readonly verifyScript?: (ctx: VerifyContext) => Promise<VerifyReport> | VerifyReport;
  readonly unlocksTools?: readonly string[];
  readonly unlocksTheme?: string;
  readonly debriefLines: readonly string[];
  readonly psychGlitch?: boolean;
}

export interface ActDef {
  readonly act: 1 | 2 | 3 | 4 | 5 | 6;
  readonly code: string;
  readonly title: string;
  readonly subtitle: string;
}

export interface MissionRecord {
  readonly completed: boolean;
  readonly bestTimeSec: number;
  readonly bestRank: StealthRank;
  readonly hintsUsed: number;
}

export interface EndingSummary {
  readonly id: EndingId;
  readonly title: string;
  readonly subtitle: string;
  readonly lines: readonly string[];
}

export interface SaveState {
  apartment?: import('../world/state').Flat;
  journal?: import('./journal').Journal;
  readonly version: number;
  currentMissionId: string;
  completedMissions: Record<string, MissionRecord>;
  unlockedEndings: EndingId[];
  savedBuffers: Record<string, Record<string, string>>; // missionId -> { filePath: content }
  themeId: string;
  soundMuted: boolean;
  music: LofiMusicSettings;
  vimMode: boolean;
  layout: LayoutPreset;
  crt: {
    enabled: boolean;
    scanlines: number;
    pitch: number;
    grain: number;
    grainRate: number;
    vignette: number;
    glitches: number;
    tint: number;
    tintMode: 'primary' | 'alternate' | 'mono';
    reducedMotion: boolean;
  };
}

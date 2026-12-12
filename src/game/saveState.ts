import { apartment, normalizeFlat } from '../world/state';
import { blankJournal, normalizeJournal } from './journal';
import { LOFI_STYLES, type LofiStyleId } from '../audio/lofiComposer';
import { DEFAULT_LOFI_SETTINGS } from '../audio/lofiEngine';
import { DEFAULT_CRT_SETTINGS } from '../render/types';
import { DEFAULT_THEME_ID, THEMES } from '../tui/palette';
import { CAMPAIGN_MISSIONS } from './campaign';
import type { EndingId, LayoutPreset, MissionRecord, SaveState, StealthRank } from './types';

export const SAVE_STORAGE_KEY = 'daemon_zero_save_v1';
export const SAVE_VERSION = 1;

const LAYOUT_PRESETS: readonly LayoutPreset[] = ['DEFAULT', 'FOCUS_CODE', 'FOCUS_SHELL'];
const ENDING_IDS: readonly EndingId[] = ['phase-zero', 'glass-house', 'sudo-su-0x00'];
const STEALTH_RANKS: readonly StealthRank[] = ['GHOST', 'PHANTOM', 'CLEAN', 'DETECTED'];
// Keys that would mutate a prototype when used in bracket assignment.
const UNSAFE_SAVE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function asClampedNumber(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function createDefaultSaveState(): SaveState {
  return {
    version: SAVE_VERSION,
    apartment: apartment(),
    journal: blankJournal(),
    currentMissionId: CAMPAIGN_MISSIONS[0]!.id,
    completedMissions: {},
    unlockedEndings: [],
    savedBuffers: {},
    themeId: DEFAULT_THEME_ID,
    soundMuted: false,
    music: { ...DEFAULT_LOFI_SETTINGS },
    vimMode: false,
    layout: 'DEFAULT',
    crt: { ...DEFAULT_CRT_SETTINGS },
  };
}

/**
 * Coerces untrusted persisted/imported data into a valid SaveState.
 * Every field is validated independently so one corrupt entry cannot take
 * down the whole save (or the app on boot).
 */
export function normalizeSaveState(raw: unknown, base: SaveState = createDefaultSaveState()): SaveState {
  if (!isPlainObject(raw)) return base;

  const completedMissions: Record<string, MissionRecord> = {};
  if (isPlainObject(raw.completedMissions)) {
    for (const [missionId, record] of Object.entries(raw.completedMissions)) {
      if (UNSAFE_SAVE_KEYS.has(missionId) || !isPlainObject(record)) continue;
      const rank = record.bestRank;
      completedMissions[missionId] = {
        completed: record.completed === true,
        bestTimeSec: asClampedNumber(record.bestTimeSec, 0, 0, Number.MAX_SAFE_INTEGER),
        bestRank:
          typeof rank === 'string' && (STEALTH_RANKS as readonly string[]).includes(rank)
            ? (rank as StealthRank)
            : 'DETECTED',
        hintsUsed: Math.floor(asClampedNumber(record.hintsUsed, 0, 0, 3)),
      };
    }
  }

  const savedBuffers: Record<string, Record<string, string>> = {};
  if (isPlainObject(raw.savedBuffers)) {
    for (const [missionId, files] of Object.entries(raw.savedBuffers)) {
      if (UNSAFE_SAVE_KEYS.has(missionId) || !isPlainObject(files)) continue;
      const clean: Record<string, string> = {};
      for (const [path, content] of Object.entries(files)) {
        // Only absolute paths with string contents can be replayed into the VFS.
        if (UNSAFE_SAVE_KEYS.has(path)) continue;
        if (typeof content === 'string' && path.startsWith('/')) clean[path] = content;
      }
      if (Object.keys(clean).length > 0) savedBuffers[missionId] = clean;
    }
  }

  const unlockedEndings = Array.isArray(raw.unlockedEndings)
    ? raw.unlockedEndings.filter(
        (ending): ending is EndingId =>
          typeof ending === 'string' && (ENDING_IDS as readonly string[]).includes(ending),
      )
    : [];

  const journal = normalizeJournal(raw.journal);
  // Before the journal, saves kept completion records but discarded finished source files.
  if (!raw.journal) {
    for (const mission of CAMPAIGN_MISSIONS) {
      if (!completedMissions[mission.id]?.completed) continue;
      for (const host of mission.hosts) {
        if (host.discovered && !journal.known.includes(host.hostname)) journal.known.push(host.hostname);
      }
      journal.pins.unshift({
        id: `op:${mission.number}`,
        op: mission.number,
        label: mission.codeName,
        body: mission.debriefLines.join(' '),
      });
    }
  }

  // A location or a light switch is harmless on its own. Consequences and
  // resumable decisions must also have a corresponding campaign record.
  const flat = normalizeFlat(raw.apartment);
  const completed = (op: number) => {
    const mission = CAMPAIGN_MISSIONS.find((m) => m.number === op);
    return mission && completedMissions[mission.id]?.completed === true;
  };
  if (!completed(flat.pending)) flat.pending = 0;
  flat.platform = !!completed(1);
  flat.amber = !!completed(14);
  if (!completed(15)) {
    flat.phase = 'idle';
    flat.elapsed = 0;
    flat.witness = false;
  } else if (flat.pending === 15 && flat.phase === 'idle') {
    flat.phase = 'compare';
  } else if (flat.pending !== 15 && !['held', 'retained', 'restored'].includes(flat.phase)) {
    // Older versions had containment but no restoration schedule.
    flat.phase = 'idle';
    flat.elapsed = 0;
  }
  if (completed(17) && flat.pending !== 15) flat.phase = 'restored';
  if (!unlockedEndings.some((id) => id === flat.morning)) flat.morning = '';
  if (!flat.morning && flat.pending === 18) flat.pending = 0;
  if (!journal.monitors.includes(flat.rule)) flat.rule = '';

  const music = isPlainObject(raw.music) ? raw.music : {};
  const crt = isPlainObject(raw.crt) ? raw.crt : {};
  const tintMode = crt.tintMode;

  return {
    version: Math.floor(asClampedNumber(raw.version, base.version, 1, 1000)),
    currentMissionId:
      typeof raw.currentMissionId === 'string' && raw.currentMissionId.length > 0
        ? raw.currentMissionId
        : base.currentMissionId,
    apartment: flat,
    journal,
    completedMissions,
    unlockedEndings: [...new Set(unlockedEndings)],
    savedBuffers,
    themeId:
      typeof raw.themeId === 'string' && THEMES.some((t) => t.id === raw.themeId)
        ? raw.themeId
        : base.themeId,
    soundMuted: asBoolean(raw.soundMuted, base.soundMuted),
    music: {
      enabled: asBoolean(music.enabled, base.music.enabled),
      style:
        typeof music.style === 'string' && LOFI_STYLES.some((s) => s.id === music.style)
          ? (music.style as LofiStyleId)
          : base.music.style,
      volume: asClampedNumber(music.volume, base.music.volume, 0, 100),
      crackle: asClampedNumber(music.crackle, base.music.crackle, 0, 100),
    },
    vimMode: asBoolean(raw.vimMode, base.vimMode),
    layout:
      typeof raw.layout === 'string' && (LAYOUT_PRESETS as readonly string[]).includes(raw.layout)
        ? (raw.layout as LayoutPreset)
        : base.layout,
    crt: {
      enabled: asBoolean(crt.enabled, base.crt.enabled),
      scanlines: asClampedNumber(crt.scanlines, base.crt.scanlines, 0, 55),
      pitch: asClampedNumber(crt.pitch, base.crt.pitch, 2, 8),
      grain: asClampedNumber(crt.grain, base.crt.grain, 0, 18),
      grainRate: asClampedNumber(crt.grainRate, base.crt.grainRate, 0, 24),
      vignette: asClampedNumber(crt.vignette, base.crt.vignette, 0, 45),
      glitches: asClampedNumber(crt.glitches, base.crt.glitches, 0, 100),
      tint: asClampedNumber(crt.tint, base.crt.tint, 0, 40),
      tintMode:
        tintMode === 'primary' || tintMode === 'alternate' || tintMode === 'mono'
          ? tintMode
          : base.crt.tintMode,
      reducedMotion: asBoolean(crt.reducedMotion, base.crt.reducedMotion),
    },
  };
}

import type { ActDef, MissionDef } from '../types';
import { ACT1_MISSIONS } from './act1';
import { ACT2_MISSIONS } from './act2';
import { ACT3_MISSIONS } from './act3';
import { ACT4_MISSIONS } from './act4';
import { ACT5_MISSIONS } from './act5';
import { ACT6_MISSIONS, ENDINGS } from './act6';

export { ENDINGS };

export const ACTS: readonly ActDef[] = [
  { act: 1, code: '0x01', title: 'HELLO_FRIEND', subtitle: 'Day Job & First Cracks' },
  { act: 2, code: '0x02', title: 'PRIVILEGE_ESCALATION', subtitle: 'Underground Initiation' },
  { act: 3, code: '0x03', title: 'TYPE_CONFUSION', subtitle: 'Deep TypeScript Exploitation' },
  { act: 4, code: '0x04', title: 'PANOPTICON', subtitle: 'Active Defense & The Truth' },
  { act: 5, code: '0x05', title: 'RACE_TO_ROOT', subtitle: 'Multi-Host Orchestration' },
  { act: 6, code: '0x06', title: 'PHASE_ZERO', subtitle: 'The Core & 3 Endings' },
];

export const CAMPAIGN_MISSIONS: readonly MissionDef[] = [
  ...ACT1_MISSIONS,
  ...ACT2_MISSIONS,
  ...ACT3_MISSIONS,
  ...ACT4_MISSIONS,
  ...ACT5_MISSIONS,
  ...ACT6_MISSIONS,
];

export function getMissionById(id: string, extras: readonly MissionDef[] = []): MissionDef | undefined {
  return CAMPAIGN_MISSIONS.find((m) => m.id === id) ?? extras.find((m) => m.id === id);
}

export function getNextCampaignMission(currentId: string): MissionDef | undefined {
  const idx = CAMPAIGN_MISSIONS.findIndex((m) => m.id === currentId);
  if (idx < 0 || idx >= CAMPAIGN_MISSIONS.length - 1) return undefined;
  return CAMPAIGN_MISSIONS[idx + 1];
}

import type { NightShift } from '../game/night';
import type { CommsMessage } from '../game/types';
import { hasCoda, home } from '../world/story';
import { terminalSounds } from './terminalSounds';

const speech = terminalSounds.dialogue;
export const opNumber = (op: number) => String(op).padStart(2, '0');

// These are the narrative parts of the opening intercepts. Commands, paths
// and generated system notices are intentionally only in the transcript.
const intercepts: Record<string, string> = {
  'm01-c1': 'maya_01_comms',
  'm02-c1': 'maya_02_comms',
  'm03-c1': 'maya_03_call',
  'm03-c2': 'architect_03_comms',
  'm04-c1': 'nadia_04_comms',
  'm05-c2': 'elena_05_comms',
  'm07-c1': 'architect_07_comms',
  'm09-c1': 'architect_09_comms',
  'm10-c1': 'elena_10_comms',
  'm11-c1': 'nadia_11_comms',
  'm12-c1': 'nadia_12_comms',
  'm15-c1': 'elena_15_comms',
  'm15-c2': 'nadia_15_comms',
  'm17-c1': 'architect_17_comms',
  'm17-c2': 'maya_17_comms',
  'm18-c1': 'maya_18_comms',
  'm18-c2': 'nadia_18_comms',
  'm18-c3': 'architect_18_comms',
};

export function recording(msg: CommsMessage) {
  return msg.voice ?? intercepts[msg.id];
}

export function hearMessage(msg?: CommsMessage) {
  const cue = msg && recording(msg);
  if (!cue) return speech.stop();
  speech.play('phone', cue);
}

export function monologue(op: number, index: number) {
  const line = 'kieran_intel_' + opNumber(op) + '_' + (index + 1);
  return op === 7 && index === 0 ? [line, 'marcus_margin'] : [line];
}

export function cassette(n: NightShift) {
  if (home(n).delivery === 'tape') speech.play('tape', 'kieran_delivery');
  else if (n.op >= 9) speech.play('tape', 'architect_left', 'kieran_missing');
}

// Only changes of story beat trigger narration. Both renderers can draw
// the same text repeatedly, and a restored game can start inside a coda.
const codaVoices: Record<number, string> = {
  1: 'maya', 2: 'maya', 3: 'maya', 4: 'kieran', 5: 'kieran', 6: 'kieran', 7: 'kieran',
  8: 'kieran', 10: 'kieran', 11: 'nadia', 12: 'kieran', 13: 'elena', 14: 'civic',
  16: 'kieran', 17: 'kieran',
};

export function storyCue(n: NightShift): string {
  const op = n.op;
  const speaker = n.data.choices.signal === 'maya' ? 'maya' : 'architect';
  if (hasCoda(n)) {
    const s = home(n);
    if (op === 9) return speaker + '_coda_09';
    if (op === 3 && s.sleep) return '';
    if (op === 12 && s.delivery) return '';
    if (op === 15) {
      if (s.phase === 'held') return s.order === 'homes' ? 'maya_homes' : 'nadia_rail';
      if (s.phase === 'retained') return 'civic_retained';
      if (s.phase === 'wave') return s.elapsed < 4 ? 'civic_release' : 'civic_lost';
      return '';
    }
    if (op === 18) return s.morning === 'glass-house' ? 'maya_ending' : '';
    return codaVoices[op] ? codaVoices[op] + '_coda_' + opNumber(op) : '';
  }
  if (n.game.modal === 'ending') {
    if (n.game.activeEnding?.id === 'phase-zero') return 'kieran_ending';
    if (n.game.activeEnding?.id === 'sudo-su-0x00') return 'architect_ending';
  }
  if (n.game.modal === 'debrief') {
    if (n.resolution) return (op === 9 ? speaker : 'maya') + '_resolution_' + opNumber(op);
    if (op === 5 || op === 11) return 'nadia_debrief_' + opNumber(op);
    if (op === 7 || op === 8 || op === 12) return 'kieran_debrief_' + opNumber(op);
  }
  return '';
}

export class StoryDialogue {
  private session?: object;
  private introduced = false;
  private heardCopy = false;
  private last = '';

  sync(n: NightShift) {
    if (this.session !== n.game.network) {
      this.session = n.game.network;
      this.introduced = false;
      this.heardCopy = false;
      this.last = '';
    }
    if (!n.story || n.game.modal === 'boot') return;
    if (!this.introduced && !n.silent) {
      this.introduced = true;
      if (!n.game.missionCompleted && n.game.modal === 'none' && n.view === 'room')
        speech.play('room', 'kieran_night_' + opNumber(n.op));
    }
    if (!n.game.missionCompleted) {
      if (n.op === 12 && !this.heardCopy && n.view === 'desk' && n.game.modal === 'none' &&
          n.game.activeBuffer?.path === '/home/kvale/ops/echo.ts') {
        this.heardCopy = true;
        speech.play('room', 'architect_copy');
      }
      return;
    }
    const cue = storyCue(n);
    if (cue === this.last) return;
    this.last = cue;
    if (!cue) return;
    const channel = cue.startsWith('civic_') ? 'radio' : cue.startsWith('kieran_') ? 'room' : 'phone';
    if (cue === 'kieran_debrief_12') speech.append(channel, cue, 'kieran_debrief_12_last');
    else if (cue === 'kieran_debrief_07') speech.play(channel, cue, 'kieran_debrief_07_last');
    else if (cue === 'civic_coda_14') speech.play(channel, 'civic_allocation', cue);
    else if (cue === 'maya_resolution_02') speech.play(channel, cue, 'kieran_debrief_02', 'architect_debrief_02');
    else speech.play(channel, cue);
  }
}

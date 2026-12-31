import type { NightShift } from '../game/night';
import { terminalSounds } from '../audio/terminalSounds';
import { apartment, lights, stations, type Flat, type Place } from './state';

export function home(n: NightShift) {
  return (n.game.save.apartment ??= apartment());
}
export function clock(n: NightShift) {
  if (n.op === 9 || (n.op === 8 && n.game.missionCompleted)) return '04:17';
  if (n.op === 6 && n.game.missionCompleted) return '01:17';
  return n.game.mission.openingComms[0]?.timestamp.slice(0, 5) ?? '02:14';
}
const result: Record<number, string> = {
  1: 'Maya   /   I can take the bad feed out of rotation now. Watch the sign.',
  2: 'Maya   /   There’s that sound again. Check the recording by your bed. Who’s Clara?',
  3: 'Maya   /   My badge just went green. The other coffee was yours. Get some sleep, Kieran.',
  4: 'The team photo has a date on the back. Vance was already there.',
  5: 'Metro East   /   Six repetitions, then a word the screens leave out. Lease.',
  6: '01:17   /   The drum downstairs stops. For once I can hear the clock.',
  7: '01:55   /   The white sign over Mercy. That’s where Clara signed.',
  8: '04:17   /   Two clicks. There should have been one. My session never closed.',
  9: 'The recorder kept the whole call. The door is still chained.',
  10: 'The east tower repeats the same floor. The other keeps its own hours.',
  11: 'Nadia   /   Three good pieces. Kieran, that relay is in your…   [landline ringing]',
  12: 'Somebody is coming up the stairs. Wait at the door or leave the tape running and sleep.',
  13: 'Elena   /   I know which way you came in. I can wait.',
  14: 'Civic radio   /   The Helion crown is on reserve. The Continuity Lease is in force.',
  15: 'Borrowed Light',
  16: 'Three status lights on the roof settle into a single rhythm. A line starts on the second screen.',
  17: 'The second keyboard stops. Hospital, grid and water stay up. The rest of the block comes back.',
};
export function memory(s: Flat) {
  const mug = s.brew < 0 ? '' : `Mug ${s.cup === 'hand' ? 'in hand' : 'on the ' + s.cup}. `;
  return mug + stations[s.radio] + ' · blinds ' + Math.round(s.blinds * 100) + '%';
}
export function missing(n: NightShift) {
  const s = home(n);
  return (
    '01:17   ' +
    (s.anchor || 'Last entry on the clock.') +
    '   /   03:11   ' +
    (s.gap || 'The playback contains the local session. Three hours of unbroken work.') +
    '   /   04:17   I only remember the first part.'
  );
}
export function pin(n: NightShift, id: string, body: string) {
  const s = home(n);
  if (!s.clues.includes(id)) {
    s.clues = [...s.clues, id].slice(-90);
    n.clip(clock(n) + '   /   ' + id, body);
  }
  return body;
}
// Called from the authoritative completion path only. Looking at a prop never verifies work.
export function verified(n: NightShift) {
  if (!n.story) return;
  const s = home(n),
    op = n.op;
  s.pending = op;
  if (op === 1) s.platform = true;
  if (op === 3) s.sleep = false;
  if (op === 6 && !s.anchor) s.anchor = memory(s);
  if (op === 8 && !s.gap) {
    if (s.sips) s.cold = true;
    const last = n.data.programs.find((p) => p.op === 8 || p.op === 7);
    s.gap =
      memory(s) +
      (last ? '   /   Archive   ' + last.name : '   /   Race window filed.') +
      (s.poured >= 0 && s.cup !== 'desk' ? ' A second damp ring by the keys.' : '');
  }
  if (op === 14) s.amber = true;
  if (op === 15 && s.phase === 'idle') {
    s.phase = 'compare';
    s.elapsed = 0;
  }
  if (op === 17) {
    s.phase = 'restored';
    s.elapsed = 0;
  }
  if (op === 18 && n.game.activeEnding) s.morning = n.game.activeEnding.id;
}
export function hasCoda(n: NightShift) {
  return (
    n.game.missionCompleted &&
    home(n).pending === n.op &&
    (n.game.modal === 'debrief' || n.game.modal === 'ending')
  );
}
export function order(s: Flat, key: string) {
  if (s.pending !== 15) return false;
  if (s.phase === 'compare' && key === '3') {
    s.phase = 'retained';
    return true;
  }
  if ((s.phase === 'dark' || s.phase === 'compare') && ['1', '2'].includes(key)) {
    s.order = key === '1' ? 'homes' : 'rail';
    if (s.phase === 'compare') s.phase = 'armed';
    return true;
  }
  if (s.phase === 'armed' && key === 'escape') {
    s.phase = 'compare';
    return true;
  }
  if (key === 'enter' && (s.phase === 'armed' || s.phase === 'dark')) {
    s.phase = s.phase === 'dark' ? 'recover' : 'wave';
    s.elapsed = 0;
    return true;
  }
  return false;
}
export function witness(n: NightShift) {
  const s = home(n);
  if (!['dark', 'recover', 'held'].includes(s.phase)) return '';
  s.witness = true;
  return pin(
    n,
    'West House • 11F',
    'Lease record — VACANT. One kitchen light. A second window answered it on the next floor.',
  );
}
export function delivery(n: NightShift, sleep: boolean) {
  const s = home(n);
  if (n.op !== 12 || !n.game.missionCompleted || s.delivery) return '';
  s.delivery = sleep ? 'tape' : 'awake';
  if (sleep) terminalSounds.dialogue.play('tape', 'kieran_delivery');
  else terminalSounds.dialogue.play('door', 'courier_door');
  return pin(
    n,
    'Courier • 4B',
    sleep
      ? 'Tape 02   /   Footsteps. Paper under the chain. My own voice says “leave it there.”'
      : 'Courier   /   I already brought this to you. You signed for it at three eleven.',
  );
}
export function coda(n: NightShift): [string, string] {
  const s = home(n),
    o = s.order === 'homes' ? 'Homes' : 'Rail';
  let words = result[n.op] ?? '';
  if (n.op === 9)
    words =
      n.data.choices.signal === 'maya'
        ? 'Maya   /   Stay there. I heard it too.'
        : 'ARCHITECT   /   The bottom drawer. I left something for you.';
  if (n.op === 3 && s.sleep) words = 'Alarm set   /   The next shift starts at 00:18.';
  if (n.op === 12 && s.delivery)
    words =
      s.delivery === 'tape'
        ? 'Recorder   /   Side B. Three knocks, a letter and my own voice.'
        : 'The courier remembers me at 03:11.';
  if (n.op === 15) {
    switch (s.phase) {
      case 'compare':
        return [
          'CONTINUITY LEASE   /   Release cuts Metro East. Mercy has reserve. Keeping the ads lit leaves homes dark.',
          '1  Homes first     2  Rail first     3  Keep lease',
        ];
      case 'armed':
        return [
          o +
            ' first. ' +
            (s.order === 'homes' ? 'The last train will wait.' : 'Families will wait in the dark.'),
          'Enter  Commit on handset     F10  Cancel',
        ];
      case 'wave':
        return [
          s.elapsed > 7.36
            ? 'UPS   /   Battery engaged'
            : s.elapsed > 4
              ? 'Metro East   /   Signal lost'
              : '',
          '',
        ];
      case 'dark':
        return [
          'Mercy on reserve. One kitchen light in a vacant block. ' + o + ' first.',
          '1  Homes   2  Rail   Wipe glass or K  Save still   Enter  Restore',
        ];
      case 'recover':
        return [o + '   /   Returning to service', ''];
      case 'held':
        words =
          s.order === 'homes'
            ? 'Maya   /   Someone from 11F just called me. Rail has to wait.'
            : 'Nadia   /   I got the dispatch recording. The train is moving. Homes have to wait.';
        break;
      case 'retained':
        words = 'Civic radio   /   Full service. Across the tracks the adverts are the only lights left.';
        break;
      case 'restored':
        words = 'The lease has already been settled.';
        break;
    }
  }
  if (n.op === 18) {
    if (s.morning === 'phase-zero')
      words = 'Clara Vale   /   Medical trust released. A washer finishes downstairs.   [ O  Switch CRT ]';
    else if (s.morning === 'glass-house')
      words = 'Maya   /   Look up. Every station is running your proof. I’m downstairs.';
    else words = 'The cursor keeps moving. Try the blind cord. Watch the top floor.';
  }
  return [
    words,
    ((n.op === 3 && !s.sleep) || (n.op === 12 && !s.delivery) ? 'B  Sleep    ' : '') +
      'Enter   ' +
      (n.op === 18 ? 'Read ending' : 'Debrief'),
  ];
}
export function codaKey(n: NightShift, key: string) {
  if (!hasCoda(n)) return false;
  const s = home(n);
  if (n.op === 15 && key === 'k' && s.phase === 'dark') {
    witness(n);
    return true;
  }
  if (n.op === 15 && order(s, key)) {
    if (s.phase === 'wave') n.message('Metro East', 'Continuity released. Mercy remains on reserve.', 'civic_release');
  } else if (key === 'b' && (n.op === 3 || n.op === 12)) {
    s.sleep = true;
    delivery(n, true);
  } else if (key === 'enter' && coda(n)[1].includes('Enter') && !['wave', 'recover'].includes(s.phase)) {
    if (n.op === 6 && n.data.runs.filter((r) => r.op === 6 && !r.burned).length === 1) s.anchor = memory(s);
    if (n.op === 3) s.sleep = true;
    if (n.op === 12) delivery(n, false);
    s.pending = 0;
  } else return false;
  n.game.persistSave();
  n.update();
  return true;
}
export function tuneRadio(n: NightShift) {
  const s = home(n);
  s.radio = (s.radio + 1) % 4;
  terminalSounds.dialogue.stop();
  if (s.radio === 1) {
    terminalSounds.dialogue.play('radio', 'dj_east');
    return 'Third shift, this one’s for the laundromat on East.';
  }
  return s.radio === 2 ? civic(n, true) : '';
}

export function civic(n: NightShift, listen = false) {
  const s = home(n);
  const report = (voice: string, text: string) => {
    if (listen) terminalSounds.dialogue.play('radio', 'civic_' + voice);
    return text;
  };
  if (['held', 'dark', 'recover'].includes(s.phase)) return witness(n);
  if (s.phase === 'retained') return report('full', 'Metro East reports full service. The housing blocks are dark.');
  if (s.amber) return report('reserve', 'Continuity announcement. The crown has switched to emergency power.');
  if (n.op === 5)
    return report('displays', 'Six tones. “Commercial displays count as occupied premises under the Continuity Lease.”');
  if (s.platform) return report('restored', 'The 02:21 made all stops. Earlier reports of closure were incorrect.');
  return report('suspended', 'Service suspended at Metro East. No trains are expected overnight.');
}
export function coffee(s: Flat, at: Place, stamp: string) {
  if (at === 'counter' && !s.sips && s.cup !== 'hand') {
    if (lights(s)[3] === 0) return 'The coffee machine has no power.';
    if (s.brew < 0 || s.brew < s.poured) {
      s.brew = s.time;
      s.stamp = stamp;
      return 'The filter fills. I can leave it to drip.';
    }
    if (!s.stamp) s.stamp = stamp;
    if (s.time - s.brew < 6) return 'Still brewing. Last pot at ' + s.stamp + '.';
    if (s.cup !== 'counter') return 'The mug is on the ' + s.cup + '.';
    s.poured = s.time;
    s.sips = 4;
    s.drawn = 1;
    s.shortfall = 0;
    s.windChill = 0;
    s.cold = false;
    return 'Coffee   /   ' + s.stamp;
  }
  if (s.cup === 'hand') {
    s.cup = at;
    return 'Mug on the ' + at + '.';
  }
  if (s.cup !== at) return 'The mug is on the ' + s.cup + '.';
  s.ring = s.cup;
  s.ringAt = s.time;
  s.cup = 'hand';
  return 'C   Sip     E   Set down on desk, counter or sill';
}
export function sip(s: Flat) {
  if (s.cup !== 'hand') return 'Pick up the mug first.';
  if (!s.sips) return 'Just grounds.';
  s.sips--;
  return s.cold || s.time - s.poured + s.windChill > 110
    ? 'Stone cold.'
    : s.sips
      ? 'Hot coffee. The rain gets louder between trains.'
      : 'Last mouthful.';
}

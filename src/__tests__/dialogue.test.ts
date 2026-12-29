import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dialogue, hasRecording } from '../audio/dialogue';
import { monologue, opNumber, StoryDialogue, storyCue } from '../audio/storyDialogue';
import { terminalSounds } from '../audio/terminalSounds';
import voices from '../audio/voices.json';
import { CAMPAIGN_MISSIONS, ENDINGS } from '../game/campaign';
import { phoneCalls } from '../game/investigation';
import { GameEngine } from '../game/store';
import { home, tuneRadio } from '../world/story';

const gameFor = (op: number) => new GameEngine({
  persist: false, skipBoot: true, startMissionId: CAMPAIGN_MISSIONS[op - 1]!.id,
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  terminalSounds.setMuted(false);
});

describe('apartment dialogue', () => {
  it('keeps three candidate IDs per actor, separate dry takes and only approved game audio', () => {
    const cast: Record<string, { ids: string[]; voice: string }> = JSON.parse(
      readFileSync('voice-production/cast.json', 'utf8'),
    );
    const lines: {
      id: string; variantOf?: string; seed: number; test?: boolean; revision?: number;
      approved?: boolean; take?: string;
    }[] = JSON.parse(readFileSync('voice-production/dialogue.json', 'utf8'));
    const ids = Object.values(cast).flatMap(c => c.ids);
    expect(new Set(ids).size).toBe(3 * Object.keys(cast).length);
    for (const actor of Object.values(cast)) {
      expect(actor.ids).toHaveLength(3);
      expect(actor.ids).toContain(actor.voice);
    }
    const approved = lines.filter(l => l.approved && !l.test);
    expect(approved.map(l => l.id).sort()).toEqual(voices);
    expect(new Set(approved.map(l => l.take)).size).toBe(approved.length);
    for (const line of approved) {
      const actor = line.id.split('_')[0]!;
      expect(cast[actor]).toBeDefined();
      expect(line.take).toBeTruthy();
      if (line.variantOf) {
        expect(line.id).toBe(line.variantOf + '_b');
        expect(voices).toContain(line.variantOf);
        expect(line.seed).not.toBe(approved.find(l => l.id === line.variantOf)?.seed);
      }
      const stem = line.revision ? line.id + '_r' + line.revision : line.id;
      const wav = readFileSync(`voice-source/en/${actor}/${stem}.wav`);
      expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
      expect(wav.readUInt16LE(22)).toBe(1);
      expect(wav.readUInt32LE(24)).toBe(48000);
      expect(wav.readUInt16LE(34)).toBe(24);
    }
  });

  it('ships a matching recording index with no WAV masters or audition clips', () => {
    expect(readdirSync('public/audio/dialogue/en').sort()).toEqual(voices.map(id => id + '.mp3').sort());
    expect(voices.some(id => id.includes('_test_'))).toBe(false);
  });

  it('records both sides of each call and both possible replies', () => {
    for (const [number, [actor]] of Object.entries(phoneCalls)) {
      const op = opNumber(Number(number));
      const voice = actor.toLowerCase() + '_' + op;
      for (const id of [voice + '_call', voice + '_follow', 'kieran_' + op + '_a', 'kieran_' + op + '_b'])
        expect(hasRecording(id), id).toBe(true);
    }
  });

  it('does not ring through a conversation or speak both branches', () => {
    const g = gameFor(1);
    const speak = vi.spyOn(terminalSounds.dialogue, 'play');
    const sound = vi.spyOn(terminalSounds, 'play');
    g.night.pickUp();
    g.night.tick(2.5);
    g.night.reply(true);
    g.night.reply(false);
    expect(sound).not.toHaveBeenCalledWith('comms_ping');
    expect(speak.mock.calls).toEqual([
      ['phone', 'maya_01_call'],
      ['phone', 'kieran_01_b', 'maya_01_follow'],
    ]);
    expect(g.comms.slice(-2).map(m => m.voice)).toEqual(['kieran_01_b', 'maya_01_follow']);
    expect(g.comms.at(-1)?.text).toBe(phoneCalls[1]![4]);
  });

  it('waits for the cable and an offline note before the other voice answers', () => {
    const n = gameFor(9).night;
    const speak = vi.spyOn(terminalSounds.dialogue, 'play');
    n.reply(false);
    n.sound(1);
    n.sound(0);
    n.cable();
    n.sound(1);
    n.sound(2);
    n.decide('quiet');
    expect(speak.mock.calls.map(args => args.slice(1))).toEqual([
      ['kieran_09_a', 'maya_09_follow', 'maya_signal_start'],
      ['maya_signal_again'], ['maya_signal_zero'], ['kieran_signal_cable'],
      ['architect_signal_stop'], ['architect_signal_quiet'],
    ]);
  });

  it('keeps quiet during the title-independent silent beat and never narrates every frame', () => {
    const narration = new StoryDialogue();
    const g = gameFor(17);
    g.night.open('room');
    const speak = vi.spyOn(terminalSounds.dialogue, 'play');
    narration.sync(g.night);
    expect(speak).not.toHaveBeenCalled();
    g.night.seconds = 10;
    narration.sync(g.night);
    narration.sync(g.night);
    expect(speak.mock.calls).toEqual([['room', 'kieran_night_17']]);
  });

  it('selects the appropriate radio transmission and gives the quoted line to Marcus', () => {
    const g = gameFor(7);
    const speak = vi.spyOn(terminalSounds.dialogue, 'play');
    const flat = home(g.night);
    flat.radio = 0;
    flat.platform = true;
    tuneRadio(g.night);
    tuneRadio(g.night);
    expect(speak.mock.calls).toEqual([['radio', 'dj_east'], ['radio', 'civic_restored']]);
    expect(monologue(7, 0)).toEqual(['kieran_intel_07_1', 'marcus_margin']);
  });

  it('keeps the blackout witnesses and endings mutually exclusive', () => {
    const g = gameFor(15);
    const n = g.night;
    const flat = home(n);
    g.missionCompleted = true;
    g.modal = 'debrief';
    flat.pending = 15;
    flat.phase = 'held';
    flat.order = 'rail';
    expect(storyCue(n)).toBe('nadia_rail');
    flat.order = 'homes';
    expect(storyCue(n)).toBe('maya_homes');
    flat.phase = 'retained';
    expect(storyCue(n)).toBe('civic_retained');
    g.loadMission(CAMPAIGN_MISSIONS[17]!.id);
    g.missionCompleted = true;
    g.modal = 'ending';
    const final = home(n);
    for (const [id, before, after] of [
      ['glass-house', 'maya_ending', ''],
      ['phase-zero', '', 'kieran_ending'],
      ['sudo-su-0x00', '', 'architect_ending'],
    ] as const) {
      final.pending = 18;
      final.morning = id;
      g.activeEnding = ENDINGS[id];
      expect(storyCue(n)).toBe(before);
      final.pending = 0;
      expect(storyCue(n)).toBe(after);
    }
  });
});

describe('dialogue playback', () => {
  function harness() {
    vi.stubGlobal('document', { hidden: false });
    const fetch = vi.fn(async (_url: string) => new Response(new Uint8Array([0])));
    vi.stubGlobal('fetch', fetch);
    const start = vi.fn();
    const stop = vi.fn();
    const node = {
      context: { currentTime: 0 }, gain: { setTargetAtTime: vi.fn() },
      connect: vi.fn().mockReturnThis(), disconnect: vi.fn(), start, stop,
      onended: () => {},
    };
    const ctx = {
      get currentTime() { return node.context.currentTime; },
      createGain: () => node,
      createBufferSource: () => node,
      createBiquadFilter: () => ({ ...node, frequency: { value: 0 } }),
      decodeAudioData: async () => ({}),
    } as unknown as AudioContext;
    return { player: new Dialogue(() => ctx), node, fetch };
  }

  it('drives captions from the audio clock through an early pickup and queued answer', async () => {
    const { player, node } = harness();
    player.play('room', 'kieran_night_01');
    await vi.waitFor(() => expect(node.start).toHaveBeenCalledOnce());
    player.play('phone', 'maya_01_call');
    player.play('phone', 'kieran_01_a', 'maya_01_follow');
    expect(player.playing).toBe('kieran_night_01');
    expect(player.pending('maya_01_call')).toBe(true);
    expect(player.pending('maya_01_follow')).toBe(true);
    for (const [i, line] of ['maya_01_call', 'kieran_01_a', 'maya_01_follow'].entries()) {
      node.onended();
      await vi.waitFor(() => expect(node.start).toHaveBeenCalledTimes(i + 2));
      expect(player.playing).toBe('');
      expect(player.pending(line)).toBe(true);
      node.context.currentTime += 0.13;
      expect(player.playing).toBe(line);
      expect(player.pending(line)).toBe(false);
    }
    player.stop();
    expect(player.playing).toBe('');
    expect(player.pending('maya_01_follow')).toBe(false);
  });

  it('cancels a pending decode, current playback and queued replies on mute or scene exit', async () => {
    const { player, node } = harness();
    player.play('room', 'maya_01_call');
    player.stop();
    player.play('room', 'kieran_01_a', 'maya_01_follow');
    await vi.waitFor(() => expect(node.start).toHaveBeenCalledOnce());
    player.stop();
    node.onended();
    expect(node.stop).toHaveBeenCalledOnce();
    expect(node.start).toHaveBeenCalledOnce();
  });

  it('continues past unavailable audio and reuses decoded buffers', async () => {
    const { player, node, fetch } = harness();
    fetch.mockResolvedValueOnce(new Response(null, { status: 404 }));
    player.play('room', 'kieran_01_a', 'maya_01_follow');
    await vi.waitFor(() => expect(node.start).toHaveBeenCalledOnce());
    node.onended();
    player.play('room', 'maya_01_follow');
    await vi.waitFor(() => expect(node.start).toHaveBeenCalledTimes(2));
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('alternates repeated reactions without changing the player’s reply', async () => {
    const { player, node, fetch } = harness();
    player.play('room', 'clara_photo', 'clara_photo', 'kieran_01_a', 'kieran_01_a');
    for (let count = 1; count <= 4; count++) {
      await vi.waitFor(() => expect(node.start).toHaveBeenCalledTimes(count));
      node.onended();
    }
    expect(fetch.mock.calls.map(([url]) => url.split('/').at(-1))).toEqual([
      'clara_photo.mp3', 'clara_photo_b.mp3', 'kieran_01_a.mp3',
    ]);
  });
});

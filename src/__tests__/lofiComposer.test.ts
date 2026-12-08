import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOFI_STYLE,
  LOFI_STYLES,
  generateBarEvents,
  getLofiStyleById,
  getNextLofiStyle,
  midiToFreq,
  mulberry32,
  type LofiStyleId,
} from '../audio/lofiComposer';
import { GameEngine } from '../game/store';

describe('Procedural Lo-Fi Music Composer', () => {
  it('exposes exactly 3 distinct lo-fi styles with unique BPM, keys, and ambience', () => {
    expect(LOFI_STYLES).toHaveLength(3);
    const ids = new Set(LOFI_STYLES.map((s) => s.id));
    const bpms = new Set(LOFI_STYLES.map((s) => s.bpm));
    const keys = new Set(LOFI_STYLES.map((s) => s.keyLabel));
    const ambiences = new Set(LOFI_STYLES.map((s) => s.ambience));

    expect(ids.size).toBe(3);
    expect(bpms.size).toBe(3);
    expect(keys.size).toBe(3);
    expect(ambiences.size).toBe(3);

    expect(getLofiStyleById('midnight-rain').index).toBe(1);
    expect(getLofiStyleById('tokyo-tape').index).toBe(2);
    expect(getLofiStyleById('ghost-signal').index).toBe(3);
    expect(getLofiStyleById('unknown-id').id).toBe(DEFAULT_LOFI_STYLE);

    // Next-style cycling wraps around all 3 styles
    expect(getNextLofiStyle('midnight-rain').id).toBe('tokyo-tape');
    expect(getNextLofiStyle('tokyo-tape').id).toBe('ghost-signal');
    expect(getNextLofiStyle('ghost-signal').id).toBe('midnight-rain');
  });

  it('converts MIDI notes accurately to frequencies and generates deterministic PRNG sequences', () => {
    expect(midiToFreq(69)).toBeCloseTo(440, 5);
    expect(midiToFreq(57)).toBeCloseTo(220, 5);
    expect(midiToFreq(81)).toBeCloseTo(880, 5);

    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 16; i++) {
      const va = a();
      const vb = b();
      expect(va).toBe(vb);
      expect(va).toBeGreaterThanOrEqual(0);
      expect(va).toBeLessThan(1);
    }
  });

  it('generates valid, deterministic, and evolving 16-step bars for all 3 styles', () => {
    const styleIds: LofiStyleId[] = ['midnight-rain', 'tokyo-tape', 'ghost-signal'];

    for (const styleId of styleIds) {
      const barSignatures = new Set<string>();
      let sawChord = false;
      let sawBass = false;
      let sawDrum = false;
      let sawMelody = false;

      for (let bar = 0; bar < 16; bar++) {
        const events = generateBarEvents(styleId, bar, 1337);
        const repeat = generateBarEvents(styleId, bar, 1337);

        // Deterministic for identical inputs
        expect(events).toEqual(repeat);
        expect(events.length).toBeGreaterThan(3);

        for (const ev of events) {
          expect(ev.step).toBeGreaterThanOrEqual(0);
          expect(ev.step).toBeLessThanOrEqual(15);
          expect(ev.velocity).toBeGreaterThan(0);
          expect(ev.velocity).toBeLessThanOrEqual(1);
          expect(ev.durationSteps).toBeGreaterThan(0);

          if (ev.kind === 'chord') {
            sawChord = true;
            expect(ev.midiNotes && ev.midiNotes.length).toBeGreaterThanOrEqual(3);
          } else if (ev.kind === 'bass') {
            sawBass = true;
            expect(ev.midiNotes && ev.midiNotes.length).toBeGreaterThanOrEqual(1);
          } else if (ev.kind === 'melody') {
            sawMelody = true;
            expect(ev.midiNotes && ev.midiNotes.length).toBeGreaterThanOrEqual(1);
          } else {
            sawDrum = true;
          }
        }

        barSignatures.add(
          events
            .map((e) => `${e.step}:${e.kind}:${(e.midiNotes ?? []).join(',')}`)
            .join('|'),
        );
      }

      expect(sawChord).toBe(true);
      expect(sawBass).toBe(true);
      expect(sawDrum).toBe(true);
      expect(sawMelody).toBe(true);
      // Must evolve across the 16-bar phrase rather than repeating a single static bar
      expect(barSignatures.size).toBeGreaterThanOrEqual(8);
    }
  });

  it('controls lo-fi styles, playback, sliders, and modal via GameEngine and :music commands', () => {
    const game = new GameEngine();

    // Open Lo-Fi Audio Deck modal via :music
    game.executeExCommand('music');
    expect(game.modal).toBe('music');

    // Switch across all 3 styles via numeric & named commands
    game.executeExCommand('music 2');
    expect(game.save.music.style).toBe('tokyo-tape');
    expect(game.save.music.enabled).toBe(true);

    game.executeExCommand('music 3');
    expect(game.save.music.style).toBe('ghost-signal');

    game.executeExCommand('music next');
    expect(game.save.music.style).toBe('midnight-rain');

    game.executeExCommand('music off');
    expect(game.save.music.enabled).toBe(false);

    game.executeExCommand('music on');
    expect(game.save.music.enabled).toBe(true);

    // Clamp volume & crackle bounds
    game.setMusicVolume(150);
    expect(game.save.music.volume).toBe(100);
    game.setMusicVolume(-20);
    expect(game.save.music.volume).toBe(0);

    game.setMusicCrackle(140);
    expect(game.save.music.crackle).toBe(100);
    game.setMusicCrackle(-5);
    expect(game.save.music.crackle).toBe(0);
  });
});

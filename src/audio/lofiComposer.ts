export type LofiStyleId = 'midnight-rain' | 'tokyo-tape' | 'ghost-signal';

export interface LofiStyleMeta {
  readonly id: LofiStyleId;
  readonly index: 1 | 2 | 3;
  readonly name: string;
  readonly shortName: string;
  readonly bpm: number;
  readonly keyLabel: string;
  readonly swing: number; // 0..0.35 applied to odd 16th subdivisions
  readonly filterCutoffHz: number;
  readonly description: string;
  readonly ambience: 'rain' | 'tape' | 'drone';
}

export const LOFI_STYLES: readonly LofiStyleMeta[] = [
  {
    id: 'midnight-rain',
    index: 1,
    name: 'Midnight Rain',
    shortName: 'RAIN',
    bpm: 74,
    keyLabel: 'Dm9',
    swing: 0.24,
    filterCutoffHz: 2850,
    description: 'Dusty Rhodes jazz chords, swung boom-bap & rain crackle',
    ambience: 'rain',
  },
  {
    id: 'tokyo-tape',
    index: 2,
    name: 'Tokyo Tape',
    shortName: 'TAPE',
    bpm: 82,
    keyLabel: 'F#m9',
    swing: 0.14,
    filterCutoffHz: 3600,
    description: 'Warm VHS chillwave pads, dotted-eighth plucks & cassette hiss',
    ambience: 'tape',
  },
  {
    id: 'ghost-signal',
    index: 3,
    name: 'Ghost Signal',
    shortName: 'NOIR',
    bpm: 68,
    keyLabel: 'Cm9',
    swing: 0.08,
    filterCutoffHz: 2200,
    description: 'Deep noir sub-pulse, glass harmonics & minimal dub ticks',
    ambience: 'drone',
  },
];

export const DEFAULT_LOFI_STYLE: LofiStyleId = 'midnight-rain';

export function getLofiStyleById(id: string): LofiStyleMeta {
  return LOFI_STYLES.find((s) => s.id === id) ?? LOFI_STYLES[0];
}

export function getNextLofiStyle(current: LofiStyleId): LofiStyleMeta {
  const idx = LOFI_STYLES.findIndex((s) => s.id === current);
  return LOFI_STYLES[(idx + 1) % LOFI_STYLES.length];
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Deterministic PRNG (Mulberry32) so procedural music variations are smooth & testable. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type ScheduledEventKind =
  | 'chord'
  | 'bass'
  | 'melody'
  | 'kick'
  | 'snare'
  | 'hat'
  | 'rim';

export interface ScheduledStepEvent {
  readonly step: number; // 0..15 (16th notes in bar)
  readonly kind: ScheduledEventKind;
  readonly midiNotes?: readonly number[];
  readonly velocity: number; // 0..1
  readonly durationSteps: number;
  readonly microOffsetSec: number; // humanization / swing / strum
}

interface ProgressionDef {
  readonly chords: readonly (readonly number[])[]; // 4-bar chord voicings (MIDI)
  readonly bassRoots: readonly number[];
  readonly scale: readonly number[]; // melody note pool (MIDI)
}

const PROGRESSIONS: Record<LofiStyleId, readonly ProgressionDef[]> = {
  'midnight-rain': [
    {
      // Dm9 -> Gm9 -> Bbmaj7 -> A7b13
      chords: [
        [50, 53, 57, 60, 64],
        [55, 58, 62, 65, 69],
        [58, 62, 65, 69, 72],
        [57, 61, 65, 67, 72],
      ],
      bassRoots: [38, 43, 46, 45],
      scale: [62, 65, 67, 69, 72, 74, 77, 79, 81],
    },
    {
      // Dm11 -> C6/9 -> Bbmaj9 -> Asus4
      chords: [
        [50, 53, 57, 60, 67],
        [48, 52, 57, 62, 64],
        [46, 53, 57, 60, 62],
        [45, 52, 55, 60, 62],
      ],
      bassRoots: [38, 36, 34, 33],
      scale: [62, 64, 65, 67, 69, 72, 74, 76, 77],
    },
  ],
  'tokyo-tape': [
    {
      // F#m9 -> Dmaj9 -> Bm9 -> C#m7
      chords: [
        [54, 57, 61, 64, 68],
        [50, 54, 57, 61, 64],
        [47, 54, 57, 61, 64],
        [49, 52, 56, 59, 64],
      ],
      bassRoots: [42, 38, 35, 37],
      scale: [66, 68, 69, 73, 76, 78, 80, 81, 85],
    },
    {
      // Dmaj9 -> E6 -> F#m11 -> Aadd9
      chords: [
        [50, 54, 57, 61, 64],
        [52, 56, 59, 61, 64],
        [54, 57, 61, 64, 71],
        [57, 61, 64, 68, 71],
      ],
      bassRoots: [38, 40, 42, 45],
      scale: [66, 68, 69, 71, 73, 76, 78, 81, 83],
    },
  ],
  'ghost-signal': [
    {
      // Cm9 -> Abmaj7#11 -> Fm9 -> Gsus4
      chords: [
        [48, 55, 58, 62, 63],
        [44, 51, 55, 60, 62],
        [41, 48, 51, 55, 58],
        [43, 48, 53, 55, 62],
      ],
      bassRoots: [36, 32, 29, 31],
      scale: [60, 62, 63, 67, 69, 70, 72, 74, 75],
    },
    {
      // Cm11 -> Ebmaj9 -> Dbmaj7 -> G7sus4
      chords: [
        [48, 53, 58, 62, 63],
        [51, 55, 58, 62, 65],
        [49, 53, 56, 60, 65],
        [43, 50, 53, 58, 60],
      ],
      bassRoots: [36, 39, 37, 31],
      scale: [60, 62, 63, 65, 67, 70, 72, 75, 77],
    },
  ],
};

/**
 * Generates one 16-step musical bar for the requested lo-fi style.
 * Evolving barIndex + seed guarantees natural variation across phrases without harsh loops.
 */
export function generateBarEvents(
  styleId: LofiStyleId,
  barIndex: number,
  seed = 1337,
): ScheduledStepEvent[] {
  const meta = getLofiStyleById(styleId);
  const stepSec = 60 / meta.bpm / 4;
  const rng = mulberry32((seed ^ Math.imul(barIndex + 1, 2654435761)) >>> 0);
  const progPool = PROGRESSIONS[styleId];
  // Switch between progression A and B every 8 bars
  const prog = progPool[Math.floor(barIndex / 8) % progPool.length];
  const chordIdx = barIndex % prog.chords.length;
  const chord = prog.chords[chordIdx];
  const root = prog.bassRoots[chordIdx];
  const nextRoot = prog.bassRoots[(chordIdx + 1) % prog.bassRoots.length];
  const events: ScheduledStepEvent[] = [];

  const swingOffset = (step: number): number =>
    step % 2 === 1 ? meta.swing * stepSec : 0;

  // 1. Chords (style-specific rhythmic placement)
  if (styleId === 'midnight-rain') {
    events.push({
      step: 0,
      kind: 'chord',
      midiNotes: chord,
      velocity: 0.56 + rng() * 0.08,
      durationSteps: 10,
      microOffsetSec: 0,
    });
    if (rng() > 0.35) {
      events.push({
        step: 10,
        kind: 'chord',
        midiNotes: chord.slice(1),
        velocity: 0.36 + rng() * 0.08,
        durationSteps: 5,
        microOffsetSec: 0.008,
      });
    }
  } else if (styleId === 'tokyo-tape') {
    events.push({
      step: 0,
      kind: 'chord',
      midiNotes: chord,
      velocity: 0.50 + rng() * 0.07,
      durationSteps: 15,
      microOffsetSec: 0,
    });
  } else {
    // ghost-signal: dark sustained pad on beat 1 with occasional swell on beat 3
    events.push({
      step: 0,
      kind: 'chord',
      midiNotes: chord,
      velocity: 0.48 + rng() * 0.06,
      durationSteps: 16,
      microOffsetSec: 0,
    });
  }

  // 2. Bassline
  if (styleId === 'midnight-rain') {
    events.push({
      step: 0,
      kind: 'bass',
      midiNotes: [root],
      velocity: 0.72,
      durationSteps: 6,
      microOffsetSec: 0,
    });
    if (rng() > 0.25) {
      events.push({
        step: 8,
        kind: 'bass',
        midiNotes: [root + (rng() > 0.65 ? 7 : 0)],
        velocity: 0.58,
        durationSteps: 5,
        microOffsetSec: 0,
      });
    }
    if (barIndex % 2 === 1 && rng() > 0.35) {
      events.push({
        step: 14,
        kind: 'bass',
        midiNotes: [nextRoot + (nextRoot > root ? -2 : 2)],
        velocity: 0.48,
        durationSteps: 2,
        microOffsetSec: 0,
      });
    }
  } else if (styleId === 'tokyo-tape') {
    for (const st of [0, 6, 10]) {
      events.push({
        step: st,
        kind: 'bass',
        midiNotes: [st === 10 && rng() > 0.5 ? root + 7 : root],
        velocity: st === 0 ? 0.68 : 0.52,
        durationSteps: st === 0 ? 5 : 3,
        microOffsetSec: swingOffset(st),
      });
    }
  } else {
    // ghost-signal hypnotic 8th-note sub pulse
    for (const st of [0, 4, 8, 12]) {
      events.push({
        step: st,
        kind: 'bass',
        midiNotes: [st === 12 && barIndex % 4 === 3 ? root + 7 : root],
        velocity: st === 0 ? 0.72 : 0.44 + (st === 8 ? 0.1 : 0),
        durationSteps: 3.2,
        microOffsetSec: 0,
      });
    }
  }

  // 3. Procedural Melody / Arp (leaves breathing room on every 4th bar)
  const restBar = barIndex % 4 === 3 && rng() > 0.45;
  if (!restBar) {
    const scale = prog.scale;
    if (styleId === 'midnight-rain') {
      // Sparse late-night Rhodes motif
      const candidateSteps = [2, 5, 7, 11, 14];
      let lastIdx = Math.floor(rng() * (scale.length - 2)) + 1;
      for (const st of candidateSteps) {
        if (rng() > 0.52) continue;
        const delta = Math.floor(rng() * 5) - 2;
        lastIdx = Math.max(0, Math.min(scale.length - 1, lastIdx + delta));
        events.push({
          step: st,
          kind: 'melody',
          midiNotes: [scale[lastIdx]],
          velocity: 0.34 + rng() * 0.16,
          durationSteps: 2.5 + rng() * 2,
          microOffsetSec: swingOffset(st) + (rng() - 0.5) * 0.014,
        });
      }
    } else if (styleId === 'tokyo-tape') {
      // Shimmering cassette pluck arpeggio
      const arpSteps = [0, 3, 6, 8, 11, 14];
      const baseIdx = Math.floor(rng() * 3);
      for (let i = 0; i < arpSteps.length; i++) {
        if (rng() > 0.74) continue;
        const st = arpSteps[i];
        const note = scale[(baseIdx + i * 2) % scale.length];
        events.push({
          step: st,
          kind: 'melody',
          midiNotes: [note],
          velocity: 0.32 + rng() * 0.14,
          durationSteps: 2,
          microOffsetSec: swingOffset(st) + (rng() - 0.5) * 0.008,
        });
      }
    } else {
      // ghost-signal eerie crystalline ping
      const pingSteps = [2, 6, 10, 14];
      for (const st of pingSteps) {
        if (rng() > 0.44) continue;
        const note = scale[Math.floor(rng() * scale.length)] + (rng() > 0.7 ? 12 : 0);
        events.push({
          step: st,
          kind: 'melody',
          midiNotes: [note],
          velocity: 0.24 + rng() * 0.12,
          durationSteps: 4,
          microOffsetSec: swingOffset(st),
        });
      }
    }
  }

  // 4. Drums & Lo-Fi Percussion
  if (styleId === 'midnight-rain') {
    // Classic swung boom-bap
    for (const st of [0, 7, 10]) {
      if (st === 7 && rng() > 0.55) continue;
      events.push({
        step: st,
        kind: 'kick',
        velocity: st === 0 ? 0.78 : 0.55,
        durationSteps: 1,
        microOffsetSec: swingOffset(st),
      });
    }
    for (const st of [4, 12]) {
      events.push({
        step: st,
        kind: 'snare',
        velocity: 0.54 + rng() * 0.08,
        durationSteps: 1,
        microOffsetSec: 0.012, // slightly laid-back behind the beat
      });
    }
    // Ghost snare
    if (rng() > 0.45) {
      events.push({
        step: 15,
        kind: 'snare',
        velocity: 0.2,
        durationSteps: 0.5,
        microOffsetSec: swingOffset(15),
      });
    }
    // Swung hats
    for (let st = 0; st < 16; st += 2) {
      if (rng() > 0.12) {
        events.push({
          step: st,
          kind: 'hat',
          velocity: st % 4 === 0 ? 0.26 : 0.16 + rng() * 0.08,
          durationSteps: 0.5,
          microOffsetSec: swingOffset(st) + (rng() - 0.5) * 0.006,
        });
      }
      if (rng() > 0.65) {
        events.push({
          step: st + 1,
          kind: 'hat',
          velocity: 0.11,
          durationSteps: 0.35,
          microOffsetSec: swingOffset(st + 1),
        });
      }
    }
  } else if (styleId === 'tokyo-tape') {
    // Chillwave half-time kick + crisp rimshot + 16th hats
    for (const st of [0, 9, 10]) {
      if (st === 9 && rng() > 0.45) continue;
      events.push({
        step: st,
        kind: 'kick',
        velocity: st === 0 ? 0.72 : 0.52,
        durationSteps: 1,
        microOffsetSec: swingOffset(st),
      });
    }
    for (const st of [4, 12]) {
      events.push({
        step: st,
        kind: 'rim',
        velocity: 0.46 + rng() * 0.08,
        durationSteps: 0.5,
        microOffsetSec: 0.006,
      });
    }
    for (let st = 0; st < 16; st++) {
      if (st % 2 === 0 || rng() > 0.55) {
        events.push({
          step: st,
          kind: 'hat',
          velocity: st % 4 === 2 ? 0.24 : 0.12 + rng() * 0.06,
          durationSteps: 0.35,
          microOffsetSec: swingOffset(st),
        });
      }
    }
  } else {
    // ghost-signal minimal dark pulse
    events.push({
      step: 0,
      kind: 'kick',
      velocity: 0.62,
      durationSteps: 1,
      microOffsetSec: 0,
    });
    if (barIndex % 2 === 1) {
      events.push({
        step: 10,
        kind: 'kick',
        velocity: 0.42,
        durationSteps: 1,
        microOffsetSec: 0,
      });
    }
    events.push({
      step: 8,
      kind: 'rim',
      velocity: 0.34,
      durationSteps: 0.5,
      microOffsetSec: 0.004,
    });
    for (const st of [2, 6, 10, 14]) {
      if (rng() > 0.25) {
        events.push({
          step: st,
          kind: 'hat',
          velocity: 0.12 + rng() * 0.06,
          durationSteps: 0.25,
          microOffsetSec: swingOffset(st),
        });
      }
    }
  }

  return events;
}

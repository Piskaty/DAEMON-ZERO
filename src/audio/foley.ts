// Short, dry mono excitations. Render each needed variation only once, then
// let the room place and colour it. Frequencies are in Hz and time in seconds.
const cues = {
  wood: [0.41, 0.225], rug: [0.38, 0.142], mat: [0.34, 0.16], cloth: [0.47, 0.041],
  breath: [3.39, 0.046], brush: [.87, .052], sit: [0.5, 0.144], weight: [0.59, 0.161],
  switch: [0.162, 0.121], relay: [0.18, 0.078], tap: [0.13, 0.094], plug: [0.241, 0.129],
  tape: [1.13, 0.121], buzz: [0.26, 0.089], drawer: [0.5, 0.117], knock: [1.01, 0.29],
  blinds: [0.84, 0.154], glass: [0.29, 0.128], swipe: [0.68, 0.129], purr: [2.83, 0.099],
  shutter: [0.396, 0.22], eject: [1.70, 0.147],
  cup: [0.5, 0.204], lift: [0.35, 0.134], pot: [0.4, 0.172],
  sip: [0.91, 0.103], pour: [0.86, 0.172], drip: [0.13, 0.067],
  pane: [0.105, 0.069], wheel: [0.201, 0.262], doors: [1.09, 0.231],
  brake: [1.27, 0.188], disc: [1.37, .116], warning: [0.206, 0.079], arc: [0.284, 0.217],
  bell: [.726, .109],
  print: [.536, .115], pressure: [.776, .174], spray: [2.91, .158],
  creak: [.532, .062], sash: [.713, .083], pads: [.296, .084],
  wetpad: [.164, .173], drypad: [.172, .142], detent: [.137, .213],
  paw: [.234, .097], settle: [.328, .123],
  slosh: [.41, .083], spill: [.234, .129], soak: [.19, .075],
  tip: [1.71, .154], wash: [.464, .124],
  toggle: [.232, .189], iris: [.219, .103], load: [.536, .133], unload: [.496, .118],
  sniff: [.247, .045], lick: [.226, .049], trill: [.374, .041],
} as const;
export type Foley = keyof typeof cues;
export const foleyRate = 24000;
export const foleyCues = Object.keys(cues) as Foley[];
export function variations(name: Foley) {
  switch (name) {
    case 'wood': case 'rug': case 'mat': case 'cloth': case 'breath': case 'purr':
    case 'blinds': case 'pane': case 'drip': case 'sip': case 'print': case 'creak':
    case 'sash': case 'switch': case 'wheel': case 'cup': case 'wetpad': case 'drypad': case 'detent':
      return 3;
    case 'brush': case 'pressure': case 'spray': case 'disc': case 'paw': case 'settle':
    case 'slosh': case 'spill': case 'soak': case 'wash': case 'sniff': case 'lick':
      return 2;
    default: return 1;
  }
}

// Continue the same deterministic stream for later rain and contact
// variations. Returning the seed avoids a second pass on the UI thread.
export function roomNoise(rate: number) {
  const pcm = new Float32Array(rate * 8);
  let seed = 307;
  for (let i = 0; i < pcm.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pcm[i] = seed / 2147483648 - 1;
  }
  return { pcm, seed };
}

const tau = Math.PI * 2;

function variation(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// A dry fingertip catches and releases in short trains of pulses. The
// surface is not periodic enough to sustain a single pitched oscillator.
// Excite two broad resonances and keep the high-frequency sliding layer
// decorrelated. A stopped finger makes no sound.
export function skinGrain(seed = 3017) {
  const rng = variation(seed), length = Math.round(foleyRate * 2.371);
  const data = new Float32Array(length);
  const mode = (hz: number, damping: number) => {
    let a = 0, b = 0;
    const r = Math.exp(-damping / foleyRate);
    const k = 2 * r * Math.cos(2 * Math.PI * hz / foleyRate);
    return (impulse: number) => {
      const next = k * a - r * r * b + impulse;
      b = a;
      a = next;
      return next - b;
    };
  };
  const pad = mode(378, 481), plate = mode(1151, 686);
  let interval = 0, period = 0, hold = 0, adhesion = 0, load = 0, low = 0, high = 0;
  for (let i = 0; i < length; i++) {
    if (--hold <= 0) {
      hold = foleyRate * (.013 + rng() * .113);
      period = foleyRate / (213 + 237 * rng());
      adhesion = rng() ** 2;
    }
    load += .007 * (adhesion - load);
    const grit = rng() - .5;
    low += .061 * (grit - low);
    high += .62 * (grit - high);
    let spike = 0;
    if (--interval <= 0) {
      interval = period * (.79 + rng() * (.64 - .39 * load));
      spike = (.33 + rng() * .67) * (.09 + .91 * load);
    }
    const dry = pad(spike + .11 * grit) + .47 * plate(spike + .13 * grit);
    const wet = (high - low) * (.36 + .42 * load);
    const fade = Math.min(1, i / 123, (length - 1 - i) / 123);
    data[i] = Math.max(-.92, Math.min(.92, (.53 * dry + wet) * fade));
  }
  return data;
}

export function excitation(name: Foley, seed = 0) {
  const [length, peak] = cues[name];
  const random = variation(seed);
  const sr = foleyRate;
  const data = new Float32Array(Math.round(length * sr));

  // Decaying pressure after excitation of one vibrating mode. Glide models
  // pressure relief, or the rise in pitch as an entrained bubble shrinks.
  function mode(t: number, hz: number, level: number, decay: number, glide = 0, attack = 0.001) {
    const start = Math.round(t * sr), end = Math.min(data.length, start + Math.ceil(6 * decay * sr));
    const angular = tau * hz / sr, shift = angular * glide;
    const release = Math.exp(-1 / (decay * sr));
    let phase = 0, drop = shift;
    for (let i = start; i < end; i++) {
      phase += angular + drop;
      data[i]! += Math.sin(phase) * level * Math.min(1, (i - start) / (attack * sr));
      level *= release;
      drop *= release;
    }
  }
  // Excite a band with filtered friction. A stochastically changing load
  // separates fabric and wet glass from a continuous wash of white noise.
  function scrape(t: number, end: number, low: number, high: number, level: number, attack = 0.008, grain = 0) {
    const start = Math.round(t * sr), until = Math.min(data.length, Math.ceil(end * sr));
    const a = 1 - Math.exp(-tau * high / sr), b = 1 - Math.exp(-tau * low / sr);
    let fast = 0, slow = 0, target = 1, load = 1;
    const decay = Math.exp(-3.9 / ((end - t) * sr));
    for (let i = start; i < until; i++) {
      if (grain && i % 183 === 0) target = 1 + grain * (random() - 0.5);
      load += 0.043 * (target - load);
      const sample = random() * 2 - 1;
      fast += a * (sample - fast);
      slow += b * (sample - slow);
      data[i]! += (fast - slow) * level * load * Math.min(1, (i - start) / (sr * attack), (until - i) / 49);
      level *= decay;
    }
  }
  function hard(t: number, hz: number, level: number, damping = 1) {
    mode(t, hz, level, 0.018 * damping, 0.18);
    mode(t, hz * 2.71, level * 0.46, 0.011 * damping);
    mode(t, hz * 4.23, level * 0.26, 0.017 * damping);
    scrape(t, t + 0.051, hz * 0.6, hz * 9, level * 1.26, 0.00072);
  }
  function bubble(t: number, hz: number, level: number) {
    mode(t, hz, level, 0.008 + 0.006 * random(), -0.29, 0.0026);
    mode(t, hz * 2.04, level * 0.18, 0.006, -0.17);
  }
  function fabric(t: number) {
    scrape(t, t + 0.302, 307, 1351, 0.63, 0.071, 1.42);
    scrape(t + 0.064, t + 0.381, 731, 4624, 0.32, 0.04, 1.85);
  }
  switch (name) {
    case 'wood':
    case 'rug':
    case 'mat': {
      const hardFloor = name === 'wood';
      const roll = 0.076 + 0.043 * random();
      const cutoff = hardFloor ? 1430 : name === 'rug' ? 620 : 1105;
      // Low heel load, board deflection, forefoot, then the short toe drag.
      mode(0, 62 + random() * 12, 0.83, 0.041, 0.71, 0.006);
      mode(roll, 81, 0.47, 0.037, 0.5, 0.006);
      scrape(0, 0.17, 74, cutoff, 0.74, 0.008, 0.7);
      scrape(roll, roll + 0.14, 194, cutoff * 1.7, 0.41, 0.017, 0.91);
      scrape(roll + 0.071, roll + 0.259, 610, cutoff * 1.89, 0.21, 0.049, 1.81);
      if (hardFloor) {
        hard(0.004, 171 + 34 * random(), 0.21, 1.52);
        mode(0.012, 109, 0.29, 0.052);
        hard(roll + 0.011, 305, 0.073);
      } else if (name === 'mat') scrape(0.018, 0.19, 1104, 5117, 0.287, 0.013, 1.68);
      break;
    }
    case 'cloth': fabric(0); break;
    case 'detent': {
      // The ventilator's spring first seats the switch, then a smaller
      // contact inside the housing snaps over centre.
      const lag = .016 + .004 * random();
      hard(0, 352, .42, .94);
      hard(lag, 1491, .53, .41);
      mode(lag, 2476, .64, .012, -.021);
      mode(lag + .001, 3241, .424, .015);
      mode(lag + .002, 172, .417, .031, .181);
      scrape(lag, lag + .026, 1640, 9220, 1.21, .0007);
      mode(.046, 1417, .163, .008);
      break;
    }
    case 'drypad': {
      // On an already cleared part of the window the pad repeatedly
      // sticks and releases before it starts to slide.
      const base = 1360 + 312 * random();
      let t = .001;
      for (let i = 0; i < 10; i++) {
        const w = Math.sin((i + 1) * Math.PI / 11);
        mode(t, base * (.76 + .29 * w), .314 * w, .011, -.28, .0019);
        scrape(t, t + .027, 363, 5416, .64 * w, .0014);
        t += .0027 + .0094 * random();
      }
      mode(.006, 418, .313, .021, -.034);
      scrape(.017, .171, 1266, 3844, .292, .0081, .98);
      break;
    }
    case 'wetpad':
      // The meniscus breaks as the fingertip starts to move.
      mode(.003, 439, .275, .017, .094, .002);
      mode(.002, 2130, .14, .011, -.21, .0016);
      scrape(0, .146, 418, 5118, .91, .009, 1.56);
      mode(.006, 1112 + 176 * random(), .19, .026, -.44, .009);
      for (let i = 0; i < 7; i++) {
        const t = .003 + .074 * random();
        bubble(t, 1689 + 1730 * random(), .074 * random());
      }
      break;
    case 'pads':
      scrape(0, .254, 89, 1750, .42, .047, 1.23);
      mode(.025, 117, .26, .032, -.31, .012);
      mode(.047, 62, .55, .064, .33, .022);
      hard(.078, 263, .17);
      break;
    case 'creak': {
      // Separate a yielding joint from the initial heel impact. A board
      // sticks for a moment, then slips in a cluster of short impulses.
      const tone = 282 + 141 * random();
      let t = .015;
      for (let i = 0; i < 17; i++) {
        const load = Math.sin(Math.PI * i / 17);
        mode(t, tone * (.86 + .24 * load), load * (.29 + .36 * random()), .023);
        mode(t, 136, .38 * load, .039);
        scrape(t, t + .017, 194, 1852, load * .37, .0013);
        t += .004 + .029 * (1 - load) + .008 * random();
      }
      break;
    }
    case 'breath': {
      // Turbulent airflow rises gently, pauses at the top of the breath
      // and falls into a longer, lower exhalation. Vary the nasal resonance.
      const pitch = .94 + .12 * random();
      let low = 0, mid = 0, high = 0, formant = 0, velocity = 0;
      for (let i = 0; i < data.length; i++) {
        const t = i / sr;
        const out = t >= 1.38;
        const u = out ? (t - 1.38) / 2.01 : t / 1.38;
        const flow = Math.sin(.5 * tau * (u + .13 * Math.sin(.5 * tau * u)));
        const air = (random() - .5) * flow * flow;
        low += .061 * (air - low);
        mid += (out ? .168 : .225) * (air - mid);
        high += .471 * (air - high);
        const resonance = (out ? .117 : .215) * pitch * (.91 + .21 * flow);
        velocity += resonance * (mid - low - formant - velocity * .49);
        formant += resonance * velocity;
        data[i] = formant * .73 + (mid - low) * .65 + (high - mid) * (out ? .043 : .21);
      }
      break;
    }
    case 'sit':
    case 'drawer': {
      const caster = name === 'sit';
      scrape(0, 0.45, 74, caster ? 801 : 1264, 1.2, 0.085, 1.13);
      for (let i = 0; i < 7; i++) hard(0.02 + i * 0.038 + random() * 0.02, 151 + 51 * random(), 0.26);
      mode(0.079, caster ? 374 : 194, 0.089, 0.087, -0.41, 0.023);
      hard(caster ? 0.252 : 0.331, 132, 0.55, 1.42);
      break;
    }
    case 'weight':
      fabric(0);
      mode(0, 68, 0.42, 0.055, 0.8, 0.012);
      mode(0.011, 119, 0.23, 0.067, 0.39);
      scrape(0.025, 0.391, 94, 490, 0.96, 0.049, 1.57);
      for (let i = 0; i < 8; i++) hard(0.074 + i * (0.008 + i * 0.0019), 231, 0.091);
      break;
    case 'knock':
      for (const [t, amp] of [[0, 0.93], [0.191, 1], [0.442, 0.89]] as const) {
        hard(t, 136, amp);
        mode(t, 78, amp * 0.64, 0.073);
        mode(t, 213, amp * 0.48, 0.041);
        mode(t, 341, amp * 0.29, 0.03);
      }
      break;
    case 'switch':
    case 'plug':
    case 'relay':
    case 'tap': {
      const root = { switch: 641, plug: 212, relay: 453, tap: 379 }[name];
      const lag = { switch: 0.022, plug: 0.066, relay: 0.034, tap: 0.054 }[name];
      hard(0, root, 0.73);
      hard(lag, root * 0.65, 1.06, 0.63);
      scrape(0.002, lag + 0.04, 982, 6836, 1.18, 0.003);
      if (name === 'relay') mode(lag, 1473, 0.24, 0.024);
      if (name === 'plug') mode(0.04, 69, 0.33, 0.054, 0.43);
      break;
    }
    case 'shutter':
      hard(.003, 702, 1.03, .81);
      hard(.026, 323, .82);
      mode(.023, 991, .137, .028);
      hard(.242, 447, .38);
      hard(.31, 261, .24);
      break;
    case 'eject': {
      hard(0, 248, .53, 1.19);
      scrape(.053, 1.57, 429, 2210, .47, .114, .6);
      let phase = 0;
      for (let i = 0; i < data.length; i++) {
        const t = i / sr;
        const roll = Math.min(1, t / .089, (1.7 - t) / .12);
        const speed = (.51 + .49 * roll) * (1 + .014 * Math.sin(t * 15) - .053 * Math.sin(t * 2));
        phase += tau * 146 * speed / sr;
        const gear = .102 * Math.sin(phase) + .061 * Math.sin(phase * 2) + .029 * Math.sin(phase * 7);
        data[i]! += roll * (gear + .13 * (random() - .5) * (1 + .5 * Math.sin(phase * .37)));
      }
      hard(1.575, 216, .47);
      scrape(1.556, 1.69, 107, 2387, .52, .023);
      break;
    }
    case 'tape':
      hard(0, 342, 1.1); hard(0.071, 231, 0.63); hard(0.113, 479, 0.36);
      scrape(0.041, 0.37, 260, 3028, 0.78, 0.022, 1.32);
      mode(0.134, 238, 0.127, 0.38, -0.28, 0.047);
      for (let i = 0; i < 12; i++) hard(0.132 + i * 0.072, 610, 0.084);
      break;
    case 'buzz':
      mode(0, 139, 0.94, 0.182, -0.12, 0.034);
      mode(0, 278, 0.47, 0.119, -0.12, 0.024);
      for (let i = 0; i < 24; i++) hard(0.012 + i / 135, 312, 0.128 + random() * 0.116, 0.44);
      break;
    case 'blinds':
      hard(0, 463, 0.84);
      scrape(0.02, 0.51, 490, 2861, 0.98, 0.07, 1.68);
      for (let i = 0; i < 20; i++) {
        const t = 0.049 + i * (0.008 + i * 0.00074) + 0.008 * random();
        hard(t, 509 + 237 * random(), 0.32 + 0.13 * random(), 0.75);
        mode(t, 1524 + 56 * random(), 0.123, 0.028);
      }
      hard(0.493, 199, 0.63); hard(0.555, 283, 0.24);
      break;
    case 'sash': {
      // The glass moves first. The metal catch begins to chatter after
      // the frame has taken up the play in the joint.
      mode(0, 76, .58, .109, .08, .011);
      mode(.002, 131, .38, .093, .05, .006);
      let t = .022;
      for (let i = 0; i < 7; i++) {
        const level = Math.sin(Math.PI * (i + 1) / 8) * (1 - i * .118);
        hard(t, 314 + 24 * random(), level * .41, .83);
        mode(t, 883, level * .16, .052);
        t += .009 + .014 * random() + .006 * i;
      }
      break;
    }
    case 'toggle':
      hard(.003, 372, .77, 1.53);
      mode(.007, 1127, .23, .052);
      hard(.034, 634, .42, .47);
      mode(.038, 126, .47, .049, .13);
      break;
    case 'iris':
      scrape(0, .151, 522, 6710, 1.44, .029, .93);
      for (let i = 0; i < 7; i++) hard(.01 * i, 1086 - 72 * i, .182, .42);
      hard(.091, 295, .63, .93);
      break;
    case 'load':
    case 'unload': {
      const load = name === 'load';
      hard(.003, load ? 714 : 405, load ? .32 : .87);
      scrape(.017, .314, 236, 4459, .92, .107, 1.74);
      mode(.073, 463, .146, .136, -.26, .078);
      hard(load ? .288 : .11, 233, .71);
      hard(load ? .391 : .34, 431, load ? 1 : .47);
      break;
    }
    case 'print':
      scrape(.014, .26, 1220, 7140, .94, .031, 1.64);
      scrape(.129, .47, 618, 3543, .61, .012, 1.42);
      mode(.145, 196 + random() * 86, .39, .027, -.43);
      break;
    case 'glass':
    case 'pane':
    case 'swipe': {
      const wipe = name === 'swipe', rain = name === 'pane';
      const hz = rain ? 650 + 1165 * random() : 274;
      mode(0, hz, 0.66, rain ? 0.009 : 0.031, 0.13);
      mode(0, 149, 0.61, rain ? 0.015 : 0.034);
      mode(0, 462, 0.35, 0.022);
      scrape(0, 0.079, 209, rain ? 5500 : 1557, 0.96, 0.002);
      if (wipe) {
        scrape(0.006, 0.52, 140, 3702, 1.94, 0.113, 1.46);
        scrape(0.16, 0.645, 135, 1438, 1.47, 0.092, 1.77);
        mode(0.096, 673, 0.119, 0.052, -0.65, 0.037);
        for (let i = 0; i < 24; i++) bubble(0.437 * random(), 810 + 1913 * random(), 0.074);
      }
      break;
    }
    case 'brush':
      scrape(0, .74, 231, 1738, .79, .247, .88);
      scrape(.14, .825, 627, 3230, .25, .143, .72);
      scrape(.42, .87, 390, 1689, .16, .081, .97);
      break;
    case 'paw':
    case 'settle': {
      // Soft pads meet the hand one after another. On the way down
      // the sill carries a little more weight and rings under the paw.
      const down = name === 'settle';
      for (let i = 0; i < 4; i++) {
        const t = i * .0086 + random() * .004;
        scrape(t, t + .092, 141, 1184 + 816 * random(), .53 - i * .061, .0037);
        mode(t, 182 + random() * 167, .25, .011, .38, .003);
      }
      mode(.011, down ? 113 : 157, .51, down ? .034 : .023, .34, .007);
      if (down) mode(.014, 421, .15, .043, -.061);
      scrape(.017, down ? .327 : .221, 467, 3631, .32, .049, 1.41);
      break;
    }
    case 'lick': {
      // The short rasp of a damp tongue combing the wrist, then the
      // much smaller release of the lip seal as the tongue retracts.
      const release = .154 + .019 * random();
      scrape(0, release, 401, 3037, .38, .019, 1.07);
      scrape(.054, release + .024, 288, 1857, .65, .041, 1.42);
      for (let j = 0; j < 11; j++) {
        const t = .019 + .011 * j + .009 * random();
        mode(t, 1480 + 1310 * random(), .049 + .076 * random(), .002, -.27);
      }
      mode(release, 681 + 166 * random(), .124, .006, -.52);
      scrape(release, .219, 564, 4048, .189, .0031);
      break;
    }
    case 'sniff': {
      // Short unvoiced intake through the nostrils, with the smaller
      // upper resonance following the flare of the nose leather.
      let throat = 0, air = 0, lip = 0, cavity = 0, flow = 0;
      const pitch = .93 + .14 * random();
      for (let i = 0; i < data.length; i++) {
        const t = i / sr / length;
        const draw = Math.sin(Math.PI * (t + .131 * Math.sin(Math.PI * t)));
        const hiss = (random() - .5) * draw * draw;
        throat += .103 * (hiss - throat);
        air += .337 * (hiss - air);
        lip += .73 * (hiss - lip);
        const k = pitch * (.31 + .091 * draw - .12 * t);
        flow += k * (air - throat - cavity - .64 * flow);
        cavity += k * flow;
        data[i] = cavity + .65 * (air - throat) + .47 * (lip - air);
      }
      break;
    }
    case 'trill':
      // Breath at the start of the chirrup, and an unvoiced tail if
      // the sample is still streaming in when the visitor is recognised.
      scrape(.017, .146, 312, 1532, .38, .027, .27);
      scrape(.176, .348, 419, 2812, .49, .043, .37);
      break;
    case 'purr': {
      // Pressure pulses continue on both halves of a breath. Their
      // harmonics carry the rhythm on speakers with little bass extension.
      let phase = 0, air = 0, throat = 0, breath = 0;
      const pitch = 25.8 + random() * 1.31;
      for (let i = 0; i < data.length; i++) {
        const t = i / sr, lungs = Math.sin(t * 3.49 + .19 * Math.sin(t * 2.94));
        phase += tau / sr * (pitch - .89 * lungs + .36 * Math.sin(t * 7.12));
        air += .28 * (random() - .5 - air);
        throat += .127 * (air - throat);
        breath += .036 * (throat - breath);
        const pulse = .19 * Math.sin(phase) + .29 * Math.sin(2 * phase + .34)
          + .36 * Math.sin(3 * phase) + .32 * Math.sin(4 * phase + .43) + .21 * Math.sin(6 * phase)
          + .13 * Math.sin(8 * phase + .39 * lungs) + .08 * Math.sin(11 * phase + .64);
        const weight = (.27 + .73 * Math.abs(lungs)) * Math.min(1, t / .29, (length - t) / .31);
        const opening = (.5 + .5 * Math.sin(phase)) ** 4;
        const rasp = (.73 * (air - throat) + 2.82 * (throat - breath)) * (.56 + 2.61 * opening);
        data[i] = weight * (pulse + rasp + 1.21 * breath);
      }
      break;
    }
    case 'cup':
    case 'lift':
    case 'pot': {
      const lift = name === 'lift', glass = name === 'pot';
      const at = lift ? 0.093 : 0.009;
      scrape(0, lift ? 0.183 : 0.109, 373, 3298, 0.83, lift ? 0.027 : 0.004, 1.71);
      hard(at, glass ? 264 : 192, 0.84, 1.12);
      hard(at + 0.021 + .014 * random(), 385, 0.22, 0.7);
      mode(at, glass ? 941 : 1182, 0.276, lift ? 0.021 : 0.057);
      mode(at, glass ? 2125 : 2497, 0.171, 0.043);
      mode(at, glass ? 3289 : 4419, 0.091, 0.053);
      mode(at, glass ? 124 : 102, lift ? .13 : .46, .049, .24, .004);
      break;
    }
    case 'drip':
      bubble(0, 759 + random() * 1021, 0.91);
      bubble(0.021, 508, 0.324);
      scrape(0, 0.074, 1026, 3700, 0.72, 0.002);
      break;
    case 'tip':
    case 'wash': {
      // The first contact rings the same two modes as the tap impact
      // in sinkWave. Water rinsing the film softens both resonances.
      const bare = name === 'tip';
      const steel = bare ? .921 : .29;
      mode(.003, 427, .313 * steel, .031, -.01, .003);
      mode(.001, 673, .297 * steel, .029, .006, .004);
      mode(.005, 1936, .124 * steel, .033, 0, .002);
      scrape(0, bare ? .247 : .46, 495, 5298, .83, .013, .81);
      for (let t = .003; t < length - .026; t += .0024 + random() * .0094) {
        const weight = (.56 + .48 * random()) * (bare ? 1 : 1 - t / length);
        const band = .54 + .46 * random();
        bubble(t, 624 + 3546 * random() ** 1.53, weight * band * .337);
        scrape(t, t + .046, 411, 6919, weight * .596, .0018, .61);
        if (bare && random() < .241) mode(t, random() > .5 ? 673 : 427, weight * .082, .024);
      }
      break;
    }
    case 'slosh':
      // A wave climbs the inner wall of the cup, breaking into a few
      // small bubbles as it falls back into the drink.
      scrape(0, .321, 131, 1671, 1.06, .041, 1.4);
      scrape(.053, .371, 433, 2917, .316, .063, 1.12);
      for (let i = 0; i < 9; i++) bubble(.047 + random() * .16, 571 + 1382 * random() ** 2, .044 + .119 * random());
      mode(.048, 329, .083, .042, -.11, .016);
      mode(.079, 892, .028, .077, -.051, .012);
      break;
    case 'spill':
    case 'soak': {
      const soft = name === 'soak';
      scrape(0, .126, 481, soft ? 1860 : 5381, .82, .0021, 1.44);
      mode(.003, soft ? 124 : 238, .21, .018, -.18, .002);
      for (let i = 0; i < 9; i++) {
        const t = .003 + .131 * random() ** 2;
        scrape(t, t + .054, 753, soft ? 2231 : 6107, .43, .0014);
        if (!soft) bubble(t, 962 + 2337 * random(), .15 + .18 * random());
      }
      break;
    }
    case 'pour':
      // The jet is a continuous turbulent patter. A few air pockets
      // ring briefly against the side of the cup.
      for (let i = 0; i < 66; i++) {
        const t = random() * 0.656;
        const hz = 406 + 377 * t + 1730 * random() ** 3;
        if (i % 3 === 0) bubble(t, hz, 0.043 + random() * 0.161);
        scrape(t, t + 0.119, 219 + 673 * t, 2840, 0.67, 0.011, 1.81);
      }
      bubble(0.697, 881, 0.198); bubble(0.779, 1323, 0.123);
      break;
    case 'sip':
      scrape(0, 0.412, 842, 3523, 0.91, 0.087, 1.62);
      for (let i = 0; i < 21; i++) bubble(random() * 0.27, 718 + 1344 * random(), 0.049);
      mode(0.286, 208, 0.23, 0.032, 0.677, 0.012);
      scrape(0.277, 0.461, 161, 984, 0.76, 0.025, 1.22);
      mode(0.356, 138, 0.15, 0.027, -0.482);
      scrape(0.445, 0.895, 346, 1671, 0.47, 0.089, 0.63);
      break;
    case 'wheel':
      hard(0, 186, 0.85, 1.71); hard(0.012, 286, 0.47);
      mode(0, 63, 1.24, 0.047, 0.083);
      mode(0, 475, 0.44, 0.061); mode(0, 914, 0.284, 0.048);
      break;
    case 'doors':
      hard(0, 196, 0.68, 1.63);
      scrape(0.064, 0.968, 174, 1936, 1.57, 0.193, 1.18);
      mode(0.058, 303, 0.148, 0.25, -0.532, 0.092);
      scrape(0.451, 0.922, 248, 1076, 1.07, 0.104, 0.86);
      hard(0.875, 126, 0.93, 1.78); hard(0.936, 229, 0.49);
      break;
    case 'brake':
      scrape(0, 0.922, 702, 3005, 1.4, 0.091, 0.69);
      scrape(0.212, 1.25, 173, 1361, 1.21, 0.103, 1.08);
      mode(0.021, 1223, 0.139, 0.147, 0.037, 0.044);
      break;
    case 'disc': {
      // Low-speed brake squeal. Pressure between pad and disc fluctuates
      // just enough for the ringing to die out and catch again.
      const tone = 1529 + 173 * random();
      const mode = (decay: number) => {
        let a = 0, b = 0;
        return (frequency: number, pressure: number) => {
          const next = 2 * decay * Math.cos(frequency) * a - decay * decay * b + pressure;
          b = a;
          a = next;
          return a - b;
        };
      };
      const disc = mode(.988), pad = mode(.969);
      let phase = 0, other = 0, contact = 0, wobble = 0, pressure = 0;
      for (let i = 0; i < data.length; i++) {
        const t = i / sr;
        wobble += .027 * (random() - .5 - wobble);
        pressure += .17 * (random() - .5 - pressure);
        const load = .51 - .09 * Math.sin(t * 13.8) + .14 * Math.sin(t * 21.81) + .18 * Math.cos(t * 37.55);
        contact += .021 * (Math.max(0, load + wobble * 10) - contact);
        const bend = 1.061 - .092 * t + .427 * wobble - .094 * Math.exp((t - length) * 11.45);
        const frequency = tau * tone / sr * bend;
        phase += frequency;
        other += tau * 1346 / sr * (1.008 + .015 * Math.sin(t * 17) + .066 * pressure);
        const ring = Math.sin(phase) + .27 * Math.sin(phase * 2) + .32 * Math.sin(phase * 2.7) + .63 * Math.sin(other);
        const rough = .19 * disc(frequency, pressure) + .34 * pad(frequency * 1.77, pressure) + pressure * .87;
        data[i] = (rough + .235 * ring) * contact * Math.min(1, t / .42, (length - t) / .107);
      }
      break;
    }
    case 'pressure':
      hard(.013, 249, .61);
      mode(.033, 113, .39, .155, .13);
      scrape(.046, .637, 157, 3686, 1.44, .053, 1.64);
      scrape(.075, .752, 431, 1622, 1.52, .124, 1.44);
      hard(.446, 334, .29);
      break;
    case 'spray':
      scrape(.017, 2.85, 140, 3206, .69, .237, 1.46);
      for (let i = 0; i < 18; i++) {
        const t = .028 + random() * 2.21;
        const load = Math.sin(t * 1.38);
        scrape(t, t + .284, 97, 1241 + random() * 3547, load, .033 + .072 * random(), 1.47);
      }
      break;
    case 'bell':
      // The soft mallet excites two closely coupled modes. The higher
      // inharmonic partials ring only at the very start of each strike.
      mode(0, 740, .634, .197, 0, .0037);
      mode(.001, 743.71, .311, .142, 0, .0067);
      mode(.001, 1508, .241, .048, .014, .0017);
      mode(.003, 2043, .142, .037);
      mode(.001, 3218, .08, .027);
      mode(.004, 377, .081, .081);
      hard(0, 483, .132);
      break;
    case 'warning':
      mode(0, 944, 0.63, 0.091, 0, 0.012);
      mode(0, 1888, 0.19, 0.086, 0, 0.012);
      break;
    case 'arc':
      for (const t of [0, 0.041, 0.067]) {
        scrape(t, t + 0.071, 371, 9217, 1.41, 0.0006);
        hard(t, 148, 0.62, 1.12);
      }
      mode(0, 92, 0.64, 0.063, 0.24);
      break;
  }
  let maximum = 0;
  for (let i = 0; i < data.length; i++) maximum = Math.max(maximum, Math.abs(data[i]!));
  const gain = peak / Math.max(0.01, maximum);
  for (let i = 0; i < data.length; i++)
    data[i]! *= gain * Math.min(1, (data.length - i - 1) / 257);
  return data;
}

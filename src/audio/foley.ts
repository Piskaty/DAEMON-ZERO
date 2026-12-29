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
  brake: [1.27, 0.188], warning: [0.206, 0.079], arc: [0.284, 0.217],
} as const;
export type Foley = keyof typeof cues;
export const foleyRate = 24000;
const tau = Math.PI * 2;

export function excitation(name: Foley, seed = 0) {
  const [length, peak] = cues[name];
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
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
    case 'purr': {
      // Pressure pulses continue on both halves of a breath. Their
      // harmonics carry the rhythm on speakers with little bass extension.
      let phase = 0, air = 0;
      const pitch = 25.8 + random() * 1.31;
      for (let i = 0; i < data.length; i++) {
        const t = i / sr, lungs = Math.sin(t * 3.49);
        phase += tau / sr * (pitch - .89 * lungs + .36 * Math.sin(t * 7.12));
        air += .14 * (random() - .5 - air);
        const pulse = .29 * Math.sin(phase) + .36 * Math.sin(2 * phase + .34)
          + .36 * Math.sin(3 * phase) + .21 * Math.sin(4 * phase + .43) + .12 * Math.sin(6 * phase);
        const weight = (.27 + .73 * Math.abs(lungs)) * Math.min(1, t / .29, (length - t) / .31);
        data[i] = weight * (pulse + air * (1.72 + .94 * Math.sin(phase)));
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
      hard(at + 0.029, 385, 0.22, 0.7);
      mode(at, glass ? 941 : 1182, 0.374, lift ? 0.021 : 0.073);
      mode(at, glass ? 2125 : 2497, 0.171, 0.043);
      mode(at, glass ? 3289 : 4419, 0.091, 0.053);
      break;
    }
    case 'drip':
      bubble(0, 759 + random() * 1021, 0.91);
      bubble(0.021, 508, 0.324);
      scrape(0, 0.074, 1026, 3700, 0.72, 0.002);
      break;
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

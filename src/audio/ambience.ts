import type { LofiStyleMeta } from './lofiComposer';

export type Ambience = 'room' | LofiStyleMeta['ambience'];
export type Stereo = [Float32Array, Float32Array];

// The tail grows in after the first wall returns. Different parts of the
// spectrum decay independently, as in a furnished living room. Response
// times are set in seconds. The overlapping bands are tuned together
// against the living-room T60s in ETSI TS 103 504, table E.3-1.
export function diffuseTail(data: Float32Array, rate: number, ear: number) {
  let seed = 407 + 3797 * ear;
  const low = 1 - Math.exp(-2 * Math.PI * 156 / rate), body = 1 - Math.exp(-2 * Math.PI * 2277 / rate);
  const decay = (seconds: number) => Math.pow(.001, 1 / (seconds * rate));
  const bass = decay(.626), mid = decay(.425), high = decay(.286);
  let l = 0, l2 = 0, m = 0, m2 = 0, a = 1, b = .655, c = .282, power = 0;
  const start = Math.floor(rate * (.017 + ear * .00081));
  for (let i = start; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    l += (noise - l) * low;
    l2 += (l - l2) * low;
    m += (noise - m) * body;
    m2 += (m - m2) * body;
    const sample = a * l2 + b * (m2 - l2) + c * (noise - m2);
    const value = sample * Math.min(1, (i - start) / (.011 * rate), (data.length - i - 1) / (.024 * rate));
    data[i] = value;
    power += value * value;
    a *= bass;
    b *= mid;
    c *= high;
  }
  const scale = .116 / Math.sqrt(power);
  for (let i = start; i < data.length; i++) data[i]! *= scale;
}

// Render at the device rate. A convolution impulse and its destination
// must agree on sample rate, even when the audio hardware is at 96 kHz.
export function ambience(kind: Ambience, sr: number): Stereo {
  const len = kind === 'room' ? Math.ceil(sr * .54) : sr * 6;
  const stereo: Stereo = [new Float32Array(len), new Float32Array(len)];
  for (let ch = 0; ch < 2; ch++) {
    const data = stereo[ch]!;
    if (kind === 'room') {
      diffuseTail(data, sr, ch);
      continue;
    }
    // Pink noise from three leaky integrators.
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let prev = 0;

    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      const pink = b0 + b1 + b2 + white * 0.015;

      let sample = 0;
      if (kind === 'rain') {
        // Soft rain bed + sparse gentle vinyl crackle pops
        const rainSoft = prev * 0.62 + pink * 0.38;
        prev = rainSoft;
        const pop = Math.random() < 0.00028 ? (Math.random() * 2 - 1) * 0.42 : 0;
        sample = rainSoft * 0.24 + pop;
      } else if (kind === 'tape') {
        // Warm VHS cassette hiss + rare dust ticks
        const hiss = prev * 0.45 + pink * 0.55;
        prev = hiss;
        const tick = Math.random() < 0.00018 ? (Math.random() * 2 - 1) * 0.28 : 0;
        sample = hiss * 0.16 + tick;
      } else {
        // Deep dark server-room / noir harmonic hum + faint static
        const t = i / sr;
        const hum =
          0.09 * Math.sin(2 * Math.PI * 65.41 * t + ch * 0.4) +
          0.05 * Math.sin(2 * Math.PI * 98.0 * t);
        const air = prev * 0.78 + pink * 0.22;
        prev = air;
        sample = hum + air * 0.12;
      }

      // Let the stylus lift briefly at the end of each cycle.
      const fadeSamples = Math.floor(sr * 0.2);
      let env = 1;
      if (i < fadeSamples) env = i / fadeSamples;
      else if (i > len - fadeSamples) env = (len - i) / fadeSamples;
      data[i] = sample * env;
    }
  }
  return stereo;
}

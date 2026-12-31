// Join the last fraction of a continuous recording to the first, before
// any player takes a reference. Both gutters share the same decoded PCM.
type Samples = Pick<AudioBuffer, 'length' | 'sampleRate' | 'numberOfChannels' | 'getChannelData'>;
const joined = new WeakMap<Samples, number>();

export function loopEnd(buffer: Samples) {
  const cached = joined.get(buffer);
  if (cached !== undefined) return cached;
  const fade = Math.min(Math.floor(buffer.length / 5), Math.ceil(buffer.sampleRate * .436));
  const end = buffer.length - fade;
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      data[i] = Math.sqrt(t) * data[i]! + Math.sqrt(1 - t) * data[end + i]!;
    }
  }
  joined.set(buffer, end / buffer.sampleRate);
  return end / buffer.sampleRate;
}

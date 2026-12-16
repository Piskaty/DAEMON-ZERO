// One source of truth for the shader declarations and float offsets. vec3
// members are followed by 16-byte aligned members, never by scalar tails.
const vectors = ['lamp', 'tube', 'mug', 'clearSpot', 'ringPos', 'otherRing', 'elbow', 'lag'] as const;
const quads = ['power', 'weather', 'displayTime', 'headsetPose', 'tubeInk'] as const;
const pairs = ['lens', 'view', 'tubeRect', 'tubeRaster'] as const;
const scalars = [
  'time', 'turn', 'reach', 'grip', 'tip', 'cord', 'fillCup', 'carafe', 'detail', 'stream',
  'brewing', 'calm', 'wetRing', 'missingRing', 'doors', 'late', 'amber', 'beat', 'news', 'recorded',
  'dark', 'focus', 'peek', 'pullIn', 'visitor', 'slide', 'swivel', 'worn', 'drawer', 'cable',
  'slats', 'blanket', 'switched', 'roomLight', 'alert', 'off', 'train', 'railTime', 'bus', 'lease',
  'dawn', 'office', 'fixedSign', 'ringing', 'op', 'wipe', 'night', 'watch', 'bulletin', 'heat',
] as const;

const fields = [...vectors, ...quads, ...pairs, ...scalars];
export const offset = {} as Record<(typeof fields)[number], number>;
let size = 0;
for (const name of vectors) { offset[name] = size; size += 4; }
for (const name of quads) { offset[name] = size; size += 4; }
for (const name of pairs) { offset[name] = size; size += 2; }
for (const name of scalars) offset[name] = size++;
export const jitter = size;
export const frameFloats = size + 2;
export const frameBlock = `
layout(std140) uniform FrameUniforms {
  vec3 ${vectors.join(',')};
  vec4 ${quads.join(',')};
  vec2 ${pairs.join(',')};
  float ${scalars.join(',')};
  vec2 sampleOffset;
};
`;

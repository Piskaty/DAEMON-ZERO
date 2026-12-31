// A shadow mask stores *visible source area*, not brightness. The live shader
// can still switch, dim or recolour every bulb, and evaluates the material and
// the angle of incidence per pixel. Use a plane in metres, with its normal
// axis encoded by the two remaining components and the sign of the depth.
type Axis = 0 | 1 | 2;
export type Receiver = {
  u: Axis; v: Axis; depth: Axis; at: number; sign: number;
  x: number; y: number; width: number; height: number;
};
export const splash: Receiver = {
  u: 2, v: 1, depth: 0, at: -3.977, sign: 1, x: -.825, y: .936, width: 2.025, height: .85,
};
export const worktop: Receiver = {
  u: 2, v: 0, depth: 1, at: .939, sign: 1, x: -.825, y: -4, width: 2.025, height: .78,
};
export const wall: Receiver = {
  u: 0, v: 1, depth: 2, at: 3, sign: -1, x: -4, y: 0, width: 6.37, height: 3.33,
};
export const floor: Receiver = {
  u: 0, v: 2, depth: 1, at: 0, sign: 1, x: -4, y: -3, width: 8, height: 6,
};
export const galleyLights = [-.366, .79] as const;

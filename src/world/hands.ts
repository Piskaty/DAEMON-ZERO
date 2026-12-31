import { Fx, M, type Mesh } from './mesh';
import { loft, sculptHand } from './skin';

export function hand(b: Mesh, pot: boolean) {
  b.fx = pot ? Fx.PourHand : Fx.Hand;
  // The glass pot has a much thicker bail. The heel of the hand
  // shifts out to clear it while the wrist stays seated in the cuff.
  const pad = pot ? .0073 : 0;
  const palm = loft([
    [0.118 + pad, 0.066, -0.016, 0.005, 0.004],
    [0.121 + pad, 0.064, -0.012, 0.03, 0.012],
    [0.123 + pad, 0.062, 0.003, 0.041, 0.018],
    [0.122 + pad, 0.061, 0.022, 0.042, 0.021],
    [0.125 + pad * .9, 0.059, 0.033, 0.041, 0.021],
    [0.128 + pad * .7, 0.058, 0.041, 0.038, 0.022],
    [0.132 + pad * .3, 0.056, 0.052, 0.034, 0.021],
    [0.137, 0.054, 0.062, 0.031, 0.023],
    [0.14, 0.051, 0.081, 0.029, 0.022],
    [0.142, 0.05, 0.094, 0.027, 0.021],
    [0.143, 0.05, 0.101, 0.024, 0.019],
    [0.144, 0.05, 0.107, 0.018, 0.015],
    [0.145, 0.05, 0.11, 0.009, 0.008],
    [0.145, 0.05, 0.111, 0.0001],
  ], 24);
  // Three fingers fit through the pot handle but only two fit the cup.
  // The free fingers brace the lower outside of the loop. Each distal
  // phalanx rolls up the near side of the handle, under the thumb.
  const fingers = [];
  for (let i = 0; i < 4; i++) {
    const y = 0.091 - i * .019;
    const r = [.0099, .0101, .0096, .0085][i]!;
    const through = i < (pot ? 3 : 2);
    const x = (pot ? [.055, .068, .054, .095] : [.0705, .0702, .089, .065])[i]!;
    const h = (pot ? [.085, .067, .05, .016] : [.077, .059, .029, .015])[i]!;
    const rail = (pot ? .028 : .019) + .001 * i;
    const tip = (pot ? [.009, .015, .007, .009] : [.011, .015, .012, .008])[i]!;
    const knuckle = .121 + pad - .0015 * i;
    const fold = .65 * y + .35 * h;
    const back = through ? x + .013 : x + .001;
    fingers.push(loft([
      [knuckle, y, .017, r * .78],
      [knuckle + .004, y, .005, r * 1.08, r * 1.11],
      [knuckle + .003, y, -.004, r * 1.16, r * 1.09],
      [knuckle, y, -.011, r * 1.14, r * 1.05],
      [knuckle - .0025, y, -.0155, r * 1.073],
      [knuckle - .007, y, -.019, r],
      [.049 + .5 * knuckle, .5 * (y + fold), -.0102 - .5 * rail, r * 1.012],
      [.105, fold, -rail, r * 1.04],
      [.100, fold, -rail - .0009, r * 1.03],
      [.095, .55 * y + .45 * h, -rail - .001, r],
      [.0475 + .5 * back, .45 * y + .55 * h, -rail - .00075, r * .955],
      [back, .35 * y + .65 * h, -rail, r * .91],
      [x + (through ? .004 : -.001), h, -rail + .005, r],
      [x, h, -.010, r * .89],
      [x, h, -.002, r * .89, r * .91],
      [x + .001, h + .001, tip * .46, r * .82, r * .884],
      [x + .003, h + .001, tip * .85, r * .67],
      [x + .005, h + .001, tip, r * .42],
      [x + .006, h + .001, tip + .001, .0001],
    ], 16, [-1, 0, .46], i + 2, [13.5, 16.22],
      [0, 1, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 8, 9, 10, 11, 12, 13, 14]));
  }
  // Oppose the curled fingers with the pad of the thumb.
  const z = pot ? .011 : -.0039;
  const thumb = loft([
    [.139, .053, .063, .017],
    [.122, .068, .054, .021],
    [.109, .079, .047, .021],
    [.101, .091, .037 + z * .5, .016],
    [.096, .098, .031 + z * .69, .0156],
    [.093, .101, .026 + z * .81, .0141],
    [.088, .105, .021 + z, .0146],
    [.081, .109, .019 + z, .0133],
    [.075, .11, .018 + z, .012],
    [.07, .11, .017 + z, .009],
    [.067, .109, .016 + z, .005],
    [.066, .109, .016 + z, .0001],
  ], 24, [-.23, .79, .84], 1, [6.45, 9.17]);
  sculptHand(b, palm, thumb, fingers);
  cuff(b, pot ? Fx.PourSleeve : Fx.Sleeve);
}

// Sleeve rings are skinned along a curved wrist-to-elbow centreline in
// every pass. z encodes distance along the forearm, independent of reach.
export function cuff(b: Mesh, group: Fx) {
  b.fx = group;
  b.at([0, 0, 0]);
  // The coffee arm is visible in its entirety when looking into the lap.
  // One continuous sleeve runs over the elbow into the shoulder seam.
  const upper: [number, number][] = group === Fx.Sleeve || group === Fx.PourSleeve || group === Fx.RestCuff ? [
    [.863, .08], [.927, .076], [.969, .079], [1, .081], [1.035, .08], [1.09, .077],
    [1.135, .083], [1.174, .083], [1.257, .078], [1.381, .082], [1.56, .091],
    [1.72, .092], [1.823, .096], [1.848, .098], [1.87, .096], [2, .085],
    [2.068, .069], [2.14, .035], [2.158, 0],
  ] : [[1, .084]];
  const sleeve = (rings: [number, number][], color: number) => {
    // Sample the crests between the longer forearm sections. The soft
    // knit drapes over the arm without a faceted outline when raised.
    const profile: [number, number][] = [];
    for (let i = 0; i < rings.length; ++i) {
      const current = rings[i]!, next = rings[i + 1];
      profile.push(current);
      if (!next || current[0] < .15 || next[0] > .97 || next[0] - current[0] < .035) continue;
      const radius = (9 * (current[1] + next[1]) - rings[i - 1]![1] - rings[i + 2]![1]) / 16;
      profile.push([.5 * (current[0] + next[0]), radius]);
    }
    b.lathe([0, 0, 0], [0, 0, 1], profile, color, M.Cloth, group === Fx.RestCuff ? 16 : 20);
  };
  sleeve(
    [
      [0, 0],
      [0, 0.033],
      [0.012, 0.037],
      [0.035, 0.04],
      [0.096, 0.042],
      [0.132, 0.044],
      [0.14, 0.041],
    ],
    0x262727,
  );
  sleeve(
    [
      [0.046, 0.041],
      [0.052, 0.042],
      [0.063, 0.0415],
      [0.069, 0.041],
    ],
    0x866347,
  );
  sleeve(
    [
      [0.122, 0.039],
      [0.128, 0.053],
      [0.151, 0.056],
      [0.2, 0.06],
      [0.24, 0.056],
      [0.266, 0.057],
      [0.308, 0.067],
      [0.371, 0.07],
      [0.411, 0.063],
      [0.443, 0.062],
      [0.47, 0.07],
      [0.54, 0.074],
      [0.586, 0.07],
      [0.629, 0.064],
      [0.656, 0.074],
      [0.692, 0.077],
      [0.74, 0.071],
      [0.82, 0.074],
      ...upper,
    ],
    0x345551,
  );
  b.fx = Fx.None;
}

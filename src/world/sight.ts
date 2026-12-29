import { bearings, blinds, blockers, bounds, desk, deskAngle, forward, rayScalar, type Pose, type Vec } from './space';
import { cameraBasis } from './visibility';
import { trains } from './state';

const studio = [
  ...blockers,
  bounds(desk(0, 1.144, -.129), [.788, .597, .292], deskAngle),
  bounds(desk(0, 1.15, -.311), [.663, .493, .422], deskAngle),
  bounds(desk(.744, 1.204, -.108), [.456, .565, .111], deskAngle),
  bounds([-.095, .787, -2.691], [.174, .185, .19]),
  bounds([-.26, .68, -2.694], [.373, .211, .2]),
  bounds([.527, .799, -2.711], [.212, .224, .226]),
];

export const paneZ = -3.012;

// A view through the clear part of the window. A clue needs an unbroken
// view below the stack of slats, not a few pixels through a narrow gap.
export function clearPane(eye: Vec, dx: number, dy: number, dz: number, slats: number) {
  if (dz >= -.00001) return false;
  const t = (paneZ - eye[2]) / dz;
  const x = eye[0] + dx * t, y = eye[1] + dy * t;
  if (t <= 0 || Math.abs(x) > 3.955 || y < .65 || y > 2.81) return false;
  const frame = Math.round((x + 4) / 1.6) * 1.6 - 4;
  if (Math.abs(frame - x) < .039 + Math.abs(dx / dz) * .074) return false;
  const blindY = eye[1] + dy * (-3 + blinds.drop - eye[2]) / dz;
  const bottom = blinds.top - (blinds.count - 1) * (blinds.spacing + slats * (blinds.extended - blinds.spacing));
  if (blindY > bottom - .048 * Math.sin(.28 + slats * .93)) return false;
  for (const box of studio) if (rayScalar(eye, dx, dy, dz, box) < t) return false;
  return true;
}

export function throughGlass(p: Pose, slats: number) {
  const [dx, dy, dz] = forward(p);
  if (!clearPane(p.eye, dx, dy, dz, slats)) return;
  const t = (paneZ - p.eye[2]) / dz;
  return [p.eye[0] + dx * t, p.eye[1] + dy * t, paneZ] as Vec;
}

export function focalLength(fov: number, aspect: number, focus = 0, swivel = 0, pullIn = 0) {
  const framing = 1 - swivel * (1 - focus) * Math.max(0, 1 - aspect);
  return framing / Math.tan(((fov - 6 * focus - 5 * pullIn) * Math.PI) / 360);
}

export class StationObservation {
  private sign = 0;
  private train = 0;
  private look: Vec = [0, 0, 0];
  private right: Vec = [0, 0, 0];
  private up: Vec = [0, 0, 0];

  reset() {
    this.sign = this.train = 0;
  }
  get ready() {
    return this.sign >= .23 && this.train >= .23;
  }
  // The phone's narrow crop often shows these in sequence. Allow either
  // order, but don't credit a single accidental frame during a turn.
  observe(p: Pose, focal: number, aspect: number, slats: number, rail: number, dt: number) {
    if (this.ready || dt <= 0 || slats >= .986) return;
    const { look, right, up } = this;
    cameraBasis(p, look, right, up);
    const visible = (x: number, y: number, z: number) => {
      const dx = x - p.eye[0], dy = y - p.eye[1], dz = z - p.eye[2];
      const depth = dx * look[0] + dy * look[1] + dz * look[2];
      if (depth <= 0 || Math.abs(dx * right[0] + dz * right[2]) * focal > depth * aspect * .969 ||
          Math.abs(dx * up[0] + dy * up[1] + dz * up[2]) * focal > depth * .959) return false;
      return clearPane(p.eye, dx, dy, dz, slats);
    };
    if (this.sign < .23) {
      const [x, y, z] = bearings[1]!.point;
      const seen = Number(visible(x - 1.28, y, z)) + Number(visible(x, y, z)) + Number(visible(x + 1.28, y, z));
      if (seen >= 2) this.sign += dt;
    }
    const offset = trains(rail);
    if (this.train < .23 && Math.abs(offset) < 24) {
      for (let car = -1.5; car <= 1.5; car++) {
        const center = offset + car * 7.96;
        if (visible(center - 2, -.68, -10.22) || visible(center + 2, -.68, -10.22) ||
            visible(center, -.61, -10.22)) {
          this.train += dt;
          break;
        }
      }
    }
  }
}

import { add, blockers, bounds, chair, clamp, collide, lerp, mix, range, rayScalar, rotate, tween, type Pose, type Vec } from './space';

// Walk the same furniture silhouettes as the player. A corner is slightly
// farther from the obstacle than the body, leaving room to round the bend.
// Build only when a shortcut is invoked, never in the render loop.
const span = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[2] - b[2]);
function route(a: Vec, b: Vec) {
  const walls = blockers.map(({ center: [x, , z], size: [w, , d], angle }) =>
    bounds([x, 0, z], [w + 0.31, 2, d + 0.31], angle));
  const visible = (p: Vec, q: Vec) => {
    for (const wall of walls)
      if (rayScalar(p, q[0] - p[0], 0, q[2] - p[2], wall) < 1) return false;
    return true;
  };
  const start = collide([a[0], 0, a[2]]);
  const end = collide([b[0], 0, b[2]]);
  const points = [start, end];
  if (!visible(start, end)) {
    for (const wall of walls) {
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        const corner = add(wall.center, rotate(
          [(wall.size[0] / 2 + 0.061) * x, 0, (wall.size[2] / 2 + 0.061) * z], wall.angle));
        if (corner[0] > -3.78 && corner[0] < 3.78 && corner[2] > -2.67 && corner[2] < 2.75
          && visible(corner, corner)) points.push(corner);
      }
    }
  }
  const cost = new Float64Array(points.length).fill(Infinity);
  const parent = new Int16Array(points.length);
  const visited = new Uint8Array(points.length);
  cost[0] = 0;
  for (;;) {
    let best = Infinity, at = -1;
    for (let i = 0; i < points.length; i++) {
      if (visited[i] || cost[i]! >= best) continue;
      best = cost[i]!;
      at = i;
    }
    if (at === -1 || at === 1) break;
    visited[at] = 1;
    for (let i = 1; i < points.length; i++) {
      if (visited[i]) continue;
      const length = best + span(points[at]!, points[i]!);
      if (length >= cost[i]! || !visible(points[at]!, points[i]!)) continue;
      cost[i] = length;
      parent[i] = at;
    }
  }
  const path: Vec[] = [b];
  // The head may start or end inside a bed or above a bench.
  if (span(b, end) > 0.012) path.unshift(end);
  for (let i = parent[1]!; i; i = parent[i]!) path.unshift(points[i]!);
  if (span(a, start) > 0.012) path.unshift(start);
  path.unshift(a);
  return path;
}

export class WalkRoute {
  private path: Vec[];
  private distances = [0];
  length = 0;
  duration: number;
  steps: number;

  constructor(from: Pose, to: Pose) {
    this.path = route(from.eye, to.eye);
    for (let i = 1; i < this.path.length; i++) {
      this.length += span(this.path[i - 1]!, this.path[i]!);
      this.distances.push(this.length);
    }
    const yaw = from.yaw - to.yaw;
    const arc = Math.abs(Math.atan2(Math.sin(yaw), Math.cos(yaw)));
    this.duration = Math.max(0.48, this.length / 1.94, arc * 0.48);
    this.steps = Math.floor((this.length + 0.18) / 0.76);
  }

  // Map elapsed seconds to the existing reversible chair and headset track.
  // Repeat visits may skip some of the settle, never the walk across the room.
  advance(t: number, dt: number, repeat: boolean) {
    const speed = repeat ? 1.44 : 1;
    if (t >= 0.48 || dt <= 0) return t + dt * speed;
    const left = this.duration * (1 - t / 0.48);
    return dt < left ? t + 0.48 * dt / this.duration : 0.48 + (dt - left) * speed;
  }

  contacts(progress: number) {
    return Math.floor(this.gait(progress));
  }

  gait(progress: number) {
    return this.steps * this.travel(progress) + .75;
  }

  // A smoothstep alone sprints through the middle of a long traverse.
  // Spend more time at an even cadence while keeping zero endpoint speed.
  private travel(progress: number) {
    return progress + .46 * progress * (1 - progress) * (1 - 2 * progress);
  }

  private point(distance: number): Vec {
    let i = 1;
    while (i < this.path.length - 1 && distance > this.distances[i]!) i++;
    const begin = this.distances[i - 1]!;
    return lerp(this.path[i - 1]!, this.path[i]!, clamp((distance - begin) / (this.distances[i]! - begin || 1)));
  }

  place(pose: Pose, progress: number) {
    if (progress === 0 || progress === 1 || this.length < 0.01) return;
    progress = this.travel(progress);
    const distance = this.length * progress;
    // Sample symmetrically in arc length for continuous steering through
    // corners without slowing down on each waypoint.
    const window = Math.min(0.153, distance, this.length - distance);
    const p = this.point(distance);
    const midpoint = lerp(this.point(distance - window), this.point(distance + window), 0.5);
    const step = (this.steps * progress - 0.25) * Math.PI;
    const scale = range(this.length, 0.3, 0.88) * Math.sin(Math.PI * progress);
    const lateral = -0.013 * scale * Math.sin(step);
    pose.eye[0] = (p[0] + midpoint[0]) * 0.5 + lateral * Math.cos(pose.yaw);
    pose.eye[2] = (p[2] + midpoint[2]) * 0.5 + lateral * Math.sin(pose.yaw);
    pose.eye[1] += scale * (0.017 - 0.013 * Math.cos(2 * step));
  }
}

// Keep the return point distinct from the beginning of each move. Leaving
// early, or looking around while at rest, must start from the current gaze.
export class RestTransition {
  route: WalkRoute;
  elapsed = 0;
  duration: number;
  progress = 0;
  chairTime: number;
  private readonly departure: Pose;
  private readonly stand: number;
  constructor(private from: Pose, private to: Pose, public rising: boolean, seatTime = 0) {
    // The seat lies inside the navigation obstacle. Unload the cushion,
    // pivot past the left armrest, then start the route at standing height.
    this.departure = seatTime ? chair() : from;
    this.chairTime = seatTime;
    this.stand = seatTime / 1.48;
    this.route = new WalkRoute(this.departure, to);
    this.duration = this.stand + (seatTime && this.route.length < .02 ? 0 :
      Math.max(this.route.duration, rising ? 0.62 : 0.76));
  }

  advance(dt: number, reduced: boolean) {
    this.elapsed += dt;
    this.chairTime = reduced ? 0 : Math.max(0, (this.stand - this.elapsed) * 1.48);
    if (this.chairTime) {
      const t = this.elapsed / this.stand;
      const pose = tween(this.from, this.departure, range(t, 0, .88));
      const brace = Math.sin(Math.PI * range(t, 0, .626)) * Math.min(1, this.stand / .76);
      pose.eye[0] -= .067 * brace;
      pose.eye[1] -= .038 * brace;
      pose.eye[2] -= .073 * brace;
      pose.pitch -= .056 * brace;
      return pose;
    }
    this.progress = reduced || this.elapsed >= this.duration ? 1 : range(this.elapsed, this.stand, this.duration);
    if (this.progress >= 1) return this.to;
    const pose = tween(this.departure, this.to, this.progress);
    const late = 0.67 * range(this.route.length, 0.65, 2.4);
    const shift = this.rising ? range(this.progress, 0, 1 - late) : range(this.progress, late, 1);
    pose.eye[1] = mix(this.departure.eye[1], this.to.eye[1], shift) - 0.027 * Math.sin(Math.PI * shift);
    pose.pitch -= 0.048 * Math.sin(Math.PI * shift);
    this.route.place(pose, this.progress);
    return pose;
  }
}

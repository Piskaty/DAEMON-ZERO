import { offset } from './frameUniforms';
import { clamp } from './space';

// First bending mode of the whisker fans. The anchor follows the skull,
// while air drag acts on the moving tip. Over one linear span of anchor
// motion, solve the damped response directly, including the change of
// anchor velocity at the beginning of the span. Frequencies are tuned to
// the visible movement of this rig, not a resonance measurement.
export class WhiskerMotion {
  private last = -Infinity;
  private anchor = new Float64Array(4);
  private displacement = new Float64Array(4);
  private velocity = new Float64Array(4);

  reset() {
    this.last = -Infinity;
  }

  write(data: Float32Array, time: number, yaw: number, pitch: number, roll: number, spread: number) {
    const dt = time - this.last;
    this.last = time;
    const at = offset.catWhisker;
    const reset = dt < 0 || dt > .18;
    const decay = 23, frequency = 33;
    const omega2 = decay * decay + frequency * frequency;
    const dtSafe = reset ? 0 : dt;
    const envelope = Math.exp(-decay * dtSafe);
    const c = envelope * Math.cos(frequency * dtSafe);
    const s = envelope * Math.sin(frequency * dtSafe) / frequency;
    for (let k = 0; k < 4; k++) {
      const current = k === 0 ? yaw : k === 1 ? pitch : k === 2 ? roll : spread;
      const travel = current - this.anchor[k]!;
      if (reset || Math.abs(travel) > .67) {
        this.anchor[k] = current;
        this.displacement[k] = this.velocity[k] = 0;
      } else if (dt > 1e-6) {
        const speed = travel / dt;
        const drag = -17 * speed / omega2;
        const local = this.velocity[k]! - speed;
        const previous = this.displacement[k]! - drag;
        this.displacement[k] = previous * (c + decay * s) + local * s + drag;
        this.velocity[k] = speed + local * (c - decay * s) - omega2 * previous * s;
        this.anchor[k] = current;
      }
      const limit = k === 3 ? .23 : .116;
      data[at + k] = clamp(this.displacement[k]!, -limit, limit);
    }
  }
}

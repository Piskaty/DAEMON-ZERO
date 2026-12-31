import { clamp, fan, fanAngle, type Vec } from './space';
import { bladeCount, fanRPM } from './ventilator';

const switchAt: Vec = [-1.17, .617, -2.62];
const bladeRate = fanRPM * bladeCount / 60;
const axisX = -Math.sin(fanAngle), axisZ = Math.cos(fanAngle);

type Motor = {
  air: AudioBufferSourceNode; wind: GainNode; vent: BiquadFilterNode;
  rotor: OscillatorNode; bearing: GainNode; mains: OscillatorNode; coil: GainNode;
  output: GainNode; detach: () => void;
};

// Evaluate the visible fan's speed and angle. The coil cuts out as
// soon as power fails. The blade noise follows the coasting shaft.
export function fanResponse(on: boolean, mains: number, speed: number, angle: number, eye: Vec) {
  const dx = eye[0] - fan[0], dy = eye[1] - fan[1], dz = eye[2] - fan[2];
  const distance = Math.hypot(dx, dy, dz);
  const forward = clamp((dx * axisX + dz * axisZ) / Math.max(.1, distance));
  return {
    hz: bladeRate * speed,
    phase: angle,
    wind: .147 * speed ** 2.25 * (.72 + .28 * forward),
    tint: 416 + speed * (882 + 517 * forward),
    bearing: .0196 * speed ** 2.22,
    coil: on ? mains * (.0081 + .005 * (1 - speed)) : 0,
    gain: 1.16 / (1 + distance * .717),
  };
}

// Four slightly unequal blades. The strongest harmonics are 4, 8 and
// 12 times shaft speed. At 1090 rpm even the first pressure pulse is
// 72.7 Hz, so amplitude modulation at display rate would alias.
export function bladeHarmonics(angle: number) {
  const shape = [0, .117, .057, .061, .642, .133, .052, .043, .431, .083, .047, .058, .143, .024, 0, 0, .129];
  const real = new Float32Array(shape.length), imag = new Float32Array(shape.length);
  for (let i = 1; i < shape.length; i++) {
    real[i] = shape[i]! * Math.cos(i * angle);
    imag[i] = shape[i]! * Math.sin(i * angle);
  }
  return { real, imag };
}

export class VentilatorSound {
  private voice?: Motor;
  private switched?: boolean;
  private last = -1;
  constructor(
    private ctx: AudioContext,
    private attach: (node: AudioNode, at: Vec) => () => void,
    private click: (at: Vec, on: boolean) => void,
  ) {}

  private start(noise: AudioBuffer, hz: number, angle: number): Motor {
    const ctx = this.ctx;
    const output = ctx.createGain(), air = ctx.createBufferSource(), vent = ctx.createBiquadFilter();
    const wind = ctx.createGain(), bearing = ctx.createGain(), coil = ctx.createGain();
    air.buffer = noise;
    air.loop = true;
    vent.Q.value = -2.1;
    wind.gain.value = bearing.gain.value = coil.gain.value = 0;
    const pressure = ctx.createGain(), pulse = ctx.createGain();
    pulse.gain.value = .281;
    air.connect(vent).connect(pressure).connect(wind).connect(output);
    const tone = (hz: number, gain: GainNode, real: Float32Array<ArrayBuffer>, imag: Float32Array<ArrayBuffer>) => {
      const source = ctx.createOscillator();
      source.frequency.value = hz;
      source.setPeriodicWave(ctx.createPeriodicWave(real, imag));
      source.connect(gain).connect(output);
      source.start();
      return source;
    };
    const mains = tone(60, coil, new Float32Array(7), new Float32Array([0, .32, .91, .21, .29, .046, .08]));
    const { real, imag } = bladeHarmonics(angle);
    const rotor = tone(hz / bladeCount, bearing, real, imag);
    rotor.connect(pulse).connect(pressure.gain);
    const detach = this.attach(output, fan);
    air.start(ctx.currentTime, .71);
    return { air, wind, vent, bearing, rotor, coil, mains, output, detach };
  }

  update(on: boolean, mains: number, speed: number, angle: number, eye: Vec, noise: AudioBuffer | undefined, muted: boolean) {
    const now = this.ctx.currentTime;
    const switched = this.switched !== undefined && this.switched !== on;
    this.switched = on;
    if (switched && !muted) this.click(switchAt, on);
    if (!noise) return;
    if (muted || (speed < .012 && !(on && mains))) { this.stop(); return; }
    if (this.voice && !switched && now - this.last < .014) return;
    this.last = now;
    const state = fanResponse(on, mains, speed, angle, eye);
    const motor = this.voice ??= this.start(noise, state.hz, state.phase);
    motor.output.gain.setTargetAtTime(state.gain, now, .059);
    motor.wind.gain.setTargetAtTime(state.wind, now, .009);
    motor.vent.frequency.setTargetAtTime(state.tint, now, .042);
    motor.bearing.gain.setTargetAtTime(state.bearing, now, .023);
    motor.rotor.frequency.setTargetAtTime(state.hz / bladeCount, now, .013);
    motor.coil.gain.setTargetAtTime(state.coil, now, .017);
  }

  private stop() {
    if (!this.voice) return;
    const { output, air, rotor, mains, detach } = this.voice;
    this.voice = undefined;
    const now = this.ctx.currentTime;
    output.gain.setTargetAtTime(0, now, .009);
    air.onended = () => { output.disconnect(); detach(); };
    air.stop(now + .065);
    rotor.stop(now + .065);
    mains.stop(now + .065);
  }

  reset() {
    this.switched = undefined;
    this.stop();
  }
}

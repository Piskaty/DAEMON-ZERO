import { clamp, range, type Vec } from './space';
import { loopEnd } from '../audio/seam';

export type SlideCue = 'load' | 'unload';
type Mechanism = 'toggle' | 'iris' | SlideCue;
type Voice = {
  source: AudioBufferSourceNode; motor: GainNode; hum: OscillatorNode; mains: GainNode;
  output: GainNode; band: BiquadFilterNode; detach: () => void;
};

// Keep rotor momentum through a quick shutdown and restart. The lamp
// closes much sooner than the cooling fan can stop coasting.
export class ProjectorDrive {
  private start = 0;
  private initial = 0;
  private running?: boolean;
  private nextIris = Infinity;
  rpm = 0;
  switch = false;
  iris = false;
  mains = 0;

  advance(now: number, running: boolean, slide?: SlideCue) {
    this.switch = this.iris = false;
    if (this.running === undefined) {
      this.running = running;
      this.initial = this.rpm = this.mains = Number(running);
      this.start = now - 2;
    } else if (this.running !== running) {
      this.switch = true;
      this.initial = this.rpm;
      this.running = running;
      this.start = now;
      this.nextIris = now + (running ? .381 : .042);
    }
    // Indexing stock closes the shutter briefly, even with the drive
    // already up to speed. A rapid interruption cancels that opening.
    if (slide && running && !this.switch) this.nextIris = now + .387;
    const age = now - this.start;
    const spin = running ? range(age, .103, .71) : range(age, 0, 1.24);
    this.rpm = this.initial + (Number(running) - this.initial) * spin;
    this.mains = running ? range(age, .065, .097) * (1 + .68 * (1 - range(age, .12, .43))) : 0;
    if (now >= this.nextIris) {
      this.iris = true;
      this.nextIris = Infinity;
    }
  }
}

export class ProjectorSound {
  private drive = new ProjectorDrive();
  private voice?: Voice;
  private point: Vec = [0, 0, 0];
  private last = -1;
  constructor(
    private ctx: AudioContext,
    private attach: (node: AudioNode, at: Vec) => () => void,
    private click: (cue: Mechanism, point: Vec, delay: number, pitch: number, gain: number) => void,
  ) {}

  private start(buffer: AudioBuffer, motorSample: boolean) {
    const ctx = this.ctx, output = ctx.createGain();
    const source = ctx.createBufferSource(), low = ctx.createBiquadFilter(), motor = ctx.createGain();
    if (motorSample) source.loopEnd = loopEnd(buffer);
    source.buffer = buffer;
    source.loop = true;
    low.frequency.value = motorSample ? 6350 : 561;
    low.Q.value = -2;
    motor.gain.value = 0;
    // The thin cover rings around the second bearing harmonic. The
    // recording carries this partial near 416 Hz at full speed.
    const band = ctx.createBiquadFilter();
    band.type = 'peaking';
    band.frequency.value = 416;
    band.Q.value = 4;
    source.connect(low).connect(band).connect(motor).connect(output);
    const hum = ctx.createOscillator(), mains = ctx.createGain();
    hum.frequency.value = 60;
    hum.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(7),
      new Float32Array([0, .45, .8, .14, .21, .033, .06])));
    mains.gain.value = 0;
    hum.connect(mains).connect(output);
    const detach = this.attach(output, this.point);
    source.start();
    hum.start();
    return { source, motor, hum, mains, output, detach, band };
  }

  update(at: Vec, running: boolean, slide: SlideCue | undefined, fan: AudioBuffer | undefined,
         noise: AudioBuffer | undefined, eye: Vec, muted: boolean, time: number) {
    const now = this.ctx.currentTime;
    this.point[0] = at[0];
    this.point[1] = at[1];
    this.point[2] = at[2];
    const drive = this.drive;
    drive.advance(time, running, slide);
    if (muted) { this.dispose(); return; }
    if (drive.switch) this.click('toggle', this.point, 0, running ? 1 : .9, .88);
    if (drive.iris) this.click('iris', this.point, 0, running ? 1 : .79, .93);
    if (slide) this.click(slide, this.point, 0, 1, slide === 'load' ? 1.1 : 1.22);
    if (!noise) return;
    if (!drive.rpm && !running) { this.dispose(); return; }
    if (fan && this.voice?.source.buffer === noise) this.dispose();
    if (now - this.last < .029 && this.voice && !drive.switch) return;
    this.last = now;
    const { source, motor, output, mains, band } = this.voice ??= this.start(fan ?? noise, !!fan);
    const proximity = Math.hypot(eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]);
    // The thin case radiates more efficiently into the space just around
    // the housing. The room path supplies the ordinary distance loss.
    const bearing = 1 + .018 * Math.sin(now * 3.73) + .008 * Math.cos(now * 5.67);
    output.gain.setTargetAtTime(1.38 / (1 + .652 * proximity), now, .05);
    mains.gain.setTargetAtTime(.016 * drive.mains, now, .018);
    motor.gain.setTargetAtTime((source.buffer === noise ? .17 : .388) * drive.rpm ** 1.29, now, .026);
    const rate = clamp(drive.rpm, .186, 1) * bearing;
    source.playbackRate.setTargetAtTime(rate, now, .024);
    band.frequency.setTargetAtTime(416 * rate, now, .024);
    band.gain.setTargetAtTime((source.buffer === noise ? 2 : 10.1) + 12.41 * (1 - drive.rpm), now, .031);
  }

  dispose() {
    if (!this.voice) return;
    const { source, hum, output, detach } = this.voice;
    this.voice = undefined;
    const now = this.ctx.currentTime;
    output.gain.setTargetAtTime(0, now, .009);
    source.onended = () => { output.disconnect(); detach(); };
    source.stop(now + .065);
    hum.stop(now + .065);
  }

  reset() {
    this.drive = new ProjectorDrive();
    this.dispose();
  }
}

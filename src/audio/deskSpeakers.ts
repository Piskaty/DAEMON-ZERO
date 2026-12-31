type Cabinet = {
  cutoff: number;
  returnPan: number;
  returnGain: number;
  returnDelay: number;
};

export type DeckSpace = {
  pan: number;
  gain: number;
  room: number;
  speakers: [Cabinet, Cabinet];
};

// Keep the low end in both ears. An ordinary stereo panner adds one
// channel of the score to the other at the sides, pushing the bass of
// every instrument into a single ear when the player faces the window.
export class DeskSpeakers {
  private ears: {
    delay: DelayNode; shelf: BiquadFilterNode; gain: GainNode;
    echo: DelayNode; wall: GainNode; pan: StereoPannerNode; side: number;
  }[] = [];

  constructor(private ctx: AudioContext, input: AudioNode) {
    const stereo = ctx.createGain(), split = ctx.createChannelSplitter(2), output = ctx.createChannelMerger(2);
    // Chords and drums alone can be mono while the stereo tape bed loads.
    stereo.channelCountMode = 'explicit';
    stereo.channelCount = 2;
    input.connect(stereo).connect(split);
    output.connect(ctx.destination);
    for (let ear = 0; ear < 2; ear++) {
      const delay = ctx.createDelay(.002), shelf = ctx.createBiquadFilter(), gain = ctx.createGain();
      shelf.type = 'highshelf';
      shelf.frequency.value = 980;
      split.connect(delay, ear).connect(shelf).connect(gain).connect(output, 0, ear);

      // Each physical cabinet also reaches the listener via its side
      // wall. Roll off the low end of the return to avoid deep nulls.
      const echo = ctx.createDelay(.06), filter = ctx.createBiquadFilter(), wall = ctx.createGain();
      const bass = ctx.createBiquadFilter(), pan = ctx.createStereoPanner();
      bass.type = 'highpass';
      bass.frequency.value = 124;
      bass.Q.value = -2.5;
      filter.frequency.value = 3400;
      filter.Q.value = -2.35;
      wall.gain.value = 0;
      split.connect(echo, ear).connect(bass).connect(filter).connect(wall).connect(pan).connect(ctx.destination);
      this.ears.push({ delay, shelf, gain, echo, wall, pan, side: ear ? 1 : -1 });
    }
  }

  place(space?: DeckSpace) {
    const now = this.ctx.currentTime;
    const room = space?.room ?? 0;
    for (let i = 0; i < this.ears.length; i++) {
      const ear = this.ears[i]!;
      const cabinet = space?.speakers[i];
      const near = ear.side * (space?.pan ?? 0);
      ear.gain.gain.setTargetAtTime(Math.sqrt(1 + .16 * near), now, .057);
      ear.delay.delayTime.setTargetAtTime(Math.max(0, -near * .00058), now, .052);
      const loss = cabinet ? 1 - Math.min(1, cabinet.cutoff / 5900) : 0;
      ear.shelf.gain.setTargetAtTime(near * (near < 0 ? 6.7 : 1.24) - loss * room * 4.1, now, .069);
      ear.wall.gain.setTargetAtTime(cabinet ? room * cabinet.returnGain : 0, now, .081);
      if (cabinet) {
        ear.echo.delayTime.setTargetAtTime(cabinet.returnDelay, now, .1);
        ear.pan.pan.setTargetAtTime(cabinet.returnPan, now, .053);
      }
    }
  }
}

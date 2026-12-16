import type { NightShift } from '../game/night';
import { type Flat, trains } from './state';

// The font is rasterized once. Each of the six readouts occupies three
// uvec4s (48 ASCII characters), followed by up to 25 monitor samples.
export function scopeFont() {
  const page = document.createElement('canvas');
  page.width = 16 * 24;
  page.height = 6 * 40;
  const c = page.getContext('2d')!;
  c.font = 'bold 31px monospace';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (let i = 0; i < 96; i++) c.fillText(String.fromCharCode(i + 32), (i % 16) * 24 + 12, (i >> 4) * 40 + 20);
  return page;
}

export class ScopeSignal {
  readonly labels = new Uint32Array(72);
  readonly widths = new Float32Array(6);
  readonly history = new Float32Array(25);
  private rows = new Array<string>(6);
  private previous = new Float32Array(4).fill(NaN);
  private changed = false;
  count = 0;
  phase = 0;
  gain = 0;
  alert = false;

  private line(row: number, text: string) {
    if (this.rows[row] === text) return;
    this.rows[row] = text;
    this.changed = true;
    const start = row * 12;
    this.labels.fill(0, start, start + 12);
    this.widths[row] = Math.min(48, text.length);
    for (let i = 0; i < this.widths[row]!; i++) {
      const code = text.charCodeAt(i);
      const slot = start + (i >> 2);
      this.labels[slot] = this.labels[slot]! | ((code >= 32 && code < 127 ? code - 32 : 31) << (8 * (i & 3)));
    }
  }

  update(n: NightShift, s: Flat, since: number, levels: number[], time = s.time, rail = s.rail) {
    const name = s.rule || n.data.monitors[0] || '';
    const sample = n.samples.get(name);
    const { trace, maxTraceSeen } = n.game.defense;
    const idle = !sample && trace === 0 && maxTraceSeen === 0;
    const phase = idle && !n.game.crtSettings.reducedMotion ? time * 3 : 0;
    const gain = idle ? levels[0]! * (0.25 + 0.75 * Math.exp(-Math.abs(trains(rail)) * 0.075)) : 0;
    const count = idle ? 0 : sample ? sample.history.length : 2;
    this.changed = this.phase !== phase || this.gain !== gain || this.count !== count || this.alert !== !!sample?.alert;
    this.phase = phase;
    this.gain = gain;
    this.count = count;
    this.alert = !!sample?.alert;
    for (let i = 0; i < count; i++) {
      const value = Math.fround(sample ? sample.history[i]! : i ? maxTraceSeen : trace);
      if (value !== this.history[i]) this.changed = true;
      this.history[i] = value;
    }
    for (let i = 0; i < 4; i++) {
      const level = Math.fround(levels[i]!);
      if (this.previous[i] !== level) this.changed = true;
      this.previous[i] = level;
    }
    this.line(0, n.route.toUpperCase() + '   /   ' + n.clockLabel);
    this.line(1, n.target);
    this.line(2, idle ? 'EAST / AC' : '');
    this.line(3, sample ? name + '   ' + sample.value : 'TRACE    ' + Math.round(trace) + '%');
    this.line(4, n.game.packetBus.totalTicks + '  PACKETS');
    const ghost = (n.op === 16 && n.game.missionCompleted) || (n.op === 17 && !n.game.missionCompleted);
    this.line(5, ghost
      ? 'I CAN FINISH THIS WITHOUT YOU_'.slice(0, 1 + Math.floor((n.op === 16 ? since : n.seconds) * 3))
      : 'UPS   /   ' + (levels[3] ? 'AC' : 'BATTERY'));
    return this.changed;
  }
}

export const scopeFragment = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D glyphs;
uniform uvec4 labels[18];
uniform float widths[6], history[25];
uniform vec4 levels, signalData;
in vec2 uv;
out vec4 frag;

float textAt(vec2 p, int row, float size){
  vec2 q=p/vec2(min(size*.61,278./max(1.,widths[row])),size);
  if(q.x<0. || q.x>=widths[row] || abs(q.y)>.5)return 0.;
  int i=int(q.x);
  uint bits=labels[row*3+(i>>4)][(i>>2)&3];
  int code=int((bits>>uint((i&3)*8))&255u);
  vec2 glyph=vec2(code%16,code/16)+vec2(fract(q.x),q.y+.5);
  return textureLod(glyphs,glyph/vec2(16.,6.),.54).a;
}

float wave(float x){
  float t=signalData.x;
  float d=(x-159.)*.11;
  float hum=2.8*sin(d*5.2+t)+1.7*sin(d*9.6-t);
  return 171.-signalData.y*(64.*sin(d*3.4+t)*exp(-abs(d)*.63)+hum);
}
float traceDistance(vec2 p){
  int count=int(signalData.z);
  float stepX=count==0?2.:274./float(max(1,count-1));
  float x=clamp(p.x-22.,0.,273.99);
  int i=int(x/stepX);
  vec2 a=vec2(22.+float(i)*stepX,0.),b=a+vec2(stepX,0.);
  if(count==0){
    a.y=wave(a.x);b.y=wave(b.x);
  }else{
    a.y=247.-min(133.,history[min(i,count-1)]*1.3);
    b.y=247.-min(133.,history[min(i+1,count-1)]*1.3);
  }
  vec2 ab=b-a;
  return length(p-a-ab*clamp(dot(p-a,ab)/dot(ab,ab),0.,1.));
}
void main(){
  vec2 p=uv*vec2(320.,400.);
  vec3 ink=mix(vec3(.43,1.,.79),vec3(1.,.49,.18),signalData.w);
  vec3 c=vec3(.014,.064,.071);
  if(p.y<102.){
    c+=ink*(textAt(p-vec2(20.,34.),0,23.)+textAt(p-vec2(21.,66.),1,17.)+textAt(p-vec2(224.,89.),2,14.));
  }else if(p.y<254. && p.x>=19. && p.x<301.){
    vec2 grid=abs(mod(p-vec2(20.,103.)+vec2(10.,8.),vec2(20.,16.))-vec2(10.,8.));
    c+=ink*.115*(1.-smoothstep(.15,1.,min(grid.x,grid.y)))*step(p.y,248.);
    float d=traceDistance(p);
    c+=ink*(1.-smoothstep(.7,1.9,d)+.47*exp(-d*.34));
  }else if(p.y>=322. && p.y<330. && p.x>=22. && p.x<306.){
    int bank=int((p.x-22.)/71.);
    float k=mod(p.x-22.,71.)/6.6;
    if(k<10. && fract(k)<.64)c+=mix(ink*.1,ink*.86,step(floor(k)+.5,10.*levels[bank]));
  }else{
    c+=ink*(textAt(p-vec2(21.,272.),3,18.)+textAt(p-vec2(21.,302.),4,18.));
    c+=vec3(1.,.62,.26)*textAt(p-vec2(21.,359.),5,19.);
  }
  frag=vec4(c*(1.-.6*dot(uv-.5,uv-.5)),1.);
}`;

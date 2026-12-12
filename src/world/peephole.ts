import { clamp, range, tween, type Pose } from './space';

// Stop in front of the metal surround before the eyepiece occludes the view.
export const doorView: Pose = { eye: [2.814, 1.527, 2.733], yaw: Math.PI, pitch: 0 };
export const behindLens = 0.62;
export class Peephole {
  progress = 0;
  leaving = false;
  private pan = 0;
  private tilt = 0;
  constructor(readonly from: Pose) {}
  look(x: number, y: number) {
    this.pan = clamp(this.pan + x, -0.23, 0.23);
    this.tilt = clamp(this.tilt + y, -0.21, 0.17);
  }
  advance(dt: number, reduced: boolean): Pose {
    this.progress = clamp(this.progress + (this.leaving ? -1 : 1) * (reduced ? 1 : dt / 0.78));
    if (!this.progress) return this.from;
    if (this.progress < behindLens) return tween(this.from, doorView, range(this.progress, 0, 0.59));
    return { eye: [this.pan * 0.08, 1.527 + this.tilt * 0.07, 0], yaw: this.pan, pitch: -0.087 + this.tilt };
  }
}

// A different lighting environment through the glass. The two fittings at
// opposite ends of the landing burn at different temperatures.
export const stairLight = `
vec3 corridor(vec3 base,vec3 n,vec3 v){
  float hum=1.-.058*sin(time*47.)*(1.-calm);
  vec3 cool=vec3(.39,.92,.89)*hum*(.31+.69*power.w);
  vec3 exitLamp=vec3(1.,.092,.016);
  vec3 d=vec3(clamp(P.x,-.68,.92),2.69,-1.42)-P;
  vec3 side=vec3(3.71,2.67,-1.46)-P;
  float red=exp(-.51*length(side));
  float fall=1./(.31+dot(d,d));
  vec3 light=cool*fall+exitLamp*red;
  if(mat==5)return C*C*(P.x>3.?5.:3.5)*hum;
  if(mat==11)return base*3.1;
  vec2 st=abs(n.y)>.6?P.xz:P.xy;
  vec4 wear=texture(materials,vec3(st*.83,mat==3?3.:mat==19?0.:2.));
  float damp=noise(st*vec2(4.,.62));
  float dirt=wear.b+damp*.32+noise(st*26.)*.22;
  float cavity=1.;
  if(mat==19){
    base*=.43+.75*dirt;
    base*=.47+.53*smoothstep(.0,.68,P.y-damp*.37);
    base*=1.-.42*smoothstep(.66,.93,noise(vec2(P.x*5.,P.y*.36)))*noise(st*38.);
  }
  if(mat==13){
    vec2 grid=st*2.7;
    vec2 grout=smoothstep(vec2(.478),vec2(.495),abs(fract(grid)-.5));
    base*=(.39+.72*hash(floor(grid)))*(.95-.62*max(grout.x,grout.y));
    vec2 delta=P.xz-vec2(-.15,-1.03);
    cavity*=1.-visitor*.93*exp(-dot(delta,delta)*6.);
    cavity*=.45+.55*smoothstep(.06,.68,P.z+2.42);
  }
  if(fx==62){
    if(visitor>1.5)base*=vec3(2.4,1.1,.55);
    if(mat==23)cavity*=.72;
    if(mat==3)base*=.74+.46*wear.b;
    base+=.13*pow(1.-sat(dot(v,n)),3.);
  }
  n=normalize(n+(wear.r-.5)*vec3(.1,.14,.12));
  float rough=mat==13?.28+.36*dirt:mat==2?.39:.67;
  vec3 l=cool*fall*surfaceLight(d,n,v,base,vec3(.043),rough);
  l+=exitLamp*red*surfaceLight(side,n,v,base,vec3(.04),rough);
  l+=base*(vec3(.031,.041,.05)+light*.23+vec3(.066,.099,.108)*exp(-abs(P.x+3.3)));
  if(mat==13){
    vec3 ray=reflect(-v,n);
    vec2 at=P.xz+ray.xz*(2.68/max(.1,ray.y));
    float pool=exp(-length((at-vec2(0.,-1.42))*vec2(.7,3.8)));
    l+=cool*pool*(.066+.42*dirt);
    l+=exitLamp*.22*exp(-abs(at.x-2.8))*dirt;
    l+=vec3(.48,.13,.019)*exp(-abs(P.x-.45)*2.87-abs(P.z+2.56)*3.);
  }
  if(fx==62 && mat==3){
    float fold=noise(st*vec2(17.,62.)+noise(st*26.));
    float wet=smoothstep(.72,.93,noise(st*108.));
    l*=.67+.55*fold;
    l+=cool*(.08+.39*wet)*pow(1.-sat(dot(v,n)),3.)*max(.0,n.y+.21);
  }
  if(fx==62 && mat==23){
    // Occlusion under the hood and brows. A reflected line from the
    // fluorescent tube moves across the cornea as the player leans.
    vec2 eyeUV=vec2(abs(uv.x)-.032,uv.y);
    float browY=.016-.23*eyeUV.x-21.*eyeUV.x*eyeUV.x;
    float brow=1.-smoothstep(.76,1.24,length(vec2(eyeUV.x/.027,(uv.y-browY)/.0048)));
    float socket=exp(-length(eyeUV*vec2(37.,74.)));
    float blink=(1.-calm)*(1.-smoothstep(.01,.097,abs(mod(time,4.97)-3.4)));
    float lid=max(.0004,.0053*(1.-square(eyeUV.x/.017))*(1.-.98*blink));
    float lash=abs(eyeUV.y-.11*eyeUV.x+.001);
    float open=(1.-smoothstep(lid*.51,lid+.0004,lash))*(1.-smoothstep(.014,.017,abs(eyeUV.x)));
    float iris=length(eyeUV-vec2(.001,-.001));
    vec3 sclera=mix(vec3(.016,.01,.006),vec3(.25,.239,.181),smoothstep(.004,.0065,iris));
    float catchLight=1.-smoothstep(.00045,.0019,length(eyeUV-vec2(uv.x<0.?-.002:.002,.0008)));
    float warmth=(.47+.27*n.x+.34*n.y)*sat(.92-abs(uv.x)*5.-uv.y*7.);
    l=base*vec3(.86,.62,.49)*warmth+.18*l;
    l*=max(.05,1.-brow*.93-socket*.88);
    l=mix(l,sclera+cool*catchLight,open);
    l*=smoothstep(-.044,-.023,uv.y);
  }
  return l*clamp(cavity,.06,1.)+light*.018;
}
`;

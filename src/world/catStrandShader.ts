import { whiskerFragment, whiskerStrand } from './catWhisker';
import { catBed } from './catRig';
import { drawLooseStrand, looseStrand } from './catShed';
import { poseCat } from './catShader';
import { Fx } from './mesh';

// Each already-combed guide sprouts a loose bundle. A narrow projected
// wedge gives sub-pixel coverage without sample discard in the Z pass.
// Both ends go through the articulated pose, including a lifted forepaw.
export const strandRig = `
layout(location=0) in vec3 corner;
layout(location=1) in vec3 root;
layout(location=2) in vec3 guide;
layout(location=3) in vec3 axis;
layout(location=4) in vec4 pigment;
layout(location=5) in vec2 coord;
uniform sampler2D hideLight;
uniform float groomLevel;
out vec4 colour;
out vec4 section;
const vec3 nest=vec3(${catBed.join(',')});
${looseStrand}

vec3 jointPose(vec3 P,inout vec3 N,vec3 color,vec2 uv,int fx){
 ${poseCat(false)}
 return P;
}
vec3 projectStrand(vec3 at){
 vec3 d=at-cameraEye;
 return vec3(vec2(dot(d,cameraRight),dot(d,cameraUp))*lens,dot(d,cameraLook));
}
void main(){
 int fx=int(pigment.a);
 vec3 C=pigment.rgb/255.;
 ${drawLooseStrand}
 ${whiskerStrand}
 // Fixed by follicle and child. Moving the camera cannot re-seed fuzz.
 vec3 r=fract(vec3(float(gl_InstanceID)+1.,corner.z+1.,float(gl_InstanceID)+corner.z)*vec3(.1031,.11369,.13787));
 r+=dot(r,r.yzx+19.19);
 r=fract((r.xxy+r.yzz)*r.zyx);
 vec3 N=normalize(axis);
 vec3 D=normalize(guide+.0000001);
 vec3 B=normalize(cross(N,D)+.000001);
 float len=length(guide);
 float scatter=min(.0049,len*.42);
 vec3 origin=root+B*(r.x-.5)*scatter+D*(r.y-.5)*scatter;
 float clump=fx==${Fx.CatEye}?.73:fx==${Fx.CatPaw}?.81:1.;
 vec3 finish=origin+guide*(.62+.53*r.z)*clump+N*(r.y-.33)*scatter*.52+B*(.46-r.x)*scatter*.42;
 // The heel, ventral coat and tail lying on the board stay compressed.
 if(fx<=${Fx.CatPaw}&&origin.z<nest.z+.091)finish.y=max(finish.y,nest.y+.00042);
 vec3 tipN=N;
 vec3 a=jointPose(origin,N,C,coord,fx);
 vec3 b=jointPose(finish,tipN,C,coord+vec2(.0,.003),fx);
 vec3 v=normalize(cameraEye-a);
 float facing=dot(N,v);
 if(facing<-.42){
   colour=vec4(0.); section=vec4(0.); gl_Position=vec4(0.,0.,2.,1.); return;
 }
 vec3 start=projectStrand(a),end=projectStrand(b);
 vec2 run=(end.xy*start.z-start.xy*end.z)*view;
 vec2 across=normalize(vec2(-run.y,run.x)+.000001);
 vec3 q=mix(start,end,corner.y);
 // The clump curves out of the guard layer, then settles towards the
 // skin at its tip. Project its quadratic sagitta into pixel units.
 float scalePx=.5*view.y*lens.y/max(.04,start.z);
 float pixels=(.000047+.000059*r.y)*scalePx;
 vec3 curl=N*(.046+.036*r.z)+(r.x-.55)*.018*normalize(cross(N,b-a)+.000001);
 float bow=dot(curl,cameraRight*across.x+cameraUp*across.y)*len*scalePx;
 bow=clamp(bow,-1.16,1.16);
 float support=1.84+3.1*abs(bow)+.83*pixels;
 q.xy+=corner.x*across*(support*2.*q.z)/view;
 gl_Position=vec4(q.xy+q.z*sampleOffset,1.00035*q.z-.069,q.z);
 float coverage=min(.55,1.51*pixels)*sat(groomLevel-corner.z);
 coverage*=smoothstep(-.42,-.19,facing)*(.61+.39*(1.-smoothstep(.17,.8,facing)));
 section=vec4(corner.x*support,corner.y,bow,pixels);

 // Sample slightly inside the hide to avoid borrowing a neon sign
 // behind a silhouette. The receiver mask distinguishes the coat from
 // sky and foreground. Reach deeper only for roots on the outline.
 vec3 anchor=projectStrand(a-.00128*N);
 vec2 base=.5+.5*(anchor.xy/max(.034,anchor.z)+sampleOffset);
 vec4 hue=textureLod(hideLight,base,0.);
 if(abs(hue.a-.72)>.024){
   anchor=projectStrand(a-.0046*N);
   base=.5+.5*(anchor.xy/max(.034,anchor.z)+sampleOffset);
   hue=textureLod(hideLight,base,0.);
 }
 coverage*=1.-smoothstep(.018,.064,abs(hue.a-.72));
 coverage*=1.-smoothstep(1.,1.04,max(abs(2.*base.x-1.),abs(2.*base.y-1.)));
 if(fx==${Fx.CatPaw})coverage*=.84;
 // Pigment bands and breakup of the longitudinal sheen. The sampled
 // light is already in the same display space as wet glass.
 vec3 T=normalize(b-a);
 float glint=dot(T,normalize(normalize(opal-a)+v))-.105;
 float shine=1./(1.+43.*glint*glint);
 float rim=1.-sat(facing);
 float guard=.754+.36*r.x+.28*r.z;
 float lift=roomLight*shine*shine*.113+rim*rim*.157;
 vec3 L=hue.rgb*(guard+.166*(corner.y-.47));
 L+=lift*sqrt(hue.rgb)*(1.-hue.rgb);
 if(fx==${Fx.CatEar}&&C.g<.92){
   // The long tufts on the inner rim cross open space. A cheek behind
   // a root can be much lighter than the hollow it actually grows in.
   float tuft=.58+.42*C.b;
   coverage*=.61*tuft;
   L*=mix(vec3(.78,.596,.471),vec3(.959,.871,.803),C.b);
 }
 colour=vec4(L,coverage);
}
`;

export const strandFragment = `#version 300 es
precision highp float;
in vec4 colour;
in vec4 section;
out vec4 frag;
void main(){
 ${whiskerFragment}
 float t=section.y;
 float centre=4.*section.z*t*(1.-t);
 float width=.91+.36*section.w;
 float edge=(1.-smoothstep(.0,width,abs(section.x-centre)))*(1.-smoothstep(.48,.97,t));
 frag=vec4(colour.rgb,colour.a*edge);
}
`;

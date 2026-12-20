import { lantern } from './space';

// Six perspective tiles around the paper lantern plus two downlights.
// Draw and lookup use exactly the same projection, including the little
// guard band around each face. Near planes exclude the luminous fittings.
export const practicalProjection = `
vec4 lightClip(vec3 p,int face){
  if(face>=6){
    vec3 d=p-vec3(-3.71,1.716,face==6?-.365:.785);
    float z=-d.y;
    return vec4(d.xz*vec2(.55,.498),1.019*z-.088,z);
  }
  vec3 d=p-vec3(${lantern.join(',')});
  vec3 q=face<2?d.zyx:face<4?d.xzy:d;
  float z=q.z*((face&1)==0?1.:-1.);
  return vec4(q.xy*.94,z*1.058-.507,z);
}
`;

export const practicalShadows = `
uniform highp sampler2DShadow practicalDepth;
uniform bool practicalsOn;
float fixtureShadow(vec3 p,int face,float blur){
  if(!practicalsOn)return 1.;
  vec4 q=lightClip(p,face);
  if(q.w<.04)return 1.;
  vec3 sampleAt=q.xyz/q.w;
  float edge=max(abs(sampleAt.x),abs(sampleAt.y));
  if(edge>=.99||sampleAt.z< -1.||sampleAt.z>1.)return 1.;
  vec2 slice=vec2(.25,.5);
  vec2 origin=vec2(face%4,face/4);
  vec3 st=vec3((origin+sampleAt.xy*.5+.5)*slice,sampleAt.z*.5+.5-.00051);
  float center=texture(practicalDepth,st);
  if(detail<.8)return mix(.095+.905*center,1.,smoothstep(.946,.99,edge));
  // The galley light is a long diffuser, not a point. Spread the
  // footprint along its axis, narrowing it as the shadow meets the cup.
  float radius=blur*min(.014,.004+.005*q.w);
  if(face>=6){
    float contact=length(P.xz-mug.xz);
    radius*=mix(.53,1.43,smoothstep(.044,.136,contact));
  }
  vec2 span=face>=6?vec2(.72,2.1):vec2(1.);
  vec2 r=slice*min(vec2(.205*(1.-edge)),radius*span);
  vec2 jitter=sampleOffset*view;
  if(jitter!=vec2(0.)){
    vec3 pair=vec3(r*jitter*1.1,0.);
    float soft=.2*center+.4*(texture(practicalDepth,st+pair)+texture(practicalDepth,st-pair));
    return mix(.095+.905*soft,1.,smoothstep(.946,.99,edge));
  }
  vec2 a1=vec2(.75,.72);
  vec2 b1=vec2(-a1.y,a1.x);
  vec3 u1=vec3(r*a1,0.),v1=vec3(r*b1,0.);
  float outer=texture(practicalDepth,st+u1)+texture(practicalDepth,st-u1)+
              texture(practicalDepth,st+v1)+texture(practicalDepth,st-v1);
  // Early-out when center and all 4 outer taps agree (fully lit or fully in umbra).
  // Only penumbra edge pixels pay for the 4 inner ring taps.
  float probe=center+outer;
  float occlusion;
  if(probe<=.001){
    occlusion=0.;
  }else if(probe>=4.999){
    occlusion=1.;
  }else{
    vec2 a0=vec2(.53,.19);
    vec2 b0=vec2(-a0.y,a0.x);
    vec3 u0=vec3(r*a0,0.),v0=vec3(r*b0,0.);
    float inner=texture(practicalDepth,st+u0)+texture(practicalDepth,st-u0)+
                texture(practicalDepth,st+v0)+texture(practicalDepth,st-v0);
    occlusion=center*.16+inner*.127+outer*.083;
  }
  return mix(.095+.905*occlusion,1.,smoothstep(.946,.99,edge));
}
float fixtureShadow1(vec3 p,int face){
  if(!practicalsOn)return 1.;
  vec4 q=lightClip(p,face);
  if(q.w<.04)return 1.;
  vec3 sampleAt=q.xyz/q.w;
  float edge=max(abs(sampleAt.x),abs(sampleAt.y));
  if(edge>=.99||sampleAt.z< -1.||sampleAt.z>1.)return 1.;
  vec2 slice=vec2(.25,.5);
  vec2 origin=vec2(face%4,face/4);
  vec3 st=vec3((origin+sampleAt.xy*.5+.5)*slice,sampleAt.z*.5+.5-.00051);
  return mix(.095+.905*texture(practicalDepth,st),1.,smoothstep(.946,.99,edge));
}
int lanternFace(vec3 d){
  vec3 a=abs(d);
  return a.x>max(a.y,a.z)?(d.x>0.?0:1):a.y>a.z?(d.y>0.?2:3):(d.z>0.?4:5);
}
`;

export const practicalShadowsFast = `
uniform highp sampler2DShadow practicalDepth;
uniform bool practicalsOn;
float fixtureShadow(vec3 p,int face,float blur){
  if(!practicalsOn)return 1.;
  vec4 q=lightClip(p,face);
  if(q.w<.04)return 1.;
  vec3 sampleAt=q.xyz/q.w;
  float edge=max(abs(sampleAt.x),abs(sampleAt.y));
  if(edge>=.99||sampleAt.z< -1.||sampleAt.z>1.)return 1.;
  vec2 slice=vec2(.25,.5);
  vec2 origin=vec2(face%4,face/4);
  vec3 st=vec3((origin+sampleAt.xy*.5+.5)*slice,sampleAt.z*.5+.5-.00051);
  return mix(.095+.905*texture(practicalDepth,st),1.,smoothstep(.946,.99,edge));
}
float fixtureShadow1(vec3 p,int face){return fixtureShadow(p,face,1.);}
int lanternFace(vec3 d){
  vec3 a=abs(d);
  return a.x>max(a.y,a.z)?(d.x>0.?0:1):a.y>a.z?(d.y>0.?2:3):(d.z>0.?4:5);
}
`;

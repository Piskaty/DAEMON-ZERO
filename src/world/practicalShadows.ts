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
  if(detail<.8||pass!=0)return mix(.095+.905*texture(practicalDepth,st),1.,smoothstep(.946,.99,edge));
  vec2 r=slice*min(.29*(1.-edge),blur*min(.014,.0051+.004*q.w));
  float occlusion=penumbra(practicalDepth,st,r*.52);
  // A second, stretched footprint softens shadows along the fluorescent
  // tubes. Confine the extra taps to the actual room view.
  {
    vec2 span=face>=6?r*vec2(.48,1.42):r;
    float ring=texture(practicalDepth,st+vec3(span*vec2(.84,.71),0.));
    ring+=texture(practicalDepth,st+vec3(span*vec2(.71,-.84),0.));
    ring+=texture(practicalDepth,st-vec3(span*vec2(.84,.71),0.));
    ring+=texture(practicalDepth,st-vec3(span*vec2(.71,-.84),0.));
    occlusion=mix(occlusion,ring*.25,.41);
  }
  return mix(.095+.905*occlusion,1.,smoothstep(.946,.99,edge));
}
int lanternFace(vec3 d){
  vec3 a=abs(d);
  return a.x>max(a.y,a.z)?(d.x>0.?0:1):a.y>a.z?(d.y>0.?2:3):(d.z>0.?4:5);
}
`;

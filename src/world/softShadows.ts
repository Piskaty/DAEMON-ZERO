// The desk reflector is a perspective shadow camera. A round source of
// radius r behind an occluder casts a disk of radius r*(receiver/blocker-1).
// Projection into its depth map cancels the receiver distance and makes
// this proportional to a difference in *stored* depth, without a division.
export const lampOptics = {
  scale: 0.24, nearTerm: 0.04, offset: 1.0065, radius: 0.031,
} as const;
const { scale, nearTerm, offset, radius } = lampOptics;
export const lampProjection = `
vec4 shadowPosition(vec3 p){
 vec3 d=p-lamp;
 float z=-d.y;
 return vec4(d.x*${2 * scale},d.z*${2 * scale},z*${(2 * offset - 1).toFixed(4)}-${2 * nearTerm},z);
}
`;

// PCSS. Read the same D24 attachment through separate raw and comparison
// samplers. A receiver plane is affine in 1/z, so sloping keys and book
// covers can be sampled well away from their centre without self-shadow.
export const lampVisibility = `
uniform highp sampler2D lampDepth;
vec3 lampOffset(vec2 xy,vec2 dz){
 return vec3(xy,dot(xy,dz));
}
float visibility(vec3 p,vec3 normal){
 vec4 q=shadowPosition(p);
 if(q.w<=.04)return 1.;
 vec3 st=.5+.5*q.xyz/q.w;
 if(min(st.x,st.y)<.002||max(st.x,st.y)>.998)return 1.;
 vec2 slope=${nearTerm / scale}*normal.xz/max(.06,dot(lamp-p,normal));
 float bias=.00016+.00061*(abs(slope.x)+abs(slope.y));
 st.z-=bias;
 float core=texture(depthMap,st);
 if(detail<.8)return .085+.915*core;
 // Search an inner and outer ring. Keep the centre so an occluder
 // narrower than the search radius still casts a contact shadow.
 float span=clamp(${scale * radius}*(3.7-1./q.w),.0025,.019);
 vec2 a=span*vec2(.34,.19), b=span*vec2(-.37,.78);
 vec4 d=vec4(textureLod(lampDepth,st.xy+a,0.).x,textureLod(lampDepth,st.xy-a,0.).x,
             textureLod(lampDepth,st.xy+b,0.).x,textureLod(lampDepth,st.xy-b,0.).x);
 vec2 slopeAB=vec2(dot(a,slope),dot(b,slope));
 vec4 gaps=max(vec4(0.),st.z+vec4(slopeAB.x,-slopeAB.x,slopeAB.y,-slopeAB.y)-d);
 float gap=max(0.,st.z-textureLod(lampDepth,st.xy,0.).x);
 float total=dot(gaps,vec4(1.))+gap;
 if(total<.00028)return .085+.915*core;
 float blockers=dot(step(vec4(.00001),gaps),vec4(1.))+step(.00001,gap);
 float width=clamp(${scale * radius / nearTerm}*total/blockers,.00071,.018);
 // Rotated Poisson pairs. A still camera integrates more directions
 // through the existing subpixel sequence.
 vec2 j=sampleOffset*view;
 vec2 axis=j==vec2(0.)?vec2(.982,.189):normalize(j);
 mat2 disk=width*mat2(axis,-axis.y,axis.x);
 vec3 u=lampOffset(disk*vec2(.23,.41),slope);
 vec3 v=lampOffset(disk*vec2(.59,-.28),slope);
 vec3 w=lampOffset(disk*vec2(.762,.553),slope);
 vec3 t=lampOffset(disk*vec2(-.261,.889),slope);
 float near=texture(depthMap,st+u)+texture(depthMap,st-u)+texture(depthMap,st+v)+texture(depthMap,st-v);
 float far=texture(depthMap,st+w)+texture(depthMap,st-w)+texture(depthMap,st+t)+texture(depthMap,st-t);
 return .037+.963*(.124*core+.128*near+.091*far);
}
`;

export function blockerSampler(g: WebGL2RenderingContext) {
  const sampler = g.createSampler()!;
  g.samplerParameteri(sampler, g.TEXTURE_MIN_FILTER, g.NEAREST);
  g.samplerParameteri(sampler, g.TEXTURE_MAG_FILTER, g.NEAREST);
  g.samplerParameteri(sampler, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
  g.samplerParameteri(sampler, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  g.samplerParameteri(sampler, g.TEXTURE_COMPARE_MODE, g.NONE);
  return sampler;
}

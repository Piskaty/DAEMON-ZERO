import { lantern } from './space';

// Distances in metres. The largest offset stays under a typical keycap
// cluster, so this fills the bias gap without casting a second long shadow.
export const contactSteps = [.011, .024, .041, .062] as const;
export const contactThickness = .026;

const microShadows = `
float shortShadow(float z,vec2 gradient){
 vec2 ndc=2.*uv-1.-sampleOffset;
 vec3 p=cameraEye+z*(cameraLook+cameraRight*(ndc.x/lens.x)+cameraUp*(ndc.y/lens.y));
 vec3 key=vec3(${lantern.join(',')})-p;
 float strength=roomLight;
 if(storm.x>.13){
   key=vec3(.354,.427,-.832);
   strength=storm.x*(1.-.84*slats);
 }else if(p.x< -2.72 && p.y<1.725 && abs(p.z-.21)<1.53){
   float anchor=p.z<.21?-.365:.785;
   key=vec3(-3.71,1.726,clamp(p.z,anchor-.274,anchor+.274))-p;
 }else if(taskLight.a>.015 && p.x>.24 && p.z<.31){
   vec3 deskLamp=lamp-p;
   if(deskLamp.y>.0 && dot(deskLamp,deskLamp)<2.78){
     key=deskLamp;
     strength=taskLight.a;
   }
 }
 if(strength<.01)return 0.;
 key*=inversesqrt(max(.00001,dot(key,key)));
 float dz=dot(cameraLook,key);
 vec2 screen=.5*(lens*vec2(dot(cameraRight,key),dot(cameraUp,key))-ndc*dz);
 // A planar receiver is affine in 1/z. Its slope rejects rays travelling
 // into the receiver, including oblique walls and the top of the desk.
 vec2 pixels=.5*screen/invScene;
 if(dot(gradient,pixels)*z+dz>-.025)return 0.;
 const vec4 t4=vec4(${contactSteps.join(',')});
 vec4 rayDepth=z+t4*dz;
 vec4 offset=t4/max(vec4(.01),rayDepth);
 // Both end points must be on screen. Reject the outer 6 cm only on
 // escaping rays, without breaking the four coherent reads elsewhere.
 vec2 last=uv+screen*offset.w;
 if(min(last.x,last.y)<0.||max(last.x,last.y)>1.||rayDepth.w<.04)return 0.;
 vec4 field=vec4(invDistance(uv+screen*offset.x),invDistance(uv+screen*offset.y),
                 invDistance(uv+screen*offset.z),invDistance(last));
 vec4 gap=(field*rayDepth-1.)*rayDepth;
 float bias=.0013+.0011*z;
 vec4 occluder=smoothstep(bias,bias+.002,gap)*(1.-smoothstep(.013,${contactThickness},gap));
 vec4 tap=occluder*(1.-10.*t4);
 float hit=max(max(tap.x,tap.y),max(tap.z,tap.w));
 return hit*min(1.,strength);
}
`;

// Depth in both paths is affine in 1/z. Project the height difference
// directly into a slice, without reconstructing twelve view positions.
export const horizonAO = `
uniform vec2 skyAxis;
float invDistance(vec2 st){
 float d=textureLod(depth,st,0.).x;
 return depthIsInvZ?d:(1.000175-d)/.0345;
}
${microShadows}
vec2 horizon(vec2 axis,float radius,float center,float z){
 vec2 high=vec2(0.);
 float scale=lensHeight*z;
 for(int j=0;j<3;j++){
   float stepPx=j==0?2.:j==1?max(4.,radius*.36):radius;
   vec2 offset=round(axis*stepPx*.5)*2.;
   vec2 delta=offset*invScene;
   vec2 diff=vec2(invDistance(uv+delta),invDistance(uv-delta))-center;
   // Opposing slopes cancel on a plane, even at grazing incidence.
   // Allow one R16F quantization interval before raising the horizon.
   vec2 reach=abs(diff)*z*z;
   vec2 weight=1.-smoothstep(vec2(.027),vec2(.09),reach);
   float tangent=clamp(.5*(diff.x-diff.y),-min(abs(diff.x),abs(diff.y)),min(abs(diff.x),abs(diff.y)));
   vec2 rise=max(vec2(0.),diff-vec2(tangent,-tangent)-center*.0008);
   rise=max(vec2(0.),rise*(scale*inversesqrt(dot(offset,offset)))-.065);
   high=max(high,weight*rise*inversesqrt(1.+rise*rise));
 }
 return high;
}
float obscurance(){
 if(lensHeight==0.)return 0.;
 float center=invDistance(uv);
 vec2 gradient=vec2(dFdx(center),dFdy(center));
 float z=1./max(.0001,center);
 if(z>7.)return 0.;
 float ign=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 float phi=ign*1.57079633;
 vec2 a=vec2(cos(phi),sin(phi)),b=vec2(-a.y,a.x);
 float radius=clamp(lensHeight*center*.043,6.,34.);
 vec2 x=horizon(a,radius,center,z);
 vec2 y=horizon(b,radius,center,z);
 // First moment of the unblocked hemisphere, projected on the sky key.
 vec3 bent=normalize(vec3(a*(x.y-x.x)+b*(y.y-y.x),2.));
 float shade=dot(x+y,vec2(.205));
 float cavity=min(.53,shade*(1.-.48*dot(bent.xy,skyAxis)));
 // Store joint visibility in the existing alpha. Both terms see the
 // same receiver depth in the cross-bilateral resolve.
 float contact=shortShadow(z,gradient);
 return cavity+(1.-cavity)*.226*contact;
}
`;

// RGB is still available for highlight extraction. Collect the four AO
// values only if their depths belong to the full-resolution receiver.
export const crossBilateral = `
float contactAt(vec2 st,float center,float slope){
 if(center<.1428)return 0.;
 // Positive weights let flat receivers skip the entire depth gather.
 float linearAO=textureLod(glow,st,0.).a;
 if(linearAO<.002)return 0.;
 float tolerance=center*(.004+.008*center);
 if(slope<.42*tolerance)return linearAO;
 vec2 size=vec2(textureSize(glow,0));
 vec2 pos=st*size-.5, f=fract(pos);
 vec2 origin=(floor(pos)+.5)/size;
 vec2 dx=vec2(1./size.x,0.),dy=vec2(0.,1./size.y);
 vec4 layer=vec4(textureLod(halfDepth,origin,0.).r,
                 textureLod(halfDepth,origin+dx,0.).r,
                 textureLod(halfDepth,origin+dy,0.).r,
                 textureLod(halfDepth,origin+dx+dy,0.).r);
 if(!depthIsInvZ)layer=(1.000175-layer)/.0345;
 vec4 delta=abs(layer-center);
 if(max(max(delta.x,delta.y),max(delta.z,delta.w))<.32*tolerance)
   return linearAO;
 vec4 spatial=vec4(1.-f.x,f.x,1.-f.x,f.x)*vec4(1.-f.y,1.-f.y,f.y,f.y);
 vec4 w=spatial*(1.-smoothstep(vec4(.32*tolerance),vec4(tolerance),delta));
 vec4 ao=vec4(textureLod(glow,origin,0.).a,
              textureLodOffset(glow,origin,0.,ivec2(1,0)).a,
              textureLodOffset(glow,origin,0.,ivec2(0,1)).a,
              textureLodOffset(glow,origin,0.,ivec2(1,1)).a);
 return dot(w,ao)/max(.04,dot(w,vec4(1.)));
}
`;

export const indirectVisibility = `
vec3 multiBounce(float ao,vec3 albedo){
 vec3 a=2.0404*albedo-.3324;
 vec3 b=-4.7951*albedo+.6417;
 vec3 c=2.7552*albedo+.6903;
 return max(vec3(ao),((ao*a+b)*ao+c)*ao);
}
float specularVisibility(float nv,float ao,float rough){
 return clamp(pow(nv+ao,exp2(-16.*rough-1.))-1.+ao,0.,1.);
}
`;

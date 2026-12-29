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

// Local ground-truth ambient occlusion (GTAO). Depth stores reciprocal
// view distance. In these coordinates the tangent plane is affine, so
// the two horizon searches can share their gradient with contact rays.
export const gtaoRadius = .128;
export const horizonAO = `
uniform vec2 skyAxis;
float invDistance(vec2 st){
 float d=textureLod(depth,st,0.).x;
 return depthIsInvZ?d:(1.000175-d)/.0345;
}
${microShadows}
// Select the nearer continuation of the receiver at depth discontinuities.
// The buffer can be either full-res D24 or half-res R16F.
vec2 planeGradient(float center){
 vec2 x=vec2(2.*invScene.x,0.),y=vec2(0.,2.*invScene.y);
 vec2 a=vec2(invDistance(uv+x),invDistance(uv+y))-center;
 vec2 b=center-vec2(invDistance(uv-x),invDistance(uv-y));
 vec2 near=mix(a,b,lessThan(abs(b),abs(a)));
 // Opposite neighbours on a smooth surface cancel the R16F quantisation
 // error at the centre, especially when looking along the floor.
 return mix(.5*(a+b),near,smoothstep(.0012,.004,abs(a-b)/center));
}
vec2 fastAngle(vec2 c){
 vec2 x=abs(c);
 vec2 a=(1.57079633-.156583*x)*sqrt(max(vec2(0.),1.-x));
 return mix(a,3.14159265-a,lessThan(c,vec2(0.)));
}
// Project both directions of the slice into the true view plane. The
// horizon cosine is relative to the eye ray, even on an ultrawide lens.
// The squared-distance falloff rejects a distant wall behind the subject.
vec2 horizonPair(vec2 axis,float pixels,float z,vec2 oblique,vec2 base,vec2 slope){
 vec2 texels=2.*round(axis*(pixels*.5));
 vec2 delta=texels*invScene;
 vec2 sampleZ=vec2(invDistance(uv+delta),invDistance(uv-delta))*z;
 // Evaluate the angle on the requested azimuth, correcting a snapped
 // sample by its signed distance from the local receiver plane.
 float shift=dot(texels-axis*pixels,slope);
 vec2 lift=sampleZ-1.-vec2(shift,-shift);
 float span=pixels/lensHeight;
 vec2 x=lift*oblique.y+vec2(1.,-1.)*span*oblique.x;
 vec2 len2=x*x+span*span*(1.-oblique.x*oblique.x);
 vec2 distance2=len2*(z*z)/max(vec2(.0001),sampleZ*sampleZ);
 vec2 fall=1.-smoothstep(.0007,${gtaoRadius*gtaoRadius},distance2);
 vec2 c=(x-.00094)*inversesqrt(max(vec2(.0000001),len2));
 return max(vec2(0.),c-base)*fall;
}
vec2 sliceAO(vec2 axis,float radius,float z,vec3 normal,vec3 eyeDir,float rayLength,vec2 slope){
 float az=dot(axis,eyeDir.xy);
 float nV=max(.0001,dot(normal,eyeDir));
 float nT=(dot(normal.xy,axis)-az*nV)*inversesqrt(max(.001,1.-az*az));
 float projected=length(vec2(nV,nT));
 vec2 sine=vec2(nT,-nT)/projected;
 vec2 base=-sine;
 vec2 oblique=vec2(az,rayLength);
 vec2 a=horizonPair(axis,2.8,z,oblique,base,slope);
 vec2 b=horizonPair(axis,max(4.5,.329*radius),z,oblique,base,slope);
 vec2 c=horizonPair(axis,radius,z,oblique,base,slope);
 // A single high horizon from a whisker or an antenna shouldn't cast
 // the shadow of a solid wall. Weight a second hit in the same sector.
 vec2 peak=max(a,max(b,c));
 vec2 second=max(min(a,b),min(c,max(a,b)));
 vec2 rise=mix(peak,second,.34);
 if(max(rise.x,rise.y)<.035)return vec2(0.);
 // Closed integral of cos(h-gamma)*sin(h) over the blocked arcs,
 // from the horizon h to the normal's tangent gamma + pi/2. Subtract
 // from the flat-plane integral to avoid darkening sloping surfaces.
 vec2 h=min(vec2(1.),base+rise);
 vec2 arc=fastAngle(base)-fastAngle(h);
 vec2 tangent=sqrt(max(vec2(0.),1.-h*h));
 return .5*max(vec2(0.),h*h*nV+vec2(nT,-nT)*(arc+h*tangent));
}
float obscurance(){
 if(lensHeight==0.)return 0.;
 float center=invDistance(uv);
 if(center<.142857)return 0.;
 float z=1./center;
 vec2 gradient=planeGradient(center);
 vec2 q=(2.*uv-1.-sampleOffset)/lens;
 vec3 toEye=vec3(-q,1.);
 float rayLength=length(toEye);
 vec3 eyeDir=toEye/rayLength;
 vec2 slope=.5*lensHeight*z*gradient;
 vec3 normal=normalize(vec3(-slope,1.-dot(q,slope)));
 float ign=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 float phi=ign*1.57079633;
 vec2 a=vec2(cos(phi),sin(phi)),b=vec2(-a.y,a.x);
 float radius=clamp(lensHeight*center*.085,7.,57.);
 vec2 x=sliceAO(a,radius,z,normal,eyeDir,rayLength,.5*z*gradient);
 vec2 y=sliceAO(b,radius,z,normal,eyeDir,rayLength,.5*z*gradient);
 // The first directional moment weights occlusion towards the window.
 vec2 bent=a*(x.y-x.x)+b*(y.y-y.x);
 float shade=dot(x+y,vec2(.66))-.16*dot(bent,skyAxis);
 float cavity=clamp(shade,0.,.77);
 float contact=shortShadow(z,gradient);
 return cavity+(1.-cavity)*.26*contact;
}
`;

// RGB is still available for highlight extraction. Collect the four AO
// values only if their depths belong to the full-resolution receiver.
export const crossBilateral = `
float contactAt(vec2 st,float center,float slope){
 if(center<.1428)return 0.;
 // Positive weights let flat receivers skip the entire depth gather.
 float linearAO=textureLod(glow,st,slope<center*.002?.84:0.).a;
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

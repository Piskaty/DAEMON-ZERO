import { pickup, throwCamera } from './projector';
import { blinds } from './space';

// The depth pass and the receiver use exactly the same 32-bit lens basis.
// xy are slopes relative to the optical axis, z is axial distance in metres.
const row = (n: number) => Array.from(throwCamera.subarray(n, n + 3), x => x.toFixed(9)).join(',');
// A virtual stop 23 mm behind the convex front element. At oblique
// angles the pupil walks behind the barrel. The gate is brightest when
// looking back down the light path, and falls out of view near its edge.
export const projectorObjective = `
   vec3 radial=lensSpace(P-projectionOrigin);
   vec3 viewer=opticalSpace(v);
   vec2 slope=viewer.xy/max(.12,viewer.z);
   vec2 metric=vec2(.697,.354);
   vec2 xy=radial.xy*metric;
   vec2 centre=xy-slope*metric*.023;
   float t=atan(centre.y,centre.x+.000001);
   float radius=length(xy),d=length(centre);
   float sector=mod(t+.392699+projector.x*.36,.785398)-.392699;
   float irisStop=d*cos(sector);
   float opening=.009+.0101*projector.x;
   float hole=1.-smoothstep(opening-.00081,opening+.00078,irisStop);
   float blade=1.-smoothstep(.030,.032,d);
   float black=1.-smoothstep(.033,.037,radius);
   float fresnel=fifth(1.-abs(dot(n,v)));
   float film=max(abs(slope.x)*mix(1.,1.576,projector.y),abs(slope.y));
   float transmitting=1.-smoothstep(.86,1.14,film);
   // Distinctly separated glints on two coated elements. The outer
   // element picks up the desk light, the inner one a green return.
   vec2 outer=xy+vec2(.014,-.015)-slope*metric*.019;
   vec2 inner=centre-vec2(.008,-.011)+slope*metric*.041;
   vec3 reflection=mix(vec3(.009,.021,.036),vec3(.091,.33,.32),fresnel);
   reflection+=vec3(.84,.71,.45)*exp(-dot(outer,outer*vec2(16600.,96000.)));
   reflection+=vec3(.06,.32,.27)*exp(-dot(inner,inner)*74500.);
   reflection+=vec3(.076,.073,.163)*exp(-abs(radius-.0305)*870.);
   l=reflection*(.3+.7*yard)+vec3(.071,.036,.014)*exp(-abs(d-.027)*1320.);
   l+=vec3(.043,.024,.016)*blade*(1.-hole)*(.6+sector)*black;
   float warm=projector.x*black;
   float edgeLight=exp(-abs(irisStop-opening)*775.);
   l+=vec3(.82,.25,.033)*warm*(.067+.74*edgeLight)*blade*(.64+.81*sector);
   // The front element is looking back through the same film gate as
   // the outgoing ray. A dark patch should expose the glass and iris.
   vec3 slideLight=vec3(.28);
   if(warm>.0001){
     vec2 st=slope*.5+.5;
     if(projector.y>.5)st=vec2(.5,.429166667)+slope*vec2(.69344,-.366666667);
     slideLight=textureLod(projectionImage,st,4.7).rgb;
   }
   float pupil=1.-smoothstep(.011,.026,d);
   vec3 tint=vec3(1.,.792,.525)*(.097+3.46*slideLight);
   l+=tint*warm*hole*(.24+transmitting*(.48+.92*pupil));
   vec2 spot=centre+metric*slope*.012;
   l+=vec3(.98,.95,.869)*warm*hole*exp(-dot(spot,spot)*21700.)*(1.12+transmitting*11.);
`;

export const projectionLight = `
uniform highp sampler2DShadow projectionDepth;
uniform sampler2D projectionImage;
#define projectionOrigin (vec3(${row(0)})+lanternPitch.xyz)
const vec3 projectionAxis=vec3(${row(4)});
const vec3 projectionRight=vec3(${row(8)});
const vec3 projectionUp=vec3(${row(12)});
vec3 lensSpace(vec3 d){
 return vec3(dot(d,projectionRight),dot(d,projectionUp),dot(d,projectionAxis));
}
vec3 opticalSpace(vec3 d){
 vec3 q=lensSpace(d);
 q.xy=(q.xy-q.z*lanternTiltXY.xy)*lanternTiltXY.z;
 return q;
}
vec3 gateLight(vec3 q,float lod,float visibility){
 vec2 slope=q.xy/q.z;
 float radial=dot(slope,slope*vec2(.31,.072));
 // Cosine-fourth falloff and a slight loss towards the edge of the gate.
 // The rectangular film gate masks the unexposed borders of the instant print.
 float falloff=1./(1.+radial);
 vec2 film=slope;
 if(projector.y>.5)film.x*=1.576;
 float edge=1.-smoothstep(.979,1.,max(abs(film.x),abs(film.y)));
 vec2 coord=film*.5+.5;
 if(projector.y>.5)coord=vec2(.060,.7958333)+coord*vec2(.880,-.7333333);
 vec3 light=textureLod(projectionImage,coord,lod).rgb;
 // Convert the optical copy back into transmitted light. Black stock
 // still passes a small amount of tungsten light through the gate.
 light=max(vec3(.0),(light-vec3(.041,.066,.089)*(.91-.79*projector.y)));
 light=light*light*(.74+.84*light)+vec3(.0051,.0046,.0039);
 float gain=projector.x*lanternTiltXY.w*visibility*edge*falloff*falloff;
 if(slats>.76 && projector.y<.5){
   // Project the pickup ray back to the venetian slats. Integrate over
   // the pupil close to the shutter so slat edges go softly out of focus.
   float rayY=.325*slope.y-.07;
   float pickupY=${pickup.eye[1]}+${(pickup.eye[2]+3-blinds.drop).toFixed(6)}*rayY;
   float i=clamp(round((${blinds.top}-pickupY)/blindPose.z),0.,${blinds.count-1}.);
   float distanceToSlat=abs(pickupY-${blinds.top}+i*blindPose.z);
   float width=.048*abs(blindPose.y-rayY*blindPose.x);
   gain*=.023+.977*smoothstep(width-.016,width+.016,distanceToSlat);
 }
 return vec3(1.,.959,.887)*light*(gain*180./(3.14+q.z*q.z));
}
vec3 projectorAir(vec3 p,float lod){
 if(projector.x<.001)return vec3(0.);
 vec3 q=opticalSpace(p-projectionOrigin);
 if(q.z<=.037||max(abs(q.x),abs(q.y))>=q.z)return vec3(0.);
 vec3 st=vec3(q.xy*.5/q.z+.5,1.000175-.0345/q.z);
 float vis=texture(projectionDepth,st);
 return gateLight(q,lod,vis);
}
vec3 projectorLight(vec3 p,vec3 n){
 vec3 d=p-projectionOrigin;
 vec3 q=opticalSpace(d);
 // Compare the screen footprint with the optical circle of confusion.
 // Use slope derivatives before rejecting the gate. This is especially
 // important at the rim of the globe or where a bright stroke crosses
 // the fringe of the blanket at a grazing angle.
 vec2 units=projector.y>.5?vec2(693.44,352.):vec2(textureSize(projectionImage,0))*.5;
 vec2 film=q.xy*units/max(.059,q.z);
 vec2 dx=dFdx(film),dy=dFdy(film);
 float footprint=max(dot(dx,dx),dot(dy,dy));
 if(q.z<.059||max(abs(q.x),abs(q.y))>=q.z)return vec3(0.);
 vec3 test=opticalSpace(d+n*max(.00025,.00151*q.z));
 vec3 st=vec3(test.xy*.5/test.z+.5,1.000175-.0345/(test.z*.9989));
 // A 33 mm exit pupil. Use hardware comparison and take a second pair
 // across the aperture to reduce crawling on fabric and grazing floors.
 vec2 span=vec2(.00086,.0016);
 float vis=texture(projectionDepth,st)*.44;
 vis+=.28*(texture(projectionDepth,st+vec3(span,0.))+texture(projectionDepth,st-vec3(span,0.)));
 float defocus=min(1.84,abs(q.z-4.77)*.42);
 float lod=max(defocus,.5*log2(max(1.,footprint))-.36);
 return gateLight(q,lod,vis);
}
`;

// Intersect the actual room ray with all four sides of the optical cone.
// A single chord for each pixel, bounded by the resolved surface depth.
// The same moving negative lights airborne particles and solid receivers.
export const projectionHaze = `
 if(projector.x>.0001){
   vec3 a=opticalSpace(eye-projectionOrigin),b=opticalSpace(ray);
   vec4 dist=a.zzzz+vec4(a.xy,-a.xy);
   vec4 rate=b.zzzz+vec4(b.xy,-b.xy);
   vec4 chord=-dist/(mix(vec4(-1.),vec4(1.),step(vec4(0.),rate))*max(abs(rate),vec4(.00001)));
   vec4 nearGate=mix(vec4(0.),chord,step(vec4(0.),rate));
   vec4 farGate=mix(chord,vec4(extent),step(vec4(0.),rate));
   float enterAt=max(0.,max(max(nearGate.x,nearGate.y),max(nearGate.z,nearGate.w)));
   float exitAt=min(extent,min(min(farGate.x,farGate.y),min(farGate.z,farGate.w)));
   if(exitAt>enterAt){
     float stride=(exitAt-enterAt)/13.;
     vec3 p=eye+ray*(enterAt+jitter*stride);
     for(int i=0;i<13;i++){
       vec3 d=p-projectionOrigin;
       float d2=max(.014,dot(d,d));
       float forward=max(.0,dot(-ray,d)*inversesqrt(d2));
       float sigma=.0037+.0064*humidity(p*1.23,drift*.51);
       float weight=intercept(transmittance,stride*sigma);
       vec3 incident=projectorAir(p,3.8);
       radiance+=incident*(weight*(.47+forward*forward*1.13));
       p+=ray*stride;
     }
   }
 }
`;

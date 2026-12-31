import { Fx } from './mesh';
import { catBed } from './catRig';
import { petFinger } from './catTouch';

// A solid tube at distance can be thinner than one sample. Once the
// strand layer is active, it projects the same centreline as a covered
// strip. Other cameras and light maps keep drawing the physical mesh.
export const strandThreshold = 445;

// Rotate the unsupported end about its bed. The shortest hairs and the
// eyebrow group have a shorter lever. Keep the planted end immobile.
export const whiskerSpring = `
        float brow=smoothstep(-.004,.012,P.y);
        vec3 rootPos=vec3(side*(.022+.004*brow),-.031+.053*brow,.065-.021*brow);
        vec3 lagAxis=vec3(catWhisker.y,-catWhisker.x,catWhisker.z);
        float weight=uv.y*(1.67-.67*uv.y)*(.68+.49*color.b);
        P+=cross(lagAxis,P-rootPos)*weight;
        P.z+=tip*.018*catWhisker.w;
        if(side<.0){
          float tension=catTouch.y*(1.-catReach.w);
          P.x+=tip*brow*.0043*tension;
          P.z+=tip*brow*.0086*tension;
        }`;

// Project away from the rounded index finger during a stroke and the
// dorsal surface of the raised paw during a wash. The two paths are
// exclusive. Both use the same positions and timing as the hand rig.
export const whiskerContact = `
      if(fx==${Fx.CatFace}&&color.g>.91&&uv.y>.0){
        float freeEnd=smoothstep(.0,.14,uv.y);
        if(catTouch.w>.0){
          ${petFinger}
          vec3 fromPad=P-pad;
          vec3 nearest=fromPad+along*clamp(-dot(fromPad,along),-.003,.057);
          float distanceToPad=length(nearest);
          float offset=max(.0,.0142-distanceToPad)*freeEnd;
          P+=nearest*offset/max(.004,distanceToPad);
        }else if(catPoise.w>.0){
          vec3 fromPaw=P-catOffer.xyz;
          vec3 normal=vec3(.0,.0,1.);
          normal.yz=pitch*normal.yz;
          normal.xz=yaw*normal.xz;
          float depth=dot(fromPaw,normal);
          float along=length(fromPaw-depth*normal);
          float support=1.-smoothstep(.012,.025,along);
          float force=catPoise.w*catReach.x*support*freeEnd;
          float bend=clamp(depth+.015,.0,.013)*(1.-smoothstep(.001,.021,depth));
          P-=normal*(force*bend);
        }
      }`;

export const whiskerOpaque = `
      if(fx==${Fx.CatFace}&&color.g>.91&&color.g<.98&&pass==0&&focus==.0){
        float dist=max(.105,length(cameraEye-(vec3(${catBed.join(',')})+vec3(.0,.095,.0))));
        if(.5*view.y*lens.y>${strandThreshold}.*dist)P=cameraEye-cameraLook;
      }`;

// Each guide uses the first two children to span a pair of triangles.
// Project both ends *after* deformation, then extrude perpendicular to
// the projected tangent by the local radius plus filter support.
export const whiskerStrand = `
 if(fx==${Fx.CatFace}){
   if(corner.z>1.5){
     colour=vec4(0.); section=vec4(0.); gl_Position=vec4(0.,0.,2.,1.); return;
   }
   vec3 N=vec3(.0,1.,.0);
   // The red byte stores radius here. Restore the shaft's material tag
   // for skinning, or thin ends can be mistaken for tongue vertices.
   vec3 shaft=vec3(1.,1.,C.b);
   vec3 a=jointPose(root,N,shaft,vec2(.0,coord.x),fx);
   vec3 b=jointPose(root+guide,N,shaft,vec2(.0,coord.y),fx);
   vec3 start=projectStrand(a),end=projectStrand(b);
   float t=corner.z<.5?corner.y:step(.0,corner.x);
   float edge=corner.x==.0?(corner.z<.5?1.:-1.):corner.x;
   vec2 along=normalize((end.xy*start.z-start.xy*end.z)*view+vec2(.0000001));
   vec2 normal=vec2(-along.y,along.x);
   vec3 q=mix(start,end,t);
   // Radii stored in one and two micrometre steps respectively.
   float radius=mix(pigment.r,axis.x*254.,t)*.0000005*view.y*lens.y/max(.034,q.z);
   float support=radius+.893;
   vec2 offset=normal*(edge*support)+along*(t-.5)*.167;
   q.xy+=offset*(2.*q.z)/view;
   gl_Position=vec4(q.xy+q.z*sampleOffset,1.00035*q.z-.069,q.z);
   float u=mix(coord.x,coord.y,t);
   section=vec4(edge*support,radius,u,-1.);
   vec3 pos=mix(a,b,t);
   vec3 T=normalize(b-a);
   vec3 key=normalize(opal-pos);
   vec3 v=normalize(cameraEye-pos);
   float glint=dot(T,normalize(key+v));
   float roll=sqrt(max(.0,1.-dot(T,key)*dot(T,key)));
   float sky=(1.-.83*slats)*(.51+.54*dawn+1.67*storm.x+storm.y);
   float sheen=.26/(1.+43.*glint*glint);
   vec3 light=vec3(.189,.261,.349)*sky+.26*windowTint.rgb;
   light+=roomLight*vec3(.587,.451,.375)*(.27+.66*roll+sheen);
   // The darker shaft changes from a warm root to a weathered tip.
   float pigmentWeight=(1.-smoothstep(.19,.43,C.b))*(1.-.59*u);
   vec3 ivory=mix(vec3(.64+.36*C.b),vec3(.572,.393,.293),pigmentWeight);
   float fade=(.28+.72*smoothstep(.0,.174,u))*(1.-.32*smoothstep(.72,1.,u));
   colour=vec4(sqrt(light)*ivory,fade*.821);
   return;
 }`;

export const whiskerFragment = `
 if(section.w<.0){
   // Integrate a symmetric reconstruction kernel over the diameter.
   // A narrow whisker loses opacity smoothly, including at the tip.
   float x=section.x,w=section.y;
   float alpha=smoothstep(-.86,.86,x+w)-smoothstep(-.86,.86,x-w);
   frag=vec4(colour.rgb,colour.a*alpha);return;
 }`;

import { Fx } from './mesh';

// Evaluate the pigment and creases in unposed coordinates. A window
// hand has digit and nail tags. A grip has digit and joint station.
export const skinFinish = `
   bool holding=fx==${Fx.PrintGrip}||fx==${Fx.CameraGrip};
   bool reach=fx==${Fx.WindowHand};
   float nail=holding?smoothstep(.43,.5,C.b):reach?uv.y:smoothstep(.61,.67,C.g);
   float blush=noise(tex*8.46)-.53;
   float pores=noise(tex*32.91)-.5;
   albedo*=vec3(.85,.91,.94)+vec3(.067,.132,.153)*blush+.093*pores;
   slope*=mix(.53,.15,nail);
   rough=mix(.537,.281,nail)+.092*rough+.081*blush;
   if(reach){
     // The extensor tendons diverge from the wrist toward the knuckles.
     // Taper the shelf of the knuckles over the roots of the fingers.
     float span=smoothstep(.011,.078,p.y);
     float phase=(p.x-.0094)/(.012+.008*span);
     float ridge=square(.5+.5*cos(6.283185*(phase+.077*blush)));
     float dorsal=smoothstep(.015,.033,p.z)*span*(1.-smoothstep(.087,.098,p.y));
     float knuckle=1.-smoothstep(.001,.024,abs(p.y-.089+.07*abs(p.x)));
     float joint=knuckle*ridge;
     albedo*=1.+dorsal*((ridge-.69)*.176+vec3(.037,-.031,-.052)*joint);
     albedo*=1.-knuckle*vec3(.044,.109,.137);
     rough+=.068*joint;
     if(uv.x>.5){
       bool thumb=uv.x>4.5;
       float root=uv.x<1.5?.093:uv.x<2.5?.094:uv.x<3.5?.091:.085;
       float lengthY=uv.x<1.5?.082:uv.x<2.5?.089:uv.x<3.5?.083:.068;
       float t=thumb?(dot(p.xy,vec2(.65,.76))-.052)/.066:(p.y-root)/lengthY;
       float bend=thumb?abs(t-.665):min(abs(t-.478),abs(t-.737));
       float d=abs(bend-.009*blush);
       float fold=1.-smoothstep(.002,.016,d);
       fold+=.39*(1.-smoothstep(.001,.009,abs(d-.029)));
       float pad=smoothstep(.76,.941,t);
       float pressure=paneHand.w*step(uv.x,1.5)*pad;
       float freeEdge=smoothstep(.926,.962,t)*nail;
       albedo*=1.-(1.-nail)*(vec3(.153,.269,.312)*fold+vec3(.004,.07,.092)*pad);
       albedo*=1.-vec3(.025,.132,.166)*pressure+vec3(.051,.187,.246)*freeEdge;
       rough+=.056*fold-.066*pressure;
     }
   }else if(holding && uv.x>.5){
     float joint=uv.x<1.5?abs(uv.y-.636):min(abs(uv.y-.337),abs(uv.y-.698));
     float fold=1.-smoothstep(.003,.018,joint);
     float tip=smoothstep(.68,.938,uv.y);
     albedo*=1.-(1.-nail)*(vec3(.14,.226,.261)*fold+vec3(.013,.079,.084)*tip);
     rough+=.079*fold;
   }else if(uv.x>=2.){
     float joint=min(abs(uv.y-3.),abs(uv.y-6.));
     albedo*=1.-.19*(1.-smoothstep(.04,.31,joint));
   }
   albedo*=.86+.14*smoothstep(.0,.09,p.y);
`;

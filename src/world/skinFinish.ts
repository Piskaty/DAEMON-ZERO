import { Fx } from './mesh';

// Evaluate in unposed coordinates. The red and green vertex channels
// trace the finger circumference and blue runs from cuticle to nail tip.
// The pad, nail, and joint all inherit the same articulated surface.
export const skinFinish = `
   bool holding=fx==${Fx.PrintGrip}||fx==${Fx.CameraGrip};
   bool reach=fx==${Fx.WindowHand}||fx==${Fx.RestHand};
   bool digit=uv.x>.5&&(holding||reach||fx==${Fx.Hand}||fx==${Fx.PourHand});
   vec3 sx=dFdx(P),sy=dFdy(P);
   float pitch=max(length(sx),length(sy));
   float blush=noise(tex*8.46)-.53;
   float pores=(noise(tex*53.)-.5)*(1.-smoothstep(.00057,.0021,pitch));
   // Change in the unperturbed normal per metre. This estimates local
   // convexity before folds and the nail raise the shading normal.
   float curve=dot(sx,dFdx(N0))+dot(sy,dFdy(N0));
   skinBend=clamp(.0041*curve/max(1e-10,dot(sx,sx)+dot(sy,sy)),-.62,1.);
   float nail=0.,fold=0.,relief=0.,tip=0.;
   float oil=rough;
   if(digit){
     vec2 radial=C.rg*2.-1.;
     float dorsal=smoothstep(.22,.62,radial.y);
     bool thumb=reach?uv.x>4.5:uv.x<1.5;
     float t=(C.b-.2)/.6;
     tip=smoothstep(-.28,.36,t);
     float little=reach?float(uv.x==4.):float(uv.x==5.);
     albedo=vec3(.54,.247,.143)*(1.-.088*little);
     // A shallow crescent under the skin fold, a curved free edge and
     // translucent pink bed. The plate widens slightly toward the tip.
     float bias=sin(uv.x*3.497+.41);
     float width=(thumb?.56:.583)+.024*bias+.079*clamp(t,0.,1.);
     float x=(radial.x+.028*bias+.031*(t-.5))/width;
     float arc=t+.145*x*x+.034*x*bias;
     float y=2.16*(t-.482)+(.274*t-.103)*x*x+.041*x*bias;
     float radius=mix(.752,.474,smoothstep(-.4,.51,y));
     vec2 q=abs(vec2(x,y))-1.+radius;
     float sd=length(max(vec2(0.),q))+min(max(q.x,q.y),0.)-radius;
     // Filter across the actual on-screen arc, especially where a nail
     // is seen at a grazing angle or has shrunk below a few pixels.
     float aa=clamp(.62*fwidth(sd),.024,.71);
     nail=(1.-smoothstep(-aa,aa,sd+.019*pores))*dorsal;
     float border=(1.-smoothstep(.0,.118+aa,abs(sd-.034+.037*pores)))*dorsal;
     float moon=1.-smoothstep(.052,.227+aa,t+.166*x*x+.035*x+.033*pores+.019*bias);
     float edge=smoothstep(.852-.21*aa,.934+.22*aa,arc+.041*pores+.019*bias+.02*sin(7.*x+uv.x));
     float pressure=1.-smoothstep(.07,.82,length(vec2(.83*x,2.77*(t-.68))));
     vec3 pink=vec3(.536,.246,.158)*(1.+vec3(.059,.104,.138)*pores);
     vec3 plate=mix(pink,vec3(.617,.347,.237),moon+.26*pressure);
     plate=mix(plate,vec3(.756,.54,.381),edge);
     float phase=10.4*x+.41*t;
     float ridge=(noise(vec2(phase,.728*t+uv.x*12.))- .5)*(1.-smoothstep(.156,.51,fwidth(phase)));
     plate*=1.+ridge*.021;
     keratin=nail*(1.-.46*moon-.17*edge);
     // Pinker pulp, warm sidewalls and slightly pale contact patches.
     albedo*=1.-tip*vec3(.013,.109,.126);
     albedo=mix(albedo,plate,nail)*(1.-border*vec3(.13,.185,.224));
     float u=uv.y;
     if(reach){
       float base=uv.x<1.5?.093:uv.x<2.5?.094:uv.x<3.5?.091:.085;
       float span=uv.x<1.5?.082:uv.x<2.5?.089:uv.x<3.5?.083:.068;
       u=thumb?(dot(p.xy,vec2(.65,.76))-.052)/.066:(p.y-base)/span;
       float contact=fx==${Fx.WindowHand}?paneHand.w*step(uv.x,1.5)*tip:0.;
       albedo*=1.-vec3(.031,.135,.158)*contact;
       oil-=.22*contact;
     }
     float joint;
     if(thumb)joint=u-(fx==${Fx.PrintGrip}?.708:.647);
     else if(reach)joint=u-(u<.615?.478:.737);
     else if(holding)joint=u-(u<.64?.521:.773);
     else joint=(u-(u<5.?3.:7.))*.091;
     // Interrupted short wrinkles fan out from the joint, leaving the
     // sides clear. The central fold changes direction across a knuckle.
     joint+=.017*blush+.007*pores+.022*radial.x*radial.x-.007;
     float d=abs(joint);
     float broad=1.-smoothstep(.015,.083,d);
     float footprint=max(.0001,fwidth(joint));
     float line=1.-smoothstep(.0012,.0089+footprint*.57,d);
     float fine=1.-smoothstep(.0,.0057+footprint*.46,abs(d-.017+.007*radial.x));
     line*=.009/(.009+footprint*.49);
     fine*=.006/(.006+footprint*.41);
     float branches=.61+.34*sin(8.*radial.x+1.6*pores+uv.x)+.31*blush;
     fold=(.65*line+.52*fine*branches+.213*broad)*(1.-nail)*(.14+.86*abs(radial.y));
     albedo*=1.-vec3(.156,.255,.317)*fold+vec3(.0,.08,.113)*broad*(1.-nail);
     relief=.00017*nail-.000071*border-.000107*fold+.000003*ridge*nail;
   }
   if(reach){
     float span=smoothstep(.011,.078,p.y);
     float phase=(p.x-.0094)/(.012+.008*span);
     float ridge=square(.5+.5*cos(6.283185*(phase+.077*blush)));
     float dorsal=smoothstep(.015,.033,p.z)*span*(1.-smoothstep(.087,.098,p.y));
     float knuckle=1.-smoothstep(.001,.024,abs(p.y-.089+.07*abs(p.x)));
     albedo*=1.+dorsal*((ridge-.69)*.248+vec3(.037,-.031,-.052)*knuckle*ridge);
     albedo*=1.-knuckle*vec3(.044,.109,.137);
     if(!digit){
       // The metacarpal tendons recede together at the wrist. A narrow
       // blue-green vein forks toward two knuckles just below the skin.
       float a=p.x+.002+.004*sin(p.y*86.)+.00064*blush;
       float b=p.y-.041;
       float vessel=min(abs(a+.208*b),abs(a-.557*b)+max(.0,-b));
       float vein=1.-smoothstep(.00032,.0024+.26*pitch,vessel);
       vein*=dorsal*smoothstep(.008,.025,p.y)*(1.-smoothstep(.049,.082,p.y));
       albedo*=1.-vein*vec3(.127,.049,.008);
       relief+=.000075*vein+.00019*ridge*dorsal;
     }
     albedo*=.64+.36*smoothstep(-.002,.027,p.y);
   }else if(fx==${Fx.PrintGrip}){
     // The cuff blocks illumination at the heel and curled fingers cast
     // a soft shadow into the hollow of the palm.
     albedo*=.48+.52*smoothstep(.0,.039,length(p-vec3(-.112,-.113,.047)));
     if(!digit){
       float contact=length((p.xy-vec2(-.047,-.082))*vec2(.86,1.));
       albedo*=.61+.39*smoothstep(.009,.049,contact);
       // The thumb mound and knuckles compress the hollow between them.
       float a=.707*(p.x+p.y+.225), b=.707*(p.y-p.x);
       float crease=min(abs(b-.002-14.*square(a-.034)+.00061*blush),abs(a-.071-.18*b));
       crease=1.-smoothstep(.00016,.00088,abs(crease+.00029*pores));
       crease*=smoothstep(.008,.04,a)*(1.-smoothstep(.011,.029,abs(b)))*(.77+.47*blush);
       albedo*=1.-vec3(.104,.168,.192)*crease;
       relief-=.000099*crease;
     }
   }
   albedo*=vec3(.873,.917,.921)+vec3(.119,.201,.226)*blush+.157*pores;
   slope*=mix(.52,.079,nail);
   rough=mix(.546,.262,keratin)+.106*oil+.096*blush+.041*pores+.063*fold-.024*tip;
   // Convert sub-millimetre relief gradients into a world-space normal.
   // Keep the correction small on edge-on skin and unresolved details.
   vec3 rx=cross(sy,N0),ry=cross(N0,sx);
   float det=dot(sx,rx);
   vec3 grad=rx*dFdx(relief)+ry*dFdy(relief);
   grad*=sign(det)/max(1e-11,max(abs(det),2.7*length(grad)));
   N0=normalize(N0-grad*(1.-smoothstep(.0004,.0016,pitch)));
`;

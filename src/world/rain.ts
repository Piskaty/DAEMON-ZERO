// Glass is shaded at the real surface. Drops move in pane coordinates,
// while rain in the street is evaluated on three planes behind that point.
export const rain = `
uniform sampler2D runoff;
vec4 rivulets(vec2 p,out float wake){
 vec2 st=p*vec2(.1,.4);
 vec3 h=texture(runoff,st).rgb;
 wake=h.g;
 // The height derivative captures the joined outline of merging drops.
 float dx=textureOffset(runoff,st,ivec2(-1,0)).r-textureOffset(runoff,st,ivec2(1,0)).r;
 float dy=textureOffset(runoff,st,ivec2(0,-1)).r-textureOffset(runoff,st,ivec2(0,1)).r;
 vec2 slope=vec2(dx,dy);
 float cap=smoothstep(.04,.37,h.r);
 float rim=smoothstep(.21,.89,length(slope))*cap;
 float caustic=rim*max(0.,dot(slope,vec2(.31,-.88)));
 float gleam=(1.-smoothstep(.0,.42,length(slope-vec2(-.34,.44))))*cap;
 return vec4(slope*(.61+cap),cap+.23*wake,caustic*.76+gleam*.95+h.b*.037);
}
vec4 beads(vec2 p,float t,float slide){
 float lane=floor(p.x);
 float seed=hash(vec2(lane,17.6));
 // Gravity overcomes surface tension in short runs separated by hangs.
 float a=t*(.39+seed*.53)+58.*seed;
 float phase=a+.147*sin(a*6.28318);
 p.y+=seed*39.+slide*phase;
 vec2 id=floor(p);
 float h=hash(id);
 vec2 q=fract(p)-.5;
 q.x+=(hash(id+7.)-.5)*.57+slide*(sin(p.y*8.+seed*83.)*.045+sin(p.y*19.+h)*.019);
 q.y+=(hash(id-3.)-.5)*.36;
 q.y*=1.+slide*3.86;
 float size=.018+.115*h*h;
 // Capillary beads flatten against the pane. Running drops neck towards
 // the trail and shed small, irregular satellites as they accelerate.
 q.x+=q.y*(h-.52)*.28;
 q.y*=.87+.37*hash(id+11.);

 vec2 k=q/size;
 float tail=slide*(1.-smoothstep(.056,.41,abs(k.x)))*smoothstep(.0,.84,k.y)*(1.-smoothstep(2.,11.,k.y));
 k.y*=mix(1.,.72+.1*sin(a*6.28318),slide);
 k.x*=1.+slide*.22*clamp(k.y,-.89,1.);
 float d=length(k);
 d+=.047*sin(4.*k.x+h*13.)*sin(3.*k.y+seed*9.);

 float aa=clamp(.65*fwidth(d),.09,.53);
 float mask=(1.-smoothstep(1.-aa,1.+aa,d))*step(.26,h);
 float rim=smoothstep(.57,.98,d)*mask;
 float glint=1.-smoothstep(.031,.236+aa*.4,length(k-vec2(.31-.7*seed,.48)));
 float sparkle=glint*mask*smoothstep(.33,.9,h);
 float caustic=rim*sat(-k.y+.52*k.x)*(.28+.56*seed);
 return vec4(k*mask*(.46+.57*d)+vec2(k.x*tail,.0),mask+.44*tail,sparkle+caustic);
}

float falling(vec2 p,float layer,float t){
 // Vary trajectory with distance and gusts. A drop retains its own speed,
 // width and shutter length for the entire fall.
 float gust=.032*sin(t*.71+layer*2.7)+.018*sin(t*1.72);
 p.x+=p.y*(weather.z*.65+gust+.019*layer);
 p.x*=16.+layer*3.;
 float column=hash(vec2(floor(p.x),layer*61.));
 p.y=p.y*(2.63+layer*.52)+t*(6.+10.*column+layer*1.81)+column*72.;
 vec2 cell=floor(p);
 float id=hash(cell);
 vec2 q=fract(p)-.5;
 q.x+=(hash(cell+7.)-.5)*.69;
 q.y+=(hash(cell+3.)-.5)*.42;
 float lengthY=.051+id*id*.262;
 float widthX=.007+.025*column;
 float px=clamp(fwidth(p.x)*.58,.009,.29);
 float stripe=(1.-smoothstep(max(.0,widthX-px),widthX+px,abs(q.x)))*min(1.,widthX/px);
 stripe*=1.-smoothstep(.0,lengthY,abs(q.y));
 return stripe*smoothstep(.67-weather.x*.42,.97,id);
}
vec4 wetGlass(vec3 n,vec3 v,vec2 st,float yard){
 bool frontPane=abs(N.z)>.5;
 vec2 p=vec2(frontPane?P.x:P.z,P.y);
 float clear=1.-wipe*(1.-smoothstep(.19,.325,length(P-clearSpot)));
 float wet=weather.x*clear;
 vec2 wetUV=p+vec2(.0031,-.0056)*(noise(p*29.)-.5);
 float wake=0.;
 vec4 drop;
 if(detail>=.72){
   drop=rivulets(vec2(frontPane?p.x+4.:p.x+11.01,p.y-.53),wake);
   // Sub-millimetre beads pinned to dust fade where a run has cleaned
   // the pane. Their contrast drops off below a pixel, preventing shimmer.
   float clearPath=1.-smoothstep(.0,.41,wake);
   float far=1.-smoothstep(.0012,.0061,length(fwidth(p)));
   drop+=clearPath*(beads(wetUV*32.4,time,0.)*.83+
      beads(wetUV*64.2+41.,time,.0)*.62+(detail>=.8?beads(p*107.+4.,time,.0)*.39:vec4(0.)))*(.32+.68*far);
 }else{
   drop=beads(wetUV*vec2(13.1,2.7),time,1.);
   drop+=beads(wetUV*35.4,time,0.)*.7;
 }
 float seam=frontPane?abs(fract(p.x/1.6)-.5)*1.6:abs(fract((p.x+2.515)/.95)-.5)*.95;
 float dust=noise(p*vec2(51.,3.))*noise(p*6.);
 float edge=exp(-max(0.,min(seam,min(abs(p.y-2.51),p.y-.56)))*11.);
 float micro=noise(p*vec2(222.,42.));
 float mist=smoothstep(.36,.82,noise(p*vec2(3.2,1.4))+.24*dust+.19*micro);
 float fog=clear*(.004+dust*.071+.043*mist+edge*(.087+.268*dust+.049*micro))*
      (weather.y+weather.x*.4)*(1.-smoothstep(.0,.49,wake));
 // The long traces behind old drops have a narrower specular edge.
 vec2 flow=p*vec2(37.,.93);
 flow.x+=.12*sin(flow.y*9.+floor(flow.x)*6.)+.075*sin(flow.y*31.);
 float trail=smoothstep(.43,.88,noise(vec2(floor(flow.x),flow.y+time*.115)))*
   (1.-smoothstep(.019,.084,abs(fract(flow.x)-.5)));
 drop.x+=trail*.18;
 drop.w+=trail*.056;
 float fres=square(1.-abs(dot(n,v)));
 float streak=0.;
 vec2 dir=vec2(frontPane?v.x:v.z,v.y)/max(.21,abs(dot(n,v)));
 for(int i=1;i<=3;i++){
   if(detail<.8&&i==3)break;
   float z=float(i);
   vec2 world=p-dir*(z*z*.59);
   streak+=falling(world,z,time)*(.72-.088*z);
 }
 // Keep both samples inside the padding used in windowRects.
 vec2 bend=clamp(drop.xy*wet,vec2(-1.),vec2(1.))*vec2(.009,.013);
 vec3 ref=texture(mirror,st+bend).rgb;
 float k=(.152+.34*fres+.53*(1.-yard))*(1.-.52*max(v.y,0.)*yard)*float(frontPane)*(1.-dawn*.67);
 vec3 water=vec3(.49,.74,.92)*(.16+yard*.84);
 // Streaks are brightest across the lit platform fascia. Keep them out
 // in the street, so wiping the window only changes the surface water.
 if(frontPane){
   vec2 station=p-dir*8.6;
   float strip=exp(-abs(station.y-1.42)*.77);
   float sign=exp(-length((station-vec2(1.84,2.1))*vec2(.26,.64)));
   water+=power.x*(vec3(.12,.25,.32)*strip+vec3(.75,.16,.031)*sign*(1.-fixedSign));
 }
 vec3 additive=ref*k+water*(fog+streak*.74*weather.x);
 vec3 highlights=water*.89+vec3(.38,.143,.044)*switched*power.w;
 additive+=wet*(drop.w*highlights*.67+.22*drop.z*ref);
 float alpha=clamp(k+fog+(.22*drop.z+.19*max(0.,drop.y))*wet,.01,.9);
 if(refractGlass){
   vec3 through=texture(backdrop,st-bend).rgb;
   vec3 glint=texture(backdrop,st+bend*2.1).rgb;
   additive+=wet*(glint*glint*(.68*drop.w+.192*drop.z)+through*streak*.87);
   // Diffuse bright shapes in the condensation around the gasket.
   if(fog>.028){
     vec2 offset=vec2(.004,.006)*min(1.,fog*8.);
     vec3 blur=texture(backdrop,st-offset).rgb+texture(backdrop,st+offset).rgb+
       texture(backdrop,st+offset*vec2(-1,1)).rgb+texture(backdrop,st+offset*vec2(1,-1)).rgb;
     through=mix(through,blur*.25,smoothstep(.028,.21,fog));
   }
   return vec4(through*(1.-alpha)+additive,1.);
 }
 return vec4(additive/alpha,alpha);
}
`;

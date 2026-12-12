// World-space condensation with two bead sizes, gravity trails and
// wind-blown rain at several distances behind the actual plane of glass.
export const rain = `
vec4 droplets(vec2 p,float t,float moving){
 float column=hash(vec2(floor(p.x),17.6));
 p.y+=column*29.+moving*(t*(.26+column*.57)+.11*sin(t*3.+column*52.));
 vec2 cell=floor(p);
 float seed=hash(cell);
 vec2 q=fract(p)-.5;
 q.x+=(hash(cell+7.)-.5)*.62+moving*sin(q.y*13.+seed*14.)*.026;
 q.y+=(hash(cell-2.)-.5)*.43;
 q.y*=mix(1.,3.7,moving);
 float size=.045+.114*seed*seed;
 vec2 k=q/size;
 float tail=moving*(1.-smoothstep(.0,.33,abs(k.x)))*smoothstep(.0,.8,k.y)*(1.-smoothstep(.7,6.,k.y));
 k.y*=mix(1.,.76,moving);
 float d=length(k);
 float mask=(1.-smoothstep(.74,1.08,d))*step(.29,seed);
 float rim=smoothstep(.53,.98,d)*mask;
 float glint=1.-smoothstep(.04,.31,length(k-vec2(-.26,.51)));
 // xy surface gradient, z lens coverage, w highlight on the lower lip.
 return vec4(k*mask+vec2(k.x*tail,.0),mask+.36*tail,mask*glint+rim*sat(.28-k.y)*.71);
}
vec4 wetGlass(vec3 n,vec3 v,vec2 st,float yard){
 bool frontPane=abs(N.z)>.5;
 vec2 p=vec2(frontPane?P.x:P.z,P.y);
 float clear=1.-wipe*(1.-smoothstep(.2,.35,length(P-clearSpot)));
 float wet=weather.x*clear;
 vec4 drop=droplets(p*vec2(12.,2.46),time,1.);
 drop+=droplets(p*31.7,time,0.)*.63;
 if(detail>=.8)drop+=droplets(p*vec2(22.7,4.59)+9.3,time*1.24,1.)*.61;
 float seam=frontPane?abs(fract((p.x+.8)/1.6)-.5)*1.6:.55;
 float dust=noise(p*vec2(51.,3.))*noise(p*6.);
 float edge=exp(-max(0.,min(seam,min(abs(p.y-2.51),p.y-.56)))*11.);
 float fog=clear*(.019+dust*.088+edge*(.09+.18*dust))*(weather.y+weather.x*.4);
 float streak=0.;
 for(int i=1;i<=3;i++){
   if(detail<.8&&i==3)break;
   vec2 r=p+vec2(frontPane?-v.x:-v.z,-v.y)*float(i)*.67;
   r.x+=r.y*weather.z;
   r=r*vec2(28.,3.7)+vec2(float(i)*55.,time*(5.+float(i)));
   vec2 q=fract(r)-.5;
   streak+=step(.827,hash(floor(r)))*(1.-smoothstep(.005,.046,abs(q.x)))*(1.-smoothstep(.02,.45,abs(q.y)));
 }
 float fres=square(1.-abs(dot(n,v)));
 vec2 bend=drop.xy*vec2(.007,.012)*clear;
 vec3 ref=texture(mirror,st+bend).rgb;
 float k=(.175+.37*fres+.47*(1.-yard))*(1.-.52*max(v.y,0.)*yard)*float(frontPane)*(1.-dawn*.67);
 vec3 water=vec3(.55,.79,.919)*(.24+yard*.76);
 vec3 additive=ref*k+water*(fog+streak*.56*weather.x);
 additive+=wet*(drop.w*water*.93+.107*drop.z*ref);
 float alpha=clamp(k+fog+.19*drop.z*wet,.01,.9);
 if(refractGlass){
   vec3 through=texture(backdrop,st+bend*smoothstep(.0,.45,weather.x)).rgb;
   return vec4(through*(1.-alpha)+additive,1.);
 }
 return vec4(additive/alpha,alpha);
}
`;

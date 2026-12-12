// A room behind each lit bay. Use a short ray into the facade instead of a
// painted rectangle. The silhouettes shift against the frames on a walk past.
export const streets = `
vec3 skyline(vec3 ray,float yard){
 vec2 p=ray.xz/max(.125,ray.y+.09)+time*vec2(.004,.001);
 float cloud=noise(p*1.23)*.53+noise(p*2.7)*.29+noise(p*6.6)*.14+noise(p*13.4)*.04;
 float low=exp(-max(0.,ray.y)*3.3);
 vec3 night=mix(vec3(.002,.009,.021),vec3(.01,.108,.174),low);
 night*=.36+1.15*cloud;
 // Reflected glow on the bottom of the low cloud deck.
 night+=vec3(.161,.021,.015)*low*power.z*smoothstep(.35,.8,cloud)*exp(-abs(ray.x+.12)*3.6);
 vec3 sunrise=mix(vec3(.099,.205,.28),vec3(1.,.612,.331),low)*(.55+.97*cloud);
 return mix(night*(.21+yard),sunrise,dawn);
}
vec3 windows(vec3 n,float lit,vec3 v){
 bool frontFace=abs(n.z)>.5;
 vec2 a=vec2(frontFace?P.x:P.z,P.y);
 vec2 id=a/vec2(1.47,3.2);
 id.y+=.032;
 vec2 q=fract(id)-.5;
 vec2 room=floor(id)+floor(P.xz*abs(n.xz))*.31;
 float h=hash(room),seed=hash(room+5.);
 float row=hash(vec2(floor(id.y),floor(P.x*.045+P.z*.077)));
 float occupied=step(.51,h);
 if(fx==37&&op==10.&&P.x>22.)occupied=step(.53,fract(floor(id.y)*.17+floor(mod(time*.7,6.))*.17));
 vec2 size=vec2(.376,.285);
 if(fx==36){
   size=mix(size,vec2(.463,.34),step(.31,row));
   occupied=mix(occupied,step(.6,row),.42);
 }
 if(fx==37&&op==16.)occupied=mix(occupied,step(.44,sin(time*3.+mod(floor(id.x),3.)*(1.-beat)*2.1)),.86);
 if(fx==21&&id.x< -6.&&id.x> -9.&&floor(id.y)==0.)occupied=1.-abs(step(-8.,id.x)-step(.5,fract(time*.017)));
 vec2 margin=abs(q)-size;
 float opening=max(margin.x,margin.y);
 float win=1.-smoothstep(-.008,.009,opening);
 // Recesses, lintels, alternating brickwork and rain running off the sill.
 vec2 brick=a*vec2(2.5,7.5); brick.x+=floor(brick.y)*.5;
 float stain=noise(a*vec2(4.,.23));
 vec3 wall=C*C*(.057+.058*stain)*(.14+.86*lit+dawn);
 if(fx==21){
   vec2 grout=smoothstep(vec2(.433),vec2(.49),abs(fract(brick)-.5));
   wall*=.64+.81*hash(floor(brick))-.29*max(grout.x,grout.y);
 }
 wall*=.48+.52*smoothstep(.03,.13,opening);
 wall+=vec3(.029,.059,.071)*lit*(1.-smoothstep(.0,.018,abs(q.y+size.y+.017)))*step(abs(q.x),size.x+.03);
 vec2 ray=vec2(frontFace?v.x:v.z,v.y)/max(.21,dot(n,v))*vec2(.68,.313);
 vec2 back=q-ray*(.74+seed*.79);
 vec2 inner=q-ray*.19;
 float frame=step(.016,abs(q.x+.026))*step(.012,abs(q.y-.119));
 float louvre=step(.26,seed)*step(.15-.21*seed,q.y);
 float curtain=step(.55,seed)*smoothstep(.16,.29,abs(inner.x+.12*h));
 float blinds=mix(1.,.18+.59*step(.18,fract(P.y*6.)),louvre);
 float ceiling=smoothstep(.13,.25,back.y);
 float lamp=1.-smoothstep(.01,.048,abs(back.y-.197));
 lamp*=1.-smoothstep(.11,.35,abs(back.x+.146));
 float shelf=step(inner.y,-.097+.1*hash(floor(inner*vec2(9.,0.))+room));
 float shade=(.48+.94*ceiling+lamp*3.1+.36*noise(back*vec2(4.,1.)+room))*
   (1.-.88*shelf)*(1.-.71*curtain)*blinds;
 // Occasionally somebody passes between the curtains and the lamp.
 if(seed>.72&&fx==21){
   vec2 person=inner-vec2(sin(time*.28+h*271.)*.67,-.056);
   float shape=min(length(person*vec2(.52,1.))-.039,length((person+vec2(0.,.133))*vec2(.79,.49))-.088);
   shade*=.13+.87*smoothstep(-.014,.009,shape);
 }
 vec3 tint=mix(vec3(.128,.638,.983),vec3(1.,.494,.178),step(.717,h));
 if(seed<.19)tint=mix(vec3(.49,1.,.91),vec3(1.,.188,.044),step(.94,h));
 vec3 light=tint*lit*occupied*(.19+1.29*pow(h,6.))*shade*frame;
 vec3 glazing=vec3(.007,.026,.043)*stain*lit*(.35+.65*frame);
 light*=.42+.58*smoothstep(.0,.065,-opening);
 return mix(wall,light+glazing,win);
}
vec3 cityAir(vec3 light,vec3 v,float dist,float yard){
 float low=exp(-max(0.,P.y+5.)*.095);
 float drift=noise(P.xy*.113+vec2(.03,-.013)*time);
 float bank=smoothstep(.49,.98,weather.y)*smoothstep(15.,76.,dist)*(1.-smoothstep(7.,28.,P.y));
 float haze=1.-exp(-dist*(1.+bank*2.15)*(.0048+weather.y*.013)*(.7+low*(.56+.86*drift)));
 vec3 fog=vec3(.005,.074,.134)*(.11+yard)*(.76+.57*drift);
 fog+=vec3(.096,.012,.008)*power.z*exp(-.073*length(P.xy-vec2(-6.,21.)));
 // Light scattered around platform strips, the red letter board and Mercy.
 vec2 street=eye.xy-v.xy*(eye.z+13.)/max(.12,v.z);
 float line=exp(-abs(street.y-1.42)*2.14)*smoothstep(15.,17.,dist)*(1.-smoothstep(10.,14.,abs(street.x-2.)));
 fog+=vec3(.011,.38,.53)*line*power.x;
 float sign=length((street-vec2(1.84,2.1))*vec2(.39,.91));
 fog+=vec3(.66,.039,.006)*exp(-sign*1.72)*power.x*(1.-fixedSign);
 fog+=vec3(.012,.148,.165)*exp(-length(street-vec2(16.7,4.52))*.53)*power.z;
 fog=mix(fog,vec3(.66,.46,.32)+drift*.096,dawn);
 return mix(light,fog,haze*.94);
}
`;

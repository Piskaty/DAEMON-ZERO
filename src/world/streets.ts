import { vents } from './district';
import { trackHeight } from './space';
// A room behind each lit bay. Use a short ray into the facade instead of a
// painted rectangle. The silhouettes shift against the frames on a walk past.
export const streets = `
vec3 skyline(vec3 ray,float yard){
 vec2 p=ray.xz/max(.125,ray.y+.09)+time*vec2(.004,.001);
 float cloud=noise(p*1.23)*.53+noise(p*2.7)*.29+noise(p*6.6)*.14+noise(p*13.4)*.04;
 float low=exp(-max(0.,ray.y)*3.3);
 vec3 night=mix(vec3(.001,.006,.02),vec3(.045,.148,.253),low);
 night*=.14+1.5*cloud;
 night+=vec3(.012,.036,.091)*low*power.x*(.46+smoothstep(.26,.65,cloud));
 // Reflected glow on the bottom of the low cloud deck.
 night+=vec3(.058,.024,.009)*low*power.z*smoothstep(.35,.8,cloud)*exp(-abs(ray.x+.12)*3.6);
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
 float occupied=step(.52,h);
 // Warm, shorter windows in the low walk-ups under the roof antennas.
 bool walkup=fx==21 && (P.z> -19.8 || (P.z> -22.6 && P.x> -7.5 && P.x<1.));
 if(fx==37&&op==10.&&P.x>22.)occupied=step(.53,fract(floor(id.y)*.17+floor(mod(time*.7,6.))*.17));
 vec2 size=walkup?vec2(.283,.172):vec2(.316,.218);
 if(fx==36){
   size=mix(size,vec2(.406,.276),step(.62,row));
   occupied*=.23+.77*step(.29,row);
 }
 if(fx==37&&op==16.)occupied=mix(occupied,step(.44,sin(time*3.+mod(floor(id.x),3.)*(1.-beat)*2.1)),.86);
 if(fx==21&&id.x< -6.&&id.x> -9.&&floor(id.y)==0.)occupied=1.-abs(step(-8.,id.x)-step(.5,fract(time*.017)));
 vec2 margin=abs(q)-size;
 float opening=max(margin.x,margin.y);
 float win=1.-smoothstep(-.008,.009,opening);
 // Recesses, lintels, alternating brickwork and rain running off the sill.
 float stain=noise(a*vec2(4.,.23));
 vec3 tint=mix(vec3(.28,.557,.636),vec3(1.,.482,.142),step(.72,h));
 if(seed<.17)tint=mix(vec3(.55,.85,.82),vec3(1.,.27,.063),step(.94,h));
 if(walkup)tint=mix(vec3(.26,.65,.76),vec3(1.,.47,.125),step(.27,seed));
 vec3 wall=vec3(0.);
 if(win<.999){
   wall=C*C*(.057+.058*stain)*(.14+.86*lit+dawn);
   if(fx==21){
     vec2 brick=a*vec2(2.5,7.5); brick.x+=floor(brick.y)*.5;
     vec2 grout=smoothstep(vec2(.433),vec2(.49),abs(fract(brick)-.5));
     wall*=.64+.81*hash(floor(brick))-.29*max(grout.x,grout.y);
   }
   wall*=.48+.52*smoothstep(.03,.13,opening);
   wall+=vec3(.029,.059,.071)*lit*(1.-smoothstep(.0,.018,abs(q.y+size.y+.017)))*step(abs(q.x),size.x+.03);
   float lintel=exp(-19.*abs(q.y-size.y-.011))*smoothstep(-.03,.01,size.x-abs(q.x));
   wall+=tint*lit*occupied*lintel*.049;
   wall+=vec3(.018,.034,.047)*lit*weather.w*(.14+.38*seed)*smoothstep(.29,.47,q.y)*stain;
   wall*=.64+.36*smoothstep(.0,.055,abs(q.x+.492));
 }
 if(win<=.001)return wall;
 vec2 ray=vec2(frontFace?v.x:v.z,v.y)/max(.21,dot(n,v))*vec2(.68,.313);
 // Intersect a recessed box, sharing the camera ray at the reveal,
 // blinds, furniture and back wall. Each layer has different parallax.
 float end=.99+seed*1.72;
 vec2 farPlane=vec2(.997,.417)+sign(ray)*q;
 vec2 limit=farPlane/max(vec2(.001),abs(ray));
 float hit=min(end,min(limit.x,limit.y));
 vec2 back=q-ray*hit;
 vec2 inner=q-ray*.19;
 float frame=step(.016,abs(q.x+.026))*step(.012,abs(q.y-.119));
 float reveal=smoothstep(.0,.034,min(size.x-abs(inner.x),size.y-abs(inner.y)));
 float louvre=step(.26,seed)*step(.15-.21*seed,inner.y);
 float curtain=step(.55,seed)*smoothstep(.16,.29,abs(inner.x+.12*h));
 float blinds=mix(1.,.18+.59*step(.18,fract(inner.y*21.+h)),louvre);
 float ceiling=smoothstep(.22,.38,back.y);
 float panel=abs(fract(back.x*1.915)-.5);
 float lamp=(1.-smoothstep(.011,.043,abs(back.y-.232)))*(1.-smoothstep(.17,.357,abs(back.x+.146)));
 float tube=step(.411,back.y)*step(panel,.346)*(1.-smoothstep(.06,.172,abs(hit-end*.62)));
 vec2 desk=q-ray*min(hit,.35+.19*seed);
 float shelf=step(desk.y,-.097+.1*hash(floor(desk*vec2(9.,0.))+room));
 float screen=step(.66,seed)*step(abs(desk.x+.16),.183)*step(abs(desk.y+.037),.067);
 float shade=(.21+.53*ceiling+lamp*3.1+tube*3.8+.41*noise(back*vec2(4.,1.)+room))*
   (1.-.88*shelf)*(1.-curtain*(.61+.23*cos(84.*inner.x)))*blinds;
 shade*=mix(.67,1.,step(end,hit))*(.21+.79*reveal)*(1.-screen*.94);
 // Occasionally somebody passes between the curtains and the lamp.
 if(seed>.72&&fx==21){
   vec2 person=inner-vec2(sin(time*.28+h*271.)*.67,-.056);
   float shape=min(length(person*vec2(.52,1.))-.039,length((person+vec2(0.,.133))*vec2(.79,.49))-.088);
   shade*=.13+.87*smoothstep(-.014,.009,shape);
 }
 float h2=h*h;float h4=h2*h2;float h8=h4*h4;
 vec3 light=tint*lit*occupied*(.139+1.38*h8)*shade*frame;
 if(walkup)light*=2.15;
 // Some tenements have sodium walls and the occasional cool TV. Offices
 // have long ceiling fittings, a dark bank of cabinets and late cleaners.
 float tv=step(.81,seed)*step(.19,h)*step(h,.55);
 float flicker=.88+.12*sin((1.-calm)*time*2.7+h*21.);
 light+=vec3(.012,.112,.279)*tv*flicker*frame*blinds*lit*reveal*(.4+ceiling);
 float valance=1.-smoothstep(.0,.029,abs(inner.y-size.y+.052));
 light+=tint*valance*lit*occupied*reveal*frame*(.32+.51*seed);
 if(fx==36||fx==37){
   float roomLight=step(.68,row)*step(.39,seed);
   light+=lit*roomLight*vec3(.11,.29,.43)*reveal*frame*blinds*shade;
 }
 light+=vec3(.039,.24,.31)*screen*lit*occupied*blinds*frame*.61;
 vec3 glazing=vec3(.007,.026,.043)*stain*lit*(.35+.65*frame);
 // Narrow reflected strips travel across unoccupied windows as the viewer
 // moves. Broad fascia seams and uneven dirt distinguish the upper floors.
 vec3 reflected=reflect(-v,n);
 float rc=max(0.,cos(reflected.x*12.+reflected.y*.4));
 float rc2=rc*rc;float rc4=rc2*rc2;float rc8=rc4*rc4;
 float strip=rc8*rc8*rc2;
 glazing+=vec3(.015,.048,.067)*strip*lit*frame*(.13+.48*seed);
 light*=.42+.58*smoothstep(.0,.065,-opening);
 if(detail>=.8){
   // Wet glazing picks up the metro board and the train in long broken
   // strips. Keep all reflections on the same circuits as their sources.
   float path=(-12.93-P.z)/max(.21,reflected.z);
   vec2 reflectedAt=P.xy+reflected.xy*path;
   float rail=exp(-abs(reflectedAt.y-1.42)*.96)*smoothstep(.0,5.,path);
   float board=exp(-abs(reflectedAt.x-1.84)*.34);
   vec3 pigment=mix(vec3(.59,.072,.013),vec3(.072,.55,.72),fixedSign);
   glazing+=(vec3(.06,.14,.21)+pigment*board)*rail*frame*power.x*weather.w*(stain+.16);
 }
 return mix(wall,light+glazing,win);
}

// The platform is low enough that its tiled apron mirrors the canopy
// between trains. Break up the reflection at joints and in rippled water.
vec3 station(vec3 base,vec3 n,vec3 v,float lit){
 if(P.z< -12.7 && P.z> -17.2 && P.y<1.6){
    float bay=mod(P.x,4.)-2.;
    float overhead=(.21+.79*exp(-bay*bay*.37))/(1.+.21*square(P.z+13.05));
    float flood=exp(-abs(P.y-1.33)*.81);
    vec3 cyan=vec3(.063,.26,.29)*lit;
    base+=cyan*(.013+flood*.3)*overhead*smoothstep(.0,.54,1.58-P.y);
    if(n.y>.9 && P.y< -1.87 && P.y> -1.92){
      vec2 tile=P.xz*vec2(1.72,2.13);
      vec2 seam=smoothstep(vec2(.437),vec2(.499),abs(fract(tile)-.5));
      float oil=noise(P.xz*vec2(4.5,2.1));
      float puddle=noise(P.xz*vec2(7.,19.)+time*.24);
      float shadow=1.-.88*exp(-square(bay-.96)-square((P.z+14.37)*3.1));
      float reflected=exp(-abs(bay+.42*(oil-.5))*.89)*(.27+.77*puddle);
      base+=cyan*reflected*weather.w*.69;
      base*=shadow*(.66+.6*oil-.55*max(seam.x,seam.y));
      float hazard=step(P.z,-13.57)*step(-13.71,P.z)*step(.26,fract(P.x*5.-P.z*4.));
      base+=vec3(.48,.257,.034)*lit*hazard;
    }
    if(abs(P.z+14.39)<.36 && P.y<-.93 && P.y> -1.47){
      base*=.43+.75*smoothstep(.04,.087,abs(fract(P.x*3.)-.5));
    }
 }
 if(P.z> -10.16 && P.y< -2.61 && P.y> -3.58){
    float soot=noise(P.xy*vec2(13.1,.71));
    float tag=exp(-abs(mod(P.x+3.2,6.4)-3.2)*2.51-abs(P.y+3.02)*3.74);
    base*=.42+.85*soot;
    base+=vec3(.51,.21,.057)*tag*lit*soot;
 }
 return base;
}
vec3 trainShell(vec3 base,vec3 n,vec3 v,float lit){
 float height=P.y-${trackHeight};
 vec2 face=vec2(P.x-train,height);
 float streak=noise(face*vec2(23.,.86));
 float seam=smoothstep(.4,.487,abs(fract(face.x)-.5));
 float grime=noise(face*vec2(3.1,5.6));
 float coat=weather.w*(.14+.79*streak)*sat(n.z);
 float seal=exp(-abs(height+1.363)*35.);
 float reflection=exp(-abs(height+.374-.157*v.y)*7.31);
 vec3 sign=mix(vec3(.65,.053,.009),vec3(.04,.48,.54),fixedSign);
 float signal=exp(-abs(P.x+v.x*5.7-1.84)*.44-abs(height+1.72)*2.9);
 base*=.79+.41*grime-.16*seam-.36*seal;
 base+=lit*vec3(.22,.021,.004)*sat(C.r-C.b)*smoothstep(.0,.04,height+1.576);
 base+=lit*coat*(vec3(.053,.184,.198)*reflection+sign*signal*.26);
 // Fine cold reflections along the rolled steel edge, with the station
 // luminaires reflected in the shoulders between the doors.
 float rim=exp(-abs(height+.324)*52.)+.55*exp(-abs(height+1.396)*95.);
 float bay=abs(mod(P.x-v.x*.9,4.)-2.);
 base+=lit*coat*vec3(.36,.73,.77)*(.07+rim)*(.26+.74*exp(-bay*4.3));
 base+=lit*vec3(.058,.093,.092)*exp(-abs(height+1.69)*62.)*streak;
 return base;

}
// An oblique slice through hot exhaust. The root is fixed to the outlet,
// but the body expands and bends as it rises through the crosswind.
float exhaust(vec3 base,vec3 v,float dist){
 float along=(eye.z-base.z)/max(.09,v.z);
 vec2 p=eye.xy-v.xy*along-base.xy;
 if(along>dist+1.||p.y<0.||p.y>17.)return 0.;
 float h=p.y;
 float t=time*(1.-calm);
 p.x-=(.15-weather.z*.54)*h+.29*sin(t*.71-h*.75);
 float width=.65+h*.33;
 if(abs(p.x)>width*1.85)return 0.;
 vec2 f=(p-vec2(t*.28,t*1.12))*.65;
 float vapor=noise(f)*.59+.27*noise(f*2.7)+.14*noise(f*6.2);
 float plume=1.-smoothstep(.0,.56+vapor*1.11,abs(p.x)/width);
 return plume*(1.-smoothstep(3.,16.,h))*(.21+.84*vapor)*smoothstep(.0,.58,h);
}
vec3 cityAir(vec3 light,vec3 v,float dist,float yard){
 // Sample a drifting inversion layer along the view ray, independently of
 // the building's UVs. Close station signs stay legible in dense weather.
 float low=exp(-max(0.,P.y+5.)*.095);
 vec3 medium=eye-v*min(26.,dist*.64);
 vec2 q=vec2(medium.x+medium.z*.64,medium.y)*vec2(.079,.207);
 q+=vec2(.029,-.011)*time;
 float drift=.57*noise(q)+.29*noise(q*2.28)+.14*noise(q*5.2);
 float belt=exp(-abs(medium.y+1.5)*.136);
 float bank=smoothstep(.28,.92,weather.y)*smoothstep(12.,61.,dist)*belt;
 // Cold, dark air in the gap between the glass and station. Most of the
 // light carried by suspended water comes from the river behind the line.
 float density=.0038+weather.y*.013;
 float depthToBank=max(.0,dist-9.);
 float haze=1.-exp(-density*(.24*dist+depthToBank*(.37+low*(.42+.84*drift)+bank*(.43+drift*1.71))));
 float deep=smoothstep(22.,67.,dist);
 vec3 fog=mix(vec3(.002,.012,.038),vec3(.027,.121,.214),sat(drift*1.41+.22*belt-.29));
 fog+=vec3(.006,.061,.084)*deep*(.45+drift)*smoothstep(.0,.23,-v.y);
 fog*=.093+.94*yard;
 float glow=exp(-.073*length(P.xy-vec2(-6.,21.)));
 fog+=vec3(.042,.012,.006)*power.z*glow;
 // The red crown backlights the mist in front of the tower. Intersect
 // the viewing ray with the sign, not with the nearest wall or wire.
 vec2 crown=eye.xy-v.xy*(eye.z+63.32)/max(.18,v.z)-vec2(-5.,18.3);
 vec2 corona=max(abs(crown)-vec2(5.3,.86),vec2(0.));
 float scatterAtSign=exp(-length(corona*vec2(.19,.28)))*smoothstep(41.,64.,dist);
 fog+=vec3(.179,.023,.009)*power.z*scatterAtSign*(.41+drift)*(.41+.59*weather.x);
 fog+=vec3(.013,.054,.14)*yard*deep*(.41+drift);
 // Two layers of backlit haze give the cooler high-rises their own
 // depth behind the warm masonry and steel immediately across the line.
 float dusk=1.-dawn;
 vec2 skylineAt=eye.xy-v.xy*(eye.z+39.)/max(.18,v.z);
 float ridge=exp(-abs(skylineAt.y-10.)*.158);
 float clouds=noise(skylineAt*vec2(.13,.35)+time*.008*(1.-calm));
 float underglow=smoothstep(23.,58.,dist)*ridge*(.28+clouds*.82)*dusk;
 fog+=vec3(.046,.093,.203)*power.z*underglow;
 vec2 east=skylineAt-vec2(23.,8.);
 fog+=vec3(.26,.043,.018)*exp(-length(east)*.19)*power.y*underglow;
 vec2 facade=eye.xy-v.xy*(eye.z+23.5)/max(.18,v.z);
 float edgeLight=exp(-abs(facade.y-5.7)*.53)*exp(-abs(facade.x-10.74)*.68);
 fog+=vec3(.31,.106,.019)*edgeLight*power.y*dusk;
 float scatter=.0;
 if(detail>=.72 && v.z>.12 && dist>18.){
 ${vents.map((v) => 'scatter+=exhaust(vec3(' + v.map((x) => x.toFixed(3)).join(',') + '),v,dist);').join('\n')}
 }
 vec3 exhaustTint=vec3(.043,.164,.239)*(.19+.76*yard)+vec3(.154,.041,.013)*power.z;
 fog=mix(fog,exhaustTint,sat(scatter));
 haze=mix(haze,.89,sat(scatter*.82));
 // Searchlight cutting through the clouds above the viaduct. Occlude it
 // with closer silhouettes and keep its pivot on the roof of the plant.
 vec2 nearRay=eye.xy-v.xy*(eye.z+29.)/max(.18,v.z);
 vec2 beam=nearRay-vec2(4.21,3.8);
 float along=beam.y;
 float angle=.76*sin(time*.18*(1.-calm))-.41;
 float shaft=abs(beam.x-along*angle)/(.13+.098*max(.0,along));
 float cone=(1.-smoothstep(.0,1.24,shaft))*smoothstep(.0,.7,along)*(1.-smoothstep(3.,19.,along));
 fog+=vec3(.095,.33,.52)*cone*drift*power.z*smoothstep(29.,34.,dist);
 // Light scattered around platform strips, the red letter board and Mercy.
 vec2 street=eye.xy-v.xy*(eye.z+13.)/max(.12,v.z);
 float line=exp(-abs(street.y-1.42)*2.14)*smoothstep(15.,17.,dist)*(1.-smoothstep(10.,14.,abs(street.x-2.)));
 fog+=vec3(.006,.104,.126)*line*power.x;
 float sign=length((street-vec2(1.84,2.1))*vec2(.39,.91));
 fog+=vec3(.17,.043,.005)*exp(-sign*2.46)*power.x*(1.-fixedSign);
 fog+=vec3(.012,.148,.165)*exp(-length(street-vec2(16.7,4.52))*.53)*power.z;
 vec2 alertPoint=eye.xy-v.xy*(eye.z+18.4)/max(.1,v.z);
 float led=exp(-abs(alertPoint.x-19.14)*.72-abs(alertPoint.y-1.)*.14);
 fog+=vec3(.115,.023,.006)*led*power.z*smoothstep(20.,27.,dist);
 // Headlamps tint the low mist between the concrete arches.
 float cab=48.-mod(time*5.2,96.);
 float head=exp(-length((P.xz-vec2(cab-3.1,-8.13))*vec2(.47,.81)));
 fog+=vec3(.41,.69,.79)*head*yard*smoothstep(.0,5.,-P.y);
 fog=mix(fog,vec3(.66,.46,.32)+drift*.096,dawn);
 // Fluorescent spill in rain blown under the canopy. Each strip has
 // its own pool and a column of denser, turbulent mist below the lip.
 if(v.z>.18 && dist>8.){
   float t=(eye.z+12.97)/v.z;
   vec2 near=eye.xy-v.xy*t;
   float depth=1.36-near.y;
   float gate=smoothstep(t-1.,t+.04,dist)*smoothstep(-.037,.14,depth)*(1.-smoothstep(1.6,3.8,depth));
   float width=1.32+.14*depth;
   float apron=1.-smoothstep(width-.49,width+.46,abs(mod(near.x,4.)-2.));
   vec2 spray=near*vec2(2.4,.88)+time*vec2(.16,.61);
   float rain=noise(spray)*.37+noise(spray*2.7)*.14+.12;
   float cone=gate*apron*(1.-smoothstep(11.,14.,abs(near.x-2.)))*rain;
   light+=power.x*vec3(.041,.276,.417)*cone*(weather.x+weather.y)*exp(-1.11*max(0.,depth));
   // Light the wet air in front of the fixture as well as the surfaces
   // behind it. Clip the glow against the moving car and overhead cables.
   float span=abs(mod(near.x,4.)-2.);
   float bulb=smoothstep(t-.48,t-.04,dist)*(1.-smoothstep(1.02,1.66,span));
   bulb*=1.-smoothstep(12.,14.,abs(near.x-2.));
   light+=vec3(.059,.46,.538)*power.x*bulb*exp(-abs(depth)*10.6)*rain;
   // Light scattered by mist directly in front of the departure board.
   // The letters extinguish briefly when the line comes back online.
   vec2 panel=max(abs(near-vec2(1.84,2.112))-vec2(1.74,.19),vec2(0.));
   float veil=exp(-length(panel*vec2(1.7,2.63)))*smoothstep(t-.59,t-.06,dist);
   float reboot=1.-smoothstep(.02,.08,fixedSign)+smoothstep(.72,.93,fixedSign);
   vec3 tint=mix(vec3(.156,.032,.002),vec3(.002,.059,.071),fixedSign);
   light+=tint*power.x*reboot*veil*(.12+.32*weather.x+.54*rain);
 }
 // Near-field scattering from the glass tubes and spill onto the wet
 // brick. Extend the halo to the rooftop only along unoccluded rays.
 if(v.z>.18 && dist>12.){
   float t=(eye.z-coffeeHouse.z)/v.z;
   vec2 local=eye.xy-v.xy*t-coffeeHouse.xy;
   float radius=length(local);
   if(radius<6. && dist>t-.72){
     float nightPower=power.y*(1.-.91*dawn);
     float annulus=abs(radius-1.35);
     float fogging=.28+.64*weather.x+.52*drift;
     float plume=exp(-length((local-vec2(-.1,.58))*vec2(1.47,.9))*2.45);
     float cup=exp(-length((local-vec2(-.01,-.32))*vec2(.78,1.34))*2.36);
     vec3 rose=vec3(.94,.037,.014);
     vec3 spill=rose*(.56*exp(-annulus*7.)+.22*exp(-annulus*1.72));
     spill+=vec3(.073,.63,.85)*cup+vec3(.61,.146,.017)*plume;
     float falloff=smoothstep(t-.72,t-.11,dist);
     light+=spill*nightPower*falloff*fogging*.42;
   }
 }
 // Extinction must also dim the distant neon behind a bank of smog.
 // The local beacons stay hot but the surrounding advertising recedes.
 if(fx!=35 && fx!=48 && fx!=25 && fx!=26)
   light*=1.-deep*(.41+.31*weather.y)*(1.-dawn);
 float strength=max(light.x,max(light.y,light.z));
 float litFog=min(.135,strength*.051)*(1.-deep);
 return mix(light,fog,sat(haze*.966-litFog*min(1.,haze*2.)));
}
`;

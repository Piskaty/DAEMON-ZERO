import { Fx, M, Tile } from './mesh';
import { vents } from './district';
import { trackHeight } from './space';
import { platformEdge, platformHeight } from './railEvents';
// Geometry, wet road and headlight mist all use the same return portals.
export const cabPosition = '(96.-mod(time*5.2+48.,192.))';
// A room behind each lit bay. Use a short ray into the facade instead of a
// painted rectangle. The silhouettes shift against the frames on a walk past.
export const streets = `
// Across the river, light runs through banks of offices on one lease.
// The lifted blind, fluorescent strip and dark partitions are still large
// enough to resolve at 90 m. Skip the near apartment's furniture rays.
vec3 officeBank(vec2 a,vec3 n,vec3 v,float lit){
 float key=floor(dot(P.xz,n.xz)*3.1);
 vec2 p=a/vec2(1.49,3.2)+vec2(fract(key*.141),.023);
 vec2 cell=floor(p);
 vec2 q=fract(p)-.5;
 float seed=hash(vec2(key,cell.y));
 float pane=hash(cell+key);
 float suite=hash(vec2(floor((cell.x+seed*3.)*.28),cell.y+key));
 float broad=step(.49,fract(key*.719));
 float occupied=step(.65+.16*step(seed,.26),suite);
 float lightRow=step(.88,seed)*step(.25,suite);
 vec2 opening=vec2(.332+.078*broad,.19+.082*broad);
 vec2 mask=1.-smoothstep(opening-vec2(.044,.018),opening+vec2(.044,.022),abs(q));
 float frame=mask.x*mask.y;
 float shutter=mix(.22,1.,smoothstep(.0,.062,pane-.14-q.y));
 float strip=1.-smoothstep(.017,.046,abs(q.y-opening.y+.048));
 float shade=.74+.26*smoothstep(-.19,.18,q.y);
 float mullion=.44+.56*smoothstep(.017,.081,abs(q.x+.133));
 float divider=step(.75,pane)*step(.0,q.x)*step(q.y,.082);
 vec3 tint=mix(vec3(.32,.68,.91),vec3(.94,.508,.26),step(.74,fract(suite*6.+key*.076)));
 vec3 emission=tint*(occupied*.61+lightRow*.39)*(.26+.97*seed)*shutter;
 emission*=shade*mullion*(.19+strip*.91)*(1.-.84*divider);
 float ledge=smoothstep(.408,.482,-q.y);
 float side=.49+.51*abs(n.z);
 vec3 wall=C*C*(.12+.09*pane+.23*ledge)*side;
 vec3 sky=vec3(.026,.078,.118)*(.23+.68*side+.24*dot(v,n));
 vec3 glass=sky*(.5+.69*pane)+emission*3.1;
 return mix(wall,glass,frame)*lit+wall*dawn;
}

vec3 windows(vec3 n,float lit,vec3 v){
 bool frontFace=abs(n.z)>.5;
 vec2 a=vec2(frontFace?P.x:P.z,P.y);
 if(fx==${Fx.Office}&&dot(P.xz,P.xz)>1800.)return officeBank(a,n,v,lit);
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
 // Inset the atlas by a texel at each edge. Explicit LOD keeps adjacent
 // apartments separate even for fragments at a window boundary.
 float idRoom=floor(seed*16.);
 vec2 tile=vec2(mod(idRoom,4.),floor(idRoom*.25))*.25;
 vec2 desk=q-ray*min(hit,.35+.19*seed);
 vec2 furniture=textureLod(materials,vec3(tile+.125+clamp(desk,vec2(-.49),vec2(.49))*.238,${Tile.Rooms}.),0.).ba;
 vec2 wallLamp=textureLod(materials,vec3(tile+.125+clamp(back*vec2(.5,1.14),vec2(-.49),vec2(.49))*.238,${Tile.Rooms}.),0.).rg;
 float screen=furniture.y;
 float shade=(.09+.42*ceiling+.81*wallLamp.r+wallLamp.g*3.23)*(1.-furniture.x)*
   (1.-curtain*(.61+.23*cos(84.*inner.x)))*blinds;
 shade*=mix(.67,1.,step(end,hit))*(.21+.79*reveal);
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

// The two amber flats on West House run on different circuits. Keep the
// curtains, empty shelves and desk frame at distinct depths behind the
// window so the view shifts naturally across the sill.
vec3 westHouse(vec3 base,vec3 v){
 bool upper=fx==${Fx.Vacant};
 vec2 p=P.xy-vec2(10.67,upper?8.29:5.09);
 vec2 slope=v.xy/max(.32,v.z);
 vec2 cloth=p-slope*.13;
 vec2 room=p-slope*.71;
 float fold=cos(cloth.x*34.+.75*cloth.y);
 float gathered=smoothstep(.71,.81,abs(cloth.x+.061*cloth.y-.088));
 float fabric=mix(1.,.52+.22*fold,gathered);
 float blindY=upper?.203:.529;
 float blind=smoothstep(blindY,blindY+.023,cloth.y);
 fabric*=1.-blind*(.62+.23*cos(70.*cloth.y));
 float shade=.68+.29*room.y;
 if(upper){
   float shelving=step(.49,room.x)*step(room.y,.189);
   float back=step(.57,abs(room.x-.143))*step(room.y,-.32);
   shade*=1.-.71*max(shelving,back);
   shade+=.63*exp(-length((room-vec2(-.26,.29))*vec2(1.38,1.9)));
 }else{
   float desk=step(-.431,room.x)*step(room.y,-.274);
   float monitor=step(abs(room.x-.176),.214)*step(abs(room.y+.084),.134);
   float stem=step(abs(room.x-.176),.029)*step(room.y,-.107);
   shade*=1.-.89*max(max(desk,monitor),stem);
   shade+=.71*exp(-length((room-vec2(.73,.071))*vec2(1.8,2.1)));
 }
 vec2 frame=smoothstep(vec2(.0),vec2(.084),vec2(1.28,.765)-abs(p));
 float wet=noise(P.xy*vec2(41.,2.8));
 return base*shade*fabric*(.26+.87*frame.x*frame.y)*(.9+.16*wet)
   +vec3(.014,.036,.048)*weather.w*power.x*wet;
}

// Ribbed cast glass at the exchanger control room. Each hollow block
// distorts the light behind it. Retain the joints when the lamps come on.
vec3 exchangeWindow(vec3 n,vec3 v,float lit,float mark){
 vec2 p=uv*vec2(16.,10.);
 vec2 q=fract(p)-.5;
 float variation=hash(floor(p));
 vec2 pixel=fwidth(p);
 float aa=clamp(.53*max(pixel.x,pixel.y),.016,.26);
 float distanceToJoint=.5-max(abs(q.x),abs(q.y));
 float pane=smoothstep(.047-aa,.047+aa,distanceToJoint);
 float bevel=1.-smoothstep(.067,.142+aa,distanceToJoint);
 float flute=.5+.5*cos(q.x*31.+q.y*2.+variation*6.);
 flute=mix(flute,.5,smoothstep(.04,.18,aa));
 vec3 ref=reflect(-v,n);
 float bend=ref.x+.054*(flute-.5)+.22*bevel*q.x;
 float strip=exp(-19.*abs(bend-.146+.23*ref.y));
 float grime=noise(P.xy*vec2(4.6,.6));
 float edge=smoothstep(.0,.13,min(uv.y,1.-uv.y));
 vec3 joint=vec3(.011,.026,.034)*(.18+.76*lit+dawn);
 vec3 prism=vec3(.059,.186,.228)*(.41+.72*variation)*(.21+.46*edge);
 prism+=vec3(.148,.283,.292)*strip*(.25+.46*flute);
 prism*=.68+.46*grime+.28*bevel;
 vec3 coil=vec3(3.28,1.52,.47)*(.76+.33*variation+.21*flute);
 coil*=1.08-.54*dot(q,q)-.33*bevel;
 return joint+pane*(prism*(lit+.14*dawn)+coil*lit*mark);
}

// The platform is low enough that its tiled apron mirrors the canopy
// between trains. Break up the reflection at joints and in rippled water.
vec3 station(vec3 base,vec3 n,vec3 v,float lit){
 if(P.z< -12.7 && P.z> -17.2 && P.y<1.6){
    float bay=mod(P.x,4.)-2.;
    // The fluorescent strips are 2.62 m across. Distance is measured
    // from the closest point on the strip to each pillar and seat.
    vec3 delta=vec3(clamp(bay,-1.31,1.31)-bay,1.36-P.y,-12.95-P.z);
    float d2=dot(delta,delta);
    float facing=sat(dot(n,delta)*inversesqrt(max(.001,d2)));
    float overhead=(.21+.79*facing)/(1.+.82*d2);
    vec3 cyan=vec3(.062,.336,.411)*lit;
    base+=cyan*overhead*smoothstep(.0,.33,1.55-P.y);
    if(n.y>.9 && P.y< -1.87 && P.y> -1.92){
      vec2 tile=P.xz*vec2(1.72,2.13);
      vec2 seam=smoothstep(vec2(.437),vec2(.499),abs(fract(tile)-.5));
      float oil=noise(P.xz*vec2(4.5,2.1));
      float puddle=noise(P.xz*vec2(7.,19.)+time*.24*(1.-calm));
      float shadow=1.-.88*exp(-square(bay-.96)-square((P.z+14.37)*3.1));
      float reflected=exp(-abs(bay+.42*(oil-.5))*1.68)*(.19+.92*puddle);
      base+=cyan*reflected*weather.w*(.51+.58*square(1.-v.y));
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
// Find the nearest heel strike to a point on the curved walking route.
// Evaporate the print into the next layer of rain independently of the
// character. Only the newly planted foot can displace a ring of water.
float wetPrint(vec2 p,float d,bool coat){
  float radius=coat?.65:.48, start=coat?1.45:.79;
  float stride=coat?1.27:1.355;
  float x=1.98-(coat?p.x:-p.x), z=p.y+10.65;
  float route=z;
  if(z>start)
    route=start+(x<radius?radius*atan(z-start,radius-x):1.57079633*radius+x-radius);
  float index=round(2.*(route/stride-.033));
  float strike=stride*(index*.5+.033);
  float age=(d-strike+.283*stride)/(coat?1.272:1.369);
  if(index<1.||age<.0||age>3.)return .0;
  vec3 root=footpath(strike,coat);
  float side=mod(index,2.)<.5?1.:-1.;
  vec2 stepPos=transpose(yawRail(root.z))*(p-root.xy)-vec2(.092*side,.052);
  vec2 shape=stepPos*vec2(12.,6.5);
  float depth=1.-smoothstep(.41,1.,dot(shape,shape));
  float wave=1.-smoothstep(.011,.043,abs(length(stepPos)-.48*age));
  return wave*(1.-smoothstep(.08,.388,age))-.58*depth*(1.-smoothstep(.184,2.95,age));
}
// A pair of doorways, cabin strips and headlamps reflected on the near
// platform. Reflect the eye across the slab and intersect the actual side
// of the passing train, so the reflections follow the viewpoint.
vec3 platformSurface(vec3 base,vec3 n,vec3 v,float lit){
  if(mat==${M.Glass}){
    // Inside the stairwell the handrail and treads run behind the
    // frames. Alternate direction on the return flights.
    bool end=abs(n.x)>.5;
    float z=end?P.z+8.561:abs(P.x)-16.65;
    float dx=end?v.z:v.x*sign(P.x);
    vec2 p=vec2(z,P.y+1.316)-vec2(dx,v.y)*.45/max(.31,dot(n,v));
    float flight=round(p.y/2.59);
    float local=p.y-flight*2.59;
    float rise=end?.0:mix(.55,-.55,mod(flight,2.))*p.x;
    float stepLine=local-floor(rise*6.)/6.+.42;
    float rail=abs(local-rise-.386);
    float bars=abs(fract(p.x*4.12)-.5);
    float block=max(1.-smoothstep(.021,.055,rail),
      step(local,rise+.39)*(1.-smoothstep(.03,.079,bars)));
    float shaft=.18+.82*smoothstep(-.043,.053,stepLine);
    float key=exp(-abs(local-.41)*7.)*(.44+.56*cos(p.x*2.1));
    float wet=noise(P.xz*32.+P.y);
    vec3 fill=mix(vec3(.089,.172,.181),vec3(.236,.137,.057),step(-1.28,flight));
    return base+lit*fill*(.39+.32*wet+key)*shaft*(1.-.84*block);
  }
  float bay=mod(P.x+2.,4.)-2.;
  float run=P.z+${-platformEdge};
  float sideOfTrain=P.x-train;
  float present=1.-smoothstep(15.71,15.92,abs(sideOfTrain));
  float head=sideOfTrain-15.91;
  float sweep=smoothstep(-.4,.74,head)*(1.-smoothstep(3.,10.,head));
  float white=sweep/(1.+.11*head*head+.87*run*run);
  vec3 ice=vec3(.21,.672,.81), amber=vec3(1.,.532,.179);
  vec3 lamp=vec3(1.,.854,.632)*white;
  if(n.y>.92&&abs(P.y+${-platformHeight})<.006){
    float t=time*(1.-calm);
    vec2 p=P.xz;
    float grit=noise(p*vec2(34.,61.));
    float water=weather.w*(.14+.88*smoothstep(.22,.72,noise(p*vec2(1.37,3.98))));
    vec2 tile=fract((p+vec2(.077,${-platformEdge}))*vec2(1.49,1.53));
    vec2 gap=smoothstep(vec2(.46),vec2(.5),abs(tile-.5));
    float seams=max(gap.x,gap.y);
    // Chipped platform paint, blister paving and the recessed drainage
    // channel. Blister highlights soften as they become subpixel.
    float nearEdge=1.-smoothstep(.365,.383,run);
    vec2 bumps=fract(vec2(P.x*16.,run*15.))-.5;
    float stud=(1.-smoothstep(.19,.317,length(bumps)))*step(.063,run)*nearEdge;
    float line=smoothstep(.482,.503,run)*(1.-smoothstep(.541,.565,run));
    float paint=smoothstep(.17,.61,grit+.29*noise(p*10.));
    base*=.43+.58*grit-.28*seams;
    base+=lit*vec3(.499,.229,.023)*paint*(nearEdge*(.73+.61*stud)+line*.93);
    float drain=step(2.16,run)*step(run,2.284);
    base*=1.-drain*(.34+.57*smoothstep(.34,.71,fract(P.x*15.)));
    base+=lit*ice*.104*(1.-.86*present);
    float pool=exp(-abs(bay)*1.79-abs(run-2.37)*2.71);
    base+=lit*ice*(.38+.69*water)*pool;
    // Only open apertures cast a warm wedge over the wet tactile strip.
    float door=mod(sideOfTrain,3.98)-1.99;
    float wedge=doors*present*(1.-smoothstep(.39*doors,.47+run*.48,abs(door)));
    float spill=wedge/(1.+run*run*.76);
    float oil=noise(p*vec2(8.,22.)+vec2(0.,t*.82));
    float ripple=noise(p*vec2(29.,64.)+vec2(t*.66,t*2.7));
    float jolt=(oil-.5)*.24+(ripple-.5)*.11;
    vec2 hit=P.xy+vec2(-v.x,v.y)*(P.z+10.236)/max(.21,v.z);
    hit+=vec2(jolt,jolt*.68);
    float rx=hit.x-train;
    float rz=hit.y+${-platformHeight};
    float opening=abs(mod(rx,3.98)-1.99);
    float inside=1.-smoothstep(15.56,15.98,abs(rx));
    float window=1.-smoothstep(.308,.495,abs(fract(rx+.5)-.5));
    float doorLight=doors*(1.-smoothstep(.301,.458,opening));
    float pane=window*smoothstep(.65,.94,rz)*(1.-smoothstep(1.58,1.74,rz));
    float glaze=(.09+.77*oil+.47*ripple)*water;
    float specular=.21+.71*pow(1.-sat(v.y),3.);
    vec3 shine=amber*(doorLight*(.72+exp(-abs(rz-1.756)*13.))+.55*pane);
    float warning=smoothstep(11.45,11.67,railTime)*(1.-smoothstep(13.13,13.43,railTime));
    shine+=vec3(.98,.185,.021)*warning*(1.+(1.-calm)*.74*sin(railTime*10.))*
      exp(-opening*4.68-abs(rz-1.83)*2.1);
    shine+=vec3(.84,.039,.004)*exp(-abs(rz-.625)*9.);
    shine+=ice*.34*exp(-abs(rz-1.878)*7.);
    shine*=inside*glaze*specular;
    base+=lit*(lamp*(.23+glaze)+amber*spill*(.48+.38*grit)+shine);
    vec2 puddle=p*vec2(3.65,4.307);
    float ringAge=fract(hash(floor(puddle))+t*1.573);
    float ring=length(fract(puddle)-.5);
    float rippleRing=(1.-smoothstep(.01,.058,abs(ring-.4*ringAge)))*(1.-ringAge);
    base+=lit*weather.x*rippleRing*(ice*.067+amber*spill*.31);
    if(railTime>7.21&&railTime<23.91){
      for(int person=0;person<2;person++){
        bool coat=person==0;
        float d=distanceWalked(coat);
        vec3 root=footpath(d,coat);
        vec2 delta=p-root.xy;
        if(abs(delta.x)>4.65)continue;
        float imprint=wetPrint(p,d,coat);
        base+=lit*water*imprint*vec3(.093,.18,.21)*(.14+.86*grit);
        base=max(vec3(.0),base);
        if(abs(delta.x)>2.48)continue;
        // A soft contact core under the body, tightening into the
        // planted heel. The lamp beyond the doors casts a longer shadow.
        float ao=.61*exp(-dot(delta,delta)*6.);
        float across=mod(root.x,3.98)-1.99;
        float spread=delta.x-delta.y*across/max(.47,root.y+10.72);
        float projected=exp(-square(spread*3.1)-square(delta.y-.381));
        ao=max(ao,.89*projected*wedge);
        for(int i=0;i<2;i++){
          float side=i==0?-1.:1.;
          vec4 foot=anklePose(d,coat,side);
          vec2 heel=transpose(yawRail(foot.w))*(p-foot.xy)-vec2(.0,.046);
          float contact=exp(-square(heel.x*9.)-square(heel.y*5.1));
          ao=max(ao,contact*(.94-.61*foot.z));
        }
        base*=1.-ao;
        // A reflected silhouette, softened and broken by surface water.
        float along=delta.y/max(.18,v.z);
        vec2 image=vec2(delta.x-v.x*along,along*v.y)+vec2(jolt,.59*jolt);
        float taper=mix(.255,.158,smoothstep(.0,.43,image.y));
        float silhouette=1.-smoothstep(.093,taper+.117,abs(image.x));
        silhouette*=smoothstep(-.05,.112,image.y)*(1.-smoothstep(1.47,1.79,image.y));
        base*=1.-min(.91,glaze*.92*silhouette);
        vec3 cloth=coat?vec3(.12,.063,.022):vec3(.012,.026,.041);
        base+=lit*water*cloth*silhouette*smoothstep(.56,.92,image.y);
      }
    }
    return base*(1.-.29*seams);
  }
  // Separation between the saturated steel lip and the painted girder,
  // under-deck sodium fixtures and the fine wet edges of the top rail.
  float scuff=noise(P.xy*vec2(7.21,2.03));
  float sodium=exp(-abs(P.y+2.431)*4.84-abs(bay)*2.);
  float strip=exp(-abs(P.y+.703)*28.);
  base*=.74+.49*scuff;
  base+=lit*(amber*(.195+.74*scuff)*sodium+lamp*.38);
  base+=lit*strip*(.14+.86*weather.w)*(.604+.57*scuff)*
    (ice*(.11+.42*exp(-abs(bay)*2.34))+amber*.21*present);
  base+=lit*vec3(.026,.078,.092)*exp(-abs(P.y+.973)*4.91-abs(bay)*3.77);
  return base;
}

vec3 wetClothing(vec3 n,vec3 v,vec3 albedo,float lit){
  vec3 amber=vec3(1.,.537,.213), ice=vec3(.23,.671,.89);
  float edge=pow(1.-sat(dot(v,n)),2.);
  float weave=noise(restP.xy*29.+restP.z*8.3);
  float door=mod(P.x,3.98)-1.99;
  vec3 key=vec3(-door,-.384-P.y,-10.26-P.z);
  float warm=doors/(1.+dot(key,key));
  float bay=mod(P.x+2.,4.)-2.;
  vec3 low=vec3(-bay,-.79-P.y,-7.64-P.z);
  float rim=.48*sat(dot(n,normalize(vec3(.32,.68,-.65))))+.57*edge;
  float awning=fx==${Fx.Courier}&&uv.x<4.?smoothstep(9.27,9.49,railTime):.0;
  float indirect=.12+.51*sat(n.y);
  vec3 sky=vec3(.56,.71,.83)*indirect*(1.-.58*awning);
  vec3 fill=ice*(.23+.82*sat(dot(n,normalize(low))))/(1.+.94*dot(low,low));
  vec3 colour=albedo*(sky*(.56+.86*dawn)+fill+amber*warm*(.62+2.5*sat(dot(n,normalize(key)))));
  float wrinkle=sin(restP.y*56.+restP.x*15.+weave*4.);
  colour*=.77+.39*weave+.084*wrinkle;
  colour+=rim*(ice*.137+amber*warm*.83);
  if(uv.x==.0){
    float seam=abs(restP.y-1.035);
    colour*=.71+.29*smoothstep(.0,.042,seam);
    colour*=1.-.39*smoothstep(1.27,1.458,restP.y);
  }
  if(mat==${M.Steel}){
    // Narrow bright edge on the wet umbrella shaft, including where it
    // passes in front of the dark jacket and the inter-car gangway.
    colour+=vec3(.315,.43,.476)*(.42+.68*edge);
  }
  if(mat==${M.Skin}){
    colour+=vec3(.123,.057,.024)*(.32+.68*sat(n.z));
    if(uv.x==3.){
      vec2 face=vec2(abs(restP.x),restP.y);
      float eyes=1.-smoothstep(.41,1.,length((face-vec2(.04,1.624))*vec2(38.,102.)));
      float brow=1.-smoothstep(.4,1.,length((face-vec2(.041,1.639))*vec2(32.,121.)));
      float lips=1.-smoothstep(.53,1.,length((face-vec2(.0,1.573))*vec2(31.,139.)));
      colour*=1.-(.88*eyes+.62*brow+.46*lips)*smoothstep(.113,.149,restP.z);
      colour*=.49+.51*smoothstep(1.507,1.584,restP.y);
    }
  }
  if(uv.x==4.){
    float glint=pow(sat(dot(normalize(v+vec3(.23,.76,-.77)),n)),24.);
    colour+=weather.w*vec3(.36,.488,.56)*(.47*glint+.23*edge)*weave;
  }
  return colour*(.067+.933*lit);
}

vec3 collectorSteel(vec3 base,vec3 n,vec3 v,float lit){
  float edge=pow(1.-sat(dot(n,v)),2.);
  float gap=abs(mod(P.x,4.)-2.);
  vec3 reflected=vec3(.106,.29,.357)*(.27+.89*exp(-gap));
  reflected+=vec3(.345,.099,.009)*exp(-abs(P.x-1.84)*.94);
  return base*(1.+.32*lit)+lit*reflected*(.101+.66*edge+.247*max(n.y,.0));
}

// The gap between the worn splice and the collector briefly lights the
// spray and steel around it. The ray only sees events ahead of a surface.
vec3 arcRadiance(vec3 n,vec3 v,float distanceToEye,vec3 albedo){
  vec3 ice=vec3(.408,.613,1.);
  vec3 toward=splice-P;
  float dist2=dot(toward,toward);
  float incident=sat(dot(n,normalize(toward)));
  vec3 bounce=ice*(albedo*(.46+incident*3.48)+vec3(.25*weather.w*max(n.y,.0)))/(.294+.48*dist2);
  float depth=(eye.z-splice.z)/max(.15,v.z);
  if(depth>distanceToEye+.12)return bounce;
  float dx=sparkAge()*collectorSpeed();
  vec2 q=eye.xy-depth*v.xy-splice.xy;
  vec2 shoe=vec2(dx-.066,-.066);
  float u=sat(dot(q,shoe)/max(.0001,dot(shoe,shoe)));
  float crackle=(noise(vec2(u*5.73,railTime*157.))-.5)*.046;
  float core=length(q-u*shoe+vec2(0.,crackle));
  float spray=noise(q*3.77+railTime*1.89);
  float halo=exp(-core*4.51)*(.27+spray)*(.14+.69*weather.x);
  return bounce+ice*(halo+exp(-core*21.84)*4.1)+vec3(17.,22.,37.)*exp(-core*57.);
}

vec3 trainShell(vec3 base,vec3 n,vec3 v,float lit){
 float height=P.y-${trackHeight};
 vec2 face=vec2(P.x-train,height);
 float streak=noise(face*vec2(23.,.86));
 float seam=smoothstep(.4,.487,abs(fract(face.x)-.5));
 float grime=noise(face*vec2(3.1,5.6));
 float coat=weather.w*(.14+.79*streak)*sat(n.z);
 float seal=exp(-abs(height+1.363)*35.);
 float reflection=exp(-abs(height+.374-.157*v.y)*8.71);
 vec3 sign=mix(vec3(.65,.053,.009),vec3(.04,.48,.54),fixedSign);
 float signal=exp(-abs(P.x+v.x*5.7-1.84)*.44-abs(height+1.72)*2.9);
 base*=.79+.41*grime-.16*seam-.36*seal;
 base+=lit*vec3(.22,.021,.004)*sat(C.r-C.b)*smoothstep(.0,.04,height+1.576);
 float bay=abs(mod(P.x-v.x*.9,4.)-2.);
 float fixture=.18+.82*(1.-smoothstep(.75,1.74,bay));
 base+=lit*coat*(vec3(.073,.236,.297)*reflection*fixture+sign*signal*.19);
 // Fine cold reflections along the rolled steel edge, with the station
 // luminaires reflected in the shoulders between the doors.
 float rim=exp(-abs(height+.324)*52.)+.55*exp(-abs(height+1.396)*95.);
 base+=lit*coat*vec3(.36,.73,.77)*(.05+rim)*(.16+.84*exp(-bay*3.1));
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
 q+=vec2(.029,-.011)*time*(1.-calm);
 float drift=.67*noise(q)+.33*noise(q*2.28);
 float belt=exp(-abs(medium.y+1.5)*.136);
 float bank=smoothstep(.28,.92,weather.y)*smoothstep(12.,61.,dist)*belt;
 // Cold, dark air in the gap between the glass and station. Most of the
 // light carried by suspended water comes from the river behind the line.
 float density=.0046+weather.y*.018;
 float depthToBank=max(.0,dist-9.);
 float haze=1.-exp(-density*(.17*dist+depthToBank*(.51+low*(.44+1.08*drift)+bank*(.49+drift*1.85))));
 float deep=smoothstep(22.,67.,dist);
 vec3 fog=mix(vec3(.008,.018,.028),vec3(.042,.092,.137),sat(drift*1.41+.22*belt-.29));
 fog+=vec3(.006,.061,.084)*deep*(.45+drift)*smoothstep(.0,.23,-v.y);
 fog*=.093+.94*yard;
 fog+=vec3(.69,.814,1.)*(storm.x+storm.y)*(.086+.167*drift);
 float glow=exp(-.073*length(P.xy-vec2(-6.,21.)));
 fog+=vec3(.042,.012,.006)*power.z*glow;
 // The red crown backlights the mist in front of the tower. Intersect
 // the viewing ray with the sign, not with the nearest wall or wire.
 if(dist>41.){
   vec2 crown=eye.xy-v.xy*(eye.z+63.32)/max(.18,v.z)-vec2(-5.,18.3);
   vec2 corona=max(abs(crown)-vec2(5.3,.86),vec2(0.));
   float scatterAtSign=exp(-length(corona*vec2(.19,.28)))*smoothstep(41.,64.,dist);
   fog+=vec3(.163,.029,.017)*power.z*scatterAtSign*(.41+drift)*(.41+.59*weather.x);
 }
 fog+=vec3(.013,.036,.064)*yard*deep*(.41+drift);
 // Two layers of backlit haze give the cooler high-rises their own
 // depth behind the warm masonry and steel immediately across the line.
 float dusk=1.-dawn;
 if(dist>23.){
   vec2 skylineAt=eye.xy-v.xy*(eye.z+39.)/max(.18,v.z);
   float ridge=exp(-abs(skylineAt.y-10.)*.158);
   float clouds=noise(skylineAt*vec2(.13,.35)+time*.008*(1.-calm));
   float underglow=smoothstep(23.,58.,dist)*ridge*(.28+clouds*.82)*dusk;
   fog+=vec3(.039,.086,.163)*power.z*underglow;
   vec2 east=skylineAt-vec2(23.,8.);
   fog+=vec3(.26,.043,.018)*exp(-length(east)*.19)*power.y*underglow;
 }
 vec2 facade=eye.xy-v.xy*(eye.z+23.5)/max(.18,v.z);
 float edgeLight=exp(-abs(facade.y-5.7)*.53)*exp(-abs(facade.x-10.74)*.68);
 fog+=vec3(.31,.106,.019)*edgeLight*power.y*dusk;
 float scatter=.0;
 if(detail>=.72 && v.z>.12 && dist>18.){
 ${vents.map((v) => 'scatter+=exhaust(vec3(' + v.map((x) => x.toFixed(3)).join(',') + '),v,dist);').join('\n')}
 }
 vec3 exhaustTint=vec3(.059,.174,.216)*(.19+.76*yard)+vec3(.154,.041,.013)*power.z;
 fog=mix(fog,exhaustTint,sat(scatter));
 haze=mix(haze,.89,sat(scatter*.82));
 // Searchlight cutting through the clouds above the viaduct. Occlude it
 // with closer silhouettes and keep its pivot on the roof of the plant.
 if(dist>29.){
   vec2 nearRay=eye.xy-v.xy*(eye.z+29.)/max(.18,v.z);
   vec2 beam=nearRay-vec2(5.61,11.98);
   float along=beam.y;
   float angle=.76*sin(time*.18*(1.-calm))-.41;
   float shaft=abs(beam.x-along*angle)/(.13+.098*max(.0,along));
   float cone=(1.-smoothstep(.0,1.24,shaft))*smoothstep(.0,.7,along)*(1.-smoothstep(3.,19.,along));
   fog+=vec3(.095,.33,.52)*cone*drift*power.z*smoothstep(29.,34.,dist);
 }
 // Light scattered around platform strips, the red letter board and Mercy.
 vec2 street=eye.xy-v.xy*(eye.z+13.)/max(.12,v.z);
 float line=exp(-abs(street.y-1.36)*2.74)*smoothstep(15.,17.,dist)*(1.-smoothstep(10.,14.,abs(street.x-2.)));
 line*=1.-.86*smoothstep(.91,1.94,abs(mod(street.x,4.)-2.));
 fog+=vec3(.006,.104,.126)*line*power.x;
 float sign=length((street-vec2(1.84,2.1))*vec2(.39,.91));
 fog+=vec3(.124,.032,.004)*exp(-sign*2.79)*power.x*(1.-fixedSign);
 fog+=vec3(.012,.148,.165)*exp(-length(street-vec2(16.7,4.52))*.53)*power.z;
 if(dist>20.){
   vec2 alertPoint=eye.xy-v.xy*(eye.z+21.52)/max(.1,v.z);
   float led=exp(-abs(alertPoint.x-19.14)*.72-abs(alertPoint.y-1.)*.14);
   fog+=vec3(.115,.023,.006)*led*power.z*smoothstep(20.,27.,dist);
 }
 // Headlamps tint the low mist between the concrete arches.
 if(P.y<0.){
   float cab=${cabPosition};
   float head=exp(-length((P.xz-vec2(cab-3.1,-8.22))*vec2(.47,.81)));
   head+=exp(-length((P.xz-vec2(bus+3.7,-6.257))*vec2(.43,.88)));
   fog+=vec3(.41,.69,.79)*head*yard*smoothstep(.0,5.,-P.y);
 }
 fog=mix(fog,vec3(.66,.46,.32)+drift*.096,dawn);
 // Fluorescent spill in rain blown under the canopy. Each strip has
 // its own pool and a column of denser, turbulent mist below the lip.
 if(v.z>.18 && dist>8. && (dist+1.)*v.z>eye.z+12.97){
   float t=(eye.z+12.97)/v.z;
   vec2 near=eye.xy-v.xy*t;
   float depth=1.36-near.y;
   float gate=smoothstep(t-1.,t+.04,dist)*smoothstep(-.037,.14,depth)*(1.-smoothstep(1.6,3.8,depth));
   float drop=max(0.,depth);
   float spread=.17+.32*drop;
   float streak=abs(mod(near.x-weather.z*.54*drop,4.)-2.);
   float apron=1.-smoothstep(1.31-spread,1.31+spread,streak);
   vec2 spray=near*vec2(2.4,.88)+time*vec2(.16,.61)*(1.-calm);
   float rain=noise(spray)*.44+noise(spray*2.7)*.18+.061;
   float cone=gate*apron*(1.-smoothstep(11.,14.,abs(near.x-2.)))*rain;
   // The lens of the tube is brightest down its centreline. Shallow
   // cones overlap at shoe level and leave a dark notch at the eaves.
   float shaft=(.19+.81*exp(-.95*streak*streak))/(1.+1.38*drop*drop);
   light+=power.x*vec3(.053,.334,.493)*cone*(weather.x+weather.y)*shaft;
   // Light the wet air in front of the fixture as well as the surfaces
   // behind it. Clip the glow against the moving car and overhead cables.
   float span=abs(mod(near.x,4.)-2.);
   float bulb=smoothstep(t-.48,t-.04,dist)*(1.-smoothstep(1.02,1.66,span));
   bulb*=1.-smoothstep(12.,14.,abs(near.x-2.));
   light+=vec3(.067,.454,.538)*power.x*bulb*exp(-abs(depth)*11.8)*rain;
   // Light scattered by mist directly in front of the departure board.
   // The letters extinguish briefly when the line comes back online.
   vec2 panel=max(abs(near-vec2(1.84,2.112))-vec2(1.74,.19),vec2(0.));
   float veil=exp(-length(panel*vec2(1.7,2.63)))*smoothstep(t-.59,t-.06,dist);
   float reboot=1.-smoothstep(.02,.08,fixedSign)+smoothstep(.72,.93,fixedSign);
   vec3 tint=mix(vec3(.108,.025,.002),vec3(.002,.046,.054),fixedSign);
   light+=tint*power.x*reboot*veil*(.08+.31*weather.x+.49*rain);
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
     light+=spill*nightPower*falloff*fogging*.35;
   }
 }
 // Extinction must also dim the distant neon behind a bank of smog.
 // The local beacons stay hot but the surrounding advertising recedes.
 if(fx==45)light*=.56+.16*fixedSign;
 if(mat==6)light*=1.-.31*dusk*smoothstep(13.,31.,dist);
 // Let the nearest office blocks bite into the inversion. Their shaded
 // returns take less of the blue skylight than the broad river faces.
 if(fx==${Fx.Office}&&dist>40.){
   float high=smoothstep(36.,79.,dist);
   fog*=1.-high*(.13+.28*abs(N.x))*(1.-dawn);
   haze*=1.-high*(.12+.09*abs(N.x))*(1.-dawn);
 }
 if(fx!=35 && fx!=48 && fx!=25 && fx!=26)
   light*=1.-deep*(.49+.32*weather.y)*dusk;
 float strength=max(light.x,max(light.y,light.z));
 float litFog=min(.135,strength*.051)*(1.-deep);
 return mix(light,fog,sat(haze*.966-litFog*min(1.,haze*2.)));
}
`;

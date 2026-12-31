import { handover } from './benchSeat';
import { benchShade } from './boardingShader';
import { Fx, M } from './mesh';
import { windowShader } from './windowShader';
import { witnessWindow } from './westHouse';
import { bridgeLights } from './mercy';
import { vents } from './district';
import { railFinish } from './railFinish';
import { platformEdge, platformHeight } from './railEvents';
import { trackHeight } from './space';
import { waitingDeck } from './stationFurniture';
// Geometry, wet road and headlight mist all use the same return portals.
export const cabPosition = '(96.-mod(time*5.2+48.,192.))';
// A room behind each lit bay. Use a short ray into the facade instead of a
// painted rectangle. The silhouettes shift against the frames on a walk past.
export const streets = `
// Signed profiles are evaluated in the local plane behind the glazing.
// The same metre scale applies to a window, coach or hospital corridor.
float strokeDistance(vec2 p,vec2 start,vec2 finish){
 vec2 v=finish-start;
 return length(p-start-v*sat(dot(p-start,v)/max(dot(v,v),.0001)));
}
float oval(vec2 p,vec2 radii){
 return (length(p/radii)-1.)*min(radii.x,radii.y);
}
${bridgeLights}
${windowShader}
${witnessWindow}
${railFinish}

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
    bool deck=n.y>.9 && abs(P.y+${-platformHeight})<.006;
    if(deck){
      vec2 tile=P.xz*vec2(1.72,2.13);
      vec2 seam=smoothstep(vec2(.437),vec2(.499),abs(fract(tile)-.5));
      float oil=noise(P.xz*vec2(4.5,2.1));
      float puddle=noise(P.xz*vec2(7.,19.)+time*.24*(1.-calm));
      float column=exp(-square(bay*3.1)-square((P.z+14.85)*3.3));
      float shadow=1.-.86*column;
      float support=abs(bay-.96);
      float x=P.x-bay;
      if(x<12.&&abs(x+2.)>1.){
        float shade=exp(-square(support)-square((P.z+14.37)*3.1));
        float foot=exp(-square((support-.723)*9.1)-square((P.z+14.354)*4.4));
        shadow*=1.-max(.81*shade,.95*foot);
      }
      if(P.x>1.3&&P.x<3.86&&passengerClock()<=${handover.covered}&&passengerStyle(passengerRun())>.0){
        float t=standTime();
        vec2 drift=P.xz-boardingHip(t).xz;
        shadow*=1.-.68*exp(-dot(drift,drift)*6.8);
        for(int i=0;i<2;i++){
          vec4 heel=boardingFoot(t,i==0?-1.:1.);
          vec2 heelAt=transpose(yawRail(heel.w))*(P.xz-heel.xy)-vec2(.0,.047);
          shadow*=1.-(.93-5.*heel.z)*exp(-square(heelAt.x*9.)-square(heelAt.y*5.));
        }
      }
      float reflected=exp(-abs(bay+.42*(oil-.5))*1.68)*(.19+.92*puddle);
      base+=cyan*reflected*weather.w*(.43+.58*square(1.-v.y));
      if(abs(x-6.)<1.){
        float lcd=exp(-square((bay-.764)*1.94)-square((P.z+13.628)*2.1));
        base+=lit*vec3(.034,.256,.153)*lcd*weather.w*puddle;
      }
      base*=shadow*(.66+.6*oil-.55*max(seam.x,seam.y));
      float strip=P.z+${-waitingDeck.front};
      float hazard=step(strip,-.45)*step(-.59,strip)*step(.26,fract(P.x*5.-strip*4.));
      float chipped=noise(P.xz*48.);
      base+=vec3(.48,.257,.034)*lit*hazard*smoothstep(.22,.62,chipped+.31*oil);
    }
    if(mat==${M.Wood}){
      // Worn teak with lighter end grain and dished board edges.
      bool seat=P.y< -1.341;
      float transverse=seat?(P.z+14.18)/.093:(P.y+1.28)/.099;
      float groove=abs(fract(transverse+.5)-.5);
      float grain=noise(vec2(.91*P.x,transverse*14.1));
      float lip=smoothstep(.251,.424,groove);
      float bolt=length(vec2(abs(bay-.96)-.723,.096*groove));
      float fastener=1.-smoothstep(.007,.015,bolt);
      float warp=.041*grain+.033*sin(P.x*3.4);
      float wear=exp(-square((abs(bay-1.)-.37+warp)*4.17));
      float varnish=(.49+.42*grain+.15*lip)*(1.-.53*fastener);
      vec3 teak=C*C*(.29+.17*n.y+.11*wear+.079*lip);
      base+=lit*teak*varnish;
      base+=cyan*(.081*weather.w*grain*(1.+lip)+fastener*.44);
      if(P.x< -4.1&&P.x> -5.9&&seat){
        vec2 paper=max(abs(P.xz+vec2(4.68,14.31))-vec2(.21,.175),vec2(.0));
        base*=1.-.78*exp(-dot(paper,paper)*318.);
      }
    }else if(mat==${M.Board}){
      vec2 paper=uv*vec2(3.,25.);
      float column=step(.127,fract(paper.x));
      float press=step(.35,fract(paper.y))*step(.15,hash(floor(paper)));
      float photo=step(1.,paper.x)*step(paper.y,7.);
      float fold=smoothstep(.63,.82,uv.y);
      float shade=exp(-length(P.xz+vec2(4.541,14.412))*11.);
      float ring=abs(length(P.xz+vec2(4.605,14.28))-.038);
      float stain=1.-smoothstep(.0,.014,ring);
      vec3 sheet=mix(vec3(.33,.31,.259),vec3(.226,.111,.038),stain);
      base+=lit*sheet*(1.-column*max(.48*press,.78*photo))*
        (1.-.31*fold-.62*shade);
    }else if(mat==${M.Steel}&&!deck){
      vec3 h=normalize(v+normalize(delta+vec3(.0,.001,.0)));
      float glint=pow(sat(dot(n,h)),22.);
      float rolled=pow(1.-sat(dot(v,n)),3.);
      float rough=noise(P.xy*vec2(51.,2.8));
      base+=cyan*(.69+.38*rough)*(.246*glint+.116*rolled);
      base+=lit*C*C*(.079+.064*rough)*(.69+.81*facing);
      float foot=exp(-square((P.z+14.35)*5.)-square((P.y+1.558)*5.));
      base+=cyan*.163*foot;
      float contact=exp(-abs(P.y+${-platformHeight})*13.);
      base*=1.-.68*contact;
    }else if(mat==${M.Enamel}){
      base+=lit*C*C*(.34+.16*facing+.117*weather.w*sat(n.y));
    }else if(mat==${M.Glass}){
      // Route diagram on the fare terminal. The cross at this stop
      // clears on the same reboot as the overhead service display.
      vec2 p=P.xy-vec2(6.764,-.192);
      float line=abs(p.y-.047*clamp((abs(p.x)-.068)/.051,.0,1.));
      vec2 node=vec2(mod(p.x+.045,.09)-.045,line);
      float path=1.-smoothstep(.003,.012,line);
      float stopMark=1.-smoothstep(.011,.018,length(node));
      vec2 leg=abs(p);
      float crossbar=1.-smoothstep(.006,.016,abs(leg.x-leg.y));
      crossbar*=1.-smoothstep(.045,.054,max(leg.x,leg.y));
      float block=1.-smoothstep(.043,.061,length(p));
      float receipt=step(.341,abs(fract(p.y*47.)-.5))*step(.0,p.x+.179);
      receipt*=step(-.144,p.y)*step(p.y,-.087)*step(p.x,.056+.058*cos(p.y*126.));
      float ready=smoothstep(.72,.93,fixedSign);
      float pulse=1.-smoothstep(.02,.08,fixedSign)+ready;
      vec3 dots=vec3(.14,1.12,.84)*max(stopMark,path)*(1.-block);
      dots+=mix(vec3(2.49,.253,.03)*crossbar,vec3(.21,1.5,.51)*block,ready);
      dots+=vec3(.08,.38,.32)*receipt;
      base+=lit*pulse*(vec3(.026,.11,.083)+dots)*(.79+.12*cos(P.y*417.));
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
    if(relayImage.x>.0&&abs(rx-3.98)<.64){
      vec2 marked=hit+vec2(-v.x,v.y)*(.094/max(.21,v.z));
      shine+=motorWindow(marked-vec2(train+3.98,${trackHeight - .87}))*.81;
    }
    shine*=inside*glaze*specular;
    if(inside<.999){
      // Between services the line lights reappear in the puddles.
      // Moving cars progressively block the sightline to the canopy.
      vec2 warp=vec2(jolt*1.54,jolt*2.7+.61*(oil-.5));
      vec3 mirror=berthMirrors(v,warp,.226+.23*(1.-water));
      shine+=mirror*(1.-inside)*glaze*specular*1.24;
    }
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
  float grain=noise(restP.xz*vec2(163.,181.)+restP.y*173.);
  colour*=.731+.305*weave+.182*grain+.084*wrinkle;
  if(mat==${M.Cloth} && abs(uv.x)<=2.){
    float angle=restP.y*115.+restP.x*35.+restP.z*54.+weave*2.7;
    float fold=cos(angle);
    float creases=uv.x==.0?.047:.146*exp(-abs(restP.y-(abs(uv.x)>1.?1.097:.472))*5.71);
    float dark=1.-smoothstep(.0,.11,abs(restP.y-.854));
    colour*=1.+creases*fold-.21*dark;
    colour+=weather.w*vec3(.039,.078,.096)*smoothstep(.19,.8,n.y)*(.51+.47*grain);
  }
  colour+=rim*(ice*.137+amber*warm*.83);
  if(uv.x==.0){
    float seam=abs(restP.y-1.035);
    colour*=.71+.29*smoothstep(.0,.042,seam);
    colour*=1.-.39*smoothstep(1.27,1.458,restP.y);
  }
  if(mat==${M.Steel}){
    // Narrow bright edge on the wet umbrella shaft, including where it
    // passes in front of the dark jacket and the inter-car gangway.
    colour+=vec3(.315,.43,.476)*(.116+.68*edge);
    colour+=amber*warm*(.038+.28*sat(n.z));
  }
  ${benchShade}
  if(mat==${M.Skin}){
    vec3 fillLight=vec3(.118,.06,.037)*(.19+.62*sat(n.z)+.23*sat(n.y));
    colour+=fillLight;
    // At 105 mm the near eye is still only a dozen pixels across.
    // Fit an almond-shaped opening, shadowed upper lid and a single
    // practical catchlight to the cheek contour on either side.
    if(uv.x==3.){
      vec2 face=vec2(abs(restP.x),restP.y);
      vec2 eyePos=face-vec2(.033,1.623);
      float x=eyePos.x/.016;
      float rise=eyePos.y-.0013*x;
      float width=max(.0,1.-x*x);
      float blink=1.-smoothstep(.0,.08,abs(mod(time+(fx==${Fx.Courier}?.083:.944),4.73)-2.36));
      float lip=abs(rise)-.0047*width*(1.-blink*(1.-calm));
      float shape=(1.-smoothstep(-.001,.001,lip))*(1.-smoothstep(.85,1.04,abs(x)));
      float iris=1.-smoothstep(.0059,.0071,length(vec2(eyePos.x,rise+.001)));
      float lid=exp(-328.*abs(rise-.004*width))*(1.-smoothstep(.78,1.21,abs(x)));
      float browHeight=.0159+.004*width+.0006*x;
      float brow=exp(-296.*abs(rise-browHeight))*(1.-smoothstep(.69,1.55,abs(x)));
      float orbital=exp(-42.*length(eyePos*vec2(.92,1.53)));
      float mouth=abs(face.y-1.573-.003*smoothstep(.011,.026,face.x));
      float lips=exp(-288.*mouth)*(1.-smoothstep(.017,.029,face.x));
      float jaw=smoothstep(1.515,1.578,restP.y);
      float nose=exp(-133.*abs(face.x-.012)-211.*abs(face.y-1.595));
      float onFace=smoothstep(.081,.128,restP.z);
      float hood=fx==${Fx.Traveller}?.47:.19;
      float brim=hood*smoothstep(1.552,1.68,restP.y);
      colour*=mix(.67,1.,jaw)*(1.-brim);
      colour*=1.-onFace*sat(.87*brow+.61*orbital+.79*lid+.83*nose+.7*lips);
      vec3 sclera=vec3(.139,.099,.074)*(.47+.57*sat(n.z));
      colour=mix(colour,mix(sclera,vec3(.011,.007,.004),iris),onFace*shape);
      float catchLight=exp(-714.*length(eyePos-vec2(.002,.001)));
      colour+=vec3(.19,.211,.204)*onFace*catchLight*shape;
    }
  }
  if(uv.x==4.){
    float angle=atan(restP.x,restP.z);
    float seam=abs(sin(4.*angle));
    float spec=pow(sat(dot(normalize(v+vec3(.23,.76,-.77)),n)),24.);
    float droplet=smoothstep(.77,.94,noise(restP.xz*127.));
    float rim=smoothstep(.43,.58,uv.y);
    colour*=.78+.22*smoothstep(.01,.08,seam);
    colour+=weather.w*vec3(.36,.488,.56)*(.57*spec+.31*edge+.08*droplet)*weave;
    colour+=amber*warm*(.092+.18*rim)*(.73+.27*seam);
  }
  if(uv.x==3.&&mat==${M.Cloth}){
    // A soft line from the open door across slicked-back hair or
    // the hood, broken by the loose strands tucked behind each ear.
    float nap=noise(restP.xz*vec2(273.,144.)+restP.y*112.);
    float sheen=smoothstep(.19,.89,abs(n.y));
    colour+=vec3(.036,.054,.072)*sheen*(.26+.73*nap);
    colour*=.79+.41*nap;
  }
  if(mat==${M.Leather}){
    float fold=noise(restP.yz*vec2(43.,103.));
    float wear=step(.73,fold);
    colour*=.79+.48*fold;
    colour+=ice*edge*(.037+.186*wear)*weather.w;
    if(uv.x== -6.){
      float top=exp(-abs(restP.y-.662)*89.);
      float edging=abs(abs(restP.z-.096)-.19);
      float seam=(1.-smoothstep(.002,.005,edging))*step(.35,fract(restP.y*94.));
      colour+=amber*(.062*top+.069*seam);
      colour*=.57+.43*smoothstep(.0,.049,abs(restP.y-.537));
    }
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
 float line=exp(-abs(street.y-1.36)*2.74)*smoothstep(15.,17.,dist)*(1.-smoothstep(12.,16.,abs(street.x)));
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
   float cone=gate*apron*(1.-smoothstep(13.,16.,abs(near.x)))*rain;
   // The lens of the tube is brightest down its centreline. Shallow
   // cones overlap at shoe level and leave a dark notch at the eaves.
   float shaft=(.19+.81*exp(-.95*streak*streak))/(1.+1.38*drop*drop);
   light+=power.x*vec3(.053,.334,.493)*cone*(weather.x+weather.y)*shaft;
   // Light the wet air in front of the fixture as well as the surfaces
   // behind it. Clip the glow against the moving car and overhead cables.
   float span=abs(mod(near.x,4.)-2.);
   float bulb=smoothstep(t-.48,t-.04,dist)*(1.-smoothstep(1.02,1.66,span));
   bulb*=1.-smoothstep(14.,16.,abs(near.x));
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
 // Window lights already travel through the same air as the facade.
 // Keep the weakening of distant advertising separate from occupancy.
 // Let the nearest office blocks bite into the inversion. Their shaded
 // returns take less of the blue skylight than the broad river faces.
 if(fx==${Fx.Office}&&dist>40.){
   float high=smoothstep(36.,79.,dist);
   fog*=1.-high*(.13+.28*abs(N.x))*(1.-dawn);
   haze*=1.-high*(.12+.09*abs(N.x))*(1.-dawn);
 }
 if(mat!=${M.Windows} && fx!=35 && fx!=48 && fx!=25 && fx!=26)
   light*=1.-deep*(.49+.32*weather.y)*dusk;
 float strength=max(light.x,max(light.y,light.z));
 float litFog=min(.135,strength*.051)*(1.-deep);
 return mix(light,fog,sat(haze*.966-litFog*min(1.,haze*2.)));
}
`;

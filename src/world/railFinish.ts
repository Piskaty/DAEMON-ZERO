import { Fx, M } from './mesh';
import { trackHeight } from './space';

// Reflected sources share the station coordinate system with the real
// lights. A rough footprint spreads the highlights across each puddle.
export const railFinish = `
// The front motor coach picks up the return a fraction of a second
// after the sign. Use the same pane coordinates in the deck reflection.
vec3 motorWindow(vec2 p){
 vec2 st=(p+vec2(.042,.036))/.556+.5;
 float ink=returnInk(st,.157);
 float feed=smoothstep(.13,.96,relayImage.x);
 return vec3(2.84,.93,.204)*ink*feed;
}

vec3 berthMirrors(vec3 v,vec2 warp,float width){
 float path=(P.z+12.941)/max(.18,v.z);
 vec2 hit=P.xy+vec2(-v.x,v.y)*path+warp;
 float bay=abs(mod(hit.x,4.)-2.);
 float edge=1.-smoothstep(15.,16.12,abs(hit.x));
 float tube=1.-smoothstep(1.31-width,1.31+width,bay);
 float spread=1.+square((hit.y-1.36)/width);
 vec3 light=vec3(.317,1.386,1.516)*tube*edge/(spread*spread);
 vec2 board=hit-vec2(1.84,2.112);
 if(abs(board.x)<3.54){
   // During the reboot both messages are out. The reply from 4B
   // replaces the same amber diodes on the wet deck and steel.
   float printed=1.-smoothstep(.02,.08,fixedSign)+smoothstep(.72,.93,fixedSign);
   float horizontal=1.-smoothstep(1.92-width,1.92+width,abs(board.x));
   vec3 tint=mix(vec3(1.78,.347,.082),vec3(.096,.78,.94),fixedSign);
   float lobe=1./(1.+square((board.y-.029)/(.187+width)));
   vec3 pixels=tint*lobe*horizontal;
   if(relayImage.x>.0){
     vec3 signal=vec3(.0);
     if(abs(board.x)<2.13&&abs(board.y)<.479)
       signal=departureBoard(board)*.47;
     pixels=mix(pixels,signal+vec3(.234,.079,.014)*lobe*horizontal,relayImage.x);
   }
   light+=pixels*printed;
 }
 return light;
}

vec3 trainRoof(vec3 base,vec3 n,vec3 v,float lit){
 vec2 roof=restP.xz;
 float t=time*(1.-calm);
 float outboard=abs(P.z+11.57);
 float across=mod(roof.x,7.96)-3.98;
 float housing=abs(abs(across)-2.39);
 float panel=(across+.36)*.83;
 float joint=abs(fract(panel)-.5);
 float seam=smoothstep(.441,.493,joint);
 float lip=abs(P.z+10.528);
 float rolled=1.-smoothstep(.06,.237,lip);
 // Water divides around the vent housings. Rivulets run downhill from
 // the crown and stream aft under traction. Integrated distance avoids
 // a phase jump in the water when the train reaches the platform.
 float trail=noise(vec2(roof.x*19.1,outboard*2.7));
 float pool=noise(roof*vec2(.88,4.7));
 float drain=smoothstep(.691,1.08,outboard)*(.51+.49*trail);
 float runoff=smoothstep(.37,.95,trail)*smoothstep(.54,.91,outboard);
 float travel=train*(1.-calm);
 vec2 drift=vec2(roof.x+.069*travel+.039*trail,outboard-t*.147);
 float film=noise(drift*vec2(3.43,47.));
 float speck=noise(vec2(roof.x+.018*travel,P.z-t*.091)*vec2(31.,107.));
 float scatter=noise(roof*vec2(3.47,6.1));
 float paint=hash(vec2(floor(panel),floor(roof.x/7.96)));
 float crown=weather.w*(.183+.887*pool+.19*paint-.36*drain);
 float water=sat(crown+.42*runoff)*smoothstep(.46,.93,weather.w);
 float rough=.134+.276*scatter+.184*(1.-pool);
 vec2 offset=vec2((pool-.5)*.59+.197*(trail-.5)+weather.z*runoff,
    (film-.5)*1.51+.65*rolled+(speck-.5)*.721+.489*(scatter-.5));
 vec3 lamps=berthMirrors(v,offset,rough);
 float glint=smoothstep(.371,.956,film+.58*(speck-.5));
 float grazing=square(1.-sat(dot(v,n)));
 float hatch=smoothstep(.39,.441,joint)*(1.-seam);
 float catchLight=(.253+.56*grazing)*(.773+4.232*glint)*(.61+.64*scatter);
 float rivet=length(vec2((joint-.422)*1.21,(fract(outboard*4.8)-.5)/4.8));
 float fastener=1.-smoothstep(.008,.024,rivet);
 float grime=smoothstep(.293,.958,scatter)*(1.-smoothstep(.81,1.31,housing));
 base*=.49+.386*pool-.29*seam-.182*grime;
 base+=lit*water*(lamps*catchLight*(1.-.77*seam-.19*grime)
   +vec3(.061,.154,.172)*(.39*hatch+.33*rolled+.23*glint+.64*runoff+.71*fastener));
 base+=lit*weather.x*vec3(.29,.393,.42)*smoothstep(.843,.997,speck);
 if(abs(P.y-${0.049 + trackHeight})<.001){
   float slit=abs(fract(uv.x*21.)-.5);
   float edge=1.-smoothstep(.146,.246,slit);
   float face=1.-smoothstep(.032,.067,abs(slit-.152));
   float bar=1.-smoothstep(.007,.017,abs(fract(uv.y*3.)-.5)/3.);
   base*=.26+.54*edge+.36*bar;
   base+=lit*vec3(.029,.086,.093)*(edge+.87*face+bar);
 }
 if(abs(P.y-${trackHeight - 0.141})<.012){
   float cavity=max(housing-.984,abs(P.z+11.54)-.78);
   base*=.29+.71*smoothstep(.0,.234,cavity);
 }
 return base;
}

// Droplets and abrasion stay on the original sheet even as a door
// slides. The reflected fixtures and reflections of the platform lip
// follow the actual, moving panel. Heights are relative to the car.
vec3 trainShell(vec3 base,vec3 n,vec3 v,float lit){
 if(mat==${M.Print})return base*(1.+lit*8.34);
 float h=P.y-${trackHeight};
 vec2 face=vec2(restP.x,h);
 float x=mod(face.x,7.96)-3.98;
 float across=abs(x);
 float post=abs(fract(x+.5)-.5);
 float bay=abs(across-2.);
 bool door=fx==${Fx.Doors}||fx==${Fx.LeftDoor};
 float streak=noise(face*vec2(23.,.86));
 float grime=noise(face*vec2(3.1,5.6));
 float grain=noise(face*vec2(7.5,118.));
 float coat=weather.w*(.17+.67*streak+.38*grime)*sat(n.z);
 float seal=exp(-abs(h+1.363)*35.);
 float ripples=(streak-.5)*.051+(grime-.5)*.024;
 float reflection=exp(-abs(h+.374-.157*v.y+ripples)*10.71);
 float fixtureX=P.x-v.x*.93;
 float fixture=1.-smoothstep(.93,1.584,abs(mod(fixtureX,4.)-2.));
 float sky=sat(.49+1.33*n.y);
 vec3 cold=vec3(.219,.556,.641);
 vec3 warm=vec3(1.,.51,.162);
 base*=.64+.47*grime-.36*seal+.22*grain;
 // Curved shoulder underneath the canopy, rolled window and belt
 // trims, and a cool grazing reflection across the brushed skirt.
 float rim=exp(-abs(h+.326+ripples*.47)*78.)+.61*exp(-abs(h+1.396)*95.);
 float returnLight=.153+.847*fixture;
 vec3 gloss=cold*(reflection*.53+rim*.82)*returnLight;
 float wetSide=1.-smoothstep(-1.43,-.23,h);
 float wash=exp(-abs(h+1.884+ripples*1.41)*8.4);
 float lower=1.-smoothstep(-1.629,-1.566,h);
 // Pressed horizontal flutes cast a narrow dark lip over each groove.
 float ribs=fract((h+1.562)*13.2);
 float flute=lower*step(-1.998,h)*(1.-smoothstep(.097,.181,abs(ribs-.33)));
 float shadow=lower*step(-1.998,h)*(1.-smoothstep(.119,.186,abs(ribs-.58)));
 vec2 hit=P.xy-v.xy*(2.673/max(.24,v.z));
 float path=abs(mod(hit.x+2.+ripples*5.,4.)-2.);
 float lamp=exp(-path*3.13-abs(hit.y+.991+ripples)*3.49);
 gloss+=cold*((.104+flute*.085)*wash+lamp*.32);
 // Steel joints and a cluster of flush fasteners. Only the rounded
 // sides get the shoulder reflection. Rubber remains nearly black.
 float joint=smoothstep(.477,.499,post);
 float press=1.-smoothstep(.0,.012,abs(post-.463));
 float bolt=length(vec2(post-.434,abs(fract((h+.08)*4.)-.5)*.25));
 float rivet=1.-smoothstep(.008,.015,bolt);
 float casing=door?1.-smoothstep(.175,.202,abs(bay-.202)):1.;
 float gasket=smoothstep(.398,.428,bay)*(1.-smoothstep(.462,.493,bay));
 float highlight=.103*sky*press+.143*rivet+.031*flute;
 float shade=.29*joint+.38*shadow+.78*gasket;
 if(door){
   highlight=.078*step(.148,abs(bay-.202))+.035*flute;
   shade=.37*(1.-casing)+.56*shadow;
 }
 float steel=mat==${M.Leather}?.079:1.;
 float brushed=.29+.43*grain+.39*grime;
 vec3 lacquer=cold*(highlight+wetSide*.056)*brushed;
 float stripe=step(.24,C.r-C.b);
 base+=lit*vec3(.386,.039,.008)*stripe*(.71+.38*grime+.12*grain);
 // Tint the pockets and trim at each open door with its own lamp.
 float edge=door?bay:abs(bay-.42);
 float threshold=doors*exp(-edge*8.46)*(.21+.49*exp(-abs(h+2.)*5.));
 base+=lit*steel*(lacquer+coat*gloss+warm*threshold*(.43+.47*streak));
 base*=1.-sat(shade)*.84;
 return base;
}
`;

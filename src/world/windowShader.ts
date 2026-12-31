import { Fx, Tile } from './mesh';
import { bridge } from './mercy';
import { liftWindow, shaft } from './officeLift';

// U spans whole bays, V measures storeys down from each cornice. At a
// distance a lease spans several bays. Keep their lamps and blinds in
// groups so the night reads as lit offices rather than a random grid.
export const windowShader = `
${liftWindow}
vec3 officeBank(vec3 n,float lit,vec2 cell,vec2 q,vec2 aa,float key,vec2 ray) {
 float row=hash(vec2(key,cell.y));
 float pane=hash(cell+key);
 float suite=hash(vec2(floor((cell.x+row*3.)*.28),cell.y+key));
 float style=fract(.617*key);
 float ribbon=step(.49,style);
 float occupied=max(step(.562+.114*step(row,.19),suite),step(.852,row)*step(.27,suite));
 vec2 opening=vec2(.299+.125*ribbon,.18+.097*ribbon);
 vec2 frame=1.-smoothstep(opening-aa,opening+aa,abs(q));
 float glass=frame.x*frame.y;
 // At this distance the near reveal, roller blinds and cabinets still
 // shift against the mullions. Each depth is measured from the glazing.
 vec2 reveal=q-ray*.138;
 vec2 sideGap=opening-abs(reveal);
 vec2 inside=q-ray*.768;
 float recess=.35+.65*smoothstep(-aa.x,.022+aa.x,min(sideGap.x,sideGap.y));
 float blind=.16+.84*smoothstep(-aa.y,.056+aa.y,pane-.143-reveal.y);
 float strip=1.-smoothstep(.017-aa.y,.018+aa.y,abs(reveal.y-opening.y+.048));
 float jamb=.28+.72*smoothstep(.017-aa.x,.025+aa.x,abs(q.x+.133));
 float cabinet=step(.69,pane)*step(.0,inside.x)*step(inside.y,.082);
 // Some bays have utility closets and lowered sunshades. Leave
 // dark notches in the longer runs of illuminated glass.
 blind*=.093+.907*smoothstep(.094,.202,pane);
 float room=(.169+.154*q.y+strip*2.351)*jamb*(1.-.84*cabinet)*blind*recess;
 float type=fract(suite*6.+key*.076);
 vec3 tint=mix(vec3(.428,.75,.91),vec3(1.,.51,.169),step(.62,type));
 if(type<.178)tint=vec3(.69,.948,.684);
 float dimmer=1.29+6.32*row*row+8.78*step(.892,suite);
 vec3 lights=tint*occupied*room*dimmer*(.46+.76*pane);
 float side=.47+.53*abs(n.z);
 float ledge=smoothstep(.408,.482,-q.y);
 float pier=smoothstep(.408,.498,abs(q.x));
 float bay=hash(vec2(key,cell.x+83.));
 vec3 wall=C*C*(.049+.105*bay+.171*ledge+.187*pier)*side;
 vec3 sky=vec3(.013,.052,.086)*(.48+.52*side)*(.296+.632*bay+.446*pane);
 float rim=1.-smoothstep(.002,.021+aa.y,abs(q.y+opening.y+.01));
 float shine=exp(-19.*abs(ray.x-.081*(bay-.5)+.73*ray.y));
 wall+=vec3(.023,.055,.083)*weather.w*rim*frame.x*(.2+.8*pane);
 sky+=vec3(.035,.119,.182)*weather.w*shine*frame.x*(.21+.53*bay);
 return mix(wall,sky+lights,glass)*lit+wall*dawn;
}

vec3 windows(vec3 n,float lit,vec3 v){
 if(fx==${Fx.Mercy}&&abs(P.z+${-bridge.z})<.013)return mercyBridge(v,lit);
 if(fx==${Fx.Office}&&abs(P.z+${-shaft.z})<.018&&abs(P.x+${-shaft.x})<${shaft.width*.5+.01})return officeCar(v,lit);
 bool frontFace=abs(n.z)>.5;
 vec2 a=vec2(frontFace?P.x:P.z,P.y);
 vec2 cell=floor(uv),q=fract(uv)-.5;
 vec2 footprint=fwidth(uv);
 float pitch=clamp(fwidth(a.x)/max(.0001,footprint.x),1.18,2.4);
 vec2 aa=clamp(.55*footprint,vec2(.003),vec2(.19));
 float key=floor(dot(P.xz,n.xz)*3.1+.317)+n.x*17.;
 vec2 ray=vec2(frontFace?v.x:v.z,v.y)/max(.21,dot(n,v))/vec2(pitch,3.2);
 if(fx==${Fx.Office}&&dot(P.xz,P.xz)>1800.)return officeBank(n,lit,cell,q,aa,key,ray);
 vec2 room=cell+vec2(key,key*.317);
 float h=hash(room),seed=hash(room+5.);
 float row=hash(vec2(cell.y,key));
 float bay=hash(vec2(cell.x,key+.13));
 float occupied=step(.45,h);
 bool home=fx==${Fx.Home};
 bool walkup=home && (P.z> -19.8 || (P.z> -22.6 && P.x> -7.5 && P.x<1.));
 bool west=home&&P.x>5.85&&P.x<16.75&&P.z< -23.92;
 vec2 size=walkup?vec2(.289,.172):vec2(.316,.218);
 if(fx==${Fx.Office}){
   size=mix(size,vec2(.406,.276),step(.62,fract(.611*key)));
   occupied*=.23+.77*step(.29,row);
 }
 if(fx==${Fx.Twin}){
   if(op==10.&&P.x>22.)occupied=step(.53,fract(cell.y*.17+floor(mod(time*.7,6.))*.17));
   if(op==16.)occupied=mix(occupied,step(.44,sin(time*3.+mod(cell.x,3.)*(1.-beat)*2.1)),.86);
 }
 // Someone in the flats behind the loan advert walks down the hall.
 vec2 centre=a-q*vec2(pitch,3.2);
 if(home&&frontFace&&centre.x< -8.67&&centre.x> -13.6&&centre.y>.0&&centre.y<3.21)
   occupied=1.-abs(step(-11.76,centre.x)-step(.5,fract(time*.017)));
 // One last light above the cafe. A neighbour left a lamp burning
 // beside a blue television while the rest of the block went to bed.
 bool landing=home && frontFace && abs(P.z+22.5)<.013 && cell.y==-1.;
 if(landing&&cell.x>=3.){
   occupied=cell.x==3.?1.:0.;
   h=cell.x==3.?.943:.31;
   seed=cell.x==3.?.686:.883;
 }
 // The independent kitchen and its reply occupy two double-width bays
 // here. Their physical frames and lamps sit in front of this wall.
 if(west){
   occupied=0.;
   if(frontFace&&cell.y>=-2.&&abs(centre.x-11.3)<1.76)size=vec2(-.3);
 }
 vec2 margin=abs(q)-size;
 float opening=max(margin.x,margin.y);
 vec2 mask=1.-smoothstep(-aa,aa,margin);
 float win=mask.x*mask.y;
 float stain=noise(a*vec2(4.,.23));
 vec3 tint=mix(vec3(.34,.637,.806),vec3(1.,.433,.118),step(home?.319:.619,seed));
 if(seed<.14)tint=mix(vec3(.55,.85,.82),vec3(1.,.276,.065),step(.934,h));
 if(seed>.72)tint=vec3(1.,.612,.292);
 vec3 wall=vec3(0.);
 if(win<.999){
   // Weather streaks continue down from the coping and gather under
   // the sill. Fade mortar below a pixel instead of sampling moire.
   float side=.61+.39*abs(n.z);
   wall=C*C*(.106+.112*stain)*(.054+.96*lit+1.45*dawn)*side;
   if(home){
     vec2 brick=a*vec2(3.9,10.8); brick.x+=floor(brick.y)*.5;
     vec2 grout=smoothstep(vec2(.408),vec2(.49),abs(fract(brick)-.5));
     float relief=.61+.78*hash(floor(brick))-.29*max(grout.x,grout.y);
     float brickFade=smoothstep(.006,.036,footprint.y);
     wall*=mix(relief,.913,brickFade);
     wall+=vec3(.006,.011,.018)*lit*side*weather.w*stain;
   }
   float xtrim=1.-smoothstep(size.x+.032,size.x+.054,abs(q.x));
   float sill=(1.-smoothstep(.007,.018+aa.y,abs(q.y+size.y+.017)))*xtrim;
   float lintel=exp(-19.*abs(q.y-size.y-.011))*xtrim;
   float trail=exp(-6.*abs(q.y+size.y))*xtrim*stain;
   wall*=.41+.59*smoothstep(.016,.094,opening);
   wall*=1.-.52*weather.w*trail;
   wall+=lit*sill*(vec3(.048,.116,.169)*(.513+.87*stain)+tint*.138*occupied);
   wall+=tint*lit*occupied*lintel*.064;
   wall+=vec3(.018,.034,.047)*lit*weather.w*(.14+.38*bay)*smoothstep(.29,.47,q.y)*stain;
   if(!home)wall*=.69+.31*smoothstep(.0,.055,abs(q.x+.492));
 }
 if(win<=.001)return wall;
 // Intersect a recessed box, sharing the camera ray at the reveal,
 // blinds, furniture and back wall. Each layer has different parallax.
 float end=1.14+seed*1.72;
 vec2 farPlane=vec2(.997,.417)+sign(ray)*q;
 vec2 limit=farPlane/max(vec2(.001),abs(ray));
 float hit=min(end,min(limit.x,limit.y));
 vec2 back=q-ray*hit;
 vec2 inner=q-ray*.149;
 vec2 sash=smoothstep(vec2(.016,.01)-aa,vec2(.017,.011)+aa,abs(q-vec2(-.013,.105)));
 float frame=sash.x*sash.y;
 float reveal=smoothstep(.0,.027,min(size.x-abs(inner.x),size.y-abs(inner.y)));
 float louvre=step(.259,seed)*step(.184-.27*fract(seed*3.),inner.y);
 float curtain=step(.46,seed)*smoothstep(.16,.29,abs(inner.x+.12*h));
 float blinds=mix(1.,.48+.38*cos(inner.y*162.+h)*(1.-smoothstep(.012,.036,footprint.y)),louvre);
 float ceiling=smoothstep(.22,.38,back.y);
 // Inset the atlas by a texel at each edge. Explicit LOD keeps adjacent
 // apartments separate even for fragments at a window boundary.
 float idRoom=floor(seed*16.);
 vec2 tile=vec2(mod(idRoom,4.),floor(idRoom*.25))*.25;
 vec2 desk=q-ray*min(hit,.35+.19*seed);
 vec2 furniture=textureLod(materials,vec3(tile+.125+clamp(desk,vec2(-.49),vec2(.49))*.238,${Tile.Rooms}.),0.).ba;
 vec2 wallLamp=textureLod(materials,vec3(tile+.125+clamp(back*vec2(.5,1.14),vec2(-.49),vec2(.49))*.238,${Tile.Rooms}.),0.).rg;
 float shade=(.123+.39*ceiling+.86*wallLamp.r+wallLamp.g*3.23)*(1.-furniture.x)*
   (1.-curtain*(.61+.23*cos(84.*inner.x)))*blinds;
 shade*=mix(.67,1.,step(end,hit))*(.21+.79*reveal);
 // Occasionally somebody passes between the curtains and the lamp.
 if(seed>.72&&home){
   vec2 person=inner-vec2(sin((1.-calm)*time*.28+h*271.)*.67,-.056);
   float shape=min(length(person*vec2(.73,1.))-.039,length((person+vec2(0.,.133))*vec2(.79,.49))-.088);
   shade*=.13+.87*smoothstep(-.014,.009,shape);
 }
 float h8=square(square(square(h)));
 vec3 light=tint*occupied*(.61+3.68*h8)*shade;
 // Some tenements have sodium walls and the occasional cool TV. Offices
 // have long ceiling fittings, a dark bank of cabinets and late cleaners.
 float tv=step(.81,seed)*step(.19,h)*step(h,.55)*(west?0.:1.);
 float flicker=.88+.12*sin((1.-calm)*time*2.7+h*21.);
 light+=vec3(.024,.146,.364)*tv*flicker*blinds*reveal*(.4+ceiling);
 float valance=1.-smoothstep(.0,.029,abs(inner.y-size.y+.052));
 light+=tint*valance*occupied*reveal*(.32+.51*seed);
 if(fx==${Fx.Office}||fx==${Fx.Twin}){
   float roomLight=step(.71,row)*step(.41,seed);
   light+=roomLight*vec3(.12,.32,.49)*reveal*blinds*shade;
 }
 light+=vec3(.039,.24,.31)*furniture.y*occupied*blinds*.61;
 light*=lit*frame*(.42+.58*smoothstep(.0,.065,-opening));
 vec3 glazing=vec3(.018,.058,.099)*stain*lit*(.35+.65*frame)*(.41+.67*bay);
 vec3 reflected=reflect(-v,n);
 float rc=max(0.,cos(reflected.x*12.+reflected.y*.4+.26*bay));
 float strip=square(square(square(square(rc))));
 glazing+=vec3(.043,.106,.166)*strip*lit*frame*(.13+.52*seed);
 if(detail>=.8&&reflected.z>.21){
   // Wet glazing picks up the metro board and the train in long broken
   // strips. Keep all reflections on the same circuits as their sources.
   float path=(-12.93-P.z)/reflected.z;
   vec2 reflectedAt=P.xy+reflected.xy*path;
   float rail=exp(-abs(reflectedAt.y-1.42)*.96)*smoothstep(.0,5.,path);
   float board=exp(-abs(reflectedAt.x-1.84)*.34);
   vec3 pigment=mix(vec3(.59,.072,.013),vec3(.072,.55,.72),fixedSign);
   glazing+=(vec3(.06,.14,.21)+pigment*board)*rail*frame*power.x*weather.w*(stain+.16);
 }
 return mix(wall,light+glazing,win);
}
`;

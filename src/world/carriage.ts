import { enterTrain } from './boardingShader';
import { Fx } from './mesh';
import { trackHeight } from './space';

// The train occupies a small fraction of a frame. Intersect the camera ray
// with layers inside each coach, only for pixels visible through an aperture.
// Coordinates are metres from the coach centre and the threshold. In particular
// the people stay in the coach when the glazing slides over a neighbouring bay.
export const carriageInterior = `
// Signed distance to a passenger, with the head pivot at the base of the
// neck. Small turns, reading a phone and taking a step change the silhouette.
vec3 passenger(vec3 bg,vec2 p,float seed,bool standing,float gait,float t,float aa,float boarding){
 float face=standing||fract(seed*7.13)>.5?1.:-1.;
 float style=fract(seed*37.51);
 float breath=sin(t*1.68+seed*79.)*.009;
 float moving=smoothstep(.0,.12,min(gait,1.-gait));
 float bob=moving*.021*cos(gait*25.133)+breath;
 float shoulder=(boarding>.0?1.438:(standing?1.266:.887)+.153*fract(seed*27.3))+bob;
 float lean=.013*sin(t*1.36+style*16.)+.108*(style-.46)+moving*.066;
 p.x=p.x*face-lean*smoothstep(.43,shoulder,p.y);
 vec2 q=p-vec2(0.,shoulder);
 bool reading=style<.42&&!standing;
 float dip=reading?.051:.008+.011*cos(t*1.16+seed*8.);
 vec2 head=q-vec2(.036+dip,.189-dip*.83);
 // Jaw, nose, nape and a few very different hairlines against the strip.
 float skull=oval(head,vec2(.097,.126));
 float jaw=oval(head-vec2(.036,-.059),vec2(.065,.074));
 float chin=oval(head-vec2(.066,-.104),vec2(.032,.026));
 jaw=min(jaw,chin);
 float nose=strokeDistance(head,vec2(.089,.004),vec2(.106,-.025))-.01;
 float hair=oval(head+vec2(.023,-.046),vec2(.105,.103));
 if(style>.83)hair=min(hair,oval(head+vec2(.117,-.092),vec2(.062,.066)));
 if(style>.49&&style<.76)hair=min(hair,oval(head+vec2(.068,.041),vec2(.092,.192)));
 // Knitted caps on some of the last shift. Others have short wet
 // hair or a tied bun above an upturned collar.
 if(style<.193)hair=min(hair,oval(head-vec2(.0,.072),vec2(.119,.093)));
 float profile=min(min(skull,jaw),min(nose,hair));
 float neck=strokeDistance(q,vec2(-.014,.016),vec2(.041,.15))-.066;
 float coat=oval(q+vec2(0.,.236),vec2(.186+.029*style,.289));
 coat=min(coat,oval(q+vec2(.0,.049),vec2(.195,.109)));
 float collar=oval(q+vec2(.012,-.032),vec2(.138,.054));
 float sleeve=strokeDistance(q,vec2(-.132,-.068),vec2(-.174,-.36))-.063;
 vec2 elbow=vec2(.131+.049*moving*sin(12.566*gait),-.303);
 sleeve=min(sleeve,strokeDistance(q,vec2(.104,-.055),elbow)-.064);
 float phone=1.;
 if(reading){
   vec2 hand=vec2(.193,-.069+.026*sin(t*1.53+seed*19.));
   sleeve=min(sleeve,strokeDistance(q,elbow,hand)-.041);
   phone=strokeDistance(q,hand,hand+vec2(.029,.098))-.013;
 }else if(standing){
   // Long raincoat, a bag and a pair of articulated legs in the open door.
   coat=min(coat,oval(q+vec2(.012,.43),vec2(.16+.047*seed,.32+.146*style)));
   if(style<.36)coat=min(coat,oval(q-vec2(-.047,.082),vec2(.138,.201)));
   float bag=oval(q+vec2(.181+.06*moving,.41),vec2(.114,.152));
   if(seed>.47&&boarding==.0)sleeve=min(sleeve,bag);
   else sleeve=min(sleeve,strokeDistance(q,elbow,vec2(.196,-.49))-.043);
   // Travel 1.2 metres in two strides. Each planted foot moves back
   // at the hip speed and lifts only during the forward swing.
   for(int i=0;i<2;i++){
     float leg=i==0?-1.:1.;
     float phase=fract(gait*2.+float(i)*.5);
     float lift=moving*max(.0,-sin(phase*6.283));
     float stepX=.6*abs(phase-.5)-.15;
     vec2 ankle=vec2(mix(.09*leg,stepX,moving),.081+.068*lift);
     vec2 knee=mix(vec2(.082*leg,.81),ankle,.47)+vec2(.029+.078*lift,.0);
     vec2 sole=(p-vec2(ankle.x+.029,.004))*vec2(4.,24.);
     bg*=1.-.86*exp(-dot(sole,sole))*(1.-lift);
     float thigh=strokeDistance(p,vec2(.082*leg,.81),knee)-.09;
     float shin=strokeDistance(p,knee,ankle)-.061;
     float shoe=oval(p-ankle-vec2(.049,-.033),vec2(.119,.05));
     coat=min(coat,min(min(thigh,shin),shoe));
   }
 }
 // At an oblique angle the open doors expose part of the end seat.
 // Keep both knees and boots on the same side of the aisle as the coat.
 if(!standing&&p.y<.696){
   vec2 thigh=p-vec2(.031,.507);
   float lap=oval(thigh,vec2(.213,.116));
   vec2 d=p-vec2(.075,.266);
   d.x=abs(d.x+.094*d.y)-.088;
   float shin=strokeDistance(d,vec2(.0,.208),vec2(.0,-.183))-.064;
   float shoe=oval(d-vec2(.009,-.205),vec2(.081,.059));
   coat=min(coat,min(lap,min(shin,shoe)));
   bg*=1.-.7*exp(-square(d.x*9.)-square((d.y+.258)*25.));
 }
 if(boarding>.0){
   float bag=oval(q+vec2(.182,.145),vec2(.101,.219));
   coat=min(coat,bag);
   vec2 grip=vec2(.192+.068*moving*sin(12.566*gait),-.566);
   sleeve=min(sleeve,strokeDistance(q,elbow,grip)-.046);
   phone=strokeDistance(q,grip-vec2(.043,.027),grip+vec2(.067,-.051))-.01;
 }
 float body=min(min(profile,min(phone,neck)),min(sleeve,min(coat,collar)));
 float mask=1.-smoothstep(-aa,aa,body);
 vec3 fabric=mix(vec3(.008,.015,.022),vec3(.069,.024,.012),step(.74,style));
 if(boarding>.0)fabric=boarding>1.?vec3(.113,.023,.011):vec3(.031,.044,.023);
 vec3 person=fabric*(1.-.56*smoothstep(-.13,.027,q.y));
 float scarf=(1.-smoothstep(-aa,aa,collar))*step(.39,seed);
 person+=vec3(.068,.028,.009)*scarf;
 // A soft key along the cheek only. Near-side riders remain against
 // the tube, and the window over their shoulder stays visible.
 if(profile<aa){
   float faceLight=smoothstep(-.052,.128,head.x);
   float temple=smoothstep(-.021,.038,head.y);
   float fringe=smoothstep(.011,.082,head.x+.19*head.y);
   float skin=max(fringe*(1.-temple),smoothstep(.0,.047,hair));
   vec3 cheek=mix(vec3(.094,.043,.023),vec3(.158,.085,.044),seed)*(.33+.61*faceLight);
   float eyelid=length((head-vec2(.072,.002))*vec2(1.,2.46));
   float lip=abs(head.y+.071);
   cheek*=.39+.61*smoothstep(.003,.023,min(eyelid,lip+.094*(1.-faceLight)));
   float ear=oval(head+vec2(.004,.023),vec2(.013,.025));
   skin=max(skin,.56*(1.-smoothstep(-aa,aa,ear)));
   person=mix(person,cheek,skin);
   if(style<.193){
     float band=1.-smoothstep(.014,.019,abs(head.y-.047+.09*head.x));
     person+=mix(vec3(.138,.053,.019),vec3(.438,.093,.017),step(.5,boarding))*smoothstep(.031,.07,head.y)*(1.-.63*band);
   }else if(style>.654){
     float pad=oval(head+vec2(.004,.019),vec2(.023,.035));
     person*=.13+.87*smoothstep(-aa,aa,pad);
     person+=vec3(.057,.071,.089)*exp(-abs(pad)*132.);
   }
 }
 // Warm edge light and the little cool pool below a reader's face.
 float rim=exp(-abs(body+.006)*71.)*smoothstep(-.17,.23,q.y);
 person+=vec3(.164,.079,.024)*rim*(.17+sat(head.x*5.)+.72*smoothstep(.019,.13,head.y));
 if(reading){
   person+=vec3(.071,.217,.285)*exp(-length(head-vec2(.092,-.088))*16.);
   person+=vec3(.134,.566,.696)*(1.-smoothstep(.0,aa,phone));
 }
 return mix(bg,person,mask);
}

vec3 carriageGlass(vec3 v,float lit){
 if(lit<=.001)return vec3(.002,.004,.006);
 float side=fx==${Fx.Doors}?1.:fx==${Fx.LeftDoor}?-1.:0.;
 float x=P.x-train;
 float local=x-doors*.39*side;
 float car=clamp(floor(local/7.96+2.),0.,3.);
 float centre=(car-1.5)*7.96;
 float bay=local-centre;
 float panel=floor(bay+.5);
 bool doorway=abs(panel)==2.;
 bool openDoor=doorway&&side==0.;
 float height=P.y-${trackHeight};
 vec2 dim=openDoor?vec2(.4,.955):doorway?vec2(.155,.355):vec2(.4,.374);
 vec2 p=vec2(bay-panel-.202*side,height+(openDoor?1.16:doorway?.946:.87));
 vec2 inset=abs(p)-dim+.063;
 float edge=length(max(inset,0.))+min(.0,max(inset.x,inset.y))-.063;
 float trim=smoothstep(-.041,-.015,edge);
 vec2 ray=v.xy/max(.24,v.z);
 // Anchor every ray to the same plane, including the projecting door leaves.
 vec2 origin=vec2(x-centre,height+2.106)-ray*(P.z+10.33);
 float aa=clamp(length(P-eye)/(view.y*lens.y),.004,.027);
 // The next service is already moving during the last five seconds of
 // this one. Its riders, sway and rain trails cross zero continuously.
 float clock=railTime>=58.?railTime-63.:railTime;
 float t=clock*(1.-calm);
 float arrive=smoothstep(4.5,6.6,t)*exp(-max(.0,t-7.)*1.24);
 float sway=(.014+.061*arrive)*sin(t*4.5);
 // Keep each service's occupants stable, including while the train
 // brakes. Both clocks advance together during normal operation.
 float service=floor((time-clock+31.5)/63.);
 float coach=car+service*4.;
 float variation=hash(vec2(coach,13.2));
 vec3 warm=mix(vec3(1.,.452,.163),vec3(1.,.686,.352),variation);
 // Cool platform through the far panes, lit panels, worn seat backs,
 // fluorescent valances and a recessed footwell.
 vec2 rear=origin-ray*1.94;
 vec2 window=abs(vec2(fract(rear.x+.5)-.5,rear.y-1.22));
 float glass=(1.-smoothstep(.33,.384,window.x))*(1.-smoothstep(.287,.326,window.y));
 float lampFalloff=.83+.17*cos(rear.x*3.14159);
 float light=.26+.43*smoothstep(.55,1.73,rear.y);
 vec3 cabin=warm*light*lampFalloff;
 float night=exp(-abs(rear.y-1.45)*18.);
 vec3 platform=vec3(.041,.114,.13)*(.67+night);
 float column=abs(mod(rear.x+centre+train,4.)-2.);
 platform*=.37+.63*smoothstep(.11,.18,column);
 cabin=mix(cabin,platform,glass*.72);
 float housing=1.-smoothstep(.047,.084,abs(rear.y-1.676));
 float grille=smoothstep(.22,.38,abs(fract(rear.x*13.)-.5));
 cabin*=1.-.35*housing*grille;
 cabin+=warm*(.71*exp(-abs(rear.y-1.627)*39.)+.123*exp(-abs(rear.y-.775)*41.));
 float opposite=abs(abs(rear.x)-2.);
 if(opposite>.43){
   float seam=smoothstep(.45,.5,abs(fract(rear.x/.56+.5)-.5));
   float cushion=1.-smoothstep(.722,.767,rear.y+.04*cos(rear.x*11.22));
   vec3 cloth=vec3(.078,.039,.023)*(.89+.11*sin(rear.x*11.22));
   cabin=mix(cabin,cloth,cushion);
   cabin*=1.-.61*seam;
   cabin+=warm*.138*exp(-abs(rear.y-.464)*55.);
 }else{
   // Looking through both doors to the cold light on the tiled platform.
   float clear=smoothstep(.0,.052,.39*doors-opposite);
   float seam=abs(fract(rear.x*3.4)-.5);
   platform+=vec3(.078,.163,.194)*exp(-abs(rear.y-.61)*5.);
   platform*=.64+.36*smoothstep(.0,.063,seam);
   cabin*=.39+.61*smoothstep(.0,.04,opposite);
   cabin=mix(cabin,platform,clear);
 }
 if(rear.y<.0){
   float depth=origin.y/max(.04,ray.y);
   vec2 floorPos=vec2(origin.x-depth*ray.x,depth);
   float grit=noise(floorPos*31.);
   float strip=exp(-abs(mod(floorPos.y+.25,.5)-.25)*69.);
   float track=abs(abs(floorPos.x)-2.);
   cabin=warm*(.039+.067*grit+.18*strip+.083*exp(-track*4.));
   cabin+=vec3(.033,.097,.119)*doors*sat(1.-track*1.9);
 }

 // Passengers by the far windows. Their outlines move behind the closer
 // seats and disappear naturally behind mullions as the player walks by.
 vec2 farRow=origin-ray*1.46;
 float seat=round(farRow.x/.56);
 float seed=hash(vec2(seat+17.,coach+21.));
 if(seed<.58&&abs(abs(seat)-3.5)>1.&&abs(seat)<6.5)
   cabin=passenger(cabin,farRow-vec2(seat*.56,0.),seed,false,.0,t,aa,.0);
 // A rider crosses the vestibule at the stop. Others wait to one side.
 vec2 aisle=origin-ray*.81;
 float end=sign(aisle.x);
 float rider=hash(vec2(coach+8.,end+4.));
 float start=8.15+1.31*step(.0,end)+rider*.34;
 float phase=smoothstep(start,start+2.42,t);
 bool crossing=rider>.57||((car==1.||car==2.)&&end*centre<0.);
 float offset=crossing?mix(-.56,.64,phase):.171+.18*doors;
 float gait=crossing?phase:0.;
 vec2 point=aisle-vec2((2.+offset)*end+sway,0.);
 // The centre vestibules have real travellers who continue out onto
 // the platform. Keep their passages free of the background silhouettes.
 bool transfer=(car==1.||car==2.)&&end*centre<0.;
 if(abs(point.x)<.45&&!transfer)
   cabin=passenger(cabin,point*vec2(end,1.),rider,true,gait,t,aa,.0);

 ${enterTrain}
 // Near bench, clear of the door pockets. Leave occasional runs of free seats.
 vec2 row=origin-ray*.363;
 seat=round(row.x/.56);
 seed=hash(vec2(13.+seat,4.36+coach));
 if(abs(abs(seat)-3.5)>1.&&abs(seat)<6.5){
   float back=1.-smoothstep(.82,.874,row.y+.041*cos(row.x*11.22));
   cabin=mix(cabin,vec3(.105,.023,.014),back*.89);
   if(seed>.28)
     cabin=passenger(cabin,row-vec2(seat*.56,0.),seed,false,0.,t,aa,.0);
 }
 // Vertical rails, swinging loops and a polished sill catch the same tubes.
 vec2 rail=origin-ray*.25;
 float pole=abs(abs(rail.x)-1.616);
 float loopX=fract((rail.x-sway*(1.72-rail.y))*1.68+.21)-.5;
 float strap=rail.y-1.347;
 float loop=abs(length(vec2(loopX*.595,strap))-.054);
 if(rail.y>1.396)loop=min(loop,abs(loopX)*.595);
 float hardware=min(pole-.019,loop-.009);
 cabin=mix(cabin,vec3(.029,.019,.016),1.-smoothstep(-aa,aa,hardware));
 cabin+=vec3(.87,.64,.34)*exp(-abs(pole-.012)*147.);
 cabin+=warm*.177*exp(-abs(loop-.009)*116.)*smoothstep(.012,.053,strap);
 // Fittings change angle as each moving loop rocks to a stop.
 float collar=1.-smoothstep(.009,.021,abs(rail.y-1.421));
 cabin+=vec3(.092,.113,.109)*collar*(1.-smoothstep(.017,.046,abs(loopX)));
 cabin+=warm*.46*exp(-abs(rail.y-1.654)*58.);
 if(openDoor){
   float shadow=smoothstep(.013,.16,.4-abs(p.x))*smoothstep(.0,.23,origin.y);
   float tread=exp(-abs(origin.y-.06)*76.);
   return lit*(cabin*(.55+.45*shadow)+warm*(.45*tread+.65*exp(-abs(origin.y-1.8)*33.)));
 }
 float soot=noise(vec2(local*49.,height*2.7))-.5;
 float film=weather.w*(.078+.085*soot);
 vec3 gloss=vec3(.091,.184,.174)*film;
 vec2 reflected=P.xy-v.xy*(2.693/max(.219,v.z));
 float fixture=abs(mod(reflected.x+2.+.139*soot,4.)-2.);
 float posts=exp(-fixture*6.28);
 float lip=exp(-abs(reflected.y+.708-.24*soot)*34.);
 gloss+=vec3(.081,.226,.261)*(.24*posts+lip*(.16+.42*posts))*weather.w;
 gloss+=vec3(.067,.17,.18)*smoothstep(.41,.5,abs(fract(local*8.6+soot*.27)-.5))*film;
 float strip=exp(-abs(height+.573)*81.);
 // Water is dragged back while the train is moving. Keep the larger
 // beads fixed to the glass as the pocket leaves slide past a seat.
 float speed=clock<7.?8.*(1.-max(.0,clock)/7.):max(.0,1.08*(clock-14.));
 vec2 streak=vec2(local-height*speed*.048,height);
 float run=noise(streak*vec2(67.,3.41)+vec2(.0,t*.73));
 float tiny=noise(streak*vec2(58.,71.));
 float bead=smoothstep(.71,.91,tiny)*smoothstep(.41,.97,run);
 float corner=smoothstep(-.2,-.057,edge);
 gloss+=weather.w*vec3(.118,.237,.263)*(bead+.19*corner*run);
 cabin*=1.-weather.w*(.076*run+.194*corner);
 cabin+=warm*(.34*strip+.10*exp(-abs(p.y-dim.y+.067)*32.));
 // One pane on the motor coach catches the delayed handwriting from
 // the station. The image stays on that sheet of glass as it departs.
 if(relayImage.x>.0&&car==2.&&panel==.0){
   vec3 script=motorWindow(p);
   float shutter=smoothstep(.04,.31,relayImage.x);
   cabin*=1.-shutter*.69;
   gloss+=script*(1.07-.38*bead)*(.87+.26*tiny);
 }
 return lit*(cabin*(1.-trim)*(.95+.14*soot)+gloss+
    vec3(.02,.041,.046)*smoothstep(-.024,.0,edge)+vec3(.085,.074,.042)*exp(-abs(edge+.039)*123.));
}

vec3 cabGlass(vec3 v,float lit){
 // A deeper driver silhouette just behind the wiper plane. The glass
 // reflects a broken line of cold canopy lights at a grazing angle.
 vec2 p=vec2(P.z+11.57,P.y+.564);
 vec2 driver=p-v.zy*(.48/max(.21,abs(v.x)))-vec2(.43,.025);
 float head=oval(driver,vec2(.123,.159));
 float jacket=oval(driver+vec2(.0,.276),vec2(.293,.207));
 float mask=smoothstep(-.006,.018,min(head,jacket));
 float glass=weather.w*noise(vec2(P.z*36.,P.y*4.82));
 float strip=exp(-abs(p.y-.243)*27.);
 float reflected=exp(-abs(p.y-.264+.39*v.y)*8.71);
 vec3 cab=vec3(.21,.105,.041)*mask*(.47+.72*strip);
 cab+=vec3(.08,.256,.31)*(.108+.52*glass)*reflected;
 return lit*cab+vec3(.009,.013,.016);
}
`;

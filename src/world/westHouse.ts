import { Fx } from './mesh';

// The upper kitchen is still lit when the grid drops. The lower room is
// the reply, on a separate circuit. Keep this glass and the interior rays
// registered to the same mullions, even from the far corner of 4B.
export const kitchen = { x: 10.67, y: 8.29, z: -23.495, width: 2.56, height: 1.53, storey: 3.2 };

export const witnessWindow = `
// A resident steps out of the doorway, lifts a corner of the blind,
// then looks down the line. The forearm reaches the glass while the
// shoulders remain further into the room. Distances are in metres.
float witness(vec2 p,vec2 slope,float approach,float lift,float aa){
 float breathe=sin(time*2.41)*(1.-calm)*.006;
 vec2 torso=p-slope*.491-vec2(mix(-1.28,-.227,approach),breathe);
 vec2 shirt=torso+vec2(0.,.362);
 shirt.x+=.107*shirt.y;
 float body=oval(shirt,vec2(.176+.022*cos(11.*shirt.y),.556));
 float shoulderY=.084-.027*lift;
 body=min(body,strokeDistance(torso,vec2(-.122,.017),vec2(.129,shoulderY))-.083);
 // The other elbow braces against the sill, behind the left jamb.
 vec2 left=torso+vec2(.121,.0);
 body=min(body,strokeDistance(left,vec2(.0),vec2(-.109,-.285))-.068);
 body=min(body,strokeDistance(left,vec2(-.109,-.285),vec2(-.124,-.545))-.047);
 float turn=lift*.063+.019*(1.-calm)*sin(time*.61);
 vec2 skull=torso+slope*.1-vec2(-.05+turn,.316-.023*lift);
 float head=oval(skull,vec2(.113,.148));
 head=min(head,oval(skull-vec2(.031,-.052),vec2(.083,.088)));
 head=min(head,oval(skull-vec2(-.101,.043),vec2(.057,.061)));
 head=min(head,oval(skull-vec2(.109,-.036),vec2(.023,.018)));
 head=min(head,strokeDistance(skull,vec2(-.02,-.083),vec2(-.053,-.197))-.067);
 // Hand in front of the blind, thumb curling around its weighted rail.
 float reachArm=smoothstep(.22,1.,approach);
 vec2 wrist=vec2(.248,.192+.338*lift)+slope*.086;
 vec2 shoulder=p-torso+vec2(.142,.046);
 wrist=mix(shoulder+vec2(.167,-.56),wrist,reachArm);
 // Solve two projected segments in the plane of the window. Their
 // apparent lengths shorten as her hand reaches toward the glass.
 vec2 toHand=wrist-shoulder;
 float span=max(.001,length(toHand));
 vec2 bend=vec2(toHand.y,-toHand.x)/span;
 float halfSpan=.5*span;
 float reachLength=.317+.059*lift;
 vec2 elbow=mix(shoulder,wrist,.5)+bend*sqrt(max(.0,square(reachLength)-square(halfSpan)));
 float sleeve=strokeDistance(p,shoulder,elbow)-.079;
 sleeve=min(sleeve,strokeDistance(p,elbow,mix(elbow,wrist,.85))-.053);
 float arm=strokeDistance(p,elbow,wrist)-.035;
 vec2 hand=p-wrist;
 arm=min(arm,oval(hand-vec2(-.012,.042),vec2(.043,.061)));
 arm=min(arm,strokeDistance(hand,vec2(-.027,.023),vec2(-.069,.059))-.014);
 float silhouette=min(head,min(body,min(sleeve,arm)));
 return .021+.979*smoothstep(-aa,aa,silhouette);
}
vec3 westHouse(vec3 base,vec3 v){
 bool upper=fx==${Fx.Vacant};
 vec2 p=P.xy-vec2(${kitchen.x},upper?${kitchen.y}:${kitchen.y - kitchen.storey});
 vec2 slope=v.xy/max(.32,v.z);
 vec2 cloth=p-slope*.133;
 vec2 room=p-slope*1.01;
 vec2 desk=p-slope*.59;
 float aa=clamp(.65*length(fwidth(p)),.006,.039);
 float approach=smoothstep(.03,.94,1.-power.x);
 float lift=smoothstep(.04,.96,1.-power.y)*approach;
 float fold=cos(cloth.x*34.+.75*cloth.y);
 float gathered=smoothstep(.86,.921,abs(cloth.x+.061*cloth.y-.087));
 float fabric=mix(1.,.34+.16*fold,gathered);
 float corner=smoothstep(-.89,.219,cloth.x)*(1.-smoothstep(.38,1.42,cloth.x));
 float rail=upper?.203+corner*.338*lift:.527;
 float blind=smoothstep(rail-aa,rail+aa,cloth.y);
 float slat=.74+.19*cos(69.*(cloth.y-rail));
 fabric*=1.-blind*mix(slat,.76,smoothstep(.013,.029,aa));
 fabric*=.39+.61*smoothstep(.013,.013+aa,abs(cloth.y-rail));
 // Slumped shades at two different depths, and the strip of light
 // grazing the ceiling beyond. Desaturate only the tiny hot core.
 vec2 lamp=room-(upper?vec2(1.05,.573):vec2(.104,.449));
 float bulb=dot(lamp,lamp);
 float shade=.423+.244*room.y+.552/(1.+bulb*3.1);
 float taper=.187-.54*lamp.y;
 float cover=step(.0,lamp.y)*step(lamp.y,.16)*step(abs(lamp.x),taper);
 shade*=1.-.86*max(cover,step(.159,lamp.y)*step(abs(lamp.x),.008));
 shade+=1.29/(1.+bulb*92.)+3.4*exp(-bulb*419.);
 if(upper){
   // A narrow china cabinet. Jars on two shelves, stacks of plates
   // and the lower credenza break up the warm wall behind the kitchen.
   vec2 cupboard=room-vec2(1.01,.026);
   float shelf=step(abs(cupboard.x),.51)*step(cupboard.y,.207);
   vec2 c=fract(cupboard*vec2(5.,3.))-.5;
   float stock=hash(floor(cupboard*vec2(5.,3.)));
   float jar=step(abs(c.x),.343)*step(c.y,stock*.47-.058)*step(.2,stock);
   shelf*=max(.134,max(.61*jar,step(.437,abs(c.y))));
   float counter=1.-smoothstep(-.442,-.442+aa,desk.y);
   shade*=1.-.944*max(counter,shelf);
   vec2 pot=desk-vec2(.701,-.338);
   float kettle=oval(pot,vec2(.132,.117));
   kettle=max(kettle,pot.y-.073);
   kettle=min(kettle,oval(pot-vec2(.0,.068),vec2(.102,.026)));
   kettle=min(kettle,length(pot-vec2(.0,.101))-.018);
   kettle=min(kettle,abs(length(pot-vec2(-.121,.012))-.076)-.014);
   kettle=min(kettle,strokeDistance(pot,vec2(.086,-.041),vec2(.209,.069))-.021);
   shade*=.046+.954*smoothstep(-aa,aa,kettle);
   if(approach>.0)shade*=witness(p,slope,approach,lift,aa);
 }else{
   vec2 tv=desk-vec2(.088,-.03);
   float monitor=max(abs(tv.x)-.24,abs(tv.y)-.154);
   float feet=max(abs(tv.x)-.037,tv.y+.151);
   float worktop=desk.y+.29;
   vec2 leaves=desk-vec2(.69,-.169);
   float plant=max(abs(leaves.x)-(.096+.21*leaves.y),leaves.y);
   for(int i=-2;i<3;i++){
     float j=float(i);
     vec2 stem=vec2(.083*j,.19+.071*cos(j*2.9));
     plant=min(plant,strokeDistance(leaves,vec2(.0),stem)-.01);
     plant=min(plant,strokeDistance(leaves,stem*.68,stem*1.09)-.038);
   }
   float shadow=min(min(monitor,feet),min(worktop,plant));
   shade*=.054+.946*smoothstep(-aa,aa,shadow);
 }
 vec2 frame=smoothstep(vec2(.0),vec2(.088),vec2(${kitchen.width / 2},${kitchen.height / 2})-abs(p));
 float wet=noise(P.xy*vec2(41.,2.8));
 return base*shade*fabric*(.178+1.674*frame.x*frame.y)*(.89+.214*wet)
   +vec3(.014,.036,.048)*weather.w*power.x*wet;
}
`;

// The truss carries fourteen panes. The transfer hall is on the
// hospital supply and keeps running when the street loses power.
export const bridge = {
  x: 21.772, y: 7.31, z: -25.708, floor: 6.106, pitch: .822, height: 1.84,
};

export const bridgeLights = `
float orderly(vec2 p,float travelled){
 float phase=travelled/1.49;
 float rise=.028*cos(phase*12.566+.33);
 vec2 hip=vec2(.0,.917+rise);
 vec2 shoulder=vec2(.117,1.389+rise);
 vec2 head=shoulder+vec2(.087,.227);
 float coat=strokeDistance(p,hip,shoulder)-.142;
 float hood=oval(p-head,vec2(.108,.138));
 hood=min(hood,oval(p-head-vec2(.048,-.058),vec2(.077,.071)));
 hood=min(hood,strokeDistance(p,shoulder,head)-.077);
 // A hand stays on the bar. The elbow flexes as the shoulder rises.
 vec2 grip=vec2(.549,1.024);
 vec2 elbow=shoulder+vec2(.103,-.301-.41*rise);
 float sleeve=strokeDistance(p,shoulder,elbow)-.079;
 sleeve=min(sleeve,strokeDistance(p,elbow,grip)-.049);
 float person=min(min(coat,hood),sleeve);
 for(int i=0;i<2;i++){
   float t=fract(phase+.5*float(i));
   float moving=smoothstep(.5,.99,t);
   float lift=max(.0,-sin(t*6.283));
   vec2 shoe=vec2(1.49*(.25-t+moving),.076+.149*lift);
   vec2 knee=mix(hip,shoe,.48)+vec2(.061+.191*lift,.0);
   person=min(person,strokeDistance(p,hip,knee)-.089);
   person=min(person,strokeDistance(p,knee,shoe)-.062);
   person=min(person,oval(p-shoe-vec2(.041,-.015),vec2(.133,.059)));
 }
 return person;
}

vec3 mercyBridge(vec3 v,float lit){
 vec2 near=P.xy-vec2(${bridge.x},${bridge.floor});
 vec2 ray=v.xy/max(.22,v.z);
 vec2 farWall=near-ray*1.874;
 vec2 aisle=near-ray*.718;
 float aa=clamp(.65*length(fwidth(aisle)),.006,.045);
 float powerLoss=1.-power.z;
 vec3 mint=vec3(.39,.883,.864);
 vec3 white=mix(mint,vec3(.847,.692,.434),powerLoss*.53);
 float bay=abs(mod(farWall.x+1.233,2.466)-1.233);
 float tube=exp(-abs(farWall.y-2.117)*24.)*(1.-smoothstep(.76,.922,bay));
 float recess=1.-smoothstep(.91,1.042,bay);
 float paint=step(farWall.y,1.016);
 float guard=exp(-abs(farWall.y-.89)*39.);
 float key=.089+.16*recess+.139*smoothstep(.243,2.041,farWall.y);
 vec3 hall=white*key*(1.-.49*paint-.31*guard)+white*tube*1.77;
 hall*=.36+.64*smoothstep(.043,.13,abs(bay-1.189));
 // A covered trolley crosses the illuminated wall. The empty one
 // returns later. The orderlies keep walking during the changeover.
 float t=mix(mod(time,47.),5.12,calm);
 bool outbound=t<22.;
 float distanceAlong=(outbound?t-1.23:t-24.8)*(outbound?1.537:1.267);
 vec2 p=vec2(aisle.x*(outbound?1.:-1.)+9.32-distanceAlong,aisle.y);
 if(p.x>-.78&&p.x<3.12){
   float walker=orderly(p,distanceAlong);
   vec2 cart=p-vec2(1.557,.83);
   float frame=max(abs(cart.x)-1.018,abs(cart.y)-.078);
   float rail=abs(abs(cart.x)-.998)-.028;
   frame=min(frame,max(rail,abs(cart.y-.023)-.197));
   float legs=abs(abs(cart.x)-.664+.19*cart.y)-.032;
   frame=min(frame,max(legs,abs(cart.y+.346)-.347));
   float cover=max(abs(cart.x)-.948,abs(cart.y-.114)-.063);
   if(outbound){
     cover=min(cover,oval(cart-vec2(-.063,.138),vec2(.812,.182)));
     cover=min(cover,oval(cart-vec2(-.743,.22),vec2(.137,.109)));
     float pole=max(abs(cart.x+.782)-.017,abs(cart.y-.526)-.526);
     float pouch=max(abs(cart.x+.705)-.066,abs(cart.y-.924)-.107);
     frame=min(frame,min(pole,pouch));
   }
   float mask=1.-smoothstep(-aa,aa,min(walker,frame));
   float sheet=1.-smoothstep(-aa,aa,cover);
   float linen=.73+.46*exp(-abs(cover)*47.);
   hall=mix(hall,white*vec3(.089,.112,.156)*linen,sheet);
   hall=mix(hall,vec3(.006,.032,.048)+.092*white*exp(-abs(walker)*81.),mask);
 }
 float glass=noise(P.xy*vec2(39.,1.43));
 float drips=weather.w*(.14+.72*glass);
 float reflection=exp(-abs(near.y-.662+.41*v.x-.051*glass)*8.);
 hall+=vec3(.034,.091,.114)*drips;
 hall+=vec3(.161,.034,.01)*power.z*reflection*drips;
 return hall*lit;
}
`;

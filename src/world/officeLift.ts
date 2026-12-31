import { type Mesh, M, Fx } from './mesh';

// The old external lift occupies the centre bay of the river office.
// The roof landing, box girders and illuminated interior share this datum.
export const shaft = { x: -19.42, z: -61.814, top: 24.91, pitch: 3.2, storeys: 12, width: 2.048 };

export function officeLift(b: Mesh) {
  const { x, z, top, pitch, storeys, width } = shaft;
  const height = pitch * storeys, centre = top - height * .5;
  const steel = 0x384950, dark = 0x202c33;
  b.plate([x, centre, z], width, height, 0x365568, M.Windows, Fx.Office, [0, 0, 1, storeys]);
  for (const dir of [-1, 1]) {
    const edge = x + dir * width * .5;
    b.box(edge, centre, z - 1.02, .112, height, 2.107, steel, M.Steel, 0, Fx.Office);
    b.box(edge, centre, z + .08, .184, height, .132, dark, M.Steel, 0, Fx.Office);
  }
  for (let i = 0; i < storeys; i++) {
    const y = top - pitch * i;
    b.box(x, y, z + .06, width + .21, .148, .22, steel, M.Steel, 0, Fx.Office);
    b.box(x + .77, y - .154, z + .102, .183, .091, .124, 0xff8921, M.Light, 0, Fx.Office);
  }
  b.box(x, top + .713, z - .89, width + .34, 1.514, 2.379, dark, M.Steel, 0, Fx.Office);
  b.box(x, top + 1.481, z - .89, width + .55, .141, 2.631, steel, M.Steel, 0, Fx.Office);
}

export const liftWindow = `
vec3 officeCar(vec3 v,float lit){
 vec2 p=P.xy-vec2(${shaft.x},${shaft.top});
 vec2 ray=v.xy/max(.25,v.z);
 vec2 near=p-ray*.231;
 vec2 interior=p-ray*1.168;
 float pitch=${shaft.pitch};
 // Twelve floors with pauses for loading. Cubic ease brings the car
 // fully to rest at both landings without a visible change of speed.
 float t=mix(mod(time+1.29,53.),13.,calm);
 float ride=smoothstep(.0,12.88,t)-smoothstep(24.,36.88,t);
 float centre=mix(-${shaft.storeys - .5}*pitch,-.5*pitch,ride);
 float h=near.y-centre;
 float shaftEdge=abs(near.x);
 float cable=abs(abs(interior.x)-.719);
 float rail=1.-smoothstep(.0,.051,cable);
 float signal=1.-smoothstep(.0,.28,abs(near.y-centre));
 float rib=abs(mod(interior.y,pitch)-pitch*.5);
 float wall=1.-smoothstep(.0,.219,abs(rib-1.446));
 vec3 glass=vec3(.029,.094,.124)*(.29+.29*wall+.34*rail);
 if(abs(h)<1.46&&shaftEdge<.944){
   float shell=smoothstep(.69,.77,shaftEdge)+smoothstep(.93,1.103,abs(h));
   // The rider steps through the landing door, clearing the light
   // before the empty return trip. A handle and case trail the wrist.
   float exitTrip=smoothstep(14.86,16.79,t);
   float pace=sin(exitTrip*12.)*sin(exitTrip*3.14159);
   vec2 cabin=interior-vec2(.068+1.79*exitTrip,centre-.029*pace*pace);
   float head=oval(cabin-vec2(.049,.536),vec2(.112,.147));
   float neck=strokeDistance(cabin,vec2(.026,.428),vec2(.0,.334))-.062;
   float coat=strokeDistance(cabin,vec2(.0,.214),vec2(-.024,-.298))-.161;
   float collar=oval(cabin-vec2(.023,.289),vec2(.177,.083));
   float leg=abs(cabin.x+.021)-abs(.079-pace*(cabin.y+.256)*.45);
   float trousers=max(abs(leg)-.077,cabin.y+.349);
   vec2 wrist=vec2(-.232-.107*pace,-.248);
   float arm=strokeDistance(cabin,vec2(-.105,.233),wrist)-.058;
   float handle=strokeDistance(cabin,wrist,wrist-vec2(.0,.117))-.029;
   float bag=max(abs(cabin.x-wrist.x)-.149,abs(cabin.y+.463)-.124);
   float body=min(min(head,neck),min(coat,collar));
   float shape=min(body,min(min(arm,handle),min(trousers,bag)));
   float passenger=1.-smoothstep(-.019,.029,shape);
   float lights=1.-smoothstep(.035,.076,abs(h-.87));
   float line=exp(-abs(h+.19)*31.);
   float shade=(.53+.27*h+lights*2.7)*(1.-.86*line);
   shade*=1.-.94*passenger;
   shade*=.47+.53*smoothstep(.0,.043,abs(near.x));
   glass+=vec3(2.07,1.29,.486)*shade*(1.-sat(shell));
   glass+=vec3(.074,.236,.34)*shell*(.53+.51*signal);
 }
 float rain=noise(P.xy*vec2(34.,.79));
 return lit*(glass+weather.w*vec3(.023,.037,.083)*rain);
}
`;

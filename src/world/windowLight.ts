import { blinds } from './space';
import { paneWater, transmittedRain } from './paneOptics';
import { Tile } from './mesh';
import { beamArea } from './platformBeam';

export const lightning = `
${paneWater}
const vec3 coldKey=vec3(.69,.814,1.);
float blindOpening(vec2 atPane){
 float y=atPane.y-.514*(.012+${blinds.drop});
 float row=clamp(round((${blinds.top}-y)/blindPose.z),0.,${blinds.count-1}.);
 float distance=abs(y-(${blinds.top}-row*blindPose.z));
 return smoothstep(blindPose.w-.0035,blindPose.w+.0035,distance);
}
float portal(vec2 atPane){
 vec2 edge=abs(atPane-vec2(0.,1.614))-vec2(3.96,1.027);
 return (1.-smoothstep(-.012,.012,max(edge.x,edge.y)))*blindOpening(atPane);
}
// Four 7.96 m cars, including the narrower light through each pair
// of doors. Use the same apertures for the airborne and surface light.
float coachWindows(float x,float travel){
 float car=mod(x,7.96)-3.98;
 float column=round(car);
 float glass=1.-smoothstep(.294,.436+.019*travel,abs(car-column));
 float doorLight=abs(column)==2.?.48:1.;
 return glass*doorLight*(1.-smoothstep(3.21,3.55,abs(car)))*(1.-smoothstep(14.98,15.92,abs(x)));
}
`;

// Project the beams with the same basis as the street shadow camera.
// Both the participating medium and the surface it hits use this aperture.
export const platformRadiance = `
vec3 platformLight(vec2 atPane,float travel){
 float night=(1.-dawn)*power.x;
 if(night<=.0||atPane.y<=.57||atPane.y>=2.77||abs(atPane.x)>4.)return vec3(0.);
 float bay=abs(fract(atPane.x*.625)-.5);
 float edge=.042+.015*travel;
 float open=smoothstep(.008,edge,bay);
 float transmittance=night*open/(1.+travel*travel*.102);
 vec2 st=(atPane-vec2(.0,${beamArea.bottom}))/vec2(${beamArea.width},${beamArea.height})+vec2(.5,.0);
 float cone=textureLod(materials,vec3(st,${Tile.Weather}.),0.).a;
 float x=atPane.x*1.46-train*.62;
 float amber=abs(x)<15.92?coachWindows(x,travel)*exp(-abs(atPane.y-.91)*4.37)*smoothstep(.57,.84,atPane.y):0.;
 vec3 key=vec3(.081,.491,1.04)*(${beamArea.peak}*cone*cone);
 return (key+vec3(.72,.231,.063)*amber)*transmittance;
}
`;
export const windowLight = platformRadiance + transmittedRain;

// Fresnel reflections from the two main sources across the glass. The
// window frames and the level of the blinds cut into their silhouettes.
export const reflectedLights = `
vec3 reflectedNeon(vec3 ray,float rough,float cover){
 float spread=rough*rough;
 float distance=max(0.,P.z+3.);
 float visibility=cover*(1.-dawn)*(1.-slats*.93);
 vec2 hit=P.xy+ray.xy*(P.z-coffeeHouse.z)/max(.08,-ray.z)-coffeeHouse.xy;
 float broad=1.+spread*14.;
 float circle=length(hit/vec2(broad,1.7*broad));
 float sign=1./(1.+circle*circle);
 vec3 light=vec3(1.,.045,.014)*power.y*sign*.77;
 light+=vec3(.109,.499,.658)*power.y*sign*sign;
 // A slim line running across the station canopy breaks into pools on
 // rough and scored boards. Let the moving varnish normal bend the line.
 vec2 station=P.xy+ray.xy*(P.z+12.96)/max(.08,-ray.z);
 float floorStreak=exp(-abs(station.y-1.42)/(.53+spread*10.));
 float lightBar=abs(mod(station.x,4.)-2.);
 float tube=(.41+.59*(1.-smoothstep(.72,1.63,lightBar)))*floorStreak;
 float board=exp(-length((station-vec2(1.84,2.1))*vec2(.51,.43))/(1.+spread*2.7));
 light+=power.x*(vec3(.16,.93,1.31)*tube+mix(vec3(1.51,.344,.05),vec3(.12,.95,1.),fixedSign)*board);
 return light*visibility/(.52+distance*.21+rough*2.3);
}
`;

// The wet pane scatters the light coming up from the track. Use a
// virtual strip of emitters behind the glass for the transmitted light.
export const trainImage = { height: 1.29, distance: 3.45 } as const;

// The carriage image is projected analytically, independent of surface
// water. Its soft lower edge reaches the sill and the cat's shoulders.
export const paneProjection = `
float carriageSweep(vec3 p,vec3 n){
 float travel=max(.0,p.z+3.012);
 float x=p.x*(1.46-.076*travel)-train*.62;
 float opening=coachWindows(x,travel);
 // A fixed upward direction misses the bed. Intersect the line from
 // each receiver to the virtual source with the window instead.
 float rise=(${trainImage.height}-p.y)/(${trainImage.distance}+travel);
 vec2 pane=vec2(p.x-.18*travel,p.y+rise*travel);
 float height=abs(pane.y-${trainImage.height});
 float skirt=.28*(1.-smoothstep(.19,1.08,travel))*step(pane.y,${trainImage.height});
 float stripe=1.-smoothstep(.33,.51+.058*travel+skirt,height);
 float muntin=smoothstep(.011,.081,abs(fract(pane.x*.625)-.5));
 float through=travel<.24?1.:portal(pane);
 float cosine=sat(dot(n,vec3(-.18,rise,-1.)));
 float beam=paneSource.x*through*stripe*opening*muntin;
 return beam*(.105+cosine);
}
`;

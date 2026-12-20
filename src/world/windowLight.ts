import { blinds } from './space';

export const lightning = `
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
`;

// Project the beams with the same basis as the street shadow camera.
// Both the participating medium and the surface it hits use this aperture.
export const windowLight = `
vec3 platformLight(vec2 atPane,float travel){
 float night=(1.-dawn)*power.x;
 float aperture=smoothstep(.57,.84,atPane.y)*(1.-smoothstep(2.42,2.77,atPane.y));
 if(aperture<=.0||night<=.0)return vec3(0.);
 float bay=abs(fract(atPane.x*.625)-.5);
 float edge=.042+.015*travel;
 float open=smoothstep(.008,edge,bay);
 float transmittance=night*aperture*open/(1.+travel*travel*.102);
 // Broken light from wet canopy panels, with a warmer moving band
 // in the direction of the carriage windows.
 float across=atPane.x+.19*atPane.y;
 float strip=exp(-abs(atPane.y-1.42)*2.71);
 float gap=smoothstep(.01,.19,abs(fract((across+.24)*1.24)-.5));
 float beamA=exp(-abs(across-.36)*3.9);
 float beamB=exp(-abs(across+1.67)*2.05);
 float cone=.19+.78*beamA+.72*beamB+.32*strip*gap;
 float x=atPane.x+.14*atPane.y-train*.37;
 float stop=(1.-smoothstep(5.1,8.5,abs(x)))*exp(-abs(atPane.y-.91)*3.46);
 float amber=stop*smoothstep(.11,.34,abs(fract(x*.96)-.5));
 vec3 key=vec3(.074,.593,1.09)*cone;
 return (key+vec3(.85,.257,.038)*amber)*transmittance;
}
`;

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

// Project in pane space so the bright lip follows the window. The
// normal already sampled for the receiver scatters it.
export const paneProjection = `
float caustic(vec2 pane,vec2 grain,float travel){
 vec2 p=pane*vec2(21.3,4.7);
 float lane=floor(p.x);
 float seed=hash(vec2(lane,147.));
 float y=p.y+paneSource.z+seed;
 float offset=.064*sin(pane.y*9.13+seed*31.);
 vec2 q=vec2(fract(p.x)-.5+offset,fract(y)-.5);
 q+=(grain-.5)*.136;
 q.x+=weather.z*q.y;
 vec2 r=q*vec2(6.6,2.38);
 float rim=abs(dot(r,r)-.57);
 float focus=1.-smoothstep(.02,.31+.084*travel,rim);
 float trail=1.-smoothstep(.006,.069,abs(q.x));
 return (focus*(.31+.83*smoothstep(-.35,.17,q.y))+.23*trail)*seed/(1.+travel*travel);
}
float carriageSweep(vec3 p,vec3 n){
 float travel=max(.0,p.z+3.012);
 // Project the four 7.96 m cars, including the narrower light through
 // each pair of doors. Nearby blinds see the highest-contrast edges.
 float x=p.x*(1.46-.076*travel)-train*.62;
 float car=mod(x,7.96)-3.98;
 float local=abs(car-round(car));
 float glass=1.-smoothstep(.294,.436+.019*travel,local);
 float doorLight=abs(round(car))==2.?.48:1.;
 float opening=glass*doorLight*(1.-smoothstep(3.21,3.55,abs(car)));
 // A fixed upward direction misses the bed. Intersect the line from
 // each receiver to the virtual source with the window instead.
 float rise=(${trainImage.height}-p.y)/(${trainImage.distance}+travel);
 vec2 pane=vec2(p.x-.18*travel,p.y+rise*travel);
 float height=abs(pane.y-${trainImage.height});
 float stripe=1.-smoothstep(.33,.51+.058*travel,height);
 float muntin=smoothstep(.011,.081,abs(fract(pane.x*.625)-.5));
 float through=travel<.24?1.:portal(pane);
 float cosine=sat(dot(n,vec3(-.18,rise,-1.)));
 float beam=paneSource.x*through*stripe*opening*muntin*(1.-smoothstep(14.98,15.92,abs(x)));
 return beam*(.105+cosine);
}
`;

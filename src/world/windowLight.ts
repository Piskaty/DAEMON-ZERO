// Project the beams with the same basis as the street shadow camera.
// Both the participating medium and the surface it hits use this aperture.
export const windowLight = `
vec3 platformLight(vec2 atPane,float travel){
 float night=(1.-dawn)*power.x;
 float aperture=smoothstep(.57,.84,atPane.y)*(1.-smoothstep(2.42,2.77,atPane.y));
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

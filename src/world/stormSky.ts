// Orthographic angular coordinates keep the discharge stable as the camera
// moves. Each branch shares its starting point with the main channel.
export const stormSky = `
float channelX(float y){
 float seed=storm.z*71.;
 return storm.z+.082*noise(vec2(y*7.,seed))+.034*noise(vec2(y*31.,seed))
       +.012*noise(vec2(y*119.,seed))-.098*y;
}
float filamentGlow(float delta,float width){
 float d=abs(delta);
 return 9.*(1.-smoothstep(.00037,.00124+width,d))+.51*exp(-d*108.)+.09*exp(-d*22.);
}
float discharge(vec2 q){
 float width=max(.0004,1.52/view.y);
 float core=filamentGlow(q.x-channelX(q.y),width);
 for(int i=0;i<3;i++){
   float h=.37+float(i)*.163;
   float t=h-q.y;
   if(t>0. && t<.24){
     float dir=i==1?1.:-1.;
     float branch=channelX(h)+dir*t*(.66+.48*noise(vec2(t*29.,h*71.)));
     core+=.46*filamentGlow(q.x-branch,width)*(1.-smoothstep(.02,.24,t));
   }
 }
 return core*smoothstep(-.044,.05,q.y)*(1.-smoothstep(.57,.84,q.y));
}
vec3 skyRadiance(vec3 ray,float yard){
 vec2 p=ray.xz/max(.13,ray.y+.12);
 vec2 drift=time*vec2(.004,.001)*(1.-calm);
 vec2 cloudFront=p*1.17+drift+weather.z*.028;
 float low=exp(-max(0.,ray.y)*3.3);
 vec3 night=mix(vec3(.001,.006,.02),vec3(.045,.148,.253),low);
 vec3 sunrise=mix(vec3(.099,.205,.28),vec3(1.,.612,.331),low);
 vec3 source=normalize(vec3(storm.z,.49,-1.));
 float mu=dot(ray,source);
 const float g=.58;
 float hg=(1.-g*g)*pow(max(.01,1.+g*g-2.*g*mu),-1.5);
 float transmittance=1.;
 vec3 light=vec3(0.);
 for(int i=0;i<3;i++){
   float h=float(i);
   vec2 st=cloudFront*(1.+.41*h)+vec2(12.74*h,h)+drift*(h*.35);
   float mass=.68*noise(st)+.32*noise(st*3.34);
   float density=smoothstep(.22,.82,mass)*(.42+.74*weather.x);
   float optical=exp(-density*(.71+.38*low));
   vec3 tint=night*(.23+1.47*mass)*(.21+yard);
   tint+=vec3(.058,.024,.009)*low*power.z*mass*exp(-abs(ray.x+.12)*3.6);
   vec3 sheet=vec3(.68,.81,1.)*(storm.x+storm.y)*(.049+.052*hg)*(.38+.22*h)*(.36+.83*mass);
   light+=transmittance*(1.-optical)*(mix(tint,sunrise,dawn)+sheet);
   transmittance*=optical;
 }
 light+=transmittance*mix(night*(.21+yard),sunrise,dawn);
 if(storm.w>.001 && ray.z<-.3){
   vec2 q=ray.xy/-ray.z;
   if(abs(q.x-storm.z)<.43)light+=storm.w*vec3(.74,.867,1.)*discharge(q);
 }
 return light;
}
`;

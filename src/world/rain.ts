import { Tile, tileSize } from './mesh';
import { railArcPoint } from './railEvents';

// Glass is shaded at the real surface. Drops move in pane coordinates,
// while rain in the street is evaluated on three planes behind that point.
export const rain = `
uniform sampler2D runoff;
uniform sampler2D paneFilm;
// Keep the layer IDs as uniforms. Folding them into the column hash
// changes enough low bits on Metal to move streaks to different cells.
uniform vec3 rainLayers;
vec4 rivulets(vec2 p,out float wake){
 if(!hasRunoff(textureSize(runoff,0))){wake=.0;return vec4(0.);}
 vec2 st=runoffST(p,abs(N.z)>.5);
 vec4 h=textureLod(runoff,st,0.);
 wake=h.g;
 // The caustic footprint surrounds the water. Outside it and the
 // cap, dry pixels need neither a gradient nor a refracted ray.
 if(h.r+h.a==0.)return vec4(0.);
 // The height derivative captures the joined outline of merging drops.
 float dx=textureLodOffset(runoff,st,0.,ivec2(-1,0)).r-textureLodOffset(runoff,st,0.,ivec2(1,0)).r;
 float dy=textureLodOffset(runoff,st,0.,ivec2(0,-1)).r-textureLodOffset(runoff,st,0.,ivec2(0,1)).r;
 vec2 slope=vec2(dx,dy);
 float cap=smoothstep(.014,.275,h.r);
 float rim=smoothstep(.084,.59,length(slope))*cap;
 float caustic=rim*max(0.,dot(slope,vec2(.31,-.88)));
 float gleam=(1.-smoothstep(.0,.42,length(slope-vec2(-.34,.44))))*cap;
 return vec4(slope*(.61+cap),cap+.31*wake,caustic*.94+gleam+h.b*.09+wake*.076);
}
// Use the worker-baked cap profiles. Scale by their physical cell
// pitch here so the mip chain handles subpixel highlights in motion.
vec4 staticBeads(vec2 p,vec2 dx,vec2 dy){
 vec4 cell=textureGrad(materials,vec3(p*.1,${Tile.Beads}.),dx*.1,dy*.1);
 cell.rg=(cell.rg-128./255.)*(255./127.);
 return cell;
}
vec4 beads(vec2 p,float t,float slide){
 float lane=floor(p.x);
 float seed=hash(vec2(lane,17.6));
 // Gravity overcomes surface tension in short runs separated by hangs.
 float a=t*(.39+seed*.53)+58.*seed;
 float phase=a+.147*sin(a*6.28318);
 p.y+=seed*39.+slide*phase;
 vec2 id=floor(p);
 float h=hash(id);
 vec2 q=fract(p)-.5;
 q.x+=(hash(id+7.)-.5)*.57+slide*(sin(p.y*8.+seed*83.)*.045+sin(p.y*19.+h)*.019);
 q.y+=(hash(id-3.)-.5)*.36;
 q.y*=1.+slide*3.86;
 float size=.033+.137*h*h;
 // Capillary beads flatten against the pane. Running drops neck towards
 // the trail and shed small, irregular satellites as they accelerate.
 q.x+=q.y*(h-.52)*.28;
 q.y*=.7+.39*hash(id+11.);

 vec2 k=q/size;
 float tail=slide*(1.-smoothstep(.056,.41,abs(k.x)))*smoothstep(.0,.84,k.y)*(1.-smoothstep(2.,11.,k.y));
 k.y*=mix(1.,.72+.1*sin(a*6.28318),slide);
 k.x*=1.+slide*.22*clamp(k.y,-.89,1.);
 float d=length(k);
 d+=.047*sin(4.*k.x+h*13.)*sin(3.*k.y+seed*9.);

 float aa=clamp(.65*fwidth(d),.09,.53);
 float mask=(1.-smoothstep(1.-aa,1.+aa,d))*step(.26,h);
 float rim=smoothstep(.57,.98,d)*mask;
 float glint=1.-smoothstep(.031,.236+aa*.4,length(k-vec2(.31-.7*seed,.48)));
 float sparkle=glint*mask*smoothstep(.28,.76,h);
 float caustic=rim*sat(-k.y+.52*k.x)*(.28+.56*seed);
 return vec4(k*mask*(.46+.57*d)+vec2(k.x*tail,.0),mask+.44*tail,sparkle+caustic);
}

float falling(vec2 pane,vec2 dir,float layer,float t,float gustBase){
 vec2 p=pane-dir*(layer*layer*.59);
 // Vary trajectory with distance and gusts. A drop retains its own speed,
 // width and shutter length for the entire fall.
 float gust=.032*sin(t*.71+layer*2.7)+gustBase;
 p.x+=p.y*(weather.z*.65+gust+.019*layer);
 p.x*=16.+layer*3.;
 float column=hash(vec2(floor(p.x),layer*61.));
 p.y=p.y*(2.63+layer*.52)+t*(6.+10.*column+layer*1.81)+column*72.;
 vec2 cell=floor(p);
 vec3 scatter=texelFetch(materials,ivec3(ivec2(cell)&${tileSize-1},${Tile.Weather}),0).gbr;
 float id=scatter.x;
 vec2 q=fract(p)-.5+(scatter.yz-.5)*vec2(.69,.42);
 float lengthY=.093+id*id*.202;
 float widthX=.014+.026*column;
 float px=clamp(fwidth(p.x)*.58,.009,.29);
 float stripe=(1.-smoothstep(max(.0,widthX-px),widthX+px,abs(q.x)))*min(1.,widthX/px);
 stripe*=1.-smoothstep(.0,lengthY,abs(q.y));
 return stripe*smoothstep(.67-weather.x*.42,.97,id)*(.72-.088*layer);
}
vec4 wetGlass(vec3 n,vec3 v,vec2 st,float yard){
 bool frontPane=abs(N.z)>.5;
 vec2 p=vec2(frontPane?P.x:P.z,P.y);
 float clear=surfaceWater(P);
 float focus=smoothstep(.33,1.31,length(eye-P));
 float wet=sqrt(weather.x)*clear*(.61+.39*focus);
 vec4 textureGrain=texture(materials,vec3(p*vec2(1.46,.52),0.));
 vec2 wetUV=wetCoordinate(p,textureGrain.rg);
 float wake=0.;
 vec4 drop;
 if(detail>=.72){
   drop=rivulets(p,wake);
   // Sub-millimetre beads pinned to dust fade where a run has cleaned
   // the pane. Their contrast drops off below a pixel, preventing shimmer.
   float clearPath=1.-smoothstep(.0,.41,wake);
   // Compute the footprint before the branch. A quad straddling a
   // moving track still has well-defined derivatives on both sides.
   vec2 dx=dFdx(wetUV),dy=dFdy(wetUV);
   vec2 px=dFdx(p),py=dFdy(p);
   float footprint=length(abs(px)+abs(py));
   if(clearPath>.001){
     float near=1.-smoothstep(.0012,.011,footprint);
     float clustered=.38+.62*smoothstep(.19,.62,textureGrain.b*2.7-.85);
     // The coarse layer is resolved even from the far side of the room.
     // Condensation between the large drops resolves as you approach.
     vec4 layer=staticBeads(pinnedBeads(wetUV),pinnedBeads(dx),pinnedBeads(dy));
     const vec2 fine=vec2(42.,35.2);
     layer+=staticBeads(wetUV*fine+41.,dx*fine,dy*fine)*(.46+.38*near);
     if(detail>=.8&&near>.001)layer+=staticBeads(p*87.+4.,px*87.,py*87.)*.43*near;
     drop+=clearPath*layer*clustered*(.56+.79*focus);
   }
 }else{
   drop=beads(wetUV*vec2(13.1,2.7),time,1.);
   drop+=beads(wetUV*vec2(24.6,20.8),time,0.)*.87;
 }
 float seam=frontPane?abs(fract(p.x/1.6)-.5)*1.6:abs(fract((p.x+2.515)/.95)-.5)*.95;
 float dust=textureGrain.b*textureGrain.g;
 float edge=exp(-max(0.,min(seam,min(abs(p.y-2.68),p.y-.56)))*11.);
 float micro=clamp(.5+(textureGrain.a-.82)*4.,0.,1.);
 float mist=smoothstep(.36,.82,(.5+(textureGrain.b-.5)*2.)+.24*dust+.19*micro);
 float fog=clear*(.002+dust*.027+.013*mist+edge*(.028+.099*dust+.023*micro))*
      (weather.y+weather.x*.4)*(1.-smoothstep(.0,.49,wake));
 // Water condensed on the warm side scatters the backdrop separately
 // from the moving drops outside. Shearing it leaves two bright edges.
 float meniscus=0.;
 float palmShadow=0.;
 if(frontPane && wipe>.5 && p.y>.64 && p.y<2.64){
   vec2 qs=(p-vec2(-4.,.64))*vec2(.125,.5);
   vec2 stria=(textureGrain.rg-.5)*vec2(.73,.88);
   vec3 film=textureLod(paneFilm,qs+stria/vec2(2048.,512.),0.).rgb;
   float trace=smoothstep(.03,.94,film.r);
   float veil=film.b*film.b*(.187+.119*mist+.089*dust);
   fog=(fog+veil)*(1.-.969*trace);
   meniscus=film.g*(.32+.68*textureGrain.g);
   if(paneHand.x>.7){
     vec2 local=p-clearSpot.xy;
     float c=cos(paneHand.z),s=sin(paneHand.z);
     local=mat2(c,-s,s,c)*local;
     vec2 finger=local*vec2(65.,51.);
     palmShadow=.58*exp(-dot(finger,finger))*smoothstep(.9,1.,paneHand.x);
     vec2 palm=(local+vec2(.0,.085))*vec2(16.,10.);
     palmShadow+=.27*exp(-dot(palm,palm))*(1.-paneHand.y);
   }
 }
 // The long traces behind old drops have a narrower specular edge.
 vec2 flow=p*vec2(21.3,.83);
 float column=floor(flow.x);
 float h=hash(vec2(column,147.));
 float wander=flow.y*11.+h*31.;
 float side=fract(flow.x)-.5+.064*sin(wander)+.029*sin(wander*2.35)+.022*(micro-.5);
 float trail=flow.y+time*.074;
 float t=fract(trail);
 float track=smoothstep(.29,.73,textureLod(materials,vec3(
   (vec2(column,floor(trail)+t*t*(3.-2.*t))+.5)/${tileSize}.,${Tile.Weather}.),0.).r);
 float channel=track*(.19+.81*h)*(1.-smoothstep(.0,.069,abs(side)));
 drop.x+=sign(side)*channel*.38;
 drop.w+=channel*(.041+.19*micro);
 // A moving highlight runs along the thinning edges of older tracks.
 if(wake>.001)drop.w+=wake*smoothstep(.37,.84,noise(p*vec2(111.,6.)+vec2(.0,time*.39)))*.163;
 float cosine=clamp(abs(dot(n,v)),.001,1.);
 // Air to ordinary crown glass, averaged over both polarizations. The
 // rear interface adds a displaced, attenuated second image. Both planar
 // and box-projected captures are encoded, so apply the response here.
 const float ior=1.52;
 float inside=sqrt(1.-(1.-cosine*cosine)/(ior*ior));
 float rs=(cosine-ior*inside)/(cosine+ior*inside);
 float rp=(ior*cosine-inside)/(ior*cosine+inside);
 float fres=.5*(rs*rs+rp*rp);
 vec2 dir=vec2(frontPane?v.x:v.z,v.y)/max(.21,abs(dot(n,v)));
 float gustBase=weather.z*.23;
 // Independent atlas reads let the GPU overlap the layers.
 float streak=falling(p,dir,rainLayers.x,time,gustBase);
 streak+=falling(p,dir,rainLayers.y,time,gustBase);
 if(detail>=.8)streak+=falling(p,dir,rainLayers.z,time,gustBase);
 // Keep both samples inside the padding used in windowRects.
 // Refract from air into the water cap. Subtract the flat interface so
 // a clear pane has zero displacement, including at a grazing angle.
 vec2 bend=vec2(0.);
 if(dot(drop.xy,drop.xy)>1.e-9){
   vec3 incident=normalize(vec3(-dir,-1.));
   vec3 normal=normalize(vec3(drop.xy*wet*.94,1.));
   vec3 wetRay=refract(incident,normal,1./1.333);
   vec3 flatRay=refract(incident,vec3(0.,0.,1.),1./1.333);
   vec2 slope=flatRay.xy/max(.26,-flatRay.z)-wetRay.xy/max(.26,-wetRay.z);
   bend=clamp(slope*vec2(.038,.054),vec2(-.009,-.013),vec2(.009,.013));
 }
 vec3 ref;
 if(frontPane){
   vec2 path=st+bend;
   ref=textureLod(mirror,path,0.).rgb;
   if(detail>=.8){
     vec2 separation=.0022*vec2(v.x,v.y)/max(.6,inside);
     vec3 rear=textureLod(mirror,clamp(path+separation,.0,1.),0.).rgb;
     ref=mix(ref,rear*vec3(.949,.986,.969),.412*(1.-fres));
   }
 }else{
   // The mirror camera reflects about z. A side window instead sees
   // the actual interior on the other side of the x-facing normal.
   vec3 r=reflect(-v,n);
   r.zy+=bend*2.7;
   ref=textureLod(roomImage,boxProject(P,r),.27+.54*mist).rgb;
 }
 float paneShare=2.*fres/(1.+fres);
 float k=mix(paneShare,sqrt(paneShare),.45+.32*(1.-yard))*(1.-.29*max(v.y,0.)*yard)*(1.-dawn*.67);
 vec3 water=vec3(.27,.49,.64)*(.15+yard*.85);
 // Streaks are brightest across the lit platform fascia. Keep them out
 // in the street, so wiping the window only changes the surface water.
 if(frontPane){
   vec2 station=p-dir*9.95;
   float bay=1.-.72*smoothstep(.86,1.94,abs(mod(station.x,4.)-2.));
   float strip=exp(-abs(station.y-1.36)*.77)*bay;
   float sign=exp(-length((station-vec2(1.84,2.1))*vec2(.26,.64)));
   vec2 cafe=p-dir*(P.z-coffeeHouse.z)-coffeeHouse.xy;
   float ring=length(cafe);
   float radiance=exp(-abs(ring-1.35)*1.21);
   water+=vec3(1.,.139,.048)*radiance*power.y*(1.-dawn);
   // Each street strip is stretched along the drainage paths.
   float drip=exp(-abs(station.y-1.36)*.94)*bay*(.11+.89*channel);
   drip*=.54+.46*micro;
   water+=vec3(.16,.68,1.08)*drip*power.x;
   water+=power.x*(vec3(.115,.34,.41)*strip+vec3(.69,.2,.031)*sign*(1.-fixedSign));
 }
 water+=coldKey*(storm.x*.78+storm.y*.46);
 if(frontPane && mechanism.z>.001){
   vec2 toArc=p-dir*${(-railArcPoint[2]-3.012).toFixed(3)}-vec2(${railArcPoint.slice(0,2).join(',')});
   water+=vec3(.294,.68,1.24)*mechanism.z*(.33+4./(.54+dot(toArc,toArc)));
 }
 vec3 additive=ref*k+water*(fog+streak*.79*weather.x);
 // Drops reflect both the platform and the nearest filament on the cord.
 float filament=abs(p.x-nearestBulb(p.x).x);
 float nearBulb=exp(-3.2*filament-1.78*abs(p.y-bulbOrigin.y))*float(frontPane);
 float opalSpot=exp(-length((p-opal.xy)*vec2(3.21,3.8)))*float(frontPane);
 vec3 highlights=vec3(1.,.401,.062)*opalSpot*roomLight*1.6+water*.52+vec3(1.,.556,.191)*(.022*switched*power.w+nearBulb*1.52*roomLight);
 // Tiny drops focus a copy of the light. The elongated glow is strongest
 // underneath the bulb, never in front of the blind or frame.
 float columnLight=exp(-filament*14.2-abs(p.y-bulbOrigin.y)*2.65)*float(frontPane);
 additive+=roomLight*opalSpot*vec3(.036,.012,.002)*(.63+mist);
 additive+=wet*roomLight*vec3(1.,.364,.086)*columnLight*(.056+mist*.079+drop.w*1.27);
 additive+=wet*(drop.w*highlights*1.08+.23*drop.z*ref);
 additive+=meniscus*(.29*highlights+.25*ref);
 additive*=1.-.57*palmShadow;
 float alpha=clamp(k+fog+(.341*drop.z+.247*max(0.,drop.y))*wet,.01,.9);
 alpha=min(.958,alpha+meniscus*.156+palmShadow);
 if(refractGlass){
   // The centre magnifies the scenery. A caustic at the lower lip
   // catches the inverted platform strip. Longer drops leave a vertical
   // diffusion trail with a shorter falloff on the upstream side.
   float film=sat(wake*2.4+wet*drop.z*.46);
   // A thin veil scatters light but has no resolvable radius. Keep
   // native detail between drops until the condensation starts to pool.
   float scatterRadius=.005*fog*smoothstep(.024,.043,fog);
   float path=length(bend)+.002*film+scatterRadius+.002*drop.z*wet;
   if(path<=.00002 && streak==0. && drop.z==0. && drop.w==0.)
     return vec4(additive/alpha,alpha);
   vec3 through=textureLod(backdrop,st-bend,0.).rgb;
   if(drop.w+drop.z>.0||drop.y<-.8125){
     vec3 glint=textureLod(backdrop,st+bend*2.1,0.).rgb;
     vec3 dispersion=vec3(.7,.82,1.)+vec3(.47,.1,-.38)*clamp(drop.x,-1.,1.);
     float focusSpot=smoothstep(.26,.94,drop.w+max(0.,-drop.y)*.32);
     additive+=wet*(focusSpot*dispersion*(.62*glint+highlights*.41+storm.x*1.38)
                   +glint*glint*(1.03*drop.w+.235*drop.z));
   }
   if(film>.045 && detail>=.8){
     vec2 offset=vec2(.00033*(micro-.5),.004+.008*film);
     // Two wavelength bands. RGB shares the green optical axis and
     // only high-slope running edges pay for the second path.
     float prism=smoothstep(.047,.49,dot(drop.xy,drop.xy))*smoothstep(.036,.29,film);
     if(prism>.001){
       vec2 dispersionUV=clamp(bend*.081,vec2(-.87)/view,vec2(.87)/view);
       vec3 blue=textureLod(backdrop,st-bend-dispersionUV,0.).rgb;
       through.gb=mix(through.gb,vec2(.5*(through.g+blue.g),blue.b),prism);
     }
     vec3 pool=textureLod(backdrop,st-bend*.41+offset,0.).rgb;
     pool+=textureLod(backdrop,st-bend*.79-offset*.54,0.).rgb;
     through=mix(through,pool*.5,film*.62);
     vec3 lens=textureLod(backdrop,st+vec2(-bend.x,.017*drop.y),0.).rgb;
     additive+=wet*film*(lens*lens*.74+highlights*max(0.,-drop.y)*.17);
   }
   additive+=wet*through*streak*.72;
   // Diffuse bright shapes in the condensation around the gasket.
   if(fog>.029){
     vec2 offset=vec2(.004,.006)*min(1.,fog*8.);
     vec3 blur=textureLod(backdrop,st-offset,0.).rgb+textureLod(backdrop,st+offset,0.).rgb+
       textureLod(backdrop,st+offset*vec2(-1,1),0.).rgb+textureLod(backdrop,st+offset*vec2(1,-1),0.).rgb;
     through=mix(through,blur*.25,smoothstep(.029,.17,fog));
   }
   // Keep the original opaque scene at native resolution in the gaps
   // between lenses. Only moving water and mist refract the background.
   float lens=smoothstep(.00002,.00056,path);
   float cover=mix(alpha,1.,lens);
   return vec4((through*(cover-alpha)+additive)/cover,cover);
 }
 return vec4(additive/alpha,alpha);
}
`;

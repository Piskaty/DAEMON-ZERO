import { finishes } from './finishes';
import { lantern, speakerJack, speakerTravel } from './space';
import { voxels } from './mesh';

// Material functions for the visible room and its planar reflection.
// Keep light accumulation in linear space until the display curve.
export const lighting = `
const mat2 deskBasis=mat2(.872745,-.488177,.488177,.872745);
float fifth(float x){ float x2=x*x;return x2*x2*x; }
float square(float x){return x*x;}
${finishes}
vec3 surfaceLight(vec3 d,vec3 n,vec3 v,vec3 diffuse,vec3 f0,float rough){
 vec3 l=normalize(d);
 float nl=max(0.,dot(n,l));
 float nv=max(.025,dot(n,v));
 vec3 h=normalize(l+v);
 float nh=max(0.,dot(n,h));
 float a2=square(rough*rough);
 float distribution=a2/max(.00001,square(nh*nh*(a2-1.)+1.));
 float k=square(rough+1.)*.125;
 float vis=.25/(mix(nv,1.,k)*mix(nl,1.,k));
 vec3 f=mix(f0,vec3(1.),fifth(1.-clamp(dot(l,h),0.,1.)));
 return nl*(diffuse+f*min(11.,distribution*vis));
}
vec3 shadeInterior(vec3 albedo,vec3 N0,vec3 v,float yard,float lit){
 vec2 deskPos=deskBasis*(P.xz-tube.xz);
 // Project the material in object space so the grain travels with a drawer,
 // the chair or a raised cup. The footprint selects a filtered mip level.
 vec3 p=P;
 bool carried=fx==4||fx==16||fx==50||fx==57||fx==63||fx==64;
 if(carried)p=restP;
 if(fx==1||fx==5)p.xz-=vec2(-.488,.873)*(fx==1?slide:drawer*.265);
 if(fx==11)p.x-=blanket*.31;
 bool timber=mat==1||mat==13;
 bool cloth=mat==3;
 bool plaster=mat==19||mat==0;
 vec3 tangent=abs(N0.x)>.7?vec3(0,0,1):vec3(1,0,0);
 bool horizontal=abs(N0.y)>.65;
 if(timber&&mat!=13&&P.x>.3&&P.z<.1&&P.z> -2.63&&abs(P.x)<3.5)tangent=vec3(.873,0,.488);
 vec3 bitangent=horizontal?vec3(-tangent.z,0,tangent.x):vec3(0,1,0);
 vec2 a=vec2(dot(tangent,p),dot(bitangent,p));
 float layer=mat==14?4.:cloth?3.:timber?1.:plaster?0.:2.;
 vec2 repeat=timber?vec2(.67,1.73):vec2(cloth?5.3:plaster?.63:mat==14?4.:2.);
 vec2 tex=a*repeat;
 // Break up repeats between planks and along the high traffic part of
 // the desk. A rubbed patch reflects a wider area of the lamp.
 if(timber)tex+=vec2(.34*floor(a.y*6.15)*float(mat==13),noise(a*2.7)*.051);
 if(fx==11)tex=uv*vec2(8.7,9.3);
 if(mat==21)tex=uv*vec2(1.7,.21);
 if(fx==63||fx==64)tex=vec2(p.x+p.y*.41,p.z*.39)*5.3;
 if(mat==23)tex=vec2(p.x+p.z*.47,p.y+p.z*.83)*8.9;
 vec4 sampleMap=texture(materials,vec3(tex,layer));
 vec2 slope=(sampleMap.rg*2.-1.)*(cloth?.32:plaster?.63:.54);
 float rough=sampleMap.a;
 albedo*=max(.25,sampleMap.b*2.);
 if(mat==13&&P.y<.03){
   vec2 boards=(a+vec2(0.,.088))*vec2(.68,1./.163);
   boards.x+=floor(boards.y)*.323;
   vec2 q=fract(boards)-.5;
   vec2 edge=smoothstep(vec2(.496,.472),vec2(.5),abs(q));
   float stain=hash(floor(boards));
   albedo*=(.73+.52*stain)*(1.-.72*max(edge.x,edge.y));
   slope+=sign(q)*edge*.26;
   rough+=.1*(stain-.65);
 }
 if(timber&&pass==0)grain(albedo,rough,slope,a,deskPos,sampleMap);
 if(pass==0&&(mat==2||mat==4))kilnfired(albedo,rough,slope,a,sampleMap);
 if(mat==19&&pass==0)limewash(albedo,rough,slope,a);
 if(mat==21){
   float spine=lineCover(uv.y,.029,.021);
   float phase=(uv.x-.116*abs(uv.y)+.034*square(uv.y))*22.;
   float vein=lineCover(fract(phase)-.5,.04,.06)*(1.-smoothstep(.24,.75,fwidth(phase)));
   float spot=texture(materials,vec3(uv*vec2(1.12,.27),0.)).b;
   float spent=smoothstep(.87,.99,uv.x+.48*(spot-.45)+C.r-.37);
   albedo*=vec3(.85,.96,.85)*(.54+spot+.57*spine+.25*vein);
   albedo=mix(albedo,vec3(.26,.107,.035),spent);
   slope*=.44;
   rough=.36+.19*spot;
 }
 if(mat==10||mat==18||mat==22){slope*=.13;rough=.68;}
 if(mat==23){
   // The nail has a smoother, less saturated lobe than the knuckles.
   float nail=smoothstep(.61,.67,C.g);
   slope*=.24;
   rough=mix(.56,.34,nail);
   albedo*=vec3(.83,.9,.95)+.24*(noise(tex*16.)-.53);
   if(uv.x>=2.){
     float joint=min(abs(uv.y-3.),abs(uv.y-6.));
     albedo*=1.-.19*(1.-smoothstep(.04,.31,joint));
   }
   albedo*=.86+.14*smoothstep(.0,.09,p.y);
 }
 if(cloth&&pass==0)woven(albedo,rough,slope,fx==11?uv*1.72:a,deskPos);
 if(mat==17){
   rough=.14;slope*=.07;
   if(fx==4){
     float phase=length(uv)*25.-time*22.;
     slope+=uv*sin(phase)*stream*.11;
     slope+=grip*heat*(1.-calm)*sin(uv*6.+time*2.3)*.008;
   }
 }
 vec3 n=normalize(N0+tangent*slope.x+bitangent*slope.y);
 rough=clamp(rough,.145,.94);
 float metal=mat==2?.72:0.;
 vec3 f0=mix(vec3(plaster||cloth?.017:.042),albedo,metal);
 vec3 diffuse=albedo*(1.-metal*.65);
 vec3 r=reflect(-v,n);
 float nv=sat(dot(v,n));
 vec3 fresnel=mix(f0,vec3(1.-rough*.82),fifth(1.-nv));

 // Static visibility of the architecture vs dynamic shafts from the slats.
 vec3 cell=(P+N0*.088)*${voxels.density}.+vec3(${voxels.x / 2}.,2.,${voxels.z / 2}.);
 vec3 coord3=cell/vec3(${voxels.x}.,${voxels.y}.,${voxels.z}.);
 vec2 field=texture(lightField,coord3).rg;
 vec4 bounce=texture(bounceField,coord3);
 bounce*=bounce;
 float ao=mix(.054,1.,field.r*sqrt(field.r));
 float sky=1./(1.+.135*square(P.z+3.));
 float trainLight=exp(-abs(P.x-train*.37)*.68)*power.x;
 float facing=max(0.,dot(n,vec3(.35,.43,-.831)));
 vec3 window=mix(vec3(.064,.41,.69),vec3(.86,.61,.41),dawn)*yard+vec3(.88,.52,.225)*trainLight;
 window+=vec3(.034,.12,.19)*(1.-yard)+vec3(.95,.57,.29)*dawn;
 vec3 ambient=vec3(.009,.021,.036)*(.32+.68*yard);
 ambient+=power.w*(1.64*bounce.rgb+vec3(1.,.51,.21)*switched*bounce.a*1.62);
 ambient+=window*sky*(.157+.61*facing)*(.34+1.23*field.g);
 ambient+=vec3(.125,.013,.008)*(1.-fixedSign)*power.x*sky*(.33+facing);
 // Red and cream reflected from the night train, plaster and floorboards.
 ambient+=vec3(.027,.017,.012)*max(0.,-n.y)*yard;
 float sun=skyShadow(P+N0*.012);
 vec3 direct=window*sun*(.66+.8*dawn)*(.095+.93*facing);
 if(mat==21)ambient+=window*(.34+1.24*field.g)*sky;
 if(mat==3||mat==14)ambient+=vec3(.15,.256,.32)*yard*sky*square(1.-nv);

 // Physical tube and telegraph lamp. The colour of the CRT spill comes
 // from the live display, averaged by hardware mip filtering.
 vec3 d=tube-P;
 vec3 sampled=textureLod(screen,vec2(.5),10.).rgb;
 float crtSide=dot(-d,vec3(-.488,0,.873));
 ambient+=sampled*(1.-off)*(.1+max(0.,dot(n,normalize(d))))*
          (.32+smoothstep(-.02,.16,crtSide))/(.091+dot(d,d));
 float radius=distance(P,tube+vec3(-.649,-.329,.037));
 ambient+=vec3(.023,.144,.139)*ringing/(.013+158.*radius*radius);

 d=lamp-P;
 float len=length(d);
 float pool=smoothstep(.27,.91,d.y/len);
 float energy=switched*power.w*pool*.92/(.089+len*len);
 if(energy>.018)energy*=visibility(P+N0*.004);
 vec3 tungsten=mix(vec3(1.,.427,.118),vec3(1.,.157,.015),alert);
 ambient+=tungsten*switched*power.w*.052/(.15+dot(d,d));
 // The filaments repeat across bays, while the spill stays on the rail.
 if(P.z< -2.05&&P.y>1.72){
   vec3 bulbDelta=vec3(mod(P.x+.048,.8)-.4,P.y-2.37,P.z+2.7);
   ambient+=vec3(.066,.024,.004)*power.w/(.061+dot(bulbDelta,bulbDelta));
 }
 vec3 result=energy*tungsten*surfaceLight(d,n,v,diffuse,f0,max(.31,rough));
 // Light from the telemetry screen catches the side jack and rubber sleeve.
 // Use its live, mip-filtered colour, including the amber alarm state.
 vec2 local=vec2(.79,-.051)-deskPos;
 vec3 feed=vec3(local.x,1.083-P.y,local.y);
 float dist2=dot(feed,feed);
 if(dist2<.39 && local.y<0. && off<1.){
   feed.xz=transpose(deskBasis)*local;
   vec3 tint=textureLod(scope,vec2(.5),8.).rgb;
   float spill=(1.-off)*smoothstep(.0,.105,-local.y)*(1.-smoothstep(.1,.39,dist2));
   vec3 light=tint*(.48*spill/(.083+dist2));
   result+=light*surfaceLight(feed,n,v,diffuse,f0,max(.46,rough));
   ambient+=light*.22;
 }
 // The wall lamps are shielded from above. Model their length by using
 // the nearest point of each fitting for the specular lobe.
 float kitchenVis=1.;
 if(P.x<-.15 && P.y<1.78){
   float powerAtWall=power.w*(1.-smoothstep(-1.88,-.15,P.x));
   for(int index=0;index<2;index++){
     float anchor=index==0?-.365:.785;
     vec3 kd=vec3(-3.71,1.726,clamp(P.z,anchor-.274,anchor+.274))-P;
     float d2=dot(kd,kd);
     vec3 amberLight=vec3(.69,.425,.232)*powerAtWall/(.127+d2);
     float occlusion=1.;
     if(d2<6. && kd.y>.02)occlusion=fixtureShadow(P+N0*.007,6+index,.92);
     if((P.z<.21)==(index==0))kitchenVis=occlusion;
     float hood=smoothstep(.04,.48,kd.y*inversesqrt(d2+.03));
     ambient+=amberLight*.037;
     result+=occlusion*amberLight*hood*surfaceLight(kd,n,v,diffuse,f0,max(.38,rough));
   }
 }
 vec3 bedside=vec3(${lantern.join(',')})-P;
 vec3 bulb=power.w*vec3(.76,.313,.126)/(.21+dot(bedside,bedside));
 float lanternVis=1.;
 if(dot(bedside,bedside)<13.)lanternVis=fixtureShadow(P+N0*.013,lanternFace(-bedside),1.24);
 ambient+=bulb*(.038+.041*lanternVis);
 result+=bulb*lanternVis*surfaceLight(bedside,n,v,diffuse,f0,max(.51,rough));
 vec3 red=vec3(3.2,1.03,2.57)-P;
 ambient+=vec3(.73,.22,.076)*power.w*(.32+.67*alert)*(.16+max(0.,dot(n,normalize(red))))/(.32+dot(red,red));
 ambient+=vec3(.89,.37,.106)*lit*exp(-abs(P.z-2.85)*4.3-abs(P.x-2.8)*1.95-abs(P.y)*8.);
 vec3 picture=vec3(3.683,2.628,clamp(P.z,-.29,1.268))-P;
 ambient+=vec3(.244,.139,.061)*power.w*(.14+max(0.,dot(n,normalize(picture))))*
          smoothstep(.0,.32,picture.y)/(.115+dot(picture,picture));
 if(mat==22)ambient+=vec3(.147,.094,.051)*power.w;
 if(fx!=4&&abs(P.y-mug.y)<.007)ao*=.22+.78*smoothstep(.034,.091,distance(P.xz,mug.xz));
 if(abs(P.y-.8)<.004){
   vec2 a=max(abs(deskPos-vec2(0.,-.16))-vec2(.237,.2),vec2(0.));
   vec2 k=max(abs(deskPos-vec2(0.,.333))-vec2(.306,.106),vec2(0.));
   float edge=min(min(length(a),length(k)),min(length(deskPos-vec2(-.902,-.018))-.104,length(deskPos-vec2(-.482,-.007))-.073));
   vec2 speaker=abs(deskPos-vec2(1.085,-.007))-vec2(.0715,.0875);
   edge=min(edge,max(speaker.x,speaker.y));
   ao*=.38+.62*smoothstep(-.02,.087,edge);
   // The copper collar makes contact only at the end of the pull.
   vec2 jack=vec2(${speakerJack[0]},${speakerJack[2]})+deskBasis*vec2(${speakerTravel[0]},${speakerTravel[2]});
   vec2 pin=deskPos-jack;
   pin.x-=clamp(pin.x,-.032,.006);
   ao*=1.-.72*smoothstep(.72,.93,cable)*(1.-smoothstep(.003,.019,length(pin)));
 }
 // A glossy pot, cup or tap reflects the full length of the diffuser
 // even when the centre of the strip misses its narrow specular lobe.
 if((mat==4||mat==2||mat==17) && P.x< -2.91 && P.y<1.743 && r.y>.025){
   vec2 hit=P.xz+r.xz*((1.753-P.y)/r.y);
   vec2 strip=abs(vec2(hit.x+3.718,abs(hit.y-.209)-.577))-vec2(.024,.286);
   float spread=.017+.48*rough*rough;
   float highlight=exp(-length(max(strip,vec2(0.)))/spread);
   result+=power.w*vec3(1.,.73,.42)*highlight*fresnel*(2.84/(.25+rough))*kitchenVis;
 }
 result*=.42+.58*ao;
 result+=diffuse*(ambient*ao+direct*(.46+.54*ao));

 // Intersect the reflected ray with the bay. A rough lobe widens the
 // frame silhouettes, polished planks retain the individual panes.
 vec2 pane=P.xy+r.xy*(P.z+3.012)/max(.035,-r.z);
 float blur=.04+rough*rough*(.8+distance(P.xy,pane)*.39);
 vec2 edge=abs(pane-vec2(0.,1.54))-vec2(4.,.94);
 float paneLight=(1.-smoothstep(-blur,blur,max(edge.x,edge.y)))*smoothstep(.0,.26,-r.z);
 float bar=abs(fract(pane.x/1.6)-.5);
 float frame=mix(.29,1.,smoothstep(.0,blur*.44,bar));
 float paneReflection=mat==17&&fx==4?.29:1.;
 result+=paneReflection*fresnel*window*(.088+paneLight*(.16+1.84*frame))*(1.-rough*.89)*ao*(.19+field.g);
 if(mat==1 && pass==0 && deskReflection && abs(P.y-.8)<.004 && N0.y>.97 && abs(deskPos.y)<.51 && abs(deskPos.x-.12)<1.29){
   vec2 st=gl_FragCoord.xy/view;
   vec2 warp=vec2(dot(tangent,rightV),dot(bitangent,upV))*slope;
   vec3 image=textureLod(lacquer,st+warp*.032,rough*6.6+.12).rgb;
   result+=image*image*(.246+.68*fifth(1.-nv))*ao*(1.-rough*.83);
 }
 if(mat==13&&floorReflection&&pass==0&&P.y<.024){
   vec2 st=gl_FragCoord.xy/view;
   vec2 jitter=slope*vec2(.028,.057);
   vec3 reflected=textureLod(varnish,st+jitter,rough*5.5+.72).rgb;
   result+=reflected*reflected*(.102+.58*square(1.-nv))*ao*(1.-rough);
 }
 if(mat==23){
   float back=sat(.56-dot(n,normalize(vec3(.33,.63,-.83))));
   float wrap=.35+.55*back+.6*square(1.-nv);
   // Warm light leaking through the thin edges of the fingers.
   result+=diffuse*vec3(.30,.135,.091)*wrap*(.29+sky*yard+.44*energy)*ao;
   if(fx==16)result*=.68+.32*smoothstep(.041,.094,length(p.xz));
 }
 if(mat==1||mat==2||mat==4||mat==13){
   // Bands of gold slip across the varnish with passing carriage windows.
   float railX=P.x+r.x*(P.z+6.46)/max(.08,-r.z)-train;
   float band=1.-smoothstep(.17,.61,abs(pane.y-1.11));
   float car=(1.-smoothstep(4.6,7.8,abs(railX)))*(.61+.39*cos(railX*4.73));
   result+=vec3(1.,.62,.24)*power.x*car*band*paneLight*fresnel*frame*ao*1.63;
 }
 if(fx==30)result+=vec3(.21,.081,.017)*switched;
 if(pass==0 && detail<.8 && switched*power.w>.001){
   // Analytic light scatter in the cone below the reading lamp. Clip the
   // integral at the visible surface so the CRT and shade occlude it.
   vec3 axis=lamp-vec3(0.,.26,0.)-eye;
   float t=clamp(dot(axis,-v),0.,length(P-eye));
   vec3 ray=axis+v*t;
   float cone=smoothstep(-.25,.04,ray.y)*(1.-smoothstep(.18,.37,ray.y));
   float spread=.058+max(0.,ray.y+.26)*.568;
   float depth=exp(-dot(ray.xz,ray.xz)/(spread*spread));
   result+=tungsten*power.w*switched*cone*depth*.053;
 }
 return result;
}
`;

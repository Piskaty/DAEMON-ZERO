import { lantern, speakerJack, speakerTravel } from './space';
import { voxels } from './mesh';

// Material functions for the visible room and its planar reflection.
// Keep light accumulation in linear space until the display curve.
export const lighting = `
const mat2 deskBasis=mat2(.872745,-.488177,.488177,.872745);
float fifth(float x){ float x2=x*x;return x2*x2*x; }
float square(float x){return x*x;}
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
 if(fx==4||fx==16)p-=mug;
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
 vec4 sampleMap=texture(materials,vec3(tex,layer));
 vec2 slope=(sampleMap.rg*2.-1.)*(cloth?.32:plaster?.63:.54);
 float rough=sampleMap.a;
 albedo*=max(.25,sampleMap.b*2.);
 if(mat==13&&P.y<.03){
   vec2 boards=a*vec2(.68,6.15);
   boards.x+=floor(boards.y)*.323;
   vec2 q=fract(boards)-.5;
   vec2 edge=smoothstep(vec2(.496,.472),vec2(.5),abs(q));
   float stain=hash(floor(boards));
   albedo*=(.73+.52*stain)*(1.-.72*max(edge.x,edge.y));
   slope+=sign(q)*edge*.26;
   rough+=.1*(stain-.65);
 }
 if(mat==19){
   if(P.z>2.986&&P.y<1.064){
     float wear=noise(P.xy*56.)*noise(P.xy*17.);
     albedo*=mix(vec3(.073,.277,.314),vec3(.65,.65,.59),smoothstep(.59,.72,wear));
   }

   float grunge=noise(a*3.1)+.46*noise(a*19.);
   float damp=1.-smoothstep(.0,.57,P.y-.17*grunge);
   albedo*=.64+.43*grunge-.21*damp;
   albedo*=1.-.31*damp*noise(a*vec2(23.,2.));

 }
 if(cloth&&P.y<.022){
   vec2 rug=abs(deskPos-vec2(-.022,.978));
   float border=max(rug.x-.84,rug.y-.72);
   vec2 knots=abs(fract((rug+vec2(.015,.05))*vec2(5.,5.))-.5);
   float motif=abs(knots.x+knots.y-.33);
   float thread=1.-smoothstep(.02,.052,motif);
   albedo=mix(albedo,vec3(.54,.27,.12),thread*(border>0.?.56:.13));
   albedo*=.72+.33*noise(a*9.);
 }
 if(mat==21){
   float rib=abs(fract(a.y*61.+a.x*19.)-.5);
   albedo*=.81+.41*smoothstep(.02,.11,rib);
 }
 if(mat==10||mat==18||mat==22||mat==23){slope*=.13;rough=.68;}
 if(mat==17){
   rough=.14;slope*=.07;
   if(fx==4){
     float phase=length(uv)*25.-time*22.;
     slope+=uv*sin(phase)*stream*.11;
     slope+=grip*heat*(1.-calm)*sin(uv*6.+time*2.3)*.008;
   }
 }
 vec3 n=normalize(N0+tangent*slope.x+bitangent*slope.y);
 rough=clamp(rough,.21,.94);
 float metal=mat==2?.59:0.;
 vec3 f0=mix(vec3(plaster||cloth?.017:.042),albedo,metal);
 vec3 diffuse=albedo*(1.-metal*.65);
 vec3 r=reflect(-v,n);
 float nv=sat(dot(v,n));
 vec3 fresnel=mix(f0,vec3(1.-rough*.82),fifth(1.-nv));

 // Static visibility of the architecture vs dynamic shafts from the slats.
 vec3 cell=(P+N0*.088)*${voxels.density}.+vec3(${voxels.x / 2}.,2.,${voxels.z / 2}.);
 vec2 field=texture(lightField,cell/vec3(${voxels.x}.,${voxels.y}.,${voxels.z}.)).rg;
 float ao=mix(.16,1.,field.r);
 float sky=1./(1.+.135*square(P.z+3.));
 float trainLight=exp(-abs(P.x-train*.37)*.68)*power.x;
 float facing=max(0.,dot(n,vec3(.35,.43,-.831)));
 vec3 window=mix(vec3(.064,.41,.69),vec3(.86,.61,.41),dawn)*yard+vec3(.88,.52,.225)*trainLight;
 window+=vec3(.034,.12,.19)*(1.-yard)+vec3(.95,.57,.29)*dawn;
 vec3 ambient=vec3(.014,.042,.076)*(.42+.61*yard);
 ambient+=vec3(.014,.008,.004)*switched*power.w;
 ambient+=window*sky*(.25+.51*facing)*(.52+.92*field.g);
 ambient+=vec3(.191,.019,.008)*(1.-fixedSign)*power.x*sky*(.33+facing);
 // Red and cream reflected from the night train, plaster and floorboards.
 ambient+=vec3(.069,.037,.019)*max(0.,-n.y)*yard;
 float sun=skyShadow(P+N0*.012);
 vec3 direct=window*sun*(.66+.8*dawn)*(.095+.93*facing);
 if(mat==21)ambient+=window*(.27+.64*field.g)*sky;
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
 ambient+=tungsten*switched*power.w*.115/(.15+dot(d,d));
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
 vec3 kd=vec3(-3.71,1.726,P.z<.2?clamp(P.z,-.64,-.09):clamp(P.z,.51,1.06))-P;
 vec3 amberLight=vec3(.545,.265,.092)*power.w/(.147+dot(kd,kd));
 ambient+=amberLight*.103;
 result+=amberLight*smoothstep(-.02,.37,kd.y)*surfaceLight(kd,n,v,diffuse,f0,max(.37,rough));
 vec3 bedside=vec3(${lantern.join(',')})-P;
 vec3 bulb=power.w*vec3(.53,.19,.055)/(.18+dot(bedside,bedside));
 ambient+=bulb*.161;
 result+=bulb*surfaceLight(bedside,n,v,diffuse,f0,max(.51,rough));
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
 result*=.48+.52*ao;
 result+=diffuse*(ambient*ao+direct*(.46+.54*ao));

 // Intersect the reflected ray with the bay. A rough lobe widens the
 // frame silhouettes, polished planks retain the individual panes.
 vec2 pane=P.xy+r.xy*(P.z+3.012)/max(.035,-r.z);
 float blur=.04+rough*rough*(.8+distance(P.xy,pane)*.39);
 vec2 edge=abs(pane-vec2(0.,1.54))-vec2(4.,.94);
 float paneLight=(1.-smoothstep(-blur,blur,max(edge.x,edge.y)))*smoothstep(.0,.26,-r.z);
 float bar=abs(fract((pane.x+.8)/1.6)-.5);
 float frame=mix(.29,1.,smoothstep(.0,blur*.44,bar));
 float paneReflection=mat==17&&fx==4?.29:1.;
 result+=paneReflection*fresnel*window*(.088+paneLight*(.16+1.84*frame))*(1.-rough*.89)*ao*(.19+field.g);
 if(mat==13&&floorReflection&&pass==0&&P.y<.024){
   vec2 st=gl_FragCoord.xy/view;
   vec2 jitter=slope*vec2(.028,.057);
   vec3 reflected=textureLod(varnish,st+jitter,rough*5.5+.72).rgb;
   result+=reflected*reflected*(.071+.42*square(1.-nv))*ao*(1.-rough);
 }
 if(fx==30)result+=vec3(.21,.081,.017)*switched;
 return result;
}
`;

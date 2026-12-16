import { reflectedLights } from './windowLight';
import { finishes } from './finishes';
import { chairAngle, deskAngle, lantern, pilot, speakerJack, speakerTravel } from './space';
import { Fx, voxels } from './mesh';

export const surfaceLightCore = `
float fifth(float x){ float x2=x*x;return x2*x2*x; }
float square(float x){return x*x;}
float cube(float x){return x*x*x;}
vec3 surfaceLight(vec3 d,vec3 n,vec3 v,vec3 diffuse,vec3 f0,float rough){
 vec3 l=normalize(d);
 float nl=max(0.,dot(n,l));
 if(nl<=0.)return vec3(0.);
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
`;

// Material functions for the visible room and its planar reflections.
// Keep light accumulation in linear space until the display curve.
export function makeLighting(forReflection: boolean) {
  return `
const mat2 deskBasis=mat2(.872745,-.488177,.488177,.872745);
${surfaceLightCore}
${forReflection ? `float lineCover(float d,float halfWidth,float aa){return 1.-smoothstep(max(.0,halfWidth-aa),halfWidth+aa,abs(d));}` : finishes}
${forReflection ? '' : reflectedLights}
// The lobe reflected by a curved painted surface can be much smaller
// than a pixel. Integrate the bright source over the roughness footprint
// rather than hoping it is present in the downsampled planar reflections.
float glint(vec3 direction,vec3 ray,float spread){
 vec3 delta=direction-ray;
 float width=spread*spread;
 return square(width/(width+dot(delta,delta)));
}
vec3 bayFixtures(vec3 n,vec3 v,vec3 r,vec3 base,vec3 fresnel,float rough,float ao){
 vec3 result=vec3(0.);
 float lobe=rough*rough;
 if(P.z<-.24 && P.y<3.12){
   vec3 bulb=nearestBulb(P.x);
   float reach=clamp((-2.68-P.z)/min(-.05,r.z),.0,7.);
   vec3 spec=nearestBulb(P.x+reach*r.x)-P;
   vec3 d=bulb-P;
   float gap=dot(d,d);
   float fade=(1.-smoothstep(-1.54,-.24,P.z))*(1.-smoothstep(2.94,3.12,P.y));
   vec3 amber=vec3(1.,.363,.084)*roomLight*fade;
   float lit=1./(.032+gap);
   // Direct pool on the slats, with the softer return on the wood rail.
   float lambert=.127+max(.0,dot(n,normalize(d)));
   result+=base*amber*lit*lambert*(P.y>2.65?.068:.139);
   float angle=glint(normalize(spec),r,.037+.72*lobe);
   result+=amber*fresnel*angle*(7.6+1.23*lit)*(1.-rough);
   if(P.z< -2.04){
     vec3 k=vec3(${pilot.join(',')})-P;
     float below=smoothstep(-.01,.04,k.y)*(1.-smoothstep(-2.39,-2.04,P.z));
     result+=.095*amber*below*surfaceLight(k,n,v,base,fresnel,max(.29,rough))/(.013+dot(k,k));
   }
 }
 // The old indicator under the sill makes a broken line in the boards.
 if(mat==13 && P.y<.024 && P.z<-.24 && P.x<1.6){
   vec3 d=vec3(${pilot.join(',')})-P;
   vec3 reflected=normalize(d)-r;
   float width=.039+.34*lobe;
   vec2 offset=vec2(reflected.x,.34*reflected.y)/width;
   float streak=1./(1.+dot(offset,offset));
   result+=vec3(1.,.336,.068)*roomLight*fresnel*(18.7*streak*streak+1.26*streak)/(.15+dot(d,d));
 }
 return result*(.38+.62*ao);
}
${forReflection ? '' : `
// Intersect the specular ray with the two live emissive rectangles.
// Integrate the projected lobe with the existing mip chains. This also
// gives the enamel, brass and ceramic a reflection when the screens are
// outside the current view. All dimensions below are in desk coordinates.
vec3 displayImage(sampler2D source,vec2 hit,vec2 extent,float footprint,float pixels){
 vec2 edge=abs(hit)-extent;
 float coverage=1.-smoothstep(-footprint,footprint,max(edge.x,edge.y));
 if(coverage<=.001)return vec3(0.);
 vec2 st=clamp(.5+.5*hit/extent,.0,1.);
 vec3 image=textureLod(source,st,log2(max(1.,pixels*footprint))).rgb;
 return image*(.46+image)*coverage;
}
vec3 consoleReflection(vec2 local,vec3 r,float rough){
 vec2 dir=deskBasis*r.xz;
 if(dir.y>-.025||local.y<-.05)return vec3(0.);
 float distance=(.052-local.y)/dir.y;
 vec2 slope=vec2(dir.x,r.y);
 float blur=.008+rough*rough*.76;
 vec2 spot=vec2(local.x,P.y-1.165)+slope*distance;
 vec3 light=vec3(0.);
 if(distance>0.)light=displayImage(screen,spot,vec2(.3325,.216),blur*(.15+distance),2100.);
 float next=(-.051-local.y)/dir.y;
 spot=vec2(local.x-.744,1.204-P.y)+vec2(dir.x,-r.y)*next;
 light+=displayImage(scope,spot,vec2(.2065,.255),blur*(.15+next),640.)*.74;
 return light*smoothstep(.025,.32,-dir.y)*(1.-off);
}
// Bright and dark shapes reflected by the clear coat. The wide source is
// cut by the real window returns and moving slats. A sill and a strip of
// sky separate the cold reflection from the tungsten side of the room.
vec3 reflectedRoom(vec3 r,float rough,vec2 pane,float paneLight,float frame,float yard){
 float spread=.024+.45*rough*rough;
 vec3 bay=vec3(0.);
 if(paneLight>.001){
   float angle=clamp(-r.z,.0,1.);
   float sky=smoothstep(.73,2.4,pane.y);
   float strip=glint(normalize(vec3(r.x/max(.07,-r.z),
                      (1.42-P.y)/max(1.,P.z+12.96),-1.)),r,spread);
   float blinds=1.-slats*smoothstep(.39,1.,pane.y);
   vec3 cold=mix(vec3(.11,.38,.55)*yard,vec3(.86,.61,.41),dawn);
   bay=(cold*(.38+sky*1.72)+vec3(.37,.82,.95)*strip*power.x*(2.5+3.*angle))*paneLight*frame*blinds;
 }
 // The top edge of the cream wall and the shadowed underside of the desk.
 float ceiling=smoothstep(.08-spread,.08+spread,r.y);
 vec3 room=mix(vec3(.031,.039,.043)*yard,vec3(.154,.091,.053)*roomLight,ceiling);
 return room+bay;
}
`}
vec3 shadeInterior(vec3 albedo,vec3 N0,vec3 v,float yard,float lit){
 vec2 deskPos=deskBasis*(P.xz-tube.xz);
 // Project the material in object space so the grain travels with a drawer,
 // the chair or a raised cup. The footprint selects a filtered mip level.
 vec3 p=P;
 if(fx!=0){
   if(fx==4||fx==16||fx==50||fx==57||fx==63||fx==64||fx==${Fx.Chair}||fx==${Fx.ChairBase}||fx==${Fx.Headphones})p=restP;
   else if(fx==5)p.xz-=vec2(-.488,.873)*drawer*.265;
   else if(fx==11)p.x-=blanket*.31;
 }
 bool timber=mat==1||mat==13;
 bool cloth=mat==3;
 bool plaster=mat==19||mat==0;
 vec3 tangent=abs(N0.x)>.7?vec3(0,0,1):vec3(1,0,0);
 bool horizontal=abs(N0.y)>.65;
 if(timber&&mat!=13&&P.x>.3&&P.z<.1&&P.z> -2.63&&abs(P.x)<3.5)tangent=vec3(.873,0,.488);
 vec3 bitangent=horizontal?vec3(-tangent.z,0,tangent.x):vec3(0,1,0);
 vec2 a=vec2(dot(tangent,p),dot(bitangent,p));
 bool seatFabric=cloth&&fx==${Fx.Chair};
 bool back=p.y>.54;
 if(seatFabric){
   vec2 local=deskBasis*(p.xz-tube.xz);
   a=vec2(local.x,back?p.y-.823:local.y-.915);
   float swivelAngle=${deskAngle}+${chairAngle}*(1.-swivel);
   tangent=vec3(cos(swivelAngle),0.,sin(swivelAngle));
   bitangent=back?vec3(0,1,0):vec3(-tangent.z,0,tangent.x);
 }
 float layer=mat==14?4.:cloth?3.:timber?1.:plaster?0.:2.;
 vec2 repeat=timber?vec2(.67,1.73):vec2(cloth?5.3:plaster?.63:mat==14?4.:2.);
 bool upholstery=mat==14&&(fx==${Fx.Chair}||fx==${Fx.Headphones});
 if(upholstery)repeat=vec2(12.,16.);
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
 if(upholstery)slope*=.54;
 float rough=sampleMap.a;
 albedo*=max(.25,sampleMap.b*2.);
 if(mat==13&&P.y<.03){
   vec2 boards=(a+vec2(0.,.088))*vec2(.68,1./.163);
   boards.x+=floor(boards.y)*.323;
   vec2 q=fract(boards)-.5;
   vec2 edge=smoothstep(vec2(.496,.472),vec2(.5),abs(q));
   float stain=hash(floor(boards));
   albedo*=(.73+.52*stain)*(1.-.72*max(edge.x,edge.y));
   // Only shade a resolved bevel. A sub-pixel seam has opposing
   // slopes, so tipping the entire normal creates bright pinpricks.
   slope+=sign(q)*edge*vec2(.093,.042);
   rough+=.1*(stain-.65);
 }
 ${forReflection ? '' : `
 if(timber)grain(albedo,rough,slope,a,deskPos,sampleMap);
 else if(mat==2||mat==4)kilnfired(albedo,rough,slope,a,sampleMap);
 else if(mat==19)limewash(albedo,rough,slope,a,sampleMap);
 else if(cloth)woven(albedo,rough,slope,fx==11?uv*1.72:a,deskPos);
 if(seatFabric)seatCover(albedo,rough,slope,a,back);
 `}
 if(mat==21){
   float spine=lineCover(uv.y,.029,.021);
   float phase=(uv.x-.116*abs(uv.y)+.034*square(uv.y))*22.;
   float vein=lineCover(fract(phase)-.5,.04,.06)*(1.-smoothstep(.24,.75,fwidth(phase)));
   float spot=texture(materials,vec3(uv*vec2(1.12,.27),0.)).b;
   float spent=smoothstep(.87,.99,uv.x+.48*(spot-.45)+C.r-.37);
   albedo*=vec3(.85,.96,.85)*(.54+spot+.57*spine+.25*vein);
   albedo=mix(albedo,vec3(.26,.107,.035),spent);
   if(fx==${Fx.Vine}){
     float marbling=noise(vec2(uv.x*13.-abs(uv.y)*2.,uv.y*5.));
     albedo+=vec3(.21,.158,.024)*smoothstep(.59,.83,marbling+.1*spot);
     albedo+=vec3(.149,.132,.026)*spine;
   }
   slope*=.44;
   rough=.213+.173*spot+.13*spent;
 }else if(mat==10||mat==18||mat==22){
   slope*=.13;rough=.68;
 }else if(mat==23){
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
 }else if(mat==17){
   rough=.14;slope*=.07;
   if(fx==4){
     float phase=length(uv)*25.-time*22.;
     slope+=uv*sin(phase)*stream*.11;
     slope+=grip*heat*(1.-calm)*sin(uv*6.+time*2.3)*.008;
   }
 }
 // Project the perturbation into the actual tangent plane even on
 // rounded enamel edges and pitched leaves.
 vec3 bump=tangent*slope.x+bitangent*slope.y;
 vec3 n=normalize(N0+bump-N0*dot(N0,bump));
 rough=clamp(rough,.145,.94);
 // Broaden the specular lobe when several distinct normals land on one
 // pixel. Thin rolled edges retain their energy without sparkling.
 vec3 dx=dFdx(n),dy=dFdy(n);
 float variance=min(.13,.21*(dot(dx,dx)+dot(dy,dy)));
 rough=sqrt(rough*rough+variance);
 float metal=mat==2?.81:0.;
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
 float ao=mix(.092,1.,field.r*sqrt(field.r));
 float sky=1./(1.+.135*square(P.z+3.));
 float trainLight=exp(-abs(P.x-train*.37)*.68)*power.x;
 float facing=max(0.,dot(n,vec3(.35,.43,-.831)));
 vec3 window=mix(vec3(.037,.213,.289),vec3(.86,.61,.41),dawn)*yard+vec3(.28,.128,.05)*trainLight;
 window+=vec3(.034,.12,.19)*(1.-yard)+vec3(.95,.57,.29)*dawn;
 vec3 ambient=vec3(.014,.029,.047)*(.32+.68*yard);
 ambient+=roomLight*1.59*bounce.rgb+power.w*vec3(1.,.574,.268)*switched*bounce.a*1.58;
 // Overcast fill from the wraparound pane. The voxel visibility and
 // blind position keep the recesses and the shadow side of objects dark.
 vec3 sideSky=vec3(.048,.146,.219)*(.27+.73*yard)*(1.-.86*slats);
 float sideLight=1./(1.+.14*square(P.x-4.)+.24*square(P.z+2.));
 ambient+=sideSky*sideLight*(.16+.84*sat(dot(n,vec3(.81,.52,-.26))))*(.18+field.g);
 ambient+=window*sky*(.141+.61*facing)*(.34+1.23*field.g);
 ambient+=vec3(.031,.01,.002)*(1.-fixedSign)*power.x*sky*(.33+facing);
 // Red and cream reflected from the night train, plaster and floorboards.
 ambient+=vec3(.027,.017,.012)*max(0.,-n.y)*yard;
 float sun=skyShadow(P+N0*.012,facing);
 vec3 direct=window*sun*(.72+.8*dawn)*(.095+.93*facing);
 ${forReflection ? '' : `
 if(sun>.001){
   float travel=P.z+3.012;
   vec2 projected=P.xy+vec2(.425,.514)*travel;
   float scatter=.072+.928*sat(dot(n,vec3(.354,.427,-.832)));
   vec3 beam=platformLight(projected,travel);
   // Feather the beam with broad variations in the water on the glass.
   float breakup=noise(projected*vec2(23.1,6.7)+vec2(.0,time*.033*(1.-calm)));
   direct+=beam*(1.71+breakup*.87)*sun*scatter;
   float glancing=glint(normalize(vec3(.425,.514,-1.)),r,.24+rough*.36);
   direct+=beam*sun*glancing*(1.-rough)*2.1;
 }
 // Cool rim near the front rail. At dusk the neighbouring cafe leaves a
 // warm rim on the fan and mullions, separated from the blue overhead key.
 if(P.z< -1.68){
   float reach=smoothstep(1.68,2.81,-P.z)*(1.-slats*.9)*(1.-dawn);
   float rim=sat(1.-nv);
   float side=sat(n.x*.94+n.y*.26);
   float cyan=sat(n.y*.49+n.x*.49-n.z*.72);
   vec3 glow=vec3(.079,.34,.56)*(cyan+.62*rim)*power.x;
   float face=exp(-abs(P.x+1.32)*1.25);
   glow+=vec3(.64,.069,.023)*face*(.11+sat(-n.x)+.39*rim)*power.y;
   ambient+=reach*(glow+vec3(.094,.057,.024)*roomLight*side)*(.28+.72*ao);
   if(abs(P.x-rotor.x)<.22 && abs(P.y-rotor.y)<.31){
     float wrap=1.-smoothstep(.16,.22,abs(P.x-rotor.x));
     vec3 fanKey=roomLight*vec3(.24,.129,.054)+power.x*(1.-slats)*vec3(.042,.095,.154);
     ambient+=fanKey*wrap*(.32+.68*sat(n.z));
   }
   // Light transmitted through the thin paper of the two prints.
   if(mat==10 && abs(P.x+.8)<.16 && P.y>1.){
     ambient+=vec3(.46,.51,.51)*reach*power.x+roomLight*vec3(.29,.156,.061);
   }
 }
 `}
 if(abs(P.y-.57)<.0026 && abs(P.z+2.768)<.171){
   vec2 footprint=max(vec2(0.),abs(P.xz-opal.xz+vec2(.023,0.))-vec2(.142,.089));
   float contact=min(length(footprint),length(P.xz-rotor.xz)-.09);
   ao*=.21+.79*smoothstep(-.012,.067,contact);
 }
 if(mat==21)ambient+=window*(.18+.48*field.g)*sky;
 // A softer secondary source where the lamp hits the writing surface.
 // It falls off around the desk edge and across the chair upholstery.
 if(switched*power.w>.001 && deskPos.y>0.32 && deskPos.y<2.1 && P.y<1.46){
   vec3 pad=vec3(-.426,.817,.49)-vec3(deskPos.x,P.y,deskPos.y);
   pad.xz=transpose(deskBasis)*pad.xz;
   float edge=smoothstep(.32,.54,deskPos.y)*(1.-smoothstep(1.47,2.1,deskPos.y));
   float illum=.19+.81*max(.0,dot(n,normalize(pad)));
   ambient+=power.w*switched*vec3(.201,.089,.036)*illum*edge/(.23+dot(pad,pad));
 }
 if(mat==3||mat==14)ambient+=vec3(.15,.256,.32)*yard*sky*square(1.-nv);

 // Physical tube and telegraph lamp. The colour of the CRT spill comes
 // from the live display, averaged by hardware mip filtering.
 if(off<1.){
   vec3 d=tube-P;
   vec3 sampled=textureLod(screen,vec2(.5),10.).rgb;
   float crtSide=dot(-d,vec3(-.488,0,.873));
   ambient+=sampled*(1.-off)*(.1+max(0.,dot(n,normalize(d))))*
            (.32+smoothstep(-.02,.16,crtSide))/(.091+dot(d,d));
 }
 if(ringing>.001){
   vec3 rd=P-(tube+vec3(-.649,-.329,.037));
   ambient+=vec3(.023,.144,.139)*ringing/(.013+158.*dot(rd,rd));
 }

 vec3 d=lamp-P;
 float dLen2=dot(d,d);
 float len=sqrt(dLen2);
 float energy=0.;
 vec3 tungsten=mix(vec3(1.,.538,.224),vec3(1.,.157,.015),alert);
 vec3 result=vec3(0.);
 float lampPower=switched*power.w;
 if(lampPower>.001){
   // The shade's lip directs most of the light over the notes and keys.
   vec3 axis=vec3(.07428,-.92848,.35839);
   float pool=smoothstep(.27,.862,dot(-d/max(.0001,len),axis));
   energy=lampPower*pool*1.19/(.089+dLen2);
   float nlLamp=dot(n,d);
   if(energy>.018 && (nlLamp>0. || (len<2.1 && d.y>-.32*len) || mat==23))
     energy*=visibility(P+N0*.004);
   ambient+=tungsten*lampPower*.055/(.15+dLen2);
   if(nlLamp>0.)result+=energy*tungsten*surfaceLight(d,n,v,diffuse,f0,max(.31,rough));
   // Reflect the broad enamel diffuser, including on the CRT rim. This
   // lobe follows the light switch, power circuit and telemetry alarm.
   if(len<2.1){
     vec3 incident=d/max(.0001,len);
     float front=smoothstep(-.32,.36,incident.y);
     float spread=.108/(.09+len)+rough*rough*.55;
     float disc=glint(incident,r,spread);
     float bl=sat(dot(-axis,n));
     float bl2=bl*bl;
     float backlight=bl2*bl2*bl2;
     float edgeLight=backlight*(1.-nv)*smoothstep(.0,.17,-d.y);
     vec3 source=tungsten*lampPower;
     result+=source*fresnel*disc*front*energy*3.1;
     // A narrow brass hem surrounds the broad white diffuser.
     float radius=length(incident-r)*len;
     float rim=lineCover(radius-.169,.006,.008+rough*rough*.32);
     result+=source*fresnel*front*rim*(1.-rough)*1.6/(.12+dLen2);
     // Grazing light from the reflector's rolled lip.
     result+=source*(.052*edgeLight+fresnel*.084)*exp(-max(.0,len-.155)*11.3);
   }
 }
 // Light from the telemetry screen catches the side jack and rubber sleeve.
 // Use its live, mip-filtered colour, including the amber alarm state.
 if(off<1.){
   vec2 local=vec2(.79,-.051)-deskPos;
   vec3 feed=vec3(local.x,1.083-P.y,local.y);
   float dist2=dot(feed,feed);
   if(dist2<.39 && local.y<0.){
     feed.xz=transpose(deskBasis)*local;
     vec3 tint=textureLod(scope,vec2(.5),8.).rgb;
     float spill=(1.-off)*smoothstep(.0,.105,-local.y)*(1.-smoothstep(.1,.39,dist2));
     vec3 light=tint*(.48*spill/(.083+dist2));
     result+=light*surfaceLight(feed,n,v,diffuse,f0,max(.46,rough));
     ambient+=light*.22;
   }
 }
 // The wall lamps are shielded from above. Model their length by using
 // the nearest point of each fitting for the specular lobe.
 float kitchenVis=1.;
 if(roomLight>.001){
   if(P.x<-.15 && P.y<1.78){
     float powerAtWall=roomLight*(1.-smoothstep(-1.88,-.15,P.x));
     bool glossyKitchen=(mat==4||mat==2||mat==17) && P.x< -2.91 && P.y<1.743 && r.y>.025;
     for(int index=0;index<2;index++){
       float anchor=index==0?-.365:.785;
       vec3 kd=vec3(-3.71,1.726,clamp(P.z,anchor-.274,anchor+.274))-P;
       float d2=dot(kd,kd);
       vec3 amberLight=vec3(.45,.312,.202)*powerAtWall/(.127+d2);
       float hood=smoothstep(.04,.48,kd.y*inversesqrt(d2+.03));
       float nlK=dot(n,kd);
       bool activeZone=(P.z<.21)==(index==0);
       float occlusion=1.;
       if(d2<6. && kd.y>.02 && ((hood>.001 && nlK>0.) || (glossyKitchen && activeZone)))
         occlusion=fixtureShadow(P+N0*.007,6+index,.92);
       if(activeZone)kitchenVis=occlusion;
       ambient+=amberLight*.089;
       if(hood>.001 && nlK>0.)
         result+=occlusion*amberLight*hood*surfaceLight(kd,n,v,diffuse,f0,max(.38,rough));
     }
   }
   // The opal globe sits low on the sill. Its bronze foot screens the
   // centre of the pool, while the sides illuminate the wood and the books.
   vec3 toOpal=opal-P;
   float radius2=dot(toOpal,toOpal);
   if(radius2<2.1){
     float area=smoothstep(.0,.11,length(toOpal.xz))+.21;
     if(P.y<.56 && P.z< -2.52)area*=.05;
     float strength=roomLight*(1.-smoothstep(.59,2.1,radius2))/(.055+radius2);
     vec3 amber=vec3(1.,.33,.081)*strength;
     float lobe=glint(toOpal*inversesqrt(max(.00001,radius2)),r,.09*inversesqrt(radius2+.005)+rough*rough*.61);
     result+=amber*(.087*area*surfaceLight(toOpal,n,v,diffuse,f0,max(.38,rough))+.28*fresnel*lobe);
     ambient+=amber*(.011+.016*area);
   }
   vec3 bedside=vec3(${lantern.join(',')})-P;
   float bed2=dot(bedside,bedside);
   vec3 bulb=roomLight*vec3(.76,.313,.126)/(.21+bed2);
   float nlBed=dot(n,bedside);
   float lanternVis=1.;
   if(bed2<13.){
     int lf=lanternFace(-bedside);
     lanternVis=nlBed>0.?fixtureShadow(P+N0*.013,lf,1.24):fixtureShadow1(P+N0*.013,lf);
   }
   ambient+=bulb*(.038+.041*lanternVis);
   if(nlBed>0.)result+=bulb*lanternVis*surfaceLight(bedside,n,v,diffuse,f0,max(.51,rough));
   // Two small reading spots recessed below the record shelf. Confine
   // the beam to the lower wall and let it widen over the pillow.
   if(P.x< -2.35 && P.z>1.18 && P.y<1.44){
     for(int i=0;i<2;i++){
       vec3 toLamp=vec3(-3.915,1.435,i==0?2.012:2.492)-P;
       float d2=dot(toLamp,toLamp);
       float gate=smoothstep(.71,.96,toLamp.y*inversesqrt(.005+d2));
       float beam=gate*roomLight*(1.-smoothstep(.73,1.84,d2))/(.014+d2);
       if(beam>.0001){
         vec3 warmth=vec3(.35,.16,.049)*beam;
         result+=warmth*surfaceLight(toLamp,n,v,diffuse,f0,max(.44,rough));
         ambient+=warmth*(.11+.15*max(.0,n.x));
       }
     }
   }
   vec3 picture=vec3(3.683,2.628,clamp(P.z,-.29,1.268))-P;
   float pic2=dot(picture,picture);
   ambient+=vec3(.244,.139,.061)*roomLight*(.14+max(0.,dot(n,picture*inversesqrt(max(.00001,pic2)))))*
            smoothstep(.0,.32,picture.y)/(.115+pic2);
   if(mat==22)ambient+=vec3(.147,.094,.051)*roomLight;
   if(P.x>2.65 && P.y<2.63 && P.z>-.98 && P.z<1.89){
     // A narrow downlight along the rail. The lip screens the wall,
     // while the wood, brass, camera and the leaves reflect the tube.
     float along=1.-smoothstep(.71,1.42,abs(P.z-.484));
     float width=smoothstep(.06,.48,picture.y)-smoothstep(.25,1.04,abs(picture.x));
     float shutter=1.-.94*smoothstep(1.17,1.66,P.y);
     float pLit=roomLight*along*max(.0,width)*smoothstep(.62,1.09,P.y)*shutter;
     vec3 archive=vec3(.894,.582,.31)*pLit/(.39+pic2);
     result+=archive*surfaceLight(picture,n,v,diffuse,f0,max(.31,rough));
     ambient+=archive*(.23+.46*max(.0,-n.x));
     float streak=glint(picture*inversesqrt(max(.00001,pic2)),r,.05+rough*.36);
     result+=archive*fresnel*streak*2.7;
   }
   // A glossy pot, cup or tap reflects the full length of the diffuser
   // even when the centre of the strip misses its narrow specular lobe.
   if((mat==4||mat==2||mat==17) && P.x< -2.91 && P.y<1.743 && r.y>.025){
     vec2 hit=P.xz+r.xz*((1.753-P.y)/r.y);
     vec2 strip=abs(vec2(hit.x+3.718,abs(hit.y-.209)-.577))-vec2(.024,.286);
     float spread=.017+.48*rough*rough;
     float highlight=exp(-length(max(strip,vec2(0.)))/spread);
     result+=roomLight*vec3(1.,.79,.55)*highlight*fresnel*(4.04/(.25+rough))*kitchenVis;
     // Cabinet underside and the pale tiled splashback in curved metal.
     float lip=smoothstep(-3.64,-3.38,hit.x);
     float gap=1.-smoothstep(.023,.036+rough*.13,abs(hit.x+3.56));
     result+=roomLight*fresnel*(vec3(.64,.47,.29)*lip+vec3(.61,.74,.72)*gap)*ao;
   }
 }
 // The bookcase picks up the pool on the duvet and cold fill through
 // the open side. The shelf interiors retain their local occlusion.
 if(P.z>1.38 && P.x<-.8 && P.x> -2.1 && P.y<1.62){
   float fill=smoothstep(1.38,1.96,P.z)*max(0.,n.x)*smoothstep(-1.69,-1.23,P.x);
   fill*=(1.-smoothstep(-1.08,-.8,P.x))*(1.-smoothstep(1.14,1.62,P.y));
   ambient+=fill*(vec3(.42,.17,.044)*roomLight+sideSky*1.04);
 }
 if(power.w>.001){
   vec3 red=vec3(3.2,1.03,2.57)-P;
   float red2=dot(red,red);
   ambient+=vec3(.73,.22,.076)*power.w*(.32+.67*alert)*(.16+max(0.,dot(n,red*inversesqrt(max(.00001,red2)))))/(.32+red2);
 }
 if(P.z>1.2 && P.x>.5 && P.y<1.2){
   ambient+=vec3(.89,.37,.106)*lit*exp(-abs(P.z-2.85)*4.3-abs(P.x-2.8)*1.95-abs(P.y)*8.);
 }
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
 ${forReflection ? '' : `
 // The chrome sees the room across the counter. Let the tall window
 // and the front edge of the opposite sill turn with the reflected ray.
 if(P.x< -3.15 && P.y<1.48 && P.y>.77 && (mat==2||mat==4)){
   float spread=.022+.46*rough*rough;
   float cold=smoothstep(-.4,.15,r.x)*(1.-smoothstep(.0,.62,abs(r.y)));
   float skyline=lineCover(r.y-.036,.115,spread)*smoothstep(.01,.5,-r.z);
   float frame=abs(fract(r.x*2.7+.17)-.5);
   float pane=smoothstep(.01,.051+spread,frame);
   vec3 tint=vec3(.11,.29,.45)*cold*(.31+pane*skyline*3.78)*yard;
   vec3 kitchen=vec3(.26,.205,.135)*smoothstep(-.33,.16,-r.y);
   float rail=lineCover(r.y+.13,.043,spread)*smoothstep(-.24,.19,r.x);
   float wash=smoothstep(.33,.56,-r.x)*smoothstep(-.47,.17,r.y);
   kitchen+=vec3(.56,.64,.59)*wash+vec3(.77,.59,.38)*rail;
   result+=fresnel*(tint+roomLight*kitchen)*(.37+.63*ao)*square(1.-rough*.71);
 }
 `}
 // Reflected tungsten from the desk bounce on the front and crown of
 // the moulded CRT housing. The emitter is the illuminated writing area.
 if(lampPower>.001 && deskPos.y<.14 && abs(deskPos.x)<1.49 && P.y>.82 && P.y<1.6){
   vec3 delta=vec3(-.386,.81,.354)-vec3(deskPos.x,P.y,deskPos.y);
   delta.xz=transpose(deskBasis)*delta.xz;
   float r2=dot(delta,delta);
   float refl=max(0.,dot(n,delta*inversesqrt(max(.00001,r2))));
   result+=tungsten*lampPower*diffuse*(.049+.16*refl)/(.22+r2);
 }
 if(fx==1 && lampPower>.001){
   float soft=square(1.-nv)*smoothstep(.0,.32,n.y+.29);
   result+=soft*vec3(.158,.074,.025)*lampPower*max(.0,1.67-len);
 }
 result*=.42+.58*ao;
 result+=diffuse*(ambient*ao+direct*(.46+.54*ao));
 if(roomLight>.001)result+=bayFixtures(n,v,r,diffuse,fresnel,rough,ao);
 // The long cold source over the platform traces the edges of curved
 // metal and leather. Use a segment reflection instead of a point.
 if(P.z<.1 && r.z<-.01 && !plaster){
   vec3 strip=vec3(clamp(P.x-r.x*(P.z+13.)/r.z,-12.,16.),1.36,-12.95)-P;
   float pLit=glint(normalize(strip),r,.037+.31*rough*rough);
   result+=vec3(.35,.8,.86)*pLit*fresnel*(1.-rough)*(.25+.75*ao)*power.x*(1.-.86*slats)*2.42;
 }
 if(mat==21){
   vec3 delta=nearestBulb(P.x)-P;
   float dLen=length(delta);
   float rim=glint(delta/max(.0001,dLen),r,.175);
   float scatter=cube(sat(dot(-delta/max(.0001,dLen),v)*.64+.36));
   float thin=cube(1.-nv);
   float facingLamp=max(.0,1.67-dLen);
   result+=roomLight*vec3(1.,.55,.138)*(.86*rim+.063*thin+1.89*diffuse*scatter)*facingLamp;
   float lightThrough=sat(dot(v,vec3(.18,-.21,.96)));
   float rib=1.-smoothstep(.0,.11,abs(uv.y));
   float vein=abs(fract((uv.x-.22*abs(uv.y)+.066*uv.y*uv.y)*11.)-.5);
   float veins=1.-smoothstep(.018,.091,vein);
   float tissue=(.64+.59*noise(uv*vec2(23.,5.)))*(1.-.51*rib-.24*veins);
   vec3 transmission=vec3(.058,.145,.039)*yard+vec3(.108,.151,.023)*roomLight*scatter;
   result+=(tissue*transmission*lightThrough*(.17+.77*thin)+power.x*vec3(.051,.125,.153)*thin)*sky*(1.-.91*slats);
   result+=vec3(.075,.132,.029)*roomLight*sat(1.-dLen*.79)*tissue*(.12+.78*scatter);
 }

 // Intersect the reflected ray with the bay. A rough lobe widens the
 // frame silhouettes, polished planks retain the individual panes.
 vec2 pane=vec2(0.);
 float paneLight=0.;
 float frame=1.;
 if(r.z<-.001){
   pane=P.xy+r.xy*(P.z+3.012)/max(.035,-r.z);
   float blur=.04+rough*rough*(.8+distance(P.xy,pane)*.39);
   vec2 edge=abs(pane-vec2(0.,1.54))-vec2(4.,.94);
   paneLight=(1.-smoothstep(-blur,blur,max(edge.x,edge.y)))*smoothstep(.0,.26,-r.z);
   if(paneLight>.001){
     float bar=abs(fract(pane.x/1.6)-.5);
     frame=mix(.29,1.,smoothstep(.0,blur*.44,bar));
   }
 }
 ${forReflection ? '' : `
 if(!plaster && !cloth && rough<.8){
   float gloss=square(1.-.76*rough);
   vec3 coat=reflectedRoom(r,rough,pane,paneLight,frame,yard);
   if(paneLight>.002)coat+=reflectedNeon(r,rough,paneLight*frame)*2.36;
   if(off<1. && abs(deskPos.x)<1.86 && deskPos.y<1.53 && P.y<1.94 && P.y>.62)
     coat+=consoleReflection(deskPos,r,rough)*3.16;
   result+=coat*fresnel*gloss*(.37+.63*ao)*(.72+.83*field.g);
 }
 `}
 float paneReflection=mat==17&&fx==4?.29:1.;
 result+=paneReflection*fresnel*window*(.088+paneLight*(.16+1.84*frame))*(1.-rough*.89)*ao*(.19+field.g);
 ${forReflection ? '' : `
 if(mat==1 && deskReflection && abs(P.y-.8)<.004 && N0.y>.97 && abs(deskPos.y)<.51 && abs(deskPos.x-.12)<1.29){
   vec2 st=gl_FragCoord.xy/view;
   vec2 warp=vec2(dot(tangent,rightV),dot(bitangent,upV))*slope;
   vec3 image=textureLod(lacquer,st+warp*.032,rough*5.6+.22).rgb;
   result+=image*image*(.44+1.23*fifth(1.-nv))*ao*(1.-rough*.73);
 }
 if(mat==13 && floorReflection && P.y<.024){
   vec2 st=gl_FragCoord.xy/view;
   vec2 jitter=slope*vec2(.023,.044);
   vec3 reflected=textureLod(varnish,st+jitter,rough*5.42+.37).rgb;
   result+=reflected*reflected*(.53+1.71*square(1.-nv))*ao*(1.-rough);
   // Vertical trails of the near sources in the worn floor finish.
   float visibility=smoothstep(.04,.33,-r.z)*smoothstep(.0,.48,P.z+2.77);
   if(visibility>.001){
     if(roomLight>.001){
       vec3 source=normalize(opal-P)-r;
       float footprint=.089+.24*rough;
       vec2 brush=vec2(source.x,source.y*.49)/footprint;
       float streak=1./(1.+dot(brush,brush));
       result+=roomLight*vec3(1.,.317,.056)*visibility*streak*streak*ao*(1.-rough)*.34;
     }
     // Diffuse, broken specular colour survives beyond the sharp return.
     float wet=square(1.-rough)*(.27+.91*sampleMap.b)*visibility*(1.-slats)*(1.-dawn);
     if(wet>.001){
       float bar=1./(1.+square((r.x+.18)/(.046+.36*rough)));
       float cold=1./(1.+square((r.x-.36)/(.092+.35*rough)));
       result+=(vec3(.19,.035,.01)*power.y*bar+vec3(.016,.099,.156)*cold*power.x)*wet;
     }
   }
 }
 `}
 if(mat==23){
   float back=sat(.56-dot(n,vec3(.3025,.5775,-.7609)));
   float wrap=.35+.55*back+.6*square(1.-nv);
   // Warm light leaking through the thin edges of the fingers.
   result+=diffuse*vec3(.30,.135,.091)*wrap*(.29+sky*yard+.44*energy)*ao;
   if(fx==16)result*=.68+.32*smoothstep(.041,.094,length(p.xz));
 }
 if(paneLight>.001 && (mat==1||mat==2||mat==4||mat==13)){
   // Bands of gold slip across the varnish with passing carriage windows.
   float railX=P.x+r.x*(P.z+6.46)/max(.08,-r.z)-train;
   float band=1.-smoothstep(.17,.61,abs(pane.y-1.11));
   float car=(1.-smoothstep(4.6,7.8,abs(railX)))*(.61+.39*cos(railX*4.73));
   result+=vec3(1.,.62,.24)*power.x*car*band*paneLight*fresnel*frame*ao*.63;
 }
 if(mat==1 && P.z< -2.62 && P.y>.556 && P.y<.58 && n.y>.55){
   // The lacquered window return catches the changing departure board.
   vec3 led=vec3(1.84,2.112,-12.94)-P;
   float flash=glint(normalize(led),r,.133);
   vec3 ink=mix(vec3(1.,.318,.032),vec3(.14,.83,.94),fixedSign);
   result+=ink*fresnel*flash*power.x*(1.01+5.73*sampleMap.b)*(1.-slats);
   float grazing=glint(vec3(0.,.04037,-.99918),r,.29);
   result+=vec3(.079,.213,.276)*power.x*grazing*sampleMap.b*(1.-slats);
 }
 // Grazing light wraps around the enamel radiator fins. Above the
 // valve the steel unions catch the underside of the warm sill.
 if((mat==4 || mat==2) && P.x<-.28 && P.y<.56 && P.z< -2.52){
   float edge=smoothstep(.04,.44,n.y)*(.24+.76*ao);
   float clear=1.-.94*slats;
   result+=edge*clear*power.x*vec3(.047,.094,.108);
   if(roomLight>.001){
     result+=roomLight*vec3(.173,.095,.044)*edge*glint(vec3(0.,1.,0.),r,.61);
     result+=roomLight*vec3(.069,.031,.011)*ao*max(.0,n.x);
   }
 }
 if(fx==30)result+=vec3(.21,.081,.017)*lampPower;
 ${forReflection ? '' : `
 if(detail<.8 && lampPower>.001){
   // Analytic light scatter in the cone below the reading lamp. Clip the
   // integral at the visible surface so the CRT and shade occlude it.
   vec3 axis=lamp-vec3(0.,.26,0.)-eye;
   float t=clamp(dot(axis,-v),0.,length(P-eye));
   vec3 ray=axis+v*t;
   float cone=smoothstep(-.25,.04,ray.y)*(1.-smoothstep(.18,.37,ray.y));
   float spread=.058+max(0.,ray.y+.26)*.568;
   float depth=exp(-dot(ray.xz,ray.xz)/(spread*spread));
   result+=tungsten*lampPower*cone*depth*.053;
 }
 `}
 return result;
}
`;
}

export const lighting = makeLighting(false);

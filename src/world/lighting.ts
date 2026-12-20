import { planarLight } from './reflections';
import { areaLighting } from './brdf';
import { indirectVisibility } from './occlusion';
import { reflectedLights, paneProjection } from './windowLight';
import { finishes } from './finishes';
import { chairAngle, deskAngle, lantern, pilot, speakerJack, speakerTravel } from './space';
import { Fx, receivers, Tile, voxels } from './mesh';

function contact(channel: 0 | 1 | 2 | 3, pos = 'P.xz') {
  const { x, z, width, depth } = receivers[channel];
  return `textureLod(materials,vec3(clamp((${pos}-vec2(${x},${z}))*vec2(${1/width},${1/depth}),.003,.997),${Tile.Contact}.),0.).${'rgba'[channel]}`;
}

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
layout(std140) uniform Phosphor { highp uint packedRgb; };
vec3 crtMean(){
 return vec3(uvec3(packedRgb,packedRgb>>8u,packedRgb>>16u)&255u)*(1./255.);
}
const mat2 deskBasis=mat2(.872745,-.488177,.488177,.872745);
${surfaceLightCore}
${indirectVisibility}
${forReflection ? `float lineCover(float d,float halfWidth,float aa){return 1.-smoothstep(max(.0,halfWidth-aa),halfWidth+aa,abs(d));}` : finishes}
${forReflection ? '' : reflectedLights + paneProjection + areaLighting + planarLight}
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
   if(dot(spec,r)>0.||lobe>.13){
     float angle=glint(normalize(spec),r,.037+.72*lobe);
     result+=amber*fresnel*angle*(7.6+1.23*lit)*(1.-rough);
   }
   if(P.z< -2.04&&P.y<${pilot[1]+.01}){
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
   if(storm.x+storm.y>.0001)cold+=coldKey*(storm.x*2.26+storm.y)*portal(pane);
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
 if(timber)tex+=vec2(.34*floor(a.y*6.15)*float(mat==13),a.y*.029);
 if(fx==11)tex=uv*vec2(8.7,9.3);
 if(mat==21){
   tex=vec2(uv.x,uv.y*.5+.5)*.984+.008;
   if(C.g>.37)tex.y=1.-tex.y;
   layer=${Tile.Leaf}.;
 }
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
 else if(mat==2||mat==4)kilnfired(albedo,rough,slope,a,sampleMap,v);
 else if(mat==19)limewash(albedo,rough,slope,a,sampleMap);
 else if(cloth)woven(albedo,rough,slope,fx==11?uv*1.72:a,deskPos);
 if(fx==${Fx.Braid}){
   vec2 weave=(uv.x*6.+uv.y*vec2(210.,-210.))*6.283185;
   vec2 pattern=cos(weave)*(1.-smoothstep(vec2(1.),vec2(3.14),fwidth(weave)));
   albedo*=1.+.21*(pattern.x+pattern.y);
   slope+=.13*pattern;
 }
 if(seatFabric)seatCover(albedo,rough,slope,a,back);
 `}
 if(mat==21){
   float spent=smoothstep(.889,.99,uv.x+.28*(sampleMap.a-.83)+C.r-.314);
   albedo*=vec3(.82,.93,.84);
   albedo=mix(albedo,vec3(.236,.104,.032),spent);
   if(fx==${Fx.Vine}){
     float marbling=smoothstep(.525,.804,sampleMap.b+.067*sampleMap.a);
     albedo+=vec3(.145,.118,.026)*marbling;
   }
   slope*=.68;
   rough=.268+.219*sampleMap.a+.18*spent;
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
 ${forReflection ? '' : `
 // Burnishing is strongest where hands rest. Use object coordinates on
 // moving parts and the same mask on both keytops and printed legends.
 if((mat==4||mat==18) && P.y>.846&&P.y<.91 && deskPos.y>0.){
   float polish=0.;
   if(abs(deskPos.x)<.294&&deskPos.y>.239&&deskPos.y<.424&&P.y<.875){
     vec2 grid=(deskPos-vec2(0.,.259))/vec2(.034,.036);
     vec2 key=round(grid);
     vec2 pad=grid-key;
     float useRate=.36+.43*hash(key)+.26*(1.-smoothstep(1.,4.,abs(key.y-2.)));
     if(key.y==4.&&abs(grid.x)<3.42){
       pad.x=(grid.x+.44)*.17;
       useRate=1.;
     }
     polish=(1.-smoothstep(.048,.22,dot(pad,pad)))*useRate;
   }else if(abs(deskPos.x-.441)<.043 && abs(deskPos.y-.31)<.071){
     vec2 pad=(deskPos-vec2(.441,.311))*vec2(25.,15.);
     pad.x=abs(pad.x)-.36;
     polish=.94*(1.-smoothstep(.09,.82,dot(pad,pad)));
   }else if(P.y>.872&&deskPos.y<.031&&deskPos.x>.17&&deskPos.x<.34){
     polish=1.-smoothstep(.013,.029,abs(P.y-.887));
   }
   polish*=smoothstep(.36,.61,sampleMap.b+.058);
   rough=mix(rough,.185,polish);
   albedo*=1.-.12*polish;
   slope*=1.-.65*polish;
 }
 if(mat==2&&P.y<.67&&abs(deskPos.x-.979)<.089){
   vec2 local=deskBasis*(restP.xz-tube.xz);
   float buff=(1.-smoothstep(.024,.077,abs(local.x-.979)))*(1.-smoothstep(.014,.023,abs(local.y-.473)));
   rough=mix(rough,.157,buff);
   albedo*=1.+.32*buff;
 }
 `}
 vec3 bump=tangent*slope.x+bitangent*slope.y;
 vec3 n=normalize(N0+bump-N0*dot(N0,bump));
 rough=clamp(rough,.145,.94);
 // Broaden the specular lobe when several distinct normals land on one
 // pixel. Thin rolled edges retain their energy without sparkling.
 vec3 dx=dFdx(n),dy=dFdy(n);
 float variance=min(.096,.132*(dot(dx,dx)+dot(dy,dy)));
 // Filter GGX alpha squared. The varnish has its own narrower distribution.
 rough=sqrt(sqrt(min(1.,square(rough*rough)+variance)));
 ${forReflection ? '' : `
 bool glazed=mat==4&&P.x< -3.974&&P.y>.932&&P.y<1.864;
 bool woodCoat=mat==13||(mat==1&&((abs(P.y-.8)<.004&&abs(deskPos.y)<.51)||
               (P.z< -2.61&&abs(P.y-.57)<.006)));
 float lacquerWeight=woodCoat?.54:glazed?.86:0.;
 lacquerWeight*=1.-smoothstep(.41,.72,rough);
 float coatWidth=sqrt(.0009+variance*.42);
 `}
 float metal=mat==2?.81:0.;
 vec3 f0=mix(vec3(plaster||cloth?.017:.042),albedo,metal);
 vec3 diffuse=albedo*(1.-metal*.65);
 vec3 r=reflect(-v,n);
 float nv=sat(dot(v,n));
 ${forReflection ? '' : 'Finish finish=prepareFinish(n,v,tangent,nv,rough,lacquerWeight,coatWidth);'}
 // Fit the directional single-scatter albedo and restore missing energy
 // once per surface. Conductors recover more than the dielectric coat.
 float ess=1.-rough*rough*(.41+.22*nv);
 f0=min(vec3(1.),f0*(1.+f0*(1./ess-1.)));
 vec3 fresnel=mix(f0,vec3(1.-rough*.82),fifth(1.-nv));

 // Static visibility of the architecture vs dynamic shafts from the slats.
 vec3 cell=(P+N0*.088)*${voxels.density}.+vec3(${voxels.x / 2}.,2.,${voxels.z / 2}.);
 vec3 coord3=cell/vec3(${voxels.x}.,${voxels.y}.,${voxels.z}.);
 vec2 field=texture(lightField,coord3).rg;
 vec4 bounce=texture(bounceField,coord3);
 bounce*=bounce;
 float ao=mix(.143,1.,field.r*field.r);
 float sky=1./(1.+.135*square(P.z+3.));
 float trainLight=exp(-abs(P.x-train*.37)*.68)*power.x;
 float facing=max(0.,dot(n,vec3(.35,.43,-.831)));
 vec3 window=windowTint.rgb+vec3(.28,.128,.05)*trainLight;
 vec3 ambient=vec3(.014,.029,.047)*(.32+.68*yard);
 ambient+=roomLight*1.51*bounce.rgb+power.w*vec3(1.,.647,.36)*switched*bounce.a*1.51;
 // Overcast fill from the wraparound pane. The voxel visibility and
 // blind position keep the recesses and the shadow side of objects dark.
 vec3 sideSky=vec3(.079,.193,.283)*(.27+.73*yard)*(1.-.86*slats);
 float sideLight=1./(1.+.14*square(P.x-4.)+.24*square(P.z+2.));
 ambient+=sideSky*sideLight*(.16+.84*sat(dot(n,vec3(.81,.52,-.26))))*(.18+field.g);
 ambient+=window*sky*(.141+.61*facing)*(.34+1.23*field.g);
 ambient+=vec3(.031,.01,.002)*(1.-fixedSign)*power.x*sky*(.33+facing);
 // Red and cream reflected from the night train, plaster and floorboards.
 ambient+=vec3(.027,.017,.012)*max(0.,-n.y)*yard;
 float sun=skyShadow(P+N0*.012,facing);
 vec3 direct=window*sun*(.72+.8*dawn)*(.095+.93*facing);
 if(storm.x+storm.y>.0001){
   // Share the window shadow projection with the volumetric samples.
   float travel=P.z+3.012;
   float key=portal(P.xy+vec2(.425,.514)*travel)*sun;
   vec3 flash=coldKey*(storm.x*3.48+storm.y*.46);
   direct+=flash*key*(.14+1.29*facing);
   // Light from the lower channel also reaches the far wall, below
   // the steep roof key. Gate it by the static portal visibility.
   if(P.z>1.3 && n.z<-.2){
     vec2 lower=P.xy+travel*vec2(.18,.174);
     direct+=flash*portal(lower)*(.035+.68*field.g)*(-n.z)*smoothstep(1.3,2.4,P.z);
   }
   ambient+=coldKey*(.18*storm.x+.28*storm.y)*field.g*sky;
   direct+=flash*key*glint(vec3(.354,.427,-.832),r,.058+.81*rough*rough)*3.;
 }
 ${forReflection ? '' : `
 if(sun>.001 && power.x>.0 && dawn<1. && P.y+.514*(P.z+3.012)<2.77){
   float travel=P.z+3.012;
   vec2 projected=P.xy+vec2(.425,.514)*travel;
   float scatter=.072+.928*sat(dot(n,vec3(.354,.427,-.832)));
   vec3 beam=platformLight(projected,travel);
   // Feather the beam with broad variations in the water on the glass.
   float breakup=clamp(.17+.71*sampleMap.b+.17*sampleMap.g,0.,1.);
   direct+=beam*(1.71+breakup*.87)*sun*scatter;
   if(paneSource.y>.01 && travel<3.6){
     float lensing=caustic(projected,sampleMap.rg,travel)*paneSource.y;
     direct+=lensing*sun*scatter*(beam*1.76+coldKey*(.036+.39*paneSource.w));
   }
   float glancing=glint(normalize(vec3(.425,.514,-1.)),r,.24+rough*.36);
   direct+=beam*sun*glancing*(1.-rough)*2.1;
 }
 if(paneSource.x>.001){
   float sweep=carriageSweep(P,n);
   direct+=vec3(1.34,.634,.191)*sweep*(.37+.91*field.g);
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
 if(N0.y>.78){
   if(mat==1&&abs(P.y-.57)<.0026&&P.z< -2.61)ao*=1.-${contact(2)};
   else if(P.x< -3.2&&abs(P.y-.939)<.002)ao*=1.-${contact(1)};
   else if(P.y<.024&&(mat==13||mat==3))ao*=1.-.84*${contact(3)};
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

 // Fold the complete sky key into outgoing light now. No need to
 // keep its three components alive across the local light evaluations.
 vec3 result=diffuse*direct;
 // Physical tube and telegraph lamp. The colour of the CRT spill comes
 // from the live display, averaged by hardware mip filtering.
 if(off<1.){
   vec3 d=tube-P;
   float dist2=dot(d,d);
   if(dist2<6.25){
     float crtSide=dot(-d,vec3(-.488,0,.873));
     vec3 sampled=crtMean();
     vec3 spill=sampled*(1.-off)*(1.-smoothstep(3.,6.25,dist2))/(.091+dist2);
     ambient+=spill*(.1+max(0.,dot(n,normalize(d))))*(.32+smoothstep(-.02,.16,crtSide));
     ${forReflection ? '' : `
     if(crtSide>.04 && !cloth && !plaster){
       d+=vec3(-.025,0.,.045);
       vec3 face=monitorPoint(d,r);
       result+=diffuse*spill*vec3(.17,.21,.23)*max(0.,dot(n,normalize(face)));
       result+=spill*areaBRDF(finish,d,face,n,v,vec3(0.),f0,.116)
                   *smoothstep(.04,.12,crtSide)*.42;
     }
     `}
   }
 }
 if(ringing>.001){
   vec3 rd=P-(tube+vec3(-.649,-.329,.037));
   ambient+=vec3(.023,.144,.139)*ringing/(.013+158.*dot(rd,rd));
 }

 vec3 d=lamp-P;
 float dLen2=dot(d,d);
 float len=sqrt(dLen2);
 float energy=0.;
 vec3 tungsten=taskLight.rgb;
 float lampPower=taskLight.a;
 ambient+=tungsten*lampPower*.055/(.15+dLen2);
 if(lampPower>.001 && (d.y>0. || dLen2<4.41)){
   // The shade's lip directs most of the light over the notes and keys.
   vec3 axis=vec3(.07428,-.92848,.35839);
   float pool=smoothstep(.39,.889,dot(-d/max(.0001,len),axis));
   energy=lampPower*pool*.96/(.089+dLen2);
   float nlLamp=dot(n,d);
   if(energy>.018 && (nlLamp>0. || (len<2.1 && d.y>-.32*len) || mat==23))
     energy*=visibility(P+N0*.004);
   if(nlLamp>0. && energy>.0001)result+=energy*tungsten*${forReflection
     ? 'surfaceLight(d,n,v,diffuse,f0,max(.31,rough))'
     : 'areaBRDF(finish,d,spherePoint(d,r,.093),n,v,diffuse,f0,.093)'};
   // Reflect the broad enamel diffuser, including on the CRT rim. This
   // lobe follows the light switch, power circuit and telemetry alarm.
   if(len<2.1){
     vec3 incident=d/max(.0001,len);
     float lipGate=smoothstep(-.32,.36,incident.y);
     float spread=.108/(.09+len)+rough*rough*.55;
     float disc=glint(incident,r,spread);
     float bl=sat(dot(-axis,n));
     float bl2=bl*bl;
     float backlight=bl2*bl2*bl2;
     float edgeLight=backlight*(1.-nv)*smoothstep(.0,.17,-d.y);
     vec3 source=tungsten*lampPower;
     result+=source*fresnel*disc*lipGate*energy*3.1;
     // A narrow brass hem surrounds the broad white diffuser.
     float radius=length(incident-r)*len;
     float rim=lineCover(radius-.169,.006,.008+rough*rough*.32);
     result+=source*fresnel*lipGate*rim*(1.-rough)*1.6/(.12+dLen2);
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
       vec3 amberLight=vec3(.48,.348,.236)*powerAtWall/(.127+d2);
       float hood=smoothstep(.04,.48,kd.y*inversesqrt(d2+.03));
       float nlK=dot(n,kd);
       bool activeZone=(P.z<.21)==(index==0);
       float occlusion=1.;
       bool fullLobe=glossyKitchen&&activeZone;
       if(d2<6. && kd.y>.02 && (hood*nlK>.0001||fullLobe)){
         float incident=hood*nlK*powerAtWall/(.127+d2);
         if(fullLobe||incident>.033*sqrt(d2))
           occlusion=fixtureShadow(P+N0*.007,6+index,.92);
         else if(incident>.001)
           occlusion=fixtureShadow1(P+N0*.007,6+index);
       }
       if(activeZone)kitchenVis=occlusion;
       ambient+=amberLight*.089;
       if(hood>.001 && nlK>0. && d2>5.5 && rough>.47 && mat!=2 && !cloth)
         result+=amberLight*hood*diffuse*nlK*inversesqrt(d2);
       else if(hood>.001 && nlK>0.)
         result+=occlusion*amberLight*hood*${forReflection
           ? 'surfaceLight(kd,n,v,diffuse,f0,max(.38,rough))'
           : 'areaBRDF(finish,kd,tubePoint(vec3(kd.xy,anchor-P.z),r,.274),n,v,diffuse,f0,.074)'};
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
   if(bed2<13. && (nlBed>.0 || bed2<4.)){
     int lf=lanternFace(-bedside);
     lanternVis=nlBed*roomLight>.029*(.21+bed2)*sqrt(bed2)?fixtureShadow(P+N0*.013,lf,1.24):fixtureShadow1(P+N0*.013,lf);
   }
   ambient+=bulb*(.038+.041*lanternVis);
   if(nlBed>0. && bed2>10. && mat!=2 && !cloth && rough>.39){
     // The distant emitter subtends under four degrees. Use the compact
     // GGX lobe with a lower bound on its angular width.
     result+=bulb*lanternVis*surfaceLight(bedside,n,v,diffuse,f0,max(.21,rough));
   }
   else if(nlBed>0.)result+=bulb*lanternVis*${forReflection
     ? 'surfaceLight(bedside,n,v,diffuse,f0,max(.51,rough))'
     : 'areaBRDF(finish,bedside,spherePoint(bedside,r,.215),n,v,diffuse,f0,.215)'};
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
 if(abs(P.y-.8)<.004 && abs(deskPos.y)<.515 && abs(deskPos.x-.13)<1.33){
   ao*=1.-${contact(0,'deskPos')};
   // The copper collar makes contact only at the end of the pull.
   vec2 jack=vec2(${speakerJack[0]},${speakerJack[2]})+deskBasis*vec2(${speakerTravel[0]},${speakerTravel[2]});
   vec2 pin=deskPos-jack;
   pin.x-=clamp(pin.x,-.032,.006);
   ao*=1.-.72*smoothstep(.72,.93,cable)*(1.-smoothstep(.003,.019,length(pin)));
 }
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
 float specAO=specularVisibility(nv,ao,rough);
 result*=.30+.70*ao;
 result+=diffuse*ambient*multiBounce(ao,min(albedo,vec3(1.)));
 fresnel*=specAO;
 if(roomLight>.001 && P.z<-.24)result+=bayFixtures(n,v,r,diffuse,fresnel,rough,ao);
 // The long cold source over the platform traces the edges of curved
 // metal and leather. Use a segment reflection instead of a point.
 if(P.z<.1 && r.z<-.01 && !plaster){
   vec3 strip=vec3(clamp(P.x-r.x*(P.z+13.)/r.z,-12.,16.),1.36,-12.95)-P;
   float pLit=glint(normalize(strip),r,.037+.31*rough*rough);
   result+=vec3(.46,.79,.92)*pLit*fresnel*(1.-rough)*(.25+.75*ao)*power.x*(1.-.86*slats)*2.42;
 }
 if(mat==21){
   vec3 delta=nearestBulb(P.x)-P;
   float dLen=length(delta);
   float rim=glint(delta/max(.0001,dLen),r,.175);
   float scatter=cube(sat(dot(-delta/max(.0001,dLen),v)*.64+.36));
   float thin=cube(1.-nv);
   float facingLamp=max(.0,1.67-dLen);
   result+=roomLight*vec3(1.,.55,.138)*(.48*rim+.053*thin+1.56*diffuse*scatter)*facingLamp;
   float lightThrough=sat(dot(v,vec3(.18,-.21,.96)));
   float tissue=sampleMap.a;
   vec3 transmission=vec3(.043,.124,.044)*yard+vec3(.071,.113,.034)*roomLight*scatter;
   result+=(tissue*transmission*lightThrough*(.17+.77*thin)+power.x*vec3(.051,.125,.153)*thin)*sky*(1.-.91*slats);
   result+=vec3(.075,.132,.029)*roomLight*sat(1.-dLen*.79)*tissue*(.12+.78*scatter);
 }

 if(fx==${Fx.Carafe} && mat==17){
   float lip=1.-smoothstep(.0,.034,abs(restP.y-1.11));
   float rim=square(1.-nv);
   float transmitted=square(sat(dot(v,normalize(P-vec3(-3.71,1.726,.785)))));
   result+=vec3(.32,.073,.009)*roomLight*(.025+rim+lip*.31)*(.16+.84*transmitted);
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
 if(!plaster && !cloth && (rough<.8||mat==2||mat==4||mat==17)){
   float gloss=square(1.-.76*rough);
   bool curved=mat==2||mat==4||mat==17||mat==14;
   vec3 coat;
   if(curved){
     // The cube resolves discrete fixtures. A rough lobe also collects
     // diffuse return from beyond the eight-texel prefilter footprint.
     vec3 env=roomRadiance(P,r,rough);
     float up=smoothstep(-.16,.22,r.y);
     coat=env*(1.12+.39*ao)+mix(vec3(.051,.063,.078)*yard,
             vec3(.141,.081,.043)*roomLight,up);
     if(paneLight>.002)coat+=window*paneLight*frame*(1.-.84*slats)*1.12;
     if(P.x< -3.09 && P.y<1.53 && P.y>.77){
       // A centre probe cannot see the underside of the open shelf
       // directly above this counter. Integrate its near-field return
       // and the thin, cool horizontal fill through the opposite pane.
       float cold=smoothstep(-.41,.2,r.x)*(1.-smoothstep(.0,.63,abs(r.y)));
       float bar=lineCover(r.y-.036,.115,.027+.43*rough*rough)*smoothstep(.01,.5,-r.z);
       vec3 skyFill=vec3(.11,.29,.45)*yard*cold*(.38+bar*2.85);
       vec3 counter=vec3(.28,.224,.159)*smoothstep(-.32,.18,-r.y);
       float rail=lineCover(r.y+.13,.043,.028+.39*rough*rough)*smoothstep(-.24,.19,r.x);
       coat+=skyFill+roomLight*(counter+vec3(.71,.55,.37)*rail);
     }
   }else{
     coat=reflectedRoom(r,rough,pane,paneLight,frame,yard);
     if(paneLight>.002)coat+=reflectedNeon(r,rough,paneLight*frame)*2.36;
   }
   if(off<1. && abs(deskPos.x)<1.86 && deskPos.y<1.53 && P.y<1.94 && P.y>.62)
     coat+=consoleReflection(deskPos,r,rough)*3.16;
   float film=specAO*lacquerWeight*(.04+.96*fifth(1.-nv));
   result+=coat*(fresnel*gloss*(1.-film)+film)*(.89+.95*field.g);
 }
 `}
 float paneReflection=mat==17&&fx==4?.29:1.;
 result+=paneReflection*fresnel*window*(.088+paneLight*(.16+1.84*frame))*(1.-rough*.89)*ao*(.19+field.g);
 ${forReflection ? '' : `
 if(woodCoat){
   // A narrow longitudinal lobe and a broad cross-grain one. The fibre
   // direction slopes under the varnish with the coarse growth rings.
   vec3 fibre=tangent+n*(.47*(sampleMap.b-.5)+.19*slope.y);
   vec3 lampRay=normalize((mat==13?opal:lamp)-P);
   float band=dot(v+lampRay,fibre);
   float comb=1./(1.+square(band*(8.4-4.1*rough)));
   float gain=(mat==13?roomLight:lampPower)*sat(dot(n,lampRay));
   result+=sqrt(diffuse)*vec3(.143,.079,.034)*comb*comb*gain*specAO*(.34+sampleMap.a);
 }
 if(mat==4 && deskPos.y>.017 && deskPos.y<.042 && off<1.){
   vec2 bezel=abs(vec2(deskPos.x,P.y-1.165))-vec2(.3325,.216);
   float d=max(bezel.x,bezel.y);
   float hem=smoothstep(-.003,.002,d)*(1.-smoothstep(.003,.013,d));
   result+=crtMean()*(1.-off)*vec3(1.34,.622,.284)*hem*(.24+.76*nv);
 }
 if(mat==1 && deskReflection && abs(P.y-.8)<.004 && N0.y>.97 && abs(deskPos.y)<.51 && abs(deskPos.x-.12)<1.29){
   vec3 image=planar(lacquer,bump,rough,nv,2,result);
   float reflectance=.04+.96*fifth(1.-nv);
   // Two interfaces in the finish. Transfer the reflected fraction
   // from the base so grazing reflections cannot add a second exposure.
   float fraction=specAO*(1.-square(1.-reflectance))*(1.-rough*.73);
   result=mix(result,image,fraction);
 }
 if(mat==13 && floorReflection && P.y<.024){
   vec3 reflected=planar(varnish,bump,rough,nv,1,result);
   float reflectance=.04+.96*fifth(1.-nv);
   float fraction=specAO*(1.-square(1.-reflectance))*(1.-rough);
   result=mix(result,reflected,fraction);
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
   result+=ink*fresnel*flash*power.x*(1.14+6.84*sampleMap.b)*(1.-slats);
   float grazing=glint(vec3(0.,.04037,-.99918),r,.29);
   result+=vec3(.079,.213,.276)*power.x*grazing*sampleMap.b*(1.-slats);
 }
 // Grazing light wraps around the enamel radiator fins. Above the
 // valve the steel unions catch the underside of the warm sill.
 if((mat==4 || mat==2) && P.x<-.28 && P.y<.56 && P.z< -2.52){
   float edge=smoothstep(.04,.44,n.y)*(.24+.76*ao);
   float clear=1.-.94*slats;
   result+=edge*clear*power.x*vec3(.049,.108,.13);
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

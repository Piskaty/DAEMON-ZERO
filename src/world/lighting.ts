import { railArcPoint } from './railEvents';
import { firstSwitch } from './keyLayout';
import { panelLight } from './panelLight';
import { reflectedLighting } from './reflectedLighting';
import { indirectLighting } from './indirect';
import { sillShadow } from './catShader';
import { planarLight } from './reflections';
import { areaLighting } from './brdf';
import { galleyShadow, shadowMap } from './areaShadows';
import { galleyLights } from './emitters';
import { indirectVisibility } from './occlusion';
import { reflectedLights, paneProjection } from './windowLight';
import { finishes } from './finishes';
import { skinFinish } from './skinFinish';
import { spillReflection, spillSurface } from './spillShader';
import { thumbSlide } from './gripMotion';
import { fibreLight, linenFinish } from './linenShader';
import { chairAngle, deskAngle, lantern, pilot, speakerJack, speakerTravel } from './space';
import { surfaceKinds } from './surfaces';
import { Fx, M, receivers, Tile } from './mesh';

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
const highlight = `
float glint(vec3 direction,vec3 ray,float spread){
 vec3 delta=direction-ray;
 float width=spread*spread;
 return square(width/(width+dot(delta,delta)));
}
`;
export function makeLighting(forReflection: boolean, kind?: M) {
  if (forReflection) return surfaceLightCore + indirectLighting + highlight + panelLight + reflectedLighting;
  if (kind === M.Fur) return surfaceLightCore + indirectLighting + highlight + paneProjection;
  // A separate draw owns every dedicated material. The fallback program
  // can therefore discard those paths too. Mirrors still see all surfaces.
  const test = (material: M) => {
    if (kind !== undefined) return String(kind === material);
    if (surfaceKinds.some(value => value === material)) return 'false';
    return `(mat==${material})`;
  };
  return `
#define IS_PLASTER ${test(M.Plaster)}
#define IS_WOOD ${test(M.Wood)}
#define IS_STEEL ${test(M.Steel)}
#define IS_CLOTH ${test(M.Cloth)}
#define IS_ENAMEL ${test(M.Enamel)}
#define IS_PRINT ${test(M.Print)}
#define IS_FLOOR ${test(M.Floor)}
#define IS_LEATHER ${test(M.Leather)}
#define IS_WATER ${test(M.Water)}
#define IS_KEYS ${test(M.Keys)}
#define IS_WALL ${test(M.Wall)}
#define IS_LEAF ${test(M.Leaf)}
#define IS_BOARD ${test(M.Board)}
#define IS_SKIN ${test(M.Skin)}
${panelLight}
const mat2 deskBasis=mat2(.872745,-.488177,.488177,.872745);
${surfaceLightCore}
${indirectLighting}
${sillShadow}
${indirectVisibility}
${finishes}
${reflectedLights + paneProjection + areaLighting + planarLight}
// The lobe reflected by a curved painted surface can be much smaller
// than a pixel. Integrate the bright source over the roughness footprint
// rather than hoping it is present in the downsampled planar reflections.
${highlight}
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
 if(IS_FLOOR && P.y<.024 && P.z<-.24 && P.x<1.6){
   vec3 d=vec3(${pilot.join(',')})-P;
   vec3 reflected=normalize(d)-r;
   float width=.039+.34*lobe;
   vec2 offset=vec2(reflected.x,.34*reflected.y)/width;
   float streak=1./(1.+dot(offset,offset));
   result+=vec3(1.,.336,.068)*roomLight*fresnel*(18.7*streak*streak+1.26*streak)/(.15+dot(d,d));
 }
 return result*(.38+.62*ao);
}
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
${galleyShadow}
float receiverWeight=0.;
vec3 shadeInterior(vec3 albedo,vec3 N0,vec3 v,float yard,float lit){
 if(IS_SKIN){
   // Closed skin patches have outward normals. At a grazing knuckle an
   // interpolated normal can turn away just before the silhouette. Lift
   // it to the horizon instead of shading a strip of the opposite side.
   vec3 outward=normalize(N);
   N0=normalize(outward+v*max(.0,.032-dot(outward,v)));
 }
 vec2 deskPos=deskBasis*(P.xz-tube.xz);
 // Project the material in object space so the grain travels with a drawer,
 // the chair or a raised cup. The footprint selects a filtered mip level.
 vec3 p=P;
 if(fx!=0){
   if(fx==4||fx==16||fx==50||fx==57||fx==63||fx==64||fx==${Fx.Chair}||fx==${Fx.ChairBase}||fx==${Fx.Headphones}||
      fx==${Fx.InstantCamera}||fx==${Fx.InstantPrint}||fx==${Fx.WindowHand}||fx==${Fx.WindowCuff}||
      fx==${Fx.RestHand}||fx==${Fx.RestCuff}||
      (fx>=${Fx.CameraGrip}&&fx<=${Fx.PrintCuff}))p=restP;
   else if(fx==5)p.xz-=vec2(-.488,.873)*drawer*.265;
   else if(fx==11)p=restP;
 }
 bool timber=IS_WOOD||IS_FLOOR;
 bool cloth=IS_CLOTH;
 bool plaster=IS_WALL||IS_PLASTER;
 vec3 tangent=abs(N0.x)>.7?vec3(0,0,1):vec3(1,0,0);
 bool horizontal=abs(N0.y)>.65;
 if(IS_WOOD&&P.x>.3&&P.z<.1&&P.z> -2.63&&P.x<3.5){
   tangent=vec3(.873,0,.488);
   if(abs(dot(tangent,N0))>.707)tangent=vec3(-.488,0,.873);
 }
 vec3 bitangent=horizontal?vec3(-tangent.z,0,tangent.x):vec3(0,1,0);
 // Upright casework uses longitudinal veneer. Turn the tangent frame
 // with the flitch so its sheen, pores and relief all run up the stile.
 bool cabinet=IS_WOOD && !horizontal && p.z>2.393 && p.x>1.29 && p.x<1.967 && p.y>.13 && p.y<2.17;
 bool louver=cabinet && p.z<2.424 && p.y>1.725 &&
             abs(abs(p.x-1.631)-.152)<.11;
 bool speaker=IS_WOOD && !horizontal && P.y>.8005 && P.y<1.084 && abs(deskPos.y+.007)<.091
           && min(abs(deskPos.x+.482),abs(deskPos.x-1.085))<.074;
 bool upright=speaker || (cabinet&&!louver) || (IS_WOOD && !horizontal && abs(N0.x)>.69 && p.z>1.69
            && p.x<-.92 && p.x>-1.47) || (IS_WOOD && abs(N0.x)>.91 && p.x< -3.1 && p.y<.89);
 if(upright){bitangent=tangent;tangent=vec3(0.,1.,0.);}
 vec2 a=vec2(dot(tangent,p),dot(bitangent,p));
 bool dressed=fx>=${Fx.TrouserLeft}&&fx<=${Fx.Pullover};
 if(dressed)a=uv*(fx==${Fx.Pullover}?vec2(.992,1.):uv.y<-.6?vec2(.282,.251):vec2(.51,.413));
 if(cabinet&&!louver&&abs(N0.z)>.65){
   // Mirrored cuts from the same billet on the paired doors.
   a.y=abs(p.x-1.631)+.082;
   bitangent.x=sign(p.x-1.631);
 }
 bool seatFabric=cloth&&fx==${Fx.Chair};
 bool back=p.y>.54;
 if(seatFabric){
   vec2 local=deskBasis*(p.xz-tube.xz);
   a=vec2(local.x,back?p.y-.823:local.y-.915);
   float swivelAngle=${deskAngle}+${chairAngle}*(1.-swivel);
   tangent=vec3(cos(swivelAngle),0.,sin(swivelAngle));
   bitangent=back?vec3(0,1,0):vec3(-tangent.z,0,tangent.x);
 }
 bool fine=IS_ENAMEL||IS_SKIN||IS_KEYS||IS_PRINT||IS_BOARD;
 float layer=IS_LEATHER?4.:cloth?3.:timber?1.:plaster?0.:fine?${Tile.Mould}.:2.;
 vec2 repeat=timber?vec2(.67,1.73):vec2(cloth?5.3:plaster?.63:IS_LEATHER?4.:fine?3.7:2.);
 bool boot=IS_LEATHER&&p.z>2.26&&p.x<.94&&p.x>.23&&p.y<.31;
 bool upholstery=IS_LEATHER&&(fx==${Fx.Chair}||fx==${Fx.Headphones}||boot);
 bool mouseMat=IS_LEATHER && abs(p.y-.806)<.0041 && abs(deskPos.x-.433)<.132 && abs(deskPos.y-.295)<.149;
 if(upholstery)repeat=vec2(12.,16.);
 if(mouseMat)repeat=vec2(18.,21.);
 vec2 tex=a*repeat;
 // Break up repeats between planks and along the high traffic part of
 // the desk. A rubbed patch reflects a wider area of the lamp.
 if(timber)tex.y+=a.y*.029;
 if(fx==11)tex=uv*(uv.x>1.5?vec2(4.96,2.63):vec2(8.7,9.3));
 if(IS_LEAF){
   tex=vec2(uv.x,uv.y*.5+.5)*.984+.008;
   if(C.g>.37)tex.y=1.-tex.y;
   layer=${Tile.Leaf}.;
 }
 bool sleeve=cloth&&(fx==63||fx==64||fx==${Fx.CameraCuff}||fx==${Fx.PrintCuff}||fx==${Fx.WindowCuff}||fx==${Fx.RestCuff});
 if(sleeve)tex=vec2(uv.x*2.,p.z*1.67);
 if(IS_SKIN)tex=vec2(p.x+p.z*.47,p.y+p.z*.83)*8.9;
 if(IS_PRINT&&fx==${Fx.InstantPrint})tex=uv*vec2(1.37,1.31);
 vec2 boards=IS_FLOOR?plankCoord(a):vec2(0.);
 vec2 saw=IS_FLOOR?vec2(hash(floor(boards)-5.61),hash(floor(boards)+2.58)):vec2(0.);
 vec4 sampleMap=textureGrad(materials,vec3(tex+saw,layer),dFdx(tex),dFdy(tex));
 vec2 slope=(sampleMap.rg*2.-1.)*(cloth?.32:plaster?.63:.54);
 if(upholstery)slope*=.54;
 float rough=sampleMap.a;
 float tone=max(.25,sampleMap.b*2.);
 albedo*=IS_PRINT?mix(1.,tone,.068):IS_KEYS||IS_BOARD?mix(1.,tone,.28):IS_SKIN?mix(1.,max(.905,tone),.37):tone;
 if(IS_FLOOR&&P.y<.03){
   vec2 q=fract(boards)-.5;
   vec2 edge=smoothstep(vec2(.496,.472),vec2(.5),abs(q));
   float stain=hash(floor(boards));
   albedo*=(.73+.52*stain)*(1.-.72*max(edge.x,edge.y));
   // Only shade a resolved bevel. A sub-pixel seam has opposing
   // slopes, so tipping the entire normal creates bright pinpricks.
   slope+=sign(q)*edge*vec2(.093,.042);
   rough+=.1*(stain-.65);
 }

 float skinBend=0.,keratin=0.;
 if(timber)grain(albedo,rough,slope,a,deskPos,sampleMap);
 else if(IS_STEEL||IS_ENAMEL)kilnfired(albedo,rough,slope,a,sampleMap,v,deskPos,N0);
 else if(IS_WALL)limewash(albedo,rough,slope,a,sampleMap);
 else if(cloth){
   if(sleeve){
     // Follow the knitted tube around the wrist. Its ribbed opening,
     // folded seam and stitches stay attached as the elbow turns.
     float band=1.-smoothstep(.119,.143,p.z);
     float ribPhase=uv.x*6.283185*68.;
     float rib=cos(ribPhase)*(1.-smoothstep(1.1,3.14159,fwidth(ribPhase)))*band;
     float line=abs(uv.x-.186-.011*sin(5.41*p.z));
     float aa=max(.0004,fwidth(line));
     float seam=1.-smoothstep(.007-aa,.011+aa,line);
     float stitch=lineCover(line-.0058,.0012,aa);
     float edge=1.-smoothstep(.001,.013,abs(p.z-.139));
     float yarn=cos(p.z*714.)*(1.-smoothstep(.0014,.0042,fwidth(p.z)));
     albedo*=1.+.147*rib-.188*seam-.228*edge+.137*stitch*(.64+.36*yarn);
     albedo*=.57+.43*smoothstep(.002,.047,p.z);
     rough=.718+.148*rough+.028*rib;
     slope.x+=.112*rib+.158*seam*sign(uv.x-.186);
     slope.y+=.091*edge;
   }else if(dressed){
     vec4 yarn=texture(materials,vec3(a*vec2(9.9,8.33),3.));
     albedo*=.58+.91*yarn.b;
     rough=.77+.14*yarn.a;
     slope+=.21*(yarn.rg-.5);
     if(fx!=${Fx.Pullover}&&uv.y>-.6){
       // Indigo polishes at the knee. The welt keeps two rows of
       // ochre topstitching along the side of each trouser leg.
       float flank=abs(abs(uv.x-.5)-.25)*.51;
       float aa=max(.0003,fwidth(flank));
       float seam=1.-smoothstep(.004-aa,.004+aa,flank);
       float thread=1.-smoothstep(.00054-aa,.00054+aa,abs(flank-.0026));
       float knee=1.-smoothstep(.042,.32,abs(uv.y-.938));
       albedo*=1.+.33*knee-.21*seam;
       float diagonal=sin(uv.x*6.283185);
       float pleat=cos(uv.y*42.+diagonal*4.2+.67*cos(uv.x*22.));
       float gathers=1.-smoothstep(.0,.285,min(abs(uv.y-.31),abs(uv.y-.89)));
       albedo*=1.+gathers*(.085*pleat-.088*pleat*pleat);
       slope.y+=.135*gathers*pleat;
       float outboard=smoothstep(.285,.59,diagonal*(fx==${Fx.TrouserLeft}?-1.:1.));
       float opening=abs(uv.y-.122-.22*diagonal*diagonal);
       float pocket=1.-smoothstep(.008,.028,opening);
       albedo*=1.-.42*pocket*outboard;
       albedo+=vec3(.074,.042,.026)*outboard*lineCover(opening-.023,.0022,max(.0002,fwidth(opening)));
       if(fx==${Fx.TrouserLeft}&&bodyGait.w>3.97&&finder.x<.01){
         vec2 side=vec2(cos(bodyBase.w),sin(bodyBase.w));
         vec2 d=P.xz-bodyBase.xz;
         vec2 under=vec2(dot(d,side)+.125,dot(d,vec2(side.y,-side.x))-.212);
         under.y-=clamp(under.y,-.072,.061);
         albedo*=.41+.59*smoothstep(.011,.081,length(under));
       }
       albedo+=vec3(.11,.062,.032)*thread*(.66+.34*cos(a.y*982.));
       slope.x+=.12*seam;
       rough-=.085*knee;
     }else{
       float rib=cos(uv.x*452.)*(1.-smoothstep(.002,.007,fwidth(uv.x)));
       slope.x+=.09*rib;
       albedo*=1.+.076*rib;
       if(fx==${Fx.Pullover}){
         float overlap=min(uv.x,1.-uv.x);
         float aa=max(.0002,fwidth(overlap));
         float cord=lineCover(overlap-.014,.0018,aa);
         float brass=lineCover(overlap-.002,.0014,aa);
         float tooth=.48+.52*cos(uv.y*1183.);
         albedo*=.31+.69*smoothstep(.011,.021,overlap);
         albedo+=vec3(.029,.032,.029)*cord+vec3(.174,.095,.041)*brass*(.45+.55*tooth);
         rough-=brass*.41;
         float broad=cos(42.*uv.y+sin(uv.x*16.)*2.9);
         slope.y+=.088*broad;
         albedo*=1.+.067*broad;
       }
     }
   }else woven(albedo,rough,slope,fx==11?uv*(uv.x>1.5?vec2(.96,.5):vec2(1.72)):a,deskPos);
   if(fx==11){${linenFinish}}
 }
 if(fx==${Fx.Braid}){
   vec2 weave=(uv.x*6.+uv.y*vec2(210.,-210.))*6.283185;
   vec2 pattern=cos(weave)*(1.-smoothstep(vec2(1.),vec2(3.14),fwidth(weave)));
   albedo*=1.+.21*(pattern.x+pattern.y);
   slope+=.13*pattern;
 }
 if(seatFabric)seatCover(albedo,rough,slope,a,back);
 if(boot){
   float scuffed=smoothstep(.548,.722,sampleMap.b+.19*sampleMap.a)*smoothstep(.032,.056,p.y);
   albedo+=vec3(.11,.061,.031)*scuffed;
   rough=.26+.37*sampleMap.a+.25*scuffed;
   slope*=.42;
 }
 if(upright){
   float hardware=length((P.xy-vec2(1.631,1.028))*vec2(.73,.88));
   float buff=cabinet?1.-smoothstep(.046,.146,hardware+.035*(sampleMap.b-.5)):0.;
   slope*=.23;
   albedo*=vec3(1.07,1.015,.973)*(1.+buff*.17);
   rough=clamp(.428+.26*(sampleMap.a-.37)-.189*buff,.214,.65);
 }
 if(mouseMat){
   vec2 track=deskPos-vec2(.404,.312);
   float glide=1.-smoothstep(.032,.122,length(track*vec2(1.,.79)));
   float under=length((mat2(.991,-.134,.134,.991)*track)*vec2(32.,17.2));
   albedo*=mix(1.,.79,glide)*(.32+.68*smoothstep(.71,1.34,under));
   slope*=.27-.18*glide;
   rough=.51-.19*glide+sampleMap.a*.13;
 }
 if(IS_ENAMEL&&P.y>.824&&P.y<.85&&abs(deskPos.x-.404)<.04&&abs(deskPos.y-.312)<.066){
   slope*=.24;
   rough=.35+.17*sampleMap.a;
 }

 if(IS_LEAF){
   float margin=smoothstep(.716,.995,abs(uv.y));
   float age=smoothstep(.418,.847,.816-C.g);
   float spent=smoothstep(.991,1.052,uv.x+.14*(sampleMap.a-.83)+.064*margin-.07*(1.-age));
   albedo*=vec3(.89,.99,.94);
   albedo+=vec3(.113,.105,.032)*smoothstep(.616,.84,sampleMap.b);
   albedo=mix(albedo,vec3(.258,.116,.036),spent);
   if(fx==${Fx.Vine}){
     float marbling=smoothstep(.598,.762,sampleMap.b+.127*sampleMap.a);
     albedo+=vec3(.191,.145,.051)*marbling;
   }
   slope*=.58;
   rough=.208+.169*sampleMap.a+.21*spent+.086*margin;
 }else if(IS_PRINT||IS_KEYS||IS_BOARD){
   slope*=.32;
   rough=IS_KEYS?.442+.22*rough:.637+.16*rough;
   if(IS_PRINT&&fx==${Fx.InstantPrint}){
     // Clear laminate protects the emulsion. The heat-sealed border
     // scatters the room lights over a wider angle.
     vec2 gate=abs((uv-vec2(.5,.429166667))/vec2(.44,.36666667));
     float border=smoothstep(.994,1.006,max(gate.x,gate.y));
     rough=.383+.204*border+.094*sampleMap.a;
     slope*=.23+.14*border;
   }
 }else if(IS_SKIN){
   ${kind === undefined || kind === M.Skin ? skinFinish : ''}
 }else if(IS_WATER){
   rough=.14;slope*=.07;
   ${spillSurface}if(fx==4){
     float radius=length(uv);
     float hit=smoothstep(.074,.21,stream)*(1.-calm);
     vec2 drop=uv-.037*sin(stream*vec2(23.,31.));
     float phase=length(drop)*27.-stream*41.;
     float ripple=sin(phase)+.36*sin(phase*1.72+drop.y*5.);
     slope+=normalize(drop+.00001)*ripple*hit*(.126-.064*radius);
     slope+=uv*.16*smoothstep(.87,.99,radius);
     slope+=grip*heat*(1.-calm)*sin(uv*6.+time*2.3)*.013;
   }else if(fx==${Fx.Pour}){
     slope+=vec2(.068,.102)*sin(vec2(47.,113.)*P.y+vec2(72.,156.)*stream+uv.x*6.283);
   }else if(fx==${Fx.Carafe}){
     slope*=.22;
     slope+=vec2(.014,.028)*sin(restP.zx*74.+time*8.)*(1.-calm)*carafe;
   }
 }
 // Project the perturbation into the actual tangent plane even on
 // rounded enamel edges and pitched leaves.

 // Burnishing is strongest where hands rest. Use object coordinates on
 // moving parts and the same mask on both keytops and printed legends.
 if((IS_ENAMEL||IS_KEYS) && P.y>.829&&P.y<.91 && deskPos.y>0.){
   float polish=0.;
   if(fx>=${firstSwitch}&&IS_KEYS){
     // Evaluate the oil patch on each sculpted, staggered key rather
     // than in a fictitious rectangular grid spanning the whole board.
     vec2 cell=vec2(uv.x*2048.,uv.y*2048.-1152.);
     vec2 pad=(mod(cell,vec2(56.,42.))-vec2(28.,21.))/vec2(50.,36.);
     float mottling=hash(floor(cell/vec2(56.,42.)));
     float home=1.-smoothstep(.016,.061,abs(deskPos.y-.326));
     polish=(1.-smoothstep(.015,.26,dot(pad,pad)))*(.33+.47*mottling+.25*home);
   }else if(abs(deskPos.x-.404)<.039 && abs(deskPos.y-.312)<.065){
     vec2 pad=(deskPos-vec2(.404,.312))*vec2(32.,17.);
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
 if(IS_STEEL&&P.y<.67&&abs(deskPos.x-.979)<.089){
   vec2 local=deskBasis*(restP.xz-tube.xz);
   float buff=(1.-smoothstep(.024,.077,abs(local.x-.979)))*(1.-smoothstep(.014,.023,abs(local.y-.473)));
   rough=mix(rough,.157,buff);
   albedo*=1.+.32*buff;
 }

 vec3 bump=tangent*slope.x+bitangent*slope.y;
 vec3 n=normalize(N0+bump-N0*dot(N0,bump));
 rough=clamp(rough,.145,.94);
 // Broaden the specular lobe when several distinct normals land on one
 // pixel. Thin rolled edges retain their energy without sparkling.
 vec3 dx=dFdx(n),dy=dFdy(n);
 float variance=min(.096,.132*(dot(dx,dx)+dot(dy,dy)));
 // Filter GGX alpha squared. The varnish has its own narrower distribution.
 rough=sqrt(sqrt(min(1.,square(rough*rough)+variance)));

 bool glazed=IS_ENAMEL&&P.x< -3.974&&P.y>.932&&P.y<1.864;
 bool woodCoat=IS_FLOOR||(IS_WOOD&&((abs(P.y-.8)<.004&&abs(deskPos.y)<.51)||
               (P.z< -2.61&&abs(P.y-.57)<.006)));
 float lacquerWeight=IS_FLOOR?.4:woodCoat?.54:glazed?.86:0.;
 lacquerWeight*=1.-smoothstep(.41,.72,rough);
 float coatWidth=sqrt(.0009+variance*.42);

 float metal=IS_STEEL?.81:0.;
 vec3 f0=mix(vec3(plaster||cloth?.017:IS_SKIN?.026+.014*keratin:.042),albedo,metal);
 vec3 diffuse=albedo*(1.-metal*.65);
 vec3 r=reflect(-v,n);
 float nv=sat(dot(v,n));
 Finish finish=prepareFinish(n,v,tangent,nv,rough,lacquerWeight,coatWidth);
 // Fit the directional single-scatter albedo and restore missing energy
 // once per surface. Conductors recover more than the dielectric coat.
 float ess=1.-rough*rough*(.41+.22*nv);
 f0=min(vec3(1.),f0*(1.+f0*(1./ess-1.)));
 vec3 fresnel=mix(f0,vec3(1.-rough*.82),fifth(1.-nv));

 // Static visibility of the architecture vs dynamic shafts from the slats.
 vec3 coord3=lightingCoord(P+N0*.088);
 vec2 field=texture(lightField,coord3).rg;
 float ao=mix(.143,1.,field.r*field.r);
 float sky=1./(1.+.135*square(P.z+3.));
 float trainLight=exp(-abs(P.x-train*.37)*.68)*power.x;
 float facing=max(0.,dot(n,vec3(.35,.43,-.831)));
 vec3 window=windowTint.rgb+vec3(.28,.128,.05)*trainLight;
 vec3 ambient=vec3(.011,.022,.038)*(.32+.68*yard);
 ambient+=bakedIndirect(coord3,n);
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
 // On the far side of the room the upper rail subtends a penumbra
 // several decimetres wide. Fade its key across the bed and wardrobe.
 float fromPane=P.z+3.012;
 float upper=P.y+.514*fromPane;
 sun*=1.-smoothstep(3.42,4.46,fromPane)*smoothstep(2.07,2.52,upper)*(1.-dawn);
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
 vec3 result=vec3(0.);

 if(sun>.001 && (power.x>.0||paneSource.w>.001) && dawn<1. && upper<2.77){
   float travel=fromPane;
   vec2 projected=P.xy+vec2(.425,.514)*travel;
   float scatter=.072+.928*sat(dot(n,vec3(.354,.427,-.832)));
   vec3 beam=platformLight(projected,travel);
   // Feather the beam with broad variations in the water on the glass.
   float breakup=clamp(.17+.71*sampleMap.b+.17*sampleMap.g,0.,1.);
   direct+=beam*(1.71+breakup*.87)*sun*scatter;
   float glancing=glint(normalize(vec3(.425,.514,-1.)),r,.24+rough*.36);
   direct+=beam*sun*glancing*(1.-rough)*2.1;
   if(paneSource.y>.01 && travel<3.6){
     float lensing=caustic(projected,sampleMap.rg,travel)*paneSource.y*sun;
     vec3 key=beam*1.76+coldKey*(.036*power.x+.39*paneSource.w);
     direct+=lensing*scatter*key;
     // On varnish the focused highlight also reflects off the clear
     // coat before reaching the darker, red-stained wood underneath.
     if(woodCoat && lensing>.0){
       float polish=lacquerWeight*(.063+.365*glancing);
       result+=lensing*polish*(key+windowTint.rgb*.38);
     }
   }
 }
 if(mechanism.z>.0001){
   // The pantograph strikes below the skylight shadow camera. Project
   // directly through the glazing and break up the pool at the jambs.
   vec3 gap=vec3(${railArcPoint.join(',')})-P;
   vec2 pane=P.xy+gap.xy*(fromPane/-gap.z);
   float path=portal(pane)*smoothstep(.012,.061,abs(fract(pane.x*.625)-.5));
   vec3 arc=vec3(.41,.72,1.14)*mechanism.z*path*(.16+.84*field.g);
   direct+=arc*(.024+sat(dot(n,normalize(gap))))*(168./dot(gap,gap));
   result+=arc*fresnel*glint(normalize(gap),r,.022+.64*rough*rough)*16.;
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
   if(IS_PRINT && abs(P.x+.8)<.16 && P.y>1.){
     ambient+=vec3(.46,.51,.51)*reach*power.x+roomLight*vec3(.29,.156,.061);
   }
 }

 if(N0.y>.78){
   if(IS_WOOD&&abs(P.y-.57)<.0026&&P.z< -2.61)ao*=1.-max(${contact(2)},catShadeOnSill(P));
   else if(P.x< -3.2&&abs(P.y-.939)<.002)ao*=1.-${contact(1)};
   else if(P.y<.024&&(IS_FLOOR||IS_CLOTH)){
     ao*=1.-.84*${contact(3)};
     if(!dressed&&pass==0&&cameraLook.y<-.46&&bodyBase.y>.03&&blanket<.21){
       for(int i=0;i<2;++i){
         vec4 foot=i==0?soleLeft:soleRight;
         vec2 delta=P.xz-foot.xz;
         if(dot(delta,delta)<.113){
           vec2 toe=vec2(sin(foot.w),-cos(foot.w));
           delta-=toe*clamp(dot(delta,toe),-.011,.159);
           float high=max(0.,foot.y-P.y);
           float occluded=1.-smoothstep(.024,.092+high,length(delta));
           ao*=1.-.81*occluded*occluded/(1.+31.*high);
         }
       }
     }
   }
 }
 if(IS_LEAF)ambient+=window*(.18+.48*field.g)*sky;
 // A softer secondary source where the lamp hits the writing surface.
 // It falls off around the desk edge and across the chair upholstery.
 if(switched*power.w>.001 && deskPos.y>0.32 && deskPos.y<2.1 && P.y<1.46){
   vec3 pad=vec3(-.426,.817,.49)-vec3(deskPos.x,P.y,deskPos.y);
   pad.xz=transpose(deskBasis)*pad.xz;
   float edge=smoothstep(.32,.54,deskPos.y)*(1.-smoothstep(1.47,2.1,deskPos.y));
   float illum=.19+.81*max(.0,dot(n,normalize(pad)));
   ambient+=power.w*switched*vec3(.201,.089,.036)*illum*edge/(.23+dot(pad,pad));
 }
 if(IS_CLOTH||IS_LEATHER)ambient+=vec3(.15,.256,.32)*yard*sky*square(1.-nv);
 if(P.z>1.3 && P.x>1.17 && P.y<.38){
   float reach=max(.0,2.856-P.z);
   float floorBand=1.-smoothstep(.024,.135,P.y);
   float edge=.021+.41*reach;
   float fan=1.-smoothstep(.551-edge,.551+edge,abs(P.x-2.814)-.137*reach);
   float shadow=landingGap(P.x-.085*reach,.023+.27*reach);
   float fall=1./(1.+square(reach*4.52));
   float strip=fan*fall*shadow*floorBand*power.w*smoothstep(1.3,1.81,P.z);
   direct+=vec3(2.16,.981,.29)*strip*(.14+.86*max(.0,n.y));
   result+=vec3(1.,.51,.124)*strip*(.069+.45*max(.0,r.z))*(1.-rough);
 }
 if(P.z>2.276 && P.x>-.962 && P.x<2.32){
   // The return from the light plaster and ceiling is broad enough to
   // reach the hooks. The open counter and lamp are on opposite sides.
   float bounce=smoothstep(2.276,2.77,P.z)*(.22+.78*max(.0,-n.z))*
                smoothstep(-.962,-.175,P.x)*(1.-smoothstep(1.82,2.32,P.x));
   ambient+=roomLight*bounce*vec3(.235,.142,.077)*(1.-.41*smoothstep(.17,1.97,P.x));
   if(boot)ambient+=roomLight*vec3(.126,.096,.071)*(.22+.78*max(.0,n.y-n.z*.44));
 }

 // Fold the complete sky key into outgoing light now. No need to
 // keep its three components alive across the local light evaluations.
 result+=diffuse*direct;
 // The glass bows out 41–56 mm from the front of the cabinet. Restrict
 // emission to the forward hemisphere, with a much dimmer reflected fill.
 if(off<1.){
   vec3 d=tube-P;
   float dist2=dot(d,d);
   if(dist2<6.25){
     float depth=deskPos.y-.051;
     float gain=(1.-off)*(1.-smoothstep(3.,6.25,dist2));
     vec3 spill=crtMean()*gain/(.091+dist2);
     ambient+=spill*(.09+.18*sat(dot(n,normalize(d))));
     if(depth>0.){
       float edge=smoothstep(.0,.04,depth);
       float wrap=sat(dot(n,normalize(d)));
       vec3 directCRT=spill*wrap*1.21;

       if(dist2<1.82){
         vec3 normal=n;
         normal.xz=deskBasis*normal.xz;
         vec3 panels=panelIrradiance(deskPos,P.y-tube.y,normal,depth);
         directCRT=mix(panels*gain*7.62,directCRT,smoothstep(.85,1.82,dist2));
       }
       if(!cloth && !plaster){
         d+=vec3(-.025,0.,.045);
         vec3 face=monitorPoint(d,r);
         vec2 hit=vec2(dot(face.xz-d.xz,vec2(.873,.488)),face.y-d.y);
         vec2 st=.5+hit/vec2(.665,.432);
         vec3 image=tubePatch(st,6.6+rough*3.4);
         vec3 reflected=mix(image*gain/(.091+dist2),spill,rough*rough);
         result+=reflected*areaBRDF(finish,d,face,n,v,vec3(0.),f0,.116)*edge*.52;
       }

       result+=diffuse*directCRT*edge;
     }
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
 ambient+=tungsten*lampPower*.029/(.19+dLen2);
 if(lampPower>.001 && (d.y>0. || dLen2<4.41)){
   // The shade's lip directs most of the light over the notes and keys.
   vec3 axis=vec3(.07428,-.92848,.35839);
   float incidentAngle=dot(-d/max(.0001,len),axis);
   // The enamel shade masks the bulb at a grazing angle. The bright
   // centre of the reflector throws a second, tighter lobe on the desk.
   float pool=.71*smoothstep(.44,.843,incidentAngle)+.52*smoothstep(.771,.978,incidentAngle);
   energy=lampPower*pool/(.089+dLen2);
   float nlLamp=dot(n,d);
   if(energy>.018 && (nlLamp>0. || (len<2.1 && d.y>-.32*len) || IS_SKIN))
     energy*=visibility(P+N0*.0017,N0);
   if(nlLamp>0. && energy>.0001)result+=energy*tungsten*areaBRDF(finish,d,spherePoint(d,r,.093),n,v,diffuse,f0,.093);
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
     bool glossyKitchen=(IS_ENAMEL||IS_STEEL||IS_WATER) && P.x< -2.91 && P.y<1.743 && r.y>.025;
     bool splash=IS_ENAMEL && abs(P.x+3.977)<.002 && N0.x>.99 && P.y>.935 && abs(P.z-.187)<1.016;
     bool counter=IS_ENAMEL && P.x< -3.219 && abs(P.y-.939)<.001 && N0.y>.99 && abs(P.z-.187)<1.016;
     vec2 exposed=vec2(1.);
     if(splash)exposed=${shadowMap.splash};
     else if(counter)exposed=${shadowMap.worktop};
     for(int index=0;index<2;index++){
       float anchor=index==0?${galleyLights[0]}:${galleyLights[1]};
       vec3 kd=vec3(-3.719,1.751,clamp(P.z,anchor-.29,anchor+.29))-P;
       float d2=dot(kd,kd);
       vec3 amberLight=vec3(.48,.348,.236)*powerAtWall/(.127+d2);
       float hood=smoothstep(.04,.48,kd.y*inversesqrt(d2+.03));
       float nlK=dot(n,kd);
       bool activeZone=(P.z<.21)==(index==0);
       float occlusion=1.;
       bool fullLobe=glossyKitchen&&activeZone;
       if(splash||counter){
         occlusion=.024+.976*exposed[index];
         if(counter)occlusion*=hotplateShadow(vec3(kd.xy,anchor-P.z));
       }else if(d2<6. && kd.y>.02 && (hood*nlK>.0001||fullLobe)){
         float incident=hood*nlK*powerAtWall/(.127+d2);
         if(fullLobe||incident>.033*sqrt(d2))
           occlusion=fixtureShadow(P+N0*.007,6+index,.92);
         else if(incident>.001)
           occlusion=fixtureShadow1(P+N0*.007,6+index);
       }
       if(activeZone)kitchenVis=occlusion;
       ambient+=amberLight*(.043+.042*occlusion);
       if(hood>.001 && nlK>0. && d2>5.5 && rough>.47 && !IS_STEEL && !cloth)
         result+=amberLight*hood*diffuse*nlK*inversesqrt(d2);
       else if(hood>.001 && nlK>0.)
         result+=occlusion*amberLight*hood*areaBRDF(finish,kd,tubePoint(vec3(kd.xy,anchor-P.z),r,.29),n,v,diffuse,f0,.05);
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
     vec3 amber=vec3(1.17,.449,.126)*strength;
     float lobe=glint(toOpal*inversesqrt(max(.00001,radius2)),r,.09*inversesqrt(radius2+.005)+rough*rough*.61);
     result+=amber*(.122*area*surfaceLight(toOpal,n,v,diffuse,f0,max(.38,rough))+.42*fresnel*lobe);
     ambient+=amber*(.009+.013*area);
   }
   vec3 bedside=vec3(${lantern.join(',')})-P;
   float bed2=dot(bedside,bedside);
   vec3 bulb=roomLight*vec3(.76,.313,.126)/(.21+bed2);
   float nlBed=dot(n,bedside);
   float lanternVis=1.;
   if(IS_FLOOR && abs(P.y)<.001){
     lanternVis=.04+.96*${shadowMap.floor};
   }else if(IS_WALL && abs(P.z-3.)<.001 && P.x<2.36){
     lanternVis=.04+.96*${shadowMap.wall};
   }else if(bed2<13. && (nlBed>.0 || bed2<4.)){
     int lf=lanternFace(-bedside);
     lanternVis=nlBed*roomLight>.029*(.21+bed2)*sqrt(bed2)?fixtureShadow(P+N0*.013,lf,1.24):fixtureShadow1(P+N0*.013,lf);
   }
   ambient+=bulb*(.038+.041*lanternVis);
   if(nlBed>0. && bed2>10. && !IS_STEEL && !cloth && rough>.39){
     // The distant emitter subtends under four degrees. Use the compact
     // GGX lobe with a lower bound on its angular width.
     result+=bulb*lanternVis*surfaceLight(bedside,n,v,diffuse,f0,max(.21,rough));
   }
   else if(nlBed>0.)result+=bulb*lanternVis*areaBRDF(finish,bedside,spherePoint(bedside,r,.215),n,v,diffuse,f0,.215);
   ${fibreLight}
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
   if(IS_BOARD)ambient+=vec3(.147,.094,.051)*roomLight;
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
   if((IS_ENAMEL||IS_STEEL||IS_WATER) && P.x< -2.91 && P.y<1.743 && r.y>.025){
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
 result*=.58+.42*ao;
 vec3 indirect=diffuse*ambient*multiBounce(ao,min(albedo,vec3(1.)));
 result+=indirect;
 if(projector.x>.0001){
   vec3 beam=projectionOrigin-P;
   if(dot(beam,n)>.0){
     vec3 light=projectorLight(P,n);
     result+=light*surfaceLight(beam,n,v,diffuse,f0,max(.298,rough))*(.74+.26*ao);
   }
 }

 // Store a receiver weight with the encoded colour. Strong direct
 // illumination still casts a short contact shadow, while occlusion
 // primarily affects the indirect component. Emission bypasses it.
 receiverWeight=.23+.77*dot(indirect,vec3(1.))/max(.0001,dot(result,vec3(1.)));

 // Broad skin lobes gather a softer highlight than the lacquered sill.
 fresnel*=specAO*(IS_SKIN?.47+.41*keratin:1.);
 if(roomLight>.001 && P.z<-.24)result+=bayFixtures(n,v,r,diffuse,fresnel,rough,ao);
 // The long cold source over the platform traces the edges of curved
 // metal and leather. Use a segment reflection instead of a point.
 if(P.z<.1 && r.z<-.01 && !plaster){
   vec3 strip=vec3(clamp(P.x-r.x*(P.z+13.)/r.z,-12.,16.),1.36,-12.95)-P;
   float pLit=glint(normalize(strip),r,.037+.31*rough*rough);
   result+=vec3(.46,.79,.92)*pLit*fresnel*(1.-rough)*(.25+.75*ao)*power.x*(1.-.86*slats)*2.42;
 }
 if(IS_LEAF){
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

 if(fx==${Fx.Carafe} && IS_WATER){
   float lip=1.-smoothstep(.0,.034,abs(restP.y-1.11));
   float rim=square(1.-nv);
   float transmitted=square(sat(dot(v,normalize(P-vec3(-3.71,1.726,.785)))));
   result+=vec3(.53,.102,.008)*roomLight*(.013+rim*rim+.42*lip*rim)*(.26+.74*transmitted);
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

 if(!plaster && !cloth && (rough<.8||IS_STEEL||IS_ENAMEL||IS_WATER)){
   float gloss=square(1.-.76*rough);
   bool curved=IS_STEEL||IS_ENAMEL||IS_WATER||IS_LEATHER||upright;
   vec3 coat;
   if(curved){
     // The cube resolves discrete fixtures. A rough lobe also collects
     // diffuse return from beyond the eight-texel prefilter footprint.
     vec3 env=roomRadiance(P,r,rough);
     float up=smoothstep(-.16,.22,r.y);
     coat=env*(1.12+.39*ao)+mix(vec3(.051,.063,.078)*yard,
             vec3(.141,.081,.043)*roomLight,up);
     if(paneLight>.002)coat+=window*paneLight*frame*(1.-.84*slats)*(upright?.41:1.12);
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

 float paneReflection=IS_WATER&&fx==4?.29:1.;
 ${spillReflection}
 result+=paneReflection*fresnel*window*(.088+paneLight*(.16+1.84*frame))*(1.-rough*.89)*ao*(.19+field.g);

 if(woodCoat){
   // A narrow longitudinal lobe and a broad cross-grain one. The fibre
   // direction slopes under the varnish with the coarse growth rings.
   vec3 fibre=tangent+n*(.47*(sampleMap.b-.5)+.19*slope.y);
   vec3 lampRay=normalize((IS_FLOOR?opal:lamp)-P);
   float band=dot(v+lampRay,fibre);
   float comb=1./(1.+square(band*(8.4-4.1*rough)));
   float gain=(IS_FLOOR?roomLight:lampPower)*sat(dot(n,lampRay));
   result+=sqrt(diffuse)*vec3(.143,.079,.034)*comb*comb*gain*specAO*(.34+sampleMap.a);
 }
 if(IS_ENAMEL && deskPos.y>.017 && deskPos.y<.042 && off<1.){
   vec2 bezel=abs(vec2(deskPos.x,P.y-1.165))-vec2(.3325,.216);
   float d=max(bezel.x,bezel.y);
   float hem=smoothstep(-.003,.002,d)*(1.-smoothstep(.003,.013,d));
   result+=crtMean()*(1.-off)*vec3(1.34,.622,.284)*hem*(.24+.76*nv);
 }
 if(IS_WOOD && deskReflection && abs(P.y-.8)<.004 && N0.y>.97 && abs(deskPos.y)<.51 && abs(deskPos.x-.12)<1.29){
   vec3 image=planar(lacquer,bump,rough,nv,2,result);
   float reflectance=.04+.96*fifth(1.-nv);
   // Two interfaces in the finish. Transfer the reflected fraction
   // from the base so grazing reflections cannot add a second exposure.
   float fraction=specAO*(1.-square(1.-reflectance))*(1.-rough*.73);
   result=mix(result,image,fraction);
 }
 if(IS_FLOOR && floorReflection && P.y<.024){
   vec3 reflected=planar(varnish,bump,rough,nv,1,result);
   float reflectance=.04+.96*fifth(1.-nv);
   float fraction=specAO*mix(reflectance,1.-square(1.-reflectance),.34)*(1.-rough*.82);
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

 if(IS_SKIN){
   // Transmission is strongest in the thin pulp opposite the key.
   // Attenuate the cold sky reflection at grazing angles on porous skin.
   float edge=square(1.-nv);
   float incident=dot(N0,vec3(.3025,.5775,-.7609));
   float back=sat(.56-incident);
   float pulp=uv.x>.5?smoothstep(.004,.39,C.b):0.;
   float bend=max(.0,skinBend);
   float rim=(.12+.31*back+.43*edge)*(.52+.48*pulp);
   // A fingertip wraps the key over a smaller radius than the broad
   // back of the hand. Red travels farther around the terminator.
   float width=.23+.37*bend;
   float wrap=1.-smoothstep(.0,width,abs(incident));
   rim+=bend*(.18+.46*wrap+.43*edge)*(1.-.77*keratin);
   result*=1.-vec3(.228,.317,.396)*edge;
   result*=1.+.129*min(.0,skinBend);
   result+=diffuse*vec3(.36,.138,.074)*rim*(.29+sky*yard+.44*energy)*ao;
   if(fx==${Fx.WindowHand}){
     float pulse=smoothstep(.004,.034,P.z+3.012);
     float flesh=mix(.47,1.,smoothstep(.041,.125,p.y));
     result*=mix(vec3(.693,.617,.587),vec3(.85,.82,.79),edge);
     result+=diffuse*vec3(.28,.089,.037)*edge*flesh*(1.-.24*pulse)*sky*power.x;
     if(catReach.z>.0){
       float fur=1.-smoothstep(.003,.018,length(P-catOffer.xyz));
       result*=1.-catReach.z*fur*vec3(.46,.51,.55);
     }
   }
   if(fx==16)result*=.68+.32*smoothstep(.041,.094,length(p.xz));
 }
 if(IS_PRINT&&fx==${Fx.InstantPrint}){
   // The thumb and the paper share a frame of reference while the
   // positive develops. Local contact stays attached during the lift.
   vec2 offset=restP.xy-vec2(-.044,-.039+${thumbSlide});
   vec2 pad=mat2(.93,-.37,.37,.93)*offset*vec2(67.,83.);
   float shade=1.-smoothstep(.51,1.62,length(pad));
   result*=1.-vec3(.49,.54,.56)*shade*smoothstep(.85,1.,rollers.x);
 }
 if(paneLight>.001 && (IS_WOOD||IS_STEEL||IS_ENAMEL||IS_FLOOR)){
   // Bands of gold slip across the varnish with passing carriage windows.
   float railX=P.x+r.x*(P.z+6.46)/max(.08,-r.z)-train;
   float band=1.-smoothstep(.17,.61,abs(pane.y-1.11));
   float car=(1.-smoothstep(4.6,7.8,abs(railX)))*(.61+.39*cos(railX*4.73));
   result+=vec3(1.,.62,.24)*power.x*car*band*paneLight*fresnel*frame*ao*.63;
 }
 if(IS_WOOD && P.z< -2.62 && P.y>.556 && P.y<.58 && n.y>.55){
   // The lacquered window return catches the changing departure board.
   vec3 led=vec3(1.84,2.112,-12.94)-P;
   float flash=glint(normalize(led),r,.133);
   vec3 ink=mix(vec3(1.,.318,.032),vec3(.14,.83,.94),fixedSign);
   result+=ink*fresnel*flash*power.x*(1.14+6.84*sampleMap.b)*(1.-slats);
   float grazing=glint(vec3(0.,.04037,-.99918),r,.29);
   result+=vec3(.079,.213,.276)*power.x*grazing*sampleMap.b*(1.-slats);
   ${kind === M.Wood ? `
   if(sillGloss && N0.y>.97 && abs(P.y-.57)<.0026){
     // Virtual camera below the sill. The reflection has the same
     // perspective as the eye at the board and a transparent surround.
     // Unpremultiply after filtering so pale toes never acquire a halo.
     vec2 st=gl_FragCoord.xy/view-.5*sampleOffset;
     vec2 warp=vec2(dot(bump,rightV),dot(bump,upV));
     st+=clamp(warp,vec2(-.18),vec2(.18))*vec2(.019,.046);
     float blur=clamp(.65+3.46*rough+1.6*nv,.9,4.);
     vec4 layer=textureLod(lacquer,st,blur);
     vec3 col=layer.rgb/max(.016,layer.a);
     vec3 y=col*col;
     vec3 light=y*(1.28-.49*y)/(1.31-1.27*y);
     float reflectance=.04+.96*fifth(1.-nv);
     float fraction=specAO*(1.-square(1.-reflectance))*(1.-rough*.72);
     result=mix(result,light,fraction*layer.a);
   }` : ''}
 }
 // Grazing light wraps around the enamel radiator fins. Above the
 // valve the steel unions catch the underside of the warm sill.
 if((IS_ENAMEL || IS_STEEL) && P.x<-.28 && P.y<.56 && P.z< -2.52){
   float edge=smoothstep(.04,.44,n.y)*(.24+.76*ao);
   float clear=1.-.94*slats;
   result+=edge*clear*power.x*vec3(.049,.108,.13);
   if(roomLight>.001){
     result+=roomLight*vec3(.173,.095,.044)*edge*glint(vec3(0.,1.,0.),r,.61);
     result+=roomLight*vec3(.069,.031,.011)*ao*max(.0,n.x);
   }
 }
 if(fx==30)result+=vec3(.21,.081,.017)*lampPower;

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

 return result;
}
`;
}

export const lighting = makeLighting(false);

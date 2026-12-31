import { catBed, catCentre as centre, catHead, collar } from './catMotion';
import { petPad } from './catTouch';
import { eyelidVertex } from './catEye';
import { faceCoat, faceLight } from './catLeather';
import { pinnaCoat, pinnaLight } from './catPinna';
import { whiskerContact, whiskerOpaque, whiskerSpring } from './catWhisker';
import { oralLight, poseJaw } from './catJawShader';
import { combWashedFur, washedHighlight } from './catWet';
import { bodyCoat, faceGrain } from './catCoat';
import { reachPaw } from './catPaw';
import { joint, tailSections } from './catRig';
import { Fx } from './mesh';
import { add } from './space';
import { cornea, lidCoat, waterline } from './catGlass';

const bed = `vec3(${catBed.join(',')})`;
const skull = `vec3(${add(catBed, catHead).join(',')})`;

// The torso and the base of the tail are part of the contact bake.
// Move the narrow shadows under the forelegs as each paw takes weight.
export const sillShadow = `
float legContact(vec2 at, vec2 a, vec2 b, float weight, float lift){
 vec2 axis=b-a;
 float s=sat(dot(at-a,axis)/dot(axis,axis));
 float h=lift*mix(.037,.129,s)+.007*max(0.,-weight)*s;
 float d=length(at-a-axis*s);
 float radius=.019+.003*weight+.002*cos(6.283185*s);
 float core=1.-smoothstep(radius-.012,radius+.005+.62*h,d);
 float soft=1.-smoothstep(.013,.052+.7*h,d);
 return .62*core/(1.+127.*h)+.305*soft/(1.+52.*h);
}
float catShadeOnSill(vec3 p){
 vec2 at=p.xz-${bed}.xz;
 if(abs(at.x)>.33||abs(at.y)>.19)return 0.;
 vec3 chin=${centre}-p;
 chin.x-=catTurn.y*.047;
 chin.z+=catTurn.x*.047;
 float jaw=length(chin.xz*vec2(.95,1.14));
 float height=max(.0,chin.y-.072);
 float blur=.076+height*.48;
 float shade=.74*(1.-smoothstep(.028,blur,jaw))/(1.+73.*height);
 float under=length((at-vec2(-.037,-.009))*vec2(.46,1.));
 float chest=length((at-vec2(.091,.018))*vec2(.91,1.));
 vec2 farShift=catPose.y*vec2(.007,-.004)+.0077*catMuscle.y;
 vec2 toes=vec2(.149+.0108*catMuscle.x,.068)+catReach.x*vec2(-.063,.073);
 float nearPaw=legContact(at,vec2(.060,.058),toes,catMuscle.x,catReach.x);
 float farPaw=legContact(at,vec2(.145,-.015)+.42*farShift,vec2(.184,.034)+farShift,catMuscle.y,.0);
 shade=max(shade,max(nearPaw,farPaw));
 return max(shade,max(.64*(1.-smoothstep(.051,.119,under)),
                       (.68-.32*catPose.y)*(1.-smoothstep(.02,.107,chest))));
}
`;

// The Z prepass, shadow maps and mirror cameras share the same skinning.
// Derive weights in bind space. The lumbar spine remains supported by the
// sill while the scapula rotates about the ribs and the neck straightens.
export function poseCat(depthOnly: boolean) {
  return `
    vec3 p=P-${bed};
    float lift=catPose.y;
    if(fx==${Fx.CatBody}||fx==${Fx.CatPaw}){
      bool limb=fx==${Fx.CatPaw};
      float back=limb?0.:smoothstep(.016,.14,p.y)*(1.-smoothstep(.0,.121,p.x));
      // The diaphragm expands the ribs sideways. The hips and the fur
      // flattened against the sill stay nearly still.
      float ribs=back*smoothstep(-.216,-.081,p.x);
      vec3 rib=p+catPose.x*vec3(.0012*ribs,.0013*back+.0034*ribs,.031*ribs*(p.z+.013));
      vec3 hub=vec3(${collar.join(',')});
      mat2 scapula=mat2(catRig.zw,-catRig.w,catRig.z);
      vec3 shoulder=rib-hub;
      shoulder.xy=scapula*shoulder.xy;
      shoulder+=hub;
      float w=smoothstep(-.101,.092,p.x)*smoothstep(.024,.125,p.y);
      if(limb)w*=.56;
      vec3 posed=mix(rib,shoulder,w);
      ${depthOnly ? '' : 'N.xy=mix(N.xy,scapula*N.xy,w);'}
      if(!limb){
        float neck=smoothstep(.018,.151,p.x)*smoothstep(.03,.124,p.y);
        vec3 cervical=P-${skull};
        float a=.22*catTurn.y*lift;
        mat2 turnNeck=mat2(1.-.5*a*a,a,-a,1.-.5*a*a);
        cervical.xz=turnNeck*cervical.xz;
        posed=mix(posed,cervical+${centre}-${bed},neck);
        // Keep the skin taut along the newly exposed throat.
        float stretch=smoothstep(.0,.09,p.x)*lift;
        posed.x+=.013*stretch*smoothstep(.02,.074,p.y)*(1.-smoothstep(.073,.151,p.y));
        // The nape slides under the atlas as the nose swings over the
        // near shoulder. Keep the exposed cheek clear of the inner fold.
        float lean=max(.0,catTurn.y)*stretch*smoothstep(.058,.126,p.y);
        posed.xz+=vec2(.021,-.054)*lean;
        // The resting head presses into the near side of the ruff.
        // Give that cheek room to overlap rather than clipping the jaw.
        float hollow=smoothstep(.036,.103,p.x)*smoothstep(.027,.073,p.y);
        posed.z-=.025*hollow*smoothstep(.008,.051,p.z)*(1.-lift);
        float rise=smoothstep(.008,.078,p.x)*(1.-smoothstep(.092,.149,p.x));
        posed.y+=.008*max(.0,-catTurn.y)*lift*rise*smoothstep(.082,.122,p.y);
        float leanPaw=catMuscle.x-catMuscle.y;
        // The two scapulae glide in opposite directions beneath the
        // coat. Keep the lumbar spine, elbows and throat planted.
        float blade=smoothstep(-.078,.033,p.x)*(1.-smoothstep(.057,.131,p.x))*smoothstep(.045,.126,p.y);
        float bank=blade*min(1.,2.86*catRig.w);
        float flank=2.*smoothstep(-.044,.031,p.z)-1.;
        float reach=flank*(catTurn.y*bank+.54*leanPaw*blade);
        posed.xy+=vec2(-.013*reach,.0065*bank-.007*reach);
        float advance=catReach.x*blade*smoothstep(-.011,.037,p.z);
        posed+=advance*vec3(-.006,.005,.009);
        // Stretch the bib as the chin lifts. The chest stays between
        // the planted elbows, with a slight cleft over the sternum.
        float bib=lift*smoothstep(.078,.158,p.x)*(1.-smoothstep(.045,.127,p.y));
        float part=1.-smoothstep(.002,.021,abs(p.z+.009-.18*(p.y-.093)));
        posed.x-=(.013+.004*part)*bib;
        posed.y-=.007*bib*smoothstep(.013,.072,p.y);
        posed.z+=.0032*leanPaw*w+.0115*bank*catTurn.y;
        posed.x+=.0019*catMuscle.z*stretch;
        posed.y-=.0016*abs(leanPaw)*w;
        ${depthOnly ? '' : `
        N.xz=mix(N.xz,turnNeck*N.xz,neck);
        N.y*=1.-stretch*.39;
        N.x-=N.y*lift*1.1*(1.-neck)*w;
        `}
      }else{
        // Spread the fur and compress the paw a little under the jaw.
        float load=(1.-lift)*smoothstep(.001,.036,p.y)*(1.-smoothstep(.063,.093,p.y));
        posed.y-=.0038*load;
        posed.x+=.0031*load*smoothstep(.38,.76,uv.y);
        bool nearFoot=color.r>.75;
        float pressure=nearFoot?catMuscle.x:catMuscle.y;
        float plant=max(.0,pressure), flex=max(.0,-pressure);
        float wrist=smoothstep(.17,.61,uv.y);
        float toes=smoothstep(.54,.82,uv.y);
        vec2 axis=nearFoot?vec2(.996,.09):vec2(.707,.707);
        float spread=.0032*plant*toes*sin(6.283185*(uv.x-.5));
        posed.xz+=.0108*pressure*wrist*axis+spread*vec2(-axis.y,axis.x);
        posed.y+=wrist*(.008*flex*(1.-.53*toes)-.0047*plant*smoothstep(.001,.032,p.y));
        if(!nearFoot){
          float support=lift*wrist;
          posed.xz+=vec2(.007,-.004)*support;
          posed.y-=.0038*support*smoothstep(.001,.026,p.y);
          // The other paw leaving the sill transfers weight onto this
          // foot. Let the digits spread while keeping the sole planted.
          float push=catReach.x*wrist;
          float splay=.0024*toes*push*sin(6.283185*(uv.x-.5));
          posed.xz+=splay*vec2(-.707,.707);
          posed.y-=.0026*push*smoothstep(.0008,.022,p.y);
        }
        ${reachPaw(depthOnly)}
      }
      P=posed+${bed};
    }else if(fx==${Fx.CatTail}){
      float base=smoothstep(.53,.67,uv.y);
      float tip=smoothstep(.64,.82,uv.y);
      float spring=catPose.w;
      float a=tip*(.423*catPinna.w-.069*lift);
      float j=base*(.061*lift+.157*spring);
      mat2 curl=mat2(cos(a),sin(a),-sin(a),cos(a));
      mat2 swing=mat2(cos(j),sin(j),-sin(j),cos(j));
      vec2 end=vec2(${joint(tailSections[10]).slice(0, 2).join(',')});
      vec2 hinge=vec2(${joint(tailSections[8]).slice(0, 2).join(',')});
      p.xy=end+curl*(p.xy-end);
      p.xy=hinge+swing*(p.xy-hinge);
      p.z+=base*(.008*lift+.007*spring)-tip*.009*catPinna.w+.003*base*(1.-tip);
      // Roll the loose loop along the edge out from under the elbow.
      // The tip is free to flick independently below the board.
      float nudge=smoothstep(.0,.389,catReach.x)*smoothstep(.381,.496,uv.y)*(1.-smoothstep(.558,.69,uv.y));
      p.xz+=nudge*(1.256+.837*catWash.w)*vec2(-.005,.0032);
      P=${bed}+p;
      ${depthOnly ? '' : 'N.xy=swing*curl*N.xy;'}
    }else{
      P-=${skull};
      float side=sign(P.x);
      ${poseJaw(depthOnly)}
      if(fx==${Fx.CatEye}&&color.r>.2){
        ${eyelidVertex(depthOnly)}
      }
      if(fx==${Fx.CatHead}||(fx==${Fx.CatEye}&&color.r>.2&&uv.y>.54)){
        // Continue the cheek's deformation over the eyelid. Ramp it out
        // short of the waterline so the globe stays rigid at contact.
        float weight=fx==${Fx.CatHead}?1.:smoothstep(.54,.97,uv.y);
        float scruff=lift*smoothstep(.011,.063,-P.z);
        float throat=1.-smoothstep(-.027,.023,P.y);
        P.z-=scruff*(.005+.008*throat);
        P.y-=scruff*throat*.0104;
        P.y-=.0012*catMuscle.z*throat*(1.-smoothstep(.018,.048,P.z))*weight;
        if(catOffer.w>.0&&color.b<.98&&color.g>.91){
          vec3 brush=vec3(-.046,.021,.024);
          vec3 run=vec3(.011,.012,-.002);
          vec3 stroke=brush+run*clamp(dot(P-brush,run)/dot(run,run),.0,1.);
          float wake=(1.-smoothstep(.004,.024,length(P-stroke)))*catOffer.w;
          P+=vec3(.0016,-.0012,-.0009)*wake*weight;
        }
        if(catTouch.y>0.){
          float push=catTouch.y*(1.-smoothstep(.003,.024,length(P-${petPad})));
          P+=vec3(.0026,-.0029,-.0023)*push*weight;
        }
        ${depthOnly ? '' : 'N.y+=.18*scruff*throat;'}
      }else if(fx==${Fx.CatEar}){
        ${depthOnly ? '' : `
        if(color.g>.92){
          vec3 temple=P+vec3(0.,.019,.011);
          float blend=1.-smoothstep(.069,.081,length(temple));
          N=mix(N,normalize(temple),blend);
        }`}
        // Turn about the canal first, then fold the upper helix away
        // from contact. Left and right ears move independently.
        float root=smoothstep(.009,.058,P.y);
        float steer=(side<0.?catAim.x:catAim.y)*root;
        float a=-side*steer;
        mat2 swivel=mat2(cos(a),sin(a),-sin(a),cos(a));
        vec2 earBase=vec2(side*.042,.004);
        P.xz=earBase+swivel*(P.xz-earBase);
        float bank=-side*root*((side<0.?catPinna.x:catPinna.y)+.11*steer-.077*lift);
        mat2 fold=mat2(cos(bank),sin(bank),-sin(bank),cos(bank));
        vec2 base=vec2(earBase.x,.013);
        P.xy=base+fold*(P.xy-base);
        P.z+=root*(.004*lift-.009*steer);
        if(side<0.) P.z-=root*(.011*catTouch.y+.012*catPoise.w*catReach.z);
        ${depthOnly ? '' : 'N.xz=swivel*N.xz;N.xy=fold*N.xy;'}
      }else if(fx==${Fx.CatFace}&&color.g<.91){
        // The small lateral slit and its lining widen together. Keep
        // the perimeter fixed where the leather meets the short coat.
        float draw=color.r>.5?smoothstep(.706,.978,catPinna.z)*(1.-catReach.w):.0;
        float rim=1.-smoothstep(.002,.005,length(vec2(abs(P.x)-.0052,P.y+.029)));
        P.y+=.16*draw*rim*(P.y+.029);
        P.x+=.00032*side*draw*rim;
      }else if(fx==${Fx.CatFace}){
        // The lower fan rests against the board. The cheek nearest the
        // glass folds its whiskers forward as the cat follows the train.
        float tip=uv.y*uv.y;
        float fold=max(.0,-side*catTurn.y)*tip;
        float flex=catMuscle.z*(.42+.58*color.b);
        float fan=tip*catPinna.z;
        P.x-=side*(.011*fold+.008*fan);
        float soft=(1.-lift)*smoothstep(.043,.072,-P.y);
        P.y+=tip*(.0052+.003*catPose.x+.005*lift+.017*soft-.003*catPose.w+.003*flex);
        P.z+=tip*(.017*lift+.023*soft+.004*catPose.w+.005*flex)+.004*fold+.019*fan;
        if(side<0.){
          float sweep=tip*catPoise.w*catReach.x;
          P.y-=.009*tip*catTouch.y+.017*sweep;
          P.z-=.023*sweep;
        }
        ${whiskerSpring}
      }
      mat2 roll=mat2(catRig.xy,-catRig.y,catRig.x);
      mat2 pitch=mat2(catTurn.zw,-catTurn.w,catTurn.z);
      mat2 yaw=mat2(catTurn.xy,-catTurn.y,catTurn.x);
      P.xy=roll*P.xy;
      P.yz=pitch*P.yz;
      P.xz=yaw*P.xz;
      ${depthOnly ? '' : 'N.xy=roll*N.xy; N.yz=pitch*N.yz; N.xz=yaw*N.xz;'}
      P+=${centre};
      ${whiskerContact}
      ${whiskerOpaque}
    }`;
}

// Flow in the bind pose prevents groom motion over the skin. A longitudinal
// chart follows each limb and the tail. On the trunk a second coordinate
// tracks the distance down the flank, bending over the haunches.
export const catShading = (forReflection: boolean) => `
vec3 catForward(vec3 h){
 h.xy=mat2(catRig.xy,-catRig.y,catRig.x)*h.xy;
 h.yz=mat2(catTurn.zw,-catTurn.w,catTurn.z)*h.yz;
 h.xz=mat2(catTurn.xy,-catTurn.y,catTurn.x)*h.xz;
 return h;
}
${cornea(forReflection)}
${faceGrain}
vec3 coat(vec3 rest,vec3 p,out vec2 flow,out vec3 comb,out float density,inout vec3 n,out float padSkin){
 padSkin=.0;
 vec3 ginger=vec3(.883,.593,.349);
 vec3 milk=vec3(.979,.913,.827);
 float side=abs(uv.x-.5);
 float h=uv.y;
 density=1.;
 ${bodyCoat}
 if(fx==${Fx.CatEar}){
   ${pinnaCoat}
 }
 if(fx==${Fx.CatFace}){
   if(C.r<.5){
     density=.0;
     flow=uv;
     comb=catForward(vec3(.0,-.27,.91));
     return vec3(.52,.177,.175);
   }
   ${faceCoat}
 }
 // Narrow, radiating facial hairs and a longer fringe below the cheek.
 float rostral=smoothstep(.005,.031,rest.z);
 flow=rostral>.5?faceFlow(rest):vec2(uv.x*2.66+rest.y*2.1,-rest.y*7.23);
 vec3 fringe=vec3(rest.x*24.,-.88,-.61);
 vec3 fan=vec3(rest.x*38.,.89+rest.y*46.,-.57);
 comb=catForward(mix(fringe,fan,rostral));
 vec2 faceUV=vec2(361.,365.)+rest.xy*vec2(4496.,-4661.);
 float dx=abs(rest.x);
 if(fx==${Fx.CatEye}){
   ${lidCoat}
 }
 float faceWeight=smoothstep(-.011,.022,rest.z)*(1.-smoothstep(.043,.055,rest.y));
 vec3 plate=texture(tabby,faceUV/vec2(1408.,704.),-.55).rgb;
 vec3 nape=texture(tabby,vec2(.774+rest.x*2.81,.42-rest.y*3.59),.93).rgb;
 vec3 sideCoat=mix(ginger,nape,.54);
 float jaw=(1.-smoothstep(-.053,-.022,rest.y))*smoothstep(-.023,.05,rest.z);
 sideCoat=mix(sideCoat,milk,jaw);
 density=1.-.44*faceWeight;
 vec3 tint=cheekPigment(rest,mix(sideCoat,plate,faceWeight));
 float lip=abs(rest.y+.040+.00388*exp(-square((dx-.011)*105.)));
 float crease=(1.-smoothstep(.00022,.00154,lip))*(1.-smoothstep(.013,.026,dx));
 float cleft=(1.-smoothstep(.00025,.00109,dx))*(1.-smoothstep(.003,.005,abs(rest.y+.038)));
 tint*=1.-faceWeight*max(.31*crease,.31*cleft);
 return C.g<.96?mix(tint,milk,.39):tint;
}
`;

export const shadeCat = (forReflection: boolean) => `
   // The coat's normals belong to the underlying hide, including the
   // guard hairs. Reversing them at a grazing angle creates a bright
   // crescent on the far shoulder when the cat turns towards the lens.
   if(fx<=${Fx.CatEye})n=normalize(N);
   vec3 p=restP-${bed};
   vec3 rest=restP-${skull};
   vec2 flow;
   vec3 comb;
   float density,padSkin;
   vec3 tint=coat(rest,p,flow,comb,density,n,padSkin);
   if(fx==${Fx.CatHead}&&catOffer.w>.0){
     vec3 start=vec3(-.046,.021,.024),run=vec3(.011,.012,-.002);
     float along=sat(dot(rest-start,run)/dot(run,run));
     vec3 delta=rest-start-along*run;
     float wake=(1.-smoothstep(.005,.026,length(delta)))*catOffer.w;
     float part=clamp((delta.x-delta.y)*93.,-1.,1.);
     flow+=vec2(.031*part,.025+.016*along)*wake;
     comb=mix(comb,catForward(vec3(part+.17,.86-part,-.47)),wake*.81);
     tint*=1.+(.136*part-.091)*wake;
   }
   ${combWashedFur}
   vec3 toward=${centre}-P;
   // The short neck and the scruff share a coat. The crest folds under
   // the jaw when the animal looks back over its shoulder, so the two
   // sets of underlying normals converge towards that common contour.
   float scruff=.0;
   if(fx==${Fx.CatHead}||fx==${Fx.CatBody}||fx==${Fx.CatEar}){
     vec3 axis=${centre}-${bed}-vec3(.068,.079,-.004);
     vec3 radial=axis*sat(dot(toward,axis)/dot(axis,axis))-toward;
     float exposed=1.-smoothstep(.062,.092,length(radial));
     float skin=fx==${Fx.CatBody}?smoothstep(.034,.091,p.x)*smoothstep(.041,.094,p.y):
       (1.-smoothstep(.001,.043,rest.z))*(1.-smoothstep(.012,.044,rest.y));
     scruff=exposed*skin*(1.-smoothstep(-.003,.042,-toward.x));
     n=normalize(mix(n,normalize(radial+.0001),.68*scruff));
     tint=mix(tint,vec3(.721,.462,.267),.57*scruff);
   }
   vec3 seat=P-${bed};
   if(fx==${Fx.CatHead}||fx==${Fx.CatBody}){
     // A shared contour in the compressed fur. The jaw slides away
     // as the cat wakes, exposing a darker layer of undercoat.
     vec3 seam=seat-vec3(.083,.092,.047);
     float cheek=(1.-catPose.y)*smoothstep(.004,.042,seat.z)*
       (1.-smoothstep(.51,1.31,length(seam.xy*vec2(34.,19.))));
     scruff=max(scruff,cheek);
     vec3 contour=normalize(vec3(.073,-.18,.86)+seam*vec3(3.,16.,3.));
     n=normalize(mix(n,contour,.82*cheek));
     tint=mix(tint,vec3(.704,.434,.25),.57*cheek);
     comb=mix(comb,vec3(-.69,-1.,-.39),.72*cheek);
   }
   float elbow=0.;
   if(fx==${Fx.CatBody}||fx==${Fx.CatPaw}){
     // A shared patch spans the insertion of the upper arm. Its rest
     // coordinates keep the coat fixed through weight transfer. Release
     // the distal end only when the paw swings free of the shoulder.
     vec3 join=seat-vec3(.037,.053,.065);
     float reach=catReach.x*smoothstep(.062,.111,seat.z);
     elbow=(1.-smoothstep(.69,1.23,length(join.xy*vec2(16.1,18.3))))*
       smoothstep(.024,.047,seat.z)*(1.-reach);
     float sweep=join.x+.41*join.y;
     vec3 bend=vec3(-.14,-.14,.91)+join*vec3(6.,13.,1.);
     bend.x+=.26*smoothstep(.019,.046,sweep);
     n=normalize(mix(n,normalize(bend),elbow));
     float saddle=cos(113.*p.z-59.*p.x+84.*p.y);
     float phase=152.*(p.x-.43*p.y)-.66*sin(117.*p.z)+.24*saddle;
     float bracelet=smoothstep(.02,1.02,cos(phase)+.19*saddle);
     vec3 tawny=mix(vec3(.919,.654,.418),vec3(.798,.474,.261),bracelet);
     tint=mix(tint,tawny,elbow);
     comb=mix(comb,vec3(.56,-.88,.18),elbow);
   }
   if(fx<=${Fx.CatHead}&&C.b<.98)tint*=.89+.31*C.b;
   float fibre=.0;
   vec3 tangent=normalize(comb-n*dot(n,comb)+.0001);
   ${forReflection ? '' : `
   if(density>.0){
     vec3 groomed=texture(groom,flow,-.72).rgb;
     if(elbow>.0){
       vec2 sharedCoat=vec2(p.x+.53*p.y+.004*sin(p.x*45.+p.y*41.),.53*p.x-p.y)*6.81;
       groomed=mix(groomed,texture(groom,sharedCoat,-.72).rgb,elbow);
     }
     fibre=clamp((groomed.g-.54)*1.91,-.5,.58)*density;
     tint*=1.+fibre*.88;
     // Perturb the normal across the strands with a differential of
     // the same groom that drives pigment. No second normal-map asset.
     float slope=textureOffset(groom,flow,ivec2(2,0),-.72).g-groomed.g;
     n=normalize(n+density*slope*.64*cross(n,tangent));
   }
   `}
   float nv=sat(dot(n,v));
   float rim=square(1.-nv);
   vec3 key=normalize(opal-P);
   vec3 rail=vec3(.354,.427,-.832);
   float railFacing=sat(dot(n,rail));
   float sky=(.09+.91*(1.-slats))*(yard+.64*dawn+1.6*storm.x+storm.y);
   vec3 room=lightingCoord(P+n*.051);
   vec2 field=texture(lightField,room).rg;
   vec3 ambient=vec3(.011,.016,.028)+yard*vec3(.037,.062,.083);
   ambient+=bakedIndirect(room,n)*(.39+.61*field.r);
   ambient+=vec3(.155,.099,.063)*roomLight*(.23+.46*sat(n.y)+.54*sat(-n.y));
   ambient+=windowTint.rgb*(.17+.38*field.g)*(.29+.94*railFacing)*(.21+.79*(1.-slats));
   // Soft interception of the nearby opal source by the posed muzzle.
   float opalVis=1.;
   float contact=.29+.71*smoothstep(.57,.612,P.y);
   if(fx<=${Fx.CatPaw}){
      float z=dot(toward,key);
      opalVis=1.-.88*smoothstep(.0,.064,z)*(1.-smoothstep(.035,.076+.14*z,length(toward-key*z)));
      contact*=.33+.67*smoothstep(.062,.116,length(toward));
      if(fx==${Fx.CatTail})contact=mix(contact,1.,smoothstep(.52,.67,uv.y));
      if(fx==${Fx.CatPaw}){
        float cuff=1.-smoothstep(.32,.54,uv.y);
        contact*=1.-cuff*(.31+.14*sat(-n.y));
      }
   }else if(fx==${Fx.CatHead}){
      contact*=.44+.56*smoothstep(.598,.647,P.y);
      float jaw=sat(-n.y)*smoothstep(.03,.055,-rest.y)*(1.-smoothstep(.014,.064,rest.z));
      contact*=1.-.38*jaw;
   }
   contact=mix(contact,.77,scruff);
   if(fx==${Fx.CatBody}){
      vec3 chin=toward+catForward(vec3(0.,-.046,.036));
      float throat=sat(-dot(normalize(chin+.0001),-n)+.28);
      contact*=1.-.52*throat*(1.-smoothstep(.022,.095,length(chin)));
   }
   contact=mix(contact,.91*(.45+.55*smoothstep(.57,.615,P.y)),elbow);
   if(catPoise.w>.0&&fx>=${Fx.CatHead}){
      // Paw on the brow. The distal pad occludes the face as it moves.
      vec3 pad=catOffer.xyz-P;
      float shade=1.-smoothstep(.018,.056,length(pad));
      contact*=1.-.62*catPoise.w*shade;
      opalVis*=1.-.48*catPoise.w*shade;
   }
   if(catTouch.w>.6){
     vec3 finger=P-mix(${centre}+catForward(${petPad}),catOffer.xyz,catReach.w);
     float occlusion=1.-smoothstep(.006,.041,length(finger));
     vec3 across=finger+.063*cameraRight-vec3(0.,.029,.0);
     float palmShade=1.-smoothstep(.023,.126,length(across));
     float reachHand=smoothstep(.72,1.,catTouch.w);
     contact*=1.-reachHand*min(.72,.58*occlusion*(catTouch.y+catReach.z)+.31*palmShade);
     opalVis*=1.-reachHand*.35*palmShade;
   }
   opalVis=mix(mix(opalVis,.58,scruff),.67,elbow);
   vec3 warm=roomLight*vec3(.81,.43,.182)*opalVis;
   vec3 direct=warm*sat(.28+.73*dot(n,key));
   float open=skyShadow(P+n*.006,railFacing);
   vec3 flashLight=vec3(.69,.814,1.)*(storm.x*3.48+storm.y*.46);
   vec3 pane=windowTint.rgb+flashLight;
   ${forReflection ? '' : `
   float travel=max(.0,P.z+3.012);
   vec2 projected=P.xy+vec2(.425,.514)*travel;
   float caustics=caustic(projected,vec2(.5),travel)*paneSource.y;
   pane+=platformLight(projected,travel)*(1.+caustics*1.76);
   direct+=vec3(1.34,.634,.191)*carriageSweep(P,n);
   if(storm.x+storm.y>.001){
     // Multiple scattering in the undercoat widens the flash's shadow
     // boundary. Integrate along the fibre bed as well as over its loft;
     // leave the umbra of the body and the wet eye surface intact.
     vec3 shell=P+n*.0121;
     vec3 sweep=tangent*.013;
     float through=.5*(skyShadow(shell+sweep,0.)+skyShadow(shell-sweep,0.));
     float loft=.69*density*(1.-padSkin);
     open=mix(open,through,loft);
     float horizon=sat(.49+.33*n.y-.19*n.z+.17*railFacing);
     vec3 reflected=vec3(.387,.341,.304)*(.19+.65*sat(n.y)+.11*sat(-n.y));
     ambient+=flashLight*(.12*reflected+.113*horizon)*(.19+.81*field.g)*(1.-.91*slats);
     pane-=flashLight*.246;
   }
   `}
   open*=1.-.48*slats;
   direct+=pane*open*(.073+.95*railFacing);
   vec3 l=tint*tint*(ambient+direct)*contact;
   if(fx==${Fx.CatEye}&&C.r<.25)l=glassEye(rest,v,(ambient+direct)*contact,sky,opalVis);
   else if(fx==${Fx.CatFace}&&C.r<.5){
      ${oralLight}
   }else if(fx==${Fx.CatFace}){
      ${faceLight(forReflection)}
   }else{
      // The broad longitudinal lobe and the tight rim crossing both
      // respond to the same comb field. Lift the pale tips in backlight.
      float angle=dot(tangent,normalize(key+v))+.23*fibre;
      float sheen=1./(1.+27.*angle*angle);
      vec3 scatter=warm*(.097*sheen*sheen*sat(dot(n,key))+.153*rim);
      scatter+=pane*(.032+.32*rim)*open*(.25+.75*railFacing);
      scatter+=vec3(.068,.137,.205)*sky*rim*sat(.41+n.y*.55-n.z*.73);
      l+=scatter*contact*(.91+1.1*fibre)*(.51+.49*density);
      ${washedHighlight}
      if(padSkin>.0){
        vec3 gloss=reflect(-v,n);
        l+=padSkin*contact*(warm*.36*glint(key,gloss,.54)+pane*.089*glint(rail,gloss,.61)
             +vec3(.019,.007,.006)*roomLight*(.3+.7*rim));
      }
      if(fx==${Fx.CatEye}){
        ${waterline}
      }else if(fx==${Fx.CatEar}){
        ${pinnaLight(forReflection)}
      }
   }
   frag=vec4(curve(l),${forReflection ? 'coverage' : '.72'});return;`;

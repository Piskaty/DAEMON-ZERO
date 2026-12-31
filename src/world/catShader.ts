import { catBed, catCentre as centre, catHead, collar, orbitCos, orbitRadius, orbitSin, orbitX, orbitZ } from './catMotion';
import { petPad } from './catTouch';
import { reachPaw, sole } from './catPaw';
import { Fx } from './mesh';
import { add, lantern } from './space';

const bed = `vec3(${catBed.join(',')})`;
const skull = `vec3(${add(catBed, catHead).join(',')})`;

// The contact bake resolves the immobile pressure under the limbs. This is
// the moving near-field shadow from the jaw and chest on the same board.
export const sillShadow = `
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
 float nearPaw=length((at-vec2(.151+.011*catMuscle.x,.068))*vec2(.9,1.));
 float farPaw=length(at-vec2(.183,.034)-.0077*catMuscle.y);
 float toe=min(nearPaw+.007*max(0.,-catMuscle.x)+.094*catReach.x,farPaw+.007*max(0.,-catMuscle.y));
 shade=max(shade,.86*(1.-smoothstep(.012,.036,toe)));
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
      vec3 rib=p+catPose.x*back*vec3(0.,.0048,.0023);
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
        ${reachPaw(depthOnly)}
      }
      P=posed+${bed};
    }else if(fx==${Fx.CatTail}){
      float base=smoothstep(.49,.67,uv.y);
      float tip=smoothstep(.64,.79,uv.y);
      float spring=catPose.w;
      float a=tip*(.28*spring-.048*lift);
      float j=base*(.048*lift+.065*spring);
      mat2 curl=mat2(1.-.5*a*a,a,-a,1.-.5*a*a);
      mat2 swing=mat2(1.-.5*j*j,j,-j,1.-.5*j*j);
      vec2 end=vec2(.051,-.049);
      vec2 hinge=vec2(.027,.016);
      p.xy=end+curl*(p.xy-end);
      p.xy=hinge+swing*(p.xy-hinge);
      p.z+=base*(.008*lift+.011*spring)-tip*.019*spring+.004*base*(1.-tip);
      P=${bed}+p;
      ${depthOnly ? '' : 'N.xy=swing*curl*N.xy;'}
    }else{
      P-=${skull};
      float side=sign(P.x);
      if(fx==${Fx.CatEye}&&color.r>.2){
        float edge=2.*uv.x-1.;
        float aperture=pow(max(.0,1.-edge*edge),color.r>.75?.66:.77);
        float offset=aperture*catPose.z*(1.-uv.y)*(color.r>.75?.00859:-.00673);
        // The inner row follows the sphere. The outer row remains
        // attached to the skull through a blink and a rapid turn.
        float z=P.z-${orbitZ/1000};
        float delta=sqrt(max(.0,z*z-offset*(2.*P.y+offset)))-z;
        P.y+=offset;
        P.z+=delta*(1.-smoothstep(.0,.68,uv.y));
        ${depthOnly ? '' : `
        vec3 radial=normalize(P-vec3(side*${orbitX/1000},0.,${orbitZ/1000}));
        N=mix(N,radial,(1.-smoothstep(.0,.48,uv.y))*(.44+.56*catPose.z));`}
      }else if(fx==${Fx.CatHead}){
        float scruff=lift*smoothstep(.011,.063,-P.z);
        float throat=1.-smoothstep(-.027,.023,P.y);
        P.z-=scruff*(.005+.008*throat);
        P.y-=scruff*throat*.0104;
        P.y-=.0012*catMuscle.z*throat*(1.-smoothstep(.018,.048,P.z));
        if(catOffer.w>.0 && color.b<.98){
          vec3 brush=vec3(-.046,.021,.024);
          vec3 run=vec3(.011,.012,-.002);
          vec3 stroke=brush+run*clamp(dot(P-brush,run)/dot(run,run),.0,1.);
          float wake=(1.-smoothstep(.004,.024,length(P-stroke)))*catOffer.w;
          P+=vec3(.0016,-.0012,-.0009)*wake;
        }
        if(catTouch.y>0.){
          float push=catTouch.y*(1.-smoothstep(.003,.024,length(P-${petPad})));
          P+=vec3(.0026,-.0029,-.0023)*push;
        }
        ${depthOnly ? '' : 'N.y+=.18*scruff*throat;'}
      }else if(fx==${Fx.CatEar}){
        ${depthOnly ? '' : `
        if(color.g>.92){
          vec3 temple=P+vec3(0.,.019,.011);
          float blend=1.-smoothstep(.069,.081,length(temple));
          N=mix(N,normalize(temple),blend);
        }`}
        float root=smoothstep(.014,.064,P.y);
        float steer=(side<0.?catAim.x:catAim.y)*root;
        float a=side*steer;
        mat2 swivel=mat2(1.-.5*a*a,a,-a,1.-.5*a*a);
        vec2 earBase=vec2(side*.042,.004);
        P.xz=earBase+swivel*(P.xz-earBase);
        P.x+=side*root*(.006-.012*lift);
        P.y-=root*(.004*(1.-lift)+.007*steer*steer);
        P.z+=root*(.005*lift-.014*steer);
        if(side<0.) P.z-=root*.014*catTouch.y;
        ${depthOnly ? '' : 'N.xz=swivel*N.xz;'}
      }else if(fx==${Fx.CatFace}&&color.g>.91){
        // The lower fan rests against the board. The cheek nearest the
        // glass folds its whiskers forward as the cat follows the train.
        float tip=uv.y*uv.y;
        float fold=max(.0,-side*catTurn.y)*tip;
        float flex=catMuscle.z*(.42+.58*color.b);
        P.x-=.011*side*fold;
        float soft=(1.-lift)*smoothstep(.043,.072,-P.y);
        P.y+=tip*(.0052+.003*catPose.x+.005*lift+.017*soft-.003*catPose.w+.003*flex);
        P.z+=tip*(.019*lift+.023*soft+.004*catPose.w+.005*flex)+.004*fold;
        if(side<0.)P.y-=.009*tip*catTouch.y;
      }
      mat2 roll=mat2(catRig.xy,-catRig.y,catRig.x);
      mat2 pitch=mat2(catTurn.zw,-catTurn.w,catTurn.z);
      mat2 yaw=mat2(catTurn.xy,-catTurn.y,catTurn.x);
      P.xy=roll*P.xy;
      P.yz=pitch*P.yz;
      P.xz=yaw*P.xz;
      ${depthOnly ? '' : 'N.xy=roll*N.xy; N.yz=pitch*N.yz; N.xz=yaw*N.xz;'}
      P+=${centre};
    }`;
}

// Modelled corneal dome, recessed iris and independent, light-sensitive
// pupils. Evaluate the iris in the frame of the posed head, so a change
// of camera angle cannot rotate a pupil or detach a reflection.
const cornea = `
vec3 faceDirection(vec3 p){
 p.xz=mat2(catTurn.x,-catTurn.y,catTurn.y,catTurn.x)*p.xz;
 p.yz=mat2(catTurn.z,-catTurn.w,catTurn.w,catTurn.z)*p.yz;
 p.xy=mat2(catRig.x,-catRig.y,catRig.y,catRig.x)*p.xy;
 return p;
}
vec3 glassEye(vec3 rest,vec3 n,vec3 v,vec3 energy,float sky){
 float side=sign(rest.x);
 vec3 axis=vec3(side*${orbitSin},0.,${orbitCos});
 vec3 horiz=vec3(axis.z,0.,-axis.x);
 vec3 d=rest-vec3(side*${orbitX/1000},0.,${orbitZ/1000});
 vec3 normal=normalize(catForward(d));
 float nv=dot(normal,v);
 if(nv>.0)n=normal;
 vec3 ray=faceDirection(refract(-v,n,1./1.376));
 float reach=max(.0,dot(axis,d)-${(orbitRadius - 3.8) / 1000})/max(.35,-dot(axis,ray));
 d+=ray*reach;
 vec2 ir=vec2(dot(d,horiz),d.y)*83.8-catAim.zw;
 float rad=length(ir);
 float phi=atan(ir.y,ir.x+.00001);
 float exposure=sat(.21*sky+.24*roomLight+.69*dawn+.31*storm.y+.215*catMuscle.w);
 float w=.748-.595*exposure;
 vec2 pupilUV=ir/vec2(w,.889-.104*exposure);
 // As light reaches the pupil the two opposing arcs draw in from
 // the sides. The ends narrow gradually before it becomes a slit.
 float arc=length(pupilUV)+.46*exposure*abs(pupilUV.x)*pupilUV.y*pupilUV.y;
 float pupil=1.-smoothstep(.965,1.031,arc);
 // Dark ciliary edge and a lighter, irregular collar of pigment. Two
 // depths of radial fibres open up between the collar and the limbus.
 float swirl=phi*.15915494+.0057*sin(13.*phi+rad*3.);
 float stria=texture(groom,vec2(swirl+.21*side,rad*.059),-.34).g;
 float fleck=texture(groom,vec2(swirl*.33+.32*side,rad*.24),-.18).b;
 float limbus=1.-smoothstep(.71,.95,rad+.067*(fleck-.3));
 float collar=1.-smoothstep(1.13,1.57,arc+.21*(stria-.59));
 float ring=1.-smoothstep(.0,.13,abs(arc-1.17-.09*(fleck-.5)));
 vec3 gold=mix(vec3(.203,.284,.161),vec3(.427,.301,.104),.59*collar+.28*fleck);
 gold+=vec3(.093,.053,.019)*ring;
 vec3 iris=mix(vec3(.013,.009,.006),gold*(.11+1.74*stria*stria+.53*fleck),limbus);
 float cover=.5*(1.-catPose.z);
 float lower=smoothstep(.04+cover,.24+cover,uv.y);
 float upper=1.-smoothstep(.36-cover*.66,.852-cover,uv.y);
 float lidShadow=(.47+.53*lower)*(.155+.845*upper);
 // Light refracted through the upper cornea collects on the opposite
 // iris margin. The pupil and inner edge of the eyelid stay dark.
 vec3 incident=faceDirection(normalize(opal-P));
 float limbalLight=sat(-dot(ir,vec2(dot(incident,horiz),incident.y)))*
    smoothstep(.34,.68,rad)*(1.-smoothstep(.77,1.08,rad));
 vec3 l=mix(iris,vec3(.0015,.002,.0031),pupil)*lidShadow*
    (energy+vec3(.36,.43,.48)*sky+vec3(.237,.23,.186)*roomLight*(1.+3.4*limbalLight));
 // Project the curved tear film into the same box-corrected room probe
 // as the varnish. Restore the luminance of the small individual lamps
 // lost to the low resolution and limited range of the cube capture.
 vec3 optical=faceDirection(n);
 optical.xy=optical.xy*1.14-vec2(.325*side,.0)+.26*catAim.zw;
 vec3 cap=normalize(catForward(optical));
 vec3 r=reflect(-v,cap);
 float fresnel=.024+.976*fifth(1.-sat(dot(v,cap)));
 vec3 env=roomRadiance(P,r,.037);
 l=mix(l,env/(1.+env*.47),min(.29,fresnel+.092));
 vec3 toOpal=opal-P;
 vec3 diff=normalize(toOpal)-r;
 float dome=length(diff*vec3(1.,1.42,1.))*length(toOpal);
 float op=(1.-smoothstep(.027,.121,dome))*(.93+.07*cos(128.*diff.z));
 // Convolve the smallest source images with the pixel footprint. Preserve
 // their integrated energy as the two eyes occupy fewer and fewer pixels.
 float footprint=clamp(.24*length(fwidth(r)),.0,.172);
 float width=sqrt(.009604+footprint*footprint);
 float area=.009604/(width*width);
 float bed=glint(normalize(vec3(${lantern.join(',')})-P),r,width);
 float task=glint(normalize(lamp-P),r,width);
 float bulb=glint(normalize(nearestBulb(P.x+1.8*r.x)-P),r,width);
 vec3 sparkle=roomLight*(vec3(.83,.56,.385)*op+vec3(1.24,.84,.56)*(bed+bulb)*area);
 sparkle+=vec3(1.24,1.19,1.08)*taskLight.rgb*taskLight.a*task*area;
 l+=sparkle*(.28+.72*lidShadow);
 return l;
}
`;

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
${forReflection ? '' : cornea}
vec3 coat(vec3 rest,vec3 p,out vec2 flow,out vec3 comb,out float density){
 vec3 ginger=vec3(.811,.573,.365);
 vec3 milk=vec3(.954,.883,.789);
 float side=abs(uv.x-.5);
 float h=uv.y;
 density=1.;
 if(fx==${Fx.CatBody}){
   float lay=smoothstep(.018,.138,p.x);
   float fall=side*.51;
   float x=.16-p.x;
   float combArc=(.41+.22*lay)*x;
   flow=vec2(fall-combArc,x+.41*fall)*6.8;
   flow.x+=.12*sin(24.*x-13.*fall)+.027*sin(91.*x+41.*fall);
   flow.y+=.031*sin(38.*x+13.*fall);
   comb=vec3(-1.+.67*lay,-.38-1.11*lay,3.8*(p.z+.016));
   // The base plate supplies pigment variation, the finer groom supplies
   // tangent-aligned strands. Narrow markings split and fade at the belly.
   vec3 plate=texture(tabby,vec2(.518+(.241+p.x)*1.08+.012*sin(16.*side+31.*x),
     .04+side*1.72+.036*sin(48.*x+18.*side)),-.38).rgb;
   float stripe=118.*x+1.6*sin(37.*fall+22.*x)+.69*sin(91.*x+2.7*fall);
   stripe+=2.8*(plate.g-.45)+sin(56.*fall-16.*x)*.41;
   float tabbyMark=smoothstep(.39,.89,cos(stripe))*(1.-smoothstep(.172,.405,side));
   float ruff=smoothstep(.072,.148,p.x+.032*(plate.g-.53))*(1.-smoothstep(.108,.149,p.y));
   vec3 tone=mix(ginger,plate,.84)*(1.-.26*tabbyMark);
   float belly=smoothstep(.29,.44,side);
   vec3 tint=mix(tone,milk,sat(.78*ruff+.68*belly));
   if(C.g<.96)tint=mix(tint,milk,.53*lay);
   return tint;
 }
 if(fx==${Fx.CatTail}){
   flow=vec2(uv.x*1.1,h*3.1);
   comb=vec3(.91-smoothstep(.58,.8,h),-smoothstep(.39,.76,h),.3);
   float band=cos(59.4*h+.51*sin(6.283*uv.x)+.64*sin(22.*h)+.31*sin(31.42*uv.x+67.*h));
   vec3 plate=texture(tabby,vec2(.534+.44*h,.39+.26*cos(6.283*uv.x)),-.31).rgb;
   return mix(ginger,plate,.69)*(1.-.33*smoothstep(-.17,.82,band+.6*(plate.g-.55))-.21*smoothstep(.86,.95,h));
 }
 if(fx==${Fx.CatPaw}){
   flow=vec2(uv.x*1.14,h*1.56);
   comb=vec3(1.,-.51,.44);
   float stripes=cos(46.*h+1.38*sin(6.283*uv.x));
   vec3 root=texture(tabby,vec2(.633+.277*h,.35+.21*cos(6.283*uv.x)),-.41).rgb;
   vec3 tint=mix(ginger,root,.62)*(1.-.24*smoothstep(-.17,.77,stripes));
   tint=mix(tint,milk,.81*smoothstep(.46,.79,h+.036*cos(19.*uv.x)));
   if(C.g<.96)tint=mix(tint,milk,.43*smoothstep(.33,.7,h));
   float row=sin(6.283*(uv.x-.5))*2.13;
   float toe=abs(row-clamp(round(row),-1.,1.));
   if(C.r>.75&&p.y<.009&&p.x>.11){
     ${sole}
     float skin=(1.-smoothstep(.67,1.047,pad))*exposed;
     density*=1.-.86*skin;
     tint=mix(tint,vec3(.967,.637,.573)*(.81+.2*(1.-pad)),skin);
   }
   return tint*(1.-.143*(1.-smoothstep(.025,.27,toe))*smoothstep(.73,.89,h));
 }
 if(fx==${Fx.CatEar}){
   float pinna=sign(rest.x)*sin(6.283*(uv.x-.5));
   flow=vec2((h-.19*pinna)*.71,pinna*.76+.23*h);
   comb=catForward(vec3(.38*sign(rest.x),1.,-.32));
   if(C.g<.92){
     density=.0;
     return mix(vec3(.78,.622,.489),vec3(.972,.926,.858),(.51+.49*C.b)*smoothstep(.0,.67,h));
   }
   float cup=1.-smoothstep(.11,.215,side);
   float x=155.+158.*h+pinna*(98.-84.*h);
   float y=289.-270.*h+(48.*pinna+11.)*(1.-h);
   vec3 inner=texture(tabby,vec2(354.+sign(rest.x)*x,y)/vec2(1408.,704.),-.4).rgb;
   float depth=length(vec2((h-.49+.11*pinna)*6.8,(pinna-.15)*1.84));
   float ridge=abs(h-.376-.074*pinna);
   vec3 bowl=mix(vec3(.243,.095,.075),vec3(.86,.57,.49),smoothstep(.0,1.62,depth));
   bowl=mix(bowl,milk,.42*(1.-smoothstep(.02,.069,ridge)));
   vec3 rim=mix(ginger,vec3(.811,.478,.356),.58);
   density=.73;
   float join=1.-smoothstep(.069,.081,length(rest+vec3(0.,.019,.011)));
   vec2 temple=vec2(361.,365.)+rest.xy*vec2(4496.,-4661.);
   vec3 tint=mix(ginger,texture(tabby,temple/vec2(1408.,704.),-.32).rgb,.57);
   return mix(mix(rim,mix(bowl,inner,.31),cup),tint,join);
 }
 if(fx==${Fx.CatFace}){
   flow=uv;
   comb=vec3(1.,.1,.1);
   density=.0;
   if(C.g>.91||C.r<.5)return C;
   vec2 nose=vec2(362.,365.)+rest.xy*vec2(4456.,-4701.);
   float groove=(1.-smoothstep(.0003,.0013,abs(rest.x)))*smoothstep(.026,.034,-rest.y);
   return mix(C,texture(tabby,nose/vec2(1408.,704.),-.43).rgb,.84)*(1.-.23*groove);
 }
 // Narrow, radiating facial hairs and a longer fringe below the cheek.
 flow=vec2(uv.x*2.66+rest.y*2.1,-rest.y*7.23);
 comb=catForward(vec3(rest.x*24.,-.88,-.61));
 vec2 faceUV=vec2(361.,365.)+rest.xy*vec2(4496.,-4661.);
 float dx=abs(rest.x);
 float seam=359.-1218.*(dx-.026);
 if(fx==${Fx.CatEye}){
   ${forReflection ? 'if(C.r<.25)return vec3(.225,.216,.13);' : ''}
   float lid=C.r>.74?-1.:1.;
   float corner=1.-smoothstep(.29,.50,side);
   faceUV.y=mix(faceUV.y,seam+lid*(.61+catPose.z*23.+uv.y*61.),corner*(1.-smoothstep(.04,.81,uv.y)));
   density=.28+.38*smoothstep(.075,.67,uv.y);
   vec3 lidSkin=texture(tabby,faceUV/vec2(1408.,704.),-.52).rgb;
   float hem=1.-smoothstep(.022,.115,uv.y);
   float pale=1.-smoothstep(.038,.19,abs(uv.y-.236));
   lidSkin=mix(lidSkin,milk,catPose.z*corner*pale*.35);
   float fold=catPose.z*(1.-smoothstep(.12,.49,uv.y))*(1.-corner);
   vec3 margin=mix(vec3(.161,.091,.065),vec3(.39,.181,.126),1.-smoothstep(.01,.19,uv.x));
   float line=hem*(lid<.0?.98:.81)*(.94+.06*sin(uv.x*19.));
   return mix(lidSkin,margin,max(.39*fold,catPose.z*line));
 }
 float faceWeight=smoothstep(-.011,.022,rest.z)*(1.-smoothstep(.043,.055,rest.y));
 vec3 plate=texture(tabby,faceUV/vec2(1408.,704.),-.55).rgb;
 vec3 nape=texture(tabby,vec2(.774+rest.x*2.81,.42-rest.y*3.59),.93).rgb;
 vec3 sideCoat=mix(ginger,nape,.54);
 float jaw=(1.-smoothstep(-.053,-.022,rest.y))*smoothstep(-.023,.05,rest.z);
 sideCoat=mix(sideCoat,milk,jaw);
 density=1.-.56*faceWeight;
 vec3 tint=mix(sideCoat,plate,faceWeight);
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
   if(fx==${Fx.CatBody}||fx==${Fx.CatTail}||fx==${Fx.CatPaw})n=normalize(N);
   vec3 p=restP-${bed};
   vec3 rest=restP-${skull};
   vec2 flow;
   vec3 comb;
   float density;
   vec3 tint=coat(rest,p,flow,comb,density);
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
     vec3 join=seat-vec3(.045,.048,.065);
     elbow=(1.-smoothstep(.58,1.18,length(join.xy*vec2(21.,31.))))*smoothstep(.038,.071,seat.z);
     n=normalize(mix(n,normalize(vec3(-.31,-.24,.75)+join*vec3(9.,11.,3.)),.75*elbow));
     tint=mix(tint,vec3(.741,.446,.223),.63*elbow);
   }
   if(fx<=${Fx.CatHead}&&C.b<.98)tint*=.87+.34*C.b;
   float fibre=.0;
   vec3 tangent=normalize(comb-n*dot(n,comb)+.0001);
   ${forReflection ? '' : `
   if(density>.0){
     vec3 groomed=texture(groom,flow,-.72).rgb;
     fibre=clamp((groomed.g-.54)*2.04,-.54,.63)*density;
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
   contact=mix(contact,.79,scruff);
   contact=mix(contact,.68,elbow);
   if(catTouch.w>.6){
     vec3 finger=P-mix(${centre}+catForward(${petPad}),catOffer.xyz,catReach.w);
     float occlusion=1.-smoothstep(.006,.041,length(finger));
     vec3 across=finger+.063*cameraRight-vec3(0.,.029,.0);
     float palmShade=1.-smoothstep(.023,.126,length(across));
     float reachHand=smoothstep(.72,1.,catTouch.w);
     contact*=1.-reachHand*min(.72,.58*occlusion*(catTouch.y+catReach.z)+.31*palmShade);
     opalVis*=1.-reachHand*.35*palmShade;
   }
   opalVis=mix(opalVis,.58,scruff);
   vec3 warm=roomLight*vec3(.81,.43,.182)*opalVis;
   vec3 direct=warm*sat(.28+.73*dot(n,key));
   float open=skyShadow(P+n*.006,railFacing);
   vec3 pane=windowTint.rgb+vec3(.69,.814,1.)*(storm.x*3.48+storm.y*.46);
   ${forReflection ? '' : `
   float travel=max(.0,P.z+3.012);
   vec2 projected=P.xy+vec2(.425,.514)*travel;
   float caustics=caustic(projected,vec2(.5),travel)*paneSource.y;
   pane+=platformLight(projected,travel)*(1.+caustics*1.76);
   direct+=vec3(1.34,.634,.191)*carriageSweep(P,n);
   `}
   open*=1.-.48*slats;
   direct+=pane*open*(.073+.95*railFacing);
   vec3 l=tint*tint*(ambient+direct)*contact;
   ${forReflection ? '' : `
   if(fx==${Fx.CatEye}&&C.r<.25)l=glassEye(rest,n,v,ambient+direct,sky);
   else `}
   if(fx==${Fx.CatFace}){
      if(C.g>.91){
        float shaft=smoothstep(.019,.22,uv.y)*(1.-.74*smoothstep(.58,.99,uv.y));
        float pigment=.41+.59*C.b;
        l=vec3(.8,.732,.617)*(.18*ambient+.65*direct+.29*sky+.13*roomLight)*(.46+.54*shaft)*pigment;
        l+=vec3(.14,.11,.08)*glint(key,reflect(-v,n),.48)*roomLight*shaft;
      }else{
        float nose=C.r>.5?1.:.16;
        ${forReflection ? '' : `
        // Fine dimpling of the nasal planum. Break up both the rose
        // pigment and the much narrower, moist surface reflection.
        vec3 pores=texture(groom,rest.xy*vec2(8.7,10.3),-.33).rgb-.5;
        l*=1.+pores.g*.24*nose;
        n=normalize(n+catForward(pores)*.24*nose);
        `}
        l+=roomLight*vec3(.33,.216,.19)*glint(key,reflect(-v,n),.33)*nose;
        l+=vec3(.22,.294,.34)*glint(rail,reflect(-v,n),.26)*nose*sky;
      }
   }else{
      // The broad longitudinal lobe and the tight rim crossing both
      // respond to the same comb field. Lift the pale tips in backlight.
      float angle=dot(tangent,normalize(key+v))+.23*fibre;
      float sheen=1./(1.+27.*angle*angle);
      vec3 scatter=warm*(.097*sheen*sheen*sat(dot(n,key))+.153*rim);
      scatter+=pane*(.032+.32*rim)*open*(.25+.75*railFacing);
      scatter+=vec3(.068,.137,.205)*sky*rim*sat(.41+n.y*.55-n.z*.73);
      l+=scatter*contact*(.91+1.1*fibre)*(.51+.49*density);
      if(fx==${Fx.CatEye}){
        float waterline=1.-smoothstep(.004,.036,abs(uv.y-.024));
        float gloss=glint(key,reflect(-v,n),.51);
        float tear=(1.-smoothstep(.02,.19,uv.x))*(1.-smoothstep(.01,.14,uv.y));
        l+=catPose.z*(waterline+.67*tear)*(warm*.56*gloss+vec3(.019,.028,.034)*sky*sat(-n.y+.41));
      }else if(fx==${Fx.CatEar}){
        float lining=smoothstep(.19,.42,abs(uv.x-.5));
        float thin=smoothstep(.025,.083,rest.y)*(.63+.37*lining);
        float through=square(sat(-dot(v,rail)))*(.074*sky+.6*open);
        float back=square(sat(.48-.63*dot(v,key)));
        if(C.g<.92)l+=vec3(.14,.11,.08)*(.72+uv.y*.37)*(roomLight*.39+sky*.31);
        else l+=vec3(.49,.08,.046)*thin*(roomLight*back+.48*through);
      }
   }
   frag=vec4(curve(l),${forReflection ? 'coverage' : '.72'});return;`;

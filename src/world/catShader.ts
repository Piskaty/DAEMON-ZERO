import { catBed, catHead } from './catMotion';
import { Fx } from './mesh';
import { add } from './space';

// Static shadow maps keep the resting silhouette. The prepass, main view
// and both mirror cameras share exactly the same posed positions.
export function poseCat(depthOnly: boolean) {
  return `
    if(pass<2||pass==4||pass==5){
      vec3 p=P-vec3(${catBed.join(',')});
      float lift=catPose.y;
      if(fx==${Fx.CatBody}){
        float back=smoothstep(.018,.19,p.y);
        float neck=smoothstep(.015,.102,p.x)*smoothstep(.05,.16,p.y);
        P.y+=.006*back*catPose.x+.074*neck*lift;
        P.z+=.003*catPose.x*back;
      }else if(fx==${Fx.CatTail}){
        float tip=smoothstep(.58,1.,uv.y);
        P.y+=tip*(.032*lift+.021*catPose.w*lift);
        P.z+=tip*(.015*lift-.013*catPose.w*lift);
      }else if(fx>=${Fx.CatHead}){
        vec3 pivot=vec3(${add(catBed, catHead).join(',')});
        P-=pivot;
        if(fx==${Fx.CatEye}){
          float lid=.006*uv.x-.002;
          P.y=mix(lid,P.y,catPose.z);
        }
        if(fx==${Fx.CatEar}){
          float tip=smoothstep(.04,.1,P.y);
          P.z+=tip*(.002+.012*lift+.014*sign(P.x)*catPose.w);
          P.x+=tip*sign(P.x)*(.007-.017*lift);
        }
        mat2 pitch=mat2(catTurn.zw,-catTurn.w,catTurn.z);
        mat2 yaw=mat2(catTurn.xy,-catTurn.y,catTurn.x);
        float tilt=-.167*(1.-lift);
        float cosRoll=1.-.5*tilt*tilt;
        mat2 roll=mat2(cosRoll,tilt,-tilt,cosRoll);
        P.xy=roll*P.xy;
        P.yz=pitch*P.yz;
        P.xz=yaw*P.xz;
        ${depthOnly ? '' : 'N.xy=roll*N.xy; N.yz=pitch*N.yz; N.xz=yaw*N.xz;'}
        P+=pivot+vec3(-.002*lift,.09*lift+.0016*catPose.x,-.018*lift+.011*max(0.,catTurn.y));
      }
    }`;
}

export const shadeCat = (forReflection: boolean) => `
   vec3 rest=restP-vec3(${add(catBed, catHead).join(',')});
   vec2 st=uv;
   if(fx==${Fx.CatTail})st=vec2(.526+.45*uv.y,.38+.22*cos(6.283*uv.x));
   vec3 tint=texture(tabby,st,-.38).rgb*C;
   if(fx==${Fx.CatTail}){
     float band=cos(49.*uv.y+.31*cos(uv.x*6.283)+1.85*(tint.g-.5));
     tint*=1.-.33*smoothstep(-.17,.92,band)*smoothstep(.15,.83,uv.y)-.24*smoothstep(.86,.95,uv.y);
   }
   if(fx==${Fx.CatHead}){
     vec2 back=vec2(.757+rest.x*2.7,.34-rest.y*3.1);
     float fade=1.-smoothstep(-.012,.03,rest.z);
     tint=mix(tint,texture(tabby,back).rgb,fade);
   }
   if(fx!=${Fx.CatFace}&&fx!=${Fx.CatEye})tint=mix(tint,vec3(dot(tint,vec3(.299,.587,.114))),.17);
   if(fx==${Fx.CatPaw})tint=mix(tint,vec3(.92,.836,.719),smoothstep(.68,.926,uv.y)*.39);
   if(fx==${Fx.CatFace})tint=C;
   if(fx==${Fx.CatEye}){
     // Refract onto an iris 1.8 mm below the clear cornea. Use the
     // rolled eye frame so the two pupils agree through a head turn.
     vec3 axis=normalize(cross(vec3(0.,1.,0.),n)+vec3(.0001,0.,0.));
     vec3 ray=refract(-v,n,1./1.376);
     vec2 offset=vec2(dot(ray,axis)*sign(rest.x),dot(ray,cross(n,axis)));
     vec2 iris=uv-.5+offset*vec2(.084,.15)/max(.48,-dot(n,ray));
     float pupil=1.-smoothstep(.201,.25,length(iris*vec2(1.,.31)));
     float ring=1.-smoothstep(.36,.51,length(iris));
     tint=mix(vec3(.033,.021,.013),vec3(.47,.47,.242),ring*(1.-pupil));
   }
   float fibres=tint.g;
   vec3 light=vec3(.022,.031,.047)+vec3(.069,.09,.13)*yard;
   vec3 key=normalize(opal-P);
   light+=roomLight*(vec3(.13,.092,.057)+vec3(.67,.37,.19)*sat(.34+.68*dot(n,key)));
   float window=(.16+.84*(1.-slats))*(yard+.66*dawn+1.75*storm.x+storm.y);
   light+=vec3(.31,.52,.76)*window*sat(.28+n.y*.49-n.z*.61);
   float rim=square(1.-sat(dot(v,n)))*(.61+fibres*.83);
   vec3 fuzz=vec3(.27,.39,.45)*window*sat(.21+n.y*.51-.45*n.z);
   fuzz+=vec3(.26,.17,.08)*roomLight*sat(dot(n,key));
   float backlight=sat(dot(v,vec3(-.354,-.427,.832)));
   float transmit=window*backlight*backlight;
   fuzz+=vec3(.18,.24,.31)*transmit;
   if(fx==${Fx.CatEar}){
     float thin=smoothstep(.031,.094,rest.y);
     float margin=thin*(.28+.72*square(1.-sat(dot(v,n))));
     float back=square(sat(.41-.65*dot(v,key)));
     float flash=(storm.x+storm.y*.34)*backlight*(1.-slats*.86);
     light+=thin*vec3(.96,.205,.094)*(.32*roomLight+transmit);
     fuzz+=margin*(vec3(1.,.276,.097)*roomLight*back+vec3(.47,.67,1.)*flash);
   }else if(fx!=${Fx.CatEye}&&fx!=${Fx.CatFace}){
     // Project the comb direction onto the coat. A broad Kajiya-Kay
     // glint breaks into individual strands using the existing fur plate.
     vec3 comb=fx==${Fx.CatBody}?vec3(-.84,-.43,.31):vec3(rest.x*5.,-1.,-.24);
     vec3 tangent=normalize(comb-n*dot(n,comb)+.0001);
     float stripe=dot(tangent,normalize(key+v))+.19*(fibres-.5);
     float sheen=1./(1.+39.*stripe*stripe);
     fuzz+=sheen*sheen*roomLight*(.31+.86*fibres)*vec3(.231,.167,.089);
   }
   float ground=.38+.62*smoothstep(.57,.631,P.y);
   if(fx==${Fx.CatPaw}){
     ground*=.41+.38*catPose.y+.28*smoothstep(-2.66,-2.588,P.z);
     float toe=abs(fract((restP.x+.002)/.015)-.5);
     ground*=1.-.14*smoothstep(.22,.49,toe)*smoothstep(.055,.078,restP.z);
   }
   if(fx==${Fx.CatHead})ground*=.64+.36*smoothstep(.602,.68,P.y);
   if(fx==${Fx.CatBody}){
     float thigh=length((restP.xy-vec2(-.37,.615))*vec2(.92,1.04));
     ground*=1.-.24*(1.-smoothstep(.0,.022,abs(thigh-.096)))*smoothstep(-2.688,-2.61,P.z);
     ground*=.56+.44*smoothstep(.57,.74,P.y);
     ground*=.44+.56*smoothstep(.07,.18,length(P.xy-vec2(-.062,.686+.084*catPose.y)));
   }
   if(fx==${Fx.CatTail})ground=mix(.47+.53*smoothstep(.57,.624,P.y),1.,smoothstep(.59,.83,uv.y));
   vec3 l=(tint*tint*light*(.84+.19*fibres)+rim*fuzz)*ground;
   if(fx==${Fx.CatEye}){
     float catchlight=1.-smoothstep(.02,.084,length(uv-vec2(.39,.66)));
     ${forReflection ? '' : `
     vec3 cornea=normalize(n+vec3(sign(rest.x)*(uv.x-.5),uv.y-.5,0.)*.29);
     vec3 reflection=roomRadiance(P,reflect(-v,cornea),.048);
     float fresnel=.025+.975*fifth(1.-sat(dot(v,cornea)));
     l=mix(l,reflection,fresnel)+reflection*.071;
     `}
     l+=tint*tint*(.068+.26*yard)+yard*vec3(.68,.87,1.)*catchlight;
   }
   frag=vec4(curve(l),coverage);return;`;

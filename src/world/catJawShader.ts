import { Fx } from './mesh';

// Keep the hinge under the zygomatic arch. The skin of the cheek
// yields gradually towards the corners, while the two edges of the
// mouth travel independently and remain sewn to the lining.
export const poseJaw = (depthOnly: boolean) => `
      if(catMouth.x>.0&&(fx==${Fx.CatHead}||(fx==${Fx.CatFace}&&color.r<.5))){
        if(fx==${Fx.CatFace}&&color.r>.2){
          float t=uv.y,bow=t*t*(1.63-.63*t);
          vec3 travel=catMouth.yzw-vec3(.0,-.043,.054);
          // A shallow arch when reaching. The blade flattens under
          // load and curls up again on the return to the mouth.
          float drop=-.0038*smoothstep(.0,.152,catMouth.x);
          float arch=.016*smoothstep(.001,.021,travel.z)*(1.-.81*smoothstep(.009,.011,-travel.y));
          P.x+=travel.x*bow;
          P.y+=mix(drop,travel.y,t)+arch*t*t*(1.-t);
          P.z+=travel.z*t;
          ${depthOnly ? '' : `
          vec3 path=vec3((3.26-1.89*t)*travel.x,travel.y-drop+arch*t*(2.-3.*t),.013+travel.z);
          N.z=(N.z*.013-dot(N.xy,path.xy))/max(.005,path.z);
          N=normalize(N);`}
        }else if(P.y<-.035&&P.z>.0){
          float across=abs(P.x);
          float seam=P.y+.04+.00388*exp(-pow(abs((across-.011)*105.26),2.));
          float lower=fx==${Fx.CatHead}?1.-smoothstep(-.0001,.0001,seam):smoothstep(.0,1.,uv.y);
          // The corners of the lips stay put. Carry the chin with
          // the mandible while the cheeks fold against its sides.
          float chin=smoothstep(.044,.054,-P.y);
          float width=across/(.0091+.014*chin);
          float hinge=lower*smoothstep(.009,.042,P.z)*exp(-width*width);
          hinge*=1.-smoothstep(.011,.0158,across-.014*chin);
          float a=catMouth.x*hinge;
          mat2 swing=mat2(cos(a),sin(a),-sin(a),cos(a));
          vec2 pivot=vec2(-.015,.002);
          P.yz=pivot+swing*(P.yz-pivot);
          ${depthOnly ? '' : 'N.yz=swing*N.yz;'}
        }
      }`;

export const oralLight = `
      if(C.r<.2){
        float margin=smoothstep(.279,.499,abs(uv.y-.5));
        float stretch=smoothstep(.0,.121,catMouth.x);
        float corner=smoothstep(.247+.031*stretch,.516,abs(uv.x-.5));
        float floorLip=smoothstep(.549,.949,uv.y)*stretch;
        vec3 lip=vec3(.013,.003,.003)+margin*vec3(.047,.007,.006);
        lip+=floorLip*vec3(.126,.021,.022);
        l=lip*(ambient+direct+.031*roomLight)*contact;
        l+=floorLip*.014*roomLight*contact;
        l+=vec3(.51,.32,.249)*corner*(ambient+direct+.051*roomLight)*contact;
      }else{
        // A wet leading edge surrounds the rougher central rasp.
        float tip=smoothstep(.67,.984,uv.y);
        vec2 st=vec2(uv.x*181.,uv.y*95.);
        float groove=1.-smoothstep(.004,.048,abs(uv.x-.5));
        float nap=hash(floor(st))-.5;
        float wet=.61+.42*tip+.24*groove;
        vec3 rose=mix(vec3(.516,.128,.145),vec3(.967,.511,.507),smoothstep(.076,.77,uv.y));
        float shade=smoothstep(.026,.493,uv.y)*contact;
        l=rose*rose*(ambient+direct+.086*roomLight)*(1.+nap*.177-.16*groove)*shade;
        vec3 gleam=reflect(-v,n);
        l+=shade*wet*(warm*.58*glint(key,gleam,.278)+pane*.176*glint(rail,gleam,.385)+.029*rim);
      }`;

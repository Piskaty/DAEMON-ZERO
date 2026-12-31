import { Fx, M } from './mesh';
import { collectPrint, holdCamera, thumbSlide } from './gripMotion';

// Camera coordinates are right-handed with +Z along the optical axis.
// The positive faces its owner, so its horizontal axis is reversed.
export function cameraVertex(depthOnly: boolean) {
  const color = (s: string) => depthOnly ? '' : s;
  return `
  if(fx==${Fx.PhotoWall}){
    float cell=round((position.z-.094)/.186);
    if(cell>=rollers.w || cell+1.==finder.w){
      gl_Position=vec4(0.,0.,2.,1.);return;
    }
  }else if(fx==${Fx.InstantCamera}||fx==${Fx.CameraStrap}||fx==${Fx.InstantPrint}||
           (fx>=${Fx.CameraGrip}&&fx<=${Fx.PrintCuff})){
    bool sheet=fx==${Fx.InstantPrint}||fx==${Fx.PrintGrip}||fx==${Fx.PrintCuff};
    bool cupboard=finder.x==0. && (fx==${Fx.InstantCamera}||fx==${Fx.CameraStrap});
    bool gripLeft=fx==${Fx.PrintGrip}||fx==${Fx.PrintCuff};
    if(!cupboard && (pass>=2 || finder.x>1.5 || fx==${Fx.CameraStrap} ||
        (!sheet && finder.x<.5) || (sheet && rollers.x<=0.) || (gripLeft && rollers.x<.635))){
      gl_Position=vec4(0.,0.,2.,1.);return;
    }
    if(!cupboard){
      float a=finder.y;
      float take=rollers.y;
      float amplitude=1.-calm;
      float withdraw=max(.0,-finder.z);
      float pitch=(1.-a)*(.186+.117*max(0.,finder.z)+.016*amplitude*sin(2.07*time))-.16*withdraw;
      float cp=cos(pitch),sp=sin(pitch);
      vec3 axisY=cameraUp*cp+cameraLook*sp;
      vec3 axisZ=cameraLook*cp-cameraUp*sp;
      float roll=(1.-a)*(-.043+.097*take+.013*amplitude*cos(1.63*time));
      float cr=cos(roll),sr=sin(roll);
      mat3 body=mat3(-cameraRight*cr+axisY*sr,axisY*cr+cameraRight*sr,axisZ);
      vec3 center=mix(vec3(.073+.152*take,-.204-.208*max(.0,finder.z)-.129*take,.36),
                      vec3(.065,-.098,.088),a);
      center.y+=.0014*amplitude*sin(2.07*time)*(1.-a);
      center+=withdraw*vec3(.039,-.217,-.113);
      vec3 housing=cameraEye+mat3(cameraRight,cameraUp,cameraLook)*center;
      if(sheet){
        // Feed at the roller speed, take the left edge with the free
        // hand, then bring the developed print into reading distance.
        vec3 slot=housing+body*vec3(0.,.067+.096*rollers.x,-.017);
        float tilt=-.057+.016*amplitude*sin(1.15*time)+.46*withdraw;
        vec3 across=cameraRight*cos(tilt)+cameraUp*sin(tilt);
        vec3 high=cameraUp*cos(tilt)-cameraRight*sin(tilt);
        float aim=.076+.017*amplitude*cos(time*1.76)+.49*withdraw;
        vec3 h=normalize(mix(body[1],normalize(high+cameraLook*aim),take));
        vec3 side=mix(-body[0],across,take);
        vec3 outwards=normalize(cross(side,h));
        mat3 paperBasis=mat3(cross(h,outwards),h,outwards);
        float dist=max(.14,.077*max(lens.x,lens.y));
        vec3 home=cameraEye+cameraLook*dist+cameraUp*(-.004+.0018*amplitude*sin(time*1.83));
        home+=withdraw*(cameraUp*(-.302-.113*dist)-.086*cameraRight-.037*cameraLook);
        // Once the sheet clears the nip it moves independently of the body.
        vec3 origin=mix(slot,home,take)+4.*take*(1.-take)*(cameraUp*.136-cameraRight*.103);
        float slide=${thumbSlide};
        if(gripLeft){
          // Raise the curled fingers before crossing the camera body.
          // The control dials stand 13 mm above the roller slot.
          float acrossLeft=1.-smoothstep(.721,.974,rollers.x);
          float lower=1.-smoothstep(.635,.794,rollers.x);
          float edge=(slide-.039)/.096;
          float curl=.004*edge*edge-.000572*edge-.000893;
          origin+=paperBasis*vec3(-.198*acrossLeft,slide-.205*lower,.023*acrossLeft+curl);
        }
        if(fx==${Fx.PrintCuff}){
          vec3 endPoint=cameraEye-cameraRight*.235-cameraUp*.373+cameraLook*.035;
          dressArm(origin+paperBasis*vec3(-.112,-.113,.047),endPoint,P${color(',N')});
        }else{
          if(fx==${Fx.PrintGrip}){${collectPrint}}else{
            // The pinch fixes the left margin. The free edge lags as
            // the sheet accelerates, then bows back on deceleration.
            float lever=max(0.,P.y+.036-slide);
            float bend=4.*amplitude*take*(1.-take)*(1.-2.*take)*lever;
            P.z+=bend*lever;
            P.y-=.66667*bend*bend*lever;
            ${color('N.yz+=vec2(-N.z,N.y)*(2.*bend);')}
          }
          P=origin+paperBasis*P;
          ${color('N=paperBasis*N;')}
        }
      }else if(fx==${Fx.CameraCuff}){
        vec3 endPoint=cameraEye+cameraRight*.295-cameraUp*.41+cameraLook*.038;
        dressArm(housing+body*vec3(-.129,.026,-.083),endPoint,P${color(',N')});
      }else{
        const mat3 unpose=mat3(-.157343,0.,-.987544, 0.,1.,0., .987544,0.,-.157343);
        vec3 local=unpose*(position-vec3(3.68,1.056,.307));
        float press=(finder.w>0.?1.:0.)*a*.0023;
        if(fx==${Fx.CameraGrip}){${holdCamera}}
        else if(local.y>.117 && length(local.xz-vec2(-.068,.012))<.010)local.y-=press;
        P=housing+body*local;
        ${color('N=body*unpose*N;')}
      }
    }
  }else `;
}

// Instant film is reflective. It receives the same directional irradiance
// and lens response as the rest of the room, including a passing headlight.
export const filmColor = `
 if(mat==${M.Print}&&fx==${Fx.InstantPrint}){
   vec3 dye=texture(positive,uv).rgb;
   vec2 gate=abs((uv-vec2(.5,.429166667))/vec2(.44,.36666667));
   if(max(gate.x,gate.y)<1.){
     // Compensate for viewing the scene through reflective stock twice.
     // Keep the black point, paper white and stamped margin unchanged.
     dye+=.225*dye*(1.-dye);
     if(rollers.z<1.){
       float density=rollers.z+.065*(.5-uv.y)+.018*(noise(uv*16.)-.5);
       float black=smoothstep(.03,.76,density);
       vec3 silver=vec3(.69,.754,.74);
       vec3 mono=vec3(dot(dye,vec3(.266,.596,.138)));
       dye=mix(silver,mix(mono,dye,smoothstep(.19,.95,density)),black);
     }
   }
   albedo=dye*dye*1.45;
 }else`;

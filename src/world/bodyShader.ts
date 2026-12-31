import { Fx } from './mesh';
import { beamArm } from './beamHandShader';

export function restArm(depthOnly: boolean) {
  return `
${beamArm(depthOnly)}
if(fx==${Fx.RestHand}||fx==${Fx.RestCuff}){
  if((pass!=0&&pass!=-3)||bodyGait.w<=3.||(pass==0&&cameraLook.y>-.16)||
      finder.x>.01||peek>.01||focus>.01){
    gl_Position=vec4(0.,0.,2.,1.);return;
  }
  float arriving=1.-smoothstep(3.,4.,bodyGait.w);
  float yaw=bodyBase.w;
  vec3 lateral=vec3(cos(yaw),0.,sin(yaw));
  vec3 ahead=vec3(lateral.z,0.,-lateral.x);
  vec3 wrist=bodyBase.xyz-(.134+.117*arriving)*lateral+(.133-.189*arriving)*ahead;
  wrist.y+=.089+.057*arriving+.044*sin(arriving*3.14159);
  vec3 across=normalize(lateral-.064*ahead);
  vec3 along=normalize(ahead+.064*lateral-vec3(0.,.229+.25*arriving,0.));
  mat3 palm=mat3(across,along,cross(across,along));
  if(fx==${Fx.RestCuff}){
    vec3 guide=bodyBase.xyz+vec3(0.,.171,0.)-.264*lateral-.068*ahead;
    dressArm(wrist+palm[2]*.026,guide,P${depthOnly ? '' : ',N'});
  }else{
    // Let the fingers settle independently onto the cloth. The wrist
    // and palm remain planted, with a small delayed curl at the tips.
    float digit=coord.x;
    if(digit>.5){
      float curl=smoothstep(.22,1.,coord.y);
      float lift=sin(1.37*time-.59*digit)+.36*sin(3.127*time+digit*.8);
      float reachOut=smoothstep(.93,1.,sin(.47*time-digit*.061));
      P.z+=curl*(1.-calm)*(.0011*(1.36+lift)+.0034*reachOut);
      P.y-=curl*curl*(1.-calm)*(.00082*lift+.0029*reachOut);
    }
    P=wrist+palm*P;
    N=palm*N;
  }
}else `;
}

// Reuse the planted legs and occupied hands in the moving light. Complete
// the silhouette with a head, neck and only the unoccupied arm(s). No
// head geometry participates in the player's camera, mirrors or bakes.
const actor = `
if(fx>=${Fx.Outline}&&fx<=${Fx.ShadowBody}){
  if(pass!=-3||bodyBase.y<.03||(fx==${Fx.ShadowL}&&beamWrist.w>.001)){
    gl_Position=vec4(0.,0.,2.,1.);return;
  }
  vec3 hips=vec3(cos(bodyBase.w),0.,sin(bodyBase.w));
  vec3 vertical=vec3(0.,1.,0.);
  vec3 headRight=normalize(vec3(cameraRight.x,0.,cameraRight.z));
  vec3 headForward=cross(vertical,headRight);
  vec3 sideAxis=normalize(mix(hips,headRight,.371));
  vec3 ahead=cross(vertical,sideAxis);
  float pitch=clamp(cameraLook.y*.79,-.755,.583);
  vec3 gaze=headForward*sqrt(1.-pitch*pitch)+vertical*pitch;
  vec3 headUp=cross(headRight,gaze);
  vec3 head=cameraEye-.093*headForward-.011*vertical;
  vec3 neck=head-.056*headUp;
  vec3 centre=mix(bodyBase.xyz+.328*vertical,cameraEye-.157*ahead-.195*vertical,.78);
  if(fx==${Fx.Outline}){
    P=head+headRight*P.x+headUp*P.y-gaze*(P.z-.093);
  }else if(fx==${Fx.ShadowBody}){
    vec3 base=centre-vertical*.115;
    P=mix(base,neck,P.y)+sideAxis*P.x-ahead*P.z;
  }else{
    bool left=fx==${Fx.ShadowL};
    bool cameraRaised=finder.x>.5&&finder.x<1.5;
    bool resting=bodyGait.w>3.&&finder.x<=.01&&peek<=.01&&focus<=.01;
    bool held=grip>.001||carafe>.001||cameraRaised;
    bool usingLeft=catTouch.w>.001||paneHand.x>.001||resting||(cameraRaised&&rollers.x>=.635);
    float side=left?-1.:1.;
    vec3 shoulder=centre+side*.19*sideAxis;
    // The advancing leg draws the opposite arm forward. With a load,
    // the free arm swings slightly wider to counter the extra weight.
    float stepLength=dot(soleLeft.xyz-soleRight.xyz,ahead);
    float seat=smoothstep(3.,4.,bodyGait.w);
    float overhang=.017*(1.-calm)*sin(1.62*time+.58*side);
    float swing=side*clamp(stepLength,-.839,.839)*.486*(1.-seat);
    float upperAngle=swing-.119+overhang;
    float foreAngle=.233+swing*.82+.108*abs(swing)+overhang;
    float openness=side*(.152+.13*abs(swing)+.091*float(left&&held));
    vec3 upper=normalize(ahead*sin(upperAngle)-vertical*cos(upperAngle)+sideAxis*openness);
    vec3 fore=normalize(ahead*sin(foreAngle)-vertical*cos(foreAngle)-sideAxis*openness*.28);
    if(seat>0.){
      vec3 lap=bodyBase.xyz+side*sideAxis*.154+ahead*.158+vertical*.124;
      vec3 joint=bodyBase.xyz+side*sideAxis*.253-ahead*.074+vertical*.19;
      upper=normalize(mix(upper,normalize(joint-shoulder),seat));
      fore=normalize(mix(fore,normalize(lap-joint),seat));
    }
    float t=-P.y;
    if(left?usingLeft:held){
      // Complete the upper sleeve to the existing moving cuff or elbow.
      // Collapse the proxy forearm into the seam where that arm begins.
      vec3 joint=bodyGait.xyz+headForward*(carafe>.001?.085:.023);
      if(left){
        joint=cameraEye-.194*hips-.068*vec3(hips.z,0.,-hips.x)-vertical*.177;
        if(cameraRaised)joint=cameraEye-cameraRight*.235-cameraUp*.373+cameraLook*.035;
        if(catTouch.w>.001)joint=cameraEye-.414*cameraRight+.122*headForward-.185*vertical;
        if(paneHand.x>.001){
          joint=cameraEye-.317*cameraRight-.044*headForward-.461*vertical;
          joint=mix(joint,clearSpot,.49*paneHand.x)-.107*vertical*paneHand.x;
        }
      }else if(cameraRaised)joint=cameraEye+cameraRight*.295-cameraUp*.41+cameraLook*.038;
      upper=(joint-shoulder)/.318;
      if(length(upper)<.15)upper=vec3(0.,-.16,0.);
      fore=upper;
      P.xz*=1.-smoothstep(.325,.379,t);
      t=min(.333,t);
    }
    float blend=smoothstep(.251,.387,t);
    vec3 axis=normalize(mix(upper,fore,blend));
    vec3 across=normalize(sideAxis-axis*dot(sideAxis,axis)+vec3(0.,.0001,0.));
    vec3 backAxis=cross(axis,across);
    P=shoulder+upper*min(t,.318)+fore*max(0.,t-.318)+across*P.x+backAxis*P.z;
  }
}else `;

// Evaluate the knee only when the view or projector can see the clothes.
export const dressBody = `
${actor}
if(fx>=${Fx.TrouserLeft}&&fx<=${Fx.Pullover}){
  if((pass!=-3&&(pass!=0||cameraLook.y>-.16||peek>.32||focus>.02))||bodyBase.y<.03||
      (fx!=${Fx.Pullover}&&blanket>.21)||
      (pass!=-3&&length(cameraEye.xz-bodyBase.xz)>.566)){
    gl_Position=vec4(0.,0.,2.,1.);return;
  }
  float yaw=bodyBase.w;
  vec3 lateral=vec3(cos(yaw),0.,sin(yaw));
  vec3 ahead=vec3(lateral.z,0.,-lateral.x);
  if(fx==${Fx.Pullover}){
    float t=smoothstep(.01,.47,P.y);
    vec3 centre=mix(bodyBase.xyz,cameraEye-(pass==-3?.162:.223)*ahead,t);
    centre.y=mix(bodyBase.y,cameraEye.y-.175,t);
    centre.y+=P.y-.49*t;
    centre+=ahead*(.019*(1.-smoothstep(.0,.12,P.y)));
    P=centre+lateral*P.x-ahead*P.z;
    N=lateral*N.x-ahead*N.z+vec3(0.,N.y,0.);
  }else{
    bool leftLeg=fx==${Fx.TrouserLeft};
    float side=leftLeg?-1.:1.;
    vec4 foot=leftLeg?soleLeft:soleRight;
    if(coord.y<-.6){
      mat2 shoe=mat2(cos(foot.w),sin(foot.w),-sin(foot.w),cos(foot.w));
      float swing=bodyGait.w*side;
      float tilt=swing>1.&&swing<=2.?-.114*sin((swing-1.)*6.283185):0.;
      mat2 roll=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt));
      P.yz=vec2(.078,0.)+roll*(P.yz-vec2(.078,0.));
      P.y=max(.0004,P.y);
      P.xz=shoe*P.xz;
      P+=foot.xyz;
      N.yz=roll*N.yz;
      N.xz=shoe*N.xz;
    }else{
      vec3 hip=bodyBase.xyz+lateral*(.093*side);
      vec3 ankle=foot.xyz+vec3(0.,.078,0.);
      vec3 axis=ankle-hip;
      float halfSpan=.5*length(axis);
      axis=normalize(axis);
      vec3 hinge=normalize(cross(axis,ahead+lateral*.168*side));
      vec3 knee=(hip+ankle)*.5+cross(hinge,axis)*sqrt(max(.0011,.414*.414-halfSpan*halfSpan));
      vec3 upper=knee-hip,lower=ankle-knee;
      float t=P.z,u=clamp((t-.815)/.37,0.,1.);
      vec3 path=hip+upper*t+(lower-upper)*(.185*u*u+max(0.,t-1.185));
      vec3 dir=normalize(mix(upper,lower,u));
      vec3 rise=cross(hinge,dir);
      P=path+hinge*P.x+rise*P.y;
      N=normalize(hinge*N.x+rise*N.y+dir*N.z);
    }
  }
}else `;

import { boarding, benchRig, boardVertex } from './boardingShader';
import { Fx, M } from './mesh';
import { platformHeight, railArcPoint, railArcSpeeds, railArcTimes } from './railEvents';

// Shared by the vertex deformation and the tile shader. The foot,
// contact shadow and wet imprint use the same path and support phase.
export const railMotion = `
const vec3 splice=vec3(${railArcPoint.join(',')});
float sparkAge(){
  return railTime-(railTime<7.?${railArcTimes[0]}:${railArcTimes[1]});
}
float collectorSpeed(){
  return railTime<7.?${railArcSpeeds[0]}:${railArcSpeeds[1]};
}
mat2 yawRail(float a){
  float c=cos(a),s=sin(a);
  return mat2(c,s,-s,c);
}
${boarding}
float distanceWalked(bool coat){
  float t=max(.0,railTime-(coat?7.54:8.39));
  float f=min(.52,t);
  return (coat?1.272:1.369)*(.5*f*f/.52+t-f);
}
// Move along a straight, a circular fillet, then the platform. Return
// the yaw about Y too, so both feet can be held fixed around the turn.
vec3 footpath(float d,bool coat){
  float r=coat?.65:.48, start=coat?1.45:.79, side=coat?1.:-1.;
  float a=clamp((d-start)/r,.0,1.57079633);
  float along=max(.0,d-start-1.57079633*r);
  return vec3(side*(1.98-r*(1.-cos(a))-along),-10.65+min(d,start)+r*sin(a),side*a);
}
// The ankle stays planted for 57 percent of a stride. Interpolate
// between fixed contacts over the swing. Return x,z,lift and yaw.
vec4 anklePose(float d,bool coat,float side){
  float stride=coat?1.27:1.355;
  float phase=fract(d/stride+(side>0.?.25:.75));
  float stepDist=d+stride*(.283-phase+smoothstep(.57,1.,phase));
  float lift=sin(clamp((phase-.57)/.43,.0,1.)*3.14159265);
  if(side<.0&&d<.25*stride){
    float first=4.*d/stride;
    stepDist=mix(-.084,.533*stride,smoothstep(.0,1.,first));
    lift=.73*sin(first*3.14159265);
  }
  vec3 root=footpath(stepDist,coat);
  vec2 foot=root.xy+yawRail(root.z)*vec2(.092*side,.0);
  return vec4(foot,lift,root.z);
}
`;

export const railRig = `
${railMotion}
// A two-link knee solve keeps both calves at a consistent length on
// the turn. Smooth only in the seam of the trousers over the kneecap.
void fitLeg(inout vec3 p,inout vec3 n,vec3 hip,vec3 heel,float side,float angle,float yaw,float lining){
  vec3 delta=heel-hip;
  vec3 axis=normalize(delta);
  vec3 forward=normalize(vec3(.0,axis.z,-axis.y));
  vec3 knee=(hip+heel)*.5+forward*sqrt(max(.0002,.427*.427-.25*dot(delta,delta)));
  vec3 shin=normalize(knee-heel), thigh=normalize(hip-knee);
  float blend=smoothstep(.414,.559,p.y);
  vec3 up=normalize(mix(shin,thigh,blend));
  vec3 across=normalize(vec3(up.y,-up.x,.0));
  mat3 basis=mat3(across,up,cross(across,up));
  float h=(p.y-.084)/.405;
  vec3 axisPoint=h<1.?mix(heel,knee,h):mix(knee,hip,h-1.);
  float cuff=1.-smoothstep(.102,.183,p.y);
  vec3 leg=axisPoint+basis*vec3(p.x-.092*side,.0,p.z);
  // Compress the hidden upper folds into the lining of the raincoat.
  leg.z*=1.-lining*smoothstep(.668,.762,p.y);
  vec3 boot=p-vec3(.092*side,.084,.0);
  mat2 pitch=yawRail(angle);
  boot.yz=pitch*boot.yz;
  vec3 toe=n;
  toe.yz=pitch*toe.yz;
  mat2 sole=yawRail(yaw);
  boot.xz=sole*boot.xz;
  toe.xz=sole*toe.xz;
  p=mix(leg,heel+boot,cuff);
  n=normalize(mix(basis*n,toe,cuff));
}
void stepLeg(inout vec3 p,inout vec3 n,vec3 root,vec3 hips,float d,bool coat,float side){
  vec4 plant=anklePose(d,coat,side);
  vec3 heel=vec3(.0,.084+.117*plant.z,.0);
  heel.xz=transpose(yawRail(root.z))*(plant.xy-root.xy);
  vec3 hip=hips+vec3(.092*side,.893,.0);
  fitLeg(p,n,hip,heel,side,plant.z*.36,plant.w-root.z,.39);
}
${benchRig}
void leaveTrain(inout vec3 p,inout vec3 n,float bone,bool coat){
  float d=distanceWalked(coat);
  vec3 root=footpath(d,coat);
  float phase=6.2831853*(d/(coat?1.27:1.355)+.25);
  float stride=cos(phase), weight=sin(phase);
  float small=1.-calm;
  vec3 hips=vec3(.027*weight,-.022-.023*cos(2.*phase),.0);
  float side=sign(bone);
  if(abs(bone)==1.){
    stepLeg(p,n,root,hips,d,coat,side);
  }else{
    // The wrist extends the shaft, then the spring opens the ribs.
    // Lift above the crown of the head before settling into the wind.
    float reach=smoothstep(1.11,1.87,d)-.91*smoothstep(2.19,2.77,d);
    float open=smoothstep(1.852,2.202,d);
    float raise=.138*reach;
    float pole=.498+.427*smoothstep(1.22,1.84,d);
    vec3 hand=vec3(.208,1.134+raise,.297);
    if(bone>=4.){
      if(bone==4.){
        // The spring carries the fabric slightly beyond its final
        // tension. Motion dies out at the ferrule and at each rib.
        float recoil=max(.0,d-2.147);
        float flutter=small*open*sin(28.*recoil)*exp(-9.7*recoil);
        float hem=smoothstep(.219,.573,coord.y);
        float pull=sin(p.x*14.+p.z*8.6+railTime*3.1)*small*weather.z;
        float billow=hem*open*(.046*flutter+.039*pull);
        p.y=mix(-.781*coord.y,p.y,open)+pole+billow;
        if(int(kind)==${M.Cloth}){
          vec3 fold=normalize(vec3(p.x,.011,p.z));
          n=normalize(mix(fold,n,open));
        }
        p.xz*=mix(.081,1.,open)+.024*flutter;
      }else if(p.y>0.)p.y*=pole/.926;
      float tilt=open*(.20+small*(.024*weight+.09*weather.z));
      mat2 lean=yawRail(tilt);
      p.xy=lean*p.xy;
      n.xy=lean*n.xy;
      mat2 billow=yawRail(-.15*open);
      p.yz=billow*p.yz;
      n.yz=billow*n.yz;
      p+=hand;
    }else if(abs(bone)==2.||bone== -6.){
      if(coat&&side>0.)p.y+=raise*smoothstep(.029,.213,p.z);
      else{
        float swing=side*stride*(side<0.&&!coat?.143:.316);
        mat2 arm=yawRail(swing);
        if(bone== -6.){
          vec2 grip=vec2(.795,.091);
          vec2 wrist=vec2(1.398,.0)+arm*(grip-vec2(1.398,.0));
          mat2 lag=yawRail(.067*stride-.114*weight);
          p.yz=wrist+lag*(p.yz-grip);
          n.yz=lag*n.yz;
        }else{
          p.yz=vec2(1.398,.0)+arm*(p.yz-vec2(1.398,.0));
          n.yz=arm*n.yz;
        }
      }
    }else if(bone==3.){
      // The commuters glance towards one another as their paths cross.
      float glance=small*smoothstep(9.84,10.64,railTime)*(1.-smoothstep(11.02,11.38,railTime));
      // Positive in both local frames. They face opposite directions,
      // so each glances over the same shoulder towards the other.
      mat2 turn=yawRail((coat?.39:.49)*glance+.19*small*sin(root.z*2.));
      p.xz=turn*p.xz;
      n.xz=turn*n.xz;
      mat2 duck=yawRail(coat?.029+.17*reach:.19-.16*glance);
      p.yz=vec2(1.49,.0)+duck*(p.yz-vec2(1.49,.0));
      n.yz=duck*n.yz;
    }
    float shoulder=abs(bone)>=2.?1.:smoothstep(.765,1.414,p.y);
    mat2 twist=yawRail(.078*stride*shoulder);
    p.xz=twist*p.xz;
    n.xz=twist*n.xz;
    p.x-=shoulder*weight*.017;
    p.z+=shoulder*(coat?.021:.058);
    if(bone==.0&&p.y<.949){
      float loose=1.-smoothstep(.742,.949,p.y);
      float knee=stride*clamp(p.x*7.9,-1.,1.);
      p.z+=loose*(.057*knee+.137*p.z-.011*small*weight);
      p.y+=loose*(.023*max(.0,knee)+.009*cos(p.x*41.));
    }
    p+=hips;
  }
  mat2 face=yawRail(root.z);
  p.xz=root.xy+face*p.xz;
  n.xz=face*n.xz;
  p.y+=${platformHeight};
  // The coach is an interior-mapped solid. Fit only the parts still
  // behind its threshold into the recess between glass and sliding
  // door leaves, along each sightline to preserve perspective.
  if(p.z< -10.219){
    float z=-10.219-.067*(1.-exp((p.z+10.219)/.067));
    p=eye+(p-eye)*((z-eye.z)/(p.z-eye.z));
  }
}
// Each spark is a short exposure of a ballistic path, facing the viewer.
// The particles cool independently and die on the wet carriage roof.
bool sparkTrail(inout vec3 p, inout vec3 tint){
  float seed=fract(dot(position,vec3(3.71,2.31,7.53)));
  float t=sparkAge()-seed*.103;
  float life=.148+.615*fract(seed*5.87);
  if(calm>.5||power.x<.02||t<0.||t>life)return false;
  float age=max(.0,t-.021*coord.y);
  vec3 vel=position;
  vel.x+=collectorSpeed()*.39;
  p=splice+age*vel;
  p.x+=seed*.103*collectorSpeed();
  p.y-=4.905*age*age;
  vec3 lateral=normalize(cross(eye-p,vel-vec3(.0,9.81*age,.0)));
  p+=lateral*(coord.x-.5)*(.017+.014*seed);
  if(p.y<.32)p.y=.32;
  float cool=t/life;
  tint*=vec3(1.,.98-.74*cool,.99-.91*cool)*(1.-.84*cool*cool);
  return true;
}
`;

export const railVertex = (depthOnly: boolean) => `
  }else if(fx==${Fx.Collector}||fx==${Fx.Headlamp}){
    P.x+=train;
    if(fx==${Fx.Collector}&&P.y>1.17){
      float dip=mechanism.z*smoothstep(1.17,2.45,P.y);
      P.y-=.059*dip*(1.-smoothstep(.0,1.,abs(P.x-splice.x)));
    }
  }else if(fx==${Fx.MetalSpark}){
    vec3 tint=color;
    if(!sparkTrail(P,tint)){gl_Position=vec4(0.,0.,2.,1.);return;}
    ${depthOnly ? '' : 'C=tint;'}
  ${boardVertex(depthOnly)}
  }else if(fx==${Fx.Courier}||fx==${Fx.Traveller}){
    bool coat=fx==${Fx.Courier};
    if(railTime<7.21||railTime>21.91){gl_Position=vec4(0.,0.,2.,1.);return;}
    vec3 faceNormal=normal;
    leaveTrain(P,faceNormal,coord.x,coat);
    ${depthOnly ? '' : `
    N=faceNormal;
    if(mat==${M.Cloth} && (coord.x==4. || (coord.x!=3. && max(C.r,C.b)>.31))){
      // Change the coats on passing services, leaving skin, hair and
      // hardware alone. Dye variants share the material's own value.
      float service=mod(floor((time-railTime+31.5)/63.),3.);
      if(service==1.)C=mix(C,C.bgr,.77);
      if(service==2.)C=mix(C,C.gbr,.59);
    }`}
`;

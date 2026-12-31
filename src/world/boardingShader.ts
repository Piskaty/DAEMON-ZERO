import { seat, riderJoint, handover, seatHeight } from './benchSeat';
import { platformHeight } from './railEvents';
import { Fx, M } from './mesh';

// Shift the waiting passenger's cycle at second 17. The departing train
// completely covers their bench then. Inside the carriage, continue to use
// that train's own clock right through to the far maintenance shed.
export const boarding = `
float passengerClock(){
  return railTime<${handover.reset}.?railTime:railTime-63.;
}
float passengerStyle(float service){
  // The uncorrected service and the Continuity Lease stoppage must
  // keep their empty bench, even when the clock is held at the stop.
  if(op<=1.||op==15.||fixedSign<.95||power.x<.001)return .0;
  float m=mod(service,5.);
  return m==1.||m==4.?1.:m==2.?2.:.0;
}
float passengerRun(){
  return floor((time-passengerClock()+31.5)/63.);
}
float standTime(){
  return passengerClock()+.394*step(1.5,passengerStyle(passengerRun()));
}
float onPhone(float t){
  return 1.-smoothstep(-4.27,-3.18,t);
}
// After a mark appears on the departure board, the reader follows it
// back to the window and raises the phone. The arrival takes precedence.
float lookUp(float t){
  float age=relayImage.z;
  return relayImage.x*smoothstep(.27,.97,age)*(1.-smoothstep(5.2,6.3,age))*
    (1.-smoothstep(-5.71,-3.6,t))*(1.-.84*calm);
}
float pointPhone(float t){
  float age=relayImage.z;
  return (1.-calm)*relayImage.x*smoothstep(.78,1.77,age)*(1.-smoothstep(4.84,5.88,age))*
    (1.-smoothstep(-5.42,-3.95,t));
}
float getUp(float t){
  return smoothstep(-2.31,-.92,t);
}
float leanForward(float t){
  return smoothstep(-3.1,-2.31,t);
}
// The heels leave the ground in turn. Locate the start and end of
// each step in world space so the stance foot never slips.
vec2 benchPath(float u){
  return mix(vec2(${seat.x},${seat.sole}),vec2(${seat.door},${seat.edge}),u);
}
vec4 boardingFoot(float t,float side){
  bool first=side<.0;
  float phase=smoothstep(first?-.84:-.34,first?-.37:.16,t);
  float last=smoothstep(first?.19:.72,first?.69:1.26,t);
  float u=mix(.0,first?.271:.654,phase);
  u=mix(u,first?1.034:.966,last);
  float swing=phase-last;
  float lift=sin(3.14159265*swing);
  float yaw=.93*swing-.147*side;
  vec2 foot=benchPath(u)+yawRail(yaw)*vec2((.138-.033*phase)*side,.0);
  return vec4(foot,.109*lift,yaw);
}
vec3 boardingHip(float t) {
  float rise=getUp(t);
  float stage=smoothstep(-.86,1.29,t);
  vec2 path=benchPath(stage);
  path.y-=(${seat.sole-seat.z}-.041*leanForward(t))*(1.-rise);
  path.x+=.028*sin(2.*stage*6.2831853);
  float phase=clamp((t+.855)/2.13,.0,1.);
  float support=sin(phase*3.14159265)*(.61+.39*cos((t-.17)*11.77));
  float height=.543+.348*rise-.052*support;
  return vec3(path.x,height,path.y);
}
`;

// Four joint groups and a phone prop in the standing rest pose.
// The passenger folds forward for .79 seconds before leaving the seat,
// then rises over 1.39 seconds with the heels held in place.
export const benchRig = `
mat3 alignSleeve(vec3 up){
  vec3 x=normalize(vec3(1.,.0,.0)-up*up.x);
  return mat3(x,up,cross(x,up));
}
void readPhone(inout vec3 p,inout vec3 n,float bone,float read,float phase,mat2 lean,float rise,float hipY,float t){
  float side=sign(bone);
  float bend=sin(6.2831853*phase*2.)*side;
  vec3 shoulder=vec3(.204*side,1.392,.0);
  vec3 loose=vec3(.244*side,.811+.024*abs(bend),.063+.138*bend);
  vec3 braced=vec3(.248*side,.596+.041*side-hipY,.118+.031*side);
  braced.yz=vec2(.893,.0)+transpose(lean)*braced.yz;
  loose=mix(braced,loose,smoothstep(.03,.46,rise));
  vec3 holding=vec3(.074*side,1.183+.013*side,.28+.012*sin(time*.89)*(1.-calm));
  float photo=pointPhone(t);
  holding=mix(holding,vec3(.069*side-.082,1.524+.009*side,.386),photo);
  vec3 wrist=mix(loose,holding,read);
  wrist.z+=read*(1.-read)*.358;
  vec3 axis=normalize(wrist-shoulder);
  vec3 guide=vec3(.34*side,-.51,-.89);
  vec3 elbowDir=normalize(guide-axis*dot(guide,axis));
  vec3 crook=.5*(shoulder+wrist)+elbowDir*sqrt(max(.0002,.299*.299-.25*dot(wrist-shoulder,wrist-shoulder)));
  mat3 lower=alignSleeve(normalize(crook-wrist));
  if(bone==7.){
    mat2 tilt=yawRail(.51*read-.22-.73*photo);
    p.yz=tilt*p.yz;
    n.yz=tilt*n.yz;
    mat2 twistPhone=yawRail((1.-read)*1.44+.06+.17*photo);
    p.xz=twistPhone*p.xz;
    n.xz=twistPhone*n.xz;
    p+=wrist+lower*vec3(-.031-.021*read,-.066,.022);
    return;
  }
  mat3 upper=alignSleeve(normalize(shoulder-crook));
  vec3 local=p-vec3(.204*side,1.095,.0);
  float a=smoothstep(1.054,1.142,p.y);
  p=crook+mix(lower*local,upper*local,a);
  n=normalize(mix(lower*n,upper*n,a));
}
void waitAtBench(inout vec3 p,inout vec3 n,float bone){
  float t=standTime();
  float read=onPhone(t);
  float rise=getUp(t);
  float phase=smoothstep(-.86,1.29,t);
  vec3 root=boardingHip(t);
  float changeYaw=.929*(smoothstep(-1.09,-.248,t)-smoothstep(.41,1.384,t));
  mat2 face=yawRail(changeYaw);
  if(abs(bone)==1.){
    float side=sign(bone);
    vec4 plant=boardingFoot(t,side);
    vec2 foot=transpose(face)*(plant.xy-root.xz);
    vec3 heel=vec3(foot.x,.084+plant.z,foot.y);
    vec3 hip=vec3(.092*side,root.y,.0);
    fitLeg(p,n,hip,heel,side,plant.z*3.,plant.w-changeYaw,.0);
  }else{
    float head=bone==3.?1.:.0;
    float up=leanForward(t);
    float sway=(1.-calm)*sin(time*1.467);
    float angle=.099+.131*read+.663*up-.71*rise+.008*sway;
    mat2 lean=yawRail(angle);
    if(abs(bone)==2.||bone==7.)readPhone(p,n,bone,read,phase,lean,rise,root.y,t);
    if(head>.5){
      float follow=smoothstep(-4.82,-3.88,t)*(1.-smoothstep(1.397,2.4,t));
      float answer=lookUp(t);
      mat2 nod=yawRail(.286*read-.47*(up-rise)-.584*answer-.117*follow);
      p.yz=vec2(1.493,.03)+nod*(p.yz-vec2(1.493,.03));
      n.yz=nod*n.yz;
      mat2 look=yawRail(.692*follow-.61*changeYaw+.219*answer+.037*read*sway);
      p.xz=look*p.xz;
      n.xz=look*n.xz;
    }
    p.yz=lean*(p.yz-vec2(.893,.0));
    n.yz=lean*n.yz;
    p.y+=root.y;
    p.x+=.019*sin(2.*phase*6.2831853);
  }
  p.xz=root.xz+face*p.xz;
  n.xz=face*n.xz;
  // Compress the trouser folds against the boards as the rider rolls
  // over the front of the seat. The heels are clear of the leading edge.
  float support=(1.-smoothstep(-14.138,-14.121,p.z))*smoothstep(.306,.365,p.y);
  p.y+=max(.0,${seatHeight}-p.y)*support;
  p.y+=${platformHeight};
}
`;

export const boardVertex = (depthOnly: boolean) => `
  }else if(fx==${Fx.Traveller}&&coord.x>=${riderJoint - 2}.){
    float style=passengerStyle(passengerRun());
    if(style==.0||passengerClock()>${handover.covered}){gl_Position=vec4(0.,0.,2.,1.);return;}
    float bone=coord.x-${riderJoint}.;
    vec3 facing=normal;
    waitAtBench(P,facing,bone);
    ${depthOnly ? '' : `
    N=facing;
    uv=vec2(bone,.0);
    if(style==2.&&mat==${M.Cloth}&&bone!=3.&&C.g>.31)C=vec3(.473,.179,.149);
    `}
`;

export const benchShade = `
  if(P.z< -12.61){
    // Cool overhead light on the shoulders. The screen lights up the
    // beard and cuffs, then falls away as the commuter lowers the phone.
    float read=onPhone(standTime());
    float high=smoothstep(.89,1.459,restP.y);
    vec3 canopy=vec3(.37,.658,.79)*lit;
    float top=.11+.57*sat(n.y+.28*n.z);
    colour+=canopy*albedo*top*(.43+.75*high);
    float trim=.053*pow(1.-sat(dot(v,n)),2.);
    colour+=canopy*trim;
    float alert=lookUp(standTime());
    vec3 screen=mix(vec3(.073,.159,.178),vec3(.133,.082,.043),alert);
    vec3 board=mix(vec3(.138,.069,.021),vec3(.037,.129,.15),fixedSign);
    float panel=lit*sat(dot(n,normalize(vec3(-.281,.42,.71))));
    colour+=board*panel*(.063+.57*high)*(.53+.9*albedo);
    if(uv.x==.0){
      float shell=smoothstep(.923,1.111,restP.y);
      float crease=abs(fract(restP.y*8.46+restP.x*.27+.483)-.5);
      colour*=.69+.41*smoothstep(.014,.148,crease)*shell;
      colour+=screen*read*exp(-length(restP-vec3(.0,1.205,.151))*7.);
    }
    if(uv.x==3.){
      float rib=abs(sin(restP.x*298.+restP.z*58.+restP.y*16.));
      float wool=smoothstep(1.649,1.667,restP.y);
      colour*=1.+wool*(rib-.52)*.36;
      float cheek=smoothstep(.061,.144,restP.z)*(1.-smoothstep(1.517,1.672,restP.y));
      colour+=screen*read*cheek*(.32+.41*sat(-n.y));
      colour+=vec3(.174,.062,.032)*cheek*(.18+.62*panel);
      float hem=exp(-92.*abs(restP.y-1.653));
      float band=step(1.657,restP.y)*step(restP.y,1.697);
      if(mat==${M.Cloth}){
        float beard=1.-smoothstep(1.62,1.649,restP.y);
        float fibre=noise(restP.xy*vec2(212.,89.));
        colour*=1.-beard*(.59+.24*fibre);
      }
      colour*=1.-.68*hem-.21*band;
      colour+=vec3(.214,.073,.018)*wool*(.33+.67*top)*lit*(1.-.61*band);
    }
    if(abs(uv.x)==2.&&restP.y<.883){
      colour+=screen*.46*read*(1.-smoothstep(.74,.883,restP.y));
    }
    if(uv.x==7.){
      // A single, low focus light after the final stroke. No pulse
      // when the player has opted out of motion or the rider is moving.
      float scanned=min((relayImage.z-1.92)*2.1,relayImage.w);
      float pulse=pointPhone(standTime())*smoothstep(.23,.58,scanned)*(1.-smoothstep(.62,1.,scanned));
      float spot=length(restP.xy-vec2(.002,.057));
      colour+=screen*.36*read;
      colour+=vec3(.89,.97,1.)*pulse*(8.1*exp(-spot*193.)+.29*exp(-spot*31.));
    }
  }
`;

// Local coach coordinates let the same rider walk through the far
// doorway and clear the threshold before the signal. Their knitted
// cap and day pack are visible as the carriages start moving again.
export const enterTrain = `
 if(car==2.&&passengerStyle(service)>.0&&clock>=${handover.covered}){
   float walk=smoothstep(${handover.depart},${handover.aisle},clock);
   float clear=smoothstep(10.73,${handover.clear},clock);
   float depth=mix(${-seat.edge-10.33},.947,walk);
   vec2 inCar=origin-ray*depth;
   float entrant=-2.+1.093*clear+.059*walk+.64*sway;
   vec2 body=inCar-vec2(entrant,.0);
   bool through=depth<1.94||opposite<.374*doors;
   if(through&&abs(body.x)<.461){
     float stepIn=.57*walk+.43*clear;
     cabin=passenger(cabin,body,.67,true,stepIn,t,aa,passengerStyle(service));
   }
 }
`;

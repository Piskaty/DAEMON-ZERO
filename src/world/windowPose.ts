import { Fx } from './mesh';

// Apply these transforms before the world-space pane basis. The index
// finger is the pivot. The wrist moves back to let the other fingertips
// fold into the palm without travelling through the glass.
export const windowPose = `
mat2 fingerBend(float radiansDown) {
  float c=cos(radiansDown),s=sin(radiansDown);
  return mat2(c,-s,s,c);
}
vec3 windowAnchor(float trace) {
  return mix(vec3(.003,.161,0.),vec3(.0286,.171,.0021),trace);
}
vec3 windowWrist(float trace) {
  vec3 p=vec3(0.,0.,.046)-windowAnchor(trace);
  p.yz=fingerBend(.71*trace)*p.yz;
  return p;
}
void curlJoint(inout vec3 p,inout vec3 n,vec2 pivot,float angle) {
  mat2 r=fingerBend(angle);
  p.yz=pivot+r*(p.yz-pivot);
  n.yz=r*n.yz;
}
void poseWindowHand(inout vec3 p,inout vec3 n,vec2 tag,float trace) {
  if(tag.x>1.5 && tag.x<4.5){
    // Curl in distal-to-proximal order. Three overlapping weight bands
    // keep the skin continuous and the nails rigid through the motion.
    bool little=tag.x>3.5;
    float root=little?.085:(tag.x>2.5?.091:.094);
    float lengthY=little?.068:(tag.x>2.5?.083:.089);
    float t=(p.y-root)/lengthY;
    float curl=trace*(.93+.052*(tag.x-2.));
    curlJoint(p,n,vec2(root+.729*lengthY,.0091),.68*curl*smoothstep(.66,.811,t));
    curlJoint(p,n,vec2(root+.479*lengthY,.0112),1.16*curl*smoothstep(.36,.581,t));
    curlJoint(p,n,vec2(root,.0166),1.01*curl*smoothstep(-.075,.15,t));
  }else if(tag.x>4.5){
    float opposition=trace*smoothstep(.028,.062,p.y);
    mat2 bend=fingerBend(.66*opposition);
    p.xz=vec2(.031,.029)+bend*(p.xz-vec2(.031,.029));
    n.xz=bend*n.xz;
    curlJoint(p,n,vec2(.071,.011),.41*trace*smoothstep(.064,.079,p.y));
  }
  p-=windowAnchor(trace);
  mat2 tilt=fingerBend(.71*trace);
  p.yz=tilt*p.yz;
  n.yz=tilt*n.yz;
  // The pane is rigid. Compress just the outer millimetres of pulp.
  p.z=max(0.,p.z);
}
void dressWindowCuff(vec3 wrist,vec3 elbowL,inout vec3 p,inout vec3 n) {
  // The cuff is a fixed physical length. Excess arm length is absorbed
  // in the loose cloth above the rib, with stronger folds in flexion.
  vec3 axis=elbowL-wrist;
  float span=max(.086,length(axis));
  float t=p.z;
  float rib=.054/span;
  float u=t<.14?t*rib/.14:rib+(t-.14)*(1.-rib)/.86;
  vec3 bow=vec3(0.,-.024,.009)*smoothstep(.07,.31,span);
  vec3 dir=normalize(axis+bow*(4.-8.*u)+vec3(0.,0.,.00001));
  vec3 side=normalize(cross(dir,abs(dir.y)<.96?vec3(0.,1.,0.):vec3(0.,0.,1.)));
  vec3 rise=cross(side,dir);
  vec2 radial=p.xy/max(.0001,length(p.xy));
  float band=smoothstep(.112,.209,t)*(1.-smoothstep(.78,.97,t));
  float extent=band*mix(.086,.042,smoothstep(.19,.57,span));
  float seam=sin(t*39.+radial.x*1.72+radial.y*.97);
  float drape=extent*(seam+.39*sin(t*63.-radial.x*.86));
  u+=band*(.019*radial.x-.026*radial.y)*sin(11.*t+.37);
  vec2 section=p.xy*vec2(.924+drape,1.008+drape*.71);
  p=wrist+axis*u+bow*(4.*u*(1.-u))+side*section.x+rise*section.y;
  n=normalize(side*n.x*1.08+rise*n.y+dir*n.z/max(.19,span));
}
`;

export const touchPaneVertex = `
  float extension=paneHand.x;
  float curl=paneHand.y;
  vec3 lateral=cameraRight;
  vec3 aim=vec3(lateral.z,0.,-lateral.x);
  vec3 start=cameraEye-.295*lateral+.127*aim-vec3(0.,.425,0.);
  vec3 touch=mix(start,clearSpot,extension);
  touch.y+=.36*extension*(1.-extension);
  float twist=paneHand.z-.36*(1.-extension);
  float cs=cos(twist),sn=sin(twist);
  mat3 palm=mat3(cs,sn,0.,-sn,cs,0.,0.,0.,1.);
  if(fx==${Fx.WindowHand}){
    poseWindowHand(P,N,uv,curl);
    P.z=max(0.,P.z-.0021*paneHand.w*extension);
    P=touch+palm*P;
    N=palm*N;
  }else{
    vec3 elbowL=cameraEye-.317*lateral-.044*aim-vec3(0.,.461,0.);
    vec3 wrist=touch+palm*windowWrist(curl);
    // The lower arm leads the shoulder on a long reach.
    elbowL+=.49*extension*(wrist-elbowL);
    elbowL.y-=.107*extension;
    dressWindowCuff(wrist,elbowL,P,N);
  }
`;

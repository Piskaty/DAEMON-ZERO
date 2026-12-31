import { Fx } from './mesh';

// The same vertex program positions the hand in the main view and the
// physical lens depth pass. Use the player's head axes in both views.
export const beamPose = `
mat3 beamPalm(){
  vec3 lateral=cameraRight;
  vec3 ahead=vec3(lateral.z,0.,-lateral.x);
  vec3 across=lateral*cos(beamGesture.y)-ahead*sin(beamGesture.y);
  vec3 forward=vec3(across.z,0.,-across.x);
  vec3 along=vec3(0.,cos(beamGesture.z),0.)+forward*sin(beamGesture.z);
  float c=cos(beamGesture.w),s=sin(beamGesture.w);
  return mat3(c*across+s*along,c*along-s*across,cross(across,along));
}
void poseBeamHand(inout vec3 p,inout vec3 n, float id) {
  float pinch=beamGesture.x;
  float open=smoothstep(.22,.96,beamWrist.w);
  if(id>.5&&id<4.5){
    bool index=id<1.5,little=id>3.5;
    float root=index?.093:little?.085:id<2.5?.094:.091;
    float axis=index?.0295:little?-.0287:id<2.5?.0094:-.0109;
    float span=index?.082:little?.068:id<2.5?.089:.083;
    float t=(p.y-root)/span;
    // Remove the relaxed arch of the finger resting on the thigh. This
    // leaves a gently curved phalanx to carry the knuckles and nail.
    float bow=.004+.0012*id;
    float phase=3.141593*clamp(t,0.,1.);
    p.z-=bow*sin(phase);
    n.y+=cos(phase)*bow*3.141593/span*n.z*smoothstep(-.01,.023,t);
    n=normalize(n);
    bool ear=index||little;
    float close=smoothstep(.069*(id-1.),.765+.058*(id-1.),pinch);
    float follow=.034*(1.-calm)*sin(1.71*time+id*1.73);
    float curl=mix(.41,.049+id*.008,open);
    curl+=close*(ear?(index?.247:.127)+follow:.947);
    // Bend distal to proximal, allowing the proximal joints to close
    // slightly later. The index and little finger outline the ears.
    curlJoint(p,n,vec2(root+.731*span,.0091),.681*curl*smoothstep(.66,.823,t));
    curlJoint(p,n,vec2(root+.478*span,.0113),1.273*curl*smoothstep(.362,.591,t));
    curlJoint(p,n,vec2(root,.0166),.908*curl*smoothstep(-.081,.169,t));
    float spread=index?.229:little?-.251:id<2.5?.069:-.091;
    float ears=index?.068:little?-.017:id<2.5?-.035:.031;
    float angle=mix(spread*open,ears,close)*smoothstep(-.046,.17,t);
    mat2 fan=fingerBend(angle);
    p.xy=vec2(axis,root)+fan*(p.xy-vec2(axis,root));
    n.xy=fan*n.xy;
  }else if(id>4.5){
    // Thumb folds across the two flexed fingers, closing the chin.
    float close=smoothstep(.158,.97,pinch);
    float distal=smoothstep(.066,.085,p.y);
    float base=smoothstep(.026,.06,p.y);
    curlJoint(p,n,vec2(.079,.014),(.16+.48*close)*distal);
    curlJoint(p,n,vec2(.043,.021),.358*close*base);
    mat2 opposition=fingerBend((.162+1.075*close)*base);
    p.xz=vec2(.024,.022)+opposition*(p.xz-vec2(.024,.022));
    n.xz=opposition*n.xz;
    mat2 spread=fingerBend((.189*open-.308*close)*base);
    p.xy=vec2(.023,.031)+spread*(p.xy-vec2(.023,.031));
    n.xy=spread*n.xy;
  }
}
`;

export function beamArm(depthOnly: boolean) {
  return `
if((fx==${Fx.RestHand}||fx==${Fx.RestCuff})&&beamWrist.w>.001){
  if(pass!=0&&pass!=-3){gl_Position=vec4(0.,0.,2.,1.);return;}
  vec3 wrist=beamWrist.xyz;
  if(fx==${Fx.RestCuff}){
    vec3 guide=cameraEye-.345*cameraRight-.526*vec3(0.,1.,0.);
    dressArm(wrist,guide,P${depthOnly ? '' : ',N'});
  }else{
    mat3 palm=beamPalm();
    poseBeamHand(P,N,coord.x);
    P=wrist+palm*(P-vec3(0.,0.,.026));
    N=palm*N;
  }
}else `;
}

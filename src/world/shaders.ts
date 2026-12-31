import { cameraVertex, filmColor } from './printRig';
import { pourJet } from './carry';
import { dressBody, restArm } from './bodyShader';
import { beamPose } from './beamHandShader';
import { spillVertex } from './spillShader';
import { projectionHaze, projectionLight, projectorObjective } from './projectionLight';
import { brassExposure, coffeeDraft, dustPose, dustScatter, steamBend, steamScatter, ventilatorPose } from './ventilatorShader';
import { handsetGlass, handsetMotion } from './handset';
import { windowPose, touchPaneVertex } from './windowPose';
import { petVertex } from './catTouch';
import { returnSignal } from './returnSignal';
import { firstSwitch } from './keyLayout';
import { probeLighting } from './probe';
import { mirrorScale } from './reflections';
import { stormSky } from './stormSky';
import { crossBilateral, horizonAO, indirectVisibility } from './occlusion';
import { lampProjection, lampVisibility } from './softShadows';
import { gradeSize } from './filmStock';
import { strandRig } from './catStrandShader';
import { catShading, poseCat, shadeCat } from './catShader';
import { poseLinen } from './linenShader';
import { lightning, platformRadiance, windowLight } from './windowLight';
import { frameBlock } from './frameUniforms';
import { tapPose } from './sinkShader';
import { practicalProjection, practicalShadows, practicalShadowsFast } from './practicalShadows';
import { behindLens, stairLight } from './peephole';
import { Fx, M, Tile, tileSize } from './mesh';
import { carriageInterior } from './carriage';
import { railMotion, railRig, railVertex } from './railShader';
import { cabPosition, streets } from './streets';
import { rain } from './rain';
import { makeLighting, surfaceLightCore } from './lighting';
import { cafe, fan, shade, blinds, chairAngle, chairPivot, chairSlide, filament, headsetOrigin, lantern, speakerTravel } from './space';

// Shared UBO + camera + projection helpers. Space is right handed, Y up.
const frameHeader = `
precision highp float;
${frameBlock}
uniform highp int pass;
uniform mat4 secondaryCamera;
#define eye (pass==0?cameraEye:secondaryCamera[0].xyz)
#define front (pass==0?cameraLook:secondaryCamera[1].xyz)
#define rightV (pass==0?cameraRight:secondaryCamera[2].xyz)
#define upV (pass==0?cameraUp:secondaryCamera[3].xyz)
`;

const constants = `
const vec3 opal=vec3(${shade.join(',')});
const vec3 rotor=vec3(${fan.join(',')});
const vec3 coffeeHouse=vec3(${cafe.join(',')});
const vec3 bulbOrigin=vec3(${filament.first},${filament.height},${filament.z});
vec3 nearestBulb(float x){
 return bulbOrigin+vec3(${filament.step}*clamp(round((x-bulbOrigin.x)/${filament.step}),0.,9.),0.,0.);
}
`;

const projections = `
${practicalProjection}
vec4 windowPosition(vec3 p){
 float d=p.z+3.012;
 return vec4((p.x+.425*d)*.225,(p.y+.514*d-1.68)*.568,p.z*.301,1.);
}
${lampProjection}
`;

// Shared vertex position math between shaded and depth-only passes so
// invariant gl_Position matches bit-for-bit during Z-prepass (GL_EQUAL).
function buildVertex(depthOnly: boolean) {
  return `#version 300 es
${frameHeader}
${constants}
${projections}
invariant gl_Position;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 coord;
layout(location=3) in vec3 color;
layout(location=4) in float kind;
layout(location=5) in float groupId;
${depthOnly ? '' : `out vec3 P,N,C,restP;\nout vec2 uv;\nflat out int mat,fx;`}
${railRig}
${windowPose}
${beamPose}
vec3 graspHand(vec3 p,float grasp){
  if(coord.x>=2.){
    float delay=(coord.x-2.)*.074;
    float aperture=.65+.35*sin(min(1.,grasp)*3.14159);
    float loose=aperture*(1.-smoothstep(.49+delay*.67,.91+delay*.39,grasp));
    float hinge=loose*(.51*smoothstep(.0,4.,coord.y)+.78*smoothstep(4.,8.,coord.y));
    vec2 root=vec2(.121,-.016);
    float c=cos(hinge),s=sin(hinge);
    p.xz=root+mat2(c,s,-s,c)*(p.xz-root);
    p.y+=loose*(3.25-coord.x)*.006*smoothstep(.0,4.,coord.y);
  }else{
    // Thumb and nail descend together onto the top of the loop.
    float thumb=(1.-smoothstep(.09,.124,p.x))*smoothstep(.07,.101,p.y);
    p.yz+=vec2(.021,.017)*thumb*(1.-smoothstep(.28,.99,grasp));
  }
  return p;
}
// A relaxed wrist is already forward of the elbow. Begin and end the
// reach there rather than bringing the hand all the way behind the hip.
vec3 freeWrist(){
  vec3 ahead=vec3(cameraRight.z,0.,-cameraRight.x);
  float down=smoothstep(.57,.98,-cameraLook.y);
  return elbow+ahead*(.216-.231*down)-vec3(0.,.157,0.)+cameraRight*(.164*down);
}
void dressArm(vec3 wrist,vec3 endPoint,inout vec3 P${depthOnly ? '' : ',inout vec3 N'}) {
  if(int(groupId)==${Fx.Sleeve}||int(groupId)==${Fx.PourSleeve}||int(groupId)==${Fx.RestCuff}){
    // Two-bone solve. The elbow pole selects the outward, low solution.
    // Bring the shoulder forward at the end of a long reach.
    vec3 shoulder=bodyGait.xyz;
    if(int(groupId)==${Fx.RestCuff}){
      vec3 lateral=vec3(cos(bodyBase.w),0.,sin(bodyBase.w));
      shoulder=cameraEye-.194*lateral+vec3(-lateral.z,-2.61,lateral.x)*.068;
    }
    if(length(shoulder-cameraEye)>.55){
      shoulder=cameraEye+.194*cameraRight+vec3(-cameraRight.z,-2.61,cameraRight.x)*.068;
    }
    vec3 reachVector=wrist-shoulder;
    float span=max(.051,length(reachVector));
    vec3 aim=reachVector/span;
    float shift=clamp(span-.566,0.,.108);
    shoulder+=aim*shift;
    span-=shift;
    vec3 pole=endPoint-shoulder;
    if(int(groupId)==${Fx.PourSleeve}){
      // Gravity draws the elbow under the hand when the bail swings up.
      pole=mix(pole,vec3(.087,-.435,-.136),.86*smoothstep(.056,.373,carafe));
    }
    vec3 hinge=normalize(cross(aim,pole)+vec3(.00001,.00001,0.));
    vec3 flex=cross(hinge,aim);
    float along=.5*(span+(.324*.324-.289*.289)/span);
    float bow=sqrt(max(.0004,.324*.324-along*along));
    vec3 joint=shoulder+along*aim+bow*flex;
    vec3 fore=joint-wrist,upper=shoulder-joint;
    float t=position.z;
    vec2 radial=position.xy/max(.001,length(position.xy));
    float fold=smoothstep(.112,.27,t)*(1.-smoothstep(1.34,1.9,t));
    t+=fold*(.015*radial.x-.011*radial.y)*sin(11.*t+.37);
    // A tangent-continuous quadratic rounds the elbow. Keeping the same
    // hinge axis at every station prevents a twist when the wrist turns.
    float u=clamp((t-.737)/.526,0.,1.);
    vec3 axis=normalize(mix(fore,upper,u));
    vec3 path=wrist+fore*t+(upper-fore)*(.263*u*u+max(0.,t-1.263));
    // Let the rib follow the heel of the palm, which has a different
    // direction from the forearm when the wrist bends over the bail.
    if(t<.449&&(int(groupId)!=${Fx.RestCuff}||beamWrist.w>.001)){
      vec3 heel=vec3(.967,-.077,-.243);
      if(int(groupId)==${Fx.RestCuff}){
        heel=-beamPalm()[1];
      }else if(int(groupId)==${Fx.PourSleeve}){
        heel.yz=mat2(coffee.x,coffee.y,-coffee.y,coffee.x)*heel.yz;
      }else{
        heel=vec3(.243,-.077,.967);
        heel.yz=mat2(cos(tip),sin(tip),-sin(tip),cos(tip))*heel.yz;
        heel.xy=mat2(cos(mugDrain.x),sin(mugDrain.x),-sin(mugDrain.x),cos(mugDrain.x))*heel.xy;
        heel.xz=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*heel.xz;
      }
      float rib=1.-smoothstep(.007,.449,t);
      path+=rib*(heel*(t*.235-.006)-fore*t);
      axis=normalize(mix(axis,heel,rib));
      hinge=normalize(hinge-axis*dot(axis,hinge));
    }
    vec3 rise=cross(axis,hinge);
    // The inside of a bent elbow bunches as the outside stretches.
    // radial.y points along the outward bend in this transported frame.
    float bent=smoothstep(.04,1.63,1.-dot(normalize(fore),normalize(upper)));
    float crush=bent*smoothstep(.48,.98,t)*(1.-smoothstep(1.09,1.47,t));
    float slack=1.-crush*(.218+.61*radial.y);
    float bunch=fold*slack*(.047*sin(t*39.+radial.y*1.52+radial.x*.86)+.018*sin(63.*t-radial.x*1.4));
    vec2 cloth=position.xy*vec2(.92+bunch,1.03+bunch*.76)*(1.-.058*fold-.065*crush);
    P=path+hinge*cloth.x+rise*cloth.y;
    ${depthOnly ? '' : 'N=normalize(hinge*normal.x*1.08+rise*normal.y*.97+axis*normal.z*3.23);'}
    return;
  }
  // Bend a tube around the wrist-elbow axis. Skin its normals to each
  // cross-section instead of stretching a cylinder in world coordinates.
  float t=position.z;
  vec3 axis=endPoint-wrist;
  vec3 bend=vec3(0.,-.033,0.);
  float arc=length(axis);
  vec3 dir=normalize(axis+bend*(4.-8.*t));
  vec3 side=normalize(cross(dir,vec3(.001,1.,.0)));
  vec3 up=cross(side,dir);
  // Cloth gathers diagonally against the wrist as the arm flexes.
  vec2 radial=position.xy/max(.001,length(position.xy));
  float fold=smoothstep(.094,.162,t)*(1.-smoothstep(.65,.97,t));
  float bias=radial.x*.036+radial.y*.019;
  float s=clamp(t+fold*bias*sin(t*12.-.93),0.,1.);
  float gather=.056*fold*sin(39.*t+radial.y*1.52+radial.x*.86);
  vec2 shape=position.xy*(vec2(.9,1.04)+gather+fold*.048*radial.x*radial.y);
  P=wrist+axis*s+bend*(4.*s*(1.-s))+side*shape.x+up*shape.y;
  ${depthOnly ? '' : 'N=normalize(side*normal.x*1.11+up*normal.y*.96+dir*normal.z/max(.27,arc));'}
}
void main(){
 ${depthOnly ? 'vec3 P=position,N=normal;vec2 uv=coord;int mat=int(kind),fx=int(groupId);' : 'restP=position;P=position;N=normal;C=color;mat=int(kind);fx=int(groupId);uv=coord;'}
 if(fx!=0){
  if(((fx==16||fx==63)&&grip<=.001)||((fx==57||fx==64)&&carafe<=.001)||(fx==51&&stream<=.001)
      ||((fx==${Fx.WindowHand}||fx==${Fx.WindowCuff})&&max(catTouch.w,paneHand.x)<=.001)){
    gl_Position=vec4(0.,0.,2.,1.);return;
  }
  if(fx==${Fx.ProjectorSwitch}&&mat==${M.Enamel}){
    P.y-=.008*projector.z;
  }else if(fx==${Fx.GateCarrier}){
    if(lanternPitch.w<.001){gl_Position=vec4(0.,0.,2.,1.);return;}
    P.y+=lanternPitch.w;
  }else if(fx==${Fx.Objective}||fx==${Fx.ProjectorBarrel}){
    P+=lanternPitch.xyz;
  }else if(fx==${Fx.WindowHand}||fx==${Fx.WindowCuff}){
    ${petVertex}else{${touchPaneVertex}}
  }else ${spillVertex}${dressBody}${restArm(depthOnly)}${cameraVertex(depthOnly)}if(fx>=${firstSwitch}){
    if(fx==int(mechanism.x))P.y-=mechanism.y;
  }else if(fx==62){
    if(visitor<.5){gl_Position=vec4(0.,0.,2.,1.);return;}
    float bend=smoothstep(.3,1.7,P.y)*(1.-calm);
    P.x+=bend*.025*sin(time*1.07);
    P.y+=bend*.005*sin(time*2.3);
    P.z+=bend*.028*sin(time*.8);
  }else if(fx==${Fx.Chair}||fx==${Fx.Headphones}){
    bool phones=fx==${Fx.Headphones};
    if(phones && (worn>.5 || pass>=6)){gl_Position=vec4(0.,0.,2.,1.);return;}
    vec3 hub=phones?vec3(${headsetOrigin.join(',')}):vec3(${chairPivot.join(',')});
    float a=phones?headsetPose.w:${chairAngle}*(1.-swivel);
    float ca=cos(a),sa=sin(a);
    mat2 rot=mat2(ca,sa,-sa,ca);
    P-=hub;
    P.xz=rot*P.xz;
    P+=phones?headsetPose.xyz:hub;
    ${depthOnly ? '' : 'N.xz=rot*N.xz;'}
    if(!phones)P+=vec3(${chairSlide.join(',')})*slide;
  }else if(fx==${Fx.ChairBase}){
    P+=vec3(${chairSlide.join(',')})*slide;
  }else if(fx==2){
    P.x+=train;
    ${railVertex(depthOnly)}
  }else if(fx==3 && P.z< -10.){
    P.y-=(25.72-P.y)*office*2.2;
  }else if(fx==${Fx.Blind} || fx==${Fx.SideBlind}){
    // Lower the Venetian blinds without stretching the individual slats.
    // Their pitch progressively closes off the sky in the shadow camera.
    float row=round((${blinds.top}-P.y)/${blinds.spacing});
    float y=${blinds.top}-row*${blinds.spacing};
    float ca=blindPose.x,sa=blindPose.y;
    mat2 rot=mat2(ca,sa,-sa,ca);
    float plane=fx==3?-3.:4.;
    float z=fx==3?P.z-plane:plane-P.x;
    vec2 local=rot*vec2(P.y-y,z-${blinds.drop});
    P.y=${blinds.top}-row*blindPose.z+local.x;
    if(fx==3){P.z=plane+${blinds.drop}+local.y;${depthOnly ? '' : 'N.yz=rot*N.yz;'}}
    else{P.x=plane-${blinds.drop}-local.y;${depthOnly ? '' : 'N.xy=rot*N.xy;'}}
  }else if(fx==6){
    P.x+=cord*(2.91-P.y);
  }else if(fx==50||fx==57||fx==64){
    // Slide out from the filter, lift across the cup, then pour around the spout.
    float grasp=potTravel.w;
    if(fx==57){
      vec3 base=vec3(-3.55,1.011,.777);
      vec3 local=P-base;
      local=graspHand(vec3(-local.z,local.y,local.x),grasp);
      P=base+vec3(local.z,local.y,-local.x);
    }
    float ct=coffee.x,st=coffee.y;
    mat2 hinge=mat2(ct,st,-st,ct);
    vec3 lip=vec3(-3.551,1.18,.99);
    vec3 delta=potTravel.xyz;
    if(mat==17){
      // Intersect a world-horizontal plane with the base, three tapered
      // walls and the underside of the lid. Clip dry rings to the same
      // intersection so the coffee never projects outside the glass.
      vec2 axis=vec2(-3.551,.866);
      vec2 radial=P.xz-axis;
      float radius=length(radial);
      vec2 radialDir=radial/max(.0001,radius);
      float dy=radialDir.y*coffee.z,level=coffee.w;
      float cap=min((.124+.452*(1.053-level))/(1.+.452*dy),
                    (.124+.17*(level-1.053))/(1.-.17*dy));
      cap=min(cap,(.104+.61*(level-.982))/(1.-.61*dy));
      cap=min(cap,(level-.982)/max(.001,-dy));
      float surface=min(cap,(1.147-level)/max(.001,dy));
      if(P.y>1.112){
        float r=level+cap*dy>1.147?.124-.452*(1.147-1.053):cap;
        P.xz=axis+radialDir*r;
        P.y=min(1.147,level+r*dy);
      }else if(P.y>1.10){
        float r=surface*min(1.,radius/.092);
        P.xz=axis+radialDir*r;
        P.y=level+r*dy;
        ${depthOnly ? '' : 'if(normal.y>.4)N=vec3(0.,ct,-st);'}
      }else if(P.y>level+radius*dy){
        P.xz=axis+radialDir*cap;
        P.y=level+cap*dy;
      }
    }
    P.yz=hinge*(P.yz-lip.yz)+lip.yz;
    ${depthOnly ? '' : 'N.yz=hinge*N.yz;'}
    P+=delta;
    if(fx!=50){
       vec3 wrist=vec3(-3.469,1.062,.637);
       wrist.yz=hinge*(wrist.yz-lip.yz)+lip.yz;
       wrist+=delta;
       vec3 travel=(freeWrist()-wrist)*(1.-grasp);
       travel.y+=.076*sin(grasp*3.14159);
       if(fx==64)dressArm(wrist+travel,elbow,P${depthOnly ? '' : ',N'});
       else P+=travel;
    }
  }else if(fx==51){
    // Jet leaves the lip with an initial downward velocity. The trailing
    // end detaches, falls and narrows as the column accelerates.
    float fall=1.214-(.958+.022*fillCup);
    const float launch=${pourJet.launch},duration=${pourJet.span};
    float first=min(fall,stream*(launch+4.905*stream));
    float end=max(0.,stream-duration);
    float last=min(first,end*(launch+4.905*end));
    float depth=mix(first,last,coord.y);
    float speed=sqrt(launch*launch+19.62*depth);
    float emitted=stream-(speed-launch)/9.81;
    float neck=smoothstep(.0,${pourJet.onset},emitted)*smoothstep(.0,${pourJet.tail},duration-emitted);
    vec2 axis=vec2(-3.414,.43);
    P.xz=axis+(P.xz-axis)*sqrt(launch/speed)*neck;
    float throat=1.-smoothstep(.0,.032,depth);
    P.y=1.214-depth+.009*throat;
    P.z+=depth*(.012+.006*sin(91.*emitted))-.011*throat;
    P.x+=depth*.007*sin(64.*emitted);
  }else if(fx==${Fx.Vine}){
    if(pass!=2&&pass!=3&&pass<6){
      float swing=max(0.,2.3-P.y);
      P.xz+=vec2(.012,-.008)*sin(1.34*time+P.z*5.+P.y)*swing*swing*(1.-calm);
    }
  ${ventilatorPose}
  }else if(fx==59){
    P.x+=69.-mod(time*2.7+22.,138.); P.y+=.24*sin(time*.27);
  }else if(fx==${Fx.Cab}){
    P.x+=${cabPosition};
  }else if(fx==53){
    float dir=P.z< -7.?1.:-1.;
    P.x+=dir*mod(time*1.19+23.,46.)-dir*23.;
    P.y+=.024*sin(time*9.+dir*1.9);
  }else if(fx==4||fx==16||fx==63){
    float pitch=tip;
    float cp=cos(pitch),sp=sin(pitch);
    float roll=mugDrain.x;
    float cb=cos(roll),sb=sin(roll);
    mat2 tipSide=mat2(cb,sb,-sb,cb);
    if(mat==20&&grip>.36){gl_Position=vec4(0.,0.,2.,1.);return;}
    if(fx==16)P=graspHand(P,reach);
    if(fx==63)P=vec3(.14,.051,.081);
    if(mat==17){
      // Match the widening cup. Keep the free surface level while sipping.
      uv=P.xz/.042;
      P.xz*=1.+fillCup*.034;
      vec2 tilt=lag.xz*(1.-smoothstep(.08,.38,tip));
      P.y+=fillCup*.022+tan(pitch)*P.z+dot(tilt,P.xz);
      P.y=clamp(P.y,.0142,.125);
      if(stream>.138){
        float radial=length(uv);
        float wave=sin(15.*radial-42.*stream);
        P.y+=.0018*wave*smoothstep(.15,.23,stream)*(1.-radial);
      }
      if(fillCup==0.)P.y-=.012;
      ${depthOnly ? '' : `N=normalize(N-vec3(tilt.x,0.,tilt.y));\n      N.yz=vec2(N.y*cp+N.z*sp,N.z*cp-N.y*sp);`}
      if(roll>.001){
        if(fillCup<.001||cb<.064){gl_Position=vec4(0.,0.,2.,1.);return;}
        // Intersect a gravity-level plane with the tapered interior. As
        // the cup empties the far edge moves down onto the glazed base.
        float lean=sb/cb;
        const float taper=.007/.112;
        float level=lag.w;
        float radius=.041+taper*level;
        float a=max(-.048,-radius/max(.001,1.-taper*lean));
        float b=min(radius/(1.+taper*lean),level/lean);
        float x=mix(a,b,.5+.5*uv.x);
        float y=clamp(level-x*lean,0.,.112);
        float width=.041+taper*y;
        float z=uv.y*sqrt(max(0.,width*width-x*x)/max(.001,1.-uv.x*uv.x));
        P=vec3(x,.0142+y,z);
        ${depthOnly ? '' : 'N=vec3(sb,cb,0.);'}
      }
    }
    mat2 tipCup=mat2(cp,sp,-sp,cp);
    if(mat!=16){
      P.yz=tipCup*P.yz;
      P.xy=tipSide*P.xy;
      ${depthOnly ? '' : 'N.yz=tipCup*N.yz;N.xy=tipSide*N.xy;'}
    }
    float cr=cos(turn),sr=sin(turn);
    mat2 rotate=mat2(cr,sr,-sr,cr);
    P.xz=rotate*P.xz;${depthOnly ? '' : 'N.xz=rotate*N.xz;'}
    if(mat==16){
      ${steamBend}
      P.xz-=rotate*vec2(.082*sb,0.);
      P.y-=.061*(1.-cb);
    }
    P+=mug;
    if(fx!=4){
      vec3 wrist=vec3(.14,.051,.081);
      wrist.yz=tipCup*wrist.yz;
      wrist.xy=tipSide*wrist.xy;
      wrist.xz=rotate*wrist.xz;
      wrist+=mug;
      vec3 lean=(freeWrist()-wrist)*(1.-reach);
      lean.y+=.085*sin(reach*3.14159);
      if(fx==63)dressArm(wrist+lean,elbow,P${depthOnly ? '' : ',N'});
      else P+=lean;
    }
  }else if(fx==15){
    P+=ringPos;
  }else if(fx==43){
    P+=otherRing;
  }else if(fx==14||fx==49){
    P.x+=train+doors*(fx==14?.39:-.39);
  }else if(fx==5){
    P+=vec3(-.488,0,.873)*drawer*.265;
  }else if(fx==7||fx==58){
    float pull=smoothstep(.0,.48,cable),fall=smoothstep(.42,.93,cable);
    // Withdraw along the side socket axis, then drop to the desk. Only the
    // slack section follows the boot; the far termination remains stationary.
    vec3 travel=vec3(${speakerTravel.join(',')})*vec3(pull,fall,pull);
    P+=travel*(fx==7?1.:1.-smoothstep(0.,.32,coord.y));
  }else if(fx==${Fx.Bus}){
    P.x+=bus;
  }else if(fx==11){
    ${poseLinen(depthOnly)}
  }else if(fx==12){
    P.y-=.009*(1.-switched);
  }else if(fx==13||fx==${Fx.Signal}){
    ${handsetMotion}
  }else if(fx>=${Fx.CatBody}&&fx<=${Fx.CatFace}){
    ${poseCat(depthOnly)}
  ${tapPose(depthOnly)}
  }else if(fx==23){
    float row=round((4.3-P.y)/3.18);
    float center=4.3-row*3.18;
    float fold=calm>.5?0.:clamp((mod(time,84.)-39.-row*.33)*1.32,0.,1.);
    P.y=center+(P.y-center)*abs(cos(3.14159*fold));
  }
 }
 if(mat==26){
   ${dustPose}
 }
 vec3 q=P-eye;
 vec2 xy=vec2(dot(q,rightV),dot(q,upV))*(pass==-1?vec2(1.):lens);
 if(pass==4||pass==5)xy*=${mirrorScale};
 float z=dot(q,front);
 gl_Position=vec4(xy,1.00035*z-.069,z);
 // The main view alone is jittered. Keep the phosphor and its
 // subpixel mask exactly locked to the desk while reading.
 if(pass==0 && mat!=9)gl_Position.xy+=sampleOffset*gl_Position.w;
 if(mat==9&&pass==0&&focus>0.){
 // Overscan the glass as the camera moves into the native workspace.
 vec2 ratio=tubeRect;
 vec2 dest=(uv*2.-1.)/ratio;
 gl_Position=mix(gl_Position,vec4(dest*.3,-.24,.3),focus);
 }
 // Use the worktop itself as the oblique near plane of its reflection.
 // Clipping here keeps early depth rejection available in all views.
 if(pass==5)gl_Position.z=.64*(P.y-.801)-gl_Position.w;
 if(pass==-2)gl_Position.z=.64*(P.y-.57)-gl_Position.w;
 if(pass==2)gl_Position=shadowPosition(P);
 if(pass==3)gl_Position=windowPosition(P);
 if(pass>=6){
    gl_Position=lightClip(P,pass-6);
    // The static lantern cache cannot contain a transient arm or mug.
    if(((pass<12||mug.x>=-2.42)&&(fx==4||fx==16||fx==63))||
       (pass<12&&(fx==50||fx==51||fx==57||fx==64)))
      gl_Position=vec4(0.,0.,2.,1.);
 }
 if(pass==4&&(mat==13||(mat==3&&position.y<.027)))gl_Position=vec4(0.,0.,2.,1.);
}
`;
}

export const vertex = buildVertex(false);
export const depth = `#version 300 es
precision highp float;
void main(){}
`;

const hashFunctions = `
float sat(float v){return clamp(v,0.,1.);}
float hash(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
`;
const noiseAndHelpers = hashFunctions + `
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
`;

const weatherNoise = hashFunctions + `
float noise(vec2 p){
 vec2 f=fract(p);
 vec2 grid=floor(p)+f*f*(3.-2.*f);
 return textureLod(materials,vec3((grid+.5)/${tileSize}.,${Tile.Weather}.),0.).r;
}
`;

const curveHelper = `
vec3 curve(vec3 c){
 // Film response in scene light. Start the shoulder below white, then
 // gently bring very saturated highlights back towards the illuminant.
 c=max(vec3(0.),c);
 float light=dot(c,vec3(.255,.65,.095));
 c=mix(c,vec3(light),.30*smoothstep(.78,4.6,light));
 return sqrt(c*(1.62*c+.115)/(c*(1.66*c+.91)+.162));
}
`;

export const strandVertex = `#version 300 es
${frameHeader}
${constants}
${hashFunctions}
${strandRig}
`;

const powerInterior = `
// The same shoes break up the luminous gap and the softer projection
// on the doormat. Let the shadow drift as the courier shifts weight.
float landingGap(float x,float softness){
 if(mechanism.w<.5)return 1.;
 float lean=.024*sin(time*1.52)*(1.-calm);
 vec2 foot=abs(x-vec2(2.65+lean,2.964+lean*.19))-vec2(.078,.064);
 return .063+.937*smoothstep(-softness,softness,min(foot.x,foot.y));
}
float powerFor(int f){
 if(f==0)return power.w;
 if(f==${Fx.ProjectorSwitch})return power.w*(.14+projector.z);
 if(f==30)return switched*power.w;
 if(f==32)return 1.-off;
 if(f==33)return min(1.,ringing);
 if(f==${Fx.Backup})return 1.;
 if(f==44)return .12+watch;
 if(f==${Fx.Brew})return power.w*(.29+1.31*brewing);
 if(f==${Fx.Link}||f==${Fx.Drive}){
   bool disk=f==${Fx.Drive};
   float pulse=fract(floor(time*(disk?11.:17.))*.618+float(f)*.27);
   float busy=disk?recorded:watch;
   return (1.-off)*(.18+mix(1.95*step(.81-.52*busy,pulse),.48,calm));
 }
 if(f==${Fx.Bedside}||f==${Fx.String}||f==${Fx.Opal})return roomLight;
 if(f==${Fx.Kitchen} && mat==5)return roomLight*(P.z<0.?1.:.9+.1*sin(time*1.1));
 if(f==41)return .26+step(.92,ringing);
 if(f==29)return late;
 return power.w;
}
`;

const powerExterior = `
float powerFor(int f){
 if(f==0)return power.w;
 if(f==${Fx.Cafe})return power.y*(1.-.91*dawn);
 if(f==59)return power.z;
 if(f==2||f==14||f==49||f==20||f==45)return power.x;
 if(f>=${Fx.Platform}&&f<=${Fx.Headlamp})return power.x;
 if(f==${Fx.Exchange})return power.z;
 if(f==21||f==38){
  if(power.y==0.||power.y==1.)return power.y;
  return smoothstep(.0,.28,power.y-.69*clamp((P.y+13.)/24.,0.,1.));
 }
 if(f==22||f==35||f==36||f==37||f==48)return power.z;
 if(f==23){
  float t=mod(time,84.);
  return lease*(1.-smoothstep(41.,41.32,t)*(1.-smoothstep(43.,43.49,t)))*(op==5.&&calm<.5?(.5+.5*step(.5,sin(time*6.28+P.y*.01))):1.);
 }
 if(f==24||f==25)return 1.;
 if(f==26)return max(power.y,night);
 if(f==29)return late;
 if(f==44)return .12+watch;
 return power.w;
}
`;

const interiorShadowsFull = `
float penumbra(highp sampler2DShadow tex,vec3 st,vec2 span){
 float s=texture(tex,st);
 // The stationary resolve integrates eight alternating pairs. Keep
 // both axes together when the camera moves or history is disabled.
 vec2 j=sampleOffset*view;
 vec2 axis=vec2(1.,.42);
 if(j!=vec2(0.)){
   vec3 pair=vec3(span*(length(j)>.68?j*1.36:vec2(-j.y,j.x)*1.57),0.);
   return .2*s+.4*(texture(tex,st+pair)+texture(tex,st-pair));
 }
 vec2 other=vec2(-axis.y,axis.x);
 s+=texture(tex,st+vec3(span*other,0.));
 s+=texture(tex,st-vec3(span*other,0.));
 s+=texture(tex,st+vec3(span*axis,0.));
 s+=texture(tex,st-vec3(span*axis,0.));
 return s*.2;
}
${lampVisibility}
float skyShadow(vec3 p,float facing){
 vec3 st=windowPosition(p).xyz*.5+.5;
 float bounds=max(abs(st.x-.5),abs(st.y-.5));
 if(bounds>.5)return 0.;
 float edge=1.-smoothstep(.473,.5,bounds);
 if(facing<=.001)return edge*texture(sunMap,st-vec3(0.,0.,.0011));
 return edge*penumbra(sunMap,st-vec3(0.,0.,.0011),vec2(.00091,.0022));
}
${practicalShadows}
`;

const interiorShadowsFast = `
float visibility(vec3 p,vec3 normal){
 vec4 q=shadowPosition(p);
 vec3 st=q.xyz/q.w*.5+.5;
 if(q.w<.04||min(st.x,st.y)<.002||max(st.x,st.y)>.998)return 1.;
 return .085+.915*texture(depthMap,st-vec3(0.,0.,.00068));
}
float skyShadow(vec3 p,float facing){
 vec3 st=windowPosition(p).xyz*.5+.5;
 float bounds=max(abs(st.x-.5),abs(st.y-.5));
 if(bounds>.5)return 0.;
 return (1.-smoothstep(.473,.5,bounds))*texture(sunMap,st-vec3(0.,0.,.0011));
}
${practicalShadowsFast}
`;

function makeInteriorFragment(forReflection: boolean, kind?: M) {
  const fixed = kind === M.Floor || kind === M.Wall;
  const cat = kind === M.Fur || forReflection;
  return `#version 300 es
${frameHeader}
${!forReflection && kind === undefined ? '#define positive walnut' : ''}
uniform sampler2D paper,screen,scope,tabby,cards${forReflection ? '' : ',varnish,lacquer'};
${forReflection ? '' : [
    // Mobile linkers may count a texture even under if(false). Eliminate
    // the unused sampler references before the dead branches are lowered.
    kind !== M.Floor && '#define varnish paper',
    kind !== M.Wood && '#define lacquer paper',
    kind !== undefined && '#define cards paper',
  ].filter(Boolean).join('\n')}
uniform highp sampler2DShadow depthMap,sunMap;
uniform highp sampler3D lightField,bounceField;
uniform highp sampler2DArray materials;
${forReflection ? '' : 'uniform bool floorReflection,deskReflection;'}
${kind === M.Wood ? 'uniform bool sillGloss;' : ''}
${constants}
${lightning}
${forReflection ? '' : windowLight + probeLighting}
${projections}
in vec3 P,N,C,restP;
in vec2 uv;
${kind === undefined ? 'flat in int mat,fx;' : `${fixed ? 'const int fx=0;' : 'flat in int fx;'} const int mat=${kind};`}
out vec4 frag;
${noiseAndHelpers}
${powerInterior}
${curveHelper}
${forReflection ? interiorShadowsFast : interiorShadowsFull}
${projectionLight}
${makeLighting(forReflection, kind)}
${kind === M.Fur ? 'uniform sampler2D groom;' : ''}
${cat ? catShading(forReflection) : ''}
void main(){
 vec3 n=normalize(N),v=normalize(eye-P);
 if(dot(v,n)<0.)n=-n;
 float yard=windowTint.a;
 ${forReflection ? `
 float path=max(0.,P.y-(pass==5?.8:0.))/max(.02,abs(v.y));
 float coverage=pass==-2?1.:path/(path+.5);` : 'const float coverage=1.;'}
 ${cat ? `if(mat==${M.Fur}){${shadeCat(forReflection)}}` : ''}
 ${kind === M.Fur ? '' : `
 if(mat==9){
   // Resolve four points across the curved pixel footprint before applying
   // scanlines. Reflections and reduced resolution use the cheaper mip sample.
   // An 8 mm face plate. The phosphors slide under the stationary
   // fingerprint layer at oblique angles. Match the UI at handoff.
   vec3 glassRay=refract(-v,n,1./1.52);
   vec2 shift=vec2(dot(glassRay,vec3(.873,0,.488)),glassRay.y);
   vec2 phosphor=clamp(uv+shift*vec2(.012,.018)*(1.-focus)/max(.6,-dot(glassRay,n)),.0001,.9999);
   vec3 pix;
   ${forReflection ? `pix=texture(screen,phosphor,-.45).rgb;` : `
   if(detail>.78){
     vec2 dx=.22*dFdx(phosphor),dy=.22*dFdy(phosphor);
     vec3 left=texture(screen,phosphor-dx-dy,-1.45).rgb+texture(screen,phosphor-dx+dy,-1.45).rgb;
     vec3 right=texture(screen,phosphor+dx-dy,-1.45).rgb+texture(screen,phosphor+dx+dy,-1.45).rgb;
     pix=.25*(left+right);
     // Warm electron spill at the subpixel boundary, using the same
     // four footprint taps. Vanishes on solid colours and at handoff.
     pix+=vec3(.078,.039,.014)*abs(left-right)*(.5-.5*focus)*max(pix.r,pix.g);
   }else pix=texture(screen,phosphor,-.45).rgb;
   `}
   pix*=1.-off;
   float eLen=length((uv-.5)*1.32);
   float e2=eLen*eLen;
   float edge=e2*e2;
   vec2 curveUV=uv+vec2(dot(v,vec3(.873,0,.488)),v.y)*.091;
   float blinds=smoothstep(.22,.241,fract(curveUV.y*28.))*smoothstep(.27,.4,curveUV.x);
   float coat=(1.-smoothstep(.0,.06,abs(curveUV.y-.862)))*blinds;
   float falloff=smoothstep(.44,.9,curveUV.y)*smoothstep(.0,.29,curveUV.x);
   // Fix the lines to the glass and fade them before they alias at a distance.
   float line=phosphor.y*tubeRaster.x;
   float scans=1.-smoothstep(.40,.50,fwidth(line));
   // Resolve the phosphor grille only at close range. The last part of
   // the move fades every optical treatment out of the live texture.
   vec3 terminal=pix;
   float beam=.5+.5*cos(line*6.2831853);
   float scan=scans*min(.65,tubeRaster.y*2.7);
   pix*=1.-scan*(1.-beam);
   pix+=tubeInk.rgb*tubeInk.a*(1.-off)*(.1+scan*beam+pix*.65);
   float grille=1.-smoothstep(.00051,.0015,fwidth(phosphor.x));
   pix+=vec3(.048,.019,.006)*square(max(pix.r,max(pix.g,pix.b)));
   pix*=1.+grille*.091*cos(phosphor.x*2010.62+vec3(0.,2.094,4.189));
   float sweep=1.-smoothstep(.0,.21,abs(uv.y-1.25+1.65*focus));
   pix+=pullIn*scans*sweep*(.029+pix*.34)*vec3(.48,1.,.92);
   vec3 room=vec3(.06,.094,.11)*square(1.-abs(dot(v,n)))+.031*vec3(.6,.95,1.)*step(.5,sin(uv.y*71.+v.y*11.))*smoothstep(.6,.95,uv.y);
   room+=vec3(.041,.085,.118)*(coat*.39+falloff*blinds)*yard;
   vec4 glass=texture(materials,vec3(.006+.988*uv,${Tile.Glass}.));
   float lampImage=length((curveUV-vec2(.114,.921))*vec2(1.,.67));
   room+=vec3(.18,.072,.019)*exp(-lampImage*16.)*switched*power.w;
   // A fingertip contact is most visible when it crosses a light source.
   float rake=.18+.82*square(1.-abs(dot(v,n)))+.51*coat;
   vec3 scatter=vec3(.086,.145,.186)*yard*rake+vec3(.34,.18,.073)*switched*power.w*exp(-lampImage*5.);
   room*=.65+.78*glass.a;
   room+=scatter*(.74*glass.r+.39*glass.g+.91*glass.b);
   room+=vec3(.04,.035,.021)*glass.g*roomLight;
   ${forReflection ? '' : `
   vec3 reflected=roomRadiance(P,reflect(-v,n),.09+.18*glass.g);
   room+=reflected*(.047+.24*fifth(1.-sat(dot(v,n))))*(1.-focus);
   `}
   // Zero scene alpha marks the already filtered glyphs for the FXAA pass.
   frag=vec4(mix(pix*1.51*(1.-edge*.33)+room*.77+.011,terminal,focus),${forReflection ? 'coverage' : '0.'});return;
 }
 if(mat==12){
   vec2 xy=uv-.5;
   vec2 graph=vec2(uv.x,1.-uv.y);
   vec3 trace=texture(scope,graph,-.43).rgb;
   float lines=graph.y*216.;
   float raster=1.-.094*cos(6.28318*lines)*(1.-smoothstep(.24,.55,fwidth(lines)));
   vec3 spill=textureLod(scope,graph,3.8).rgb;
   float coating=.022+.132*fifth(1.-sat(dot(v,n)));
   vec3 glass=vec3(.11,.38,.48)*coating*yard+vec3(.072,.037,.014)*switched*power.w*
     exp(-5.*length(xy+vec2(.53,-.42)));
   frag=vec4((trace*raster*1.24+spill*.28)*(1.-off)+glass,coverage);return;
 }
 vec3 albedo=C*C;
 float bubbleGlint=0.;
 ${!forReflection && kind === undefined ? filmColor : ''}
 if(mat==17&&fx==4){
   // Foam rides the surface in cup space. Surface flow slows after
   // impact. The islands separate, collapse and leave a broken tide line.
   float rim=length(uv);
   float foamLife=(.099+.901*heat)*(.23+.77*smoothstep(.04,3.8,fillCup));
   float action=(1.-calm)*smoothstep(.08,.31,stream);
   float age=time*(1.-calm);
   float tide=smoothstep(.31,.981,rim);
   float swirl=.077*sin(age*.81)+.087*sin(age*.2+rim*3.);
   float eddy=swirl*heat*(1.-.76*tide)+action*.21*sin(7.*stream)+.36*(4.-fillCup);
   vec2 filmUV=mat2(cos(eddy),sin(eddy),-sin(eddy),cos(eddy))*uv;
   // The centre drifts freely. The outer line clings to the glaze until
   // the surface tips into a sip and tears the raft into smaller islands.
   filmUV-=(lag.xz*.32+vec2(.0,.44*tip))*(1.-tide);
   ${coffeeDraft}
   float raft=noise(filmUV*7.+.084*heat*sin(age*.53));
   vec2 st=.5+.485*filmUV+(.003+.026*action)*sin(uv.yx*7.+age*2.7)*heat;
   vec2 beads=texture(materials,vec3(clamp(st,.002,.998),${Tile.Lantern}.)).ba;
   float broken=smoothstep(.22,.55,raft+.108*heat-.24*(1.-foamLife)-tip*(.37+.24*uv.y));
   float cream=beads.x*foamLife*broken;
   float impact=(1.-smoothstep(.04,.39,rim+.16*(raft-.5)))*action;
   albedo*=vec3(.52,.43,.39)*(.87+raft*.24);
   albedo+=vec3(.346,.104,.027)*(cream+.27*impact*raft);
   bubbleGlint=beads.y*broken*foamLife*(.119+.21*raft)+.19*impact*smoothstep(.46,.77,noise(uv*35.+age*2.));
 }else if(mat==17&&fx==${Fx.Carafe}){
   albedo*=vec3(.53,.36,.25);
 }else if(mat==17&&fx==${Fx.Pour}){
   float edge=1.-abs(dot(v,n));
   float roll=noise(vec2(uv.x*9.,P.y*58.+stream*66.));
   albedo*=vec3(.52,.36,.24)*(.69+.56*roll);
   albedo+=vec3(.29,.057,.006)*edge*(.82+.31*roll);
 }else if(mat==22){
   vec3 card=texture(cards,uv).rgb;
   albedo=card*card*1.75;
 }else if(mat==23){
   albedo*=1.08+.31*square(1.-abs(dot(v,n)));
 }else if(mat==${M.Print}&&fx==${Fx.GateCarrier}){
   vec3 stock=vec3(.39,.334,.28);
   if(projector.y>.5&&projector.x>.0001)stock=texture(projectionImage,uv).rgb;
   albedo=stock*stock*1.52;
 }else if(mat==10||mat==11||mat==18){
   vec3 ink=texture(paper,uv).rgb;
   albedo=mat==18?albedo*square(1.-ink.r*.995):albedo*ink*ink;
 }
 float lit=powerFor(fx);
 vec3 l;
 if(fx==${Fx.Objective}){
   ${projectorObjective}
 }else if(fx==${Fx.Opal}){
   float reeds=cos(uv.x*301.593);
   float crimp=.82+.175*reeds+.044*reeds*reeds;
   float bright=1.-square(uv.y*1.74-.87);
   float mask=cube(sat(dot(v,n)));
   l=vec3(1.,.352,.068)*lit*crimp*(.063+1.35*bright+.89*mask);
   l+=vec3(.041,.061,.074)*yard*crimp;
 }else if(mat==25){
   float filament=1.-abs(uv.y-.5)*1.7;
   float washi=.77+.31*texture(materials,vec3(uv*vec2(4.,1.),3.)).b;
   float fold=uv.y*24.;
   float rib=lineCover(fract(fold+.5)-.5,.057,max(.026,fwidth(fold)*.57));
   float fibre=texture(materials,vec3(uv*vec2(2.4,.78),0.)).b;
   float paper=washi*(.74+.55*fibre-.39*rib+.052*cos(fold*6.28318));
   float through=sat(dot(normalize(P-vec3(${lantern.join(',')})),v));
   float rim=1.-sat(dot(n,v));
   l=vec3(1.,.42,.106)*paper*(.011+lit*(.54+2.42*filament*filament));
   l+=vec3(1.,.56,.235)*lit*(.65*through*through+.38*rim*rim)*paper;
   if(projector.x>.0001){
     vec3 light=projectorLight(P,n);
     float diffuse=max(0.,dot(n,normalize(projectionOrigin-P)));
     l+=light*(.04+.56*diffuse)*paper*vec3(1.,.788,.46);
   }
 }else if(mat==5||mat==11){
   float glow=lit;
   if(fx==${Fx.Door}){
     glow*=landingGap(P.x,.032)*(.61+.23*smoothstep(.0,.017,P.y));
   }else if(fx==${Fx.Signal}){
     ${handsetGlass}
   }else if(fx==34){
     // Account for the decal guard band before placing the seven segments.
     vec2 clockUV=(fract(uv*vec2(8.,16.))*vec2(256.,128.)-5.)/vec2(246.,118.);
     vec2 cell=(clockUV-vec2(.5))*vec2(4.14,1.24)+vec2(2.,.5);
     vec2 digit=vec2(fract(cell.x),cell.y);
     float h=displayTime[int(clamp(floor(cell.x),0.,3.))];
     int code=int(h+.5);
     int seg[10]=int[10](119,36,93,109,46,107,123,37,127,111);
     bool line=abs(digit.x-.5)<.31&&abs(fract(digit.y*2.+.5)-.5)<.085&&abs(digit.y-.5)<.545;
     bool side=abs(abs(digit.x-.5)-.32)<.065&&abs(digit.y-.5)<.48;
     int bit=line?int(floor(digit.y*2.+.5))*3:side?(digit.x<.5?1:2)+(digit.y>.5?3:0):7;
     float colon=1.-smoothstep(.032,.069,length(vec2(cell.x-2.,abs(cell.y-.5)-.213)));
     albedo=vec3(.98,.27,.045)*(float((seg[code]>>bit)&1)+colon);
   }else if(fx==61){
     float filament=1.-smoothstep(.0,.42,abs(uv.y-.44));
     albedo*=vec3(1.,1.16,.93);
     float vn=sat(dot(v,n));float vn2=vn*vn;float vn4=vn2*vn2;
     float wire=vn4*vn4*filament;
     albedo+=vec3(.17,.24,.21)*wire;
     glow*=1.33+6.04*filament;
   }else if(fx==${Fx.Link}||fx==${Fx.Drive}||fx==${Fx.Brew}){
     float lens=1.-smoothstep(.0,.56,distance(uv,vec2(.5)));
     glow*=.52+2.46*lens;
     albedo+=vec3(.19,.12,.064)*lens;
   }else if(fx==44){
     glow+=recorded*.33;
   }else if(fx==30){
     if(alert>0.)albedo.gb*=.21;
     float d=distance(P.xz,lamp.xz);
     // Light falls across the porcelain reflector. Only the bulb clips.
     glow*=mix(2.9,.45,smoothstep(.04,.185,d));
     albedo+=vec3(.18,.098,.049)*square(1.-abs(n.y));
   }
   l=albedo*(.009+glow*2.55);
 }else{
   l=shadeInterior(albedo,n,v,yard,lit);
   if(bubbleGlint>.0)l+=bubbleGlint*(vec3(1.,.592,.237)*roomLight+vec3(.162,.272,.314)*yard*(1.-.84*slats));
 }
 frag=vec4(curve(l),${forReflection ? 'coverage' : '.6+.4*receiverWeight'});
 `}
}
`;
}

export const roomFragment = (kind?: M) => makeInteriorFragment(false, kind);
export const reflectionFragment = makeInteriorFragment(true);

export const exteriorFragment = `#version 300 es
${frameHeader}
uniform sampler2D paper;
uniform highp sampler2DArray materials;
${constants}
in vec3 P,N,C,restP;
in vec2 uv;
flat in int mat,fx;
out vec4 frag;
float square(float x){return x*x;}
${weatherNoise}
${powerExterior}
${curveHelper}
${railMotion}
${returnSignal}
${streets}
${carriageInterior}
void main(){
 vec3 viewVec=eye-P;
 float dist=length(viewVec);
 vec3 v=viewVec/max(.0001,dist);
 vec3 n=normalize(N);
 if(dot(v,n)<0.)n=-n;
 float lit=powerFor(fx);
 float yard=windowTint.a;
 vec3 albedo=C*C;
 if(mat==10||mat==11||mat==18){
   vec2 coord=uv;
   if(fx==45&&fixedSign>.7)coord.x+=.125;
   if(fx==23&&bulletin>0.&&news>floor((4.4-P.y)/3.18))coord.x+=.125;
   vec3 ink=texture(paper,coord).rgb;
   albedo=mat==18?albedo*square(1.-ink.r*.995):albedo*ink*ink;
 }
 vec3 l=vec3(0.);
 if(mat==${M.Cabin}){
   l=carriageGlass(v,lit);
 }else if(mat==5||mat==11){
   float glow=lit;
   if(fx==35&&calm<.5)glow*=.2+.8*smoothstep(.72,1.,sin(time*2.7));
   if(fx==45){glow*=1.-smoothstep(.02,.08,fixedSign)*(1.-smoothstep(.72,.93,fixedSign));if(fixedSign>.7)albedo=vec3(.14,.81,.82)*texture(paper,vec2(uv.x+.125,uv.y)).rrr;}
   if(fx==22&&amber>0.)albedo.g+=albedo.r*.37;
   if(fx==23&&bulletin>0.&&news>floor((4.4-P.y)/3.18))albedo=vec3(.46,.79,1.)*texture(paper,vec2(uv.x+.125,uv.y)).rrr;
   if(fx==${Fx.Cafe}){
     float filament=square(sat(dot(v,n)));
     glow*=1.34+.84*filament;
     albedo+=vec3(.047,.031,.026)*filament;
   }
   if(fx==35)glow*=1.-dark;
   if(fx==36||fx==22||fx==23||fx==24||fx==37||fx==44)glow*=.13;
   if(fx==22 && mat==11 && P.y>15.)glow*=3.4;
   if(fx==${Fx.Helion}&&mat==${M.Light}&&P.y>23.)glow*=8.7;
   if(fx==35)glow*=3.2;
   if(fx==20)glow*=mat==11?.052:2.1;
   if(fx==21||fx==25||fx==26)glow*=.37;
   if(mat==11){
     float mask=texture(materials,vec3(P.xy*vec2(.14,.41),2.)).b;
     glow*=1.23+.24*mask;
     // Recessed diode matrix on the old signs. Resolve the individual
     // emitters only where the eye can separate them.
     if(fx==23||fx==20){
       vec2 grid=P.xy*vec2(32.,29.);
       vec2 gap=abs(fract(grid)-.5);
       float fade=1.-smoothstep(.22,1.,max(fwidth(grid.x),fwidth(grid.y)));
       glow*=1.-fade*.43*smoothstep(.34,.499,max(gap.x,gap.y));
       glow*=.86+.25*hash(floor(P.xy*vec2(1.25,4.23)));
     }
   }
   if(fx==45){
     vec2 tile=fract(uv*vec2(8.,16.))*vec2(256.,128.)-4.;
     vec2 px=fixedSign<=.7?(tile-vec2(13.,29.))/vec2(2.2,9.):P.xy*vec2(36.,23.);
     vec2 q=fract(px)-.5;
     float aa=clamp(max(fwidth(px.x),fwidth(px.y)),.08,1.);
     float diode=1.-smoothstep(.23-.18*aa,.39+.21*aa,length(q));
     float cover=mix(diode,.41,smoothstep(.4,.96,aa));
     glow*=(.15+1.47*cover)*(.94+.12*hash(floor(px)));
     if(fixedSign<=.7)albedo*=vec3(4.38,3.55,.47);
     if(relayImage.x>.0){
       vec2 p=P.xy-vec2(1.84,2.112);
       float scan=(.84+.16*hash(floor(p*26.)))*(.33+.67*cover);
       // The sign blanks while the relay switches drivers. The station
       // lettering never ghosts through the received handwriting.
       albedo=albedo*(1.-smoothstep(.0,.32,relayImage.x))+
              departureBoard(p)*scan*smoothstep(.35,.91,relayImage.x);
     }
   }
   if(fx==${Fx.Lease}&&mat==${M.Sign}&&relayImage.x>.0){
     float row=round((4.3-P.y)/3.18);
     vec2 st=(P.xy-vec2(-9.45,4.3-row*3.18))/2.86+.5;
     float led=returnInk(st,.093+.048*row);
     albedo=mix(albedo,vec3(1.,.174,.038)*led*13.,relayImage.x);
   }
   if(fx==44)glow+=recorded*.33;
   if(fx==${Fx.Train}){
     float warning=smoothstep(11.45,11.67,railTime)*(1.-smoothstep(13.13,13.43,railTime));
     glow*=.1+doors*.21+warning*(1.+(1.-calm)*.74*sin(railTime*10.));
   }
   if(fx==${Fx.MetalSpark})glow*=9.31;
   if(fx==${Fx.Headlamp})glow*=mat==${M.Sign}?.53:C.g>.43?5.8:1.55;
   if(fx==${Fx.Platform})glow*=.96;
   if(fx==48)glow*=1.-office*.83;
   l=albedo*(.009+glow*2.55);
   if((fx==${Fx.Vacant}||fx==${Fx.Reply})&&n.z>.5)l=westHouse(l,v);
 }else if(mat==6){
   l=windows(n,lit,v);
 }else{
   l=albedo*(.023+.085*max(n.y,0.))*(.043+lit+2.7*dawn);
   float damp=noise(P.xy*vec2(2.,.19));
   l*=.51+.65*damp+.26*noise(P.xz*4.8);
   l+=vec3(.008,.028,.034)*lit*weather.w*max(n.y,0.)*(.22+.61*damp);
   if(fx==${Fx.Train} && mat==${M.Steel} && n.y>.55) l=trainRoof(l,n,v,lit);
   if(fx==20) l=station(l,n,v,lit);
   if(fx==${Fx.Platform})l=platformSurface(l,n,v,lit);
   if(fx==${Fx.Collector})l=collectorSteel(l,n,v,lit);
   if(fx==${Fx.Headlamp}&&mat==${M.Glass})l=cabGlass(v,lit);
   if(fx==${Fx.Exchange}&&mat==${M.Glass})l=exchangeWindow(n,v,lit,relayImage.x>.0?exchangeInk():0.);
   if(fx==${Fx.Courier}||fx==${Fx.Traveller})l=wetClothing(n,v,albedo,lit);
   if((fx==2||fx==14||fx==49)&&n.z>.13&&mat!=3) l=trainShell(l,n,v,lit);
   if(fx==2||fx==14||fx==49||fx==20){
     float strip=exp(-abs(P.y-1.43)*1.59);
     l+=lit*vec3(.011,.036,.043)*strip;
     l+=lit*vec3(.044,.014,.002)*exp(-abs(P.x-1.84)*.87)*max(.0,n.y+.18);
   }
   if(mat==7){
     vec2 uvw=P.xz+noise(P.xz*12.+time*.27)*.11;
     float w=weather.w;
     vec2 p=uvw*vec2(2.3,1.74);
     float r=length(fract(p)-.5);
     float ripple=abs(fract(time*.82+hash(floor(p)))-r*2.);
     l+=lit*weather.x*vec3(.079,.12,.17)*(1.-smoothstep(.014,.059,ripple))*(1.-smoothstep(.09,.49,r));
     float head=uvw.x-${cabPosition}+2.;
     float coach=uvw.x-bus;
     float pool=exp(-abs(head+1.25)*.66-abs(uvw.y+8.22)*1.78);
     float beam=exp(-abs(coach-3.97)*.48-abs(uvw.y+6.257)*1.61);
     l+=lit*(vec3(.55,.74,.96)*pool+vec3(.83,.682,.38)*beam);
     l+=lit*vec3(.88,.16,.04)*exp(-abs(uvw.x-3.85)-abs(uvw.y+4.96));
     float crossing=min(abs(P.x+2.91),abs(P.x-8.41));
     float stripes=step(crossing,.83)*step(.49,fract(P.z/.563));
     float stopLine=step(abs(crossing-1.42),.052);
     float dash=step(abs(P.z+7.24),.041)*step(.53,fract(P.x/3.))*step(1.64,crossing);
     float asphalt=noise(P.xz*vec2(1.34,4.6));
     float rut=abs(abs(mod(P.z+7.24,2.)-1.)-.684);
     float tire=1.-smoothstep(.031,.158,rut+.044*asphalt);
     float wear=(.59+.42*noise(P.xz*26.))*(1.-.41*tire);
     l*=.53+.47*asphalt+.27*tire;
     vec2 sodium=vec2(mod(P.x+3.5,7.)-3.5,P.z+5.23);
     float streak=exp(-abs(sodium.x+.29*(asphalt-.5))*3.9-abs(sodium.y)*.71);
     l+=lit*w*vec3(.89,.46,.184)*(.31+asphalt)*(.24*exp(-dot(sodium,sodium)*.43)+streak);
     float tail=exp(-abs(head-4.34)*1.71-abs(uvw.y+8.22)*2.1);
     tail+=exp(-abs(coach+2.99)*1.53-abs(uvw.y+6.257)*2.1);
     l+=lit*vec3(.95,.116,.018)*tail*asphalt;
     l+=lit*wear*(vec3(.69,.656,.577)*stripes+vec3(.96,.61,.226)*(stopLine+dash));
     float cs=abs(cos(uvw.x*.45));float cs2=cs*cs;float cs4=cs2*cs2;
     l+=w*(.04+noise(uvw*vec2(1.,27.))*.28)*lit*vec3(.48,.83,.9)*(cs4*cs4*cs4);
     l+=w*lit*vec3(.6,.083,.012)*exp(-abs(P.x+2.2))*(.25+noise(uvw*vec2(.6,39.)));
   }
 }
 if(storm.x>.0001){
   float wet=max(n.y,0.)*weather.w;
   float facing=sat(dot(n,vec3(.354,.427,-.832)));
   l+=storm.x*vec3(.69,.814,1.)*(albedo*(.14+facing)+wet*(.12+.55*pow(1.-sat(dot(v,n)),4.)));
 }
 if(mechanism.z>.0001)
   l+=arcRadiance(n,v,dist,albedo)*mechanism.z;
 l=cityAir(l,v,dist,yard);
 // The capture sees the station through a wet window. Integrate the
 // small streaks into its low frequency blue transmission.
 if(pass==-1)l=mix(l,vec3(.058,.136,.19)*yard,.11*weather.x);
 frag=vec4(curve(l),1.);
}
`;

export const skyFragment = `#version 300 es
${frameHeader}
in vec3 P,N,C,restP;
in vec2 uv;
flat in int mat,fx;
out vec4 frag;
${noiseAndHelpers}
${curveHelper}
${stormSky}
void main(){
 float yard=windowTint.a;
 frag=vec4(curve(skyRadiance(normalize(P-eye),yard)),1.);
}
`;

export const hallFragment = `#version 300 es
${frameHeader}
uniform sampler2D paper;
uniform highp sampler2DArray materials;
in vec3 P,N,C,restP;
in vec2 uv;
flat in int mat,fx;
out vec4 frag;
${noiseAndHelpers}
${surfaceLightCore}
${curveHelper}
${stairLight}
void main(){
 vec3 n=normalize(N),v=normalize(eye-P);
 if(dot(v,n)<0.)n=-n;
 vec3 albedo=C*C;
 if(mat==10||mat==11||mat==18){
   vec3 ink=texture(paper,uv).rgb;
   albedo=mat==18?albedo*square(1.-ink.r*.995):albedo*ink*ink;
 }
 frag=vec4(curve(corridor(albedo,n,v)),1.);
}
`;

// Keep the expensive rain code out of the opaque and reflection shaders.
// The translucent range contains glass, dust, steam, halos and contact decals.
export const translucent = `#version 300 es
${frameHeader}
uniform sampler2D mirror,backdrop;
uniform highp sampler2DShadow depthMap,sunMap;
${probeLighting}
uniform bool refractGlass,refractPot;
${constants}
in vec3 P,N,C,restP;
in vec2 uv;
flat in int mat,fx;
out vec4 frag;
float square(float x){return x*x;}
${noiseAndHelpers}
${powerInterior}
${lightning}
uniform highp sampler2DArray materials;
${platformRadiance}
${projections}
${rain}
${projectionLight}
${curveHelper}
void main(){
 if(mat==8){
   vec3 v=normalize(eye-P);
   float yard=windowTint.a;
   if(fx==${Fx.Carafe}){
     vec3 n=normalize(N);
     float facing=dot(n,v);
     if(facing<=0.){frag=vec4(0.);return;}
     vec4 scuff=texture(materials,vec3(restP.zy*5.36,${Tile.Glass}.));
     float nick=texture(materials,vec3(restP.zy*3.6,2.)).a;
     float damage=smoothstep(.51,.81,nick);
     n=normalize(n+vec3(scuff.rgb-.45)*(.022+.027*damage));
     vec3 r=reflect(-v,n);
     float fresnel=.037+.963*pow(1.-min(facing,1.),5.);
     // Two finite fluorescent tubes, viewed through curved borosilicate.
     // Above the water line the front and back faces displace the shelf
     // image. At a grazing angle the long path is dominated by reflection.
     vec3 tubeHit=P+r*(1.751-P.y)/max(.02,r.y);
     float du=abs(tubeHit.x+3.719);
     float dz=min(abs(tubeHit.z-.79),abs(tubeHit.z+.366));
     float source=roomLight*smoothstep(.03,.25,r.y)*(1.-smoothstep(.27,.32,dz));
     float strip=source*(1.-smoothstep(.013,.031,du));
     float fringe=source*(1.-smoothstep(.018,.155,du));
     vec3 env=roomRadiance(P,r,.041+.23*damage);
     vec3 reflection=env/(.22+env);
     float outside=smoothstep(.16,.76,-r.z)*(1.-slats*.91)*yard;
     float band=1.-smoothstep(.091,.165,abs(r.y+.076));
     float sill=(1.-smoothstep(.003,.018,abs(r.y+.197)))*outside;
     float mullion=abs(fract((P.x+(P.z+3.)*r.x/max(.07,-r.z))/1.6)-.5);
     vec3 bay=vec3(.144,.389,.624)*outside*band*smoothstep(.006,.036,mullion);
     vec3 tint=reflection*.92+bay+vec3(.26,.64,.87)*sill;
     tint+=vec3(1.,.86,.62)*(strip+.18*fringe)+vec3(.073,.094,.069)*damage;
     float weight=min(.97,.042+.91*fresnel+.68*strip+.15*fringe+.19*outside+.44*sill+.054*damage);
     if(refractPot){
       vec3 ray=refract(-v,n,1./1.473);
       float rim=1.-smoothstep(.001,.019,abs(restP.y-1.153));
       float thickness=.0038+.004*rim+.0037*(1.-facing);
       vec3 q=P-eye+ray*thickness/max(.42,-dot(n,ray));
       vec2 st=gl_FragCoord.xy/view;
       vec2 through=.5+.5*lens*vec2(dot(q,cameraRight),dot(q,cameraUp))/max(.05,dot(q,cameraLook));
       vec2 bend=clamp(through-st,-19./view,19./view);
       vec3 behind=textureLod(backdrop,st+bend,0.).rgb;
       behind*=vec3(.952,.987,.967)-vec3(.12,.044,.089)*square(1.-facing);
       float transmission=.19+.57*smoothstep(.97,.999,1.-facing*.022);
       float alpha=weight+transmission*(1.-weight);
       frag=vec4((behind*transmission*(1.-weight)+tint*weight)/alpha,alpha);
     }else frag=vec4(tint,weight);
     return;
   }
   frag=wetGlass(normalize(N),v,gl_FragCoord.xy/view,yard);
   return;
 }
 float lit=powerFor(fx);
 if(mat==26){
   float radius=distance(uv,vec2(.5));
   float sparkle=smoothstep(.31,.98,sin(restP.z*131.+time*1.94*(1.-calm)));
   float spot=(1.-smoothstep(.04,.48,radius))*.53+(1.-smoothstep(.03,.213,radius))*(.39+.72*sparkle);
   vec3 toLamp=lamp-P;
   float cosine=dot(normalize(toLamp),vec3(-.07428,.92848,-.35839));
   float cone=smoothstep(.46,.93,cosine)*(1.-smoothstep(.41,.89,length(toLamp)));
   if(cone>.001&&toLamp.y>.035){
     vec4 q=shadowPosition(P);
     cone*=texture(depthMap,q.xyz/q.w*.5+.5);
   }else cone=0.;
   float travel=P.z+3.012;
   vec2 projected=P.xy+travel*vec2(.425,.514);
   float beam=portal(projected)*texture(sunMap,windowPosition(P).xyz*.5+.5);
   float dist=distance(P,eye);
   float depthFade=smoothstep(.14,.46,dist)*(1.-smoothstep(2.7,5.9,dist));
   vec3 air=platformLight(projected,travel)*.86+coldKey*(.09*windowTint.a+storm.x+.4*storm.y);
   vec3 light=sqrt(taskLight.rgb)*C*cone*taskLight.a+sqrt(air)*beam;
   ${dustScatter}
   float peak=max(.0001,max(light.r,max(light.g,light.b)));
   frag=vec4(light/peak,min(.83,depthFade*spot*peak*(.22+.48*sparkle)));return;
 }
 ${brassExposure}
 if(mat==15||mat==16||mat==20){
 float r=length(uv-.5)*2.;
 float alpha=square(max(0.,1.-r));
 if(fx==15||fx==43){
   vec2 q=uv-.5;
   float island=noise(q*13.)*.55+.45*noise(q*28.);
   float rough=abs(r-(fx==15?.697:.82)+.026*(island-.5));
   float mark=(1.-smoothstep(.013,.072,rough))*smoothstep(.12,.61,island);
   float moisture=fx==15?wetRing:missingRing;
   frag=vec4(mix(C,vec3(.34,.303,.236),.18*moisture),mark*moisture*.76);return;
 }
 if(mat==16){
   ${steamScatter}
 }
 if(fx==61){
   // Compact amber halation around each socket, occluded by the room.
   float halo=exp(-5.3*r)*(1.-smoothstep(.72,1.,r));
   // Leave the filament core white.
   frag=vec4(C,halo*(.86-.65*(1.-smoothstep(.0,.11,r)))*lit);return;
 }
 frag=vec4(C,alpha*(mat==20?.85:lit*.46));return;
 }
 frag=vec4(0.);
}
`;
export const fullscreen = `#version 300 es
precision highp float;
out vec2 uv;
void main(){
 uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
export const downsampleDepth = `#version 300 es
precision highp float;
in vec2 uv;
uniform highp sampler2D depth;
uniform sampler2D scene;
uniform bool gatherColor;
out vec4 reduced;
void main(){
 float d=textureLod(depth,uv,0.).r;
 reduced=vec4(max(.0001,1.000175-d)/.0345,
              gatherColor?textureLod(scene,uv,0.).rgb:vec3(0.));
}`;
// Integrate just the segment of each camera ray inside each light. The
// two shadow maps include the live blinds, the cat and the carried mug.
// Stratification is fixed in a still view. The density moves in world space.
export const scatter = `#version 300 es
${frameHeader}
${constants}
${lightning}
uniform highp sampler2DArray materials;
${platformRadiance}
${projections}
in vec2 uv;
uniform highp sampler2D depth;
uniform bool depthIsInvZ;
uniform highp sampler2DShadow depthMap,sunMap;
out vec4 frag;
${projectionLight}
float humidity(vec3 p,float drift){
 vec2 grid=p.xy+p.z*vec2(-.49,.38);
 grid=grid*vec2(2.45,3.8)+drift*vec2(.127,-.19);
 return textureLod(materials,vec3((grid+.5)/${tileSize}.,${Tile.Weather}.),0.).r;
}
// Signed open length above the lower edge of the last slat. Below it
// the whole interval is clear. The top of the stack is above the pane.
float openLength(float y,float pitch,float bar){
 float rows=floor(max(0.,y)/pitch);
 return y-rows*bar-clamp(y-rows*pitch,0.,bar);
}
// [1/1] Pade exponential for short steps. Attenuate the background
// even in a slat's shadow. Only the light scattered in needs visibility.
float intercept(inout float transmittance,float tau){
 float loss=transmittance*tau/(1.+.5*tau);
 transmittance-=loss;
 return loss;
}
float erfApprox(float x){
 float ax=abs(x);
 float t=1./(1.+.3275911*ax);
 float y=1.-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*exp(-ax*ax);
 return x<0.?-y:y;
}
void main(){
 vec2 screenPos=(2.*uv-1.)/lens;
 vec3 direction=front+rightV*screenPos.x+upV*screenPos.y;
 float rawDepth=textureLod(depth,uv,0.).r;
 float opaque=depthIsInvZ?1./max(.0001,rawDepth):.0345/max(.0001,1.000175-rawDepth);
 float z=opaque;
 if(direction.z<-.001)z=min(z,(-3.012-eye.z)/direction.z);
 if(direction.x>.001)z=min(z,(4.01-eye.x)/direction.x);
 float dirLen=length(direction);
 float extent=clamp(z*dirLen,0.,7.7);
 vec3 ray=direction/dirLen;
 // A repeating screen-space dither beats against the slats. Keep a
 // stable, uncorrelated offset for each scattering pixel instead.
 vec3 seed=fract(gl_FragCoord.xyx*vec3(.1031,.1030,.0973));
 seed+=dot(seed,seed.yzx+33.33);
 float jitter=fract((seed.x+seed.y)*seed.z);
 float drift=time*(1.-calm);
 vec3 reading=taskLight.rgb*taskLight.a;
 vec3 radiance=vec3(0.);
 float transmittance=1.-.0015*extent;
 // Project the whole camera ray into the plane of the glazing. Clipping
 // here keeps all the samples in bounds even when looking along the sill.
 const vec2 slope=vec2(.425,.514);
 vec2 origin=eye.xy+slope*(eye.z+3.012);
 vec2 velocity=ray.xy+slope*ray.z;
 vec2 inv=mix(vec2(-1.),vec2(1.),step(vec2(0.),velocity))/max(abs(velocity),vec2(.00001));
 vec2 mid=(vec2(0.,1.614)-origin)*inv;
 vec2 radius=vec2(3.96,1.027)*abs(inv);
 float enter=max(.0,max(mid.x-radius.x,mid.y-radius.y));
 float leave=min(extent,min(mid.x+radius.x,mid.y+radius.y));
 if(leave>enter){
   // Henyey-Greenstein phase, g=.43, plus the diffuse sky. Moisture
   // collects near the cold window and falls away inside the apartment.
   float denom=1.1849-.86*dot(ray,vec3(.354,.427,-.832));
   float phase=.8151*inversesqrt(denom)/denom;
   // Light skims the first clear gap under the blind. Intersection with
   // the actual slat stack keeps the ribbon moving as the cord is pulled.
   float lip=${blinds.top}-${blinds.count-1}.*blindPose.z+.514*(.012+${blinds.drop});
   float edgeLight=4.*slats*(1.-slats)*power.x*(1.-dawn);
   float forward=.31+phase*(.96+.44*edgeLight);
   float moisture=.004+.008*weather.x+.005*weather.y;
   vec3 sky=mix(vec3(.027,.082,.127)*windowTint.a,vec3(.89,.524,.264),dawn);
   sky+=coldKey*(storm.x*1.78+storm.y*.39)*(.57+.23*phase);
   float stride=(leave-enter)*.125;
   vec3 stepVec=ray*stride;
   vec3 start=eye+ray*enter;
   float span=velocity.y*stride;
   float pitch=blindPose.z,bar=min(pitch,2.*blindPose.w);
   float y=origin.y+velocity.y*enter-lip+blindPose.w;
   float clearStart=openLength(y,pitch,bar);
   bool filterSlats=slats>.001 && abs(span)>.0005 && max(y,y+8.*span)>0.;
   for(int i=0;i<8;i++){
     float offset=fract(jitter+float(i)*.618034);
     float coverage=1.;
     if(filterSlats){
       // A step can span several slats. Integrate their gaps, then map
       // one sample back into clear air so the shadow map (which also
       // contains the slats) still tests furniture and other blockers.
       float clearEnd=openLength(y+span,pitch,bar);
       coverage=clamp((clearEnd-clearStart)/span,0.,1.);
       float gap=mix(clearStart,clearEnd,offset);
       float rows=max(0.,floor(gap/max(.0001,pitch-bar))+1.);
       offset=clamp((gap+rows*bar-y)/span,0.,1.);
       clearStart=clearEnd;
       y+=span;
     }
     vec3 p=start+stepVec*offset;
     start+=stepVec;
     float travel=p.z+3.012;
     float nearPane=1./(1.+.34*travel*travel);
     float density=(.44+.56*nearPane)*(.34+1.32*humidity(p,drift));
     float weight=intercept(transmittance,moisture*density*stride);
     vec2 projection=p.xy+travel*slope;
     float visibility=coverage*texture(sunMap,windowPosition(p).xyz*.5+.5);
     if(slats>.001 && !filterSlats)visibility*=blindOpening(projection);
     if(visibility>.001){
       vec3 shaft=platformLight(projection,travel);
       if(edgeLight>.001){
         float justBelow=exp(-abs(projection.y-lip+.091)*15.8);
         shaft*=1.+edgeLight*justBelow*1.67;
       }
       vec3 source=sky*(.18+.82*nearPane)+shaft*forward;
       radiance+=source*weight*visibility;
     }
   }
 }
 // The shade tilts towards the keyboard. Restrict its scattering to a
 // sphere around the pool, then test the actual cone and shadow map.
 if(taskLight.a>.001){
   const vec3 axis=vec3(.07428,-.92848,.35839);
   vec3 toLamp=lamp-eye;
   vec3 toPool=toLamp+axis*.42;
   float centre=dot(toPool,ray);
   float chord2=.7225-dot(toPool,toPool)+centre*centre;
   if(chord2>0.){
     float halfSpan=sqrt(chord2);
     float nearT=max(0.,centre-halfSpan);
     float farT=min(extent,centre+halfSpan);
     if(farT>nearT){
       float stride=(farT-nearT)*.2;
       vec3 p=eye+ray*(nearT+jitter*stride);
       for(int i=0;i<5;i++){
         vec3 delta=lamp-p;
         float d2=dot(delta,delta);
         float invLen=inversesqrt(max(d2,.00001));
         float cone=smoothstep(.46,.93,dot(-delta,axis)*invLen)*(1.-smoothstep(.31,1.05,d2));
         if(cone>.001 && delta.y>.035){
           vec4 q=shadowPosition(p);
           float visibility=texture(depthMap,q.xyz/q.w*.5+.5);
           float weight=intercept(transmittance,(.011+.016*humidity(p*1.9,drift))*stride*cone);
           float forward=max(.0,dot(ray,delta)*invLen);
           radiance+=reading*visibility*weight*(.92+1.26*forward*forward)/(.057+d2);
         }
         p+=ray*stride;
       }
       vec3 bulb=toLamp+vec3(-.004,.042,.0);
       vec3 offset=bulb-ray*clamp(dot(bulb,ray),.0,extent);
       radiance+=reading*.351*exp(-length(offset)*13.2);
     }
   }
 }
 if(brewing>.0 && power.w>.0){
   // Integrate only the 20 cm column over the boiler vent. Its axis
   // follows the curl of a pair of travelling waves in the rising air.
   vec3 vent=vec3(-3.616,1.411,.865);
   vec3 centre=vent+vec3(0.,.102,0.)-eye;
   float t0=clamp(dot(centre,ray),0.,extent);
   vec3 miss=centre-ray*t0;
   if(dot(miss,miss)<.019){
     // Shorten the interval for a horizontal view so narrow filaments
     // at the vent still receive several integration samples.
     float span=.063+.082*abs(ray.y);
     float nearT=max(0.,t0-span);
     float stride=(min(extent,t0+span)-nearT)/8.;
     float vapour=0.;
     for(int i=0;i<8;i++){
       vec3 q=eye-vent+ray*(nearT+stride*(float(i)+jitter));
       float h=clamp(q.y*4.85,0.,1.);
       vec2 phase=vec2(8.,13.)*h-time*vec2(2.4,3.8)*(1.-calm);
       vec2 curl=vec2(cos(phase.y)*sin(phase.x),-cos(phase.x)*sin(phase.y));
       vec2 radius=(q.xz-.059*h*curl)/(.008+.025*h);
       radius.x+=.39*sin(phase.x+radius.y*1.72);
       vapour+=exp(-dot(radius,radius))*smoothstep(.0,.16,h)*(1.-smoothstep(.49,1.,h));
     }
     radiance+=vec3(1.,.839,.65)*vapour*stride*brewing*(.49+6.11*roomLight);
   }
 }
 if(roomLight>.001){
   vec3 toLantern=vec3(${lantern.join(',')})-eye;
   float t0=dot(toLantern,ray);
   float perp2=max(0.,dot(toLantern,toLantern)-t0*t0);
   if(perp2<2.2){
     const float k=2.02484567;
     const float norm=.4376734;
     float integral=exp(-4.1*perp2)*norm*(erfApprox(k*(extent-t0))-erfApprox(-k*t0));
     radiance+=vec3(.046,.016,.004)*roomLight*integral;
   }
 }
 ${projectionHaze}
 vec3 toOpal=opal-eye;
 vec3 offset=toOpal-ray*clamp(dot(toOpal,ray),0.,extent);
 vec3 halo=roomLight*vec3(.143,.046,.006)*exp(-dot(offset,offset)*27.);
 // Allocate more of RGBA8 to the very dark tails of the shafts. The
 // alpha channel covers the first 20 percent of extinction.
 frag=vec4(sqrt(radiance+halo),5.*(1.-transmittance));
}`;
// Extract highlights before filtering. Reads 1.6 MB half-res R16F depth when available.
export const highlights = `#version 300 es
precision highp float;
${frameBlock}
in vec2 uv;
uniform sampler2D scene;
uniform highp sampler2D depth;
uniform bool depthIsInvZ;
uniform vec2 invScene;
uniform float lensHeight;
out vec4 frag;
${horizonAO}
void main(){
 // Half-resolution Kawase down filter. Threshold before averaging so
 // small bright elements survive, but the result stays in [0,1].
 vec2 a=.82*invScene,b=vec2(-a.x,a.y);
 vec3 core=4.*max(textureLod(scene,uv,0.).rgb-.55,0.);
 core+=max(textureLod(scene,uv+a,0.).rgb-.55,0.)+max(textureLod(scene,uv-a,0.).rgb-.55,0.);
 core+=max(textureLod(scene,uv+b,0.).rgb-.55,0.)+max(textureLod(scene,uv-b,0.).rgb-.55,0.);
 frag=vec4(core*.25,obscurance());
}`;
export const bloomCombine = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D glow;
uniform vec2 size;
out vec4 frag;
// Four diagonal bilinear taps integrate the tent on each source mip.
// The distant lobe interpolates between the wide pyramid levels.
vec3 lift(float level,vec2 a){
 vec2 b=vec2(-a.x,a.y);
 return .25*(textureLod(glow,uv+a,level).rgb+textureLod(glow,uv-a,level).rgb+
             textureLod(glow,uv+b,level).rgb+textureLod(glow,uv-b,level).rgb);
}
void main(){
 vec2 pixel=1./size;
 vec3 near=textureLod(glow,uv,1.).rgb;
 vec3 middle=lift(1.85,3.16*pixel);
 vec3 far=lift(4.85,15.2*pixel);
 vec3 halo=.34*near+.37*middle+.29*far;
 // Backscatter from the red-sensitive emulsion sits just beyond the
 // bright edge. Keep it separate from broadband diffusion in RGB.
 float red=dot(max(middle+.11*far-1.11*near,0.),vec3(.52,.39,.09));
 red*=smoothstep(.004,.052,red);
 frag=vec4(halo,red);
}`;
export const post = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D scene,hud,glow,bloom,shafts,workspace;
uniform highp sampler2D depth,halfDepth;
uniform highp sampler3D grade;
uniform bool depthIsInvZ;
uniform float diopters;
uniform bool shaftsOn,exposing;
uniform int aaLevel;
uniform float focus,grain,pullIn,peek,handoff;
uniform vec2 size,invScene;
out vec4 frag;
float luma(vec3 x){return dot(x,vec3(.27,.58,.15));}
// FXAA on the scene only. Trace the two ends of a staircase along its
// tangent and resample across it by the estimated fractional coverage.
float luminanceAt(vec2 st){return luma(textureLod(scene,st,0.).rgb);}
vec2 edgeOffset(vec2 st,vec3 color){
 vec2 dx=vec2(invScene.x,0.),dy=vec2(0.,invScene.y);
 float c=luma(color);
 float n=luma(textureLodOffset(scene,st,0.,ivec2(0,1)).rgb);
 float s=luma(textureLodOffset(scene,st,0.,ivec2(0,-1)).rgb);
 float e=luma(textureLodOffset(scene,st,0.,ivec2(1,0)).rgb);
 float w=luma(textureLodOffset(scene,st,0.,ivec2(-1,0)).rgb);
 float hi=max(c,max(max(n,s),max(e,w)));
 float lo=min(c,min(min(n,s),min(e,w)));
 float span=hi-lo;
 if(span<max(.040,hi*.125))return vec2(0.);
 // A locally linear ramp has no sub-pixel curvature, even if its
 // contrast is large. Avoid the four diagonals and both span searches.
 vec2 curvature=vec2(n+s,e+w)-2.*c;
 if(max(abs(curvature.x),abs(curvature.y))<.055*span)return vec2(0.);
 // At native high density the AA footprint is small. A bilinear tap
 // centred between two rows integrates a pair of luminances; estimate
 // the contour end on both sides before extending the search. Keep the
 // long-span path for supersampling, low resolution and the peephole.
 if(aaLevel==1 && invScene.x*invScene.y<1./3810000. && peek<.01){
   bool alongX=abs(curvature.x)>=abs(curvature.y);
   vec2 slopes=(alongX?vec2(n,s):vec2(e,w))-c;
   bool forward=abs(slopes.x)>abs(slopes.y);
   float jump=forward?slopes.x:slopes.y;
   vec2 normal=(forward?1.:-1.)*(alongX?dy:dx);
   vec2 stepUV=alongX?dx:dy;
   vec2 mid=st+.5*normal;
   float target=c+.5*jump;
   vec2 ends=vec2(luminanceAt(mid-stepUV),luminanceAt(mid+stepUV))-target;
   float sub=smoothstep(.0,1.,abs(curvature.x+curvature.y)*.25/span);
   float subOffset=.59*sub*sub;
   vec2 reach=abs(ends);
   float nearer=ends.x*step(.0,reach.x-reach.y)+ends.y*step(.0,reach.y-reach.x);
   float corner=nearer*jump>0.?smoothstep(.06,.48,abs(reach.x-reach.y)/span):0.;
   return normal*max(subOffset,.319*corner);
 }
 float ne=luma(textureLodOffset(scene,st,0.,ivec2(1,1)).rgb);
 float nw=luma(textureLodOffset(scene,st,0.,ivec2(-1,1)).rgb);
 float se=luma(textureLodOffset(scene,st,0.,ivec2(1,-1)).rgb);
 float sw=luma(textureLodOffset(scene,st,0.,ivec2(-1,-1)).rgb);
 float acrossY=abs(nw+sw-2.*w)+2.*abs(curvature.x)+abs(ne+se-2.*e);
 float acrossX=abs(nw+ne-2.*n)+2.*abs(curvature.y)+abs(sw+se-2.*s);
 bool horizontal=acrossY>=acrossX;
 vec2 gradient=(horizontal?vec2(n,s):vec2(e,w))-c;
 bool positive=abs(gradient.x)>abs(gradient.y);
 float jump=positive?gradient.x:gradient.y;
 vec2 normal=(positive?1.:-1.)*(horizontal?dy:dx);
 vec2 tangent=horizontal?dx:dy;
 vec2 mid=st+.5*normal;
 float target=c+.5*jump;
 float threshold=.25*abs(jump);
 // The subpixel term is a lower bound on the final offset.
 float avg=(2.*(w+e+n+s)+nw+ne+sw+se)/12.;
 float subpixel=smoothstep(.0,1.,abs(avg-c)/span);
 float offset=(aaLevel>1?.75:.62)*subpixel*subpixel;
 // At the last FXAA step a hit and a miss both leave the same span
 // length. Its sign cannot affect coverage, so omit the final fetch.
 const float steps[7]=float[7](1.,2.5,4.5,6.5,8.5,10.5,14.5);
 int limit=aaLevel>1?7:5;
 float nearest=0.,farthest=aaLevel>1?22.5:10.5;
 for(int i=0;i<limit;i++){
   float d=steps[i];
   // Before finding either end, even the longest remaining contour
   // cannot beat a subpixel offset this large.
   if(nearest==0. && offset>=.5-d/(d+farthest))break;
   float ahead=luminanceAt(mid+d*tangent)-target;
   if(nearest>0.){
     if(abs(ahead)<threshold)continue;
     farthest=d;
     break;
   }
   float behind=luminanceAt(mid-d*tangent)-target;
   bool frontHit=abs(ahead)>=threshold, backHit=abs(behind)>=threshold;
   if(!frontHit && !backHit)continue;
   // A tie has zero coverage. A nearer end with the wrong polarity
   // rejects the edge regardless of where the other end lies.
   if((frontHit && backHit) || (frontHit?ahead:behind)*jump<=0.)break;
   nearest=d;
   if(frontHit)tangent=-tangent;
 }
 if(nearest>0.)offset=max(offset,.5-nearest/(nearest+farthest));
 return normal*offset;
}
// A near silhouette can never intercept a whole room's worth of light.
// Only resolve a second sample at an edge or if optical depth is too
// large for a short path. Match the exact receiver in the depth buffer.
vec4 airlight(vec2 st,float invZ,float slope){
 vec4 wide=textureLod(shafts,st,1.);
 // All city geometry lies behind the same pane. Passing a cable or
 // rooftop in the distance cannot change the path through the room.
 if(invZ<.143 || (slope<.019*invZ && wide.a*invZ<.14))return wide;
 vec2 size=vec2(textureSize(shafts,0));
 vec2 at=(floor(st*size)+.5)/size;
 float raw=textureLod(halfDepth,at,0.).x;
 float key=depthIsInvZ?raw:(1.000175-raw)/.0345;
 float weight=1.-smoothstep(.043,.26,abs(key-invZ)/max(.001,invZ));
 // A mismatching sample is often a narrow foreground occluder. Keep
 // the surrounding air, clipped to a plausible thickness on our ray.
 float remaining=1.-.89*smoothstep(.124,.31,wide.a*invZ);
 return mix(wide*remaining,textureLod(shafts,at,0.),weight);
}
// A small aperture rack only while inspecting a close prop. Defocus
// grows in reciprocal distance and only behind the subject. Reject taps
// from nearer geometry to preserve the outline of the hand and CRT.
${crossBilateral}
${indirectVisibility}
vec3 lensBlur(vec3 centre,float inverseZ,float circle){
 if(circle<.015)return centre;
 vec2 radius=min(7.,size.y*.0043)*circle/size;
 vec2 tap=vec2(0.,1.);
 vec3 color=centre;
 float total=1.;
 for(int i=0;i<8;i++){
   vec2 st=uv+radius*tap*(i<5?.89:.438);
   tap=mat2(-.73737,.67549,-.67549,-.73737)*tap;
   vec4 layer;
   if(depthIsInvZ)layer=textureLod(halfDepth,st,0.);
   else layer=vec4((1.000175-textureLod(depth,st,0.).x)/.0345,textureLod(scene,st,0.).rgb);
   float weight=(1.-smoothstep(.036,.278,layer.x-inverseZ))*(1.+3.*smoothstep(.39,.89,luma(layer.yzw)));
   color+=weight*layer.yzw;total+=weight;
 }
 return mix(centre,color/total,smoothstep(.0,.44,circle));
}
void main(){
 vec4 ui=exposing?vec4(0.):texture(hud,vec2(uv.x,1.-uv.y));
 if(peek>=${behindLens}){
   // Inverse equidistant wide-angle lens. One physical aperture in both
   // orientations, with a sliver of reflected brass around the image.
   vec2 xy=(uv-.5)*size/(min(size.x,size.y)*(.446-.113*(1.-peek)));
   float r=length(xy);
   float pupil=1.-smoothstep(.927,.999,r);
   float rim=exp(-abs(r-1.012)*104.)+.3*exp(-abs(r-1.038)*112.);
   vec3 col=vec3(.003,.004,.006)+vec3(.51,.319,.142)*rim*(.4+.24*xy.y-.12*xy.x);
   if(r<1.){
     vec2 radial=xy*tan(1.091*r)/max(.0001,r)*.26;
     vec2 sampleUV=.5+radial;
     if(aaLevel>0&&focus<1.)sampleUV+=edgeOffset(sampleUV,textureLod(scene,sampleUV,0.).rgb);
     vec2 offset=radial*r*r*.011;
     vec3 light=vec3(textureLod(scene,sampleUV+offset,0.).r,
       textureLod(scene,sampleUV,0.).g,textureLod(scene,sampleUV-offset,0.).b);
     light+=.42*textureLod(glow,sampleUV,3.).rgb+.48*textureLod(glow,sampleUV,5.).rgb;
     light*=1.-textureLod(glow,sampleUV,0.).a;
     float dust=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
     col+=pupil*(light*(1.-.56*r*r)+.033*(dust-.5)+vec3(.013,.029,.028)*r);
   }
   frag=vec4(mix(col*smoothstep(${behindLens},.85,peek),ui.rgb,ui.a),1.);
   return;
 }
 vec4 sampleColor=textureLod(scene,uv,0.);
 vec3 raw=sampleColor.rgb;
 // One exact receiver depth serves AO, focus and the shaft test. Take
 // derivatives before diverging on the phosphor mask or contact strength.
 float invZ=(1.000175-textureLod(depth,uv,0.).x)/.0345;
 float slope=fwidth(invZ);
 float circle=smoothstep(.11,1.58,diopters-invZ);
 // A fully defocused background is already integrated over a disc.
 // Keep the edge search on the focal plane and on silhouettes.
 bool edge=aaLevel>0&&focus<1.&&sampleColor.a>=.5&&(circle<.5||slope>.026*invZ);
 vec2 offset=edge?edgeOffset(uv,raw):vec2(0.);
 vec3 clean=offset==vec2(0.)?raw:textureLod(scene,uv+offset,0.).rgb;
 vec3 c=lensBlur(clean,invZ,circle);
 float v=dot(uv-.5,uv-.5);
 if(sampleColor.a>=.5){
   // The two outer wavelengths separate by at most 1.08 display pixels.
   if(v>.265 && focus==0.){
     vec2 fringe=normalize((uv-.5)*size)*(.54*smoothstep(.265,.5,v))/size;
     c.rb+=vec2(textureLod(scene,uv+offset+fringe,0.).r,
                textureLod(scene,uv+offset-fringe,0.).b)-clean.rb;
   }
   float visibility=1.-contactAt(uv,invZ,slope)*clamp((sampleColor.a-.6)*2.5,0.,1.);
   c*=multiBounce(visibility,c*c);
 }
 vec4 diffusion=textureLod(bloom,uv,0.);
 vec3 halo=diffusion.rgb;
 vec4 stock=textureLod(grade,(c*${gradeSize - 1}.+.5)/${gradeSize}.,0.);
 // Transfer part of the local hot core to its surroundings. Preserve
 // text contrast and keep the stock's highlight roll-off intact.
 vec3 source=2.*max(c-.55,0.);
 // The phosphor raster is already display-referred. Its saturated
 // syntax colours should survive the move into the terminal.
 c=sampleColor.a<.5?mix(c,stock.rgb,.12):stock.rgb;
 float brightness=stock.a;
 // Diffuse in approximately linear light. At a constant signal the
 // down/up pair returns the energy it removed from the core.
 c=sqrt(max(vec3(0.),c*c+.185*(halo-source)));
 // Lens scatter adds back the off-axis portion of unresolved lights.
 c+=(1.-c)*halo*vec3(.94,.79,.69);
 c+=(1.-c)*vec3(.48,.108,.022)*diffusion.a;
 if(shaftsOn){
   vec4 air=airlight(uv,invZ,slope);
   vec3 through=c*c*(1.-air.a*.2);
   c=sqrt(through+(1.-through)*air.rgb*air.rgb);
 }
 vec3 seed=fract(gl_FragCoord.xyx*vec3(.1031,.103,.0973));
 seed+=dot(seed,seed.yzx+33.33);
 float n=fract((seed.x+seed.y)*seed.z)-.5;
 // TPDF at one code value. Keep the two high-frequency sequences
 // independent of the film grain and stable during a stationary shot.
 vec2 q=gl_FragCoord.xy;
 float a=fract(52.982*fract(dot(q,vec2(.06711056,.00583715))));
 float b=fract(52.982*fract(dot(q,vec2(.00583715,-.06711056))));
 float stockGrain=(.54+.4*smoothstep(.01,.26,brightness))*(1.-smoothstep(.41,.89,brightness));
 c=c*(1.-v*(.069+.248*v))+grain*n*stockGrain+(a-b)/255.;
 if(pullIn>0.){
   vec2 ray=uv-.5;
   vec2 d=ray*pullIn*(.015+.172*dot(ray,ray));
   vec3 smear=vec3(0.);
   for(int i=1;i<=5;i++)smear+=textureLod(scene,uv-d*float(i)*.47,0.).rgb;
   c=mix(c,smear*.2,pullIn*smoothstep(.002,.273,v)*.62);
   c.rb+=pullIn*(vec2(textureLod(scene,uv-d*.17,0.).r,textureLod(scene,uv+d*.17,0.).b)-raw.rb)*.53;
   c+=pullIn*(halo*.54+vec3(.016,.052,.059)*(1.-smoothstep(.0,.32,v)));
   c*=1.-pullIn*smoothstep(.068,.43,v)*.49;
 }
 if(peek>0.)c*=1.-smoothstep(.43,${behindLens},peek);
 c=mix(c,raw,focus);
 // Let the raster sweep reveal each row once, without doubling the text.
 if(handoff>0.){
   float scan=smoothstep(0.,.065,uv.y+1.065*handoff-1.);
   c=mix(c,texture(workspace,uv).rgb,scan);
 }
 frag=vec4(mix(c,ui.rgb,ui.a),1.);
}`;

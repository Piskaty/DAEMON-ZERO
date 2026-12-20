import { probeLighting } from './probe';
import { mirrorScale } from './reflections';
import { stormSky } from './stormSky';
import { crossBilateral, horizonAO, indirectVisibility } from './occlusion';
import { gradeSize } from './filmStock';
import { poseCat, shadeCat } from './catShader';
import { lightning, windowLight } from './windowLight';
import { frameBlock } from './frameUniforms';
import { practicalProjection, practicalShadows, practicalShadowsFast } from './practicalShadows';
import { behindLens, stairLight } from './peephole';
import { Fx, M, Tile, tileSize } from './mesh';
import { carriageInterior } from './carriage';
import { streets } from './streets';
import { rain } from './rain';
import { makeLighting, surfaceLightCore } from './lighting';
import { cafe, fan, fanAngle, shade, blinds, chairAngle, chairPivot, chairSlide, filament, headsetOrigin, lantern, speakerTravel } from './space';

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
vec4 shadowPosition(vec3 p){
 vec3 d=p-lamp;
 float z=-d.y;
 return vec4(d.x*.48,d.z*.48,z*1.013-.08,z);
}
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
vec3 graspHand(vec3 p,float grasp){
  if(coord.x>=2.){
    float delay=(coord.x-2.)*.074;
    float loose=1.-smoothstep(.19+delay,.77+delay,grasp);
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
void dressArm(vec3 wrist,inout vec3 P${depthOnly ? '' : ',inout vec3 N'}) {
  // Bend a tube around the wrist-elbow axis. Skin its normals to each
  // cross-section instead of stretching a cylinder in world coordinates.
  float t=position.z;
  vec3 axis=elbow-wrist;
  vec3 bend=vec3(0.,-.047,0.);
  vec3 dir=normalize(axis+bend*(4.-8.*t));
  vec3 side=normalize(cross(dir,vec3(.001,1.,.0)));
  vec3 up=cross(side,dir);
  P=wrist+axis*t+bend*(4.*t*(1.-t))+side*position.x+up*position.y;
  ${depthOnly ? '' : 'N=normalize(side*normal.x+up*normal.y+dir*normal.z*.45);'}
}
void main(){
 ${depthOnly ? 'vec3 P=position;vec2 uv=coord;int mat=int(kind),fx=int(groupId);' : 'restP=position;P=position;N=normal;C=color;mat=int(kind);fx=int(groupId);uv=coord;'}
 if(fx!=0){
  if(((fx==16||fx==63)&&grip<=.001)||((fx==57||fx==64)&&carafe<=.001)||(fx==51&&stream<=.001)){
    gl_Position=vec4(0.,0.,2.,1.);return;
  }
  if(fx==62){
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
    float grasp=smoothstep(.0,.13,carafe);
    if(fx==57){
      vec3 base=vec3(-3.55,1.011,.777);
      vec3 local=P-base;
      local=graspHand(vec3(-local.z,local.y,local.x),grasp);
      P=base+vec3(local.z,local.y,-local.x);
    }
    float across=smoothstep(.31,.91,carafe);
    float tilt=smoothstep(.72,1.,carafe)*.98;
    float ct=cos(tilt),st=sin(tilt);
    mat2 hinge=mat2(ct,st,-st,ct);
    vec3 lip=vec3(-3.551,1.18,.99);
    vec3 delta=vec3(.236*smoothstep(.12,.45,carafe)-.099*across,
        .034*across+.218*sin(across*3.14159),-.56*across);
    if(mat==17 && tilt>0.){
      // A horizontal free surface in world space intersects the two
      // tapered sides of the pot. Collapse dry rings onto that surface.
      vec2 axis=vec2(-3.551,.866);
      vec2 radial=P.xz-axis;
      float radius=length(radial);
      vec2 radialDir=radial/max(.0001,radius);
      float dy=radialDir.y*st/ct;
      float level=min(1.11-.023*st,1.18-.088*st/ct);
      float cap=min((.124+.46*(1.053-level))/max(.05,1.+.46*dy),
                    (.124+.17*(level-1.053))/(1.-.17*dy));
      cap=clamp(cap,.076,.124);
      if(P.y>1.10){
        float r=cap*min(1.,radius/.096);
        P.xz=axis+radialDir*r;
        P.y=clamp(level+r*dy+P.y-1.11,.983,1.148);
        ${depthOnly ? '' : 'if(normal.y>.4)N=vec3(0.,ct,-st);'}
      }else if(P.y>level+radius*dy){
        P.xz=axis+radialDir*cap;
        P.y=max(.983,level+cap*dy);
      }
    }
    P.yz=hinge*(P.yz-lip.yz)+lip.yz;
    ${depthOnly ? '' : 'N.yz=hinge*N.yz;'}
    P+=delta;
    if(fx!=50){
       vec3 wrist=vec3(-3.469,1.062,.637);
       wrist.yz=hinge*(wrist.yz-lip.yz)+lip.yz;
       wrist+=delta;
       vec3 travel=(elbow-wrist)*.88*(1.-grasp);
       if(fx==64)dressArm(wrist+travel,P${depthOnly ? '' : ',N'});
       else P+=travel;
    }
  }else if(fx==51){
    P.y-=(1.-stream)*5.;P.z+=sin(P.y*73.+time*25.)*.0015;
  }else if(fx==${Fx.Vine}){
    if(pass!=2&&pass!=3&&pass<6){
      float swing=max(0.,2.3-P.y);
      P.xz+=vec2(.012,-.008)*sin(1.34*time+P.z*5.+P.y)*swing*swing*(1.-calm);
    }
  }else if(fx==${Fx.Fan}){
    // The driven blades rotate around the motor shaft. Exclude them from
    // cached shadows, which only include the stationary cage and motor.
    if(pass==2||pass==3||pass>=6){gl_Position=vec4(0.,0.,2.,1.);return;}
    vec3 axis=vec3(${-Math.sin(fanAngle)},0.,${Math.cos(fanAngle)});
    vec3 radial=P-rotor;
    float t=-time*3.46*(1.-calm)*step(.01,power.w);
    float c=cos(t),s=sin(t);
    P=rotor+c*radial+s*cross(axis,radial)+(1.-c)*axis*dot(axis,radial);
    ${depthOnly ? '' : 'N=c*N+s*cross(axis,N)+(1.-c)*axis*dot(axis,N);'}
  }else if(fx==59){
    P.x+=69.-mod(time*2.7+22.,138.); P.y+=.24*sin(time*.27);
  }else if(fx==52){
    P.x+=48.-mod(time*5.2,96.);
  }else if(fx==53){
    float dir=P.z< -7.?1.:-1.;
    P.x+=dir*mod(time*1.19+23.,46.)-dir*23.;
    P.y+=.024*sin(time*9.+dir*1.9);
  }else if(fx==4||fx==16||fx==63){
    float pitch=tip*.45;
    float cp=cos(pitch),sp=sin(pitch);
    if(fx==16)P=graspHand(P,reach);
    if(fx==63)P=vec3(.14,.051,.081);
    if(mat==17){
      // Match the widening cup. Keep the free surface level while sipping.
      uv=P.xz/.042;
      P.xz*=1.+fillCup*.034;
      vec2 tilt=lag.xz*2.9;
      P.y+=fillCup*.022+tan(pitch)*P.z+dot(tilt,P.xz);
      if(fillCup==0.)P.y-=.012;
      ${depthOnly ? '' : `N=normalize(N-vec3(tilt.x,0.,tilt.y));\n      N.yz=vec2(N.y*cp+N.z*sp,N.z*cp-N.y*sp);`}
    }
    mat2 tipCup=mat2(cp,sp,-sp,cp);
    if(mat!=16){P.yz=tipCup*P.yz;${depthOnly ? '' : 'N.yz=tipCup*N.yz;'}}
    float cr=cos(turn),sr=sin(turn);
    mat2 rotate=mat2(cr,sr,-sr,cr);
    P.xz=rotate*P.xz;${depthOnly ? '' : 'N.xz=rotate*N.xz;'}
    if(mat==16)P.xz=rightV.xz*position.x+vec2(-.008,.003)*uv.y;
    P+=mug;
    if(fx!=4){
      vec3 wrist=vec3(.14,.051,.081);
      wrist.yz=tipCup*wrist.yz;
      wrist.xz=rotate*wrist.xz;
      wrist+=mug;
      vec3 lean=(elbow-wrist)*.91*(1.-reach);
      lean.y+=.063*sin(reach*3.14159);
      if(fx==63)dressArm(wrist+lean,P${depthOnly ? '' : ',N'});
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
  }else if(fx==8){
    P.x+=bus;
  }else if(fx==11){
    P.x+=blanket*.31;
  }else if(fx==12){
    P.y-=.009*(1.-switched);
  }else if(fx==13){
    if(calm<.5)P.x+=.003*ringing*sin(time*59.);
  }else if(fx>=${Fx.CatBody}&&fx<=${Fx.CatFace}){
    ${poseCat(depthOnly)}
  }else if(fx==23){
    float row=round((4.3-P.y)/3.18);
    float center=4.3-row*3.18;
    float fold=calm>.5?0.:clamp((mod(time,84.)-39.-row*.33)*1.32,0.,1.);
    P.y=center+(P.y-center)*abs(cos(3.14159*fold));
  }
 }
 if(mat==26){
   vec3 drift=vec3(sin(P.y*56.+time*.46),cos(P.x*42.+time*.64),sin(time*.34+P.z*23.));
   P+=drift*.019*(1.-calm);
 }
 vec3 q=P-eye;
 vec2 xy=vec2(dot(q,rightV),dot(q,upV))*(pass<0?vec2(1.):lens);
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

const powerInterior = `
float powerFor(int f){
 if(f==0)return power.w;
 if(f==30)return switched*power.w;
 if(f==32)return 1.-off;
 if(f==33)return .06+.94*ringing;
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
 if(f==41)return .26+ringing;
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
float visibility(vec3 p){
 vec4 q=shadowPosition(p);
 vec3 st=q.xyz/q.w*.5+.5;
 if(q.w<.04||min(st.x,st.y)<.002||max(st.x,st.y)>.998)return 1.;
 return .085+.915*penumbra(depthMap,st-vec3(0.,0.,.00068),vec2(.00287));
}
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
float visibility(vec3 p){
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

function makeInteriorFragment(forReflection: boolean) {
  return `#version 300 es
${frameHeader}
uniform sampler2D paper,screen,scope,tabby,cards${forReflection ? '' : ',varnish,lacquer'};
uniform highp sampler2DShadow depthMap,sunMap;
uniform highp sampler3D lightField,bounceField;
uniform highp sampler2DArray materials;
${forReflection ? '' : 'uniform bool floorReflection,deskReflection;'}
${constants}
${lightning}
${forReflection ? '' : windowLight + probeLighting}
${projections}
in vec3 P,N,C,restP;
in vec2 uv;
flat in int mat,fx;
out vec4 frag;
${noiseAndHelpers}
${powerInterior}
${curveHelper}
${forReflection ? interiorShadowsFast : interiorShadowsFull}
${makeLighting(forReflection)}
void main(){
 vec3 n=normalize(N),v=normalize(eye-P);
 if(dot(v,n)<0.)n=-n;
 float yard=windowTint.a;
 ${forReflection ? `
 float path=max(0.,P.y-(pass==5?.8:0.))/max(.02,abs(v.y));
 float coverage=path/(path+.5);` : 'const float coverage=1.;'}
 if(mat==${M.Fur}){${shadeCat(forReflection)}}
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
 if(mat==17&&fx==4){
   // Thin, uneven rafts of bubbles cling to the rim after pouring.
   float rim=length(uv);
   float fleck=noise(uv*8.+noise(uv*3.));
   float foam=smoothstep(.78,.89,rim+.21*(fleck-.5));
   vec2 grid=uv*17.+fleck*.57;
   float bubble=length(fract(grid)-.5);
   float edge=1.-smoothstep(.04,.17,abs(bubble-.15-.17*hash(floor(grid))));
   albedo+=vec3(.46,.19,.057)*foam*(.06+heat*(.07+.4*edge+.37*fleck));
 }else if(mat==22){
   vec3 card=texture(cards,uv).rgb;
   albedo=card*card*1.75;
 }else if(mat==23){
   albedo*=1.08+.31*square(1.-abs(dot(v,n)));
 }else if(mat==10||mat==11||mat==18){
   vec3 ink=texture(paper,uv).rgb;
   albedo=mat==18?albedo*square(1.-ink.r*.995):albedo*ink*ink;
 }
 float lit=powerFor(fx);
 vec3 l;
 if(fx==${Fx.Opal}){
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
 }else if(mat==5||mat==11){
   float glow=lit;
   if(fx==34){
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
 }
 frag=vec4(curve(l),coverage);
}
`;
}

export const roomFragment = makeInteriorFragment(false);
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
   }
   if(fx==44)glow+=recorded*.33;
   if(fx==${Fx.Train}){
     float warning=smoothstep(11.45,11.67,railTime)*(1.-smoothstep(13.13,13.43,railTime));
     glow*=.1+doors*.21+warning*(1.+(1.-calm)*.74*sin(railTime*10.));
   }
   if(fx==48)glow*=1.-office*.83;
   l=albedo*(.009+glow*2.55);
 }else if(mat==6){
   l=windows(n,lit,v);
 }else{
   l=albedo*(.023+.085*max(n.y,0.))*(.043+lit+2.7*dawn);
   float damp=noise(P.xy*vec2(2.,.19));
   l*=.51+.65*damp+.26*noise(P.xz*4.8);
   l+=vec3(.008,.028,.034)*lit*weather.w*max(n.y,0.)*(.22+.61*damp);
   if(fx==2 && mat==2 && n.y>.55){
     // Broken reflections of the station canopy on wet carriage roofs.
     vec2 roof=vec2(P.x-train,P.z);
     vec2 waterUV=roof*vec2(.81,3.8);
     float puddle=noise(waterUV);
     float speck=noise(roof*vec2(37.,94.)+vec2(.0,time*9.));
     float seam=smoothstep(.44,.49,abs(fract(.83*roof.x)-.5));
     float reflectX=P.x-v.x*2.7+(puddle-.5)*.59;
     float fixture=abs(mod(reflectX,4.)-2.);
     float board=exp(-abs(reflectX-1.84)*.92);
     float water=weather.w*(.34+.67*puddle);
     float ripple=noise(roof*vec2(4.2,54.)+time*.51);
     float line=exp(-abs(P.z+11.46-.61*(puddle-.5))*1.89);
     float gloss=smoothstep(.46,.93,ripple+.55*(speck-.5));
     vec3 cold=vec3(.12,.59,.65)*exp(-fixture*2.2);
     vec3 warm=mix(vec3(1.,.257,.018),vec3(.14,.77,.81),fixedSign)*board;
     l*=.31+.22*puddle-.17*seam;
     l+=lit*water*(cold+warm)*(.032+gloss*2.31)*(.21+.79*line);
     l+=lit*weather.x*vec3(.18,.31,.32)*smoothstep(.865,.99,speck);
   }
   if(fx==20) l=station(l,n,v,lit);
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
     float head=uvw.x-(48.-mod(time*5.2,96.))+2.;
     float pool=exp(-abs(head+1.25)*.66-abs(uvw.y+8.13)*1.78);
     l+=lit*vec3(.55,.74,.96)*pool;
     l+=lit*vec3(.88,.16,.04)*exp(-abs(uvw.x-3.85)-abs(uvw.y+4.96));
     float crossing=min(abs(P.x+2.91),abs(P.x-8.41));
     float stripes=step(crossing,.83)*step(.49,fract(P.z/.563));
     float stopLine=step(abs(crossing-1.42),.052);
     float dash=step(abs(P.z+7.),.061)*step(.53,fract(P.x/3.))*step(1.64,crossing);
     float asphalt=noise(P.xz*vec2(1.34,4.6));
     float rut=abs(abs(mod(P.z+7.,2.)-1.)-.684);
     float tire=1.-smoothstep(.031,.158,rut+.044*asphalt);
     float wear=(.59+.42*noise(P.xz*26.))*(1.-.41*tire);
     l*=.53+.47*asphalt+.27*tire;
     vec2 sodium=vec2(mod(P.x+3.5,7.)-3.5,P.z+5.23);
     float streak=exp(-abs(sodium.x+.29*(asphalt-.5))*3.9-abs(sodium.y)*.71);
     l+=lit*w*vec3(.89,.46,.184)*(.31+asphalt)*(.24*exp(-dot(sodium,sodium)*.43)+streak);
     l+=lit*vec3(.95,.116,.018)*exp(-abs(head-3.7)*1.71-abs(uvw.y+8.13)*2.1)*asphalt;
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
 l=cityAir(l,v,dist,yard);
 // The capture sees the station through a wet window. Integrate the
 // small streaks into its low frequency blue transmission.
 if(pass<0)l=mix(l,vec3(.058,.136,.19)*yard,.11*weather.x);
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
${probeLighting}
uniform bool refractGlass;
${constants}
in vec3 P,N,C,restP;
in vec2 uv;
flat in int mat,fx;
out vec4 frag;
float square(float x){return x*x;}
${noiseAndHelpers}
${powerInterior}
${lightning}
${rain}
void main(){
 if(mat==8){
   vec3 v=normalize(eye-P);
   float yard=windowTint.a;
   if(fx==${Fx.Carafe}){
     vec3 n=normalize(N);
     float facing=dot(n,v);
     if(facing<=0.){frag=vec4(0.);return;}
     vec3 r=reflect(-v,n);
     float fresnel=.042+.958*pow(1.-min(facing,1.),5.);
     vec3 bar=vec3(-3.66,1.72,clamp(P.z+r.z*.62,-.51,1.09))-P;
     float strip=roomLight*smoothstep(.979,.999,dot(normalize(bar),r));
     float window=yard*smoothstep(.73,.96,-r.z);
     vec3 tint=vec3(.22,.31,.35)+vec3(.2,.37,.45)*window+roomLight*vec3(.25,.136,.04);
     vec3 glaze=roomRadiance(P,r,.083);
     vec3 reflection=glaze/(.26+glaze);
     // The pane is tall and near. Its projected sill runs along the
     // meniscus, with a second return through the curved rear wall.
     float image=smoothstep(.22,.86,-r.z)*(1.-slats*.86)*yard;
     float band=1.-smoothstep(.09,.165,abs(r.y+.076));
     float sill=(1.-smoothstep(.005,.022,abs(r.y+.197)))*image;
     tint+=vec3(.116,.329,.524)*image*band+vec3(.23,.64,.86)*sill;
     frag=vec4(tint*.77+reflection*.58+vec3(.72,.58,.34)*strip,
               min(.96,.047+.62*fresnel+.36*strip+.12*image+.27*sill));
     return;
   }
   frag=wetGlass(normalize(N),v,gl_FragCoord.xy/view,yard);
   return;
 }
 float lit=powerFor(fx);
 if(mat==26){
   float radius=distance(uv,vec2(.5));
   float sparkle=smoothstep(.48,.96,sin(dot(restP,vec3(71.,149.,13.))+time*2.7*(1.-calm)));
   float spot=(1.-smoothstep(.04,.48,radius))*.63+(1.-smoothstep(.03,.213,radius))*(.54+.81*sparkle);
   vec3 toLamp=lamp-P;
   float cone=smoothstep(.59,.91,normalize(toLamp).y)*(1.-smoothstep(.41,.89,length(toLamp)));
   float travel=P.z+3.012;
   vec2 projected=P.xy+travel*vec2(.425,.514);
   float carriage=power.x*exp(-abs(projected.x-train*.37)*.87);
   float beam=portal(projected)*(.12*power.x+.21*carriage+storm.x+.4*storm.y);
   float depthFade=smoothstep(.12,.47,distance(P,eye))*(1.-smoothstep(2.4,5.6,distance(P,eye)));
   vec3 light=C*cone*switched*power.w+coldKey*beam;
   frag=vec4(normalize(light+.0001),min(.89,depthFade*spot*max(light.r,light.b)*.64));return;
 }
 if(mat==15||mat==16||mat==20){
 float r=length(uv-.5)*2.;
 float alpha=square(max(0.,1.-r));
 if(fx==15||fx==43){frag=vec4(C,(1.-smoothstep(.021,.088,abs(r-.82)))*(fx==15?wetRing:missingRing)*.83);return;}
 if(mat==16){
   float t=time*(1.-calm);
   float h=uv.y;
   float drift=noise(vec2(uv.x*2.4,h*4.-t*.72))-.5;
   float dx=uv.x-.5+drift*.36+.09*sin(h*7.-t*1.72);
   float mist=noise(vec2(dx*13.,h*6.-t*1.5));
   float plume=1.-smoothstep(.0,.19+.12*h,abs(dx));
   float curl=exp(-square((dx+.095*sin(h*10.+t*1.1))*23.));
   alpha=(plume+curl*.83)*smoothstep(.06,.22,h)*(1.-h)*mist;
   frag=vec4(mix(C,vec3(1.,.823,.614),switched*power.w),heat*alpha*.56);return;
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
out float invZ;
void main(){
 float d=textureLod(depth,uv,0.).r;
 invZ=max(.0001,1.000175-d)/.0345;
}`;
// Integrate the visible part of each light shaft, up to the nearest
// opaque object or the windows. Jitter is stationary to avoid crawling in
// still views. The two depth maps include the live blinds and carried mug.
export const scatter = `#version 300 es
${frameHeader}
${constants}
${windowLight}
${lightning}
${projections}
in vec2 uv;
uniform highp sampler2D depth;
uniform bool depthIsInvZ;
uniform highp sampler2DShadow depthMap,sunMap;
out vec4 frag;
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
 float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 float yard=dot(power,vec4(.34,.18,.27,.21));
 vec3 blue=mix(vec3(.26,.64,.76)*yard,vec3(1.,.72,.46),dawn);
 vec3 reading=mix(vec3(1.,.51,.196),vec3(1.,.16,.031),alert)*switched*power.w;
 float phase=max(.0,dot(ray,vec3(.35,.43,-.831)));
 float phase2=phase*phase;
 float dust=(.014+.027*phase2)*(.74+weather.y*.46);
 vec3 radiance=vec3(0.);
 // Forward scatter from the bulb, clipped by the actual scene depth.
 vec3 toBulb=lamp+vec3(-.004,.042,.0)-eye;
 float along=clamp(dot(toBulb,ray),.0,extent);
 vec3 deltaBulb=toBulb-along*ray;
 float aura=exp(-length(deltaBulb)*10.7);
 float stepLength=extent/9.;
 float forwardScatter=.039+.14*(phase2*phase2*phase);
 float moisture=.45+.59*weather.x+.38*weather.y;
 float drift=time*.24*(1.-calm);
 bool hasLamp=switched*power.w>.001;
 if(hasLamp){
   vec3 toL=lamp-eye;
   float tl=clamp(dot(toL,ray),0.,extent);
   vec3 closest=toL-tl*ray;
   if(dot(closest,closest)>2.25)hasLamp=false;
 }
 vec3 stepVec=ray*stepLength;
 vec3 p=eye+stepVec*jitter;
 vec3 st=windowPosition(p).xyz*.5+.5;
 vec3 dSt=vec3((stepVec.x+.425*stepVec.z)*.225,(stepVec.y+.514*stepVec.z)*.568,stepVec.z*.301)*.5;
 for(int i=0;i<9;i++){
   if(max(abs(st.x-.5),abs(st.y-.5))<.493){
     float visibility=texture(sunMap,st);
     if(visibility>.001){
       float travel=p.z+3.012;
       float beam=visibility/(1.+.51*travel*travel);
       float carriage=exp(-abs(p.x-train*.37)*.68)*power.x;
       radiance+=dust*beam*(blue+vec3(.59,.294,.096)*carriage);
       vec2 projection=p.xy+travel*vec2(.425,.514);
       float slatted=portal(projection);
       vec3 shaft=platformLight(projection,travel);
       shaft+=coldKey*(storm.x*.52+storm.y*.19)*(.38+.66*phase2);
       radiance+=visibility*slatted*shaft*moisture*forwardScatter;
     }
   }
   if(hasLamp){
     vec3 delta=lamp-p;
     if(delta.y>.035 && delta.y<1.38){
       float d2=dot(delta,delta);
       float invLen=inversesqrt(d2);
       float cone=smoothstep(.64,.935,delta.y*invLen);
       if(cone>.001){
         vec4 q=shadowPosition(p);
         float lampVis=texture(depthMap,q.xyz/q.w*.5+.5);
         if(lampVis>.001){
           float scatter=.072+.015*sin(17.*p.x+21.*p.z+drift*2.);
           radiance+=reading*lampVis*cone*scatter/(.039+d2);
         }
       }
     }
   }
   p+=stepVec;
   st+=dSt;
 }
 radiance*=stepLength;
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
     radiance+=vec3(1.,.839,.65)*vapour*stride*brewing*(1.12+9.32*roomLight);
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
     radiance+=vec3(.094,.042,.016)*roomLight*integral;
   }
 }
 vec3 toOpal=opal-eye;
 vec3 offset=toOpal-ray*clamp(dot(toOpal,ray),0.,extent);
 vec3 halo=roomLight*vec3(.204,.067,.009)*exp(-dot(offset,offset)*22.);
 frag=vec4(radiance+reading*aura*.455+halo,min(opaque*.125,1.));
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
uniform bool shaftsOn;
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
 float ne=luma(textureLodOffset(scene,st,0.,ivec2(1,1)).rgb);
 float nw=luma(textureLodOffset(scene,st,0.,ivec2(-1,1)).rgb);
 float se=luma(textureLodOffset(scene,st,0.,ivec2(1,-1)).rgb);
 float sw=luma(textureLodOffset(scene,st,0.,ivec2(-1,-1)).rgb);
 float acrossY=abs(nw+sw-2.*w)+2.*abs(n+s-2.*c)+abs(ne+se-2.*e);
 float acrossX=abs(nw+ne-2.*n)+2.*abs(w+e-2.*c)+abs(sw+se-2.*s);
 bool horizontal=acrossY>=acrossX;
 vec2 gradient=(horizontal?vec2(n,s):vec2(e,w))-c;
 bool positive=abs(gradient.x)>abs(gradient.y);
 float jump=positive?gradient.x:gradient.y;
 vec2 normal=(positive?1.:-1.)*(horizontal?dy:dx);
 vec2 tangent=horizontal?dx:dy;
 vec2 mid=st+.5*normal;
 float target=c+.5*jump;
 float threshold=.25*abs(jump);
 vec2 endDelta=vec2(0.),dist=vec2(1.);
 // Spend extra taps on long contours in High even when the canvas is
 // too large to supersample. Flat pixels bypass both searches.
 // FXAA 3.11 quality search. Dense taps next to the centre, then
 // accelerate out along the span. The last step bounds an open end.
 const float spanSteps[8]=float[8](1.,2.5,4.5,6.5,8.5,10.5,14.5,22.5);
 int limit=aaLevel>1?8:6;
 for(int i=0;i<limit;i++){
   bool left=abs(endDelta.x)<threshold, right=abs(endDelta.y)<threshold;
   if(!left && !right)break;
   float stepSize=spanSteps[i];
   if(left){
     endDelta.x=luminanceAt(mid-stepSize*tangent)-target;
     dist.x=stepSize;
   }
   if(right){
     endDelta.y=luminanceAt(mid+stepSize*tangent)-target;
     dist.y=stepSize;
   }
 }
 float nearest=dist.x<dist.y?endDelta.x:endDelta.y;
 float cover=nearest*jump>0.?.5-min(dist.x,dist.y)/(dist.x+dist.y):0.;
 // Unresolved one-pixel slats and wires can have no clear endpoint.
 float avg=(2.*(w+e+n+s)+nw+ne+sw+se)/12.;
 float subpixel=smoothstep(.0,1.,abs(avg-c)/span);
 float offset=max(cover,(aaLevel>1?.75:.62)*subpixel*subpixel);
 return normal*offset;
}
// Bilinear filtering normally blends the glow behind a chair onto its
// front edge. Use a second level only when the coarse depth agrees.
vec3 airlight(vec2 st,float invZ){
 float z=min(1.,.125/max(.0001,invZ));
 vec4 wide=textureLod(shafts,st,1.48);
 float distance=abs(z-wide.a);
 if(distance<.024)return wide.rgb;
 vec4 near=textureLod(shafts,st,0.);
 float weight=1.-smoothstep(.028,.16,abs(z-near.a));
 return mix(wide.rgb,near.rgb,smoothstep(.02,.089,distance))*mix(.1,1.,weight);
}
// A small aperture rack only while inspecting a close prop. Defocus
// grows in reciprocal distance and only behind the subject. Reject taps
// from nearer geometry to preserve the outline of the hand and CRT.
${crossBilateral}
${indirectVisibility}
vec3 lensBlur(vec3 centre,float inverseZ){
 if(diopters<.05)return centre;
 float circle=smoothstep(.11,1.58,diopters-inverseZ);
 if(circle<.015)return centre;
 vec2 radius=min(7.,size.y*.0043)*circle/size;
 vec2 tap=vec2(0.,1.);
 vec3 color=centre;
 float total=1.;
 for(int i=0;i<8;i++){
   vec2 st=uv+radius*tap*(i<5?.89:.438);
   tap=mat2(-.73737,.67549,-.67549,-.73737)*tap;
   float z=(1.000175-textureLod(depth,st,0.).x)/.0345;
   vec3 tint=textureLod(scene,st,0.).rgb;
   float weight=(1.-smoothstep(.036,.278,z-inverseZ))*(1.+3.*smoothstep(.39,.89,luma(tint)));
   color+=weight*tint;total+=weight;
 }
 return mix(centre,color/total,smoothstep(.0,.44,circle));
}
void main(){
 vec4 ui=texture(hud,vec2(uv.x,1.-uv.y));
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
 vec2 offset=(aaLevel==0||focus>=1.||sampleColor.a<.5)?vec2(0.):edgeOffset(uv,raw);
 // One exact receiver depth serves AO, focus and the shaft test. Take
 // derivatives before diverging on the phosphor mask or contact strength.
 float invZ=(1.000175-textureLod(depth,uv,0.).x)/.0345;
 float slope=fwidth(invZ);
 vec3 clean=offset==vec2(0.)?raw:textureLod(scene,uv+offset,0.).rgb;
 vec3 c=lensBlur(clean,invZ);
 float v=dot(uv-.5,uv-.5);
 if(sampleColor.a>=.5){
   // The two outer wavelengths separate by at most 1.08 display pixels.
   if(v>.265 && focus==0.){
     vec2 fringe=normalize((uv-.5)*size)*(.54*smoothstep(.265,.5,v))/size;
     c.rb+=vec2(textureLod(scene,uv+offset+fringe,0.).r,
                textureLod(scene,uv+offset-fringe,0.).b)-clean.rb;
   }
   float visibility=1.-contactAt(uv,invZ,slope);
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
   vec3 light=airlight(uv,invZ);
   c+=(1.-c)*light;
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

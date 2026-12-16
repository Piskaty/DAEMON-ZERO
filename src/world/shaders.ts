import { windowLight } from './windowLight';
import { frameBlock } from './frameUniforms';
import { practicalProjection, practicalShadows, practicalShadowsFast } from './practicalShadows';
import { behindLens, stairLight } from './peephole';
import { Fx, M } from './mesh';
import { carriageInterior } from './carriage';
import { streets } from './streets';
import { rain } from './rain';
import { makeLighting, surfaceLightCore } from './lighting';
import { cafe, fan, fanAngle, shade, blinds, chairAngle, chairPivot, chairSlide, filament, headsetOrigin, lantern, speakerTravel } from './space';

// Shared UBO + camera + projection helpers. Space is right handed, Y up.
const frameHeader = `
precision highp float;
${frameBlock}
uniform vec3 eye,front,rightV,upV;
uniform highp int pass;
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
    float angle=mix(.28,1.21,slats);
    float ca=cos(angle),sa=sin(angle);
    mat2 rot=mat2(ca,sa,-sa,ca);
    float plane=fx==3?-3.:4.;
    float z=fx==3?P.z-plane:plane-P.x;
    vec2 local=rot*vec2(P.y-y,z-${blinds.drop});
    P.y=${blinds.top}-row*mix(${blinds.spacing},${blinds.extended},slats)+local.x;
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
 vec2 xy=vec2(dot(q,rightV),dot(q,upV))*lens;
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

const noiseAndHelpers = `
float sat(float v){return clamp(v,0.,1.);}
float hash(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
`;

const curveHelper = `
vec3 curve(vec3 c){
 // Film response in scene light. Start the shoulder below white, then
 // gently bring very saturated highlights back towards the illuminant.
 c=max(vec3(0.),c);
 float light=dot(c,vec3(.255,.65,.095));
 c=mix(c,vec3(light),.21*smoothstep(1.05,6.,light));
 return sqrt(c*(1.65*c+.135)/(c*(1.65*c+.92)+.163));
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
 if(f==54)return power.w*(.14+.86*brewing);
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
 // Rotate the kernel across subpixel samples to integrate a soft edge.
 vec2 axis=vec2(1.,.42)+sampleOffset*view*.68;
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
uniform sampler2D paper,screen,scope,cards${forReflection ? '' : ',varnish,lacquer'};
uniform highp sampler2DShadow depthMap,sunMap;
uniform highp sampler3D lightField,bounceField;
uniform highp sampler2DArray materials;
${forReflection ? '' : 'uniform bool floorReflection,deskReflection;'}
${constants}
${forReflection ? '' : windowLight}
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
 float yard=power.w*.28+power.x*.25+power.y*.25+power.z*.22;
 if(mat==9){
   // Resolve four points across the curved pixel footprint before applying
   // scanlines. Reflections and reduced resolution use the cheaper mip sample.
   vec3 pix;
   ${forReflection ? `pix=texture(screen,uv,-.45).rgb;` : `
   if(detail>.78){
     vec2 dx=.22*dFdx(uv),dy=.22*dFdy(uv);
     pix=.25*(texture(screen,uv-dx-dy,-1.45).rgb+texture(screen,uv+dx-dy,-1.45).rgb+
              texture(screen,uv-dx+dy,-1.45).rgb+texture(screen,uv+dx+dy,-1.45).rgb);
   }else pix=texture(screen,uv,-.45).rgb;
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
   float line=uv.y*tubeRaster.x;
   float scans=1.-smoothstep(.40,.50,fwidth(line));
   // Resolve the phosphor grille only at close range. The last part of
   // the move fades every optical treatment out of the live texture.
   vec3 terminal=pix;
   float beam=.5+.5*cos(line*6.2831853);
   float scan=scans*min(.65,tubeRaster.y*2.7);
   pix*=1.-scan*(1.-beam);
   pix+=tubeInk.rgb*tubeInk.a*(1.-off)*(.1+scan*beam+pix*.65);
   float grille=1.-smoothstep(.00051,.0015,fwidth(uv.x));
   pix*=1.+grille*.069*cos(uv.x*2010.62+vec3(0.,2.094,4.189));
   float sweep=1.-smoothstep(.0,.21,abs(uv.y-1.25+1.65*focus));
   pix+=pullIn*scans*sweep*(.029+pix*.34)*vec3(.48,1.,.92);
   vec3 room=vec3(.06,.094,.11)*square(1.-abs(dot(v,n)))+.031*vec3(.6,.95,1.)*step(.5,sin(uv.y*71.+v.y*11.))*smoothstep(.6,.95,uv.y);
   room+=vec3(.041,.085,.118)*(coat*.39+falloff*blinds)*yard;
   float grime=texture(materials,vec3(uv*vec2(1.38,.95),2.)).b;
   float lampImage=length((curveUV-vec2(.114,.921))*vec2(1.,.67));
   room+=vec3(.18,.072,.019)*exp(-lampImage*16.)*switched*power.w;
   room*=.63+.83*grime;
   // Zero scene alpha marks the already filtered glyphs for the FXAA pass.
   frag=vec4(mix(pix*1.51*(1.-edge*.33)+room*.77+.011,terminal,focus),0.);return;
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
   frag=vec4((trace*raster*1.24+spill*.28)*(1.-off)+glass,1.);return;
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
   l=vec3(1.,.42,.106)*paper*(.011+lit*(.61+3.1*filament*filament));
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
 frag=vec4(curve(l),1.);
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
${noiseAndHelpers}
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
 float yard=power.w*.28+power.x*.25+power.y*.25+power.z*.22;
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
 l=cityAir(l,v,dist,yard);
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
void main(){
 vec3 ray=normalize(P-eye);
 float yard=power.w*.28+power.x*.25+power.y*.25+power.z*.22;
 vec2 p=ray.xz/max(.125,ray.y+.09)+time*vec2(.004,.001);
 float cloud=noise(p*1.23)*.53+noise(p*2.7)*.29+noise(p*6.6)*.14+noise(p*13.4)*.04;
 float low=exp(-max(0.,ray.y)*3.3);
 vec3 night=mix(vec3(.001,.006,.02),vec3(.045,.148,.253),low);
 night*=.14+1.5*cloud;
 night+=vec3(.012,.036,.091)*low*power.x*(.46+smoothstep(.26,.65,cloud));
 night+=vec3(.058,.024,.009)*low*power.z*smoothstep(.35,.8,cloud)*exp(-abs(ray.x+.12)*3.6);
 vec3 sunrise=mix(vec3(.099,.205,.28),vec3(1.,.612,.331),low)*(.55+.97*cloud);
 frag=vec4(curve(mix(night*(.21+yard),sunrise,dawn)),1.);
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
uniform bool refractGlass;
${constants}
in vec3 P,N,C,restP;
in vec2 uv;
flat in int mat,fx;
out vec4 frag;
float square(float x){return x*x;}
${noiseAndHelpers}
${powerInterior}
${rain}
void main(){
 if(mat==8){
   vec3 v=normalize(eye-P);
   float yard=dot(power,vec4(.25,.25,.22,.28));
   frag=wetGlass(normalize(N),v,gl_FragCoord.xy/view,yard);
   return;
 }
 float lit=powerFor(fx);
 if(mat==26){
   float spot=1.-smoothstep(.06,.49,distance(uv,vec2(.5)));
   float scatter=square(sat(1.-length(P.xz-lamp.xz)*3.1));
   frag=vec4(C,spot*(.18+scatter*.59)*switched*power.w);return;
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
 vec3 reading=mix(vec3(1.,.49,.18),vec3(1.,.16,.031),alert)*switched*power.w;
 float phase=max(.0,dot(ray,vec3(.35,.43,-.831)));
 float phase2=phase*phase;
 float dust=(.014+.027*phase2)*(.74+weather.y*.46);
 vec3 radiance=vec3(0.);
 // Forward scatter from the bulb, clipped by the actual scene depth.
 vec3 toBulb=lamp+vec3(-.004,.042,.0)-eye;
 float along=clamp(dot(toBulb,ray),.0,extent);
 vec3 deltaBulb=toBulb-along*ray;
 float aura=exp(-length(deltaBulb)*10.7);
 float stepLength=extent/12.;
 float forwardScatter=.032+.129*(phase2*phase2*phase);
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
 for(int i=0;i<12;i++){
   if(max(abs(st.x-.5),abs(st.y-.5))<.493){
     float visibility=texture(sunMap,st);
     if(visibility>.001){
       float travel=p.z+3.012;
       float beam=visibility/(1.+.51*travel*travel);
       float carriage=exp(-abs(p.x-train*.37)*.68)*power.x;
       radiance+=dust*beam*(blue+vec3(.59,.294,.096)*carriage);
       vec2 projection=p.xy+travel*vec2(.425,.514);
       float shafts=sin(projection.x*8.6+sin(projection.y+drift)*.27);
       radiance+=visibility*platformLight(projection,travel)*(.57+.43*shafts*shafts)*moisture*forwardScatter;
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
           float scatter=.083+.022*sin(17.*p.x+sin(21.*p.z+drift)+drift*2.);
           radiance+=reading*lampVis*cone*scatter/(.039+d2);
         }
       }
     }
   }
   p+=stepVec;
   st+=dSt;
 }
 radiance*=stepLength;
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
 frag=vec4(radiance+reading*aura*.38+halo,min(opaque*.125,1.));
}`;
// Extract highlights before filtering. Reads 1.6 MB half-res R16F depth when available.
export const highlights = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D scene;
uniform highp sampler2D depth;
uniform bool depthIsInvZ;
uniform vec2 invScene;
uniform float lensHeight;
out vec4 frag;
float contactInvZ(vec2 delta,float invZ,float scale){
 float p=textureLod(depth,uv+delta,0.).x-invZ;
 float q=textureLod(depth,uv-delta,0.).x-invZ;
 vec2 v=vec2(p,q)*scale;
 float bend=smoothstep(.015,.39,v.x+v.y);
 vec2 close=1.-smoothstep(vec2(.39),vec2(1.48),abs(v));
 return bend*dot(close,smoothstep(vec2(.0),vec2(.18),v));
}
float contactRaw(vec2 delta,float d,float radius){
 float p=d-textureLod(depth,uv+delta,0.).x;
 float q=d-textureLod(depth,uv-delta,0.).x;
 vec2 v=vec2(p,q)*radius;
 float bend=smoothstep(.015,.39,v.x+v.y);
 vec2 close=1.-smoothstep(vec2(.39),vec2(1.48),abs(v));
 return bend*dot(close,smoothstep(vec2(.0),vec2(.18),v));
}
float obscurance(){
 if(lensHeight==0.)return 0.;
 float raw=textureLod(depth,uv,0.).r;
 float z=depthIsInvZ?1./max(.0001,raw):.0345/max(.0001,1.000175-raw);
 if(z>7.)return 0.;
 float px=clamp(lensHeight*.022/z,2.,14.);
 vec2 delta=px*invScene;
 float ao;
 if(depthIsInvZ){
   float scale=z*z/.13;
   ao=contactInvZ(delta*vec2(.61,.15),raw,scale)+contactInvZ(delta*vec2(-.15,.61),raw,scale);
   ao+=contactInvZ(delta*vec2(.96,-1.23),raw,scale)+contactInvZ(delta*vec2(1.23,.96),raw,scale);
   if(z<4.2){
     float far=contactInvZ(delta*vec2(2.13,.77),raw,scale*.62)+contactInvZ(delta*vec2(-.77,2.13),raw,scale*.62);
     ao+=far*.86*(1.-smoothstep(3.,4.2,z));
   }
 }else{
   float scale=z*z/(.0345*.13);
   ao=contactRaw(delta*vec2(.61,.15),raw,scale)+contactRaw(delta*vec2(-.15,.61),raw,scale);
   ao+=contactRaw(delta*vec2(.96,-1.23),raw,scale)+contactRaw(delta*vec2(1.23,.96),raw,scale);
   if(z<4.2){
     float far=contactRaw(delta*vec2(2.13,.77),raw,scale*.62)+contactRaw(delta*vec2(-.77,2.13),raw,scale*.62);
     ao+=far*.86*(1.-smoothstep(3.,4.2,z));
   }
 }
 return min(.47,ao*.125);
}
void main(){
 vec2 d=.52*invScene;
 vec3 a=textureLod(scene,uv+d,0.).rgb;
 vec3 b=textureLod(scene,uv-d,0.).rgb;
 vec3 c=textureLod(scene,uv+vec2(d.x,-d.y),0.).rgb;
 vec3 e=textureLod(scene,uv+vec2(-d.x,d.y),0.).rgb;
 vec3 bright=max(a-.55,0.)+max(b-.55,0.)+max(c-.55,0.)+max(e-.55,0.);
 frag=vec4(bright*.51,obscurance());
}`;
export const bloomCombine = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D glow;
uniform vec2 size;
uniform float encodeScale;
out vec4 frag;
void main(){
 vec3 halo=.34*textureLod(glow,uv,1.42).rgb+.41*textureLod(glow,uv,3.).rgb+
   .61*textureLod(glow,uv,4.8).rgb+.68*textureLod(glow,uv,6.48).rgb;
 vec2 pitch=vec2(1./size.x,0.)*clamp(size.y/900.,.62,2.);
 vec3 glint=(textureLod(glow,uv-12.*pitch,2.3).rgb+textureLod(glow,uv+12.*pitch,2.3).rgb)*.14;
 glint+=(textureLod(glow,uv-38.*pitch,3.8).rgb+textureLod(glow,uv+38.*pitch,3.8).rgb)*.072;
 halo+=glint*vec3(.89,.97,1.16);
 frag=vec4(halo*encodeScale,1.);
}`;
export const post = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D scene,hud,glow,bloom,shafts,workspace;
uniform highp sampler2D depth,halfDepth;
uniform bool depthIsInvZ;
uniform float bloomDecode;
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
 if(span<max(.037,hi*.119))return vec2(0.);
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
 int limit=aaLevel>1?6:4;
 for(int i=0;i<limit;i++){
   bool left=abs(endDelta.x)<threshold, right=abs(endDelta.y)<threshold;
   if(!left && !right)break;
   float stepSize=1.+float(i*(i+1))*.5;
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
 float subpixel=smoothstep(.04,1.,abs(avg-c)/span);
 float offset=max(cover,.58*subpixel*subpixel);
 return normal*offset;
}
// Bilinear filtering normally blends the glow behind a chair onto its
// front edge. Use a second level only when the coarse depth agrees.
vec3 airlight(vec2 st){
 float raw=textureLod(halfDepth,st,0.).x;
 float z=depthIsInvZ?min(1.,.125/max(.0001,raw)):min(1.,.0043125/max(.0001,1.000175-raw));
 vec4 wide=textureLod(shafts,st,1.13);
 float distance=abs(z-wide.a);
 if(distance<.024)return wide.rgb;
 vec4 near=textureLod(shafts,st,0.);
 float weight=1.-smoothstep(.028,.16,abs(z-near.a));
 return mix(wide.rgb,near.rgb,smoothstep(.02,.089,distance))*mix(.1,1.,weight);
}
// A small aperture rack only while inspecting a close prop. Defocus
// grows in reciprocal distance and only behind the subject. Reject taps
// from nearer geometry to preserve the outline of the hand and CRT.
vec3 lensBlur(vec3 centre){
 if(diopters<.05)return centre;
 float inverseZ=(1.000175-textureLod(depth,uv,0.).x)/.0345;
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
 vec3 c=lensBlur(offset==vec2(0.)?raw:textureLod(scene,uv+offset,0.).rgb);
 c*=1.-textureLod(glow,uv,0.).a;
 vec3 halo=textureLod(bloom,uv,0.).rgb*bloomDecode;
 // Colour density in the midtones, cooler toe and soft highlight rolloff.
 float brightness=luma(c);
 c=mix(vec3(brightness),c,1.062-.16*smoothstep(.57,.98,brightness));
 // Gentle density in the toe keeps detail in dark stained wood. The
 // shadows pick up cool skylight, but the lamp pool stays neutral.
 c=(c-.24)*1.099+.231;
 c+=vec3(.007,.021,.029)*(1.-smoothstep(.09,.38,brightness));
 c=max(vec3(.013,.019,.025),c);
 // Dense whites bleed in the direction of their dominant channel. Keep
 // weak midtones out of the bloom chain so lettering stays crisp.
 c+=halo*vec3(1.26,1.18,1.09)*(1.-c*.89);
 // Broadband optical scatter from hot light sources. Preserve local
 // contrast in the saturated signs and the monitor type.
 float flare=luma(halo);
 c+=vec3(1.,.94,.83)*flare*(.19+.44*smoothstep(.18,.67,flare))*(1.-c);
 if(shaftsOn){
   vec3 light=airlight(uv);
   c+=(1.-c)*light;
 }
 vec3 seed=fract(gl_FragCoord.xyx*vec3(.1031,.103,.0973));
 seed+=dot(seed,seed.yzx+33.33);
 float n=fract((seed.x+seed.y)*seed.z)-.5;
 float v=dot(uv-.5,uv-.5);
 c=c*(1.-v*(.22+.61*v))+grain*n*(.72+.65*brightness);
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

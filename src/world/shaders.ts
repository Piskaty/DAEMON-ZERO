import { streets } from './streets';
import { rain } from './rain';
import { lighting } from './lighting';
import { speakerTravel } from './space';
// Shared by the depth, reflection and visible passes. Space is right handed, Y up.
const common = `
precision highp float;
uniform vec3 eye,front,rightV,upV,lamp,tube;
uniform vec2 lens,view;
uniform vec2 tubeRect;
uniform float detail,carafe,stream,brewing,tip,cord,calm;
uniform float time,focus,slide,train,bus,slats,drawer,cable,blanket,switched,alert,heat;
uniform vec4 power,weather; // rail, homes, crown, block / rain, smog, wind, wetness
uniform float dawn,lease,fixedSign,ringing,off,op,wipe,night,office,bulletin,watch;
uniform highp int pass;
uniform vec3 mug,clearSpot,ringPos,otherRing,elbow;
uniform float grip,fillCup,turn,wetRing,missingRing,doors,amber,late,beat,news,recorded,dark;
uniform vec4 displayTime;
uniform sampler2D paper,screen,mirror,scope,cards,backdrop,varnish;
uniform highp sampler2DShadow depthMap,sunMap;
uniform highp sampler3D lightField;
uniform highp sampler2DArray materials;
uniform bool refractGlass,floorReflection;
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
export const vertex = `#version 300 es
${common}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 coord;
layout(location=3) in vec3 color;
layout(location=4) in float kind;
layout(location=5) in float groupId;
out vec3 P,N,C;
out vec2 uv;
flat out int mat,fx;
void main(){
 P=position;N=normal;C=color;mat=int(kind);fx=int(groupId);uv=coord;
 if(fx==1)P+=vec3(-.488,0,.873)*slide;
 if(fx==2)P.x+=train;
 if(fx==3){
 if(P.z< -10.){P.y-=(25.72-P.y)*office*2.2;}
 else P.y-=(2.91-P.y)*slats*4.2;
 }
 if(fx==6)P.x+=cord*(2.91-P.y);
 if(fx==50||fx==57){
 // Slide out from the filter, lift across the cup, then pour around the spout.
 float across=smoothstep(.31,.91,carafe);
 float tilt=smoothstep(.72,1.,carafe)*.98;
 mat2 hinge=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt));
 vec3 lip=vec3(-3.551,1.18,.99);
 vec3 delta=vec3(.236*smoothstep(.12,.45,carafe)-.099*across,
     .034*across+.218*sin(across*3.14159),-.56*across);
 P.yz=hinge*(P.yz-lip.yz)+lip.yz;
 N.yz=hinge*N.yz;
 P+=delta;
 if(fx==57){
    vec3 wrist=vec3(-3.486,1.063,.636);
    wrist.yz=hinge*(wrist.yz-lip.yz)+lip.yz;
    wrist+=delta;
    vec3 reach=(elbow-wrist)*(1.-smoothstep(.0,.14,carafe));
    float sleeve=mat==3?clamp((position.x+3.486)/.465,0.,1.):0.;
    P+=reach+sleeve*(elbow-wrist-reach-vec3(.465,0.,0.));
    P.y-=.088*sin(sleeve*3.14159);
    if(carafe<=.001)P.y-=5.;
 }
 }
 if(fx==51){P.y-=(1.-stream)*5.;P.z+=sin(P.y*73.+time*25.)*.0015;}
 if(mat==26){
   vec3 drift=vec3(sin(P.y*56.+time*.46),cos(P.x*42.+time*.64),sin(time*.34+P.z*23.));
   P+=drift*.019*(1.-calm);
 }
 if(fx==59){P.x+=69.-mod(time*2.7+22.,138.); P.y+=.24*sin(time*.27);}
 if(fx==52)P.x+=48.-mod(time*5.2,96.);
 if(fx==53){
 float dir=P.z< -7.?1.:-1.;
 P.x+=dir*mod(time*1.19+23.,46.)-dir*23.;
 P.y+=.024*sin(time*9.+dir*1.9);
 }
 if(fx==4||fx==16){
 if(fx==16&&grip<.02)P.y-=9.;
 float pitch=tip*.28;
 if(mat==17){
   // Match the widening cup. Keep the free surface level while sipping.
   uv=P.xz/.042;
   P.xz*=1.+fillCup*.034;
   P.y+=fillCup*.022+tan(pitch)*P.z;
   if(fillCup==0.)P.y-=.012;
   N.yz=vec2(N.y*cos(pitch)+N.z*sin(pitch),N.z*cos(pitch)-N.y*sin(pitch));
 }
 mat2 tipCup=mat2(cos(pitch),sin(pitch),-sin(pitch),cos(pitch));
 if(mat!=16){P.yz=tipCup*P.yz;N.yz=tipCup*N.yz;}
 mat2 rotate=mat2(cos(turn),sin(turn),-sin(turn),cos(turn));
 P.xz=rotate*P.xz;N.xz=rotate*N.xz;
 if(mat==16)P.xz=rightV.xz*position.x+vec2(-.008,.003)*uv.y;
 P+=mug;
 }
 if(fx==15)P+=ringPos;
 if(fx==43)P+=otherRing;
 if(fx==14||fx==49)P.x+=train+doors*(fx==14?.39:-.39);
 if(fx==5)P+=vec3(-.488,0,.873)*drawer*.265;
 if(fx==7||fx==58){
 float pull=smoothstep(.0,.48,cable),fall=smoothstep(.42,.93,cable);
 // Withdraw along the side socket axis, then drop to the desk. Only the
 // slack section follows the boot; the far termination remains stationary.
 vec3 travel=vec3(${speakerTravel.join(',')})*vec3(pull,fall,pull);
 P+=travel*(fx==7?1.:1.-smoothstep(0.,.32,coord.y));
 }
 if(fx==8)P.x+=bus;
 if(fx==11)P.x+=blanket*.31;
 if(fx==12)P.y-=.009*(1.-switched);
 if(fx==13&&calm<.5)P.x+=.003*ringing*sin(time*59.);
 if(fx==23){
 float row=round((4.3-P.y)/3.18);
 float center=4.3-row*3.18;
 float fold=calm>.5?0.:clamp((mod(time,84.)-39.-row*.33)*1.32,0.,1.);
 P.y=center+(P.y-center)*abs(cos(3.14159*fold));
 }
 vec3 q=P-eye;
 vec2 xy=vec2(dot(q,rightV),dot(q,upV))*lens;
 float z=dot(q,front);
 gl_Position=vec4(xy,1.00035*z-.069,z);
 if(mat==9&&pass==0&&focus>0.){
 // Morph the active rectangle and overscan together. Keep the final texture 1:1.
 vec2 ratio=tubeRect;
 vec2 dest=(uv*2.-1.)/ratio;
 gl_Position=mix(gl_Position,vec4(dest*.3,-.24,.3),focus);
 }
 if(pass==2)gl_Position=shadowPosition(P);
 if(pass==3)gl_Position=windowPosition(P);
 if(pass==4&&(mat==13||(mat==3&&position.y<.027)))gl_Position=vec4(0.,0.,2.,1.);
}
`;
export const depth = `#version 300 es
precision highp float;
void main(){}
`;
export const fragment = `#version 300 es
${common}
in vec3 P,N,C;
in vec2 uv;
flat in int mat,fx;
out vec4 frag;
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
vec3 curve(vec3 c){c=max(vec3(0.),c);return sqrt(c*(1.55*c+.09)/(c*(1.55*c+.86)+.16));}
float penumbra(highp sampler2DShadow tex,vec3 st,vec2 span){
 float s=texture(tex,st);
 s+=texture(tex,st+vec3(span*vec2(-.42,1.),0.));
 s+=texture(tex,st+vec3(span*vec2(.42,-1.),0.));
 s+=texture(tex,st+vec3(span*vec2(1.,.42),0.));
 s+=texture(tex,st+vec3(span*vec2(-1.,-.42),0.));
 return s*.2;
}
float visibility(vec3 p){
 vec4 q=shadowPosition(p);
 vec3 st=q.xyz/q.w*.5+.5;
 if(q.w<.04||min(st.x,st.y)<.002||max(st.x,st.y)>.998)return 1.;
 return .085+.915*penumbra(depthMap,st-vec3(0.,0.,.00068),vec2(.00142));
}
float skyShadow(vec3 p){
 vec3 st=windowPosition(p).xyz*.5+.5;
 float bounds=max(abs(st.x-.5),abs(st.y-.5));
 if(bounds>.5)return 0.;
 return (1.-smoothstep(.473,.5,bounds))*penumbra(sunMap,st-vec3(0.,0.,.0011),vec2(.00091,.0022));
}
${lighting}
float powerFor(int f){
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
 if(f==24||f==25||f==40)return 1.;
 if(f==26)return max(power.y,night);
 if(f==29)return late;
 if(f==30)return switched*power.w;
 if(f==32)return 1.-off;
 if(f==33)return .06+.94*ringing;
 if(f==44)return .12+watch;
 if(f==54)return power.w*(.14+.86*brewing);
 if(f==42)return power.w*(P.z<0.?1.:.9+.1*sin(time*1.1));
 if(f==41)return .26+ringing;
 return power.w;
}
${streets}
${rain}
void main(){
 vec3 n=normalize(N),v=normalize(eye-P);
 if(dot(v,n)<0.)n=-n;
 float dist=length(eye-P),lit=powerFor(fx);
 float yard=power.w*.28+power.x*.25+power.y*.25+power.z*.22;
 vec2 st=gl_FragCoord.xy/view;
 if(mat==24){frag=vec4(curve(skyline(-v,yard)),1.);return;}
 if(mat==8){frag=wetGlass(n,v,st,yard);return;}
 if(mat==9){
 vec2 ratio=tubeRect;
 vec2 tex=(uv-.5)/ratio+.5;
 float mask=step(0.,min(tex.x,tex.y))*step(max(tex.x,tex.y),1.);
 vec3 pix=texture(screen,tex).rgb*mask*(1.-off);
 float edge=pow(length((uv-.5)*1.32),4.);
 vec2 curveUV=uv+vec2(dot(v,vec3(.873,0,.488)),v.y)*.091;
 float blinds=smoothstep(.22,.241,fract(curveUV.y*28.))*smoothstep(.27,.4,curveUV.x);
 float coat=(1.-smoothstep(.0,.06,abs(curveUV.y-.862)))*blinds;
 float falloff=smoothstep(.44,.9,curveUV.y)*smoothstep(.0,.29,curveUV.x);
 float scans=1.-smoothstep(.0012,.0027,fwidth(uv.y));
 pix*=1.-scans*.064*(1.+cos(uv.y*2261.94));
 vec3 room=vec3(.06,.094,.11)*pow(1.-abs(dot(v,n)),2.)+.031*vec3(.6,.95,1.)*step(.5,sin(uv.y*71.+v.y*11.))*smoothstep(.6,.95,uv.y);
 room+=vec3(.041,.085,.118)*(coat*.39+falloff*blinds)*yard;
 frag=vec4(mix(pix*1.32*(1.-edge*.46)+room+.015,pix,focus),1.);return;
 }
 if(mat==12){frag=vec4(texture(scope,vec2(uv.x,1.-uv.y)).rgb*(1.-off),1.);return;}
 if(mat==26){
   float spot=1.-smoothstep(.06,.49,distance(uv,vec2(.5)));
   float scatter=pow(sat(1.-length(P.xz-lamp.xz)*3.1),2.);
   frag=vec4(C,spot*(.18+scatter*.59)*switched*power.w);return;
 }
 if(mat==15||mat==16||mat==20){
 float r=length(uv-.5)*2.;
 float alpha=pow(max(0.,1.-r),2.);
 if(fx==15||fx==43){frag=vec4(C,(1.-smoothstep(.021,.088,abs(r-.82)))*(fx==15?wetRing:missingRing)*.83);return;}
 if(mat==16){
   float t=time*(1.-calm);
   float h=uv.y;
   float drift=noise(vec2(uv.x*2.4,h*4.-t*.72))-.5;
   float dx=uv.x-.5+drift*.36+.09*sin(h*7.-t*1.72);
   float mist=noise(vec2(dx*13.,h*6.-t*1.5));
   alpha=(1.-smoothstep(.0,.245+.12*h,abs(dx)))*smoothstep(.06,.22,h)*(1.-h)*mist*.85;
 }
 if(fx==45)alpha*=1.-fixedSign;
 frag=vec4(C,alpha*(mat==20?.85:mat==16?heat*.36:lit*.46));return;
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
 }
 if(mat==22){
 vec3 card=texture(cards,uv).rgb;
 albedo=card*card*1.75;
 }
 if(mat==23)albedo*=1.08+.31*pow(1.-abs(dot(v,n)),2.);
 if(mat==10||mat==11||mat==18){
 vec2 coord=uv;
 if(fx==45&&fixedSign>.7)coord.x+=.125;
 if(fx==23&&bulletin>0.&&news>floor((4.4-P.y)/3.18))coord.x+=.125;
 vec3 ink=texture(paper,coord).rgb;
 albedo=mat==18?C*C*(1.-ink*.79):C*C*ink*ink;
 }
 bool outside=(P.z< -3.09||P.x>4.18||P.y<-.3);
 vec3 l=vec3(0);
 if(mat==25){
   float filament=1.-abs(uv.y-.5)*1.7;
   float washi=.77+.31*texture(materials,vec3(uv*vec2(4.,1.),3.)).b;
   l=vec3(1.,.352,.068)*washi*(.011+lit*(.73+3.32*filament*filament));
 }else if(mat==5||mat==11){
 float glow=lit;
 if(fx==35&&calm<.5)glow*=.2+.8*smoothstep(.72,1.,sin(time*2.7));
 if(fx==45){glow*=1.-smoothstep(.02,.08,fixedSign)*(1.-smoothstep(.72,.93,fixedSign));if(fixedSign>.7)albedo=vec3(.14,.81,.82)*texture(paper,vec2(uv.x+.125,uv.y)).rrr;}
 if(fx==22&&amber>0.)albedo.g+=albedo.r*.37;
 if(fx==23&&bulletin>0.&&news>floor((4.4-P.y)/3.18))albedo=vec3(.46,.79,1.)*texture(paper,vec2(uv.x+.125,uv.y)).rrr;
 if(fx==34){
 vec2 cell=fract(uv*vec2(8.,16.))*vec2(4.,1.);
 vec2 digit=vec2(fract(cell.x),cell.y);
 float h=displayTime[int(clamp(floor(cell.x),0.,3.))];
 int code=int(h+.5);
 int seg[10]=int[10](119,36,93,109,46,107,123,37,127,111);
 bool line=abs(digit.x-.5)<.31&&abs(fract(digit.y*2.+.5)-.5)<.083;
 bool side=abs(abs(digit.x-.5)-.32)<.06;
 int bit=line?int(floor(digit.y*2.+.5))*3:side?(digit.x<.5?1:2)+(digit.y>.5?3:0):7;
 albedo=vec3(.98,.13,.025)*float((seg[code]>>bit)&1);
 }
 if(fx==61)glow*=1.33;
 if(fx==35)glow*=1.-dark;
 if(fx==2||fx==14||fx==49){
   float px=P.x-train;
   float windowY=clamp((P.y+1.36)*1.19,.0,1.);
   glow*=.19+.57*windowY+.52*smoothstep(.78,.97,windowY);
   glow*=.74+.26*hash(vec2(floor(px+.5),9.));
 }
 if(mat==11&&outside){
   float mask=texture(materials,vec3(P.xy*vec2(.14,.41),2.)).b;
   glow*=1.23+.24*mask;
 }
 if(fx==44)glow+=recorded*.33;
 if(fx==48)glow*=1.-office*.83;
 if(fx==30&&alert>0.)albedo.gb*=.21;
 l=albedo*(.013+glow*2.55);
 }else if(outside){
 l=albedo*(.06+.24*max(n.y,0.))*(.043+lit+dawn);
 if(mat==6)l=windows(n,lit,v);
 else{
   float damp=noise(P.xy*vec2(2.,.19));
   l*=.51+.65*damp+.26*noise(P.xz*4.8);
   l+=vec3(.034,.12,.17)*lit*weather.w*max(n.y,0.)*(.22+.61*damp);
   if(fx==2||fx==14||fx==49||fx==20){
     float strip=exp(-abs(P.y-1.43)*1.59);
     l+=lit*vec3(.033,.143,.193)*strip;
     l+=lit*vec3(.087,.012,.003)*exp(-abs(P.x-1.84)*.87)*max(.0,n.y+.18);
   }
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
 // Paint in road space to keep coplanar markings stable four storeys down.
 float crossing=min(abs(P.x+2.91),abs(P.x-8.41));
 float stripes=step(crossing,.83)*step(.49,fract(P.z/.563));
 float stopLine=step(abs(crossing-1.42),.052);
 float dash=step(abs(P.z+7.),.061)*step(.53,fract(P.x/3.))*step(1.64,crossing);
 float wear=.72+.27*noise(P.xz*26.);
 l+=lit*wear*(vec3(.69,.656,.577)*stripes+vec3(.96,.61,.226)*(stopLine+dash));

 l+=w*(.04+noise(uvw*vec2(1.,27.))*.28)*lit*vec3(.48,.83,.9)*pow(abs(cos(uvw.x*.45)),12.);
 l+=w*lit*vec3(.6,.083,.012)*exp(-abs(P.x+2.2))*(.25+noise(uvw*vec2(.6,39.)));
 }
 }else{
 l=shadeInterior(albedo,n,v,yard,lit);
 }
 if(outside)l=cityAir(l,v,dist,yard);
 frag=vec4(curve(l),1.);
}
`;
export const fullscreen = `#version 300 es
precision highp float;
out vec2 uv;
void main(){
 uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
// Extract highlights before filtering. This keeps small emitters alive in
// the coarser levels, even beside much darker materials.
export const highlights = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D scene;
uniform highp sampler2D depth;
uniform float lensHeight;
out vec4 frag;
// Opposing depth samples cancel on a sloping plane. Reject unrelated
// foreground objects and distant city geometry instead of drawing halos.
float contact(vec2 delta,float d,float radius){
 float p=d-textureLod(depth,uv+delta,0.).x;
 float q=d-textureLod(depth,uv-delta,0.).x;
 vec2 v=vec2(p,q)*radius;
 float bend=smoothstep(.015,.39,v.x+v.y);
 vec2 close=1.-smoothstep(vec2(.39),vec2(1.48),abs(v));
 return bend*dot(close,smoothstep(vec2(.0),vec2(.18),v));
}
float obscurance(){
 if(lensHeight==0.)return 0.;
 float d=textureLod(depth,uv,0.).r;
 float z=.0345/max(.0001,1.000175-d);
 if(z>7.)return 0.;
 float px=clamp(lensHeight*.022/z,2.,14.);
 vec2 delta=px/vec2(textureSize(depth,0));
 float scale=z*z/(.0345*.13);
 float ao=contact(delta*vec2(.61,.15),d,scale)+contact(delta*vec2(-.15,.61),d,scale);
 ao+=contact(delta*vec2(.96,-1.23),d,scale)+contact(delta*vec2(1.23,.96),d,scale);
 return min(.34,ao*.12);
}
void main(){
 vec2 d=.52/vec2(textureSize(scene,0));
 vec3 a=textureLod(scene,uv+d,0.).rgb;
 vec3 b=textureLod(scene,uv-d,0.).rgb;
 vec3 c=textureLod(scene,uv+vec2(d.x,-d.y),0.).rgb;
 vec3 e=textureLod(scene,uv+vec2(-d.x,d.y),0.).rgb;
 vec3 bright=max(a-.42,0.)+max(b-.42,0.)+max(c-.42,0.)+max(e-.42,0.);
 frag=vec4(bright*.435,obscurance());
}`;
export const post = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D scene,hud,glow;
uniform float focus,grain;
out vec4 frag;
float luma(vec3 x){return dot(x,vec3(.27,.58,.15));}
// Filter along high-contrast edges. The live terminal returns to exact
// pixel sampling as focus reaches one and the HUD bypasses all lens effects.
vec3 antialias(vec3 c,vec2 stepUV){
 vec3 a=textureLod(scene,uv+stepUV*vec2(-.5,.5),0.).rgb;
 vec3 b=textureLod(scene,uv+stepUV*vec2(.5,.5),0.).rgb;
 vec3 d=textureLod(scene,uv+stepUV*vec2(-.5,-.5),0.).rgb;
 vec3 e=textureLod(scene,uv+stepUV*vec2(.5,-.5),0.).rgb;
 vec2 dir=vec2(luma(a+b-d-e),luma(a+d-b-e));
 float span=max(abs(dir.x),abs(dir.y));
 if(span<.094)return c;
 dir=stepUV*dir/max(.073,min(abs(dir.x),abs(dir.y))+.048);
 dir=clamp(dir,-3.3*stepUV,3.3*stepUV)*.284;
 return .36*c+.32*(textureLod(scene,uv+dir,0.).rgb+textureLod(scene,uv-dir,0.).rgb);
}
void main(){
 vec3 raw=textureLod(scene,uv,0.).rgb;
 vec3 c=antialias(raw,1./vec2(textureSize(scene,0)));
 c*=1.-textureLod(glow,uv,0.).a;
 vec3 halo=.34*textureLod(glow,uv,1.42).rgb+.41*textureLod(glow,uv,3.).rgb+
   .61*textureLod(glow,uv,4.8).rgb+.68*textureLod(glow,uv,6.48).rgb;
 // Colour density in the midtones, cooler toe and soft highlight rolloff.
 c=mix(vec3(luma(c)),c,1.145);
 c=(c-.208)*1.103+.206;
 c+=vec3(.004,.012,.025)*(1.-smoothstep(.0,.44,luma(c)));
 c=max(vec3(.006,.011,.017),c);
 c+=halo*(1.-c*.77);
 float n=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
 float v=dot(uv-.5,uv-.5);
 c=c*(1.-v*(.25+.81*v))+grain*n;
 vec4 ui=texture(hud,vec2(uv.x,1.-uv.y));
 frag=vec4(mix(mix(c,raw,focus),ui.rgb,ui.a),1.);
}`;

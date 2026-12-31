import { frameBlock } from './frameUniforms';
import { Fx } from './mesh';
import { basinJet } from './mugDrain';
import { probeLighting } from './probe';
import { basin, dripSpeed, dripTime, exitSpeed, gravity, litresPerMinute, outlet, parcels, strike, travelTime, waste } from './sink';
import { clamp, type Vec } from './space';
import type { Rect, Sector, WindowProjection } from './visibility';

// Rotate about the two physical cartridges in the main, reflected and
// shadow cameras. Off points outboard, open points towards the player.
export const tapPose = (depthOnly: boolean) => `
  }else if(fx==${Fx.TapHot}||fx==${Fx.TapCold}){
    bool red=fx==${Fx.TapHot};
    float a=1.57079633*(red?-plumbing.x:plumbing.y);
    vec2 pivot=vec2(${basin.back - 4},red?-${basin.hot}:-${basin.cold});
    mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));
    P.xz=pivot+R*(P.xz-pivot);
    ${depthOnly ? '' : 'N.xz=R*N.xz;'}
`;

// Only the water needs transmission. Bound the entire wet patch including
// the air above it and pad for the displacement at the rim of the stream.
export const sinkBox = [-3.759, .775, -.514, -3.461, 1.215, -.163] as const;
export const potBox: Sector = [-3.698, .967, .713, -3.406, 1.195, 1.025];
export const raisedPotBox: Sector = [-3.71, .941, .194, -3.09, 1.653, 1.052];
export function sinkRect(out: Rect, basis: WindowProjection, eye: Vec, focal: number, w: number, h: number,
  box: Sector = sinkBox) {
  const { look, right, up } = basis;
  let left = w, bottom = h, end = 0, top = 0;
  for (let i = 0; i < 8; i++) {
    const x = box[i & 1 ? 3 : 0] - eye[0];
    const y = box[i & 2 ? 4 : 1] - eye[1];
    const z = box[i & 4 ? 5 : 2] - eye[2];
    const k = .5 * focal * h / Math.max(.03, x * look[0] + y * look[1] + z * look[2]);
    const u = w * .5 + k * (x * right[0] + z * right[2]);
    const v = h * .5 + k * (x * up[0] + y * up[1] + z * up[2]);
    left = Math.min(left, u);
    bottom = Math.min(bottom, v);
    end = Math.max(end, u);
    top = Math.max(top, v);
  }
  out[0] = clamp(Math.floor(left - 24), 0, w);
  out[1] = clamp(Math.floor(bottom - 24), 0, h);
  out[2] = clamp(Math.ceil(end + 24), 0, w) - out[0];
  out[3] = clamp(Math.ceil(top + 24), 0, h) - out[1];
  return out;
}

const sides = 10, spray = 61;
const jet = (parcels - 1) * sides;
// Floor, three steam wisps, column, pendulous drop, secondary beads.
export const sinkVertices = (4 + jet + 1 + spray) * 6;
const ribbons = 25, around = 12, flecks = 34;
export const basinVertices = sinkVertices + 6 * (ribbons * around + flecks);
const common = `
precision highp float;
precision highp int;
${frameBlock}
uniform vec4 runoffState; // drop age, ripple age, pipe warmth, drain load
const vec3 tap=vec3(${outlet.join(',')});
const vec3 hit=vec3(${strike.join(',')});
const vec3 drain=vec3(${waste.join(',')});
const float g=${gravity};
const float dropTime=${dripTime};
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
`;

export const sinkVertex = `#version 300 es
${common}
uniform float volume[${parcels * 2}];
out vec3 P,N;
out vec2 uv;
flat out int surface;
out float opacity;
const vec2 corners[6]=vec2[](vec2(0),vec2(1,0),vec2(1),vec2(0),vec2(1),vec2(0,1));
void main(){
 int i=gl_VertexID/6;
 vec2 corner=corners[gl_VertexID%6];
 uv=2.*corner-1.;
 gl_Position=vec4(0.,0.,2.,1.);
 N=vec3(0.,1.,0.);opacity=1.;
 float t=time*(1.-calm);
 if(i>=${sinkVertices / 6}){
   int k=i-${sinkVertices / 6};
   if(k<${ribbons * around}){
     // Ballistic parcels retain their launch time. On a sudden stop the
     // trailing lip of the stream separates and lands after the wrist turns.
     if(mugDrain.y<0.)return;
     surface=4;
     const vec3 lip=vec3(${basinJet.lip.join(',')});
     const float duration=${basinJet.flight},vy=${basinJet.launch},vx=${basinJet.horizontal};
     float end=min(mugDrain.y,duration);
     float start=max(0.,mugDrain.y-mugDrain.z);
     float v=(float(k/${around})+corner.y)/${ribbons}.;
     float age=mix(start,end,v);
     float emitted=mugDrain.y-age;
     float tail=mugDrain.z<basinWash.w-.001?.023:${basinJet.tail};
     float flow=smoothstep(.0,${basinJet.rise},emitted)*
       (1.-smoothstep(mugDrain.z-tail,mugDrain.z,emitted));
     vec2 travel=normalize(hit.xz-lip.xz);
     vec3 axis=vec3(travel.x*vx,-vy-g*age,travel.y*vx);
     float speed=length(axis);
     vec3 side=vec3(travel.y,0.,-travel.x);
     vec3 up=cross(axis/speed,side);
     float a=6.2831853*(float(k%${around})+corner.x)/${around}.;
     float ripple=sin(79.*emitted-2.1*age)*cos(3.*a);
     float r=sqrt(max(0.,flow*mugDrain.w)/(3.141593*speed))*(1.+.037*ripple);
     float breadth=1.+.63*exp(-17.*age);
     vec3 center=lip+vec3(travel.x*vx*age,-age*(vy+.5*g*age),travel.y*vx*age);
     center+=side*(.014*age*sin(emitted*62.));
     P=center+r*(cos(a)*side*breadth+sin(a)*up/breadth);
     N=normalize(cos(a)*side/breadth+sin(a)*up*breadth);
     uv=vec2(a,emitted);
     opacity=smoothstep(.001,.12,flow);
   }else{
     if(calm>.5||basinWash.z<=.003)return;
     surface=5;
     float f=float(k-${ribbons * around});
     float cycle=t*(3.92+1.84*hash(vec2(f,14.)))+hash(vec2(31.,f));
     vec2 key=vec2(f,floor(cycle));
     float a=6.2831853*hash(key);
     float height=hash(key+18.);
     float age=fract(cycle)*.183;
     float vy=.23+.58*height+.19*plumbing.w;
     float h=age*(vy-.5*g*age);
     if(h<0.||age>basinWash.y)return;
     vec3 d=vec3(cos(a),0.,sin(a));
     vec3 center=hit+d*(.006+age*(.13+.39*hash(key+21.)))+vec3(0.,h+.002,0.);
     vec2 radius=vec2(.0016,.0023)+.0018*hash(key+35.);
     P=center+(cameraRight*uv.x*radius.x+cameraUp*uv.y*radius.y)*sqrt(basinWash.z);
     opacity=basinWash.z;
   }
 }else if(i==0){
   if(max(plumbing.z,basinWash.x)<=0.)return;
   surface=0;
   P=hit+vec3(uv.x*.128,0.,uv.y*.161);
   P.y+=.0013-uv.y*.161*${basin.slope};
 }else if(i<=3){
   if(calm>.5||((runoffState.z<.47||plumbing.w<.04)&&heat*basinWash.z<.08))return;
   surface=1;
   float s=float(i),h=corner.y;
   float side=sin(s*4.37+t*1.14+h*.71)*(.028+h*.041);
   P=hit+cameraRight*(side+uv.x*(.038+h*.063))+vec3(.01,.024+h*.32,0.);
   opacity=max(smoothstep(.47,1.,runoffState.z)*plumbing.w,.81*heat*basinWash.z);
   N.x=s;
 }else if(i<${4 + jet}){
   surface=2;
   int q=i-4;
   int j=q/${sides}+int(corner.y);
   float age=float(j)*${travelTime / (parcels - 1)};
   float d=age*(${exitSpeed}+.5*g*age);
   float speed=${exitSpeed}+g*age;
   float section=volume[j]*${litresPerMinute * 1.28 / (60000 * Math.PI)}/speed;
   float a=6.2831853*(float(q%${sides})+corner.x)/${sides}.;
   vec2 radial=vec2(cos(a),sin(a));
   float wave=(age-t)*115.;
   float r=sqrt(section)*(1.+(.016+d*.14)*sin(wave+a*3.)+.026*cos(wave*1.43-a*2.));
   vec2 wander=.0022*d*vec2(sin(wave*.49),sin(wave*.73));
   P=tap+vec3(wander.x+r*radial.x,.002*(1.-smoothstep(.0,.04,d))-d,wander.y+r*radial.y);
   N=vec3(radial.x,.018*cos(wave),radial.y);
   uv=vec2(a,age);
   opacity=smoothstep(.001,.08,volume[j]);
 }else{
   surface=3;
   vec3 center;
   vec2 radii;
   int index=i-${4 + jet};
   vec2 axis=vec2(0.,1.);
   if(index==0){
     float age=runoffState.x;
     if(age>=dropTime)return;
     float falling=max(age,0.);
     float dist=falling*(${dripSpeed}+.5*g*falling);
     float grow=smoothstep(-.17,-.017,age);
     radii=vec2(.0034,.0042+.0018*exp(-37.*falling)+.005*falling)*grow;
     center=tap-vec3(0.,dist+.0034*grow,0.);
   }else{
     if(calm>.5)return;
     float f=float(index);
     float rate=3.12+2.6*hash(vec2(f,14.));
     float cycle=t*rate+hash(vec2(37.,f));
     vec2 key=vec2(f,floor(cycle));
     float a=6.2831853*hash(key);
     float h=hash(key+15.);
     bool crown=index<=7&&runoffState.y<.12;
     float lift=crown?.38+.16*h:.24+.79*h*h;
     float age=crown?runoffState.y:fract(cycle)/rate;
     float dist=age*lift-.5*g*age*age;
     if(dist<0.)return;
     float impact=crown?.79:volume[${parcels - 1}+min(${parcels},int(age*${(parcels - 1) / travelTime}))];
     if(impact<.03)return;
     vec3 dir=vec3(cos(a),0.,sin(a));
     float speed=.13+.34*hash(key+7.);
     center=hit+dir*(.009+age*speed)+vec3(0.,dist+.003,0.);
     // Integrate a short shutter interval along the projected trajectory.
     vec3 velocity=dir*speed+vec3(0.,lift-age*g,0.);
     vec2 projected=vec2(dot(cameraRight,velocity),dot(cameraUp,velocity));
     if(length(projected)>.001)axis=normalize(projected);
     float r=(.00107+.00178*hash(key+29.))*impact;
     radii=vec2(r,r+.0027*length(projected));
   }
   vec2 screen=mat2(axis.y,-axis.x,axis.x,axis.y)*(uv*radii);
   P=center+cameraRight*screen.x+cameraUp*screen.y;
   uv=mat2(axis.y,-axis.x,axis.x,axis.y)*uv;
 }
 vec3 p=P-cameraEye;
 float depth=dot(p,cameraLook);
 gl_Position=vec4(vec2(dot(p,cameraRight),dot(p,cameraUp))*lens+sampleOffset*depth,1.00035*depth-.069,depth);
}
`;

export const sinkFragment = `#version 300 es
${common}
${probeLighting}
uniform sampler2D backdrop;
uniform bool transmit;
in vec3 P,N;
in vec2 uv;
flat in int surface;
in float opacity;
out vec4 frag;
float noise(vec2 p){
 vec2 a=floor(p),b=fract(p);
 b=b*b*(3.-2.*b);
 return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
}
float sq(float a){return a*a;}
void main(){
 vec3 v=normalize(cameraEye-P);
 float t=time*(1.-calm);
 float lampOn=roomLight;
 vec3 key=lampOn*vec3(1.,.823,.606);
 vec3 ambient=vec3(.105,.18,.237)*windowTint.a*(1.-.78*slats)+vec3(.16,.27,.39)*storm.x;
 if(surface==1){
   float h=uv.y*.5+.5;
   float phase=N.x*2.65;
   float w=noise(vec2(uv.x*4.+phase,h*7.-t*1.61));
   float ridge=uv.x+.31*sin(phase+h*5.-t*1.23)+.53*(w-.5);
   float alpha=exp(-6.*ridge*ridge)*smoothstep(.0,.32,h)*(1.-h)*w;
   frag=vec4(key*.87+ambient,opacity*alpha*.259);return;
 }
 vec3 n;
 float alpha,spread,scatter,glint=0.,body=1.;
 float coffeeInk=0.,dry=0.;
 if(surface==0){
   vec2 p=P.xz-hit.xz;
   float r=length(p),w=length(P.xz-drain.xz);
   float load=max(plumbing.w,basinWash.z);
   float wetCoffee=basinWash.x*(1.-smoothstep(.4,4.2,basinWash.y));
   float film=max(plumbing.z,wetCoffee);
   vec2 radial=p/max(.0001,r);
   float width=max(.0006,fwidth(r));
   float downhill=smoothstep(.04,.98,dot(radial,normalize(drain.xz-hit.xz)));
   float edge=(.092+.015*noise(p*46.)+.015*(noise(p*13.)-.5)+.029*downhill)*sqrt(film);
   float thickness=smoothstep(-width-.003,width+.003,edge-r);
   float path=abs(p.x-${(basin.drainZ - basin.z) / (basin.x - basin.drainX)}*p.y+.004*sin(p.y*70.+t*7.)*load);
   float channel=(1.-smoothstep(.013,.034,path))*smoothstep(.021,.071,p.y)*(1.-smoothstep(.11,.14,p.y));
   channel*=max(smoothstep(.04,.51,runoffState.w),wetCoffee*smoothstep(.06,.28,basinWash.y));
   thickness=max(thickness,channel);
   // Isolated beads beyond the advancing front retain a small lens.
   vec2 cells=p*74.;
   vec2 tile=floor(cells);
   vec2 delta=fract(cells)-.22-.56*vec2(hash(tile),hash(tile+7.));
   float size=.217*hash(tile+19.)*sqrt(film);
   float bead=(1.-smoothstep(size,size+.072,length(delta)))*smoothstep(.58,.93,hash(tile+11.));
   bead*=1.-thickness;
   float cover=max(thickness,bead)*smoothstep(.036,.041,w)*smoothstep(.002,.16,film);
   float froth=0.,draw=0.,bank=0.;
   if(basinWash.x>.001){
     float age=basinWash.y;
     dry=smoothstep(1.24,5.8,age)*(1.-plumbing.z);
     // Carry the coloured front downhill. Its inertia draws the sheet
     // into a narrower stream at the strainer, leaving a broken tide mark.
     vec2 axis=normalize(drain.xz-hit.xz);
     float along=dot(axis,p),across=dot(vec2(axis.y,-axis.x),p);
     float front=smoothstep(.0,.183,age);
     float swirl=noise(p*49.-axis*t*7.);
     float stone=noise(p*117.);
     float drift=.005*sin(77.*along-9.*t)*load+.009*(stone-.5);
     float flowLine=abs(across+drift);
     float extent=.047-.021*smoothstep(.045,.127,along)+.005*swirl*load;
     float stream=smoothstep(.012,.065,along)*(1.-smoothstep(.123,.14,along))*
       smoothstep(along-.018,along+.014,age*.39);
     draw=(1.-smoothstep(extent-.013,extent,flowLine))*stream;
     bank=stream*exp(-sq((flowLine-extent+.004)/(.003+width)));
     float radius=(.058+.016*noise(p*44.)+.009*stone+.018*downhill+.01*(swirl-.5)*load)*front;
     float tide=exp(-sq((r-radius)/(.0017+width)))*(1.-draw);
     float inner=1.-smoothstep(radius-.008,radius+.003,r);
     // Clear the middle first when the tap is running. Air entrained
     // over the drop collects along the downstream edge of the jump.
     float wash=smoothstep(.015,.72,plumbing.w);
     float washed=wash*(1.-smoothstep(.015,.077,r+drift));
     float pigment=max(inner*(.46+.47*swirl),draw*(.78+.22*swirl));
     float residue=max(tide*(.28+stone),max(inner*.13,draw*.31+bank*.26));
     float tint=mix(max(pigment,tide),residue,dry);
     coffeeInk=clamp(basinWash.x*(1.29*tint+bead)*(1.-washed*.83),0.,1.);
     froth=draw*load*smoothstep(.51,.89,noise(p*281.-axis*t*37.))*(.48+.38*wash);
     cover=max(cover,coffeeInk*smoothstep(.034,.039,w));
     draw*=1.-dry;
     bank*=(1.-dry)*basinWash.x;
   }
   if(cover<.002)discard;
   // A narrow jump surrounds the thin fast sheet. Capillary waves
   // propagate outwards beyond it, interrupted by the waste channel.
   float jitter=noise(p*98.-t*3.1)-.5;
   float flow=noise(19.*p+radial*1.52-t*.8)-.5;
   float jump=r-(.032+.027*load+.008*jitter+.008*flow)*min(1.,film*3.);
   float ridge=exp(-sq(jump/(.0046+width)));
   float waves=sin(382.*r-t*69.+3.4*jitter+5.*flow)*smoothstep(.0,.018,jump);
   float pulse=runoffState.y;
   float ring=r-.25*pulse;
   float ripple=sin(ring*590.)*exp(-sq(ring/.016)-pulse*5.)*smoothstep(.0,.027,pulse);
   float lip=exp(-sq((r-edge)/(.0014+width)))*(1.-channel);
   float slope=(ridge*.41+waves*.123+jitter*.23+flow*.14)*load*(1.-.77*draw)+.52*ripple-.33*lip+.23*bank;
   vec2 bend=radial*slope+vec2(-.049,0.)*channel+delta*bead*3.4;
   n=normalize(vec3(bend.x,1.,bend.y));
   float bubbles=noise(p*278.+t*7.);
   float foam=(1.-smoothstep(.009,.024+.012*jitter,r))*load*(.27+.78*bubbles);
   foam+=ridge*load*(.14+.24*max(0.,flow))*bubbles;
   foam+=froth;
   alpha=cover*(.48+.38*abs(slope)+foam*.36+.19*bead);
   body=.782+.067*waves*load-.091*lip;
   glint=.14*bead+.29*lip+.26*ridge*load+.076*abs(waves)*load+.39*abs(ripple);
   scatter=foam;
   spread=3.;
 }else if(surface==2||surface==4){
   if(dot(N,v)<=0.||opacity<.005)discard;
   vec2 grain=vec2(uv.x*3.5,(uv.y-t)*147.);
   float bubbles=noise(grain);
   float fleck=noise(grain*2.43);
   n=normalize(N+vec3(N.z*(fleck-.5)*.24,(bubbles-.5)*.43,-N.x*(fleck-.5)*.24));
   float edge=1.-clamp(dot(n,v),0.,1.);
   scatter=.19+.53*bubbles+.19*fleck;
   alpha=opacity*(.71+.19*scatter);
   glint=.22*smoothstep(.62,.95,fleck)+.17*edge;
   spread=clamp(.0043*view.y/length(cameraEye-P),1.,12.);
   if(surface==4){
     coffeeInk=.96-.46*plumbing.w*(1.-smoothstep(.0,.037,P.y-hit.y));
     alpha=opacity*.99;
     glint*=.54;
   }
 }else{
   float r=dot(uv,uv);
   if(r>1.)discard;
   n=normalize(cameraRight*uv.x+cameraUp*uv.y-cameraLook*sqrt(1.-r));
   scatter=.13+.65*smoothstep(-.23,.87,uv.y);
   body=.55;
   glint=.68*smoothstep(.04,.67,uv.y)+.41*r;
   alpha=.97*(1.-smoothstep(.7,1.,r));
   spread=3.6;
   if(surface==5)coffeeInk=.92-.37*plumbing.w;
 }
 vec3 refl=reflect(-v,n);
 float fresnel=.021+.979*pow(1.-clamp(dot(v,n),0.,1.),5.);
 vec3 tube=vec3(-3.719,1.76,clamp(P.z+refl.z*.84,-.656,-.076))-P;
 float strip=smoothstep(.976,.9995,dot(refl,normalize(tube)));
 vec3 room=roomRadiance(P,refl,.064);
 vec3 image=sqrt(room/(room+.72));
 vec2 offset=vec2(dot(n,cameraRight),dot(n,cameraUp));
 vec3 base=transmit?textureLod(backdrop,(gl_FragCoord.xy-offset*spread)/view,0.).rgb:image;
 vec3 milk=lampOn*vec3(.872,.812,.719)+ambient*.78+vec3(.032);
 vec3 color=mix(base*body,milk,clamp(scatter,0.,1.));
 if(coffeeInk>0.){
   vec3 roast=vec3(.183,.066,.028)*(.37+lampOn)+ambient*.31;
   vec3 foam=vec3(.83,.58,.326)*(.27+.67*lampOn)+.39*ambient;
   float froth=surface==0?scatter*.64:.082*scatter;
   color=mix(color,mix(roast,foam,clamp(froth,0.,1.)),coffeeInk);
   if(surface==0)alpha=max(alpha*(1.-.52*dry),coffeeInk*(.93-.54*dry));
 }
 color=mix(color,image,.22+.74*fresnel)+strip*key*.76;
 vec3 rimLight=key*.65+ambient;
 color+=rimLight*glint;
 color+=ambient*.97*smoothstep(.48,.98,-refl.z);
 alpha=min(1.,alpha*(1.+fresnel+.84*strip*lampOn));
 frag=vec4(color,alpha);
}
`;

import { lantern } from './space';
import { Fx, M } from './mesh';

// A secondary ray arrives at a partly rough surface. Integrate shading on
// the far side of the glass or varnish at this broader footprint. The first
// bounce still uses the real stations, luminous signs, CRT, moving objects,
// occlusion volumes and lamp maps. No recursively reflected highlights.
export const reflectedLighting = `
float lineCover(float d,float halfWidth,float aa){
 return 1.-smoothstep(max(.0,halfWidth-aa),halfWidth+aa,abs(d));
}
vec3 shadeInterior(vec3 albedo,vec3 n,vec3 v,float yard,float lit){
 vec3 coord3=lightingCoord(P+n*.088);
 vec2 field=textureLod(lightField,coord3,0.).rg;
 float ao=.16+.84*field.r*field.r;
 bool steel=mat==${M.Steel};
 bool wood=mat==${M.Wood}||mat==${M.Floor};
 bool cloth=mat==${M.Cloth};
 float rough=steel?.31:wood?.41:cloth?.73:.51;
 if(wood||steel||cloth||mat==${M.Wall}){
   vec2 st=abs(n.y)>.68?P.xz:vec2(abs(n.z)>.68?P.x:P.z,P.y);
   vec4 grain=texture(materials,vec3(st*(wood?vec2(.67,1.73):vec2(1.65)),wood?1.:steel?2.:cloth?3.:0.));
   albedo*=max(.25,grain.b*2.);
   rough=mix(rough,grain.a,.43);
 }
 // Skin pigment channels on articulated digits store nail coordinates.
 if(mat==${M.Skin}&&uv.x>.5)albedo=vec3(.55,.25,.15);
 vec3 diffuse=albedo*(steel?.4:1.);
 vec3 f0=steel?mix(vec3(.05),albedo,.72):vec3(.044);
 vec3 incoming=bakedIndirect(coord3,n)+vec3(.012,.024,.038)*(.28+.72*yard);
 float sky=1./(1.+.135*square(P.z+3.));
 float facing=sat(dot(n,vec3(.354,.427,-.832)));
 vec3 window=windowTint.rgb+power.x*vec3(.28,.128,.05)*exp(-abs(P.x-train*.37)*.68);
 incoming+=window*sky*(.141+.61*facing)*(.34+1.23*field.g);
 incoming+=vec3(.079,.193,.283)*(.27+.73*yard)*(1.-.86*slats)*
     ((.16+.84*sat(dot(n,vec3(.81,.52,-.26))))*(.18+field.g)/(1.+.14*square(P.x-4.)+.24*square(P.z+2.)));
 vec3 reflected=vec3(0.);
 float sun=skyShadow(P+n*.012,facing);
 incoming+=window*sun*(.72+.8*dawn)*(.095+.93*facing);
 if(storm.x+storm.y>.0001)incoming+=coldKey*(3.48*storm.x+.46*storm.y)*sun*(.14+1.29*facing);
 vec3 d=lamp-P;
 float t2=dot(d,d);
 if(taskLight.a>.001){
   vec3 tint=taskLight.rgb*taskLight.a/(.09+t2);
   incoming+=tint*.026;
   float c=dot(d,vec3(-.07428,.92848,-.35839))*inversesqrt(max(t2,.001));
   if(c>.44&&dot(n,d)>.0){
     float pool=.71*smoothstep(.44,.843,c)+.52*smoothstep(.771,.978,c);
     reflected+=tint*pool*visibility(P+n*.003,n)*surfaceLight(d,n,v,diffuse,f0,max(.31,rough));
   }
 }
 if(roomLight>.001){
   vec3 bed=vec3(${lantern.join(',')})-P;
   float b2=dot(bed,bed);
   vec3 glow=roomLight*vec3(.76,.313,.126)/(.21+b2);
   if(b2<13.&&dot(n,bed)>0.){
     float open=fixtureShadow1(P+n*.013,lanternFace(-bed));
     reflected+=glow*open*surfaceLight(bed,n,v,diffuse,f0,max(.46,rough));
   }
   incoming+=glow*.077;
   if(P.z<-.6){
     vec3 near=opal-P;
     float r2=dot(near,near);
     if(r2<2.1)reflected+=vec3(.156,.051,.017)*roomLight*surfaceLight(near,n,v,diffuse,f0,rough)/(.057+r2);
     vec3 bulb=nearestBulb(P.x)-P;
     incoming+=vec3(.196,.081,.017)*roomLight/(.052+dot(bulb,bulb));
   }
   if(P.x<-.15&&P.y<1.78){
     bool left=P.z<.21;
     float anchor=left?-.365:.785;
     vec3 kd=vec3(-3.71,1.726,clamp(P.z,anchor-.274,anchor+.274))-P;
     float open=fixtureShadow1(P+n*.007,left?6:7);
     reflected+=vec3(.634,.441,.288)*roomLight*open*
       surfaceLight(kd,n,v,diffuse,f0,max(.38,rough))/(.127+dot(kd,kd));
   }
   if(P.x>2.42)incoming+=vec3(.156,.082,.041)*roomLight*smoothstep(2.42,3.83,P.x);
 }
 vec3 crt=tube-P;
 float dist2=dot(crt,crt);
 if(off<1.&&dist2<6.25){
   float show=smoothstep(.0,.1,dot(crt.xz,vec2(.488,-.873)));
   incoming+=crtMean()*(1.-off)*(.1+1.34*show*sat(dot(n,normalize(crt))))/(.091+dist2);
 }
 if(mat==${M.Leaf})incoming+=window*(.18+.48*field.g)*sky;
 if(mat==${M.Skin})incoming+=vec3(.246,.125,.061)*(.29+sky*yard);
 if(fx==${Fx.Bedside})incoming+=vec3(.71,.32,.11)*lit;
 if(projector.x>.0001 && dot(projectionOrigin-P,n)>0.)
   reflected+=projectorLight(P,n)*surfaceLight(projectionOrigin-P,n,v,diffuse,f0,max(.38,rough));
 return diffuse*incoming*ao+reflected*(.58+.42*ao);
}
`;

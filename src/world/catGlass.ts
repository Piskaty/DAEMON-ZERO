import { chamberDepth, excursion, irisRadius, skew } from './catEye';
import { orbitCos, orbitRadius, orbitSin, orbitX, orbitZ } from './catMotion';
import { lantern } from './space';
import { reflectedLights } from './windowLight';

// Trace from the rigid corneal cap into the aqueous humour. Rotate the
// iris, including its recessed pupil, about the centre of each eye. A
// glance can thus reveal more stroma on one side without dragging a
// reflection across the tear film. The small mirrors omit fibre detail.
export const cornea = (reflection: boolean) => `
${reflection ? '' : reflectedLights}
vec3 faceDirection(vec3 p){
 p.xz=mat2(catTurn.x,-catTurn.y,catTurn.y,catTurn.x)*p.xz;
 p.yz=mat2(catTurn.z,-catTurn.w,catTurn.w,catTurn.z)*p.yz;
 p.xy=mat2(catRig.x,-catRig.y,catRig.y,catRig.x)*p.xy;
 return p;
}
vec3 glassEye(vec3 rest,vec3 v,vec3 energy,float sky,float opalVis){
 float side=sign(rest.x);
 vec3 d=rest-vec3(side*${orbitX/1000},0.,${orbitZ/1000});
 vec3 norm=normalize(d);
 vec3 axis=normalize(vec3(side*${orbitSin},0.,${orbitCos})+1.09*vec3(catAim.zw,.0));
 vec3 horiz=normalize(vec3(axis.z,.0,-axis.x));
 vec3 up=cross(axis,horiz);
 vec3 ray=refract(-faceDirection(v),norm,1./1.336);
 float depth=dot(d,axis)-${(orbitRadius-chamberDepth)/1000};
 float travel=max(.0,depth)/max(.18,-dot(axis,ray));
 vec3 point=d+travel*ray;
 vec2 ir=vec2(dot(point,horiz),dot(point,up))*${1000/irisRadius};
 // A shallow dome, thickest at the collar, gives the near and far
 // edges of the iris slightly different parallax as the animal turns.
 ir+=vec2(dot(ray,horiz),dot(ray,up))*(.046*sat(dot(ir,ir)));
 float rad=length(ir);
 float light=sat(.138*sky+.337*roomLight+.527*dawn+.28*storm.y+.30*catMuscle.w);
 float width=mix(.704,.102,light);
 float height=mix(.727,.623,light);
 vec2 shape=ir/vec2(width,height);
 float arc=length(shape)+.576*cube(light)*abs(shape.x)*square(shape.y);
 float blur=clamp(.53*fwidth(arc),.017,.28);
 float pupil=1.-smoothstep(1.-blur,1.+blur,arc);
 float limbus=1.-smoothstep(.768,1.003,rad);
 float corona=1.-smoothstep(1.05,1.79,arc);
 vec3 gold=mix(vec3(.124,.173,.113),vec3(.279,.188,.064),corona*.72);
 ${reflection ? '' : `
 // The angular coordinate is periodic. Use the same angle on both
 // sides of the wrap so a dark radial stripe cannot follow a glance.
 float phi=atan(ir.y,ir.x+.00001);
 float turn=phi*.15915494;
 vec2 fibre=vec2(turn+.174*side+.0043*sin(13.*phi+rad*3.),.14*rad);
 vec3 rays=texture(groom,fibre,-.22).rgb;
 float spot=noise(ir*13.+side*5.);
 float furrow=sin(phi*39.+2.45*sin(phi*6.+1.72*rad));
 float fine=1.-smoothstep(.047,.122,length(fwidth(ir)));
 float stria=clamp(.742+1.04*(rays.g-.46)+fine*(.291*spot+.126*furrow),.31,1.53);
 float collar=1.-smoothstep(.02,.204,abs(arc-1.235-.46*(spot-.5)-.12*furrow));
 float crypt=smoothstep(.57,.86,spot)*smoothstep(.86,1.13,arc)*fine;
 gold*=stria*(1.-.39*crypt);
 // Variation between muscular sectors is broader than an individual
 // fibre. Small, dark pigment islands follow the iris through a glance.
 float sector=noise(ir*3.1+side*7.9);
 float pigment=smoothstep(.689,.881,spot)*smoothstep(.37,.68,sector);
 gold*=mix(vec3(.757,.87,.681),vec3(1.09,1.06,1.19),sector)*(1.-pigment*.76*fine);
 gold+=vec3(.091,.059,.022)*collar;
 gold+=vec3(.041,.045,.009)*smoothstep(.74,.87,rays.r);
 limbus*=1.-.69*smoothstep(.806,1.,rad+.063*(rays.g-.47));
 `}
 vec3 iris=mix(vec3(.023,.026,.017),gold,limbus);
 float edge=1.-smoothstep(.0,.105,abs(arc-1.03));
 iris*=1.-.71*edge;
 // Invert the horizontal arc of the lid to locate the closest points
 // on both margins. Gap and shadow width here are in millimetres.
 float x=abs(rest.x)*1000.-26.56;
 float q=clamp(2.*x/(11.39+sqrt(129.7321-2.16*x)),-1.,1.);
 ${excursion}
 float seam=1.64*q-.18-(.63-.061*q)*bow;
 float heightAtEye=rest.y*1000.-seam;
 float brow=edges.x-heightAtEye;
 float cheek=heightAtEye-edges.y;
 float open=catPose.z;
 float lower=smoothstep(-.31,1.81,cheek);
 float upper=smoothstep(-.24,4.27,brow);
 float shade=.68+.32*smoothstep(-.35,8.19,brow);
 float cover=(.247+.753*lower)*(.116+.884*upper)*shade;
 cover*=.45+.55*smoothstep(.02,.269,min(uv.x,1.-uv.x));
 float grazing=1.-smoothstep(.83,1.,rad);
 vec3 n=catForward(norm);
 vec3 key=normalize(opal-P);
 vec3 inc=faceDirection(key);
 float focus=sat(-dot(ir,vec2(dot(inc,horiz),dot(inc,up))));
 float caustic=focus*smoothstep(.29,.76,rad)*grazing;
 vec3 diffuse=energy+vec3(.269,.336,.407)*sky+
   vec3(.176,.156,.121)*roomLight*(1.+3.89*caustic);
 vec3 dark=vec3(.0013,.0018,.0027);
 ${reflection ? '' : `
 // Tapetal return. Sight the two luminous globes through the same
 // refracted pupil point as the viewer. Use their angular extents, so
 // parallax can sweep the return through one eye before the other.
 vec3 entrance=P+catForward(point-d);
 vec3 observer=normalize(cameraEye-entrance);
 vec3 nearLamp=opal-entrance;
 vec3 farLamp=vec3(${lantern.join(',')})-entrance;
 vec3 miss=observer*length(nearLamp)-nearLamp;
 float nearDisc=length(miss*vec3(1.,1.38,1.))/.095;
 float farDisc=length(observer*length(farLamp)-farLamp)/.221;
 float globe=opalVis*(1.-smoothstep(.714,1.21,nearDisc));
 float paper=1.-smoothstep(.53,1.33,farDisc);
 float straight=dot(catForward(axis),observer);
 float gain=smoothstep(.57,.958,straight)*roomLight*width*height;
 dark+=vec3(.213,.268,.061)*gain*(globe+.69*paper);
 `}
 vec3 l=mix(iris,dark,pupil)*diffuse*cover;
 // The conjunctiva is visible as a small wet crescent on the nasal
 // side. Its width collapses along with the eye during the slow blink.
 float canthus=1.-smoothstep(.086,.161,uv.x+.201*(uv.y-.454)+.089*sin(6.28*uv.x));
 vec3 tissue=mix(vec3(.091,.027,.02),vec3(.279,.133,.097),sat(uv.y));
 l=mix(l,tissue*diffuse*cover,canthus);
 ${reflection ? '' : `
 vec3 r=reflect(-v,n);
 float fresnel=.021+.979*fifth(1.-sat(dot(v,n)));
 float footprint=clamp(.26*length(fwidth(r)),.002,.24);
 vec3 env=roomRadiance(P,r,.015+.83*footprint);
 // Indirect light from the window reaches the ceiling and the tops of
 // pale walls. The reflected ray, rather than a fixed gradient on the
 // iris, carries that cool return around the cornea as the head moves.
 float roof=(2.91-P.y)/max(.029,r.y);
 vec2 pointAbove=P.xz+roof*r.xz;
 float spans=1.-smoothstep(3.92,4.23,abs(pointAbove.x));
 spans*=1.-smoothstep(2.94,3.22,abs(pointAbove.y));
 float hemisphere=smoothstep(-.157,.622,r.y+.111*(1.-square(r.x)))*(.52+.48*spans);
 float falloff=1.-.44*smoothstep(-2.39,3.18,pointAbove.y);
 vec3 cool=windowTint.rgb*.396+vec3(.071,.081,.088)*sky;
 env+=cool*hemisphere*falloff*(1.-.84*slats);
 float veil=fresnel+.076+.121*pupil;
 float clear=smoothstep(-.17,.77,min(brow,cheek));
 float moisture=(.34+.66*open)*(.28+.72*clear)*(.64+.36*cover);
 // Fine shadow cast by the short strands curling over the upper fold.
 float fringe=(1.-smoothstep(.41,2.29,brow))*noise(vec2(x*3.67,brow*1.04+side*25.));
 moisture*=1.-.37*fringe;
 l=mix(l,env/(1.+env*.074),min(.72,veil)*moisture);
 // The room probe undersamples the far side of the glass, especially
 // with the lamp out. Trace a ray to the window and resolve the same
 // neon and passing carriages that travel over the sill and varnish.
 if(r.z<-.031){
   float reach=(P.z+3.012)/(-r.z);
   vec2 pane=P.xy+reach*r.xy;
   float opening=portal(pane)*smoothstep(.023,.081,abs(fract(pane.x*.625)-.5));
   vec3 city=reflectedNeon(r,.057+footprint,opening);
   float railHeight=abs(P.y+((P.z+6.46)/(-r.z))*r.y-1.29);
   float car=coachWindows((P.x+reach*r.x)*1.46-train*.62,reach);
   city+=vec3(.817,.421,.169)*car*(1.-smoothstep(.16,.47,railHeight))*paneSource.x*opening;
   city+=windowTint.rgb*opening*(.17+.59*dawn);
   l+=city*moisture*(.168+.97*fresnel);
 }
 // Reconstruct sources too small for the captured probe. Their solid
 // angles shrink with distance. Convolve with a one-pixel footprint,
 // preserving energy for eyes only a few pixels across.
 vec3 lampDiff=r-key;
 float opalRadius=.095/length(opal-P);
 float radius=length(lampDiff*vec3(1.,1.38,1.));
 float op=(1.-smoothstep(.73*opalRadius-footprint,opalRadius+footprint,radius))*
   square(opalRadius)/(square(opalRadius)+square(footprint));
 // Curved flutes in the lamp globe are vertical. Its brass collar
 // clips the top of the lobe, the milky glass dims at the edge.
 float flute=dot(lampDiff,normalize(vec3(key.z,.001,-key.x)));
 op*=.781+.219*sin(241.*flute)*(1.-smoothstep(.008,.028,footprint));
 op*=1.-.49*smoothstep(.29,1.1,radius/opalRadius);
 op*=1.-smoothstep(.61*opalRadius-footprint,.71*opalRadius+footprint,lampDiff.y);
 float spread=sqrt(.00225+square(footprint));
 float area=.00225/square(spread);
 float bed=glint(normalize(vec3(${lantern.join(',')})-P),r,spread);
 float task=glint(normalize(lamp-P),r,spread*1.41);
 float y=(bulbOrigin.y-P.y)/max(.16,r.y);
 float bulb=glint(normalize(nearestBulb(P.x+y*r.x)-P),r,spread);
 vec3 sparkle=roomLight*(vec3(1.23,.802,.483)*op+
     vec3(1.57,1.191,.857)*(bed+.27*bulb)*area);
 sparkle+=vec3(1.74,1.61,1.33)*taskLight.rgb*taskLight.a*task*area;
 l+=sparkle*moisture;
 // The thin film rises into a concave meniscus at the lower margin.
 // Resolve its glancing glints on the cornea itself as the lid moves.
 float span=clamp(fwidth(cheek),.021,.76);
 float depthOfWater=.131+.063*canthus+.045*noise(vec2(x*.71,side*21.));
 float band=1.-smoothstep(.039,depthOfWater+.63*span,abs(cheek-.143));
 vec3 curled=normalize(norm+vec3(.0,.63+1.97*(.15-cheek),.0));
 vec3 sheen=reflect(-v,catForward(curled));
 float catchLight=glint(key,sheen,.296)*opalVis*roomLight;
 float catchesSky=smoothstep(.07,.54,sheen.y)*sky;
 vec3 glimmer=vec3(.421,.249,.136)*catchLight+vec3(.052,.073,.103)*catchesSky;
 l+=glimmer*band*open*sat(.184/span)*smoothstep(.0,.218,1.-abs(q));
 `}
 return l;
}
`;

// Deform the actual lid mesh. The fine fibres keep their roots in the
// bind pose and ride the tarsal plate, including during partial closure.
export const lidCoat = `
   if(C.r<.25){density=.0;return vec3(.225,.216,.13);}
   bool upper=C.r>.74;
   float t=uv.y;
   float u=2.*uv.x-1.;
   float q=u*(1.+${skew}*(1.-u*u));
   float corner=pow(max(.0,1.-q*q),.61);
   float lift=catPose.z*corner;
   float inner=1.-smoothstep(.02,.196,uv.x);
   // Match the arc of the aperture. A rectangular stretch of the
   // original marking here turns the pale lower lid into a straight bar.
   float slip=(upper?-25.6:20.9)*lift*(1.-smoothstep(.0,.969,t));
   float seam=358.-1286.*(dx-.026);
   float hole=1.-smoothstep(.24,.87,t);
   float warp=.68+.32*corner;
   float y=mix(faceUV.y,seam+(upper?-1.:1.)*(3.74+53.3*t)*warp,
     (1.-smoothstep(.41,.5,side))*hole);
   faceUV.y=y+slip;
   density=.14+.42*smoothstep(.038,.27,t);
   vec3 hide=rest;
   hide.y=(365.-faceUV.y)*.00021455;
   flow=faceFlow(hide);
   comb=mix(comb,catForward(vec3(sign(rest.x),upper?.62:-.432,-.31)),hole);
   vec3 lidSkin=texture(tabby,faceUV/vec2(1408.,704.),-.51).rgb;
   float hem=1.-smoothstep(.011,upper?.082:.073,t);
   float band=t+.084*q*q+.039*sin(21.*uv.x-7.*t);
   float pale=1.-smoothstep(.039,.25,abs(band-.258));
   lidSkin=cheekPigment(hide,mix(lidSkin,milk,lift*pale*(upper?.146:.108)));
   float fold=(1.-smoothstep(.096,.32,t))*(1.-corner);
   vec3 margin=mix(upper?vec3(.13,.086,.083):vec3(.27,.151,.117),vec3(.391,.193,.162),inner);
   float line=hem*(upper?.96:.81)*(.94+.06*sin(uv.x*19.));
   if(C.g>.91)lidSkin*=.83+.39*C.b;
   return mix(lidSkin,margin,max(.55*fold, (.49+.51*catPose.z)*line));
`;

export const waterline = `
        // The meniscus lies between the lid and the transparent cap.
        // On the lower rim it collects a long, broken grazing reflection.
        float line=1.-smoothstep(.002,.024,abs(uv.y-.014));
        float low=1.-step(.74,C.r);
        vec3 r=reflect(-v,n);
        float gloss=glint(key,r,.38);
        float tear=(1.-smoothstep(.02,.18,uv.x))*(1.-smoothstep(.015,.141,uv.y));
        float sheen=.46+.54*sat(.4+dot(n,v));
        float wet=catPose.z*(line+.67*tear);
        // Incoming water collects unevenly at the nasal end. A narrow
        // curved meniscus catches the room at a slightly shallower
        // angle than the adjacent skin.
        vec3 lip=normalize(n+catForward(vec3(.0,(low-.5)*.49,.14)));
        vec3 returnRay=reflect(-v,lip);
        float glimmer=glint(key,returnRay,.43)+.83*glint(rail,returnRay,.36);
        float bead=noise(vec2(uv.x*24.,sign(rest.x)*17.3));
        float glossLine=(.42+.58*bead)*(.028+.45*glimmer);
        l+=wet*(warm*(.73*gloss+glossLine)+vec3(.041,.049,.062)*sky*sheen*(.24+.76*low));
`;

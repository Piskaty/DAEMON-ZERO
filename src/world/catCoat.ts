import { Fx } from './mesh';
import { sole } from './catPaw';

// Pigment is attached to the hide, independent of how the guard hairs
// catch light. Use distance along the spine and arc length around a rib
// rather than row number: the loops crowd together at the shoulders.
export const bodyCoat = `
 if(fx==${Fx.CatBody}){
   float x=.12-p.x;
   float arc=(uv.x-.5)*.51;
   float fall=abs(arc);
   float leg=smoothstep(.204,.304,x);
   float ruff=1.-smoothstep(.032,.143,x);
   float lower=smoothstep(.069,.17,fall);
   float shoulder=ruff*smoothstep(.018,.12,fall);
   // Flow around the hip, over the blade, down the brisket. The long
   // ruff covers the joint with softer, paler feathers.
   float bend=.28*x+.029*sin(x*14.+fall*14.)+.006*sin(33.*x+41.*fall);
   flow=vec2(fall-bend+.017*leg*lower,x+.37*fall)*6.62;
   flow+=.011*vec2(sin(145.*x-79.*fall),sin(89.*x+121.*fall));
   float r=sign(arc);
   comb=vec3(-1.+shoulder*1.52,-.4-.92*shoulder-.47*leg,.35*r);
   vec2 pigment=vec2(.518+(.25+p.x)*1.087,.053+fall*3.23);
   pigment+=vec2(.009*sin(fall*39.+x*27.),.016*sin(x*38.-arc*27.));
   vec3 plate=texture(tabby,pigment,.62).rgb;
   float variation=plate.g-.53;
   // The dorsal stripe breaks into offset ribs with weaker branches on
   // the flanks. Dissolve the lower ends into flecks above the cream.
   float warp=.018*sin(fall*29.+x*14.)+.012*leg*sin(39.*fall+.52);
   float line=x+warp-.061*arc+.0051*sin(46.*x-18.*arc);
   float phase=166.*line+1.94*variation+.49*sin(113.*arc+51.*x);
   float branch=cos(phase*.61+arc*27.+.84*sin(51.*x+34.*arc));
   float body=smoothstep(-.043,1.08,cos(phase)+variation*.68+.21*branch);
   float fork=smoothstep(.43,.91,cos(phase*.83-46.*arc-1.6*branch));
   float split=smoothstep(.025,.083,fall)*smoothstep(-.4,.31,-branch);
   float spine=1.-smoothstep(.007,.027,fall+.006*variation);
   float bars=max(.71*spine,mix(body,max(.42*body,fork),.74*split));
   bars*=1.-smoothstep(.116,.186,fall+.022*variation);
   float apron=smoothstep(.065,.139,p.x+.032*variation-.17*abs(p.z+.007));
   float bib=apron*(1.-smoothstep(.096,.14,p.y));
   float cream=smoothstep(.122,.218,fall+.019*variation);
   vec3 honey=vec3(.953,.696,.436)+variation*vec3(.14,.28,.32);
   vec3 auburn=vec3(.802,.471,.231)+variation*vec3(.27,.29,.22);
   vec3 tone=mix(honey,auburn,bars);
   tone=mix(tone,plate,.32);
   tone=mix(tone,milk,sat(.92*bib+.78*cream));
   return C.g<.96?mix(tone,milk,.31*ruff):tone;
 }
 if(fx==${Fx.CatTail}){
   // Correct for the shorter loops around the free end. A complete
   // revolution in u makes the field continuous at the underside seam.
   float turn=6.283185*uv.x;
   float run=h*(.785-.208*h);
   flow=vec2(uv.x+.014*sin(36.*h+turn),run*7.9);
   float bend=smoothstep(.5,.71,h)-smoothstep(.74,.97,h);
   comb=vec3(.98-1.12*bend,-1.27*bend+.18*smoothstep(.89,.99,h),.19);
   vec3 plate=texture(tabby,vec2(.541+.423*h,.39+.26*cos(turn)),.42).rgb;
   float phase=143.*run+.88*sin(turn+17.*h)+.79*sin(21.*h)+.45*sin(3.*turn+58.*h);
   float fleck=.23*sin(5.*turn+39.*h)+.14*sin(241.*h-2.*turn);
   float band=smoothstep(-.044,.98,cos(phase)+fleck+1.6*(.52-plate.g));
   float tip=smoothstep(.881,.972,h+.017*cos(3.*turn));
   vec3 tone=mix(vec3(.932,.677,.405),vec3(.771,.445,.229),max(band,tip));
   return mix(tone,plate,.413)*(1.-.105*tip);
 }
 if(fx==${Fx.CatPaw}){
   float turn=6.283185*(uv.x-.5);
   float row=sin(turn)*2.13;
   float toe=abs(row-clamp(round(row),-1.,1.));
   float split=smoothstep(.59,.91,h);
   flow=vec2(uv.x+.021*sin(14.*h+turn)+.0065*split*sin(row*6.28),h*1.74+.11*cos(turn));
   // Follow each knuckle all the way around onto the sole. The upper
   // and lower charts share one short-haired strip across the toe ends.
   float tip=smoothstep(.78,.97,h);
   vec2 tuft=vec2(.31+.183*row+.011*sin(row*6.28),.83-1.13*(1.-h)*cos(turn));
   flow=mix(flow,tuft,tip);
   comb=vec3(1.,-.51-.62*split,C.r>.75?.15+.27*row:.89);
   vec3 plate=texture(tabby,vec2(.633+.277*h,.35+.21*cos(turn)),.66).rgb;
   float band=cos(43.*h+1.36*sin(turn)+.36*cos(turn*2.+15.*h));
   vec3 tint=mix(vec3(.942,.678,.387),vec3(.785,.418,.208),smoothstep(.01,.83,band));
   tint=mix(tint,plate,.32);
   // The two socks end at different heights. Short, almost white fur
   // with a trace of warm ticking rolls over tightly packed knuckles.
   float ankle=h+.052*cos(2.*turn)+.063*sin(turn)+.141*(plate.g-.54);
   float sock=smoothstep(.49,.69,ankle+(C.r>.75?.058:.0));
   tint=mix(tint,milk*(.952+.119*mix(plate.g,.55,tip)),sock);
   density=1.-.41*split;
   if(C.r>.75&&p.y<.009&&p.x>.11&&C.g>.89){
     ${sole}
     // Shape the four digital cushions and the central pad in sole
     // space. Recover the local axes from both positions after skinning,
     // so a curl of the wrist turns the rounded highlight with the pad.
     vec2 rx=dFdx(p.xz),ry=dFdy(p.xz);
     vec3 dx=dFdx(P),dy=dFdy(P);
     float det=rx.x*ry.y-rx.y*ry.x;
     vec3 axis=(dx*ry.y-dy*rx.y)*sign(det);
     axis=normalize(axis-n*dot(axis,n)+vec3(1.e-13));
     // Derive the gradient of the same blended contour as the vertex
     // displacement. This also captures the valleys between heel lobes.
     vec2 dp=vec2(dFdx(pad),dFdy(pad));
     vec2 slope=vec2(dp.x*ry.y-dp.y*rx.y,rx.x*dp.y-ry.x*dp.x);
     slope*=sign(det)*.0051/max(abs(det),1.e-13);
     float close=1.-smoothstep(.22,.83,length(fwidth(pos)));
     float fine=(noise(pos*3.81)-.5)*close;
     float skin=noise(pos*.617)-.5;
     float edge=pad+.049*skin+.127*fine;
     padSkin=(1.-smoothstep(.821,1.012,edge))*exposed;
     float crease=exposed*(1.-smoothstep(.0,.24,abs(edge-1.024)));
     float seam=(1.-smoothstep(.0,.26,abs(cleft-bulb)))*smoothstep(-.4,.15,core-.5);
     float fold=abs(heel.x+.241+square(heel.y)*.369+.043*skin);
     float foldLine=(1.-smoothstep(.014,.064,fold))*(1.-smoothstep(.25,.62,abs(heel.y)));
     float scuff=noise((pos+vec2(.186*pos.y,.084*pos.x))*vec2(.483,1.951));
     float pucker=.37*skin+.18*fine+.21*(scuff-.52);
     slope=clamp(slope,vec2(-1.),vec2(1.));
     vec3 lip=axis*(slope.x+pucker)+cross(n,axis)*(slope.y+.17*skin-.26*fine);
     n=normalize(n+lip*(.97+.19*skin)*padSkin);
     float rose=1.-smoothstep(.1,.94,edge);
     float ridge=.041*seam+.045*foldLine;
     vec3 blush=mix(vec3(.762,.43,.403),vec3(.82,.469,.443),.5+.32*i);
     vec3 cushion=mix(blush,vec3(.995,.717,.682),.27+.47*rose+.29*skin);
     density*=1.-padSkin;
     tint=mix(tint,cushion*(1.+fine*.176+.127*(scuff-.5)-ridge),padSkin)*(1.-.233*crease);
   }
   float cleft=1.-smoothstep(.013,.29,toe);
   return tint*(1.-.124*cleft*smoothstep(.77,.958,h));
 }
`;

// The short undercoat parts along the bridge. Its cross-strand coordinate
// is an angle about the stop, so the hairs can radiate over the cheeks
// without changing direction abruptly at the edge of an eyelid.
export const faceGrain = `
vec2 faceFlow(vec3 rest){
 float cheek=smoothstep(.011,.034,abs(rest.x));
 float rise=rest.y+.0195-.0072*cheek;
 float breadth=sqrt(rest.x*rest.x+.0000021);
 float angle=atan(breadth,rise);
 float lengthwise=length(vec2(breadth,rise))-.25*rest.z;
 float part=.365*angle+.0097*sin(137.*rise+angle*5.4)
   +.0062*sin(218.*lengthwise-3.1*angle);
 return vec2(part+.28*rest.x,10.6*lengthwise);
}
vec3 cheekPigment(vec3 rest,vec3 base){
 float dx=abs(rest.x);
 float y=rest.y+.00143*sin(258.*rest.x+5.23*rest.z)+.00086*sin(447.*rest.z-63.*dx);
 float chin=(1.-smoothstep(-.052,-.038,y))*(1.-smoothstep(.021,.049,dx));
 float lip=(1.-smoothstep(-.036,-.024,y))*(1.-smoothstep(.011,.029,dx));
 float pad=(1.-smoothstep(.41,1.14,length(vec2((dx-.021)*43.,(y+.033)*66.))));
 float arch=.0017+.179*(dx-.026)-.0115;
 float rim=1.-smoothstep(.0012,.0071,abs(y-arch));
 rim*=smoothstep(.011,.021,dx)*(1.-smoothstep(.028,.041,dx));
 float pale=max(max(.86*chin,.68*lip),max(.31*pad,.32*rim))*smoothstep(.013,.046,rest.z);
 // Retain the little dark points on the whisker beds.
 float speck=smoothstep(.32,.68,base.g);
 return mix(base,vec3(.997,.937,.872),pale*(.46+.54*speck));
}
`;

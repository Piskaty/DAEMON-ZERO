import { Fx, Tile } from './mesh';
import { worktop } from './emitters';

// Detail is measured in metres. Keep the low frequency normal map visible
// from across the room, then resolve fibres and scuffs as the player leans in.
export const finishes = `
float lineCover(float d,float halfWidth,float aa){
 return 1.-smoothstep(max(.0,halfWidth-aa),halfWidth+aa,abs(d));
}
uniform sampler2D walnut;
// Saw cuts and end joints have to line up in the colour, normal and
// roughness layers. Stagger the joints by a different amount per row.
vec2 plankCoord(vec2 a){
 vec2 p=(a+vec2(0.,.088))*vec2(.68,1./.163);
 p.x+=hash(vec2(floor(p.y),4.61));
 return p;
}
// The transverse rubber lugs use the 24 mm pitch and split mould of
// the boots by the door. Damp boards lose their dry, diffuse return.
float dampTread(vec2 delta,vec2 along,float aa,float fleck){
 vec2 p=vec2(dot(delta,vec2(along.y,-along.x)),dot(delta,along));
 p.y-=.002*sign(p.x);
 vec2 edge=abs(p-vec2(0.,.007))-vec2(.044,.124);
 float side=max(edge.x,edge.y)+.24*max(.0,edge.x+edge.y+.029);
 float block=abs(fract((p.y-.007)/.024+.5)-.5)*.024-.0075;
 float tread=max(max(side,block),.0025-abs(p.x));
 float contact=1.-smoothstep(-aa,aa,tread+.004*fleck);
 float damp=1.-smoothstep(.0,.017,side+.02*fleck);
 float pressure=.48+.51*smoothstep(.03,.094,abs(p.y-.008));
 return (.76*contact+.24*damp)*pressure;
}
void grain(inout vec3 base,inout float rough,inout vec2 slope,vec2 a,vec2 deskPos,vec4 grainMap){
 bool top=!IS_FLOOR&&abs(P.y-.8)<.004 && abs(deskPos.y)<.51 && abs(deskPos.x-.12)<1.29;
 if(top)a=deskPos;
 // A flitch is cut along its length, then assembled as staggered
 // planks. Select a different portion for each plank, taking gradients
 // before the discontinuity so neighbouring boards stay crisp.
 float width=IS_FLOOR?.163:top?.187:.442;
 float band=(a.y+.088)/width;
 float plank=floor(band);
 vec2 joint=IS_FLOOR?floor(plankCoord(a)):vec2(plank,mat);
 float id=hash(joint+19.57);
 float slice=hash(joint.yx-2.37);
 // Long floor boards come from different slices of the log. Flip a
 // few end to end to break up distinctive knots under grazing light.
 vec2 scale=IS_FLOOR?vec2((.36+.24*slice)*sign(id-.41),1.32):top?vec2(1.13,1.91):vec2(.458,1.2);
 vec2 gradX=dFdx(a)*scale, gradY=dFdy(a)*scale;
 vec2 wood=a*scale+vec2(id*3.1,slice);
 vec3 cut=textureGrad(walnut,wood,gradX,gradY).rgb;
 // Work around the neutral colour of the unfinished wood. The base
 // tint belongs to the individual object and its stain, applied in the
 // mesh. The fine, darker pores also interrupt the clear-coat lobe.
 float fibre=dot(cut,vec3(.385,.55,.065))-.295;
 float ripple=grainMap.a-.37;
 float heart=fract(band)-.5;
 float aa=clamp(fwidth(a.y),.0002,.006);
 float split=IS_FLOOR||top?lineCover((.5-abs(heart))*width,.00074,aa):0.;
 vec4 scuff=texture(materials,vec3(mat2(1.79,-.79,.79,1.79)*a,2.));
 float bare=smoothstep(.555,.671,scuff.b+.14*fibre);
 float dry=smoothstep(.42,.59,.5+ripple+.38*fibre);
 float variation=max(.24,1.+3.19*fibre+.56*(grainMap.b-.5));
 base*=mix(1.,variation,IS_FLOOR||top?1.:.77)*(1.-.72*split)*mix(.858,1.127,id);
 base*=vec3(1.+.45*fibre,1.,1.-.38*fibre);
 base+=vec3(.087,.049,.026)*bare;
 slope+=vec2(.024,.121)*fibre+vec2(.081,.158)*ripple;
 slope.y+=sign(heart)*split*.106*(1.-smoothstep(.001,.005,aa));
 rough+=.24*(scuff.a-.32)-.38*fibre+.24*bare+.16*split;
 if(top){
   // Wrists polish a shallow arc at the front of the desk. A missing
   // strip of finish near the mouse exposes paler, less reflective wood.
   float rubbed=smoothstep(.276,.495,a.y+.081*fibre)*(1.-smoothstep(.59,.87,abs(a.x)));
   float wear=(1.-smoothstep(.003,.023,.497-a.y+.012*fibre))*smoothstep(.34,.62,scuff.a+cut.r*.43);
   base*=vec3(.864,.918,.927);
   base+=vec3(.096,.056,.021)*wear;
   rough=mix(rough,.18+.21*scuff.a+.074*fibre,.45+.44*rubbed)+.19*wear;
 }
 if(IS_FLOOR||top||P.z< -2.59){
   float pore=1.-smoothstep(-.123,.013,fibre);
   float dark=IS_FLOOR?.716:top?.89:.82;
   base*=dark*(.91+.18*dry-.08*pore);
   slope+=vec2(.11,.38)*(grainMap.rg-.5);
   rough=mix(rough,(IS_FLOOR?.239:.224)+.14*dry+.102*pore+.118*bare,.64);
   // Worn clear coat in the route from the door to the desk. A gouge
   // interrupts the reflection and exposes lighter, dry fibres beneath.
   vec2 drag=mat2(.77,-.64,.64,.77)*a;
   vec4 abrasion=texture(materials,vec3(drag*(IS_FLOOR?.738:1.425),${Tile.Glass}.));
   float traffic=IS_FLOOR?texture(materials,vec3(P.xz*vec2(.125,.1666667)+.5,${Tile.Patina}.)).b:1.;
   float wear=abrasion.b*(.35+.65*traffic);
   rough+=.41*wear+.09*abrasion.r+.07*traffic*(scuff.b-.69);
   base+=vec3(.135,.076,.044)*wear;
   slope+=vec2(.21,-.076)*wear;
   if(IS_WOOD && abs(P.y-.57)<.0026 && P.z< -2.61){
     // Close to the sleeping patch the large-scale figure of the
     // walnut gives way to short, open pores and tiny nicks in the
     // lacquer. Filter those separately from the metre-long board.
     vec2 local=P.xz-vec2(-.21,-2.708);
     float nearby=1.-smoothstep(.306,.612,abs(local.x));
     vec2 scale=vec2(4.35,7.23);
     vec2 fine=P.xz*scale+vec2(.102*fibre,.011*cut.b);
     vec3 small=textureGrad(walnut,fine,dFdx(P.xz)*scale,dFdy(P.xz)*scale).rgb;
     float cell=small.g-.266;
     vec4 grit=texture(materials,vec3(P.xz*vec2(8.17,13.61),2.));
     float chips=smoothstep(.6,.802,grit.b-.51*cell);
     float nest=length((local-vec2(-.018,.023))*vec2(.438,1.));
     float rub=1.-smoothstep(.065,.142,nest+.023*cell);
     base*=1.+nearby*(1.34*cell+.28*(grit.b-.5)+.31*chips);
     slope+=nearby*(vec2(.024,.141)*cell+vec2(.054,.103)*(grit.rg-.5));
     rough+=nearby*(.103*chips-.23*cell+.031*rub);
     // A shallow pair of broken marks where a paw catches the finish.
     vec2 q=mat2(.84,-.543,.543,.84)*(local-vec2(.233,.052));
     float x=q.x+2.94*square(q.y)+.00039*cell;
     float line=min(abs(x),abs(x-.0087+.064*q.y));
     float pixel=max(.00001,fwidth(x));
     float cuts=lineCover(line,.00015,pixel)*min(1.,.00024/pixel);
     cuts*=(1.-smoothstep(.002,max(.005,.014-1.09*abs(x-.006)),abs(q.y-.48*x)))*smoothstep(.31,.66,grit.b+.53*cell);
     base+=vec3(.129,.066,.025)*cuts;
     slope+=vec2(.126,.072)*cuts;
     rough+=.34*cuts;
   }
   if(IS_FLOOR){
     // Shellac collects fine scuffs across the run of the board. Worn
     // islands expose dry fibres. The variation in the grain itself
     // continues to affect the tilt of the reflection through the finish.
     float bloom=traffic*mix(.48,1.,smoothstep(.14,.61,scuff.a+fibre));
     float glaze=smoothstep(.55,.78,id+.19*ripple);
     rough+=.135*bloom+.048*(.42-glaze)-.026;
     base=mix(base,base*vec3(1.256,1.311,1.361),bloom*.51);
     slope+=(grainMap.gr-.5)*vec2(.13,.21)*(.27+bloom);
     vec2 clear=abs(deskPos-vec2(-.022,.978))-vec2(1.02,.92);
     float rim=1.-smoothstep(.003,.051,max(clear.x,clear.y)+.012*fibre);
     base*=1.-.49*rim;
     // Footfalls turn off the mat towards the pegs and fade as the
     // water transfers to the wood. Each boot has a different toe-out.
     if(P.z>1.36&&P.x>.57&&P.x<2.57){
       vec2 q=P.xz;
       float pixel=clamp(aa,.001,.012);
       float fleck=scuff.b+.43*grainMap.b-.692;
       float wet=.0;
       if(P.x>1.972)wet=dampTread(q-vec2(2.291,1.682),vec2(-.767,-.642),pixel,fleck);
       else if(P.x>1.416)wet=.79*dampTread(q-vec2(1.688,1.793),vec2(-.986,.168),pixel,fleck);
       else if(P.x>1.01)wet=.54*dampTread(q-vec2(1.194,1.688),vec2(-.962,.272),pixel,fleck);
       else if(P.z<2.27)wet=.42*dampTread(q-vec2(.805,2.079),vec2(-.436,.9),pixel,fleck);
       // A wet crescent of drops below the umbrella ferrule.
       vec2 mark=q-vec2(.911,2.546);
       float drip=length(mark*vec2(.79,1.127))-.064;
       wet+=.83*(1.-smoothstep(-.032,.024,drip+.085*fleck));
       wet*=smoothstep(.08,.493,scuff.b+.32*fibre);
       base*=1.-.54*wet;
       rough=mix(rough,.09,.91*wet);
       slope*=1.-.64*wet;
     }
   }
 }else if(abs(P.y-.76)<.04 && abs(deskPos.y-.5)<.016){
   float edge=abs(P.y-.76);
   float wear=smoothstep(.024,.04,edge+.011*fibre)*smoothstep(.42,.67,scuff.b);
   float dent=smoothstep(.672,.747,noise(a*vec2(74.,114.)))*smoothstep(.5,.71,scuff.a+.1);
   base=mix(base,vec3(.58,.30,.148),.53*max(wear,.68*dent));
   rough+=.18*wear;
 }
}
float groutDepth(vec2 tile){
 vec2 edge=abs(fract(tile)-.5);
 return smoothstep(.463,.494,max(edge.x,edge.y));
}
// A thumb leaves a curved whorl of oil. Integrate the ridges into the
// roughness once their physical pitch falls below the pixel footprint.
float handling(vec2 q,float phase){
 q=mat2(.848,-.53,.53,.848)*q*vec2(103.,73.);
 q.x+=.113*q.y*q.y;
 float core=length(q);
 float ovalMask=(1.-smoothstep(.59,1.08,core))*.72;
 float ridge=length(q+vec2(.13,-.29))*17.+q.y*.77+.38*sin(5.*q.x+phase);
 float ring=.5+.5*cos(ridge*6.28318)*(1.-smoothstep(.24,.61,fwidth(ridge)));
 return ovalMask*(.31+.69*ring);
}
void kilnfired(inout vec3 base,inout float rough,inout vec2 slope,vec2 a,vec4 paint,vec3 v,vec2 deskPos,vec3 N0){
 vec4 sand=texture(materials,vec3(a*6.86,0.));
 float abrasion=paint.b*.44+paint.a*.36+sand.b*.2;
 float grease=texture(materials,vec3(mat2(1.13,.37,-.37,1.13)*a,4.)).b;
 float chips=smoothstep(.565,.708,abrasion)*smoothstep(.41,.6,grease);
 base*=.81+.42*sand.b+.34*(grease-.5);
 base+=chips*vec3(.132,.073,.021);
 rough+=.33*(grease-.41)+.27*(sand.b-.44)+chips*.19;
 slope+=(sand.rg-.5)*.148;
 if(IS_STEEL){
   // Fine parallel abrasion on satin metal. Oxidation breaks up the sheen.
   vec4 brush=texture(materials,vec3(a*vec2(.55,8.52),2.));
   slope.y+=.36*(brush.g-.5);
   rough=clamp(.17+.37*paint.a+.51*(brush.b-.5)+.28*chips,.17,.57);
   base*=.42+1.12*brush.b;
   if(fx==${Fx.Grate}){
     vec2 st=(restP.xz-vec2(-3.551,.866))*91.;
     vec2 hole=fract(st)-.5;
     float h=length(hole);
     float pixel=max(.01,fwidth(h));
     float bore=lineCover(h,.29,pixel);
     float rim=lineCover(h-.31,.045,pixel);
     base*=1.-.96*bore;
     slope+=hole*rim;
     rough=mix(.18,.94,bore);
   }else if(P.x< -3.2 && P.y<1.38 && P.y>.78 && P.z<.035 && P.z>-.72){
     // Brushed basin, polished tap and traces of dried water on the rim.
     vec2 surface=P.zx+P.y*vec2(.17,1.);
     float scale=texture(materials,vec3(surface*5.26,${Tile.Patina}.)).g;
     float marks=smoothstep(.56,.71,grease+.44*(sand.b-.5)+.19*scale);
     float rim=1.-smoothstep(.0,.015,abs(P.y-.95));
     rough=rough*.55+.038+.18*marks+.045*rim+.17*scale;
     slope*=.41;
     base*=vec3(1.05,1.14,1.26)*(1.-.32*marks);
     base+=vec3(.143,.132,.117)*scale;
     float gap=abs(abs(P.z+.34)-.13);
     float lime=1.-smoothstep(.002,.011,abs(length(vec2(P.x+3.881,gap))-.032)+.004*(paint.b-.5));
     lime*=smoothstep(.0,.57,grease+.2*sand.b)*(1.-smoothstep(.943,.99,P.y));
     base=mix(base,vec3(.39,.352,.296),lime*.67);
     rough+=lime*.38;
     if(P.y>1.16){
       float print=handling(P.zy-vec2(-.331,1.273),2.);
       rough+=print*.24;
     }
   }else if(P.z>.356 && P.x< -3.4 && P.y<1.14 && P.y>.94){
     vec2 radial=P.xz-vec2(-3.867,P.z>.478?.54:.414);
     if(dot(radial,radial)<.00398){
       float brushed=sin(length(radial)*2590.+paint.g*5.);
       float bloom=handling(radial+vec2(-.031,.021),1.);
       rough=clamp(.243+.058*brushed+.23*bloom+chips*.36,.13,.62);
       base*=1.-.12*bloom;
     }
   }
 }else if(fx==4){
   rough=.179+grease*.095;
   // Screen printing is fixed to the ceramic, including during a sip.
   vec3 cup=restP;
   float handle=smoothstep(.051,.069,cup.x)*(1.-smoothstep(.035,.052,abs(cup.y-.054)));
   rough=mix(rough,.14+.042*sand.b,handle);
   slope*=1.-.72*handle;
   base*=1.-.09*handle;
   float angle=atan(cup.x,cup.z+.00001);
   vec2 label=vec2(angle*.052,.049-cup.y)/.055;
   if(abs(label.x)<.49 && abs(label.y)<.49 && length(cup.xz)>.047){
     vec3 ink=texture(paper,(vec2(1792.,1920.)+256.*label)/2048.).rgb;
     float printMask=1.-smoothstep(.449,.478,length(label));
     base*=mix(vec3(1.),ink*ink,printMask*(.93-.33*smoothstep(.56,.72,sand.b)));
   }
   if(cup.y>.096 && length(cup.xz)<.05){
      float tide=lineCover(cup.y-.101+.002*(sand.b-.5),.0014,.0011);
      base*=1.-vec3(.11,.29,.47)*tide*paint.a;
      float tea=smoothstep(.15,.55,grease-.17*paint.a)*(1.-smoothstep(.095,.119,cup.y));
      base*=1.-vec3(.052,.152,.27)*tea;
   }
   float chip=length(vec2(angle-.72,(cup.y-.126)*21.))-.051;
   float unglazed=1.-smoothstep(-.012,.011,chip+(sand.b-.5)*.084);
   base=mix(base,vec3(.25,.125,.054),unglazed);
   rough+=.36*unglazed;
   base*=.86+.25*sand.b;
   slope*=.27;
 }else if(P.x< -3.974 && P.y>.932 && P.y<1.864 && abs(P.z-.184)<1.01){
   // The glazed tile faces are slightly cupped behind the grout.
   vec2 st=(P.zy-vec2(1.117,.996))/vec2(.149,.15);
   st+=.0032*(sand.rg-.5)+.011*vec2(sin(st.y*2.7+st.x*.81),sin(st.x*.71+st.y*2.23));
   // Two fixed-point intersections with the recessed 2.4 mm joint.
   // The capped grazing slope keeps the far edge inside the same tile.
   vec2 offset=-v.zy*(.0024/.15)/max(.37,abs(v.x));
   vec2 first=st+offset*groutDepth(st);
   st+=offset*groutDepth(first);
   vec2 q=fract(st)-.5;
   float tint=hash(floor(st));
   vec2 lip=smoothstep(vec2(.419),vec2(.496),abs(q));
   float edge=max(lip.x,lip.y);
   vec2 m=vec2(.5)-abs(q);
   float grout=1.-smoothstep(.007,.017,min(m.x,m.y));
   float stain=sand.b;
   float crazing=.6*sand.b+.4*paint.b;
   float pits=smoothstep(.58,.68,sand.b+.19*(stain-.5));
   slope=slope*.18-sign(q)*lip*.22+q*.067+(vec2(tint,hash(floor(st)+17.))-.5)*.094;
   base*=vec3(.63,.881,1.09)*(.72+.46*tint-.073*edge-.27*grout);
   // The grout holds water longest where the worktop meets the wall.
   float low=exp(-max(.0,P.y-.939)*9.);
   float scaleDeposit=low*smoothstep(.21,.71,grease-.19*paint.g+.18*grout);
   base*=1.-.23*pits-.17*edge*stain;
   base=mix(base,vec3(.174,.146,.113)*(.61+stain),.72*grout);
   base+=vec3(.051,.042,.032)*scaleDeposit;
   rough=mix(.092+.139*crazing+.19*edge+.11*pits+.19*scaleDeposit,.88,grout);
   // Glaze pools slightly along the fired edge. The two existing noise
   // octaves furnish a much finer orange peel than the tile's overall lean.
   slope+=.034*(paint.rg-sand.gr)+.018*q*(1.-4.*q.yx*q.yx);
   slope*=1.-.91*grout;
 }else if(P.x< -3.21 && abs(P.y-.939)<.002 && abs(P.z-.19)<1.015){
   vec2 board=(P.zx-vec2(${worktop.x},${worktop.y}.))/vec2(${worktop.width},${worktop.height});
   vec4 uncut=texture(materials,vec3(mat2(3.92,.8,-.8,3.92)*P.xz,${Tile.Patina}.));
   float fleck=uncut.r-.5;
   float state=texture(materials,vec3(clamp(board,.002,.998),${Tile.Patina}.)).a-.502;
   float residue=max(.0,-state)*smoothstep(.23,.59,sand.b);
   float damp=max(.0,state)*smoothstep(.24,.63,grease+.49*(sand.b-.5));
   float chalk=uncut.g*smoothstep(.11,.46,.416-P.z);
   base*=vec3(.922,.969,1.04)*(1.02+fleck*1.72-.11*chalk);
   base*=vec3(1.)-vec3(.38,1.02,1.43)*residue;
   float cuts=texture(materials,vec3(mat2(.63,-.78,.78,.63)*P.xz*1.22,${Tile.Glass}.)).b;
   float pathWear=(1.-smoothstep(.02,.23,abs(P.z-.285)))*cuts;
   base*=1.-.138*damp;
   base+=.21*pathWear;
   rough=.18+.248*paint.a+.11*chalk+.14*abs(fleck)+.12*residue+.32*pathWear;
   rough=mix(rough,.103,1.6*damp);
   slope=slope*.287+(sand.gr-.5)*.057;
   // Water beads near the basin. Derivative coverage fades subpixel caps.
   if(P.z<.14){
     vec2 grid=P.xz*26.;
     float seed=hash(floor(grid));
     vec2 q=fract(grid)-.23-.54*vec2(seed,fract(23.7*seed));
     float radius=.032+.071*fract(seed*46.);
     float drop=lineCover(length(q),radius,max(.005,length(fwidth(grid))*.38))*step(.68,seed);
     slope+=q*(.62*drop/radius);
     rough=mix(rough,.08,drop);
   }
 }else if(fx==0 && P.x< -3.619 && P.x> -3.925 && P.z>.03 && P.z<.299 && P.y>.949 && P.y<1.132 && C.r>C.g*1.32){
   // Burnt enamel around the foot, hot-water streaks from the seam,
   // and three bare nicks on the projecting shoulder.
   float theta=atan(P.z-.163,P.x+3.774);
   float patina=noise(vec2(theta*9.,P.y*98.));
   float heat=1.-smoothstep(.955,.999,P.y+.012*(paint.b-.5));
   float mineral=smoothstep(.54,.74,noise(vec2(theta*35.,P.y*4.))-.15*(sand.b-.5));
   vec2 wear=vec2(theta,P.y*9.);
   float scar=min(length((wear-vec2(.489,8.772))*vec2(.82,1.66))-.038,length(wear-vec2(.548,8.752))-.016);
   scar=min(scar,length((wear-vec2(-.383,9.861))*vec2(.63,1.27))-.022);
   float fragment=noise(wear*33.)-.5;
   float nick=1.-smoothstep(-.009,.009,scar+.051*(sand.b+patina-1.)+.039*fragment);
   base*=vec3(1.11,.91,.776)*(.962+.11*patina-.48*heat);
   base=mix(base,vec3(.056,.037,.023),nick*.89);
   rough=.117+.098*grease+.11*mineral+.26*heat+.32*nick;
   slope*=.23;
 }else{
   // Old ABS dulls on exposed faces. Dust gathers along mouldings.
   float face=max(0.,N0.y);
   float dust=face*face*smoothstep(.37,.667,grease+.44*(sand.b-.5));
   float pit=smoothstep(.53,.69,sand.b+.37*(grease-.49)+.23*(paint.a-.39));
   float smudge=smoothstep(.38,.62,paint.b+.62*(grease-.5));
   base*=vec3(1.,.982,.954)*(.914+.17*smudge-.24*pit);
   base+=vec3(.039,.032,.022)*dust;
   rough+=.12*pit+.095*(smudge-.5)+.127*dust;
   slope*=.66;
   if(P.x< -3.387 && P.x> -3.438 && P.y>1.269 && P.y<1.41 && P.z>.68 && P.z<1.06){
     float rim=1.-smoothstep(.003,.018,min(abs(P.y-1.276),abs(P.y-1.402)));
     float finger=handling(P.zy-vec2(.783,1.358),3.)+handling(P.zy-vec2(.735,1.308),1.);
     base*=1.-vec3(.038,.106,.17)*(rim*.77+finger*.51+.33*smudge);
     rough+=.31*finger;
   }
   bool bezel=abs(deskPos.x)<.399 && deskPos.y<.021 && deskPos.y>-.545
            && P.y>.846 && P.y<1.447 && C.r>.45;
   if(bezel){
     vec2 local=vec2(deskPos.x,P.y);
     // Heat and UV left a clean patch under the old inspection seal.
     // Index the reveal on the actual 784 mm case and inset bezel.
     vec2 tag=abs(local-vec2(.222,1.416))-vec2(.067,.0112);
     float edge=max(tag.x,tag.y);
     float fascia=smoothstep(.006,.011,deskPos.y);
     float shield=fascia*(1.-smoothstep(-.0014,.0008,edge+.004*(paint.b-.5)));
     float gum=fascia*lineCover(edge,.0014,.00065)*(.13+.87*smudge);
     float amber=(1.-shield)*(.44+.52*face+.22*smudge);
     vec2 mouth=abs(local-vec2(0.,1.165))-vec2(.356,.2375);
     float lip=max(mouth.x,mouth.y);
     float grime=fascia*(1.-smoothstep(.0,.012,abs(lip)))*(.3+.59*pit+.31*smudge);
     base*=vec3(1.047,1.029,.997)-vec3(.0,.056,.182)*amber;
     base*=1.-vec3(.32,.43,.51)*(grime+.55*gum);
     rough=.419+.149*(paint.a-.39)+.077*smudge-.092*gum+.134*dust;
   }else if(deskPos.x<-.416 && deskPos.x>-.849 && deskPos.y>.032 && deskPos.y<.47
            && P.y>1.31 && P.y<1.7 && C.g>C.r){
     // The lamp shade has a rolled, frequently handled lower lip.
     vec3 axis=vec3(-.25,.92,-.306);
     float h=dot(axis,vec3(deskPos.x+.62,P.y-1.415,deskPos.y-.237));
     float rim=1.-smoothstep(.004,.028,abs(h));
     float bare=smoothstep(.698,.91,pit+.21*smudge)*rim;
     base=mix(base,vec3(.26,.139,.058),bare);
     rough=.214+.094*paint.a+.069*dust-.055*rim+.179*bare;
     slope*=.42;
   }else if(P.x< -3.27 && P.y>.94 && P.y<1.41){
     // Vitreous kettle and canisters reflect the under-cabinet strip.
     float fired=smoothstep(.073,.243,C.r-C.g);
     rough=mix(rough,.164+.153*paint.a+.189*pit,fired);
     slope*=.81-.47*fired;
   }
 }
}
void limewash(inout vec3 base,inout float rough,inout vec2 slope,vec2 a,vec4 skim){
 vec4 grit=texture(materials,vec3(a*3.82,0.));
 float flake=smoothstep(.61,.73,grit.b+.21*(skim.g-.5));
 float streak=texture(materials,vec3(a*vec2(1.63,.081),0.)).b;
 float wet=1.-smoothstep(.0,.48,P.y+.24-.72*streak+.17*(grit.b-.5));
 float soot=smoothstep(2.2,3.31,P.y+.38*(streak-.5));
 base*=max(.34,.61+.78*grit.b+.42*(skim.b-.5)-.22*flake);
 base*=vec3(1.)-vec3(.76,.84,.93)*(wet*.76+soot*.6)*streak;
 if(P.z>2.986&&P.y<2.13&&P.x>-.61&&P.x<1.42){
   // The garments stand a hand's breadth out from the plaster, with
   // broader occlusion near the hems and tighter contact at each peg.
   float below=1.-smoothstep(1.845,2.12,P.y);
   vec3 spread=vec3(-.139,.398,1.01)-.061*(2.-P.y)*vec3(1.,-.51,-.39);
   vec3 adjacent=abs(vec3(P.x)-spread);
   vec3 shade=(1.-smoothstep(vec3(.051),vec3(.372),adjacent))*smoothstep(vec3(.753,1.01,.446),vec3(1.09,1.32,.835),vec3(P.y));
   base*=1.-.39*below*max(shade.x,max(shade.y,shade.z));
 }
 if(P.z>2.986&&P.y<1.064){
   // The old blue dado is rubbed down to ochre primer behind the coat
   // hems, and interrupted by kicks just above the skirting.
   float rail=1.-smoothstep(.007,.082,abs(1.05-P.y));
   float kick=(1.-smoothstep(.014,.194,abs(P.y-.186)))*(1.-smoothstep(.34,.95,abs(P.x-.563)));
   float hem=(1.-smoothstep(.075,.35,abs(P.y-.843)))*(1.-smoothstep(.34,.86,abs(P.x-.403)));
   float scars=.42*rail+.62*kick+.24*hem;
   vec2 drag=mat2(24.,-13.,3.,64.)*P.xy;
   float wear=noise(drag)*noise(P.xy*17.)+.34*(grit.b-.51)+.33*scars;
   float primer=smoothstep(.676,.728,wear);
   float chip=smoothstep(.746,.789,wear);
   base*=mix(vec3(.074,.262,.312),vec3(.434,.274,.14),primer);
   base=mix(base,vec3(.41,.288,.167)*(.57+.69*grit.b),chip);
   base*=1.-.41*scars*streak;
   rough*=.66+.23*primer-.13*hem;
   slope.y+=.16*(primer-chip);
 }
 slope+=.45*(grit.rg-.5)+.22*(skim.rg-.5);
}
// A piped inset on the two salvaged rail cushions. Measure both pieces in
// their own plane so the thread spacing is the same across the rolled edge.
void seatCover(inout vec3 base,inout float rough,inout vec2 slope,vec2 q,bool back){
 vec2 halfSize=back?vec2(.169,.216):vec2(.181,.184);
 vec2 corner=abs(q)-halfSize+.038;
 float seam=length(max(corner,vec2(0.)))+min(max(corner.x,corner.y),0.)-.038;
 float aa=max(.0002,fwidth(seam));
 float insert=1.-smoothstep(-.004,.003,seam);
 base*=mix(vec3(.59,.53,.49),vec3(.91,.97,.94),insert);
 // Compressed nap in the crease and a row of short saddle stitches.
 float crease=lineCover(seam,.0027,aa);
 float thread=lineCover(seam-.006,.00087,aa);
 float phase=(corner.x>corner.y?q.y:q.x)*742.;
 float stitch=thread*smoothstep(-.62,.02,cos(phase))*(1.-smoothstep(.001,.004,aa));
 base*=1.-.56*crease;
 base+=vec3(.19,.132,.066)*stitch;
 vec2 dir=normalize(max(corner,vec2(0.))+.00001)*sign(q);
 if(max(corner.x,corner.y)<0.)dir=sign(q)*(corner.x>corner.y?vec2(1.,0.):vec2(0.,1.));
 slope-=dir*(seam*28.)*(1.-smoothstep(.0,.02,abs(seam)));
 float rubbed=insert*(1.-smoothstep(.01,.19,length(q*vec2(1.,.8))));
 rough-=rubbed*.146;
 if(back){
   float line=abs(q.y)-.086;
   float seamEnd=1.-smoothstep(.14,.169,abs(q.x));
   base*=1.-.35*seamEnd*lineCover(line,.0017,max(.0002,fwidth(q.y)));
   slope.y-=sign(q.y)*seamEnd*line*16.*(1.-smoothstep(.0,.035,abs(line)));
 }
}
void woven(inout vec3 base,inout float rough,inout vec2 slope,vec2 a,vec2 deskPos){
 vec4 fibre=texture(materials,vec3(a*vec2(9.9,8.33),3.));
 float nap=.69*fibre.b+.31*fibre.a;
 base*=max(.26,.64+.63*nap+1.43*(fibre.b-.5));
 rough-=.16*nap;
 slope+=.26*(fibre.rg-.5);
 if(fx==11){
   float fold=texture(materials,vec3(uv*vec2(2.,5.),4.)).b;
   float seam=lineCover(abs(uv.y-.5)-.476,.003,.0015);
   float weft=cos(uv.x*973.)*(1.-smoothstep(.0008,.0037,fwidth(uv.x)));
   base*=.68+fold*.67+.096*weft;
   base+=vec3(.21,.164,.1)*seam;
   rough*=1.-seam*.15;
 }
 if(P.z>2.427&&P.x>-.46&&P.x<1.262&&P.y>.57&&P.y<2.01){
   // A waxed cotton slicker dries from its shoulders down, unlike the
   // wool overcoat. The wax catches more light along the seam ridges.
   vec4 film=texture(materials,vec3(P.xy*vec2(3.26,.826),4.));
   float wax=smoothstep(.19,.317,C.r-C.g);
   float wet=(1.-smoothstep(.883,1.53,P.y+.25*(film.b-.5)))*wax;
   rough=mix(rough,.424-.167*wet+.184*(film.a-.5),wax);
   base*=1.-wet*(.21+.46*(film.b-.5));
   slope+=vec2(.08,.16)*(film.rg-.5);
 }
 if(P.y<.022 && P.z>1.88 && P.x>1.899){
   vec2 local=P.xz-vec2(2.675,2.269);
   vec2 rim=vec2(.75,.3565)-abs(local);
   float edge=min(rim.x,rim.y);
   float groove=cos(local.y*338.)*(1.-smoothstep(.0012,.012,fwidth(local.y)));
   // One heel and two offset forefeet from turning on the mat. The
   // coir channels flatten and darken where the wet leather pressed.
   vec2 q=mat2(.844,.536,-.536,.844)*(local-vec2(.084,.052));
   vec2 step0=(q-vec2(.005,-.107))*vec2(13.6,9.3);
   vec2 step1=(q-vec2(.012,.083))*vec2(14.9,14.);
   vec2 step2=(local+vec2(.162,.057))*vec2(12.,8.);
   float stain=min(min(dot(step0,step0),dot(step1,step1)),dot(step2,step2));
   float damp=(1.-smoothstep(.29,1.56,stain+1.64*(nap-.5)))*smoothstep(.12,.58,nap);
   groove*=1.-.59*damp;
   base*=.75+.27*groove+.17*nap-.43*damp;
   base*=.58+.42*smoothstep(.011,.013,edge);
   slope.y+=.21*groove;
   rough=.81-.42*damp;
 }else if(uv.x>1.5 && P.y<.027){
   // The four-way ornament rides with the knots through the wrinkles.
   // Dye lots change along rows. The abraded pile gives a softer return
   // at the front edge and over the wheels' overlapping paths.
   vec2 rug=vec2(uv.y-.5,uv.x-2.5)*2.;
   vec4 tuft=texture(materials,vec3(rug*vec2(.631,1.83),0.));
   float row=texture(materials,vec3(rug*vec2(.143,6.18),3.)).b-.5;
   vec2 p=abs(rug+vec2(tuft.b-.5,nap-.5)*.016+vec2(.012*row,.0));
   vec2 coord=min(p,1.)*vec2(496.,240.)+vec2(1032.,1800.);
   vec3 dye=texture(paper,coord/2048.).rgb;
   float caster=length(deskPos-vec2(.0,.915));
   float track=1.-smoothstep(.011,.09,abs(caster-.293+.031*row));
   float path=1.-smoothstep(.073,.32,length((rug-vec2(-.465,.576))*vec2(.58,1.)));
   float wear=.57*nap+.19*fibre.b+.37*tuft.b+.24*path+.18*track;
   float worn=smoothstep(.68,.918,wear);
   base=mix(dye*dye,base,.113+.35*worn);
   base*=vec3(1.17,.86,.735)*(.62+.76*nap+.82*(fibre.b-.5)+.46*row+.84*(tuft.b-.5));
   base=mix(base,vec3(.231,.11,.056),.39*worn);
   float pile=cos(rug.y*1372.+tuft.b*4.)*(1.-smoothstep(.00046,.0024,fwidth(rug.y)));
   base*=1.+.139*pile;
   slope+=vec2(.266,.364)*(tuft.rg-.5)+vec2(.0,.095*pile);
   rough-=.14*track+.05*path;
 }
}
`;

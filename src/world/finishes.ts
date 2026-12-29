import { Fx, Tile } from './mesh';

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
   float traffic=IS_FLOOR?1.-smoothstep(.19,.85,abs(P.x-P.z*.74-.368+scuff.b*.16)):1.;
   float wear=abrasion.b*(.35+.65*traffic);
   rough+=.41*wear+.09*abrasion.r+.07*traffic*(scuff.b-.69);
   base+=vec3(.135,.076,.044)*wear;
   slope+=vec2(.21,-.076)*wear;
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
 return smoothstep(.454,.493,max(edge.x,edge.y));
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
     float marks=smoothstep(.57,.72,grease+.44*(sand.b-.5));
     float rim=1.-smoothstep(.0,.015,abs(P.y-.95));
     rough=rough*.61+.035+.18*marks+.052*rim;
     slope*=.41;
     base*=vec3(1.05,1.14,1.26)*(1.-.32*marks);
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
   }
   base*=.86+.25*sand.b;
   slope*=.27;
 }else if(P.x< -3.974 && P.y>.932 && P.y<1.864 && abs(P.z-.184)<1.01){
   // The glazed tile faces are slightly cupped behind the grout.
   vec2 st=(P.zy-vec2(1.117,.996))/vec2(.149,.15);
   // Two fixed-point intersections with the recessed 2.4 mm joint.
   // The capped grazing slope keeps the far edge inside the same tile.
   vec2 offset=-v.zy*(.0024/.15)/max(.37,abs(v.x));
   vec2 first=st+offset*groutDepth(st);
   st+=offset*groutDepth(first);
   vec2 q=fract(st)-.5;
   float tint=hash(floor(st));
   vec2 lip=smoothstep(vec2(.38),vec2(.49),abs(q));
   float edge=max(lip.x,lip.y);
   vec2 m=vec2(.5)-abs(q);
   float grout=1.-smoothstep(.01,.027,min(m.x,m.y));
   float stain=sand.b;
   float crazing=.6*sand.b+.4*paint.b;
   float pits=smoothstep(.58,.68,sand.b+.19*(stain-.5));
   slope=slope*.18-sign(q)*lip*.22+q*.067+(vec2(tint,hash(floor(st)+17.))-.5)*.094;
   base*=vec3(.74,.906,1.06)*(.81+.33*tint-.16*edge-.53*grout);
   base*=1.-.24*pits-.33*edge*stain;
   rough=mix(.095+.17*crazing+.23*edge+.17*pits,.94,grout);
   // Glaze pools slightly along the fired edge. The two existing noise
   // octaves furnish a much finer orange peel than the tile's overall lean.
   slope+=.034*(paint.rg-sand.gr)+.018*q*(1.-4.*q.yx*q.yx);
   slope*=1.-.91*grout;
 }else if(P.x< -3.21 && abs(P.y-.939)<.002 && abs(P.z-.19)<1.015){
   vec4 fleck=texture(materials,vec3(P.xz*4.8,4.));
   float chip=smoothstep(.47,.57,fleck.b-.26*sand.a+.27*grease);
   float stone=.64+1.91*(fleck.a-.5)+.72*(sand.b-.5);
   float inclusion=smoothstep(.87,1.17,stone);
   float flecks=1.-smoothstep(.13,.41,stone);
   float burnt=1.-smoothstep(.001,.004,abs(length((P.xz-vec2(-3.419,.456))*vec2(1.,.96))-.052));
   float residue=burnt*smoothstep(.29,.64,sand.b)*.67;
   base*=vec3(.92,.958,1.04)*(.93+fleck.b*.25-chip*.24-.42*inclusion+.17*flecks);
   base*=vec3(1.)-vec3(.48,.71,.83)*residue;
   rough=.235+.28*paint.a+.14*inclusion+.17*chip-.21*residue;
   slope=slope*.24+(fleck.rg-.5)*.064;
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
 if(P.z>2.986&&P.y<1.064){
   float wear=noise(P.xy*56.)*noise(P.xy*17.);
   base*=mix(vec3(.063,.238,.286),vec3(.69,.626,.551),smoothstep(.55,.69,wear+.27*(grit.b-.51)));
   rough*=.67;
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
 if(P.y<.022 && P.z>1.88 && P.x>1.899){
   vec2 local=P.xz-vec2(2.675,2.269);
   vec2 rim=vec2(.75,.3565)-abs(local);
   float edge=min(rim.x,rim.y);
   float groove=cos(local.y*338.)*(1.-smoothstep(.0012,.012,fwidth(local.y)));
   float damp=(1.-smoothstep(.16,.55,length(local*vec2(.76,1.24))))*smoothstep(.28,.65,nap);
   base*=.75+.27*groove+.17*nap-.43*damp;
   base*=.58+.42*smoothstep(.011,.013,edge);
   slope.y+=.21*groove;
   rough=.81-.42*damp;
 }else if(P.y<.022 && abs(deskPos.x+.022)<1.026 && abs(deskPos.y-.978)<.927){
   vec2 rug=abs(deskPos-vec2(-.022,.978));
   vec2 p=rug+vec2(fibre.b-.5,nap-.5)*.008;
   vec2 coord=min(p/vec2(1.02,.92),1.)*vec2(496.,240.)+vec2(1032.,1800.);
   vec3 dye=texture(paper,coord/2048.).rgb;
   float path=exp(-square((rug.y-.61)*5.));
   float worn=.59*nap+.22*fibre.b+.23*path;
   base=mix(dye*dye,base,.16+.55*smoothstep(.57,.84,worn));
   base*=vec3(1.16,.83,.68)*(.62+.76*nap+.93*(fibre.b-.5));
   rough-=.14*path;
 }
}
`;

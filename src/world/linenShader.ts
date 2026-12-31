import { Fx } from './mesh';

// The same pressure field deforms the depth, shadow and colour passes.
// The blanket parameter is the character's weight on the mattress.
// Offsets in X are always towards the headboard. The hem stays clear of
// the clock cable and the shelf, and the cut of each panel stays fixed.
export const poseLinen = (depthOnly: boolean) => `
    if(blanket>.0001){
      if(coord.x>1.5){
        vec2 q=(P.xz-vec2(-3.495,2.067))*vec2(6.7,4.92);
        float r=dot(q,q);
        float hollow=.086*exp(-r);
        float roll=.017*exp(-.39*r);
        float weight=blanket*smoothstep(.71,.773,P.y);
        P.y+=weight*(roll-hollow);
        ${depthOnly ? '' : 'N.xz-=weight*N.y*2.*(hollow-.39*roll)*q*vec2(6.7,4.92);'}
      }else{
        // Part of the facing rises over the shoulder, then settles.
        // Leave the far edge and the foot tucked into the mattress.
        vec2 torso=(P.xz-vec2(-2.87,2.036))*vec2(1.71,3.8);
        vec2 leg=(P.xz-vec2(-2.047,2.112))*vec2(3.14,4.17);
        float breathe=(1.-calm)*.0042*sin(time*1.53);
        float chest=(.143+breathe)*exp(-dot(torso,torso));
        float knee=.128*exp(-dot(leg,leg));
        float draw=(1.-smoothstep(-3.17,-2.49,P.x))*smoothstep(.083,.43,coord.x);
        float lift=blanket*(1.-smoothstep(.76,1.,coord.y));
        P.x-=.024*draw*lift;
        P.y+=lift*(chest+knee+.029*(1.-smoothstep(.0,.15,coord.x)));
        ${depthOnly ? '' : 'N.xz+=2.*lift*N.y*(torso*chest*vec2(1.71,3.8)+leg*knee*vec2(3.14,4.17));'}
      }
    }`;

// A ticking stripe and two lines of lockstitch pick out the pillow flap.
// The wool has its own wider ochre borders, woven into a turned facing.
export const linenFinish = `
   bool pillow=uv.x>1.5;
   vec2 width=max(vec2(.0001),fwidth(uv));
   float along=pillow?uv.x-2.:uv.y;
   float aa=pillow?width.x:width.y;
   float edge=pillow?along-.102:along<-.4?along+.505:1.-along;
   float thread=pillow?uv.y*410.:uv.x*1256.;
   float stitch=lineCover(edge-.006,.0011,aa)*smoothstep(-.4,.16,cos(thread))*
     (1.-smoothstep(.9,3.12,fwidth(thread)));
   if(pillow){
     float crease=lineCover(edge,.004,aa);
     float selvedge=lineCover(abs(edge+.029)-.007,.0019,aa);
     float stripe=cos(276.*along)*(1.-smoothstep(.002,.012,aa));
     albedo*=vec3(1.+.054*stripe-.39*crease)-vec3(.69,.78,.7)*selvedge;
     albedo*=.62+.38*smoothstep(.607,.696,P.y);
     slope.x+=.09*crease*sign(edge);
   }else{
     // Four alternating wool colours run through the whole blanket. The
     // twill angle reverses at the fold where the underside faces out.
     vec2 plaid=vec2(uv.x*8.46,along*8.27);
     vec2 check=abs(fract(plaid)-.5);
     vec2 fw=max(vec2(.003),fwidth(plaid));
     vec2 bars=smoothstep(.246-fw,.288+fw,check);
     vec2 ply=1.-smoothstep(.007-fw,.01+fw,abs(check-.184));
     float wovenBand=.5*(bars.x+bars.y);
     float twill=cos((plaid.x+sign(along)*plaid.y)*214.)*(1.-smoothstep(.003,.018,max(fw.x,fw.y)));
     albedo*=vec3(1.13,1.08,1.051)-vec3(.317,.286,.292)*wovenBand+.112*twill;
     albedo+=vec3(.071,.041,.016)*(ply.x+ply.y);
     slope+=vec2(.09,-.09)*twill;
     float stripe=lineCover(abs(along-.262)-.014,.008,aa)
                 +lineCover(along-.931,.016,aa)+lineCover(along-.901,.0032,aa)
                 +lineCover(along+.486,.0034,aa);
     float cord=lineCover(edge-.007,.003,aa);
     albedo+=vec3(.41,.241,.077)*stripe*(.62+.67*sampleMap.b);
     albedo*=1.-.39*cord;
     // Reverse the diagonal every 16 mm. Feather each yarn once the
     // pixel footprint spans its pitch, before it aliases into bands.
     float yarn=1279.*uv.x+abs(fract(along*106.)-.5)*17.;
     float seen=1.-smoothstep(.71,3.14,max(1279.*width.x,1802.*width.y));
     float nap=cos(yarn)*seen;
     albedo*=1.+.247*nap;
     slope.x+=.182*sin(yarn)*seen;
     if(uv.x<.19 && abs(along-.491)<.07){
       // A small darn through a torn check. The new weft crosses the
       // old one diagonally and ends in alternating lock stitches.
       vec2 q=mat2(.921,.389,-.389,.921)*(uv-vec2(.127,.491))*1.725;
       vec2 a=max(vec2(.0001),fwidth(q));
       vec2 border=vec2(.027,.047)-abs(q)+vec2(.006*(sampleMap.b-.5));
       float repair=smoothstep(-a.x,a.x,border.x)*smoothstep(-a.y,a.y,border.y);
       float yarn=cos(q.y*1440.)*(1.-smoothstep(.0008,.0023,a.y));
       float crossThread=smoothstep(.15,.26,cos(q.y*671.+.76*sign(q.x)))*
         (1.-smoothstep(.0012,.0047,a.y));
       float tie=lineCover(border.x,.004,a.x)*crossThread*(1.-smoothstep(.045,.047,abs(q.y)));
       albedo=mix(albedo,albedo*vec3(.86,1.31,1.67)+vec3(.067,.041,.016)*(.54+.54*yarn),repair);
       albedo+=vec3(.27,.141,.04)*tie;
       slope.y+=.16*repair*yarn;
     }
   }
   albedo+=vec3(.203,.141,.064)*stitch;
   rough=mix(rough,.88,.61);`;

// The grazing response of fibres is broadest across the warp. Evaluate
// a Charlie distribution with inverse roughness two and the Neubelt
// visibility term for the hanging lamp, using its measured shadow.
export const fibreLight = `
   if((fx==${Fx.Blanket}||fx==${Fx.Coat}) && nlBed>0.){
     vec3 toBulb=bedside*inversesqrt(max(.0001,bed2));
     float nl=sat(dot(n,toBulb));
     vec3 bisector=toBulb+v;
     bisector*=inversesqrt(max(.0001,dot(bisector,bisector)));
     vec3 warp=fx==${Fx.Blanket}?vec3(1.,0.,0.):vec3(0.,1.,0.);
     warp-=n*dot(warp,n);
     warp*=inversesqrt(max(.04,dot(warp,warp)));
     float velvet=.159155*(1.-square(dot(n,bisector)))*nl/max(.025,nl+nv-nl*nv);
     float brushed=1.28-.78*square(dot(warp,bisector));
     vec3 thread=sqrt(max(vec3(.003),albedo));
     result+=bulb*lanternVis*(.187+thread*.94)*velvet*brushed*smoothstep(.22,.82,rough);
   }`;

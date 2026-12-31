// Whisker, rhinarium and alar sleeve share the same small material group.
// Their charts are independent. The mouth of the nostril has one join at
// t = 1 with the leather, with the deepest part of the opening at t = 0.
export const faceCoat = `
   flow=uv;
   comb=catForward(vec3(sign(rest.x),.11,.1));
   density=.0;
   if(C.g>.91)return C;
   float x=abs(rest.x);
   float lift=smoothstep(.023,.037,-rest.y);
   float groove=(1.-smoothstep(.00016,.00093,x))*lift;
   float wing=smoothstep(.0056,.0105,x);
   float depth=C.g<.46?1.-smoothstep(.285,.652,uv.y):.0;
   float lip=1.-smoothstep(.0008,.0032,abs(-rest.y-.0265));
   vec3 tint=mix(vec3(.788,.406,.329),vec3(.901,.558,.445),.74*lip);
   float fur=smoothstep(.04,.998,sat((rest.y+.0256)*488.))*(1.-wing);
   vec2 atlas=(vec2(361.,365.)+rest.xy*vec2(4496.,-4661.))/vec2(1408.,704.);
   tint=mix(tint,texture(tabby,atlas,-.27).rgb,.83*fur+.22*wing);
   // The lower alar margin curves under the wing and loses light
   // where it meets the pale, short fur on the pad.
   float returnEdge=1.-smoothstep(.064,.069,rest.z);
   float fold=(1.-smoothstep(.0012,.0041,abs(rest.y+.0313)))*returnEdge;
   tint*=1.-.159*wing-.31*groove-.103*lift-.211*fold;
   return mix(tint,vec3(.123,.038,.029),depth);
`;

export const faceLight = (reflection: boolean) => `
      if(C.g>.91){
        float shaft=smoothstep(.016,.195,uv.y)*(1.-.87*smoothstep(.53,.989,uv.y));
        float pigment=.43+.57*C.b;
        float dark=(1.-smoothstep(.19,.43,C.b))*(1.-.59*uv.y);
        vec3 ivory=mix(vec3(.839,.779,.669),vec3(.46,.29,.198),dark);
        l=ivory*(.29*ambient+.38*direct+.26*sky+.117*roomLight)*(.43+.58*shaft)*pigment;
        l+=vec3(.17,.124,.091)*glint(key,reflect(-v,n),.45)*roomLight*shaft;
      }else{
        float wet=C.g<.46?smoothstep(.375,.611,uv.y):1.;
        float relief=1.;
        ${reflection ? '' : `
        // Uneven, contiguous lobules rather than hair grain. A nearest
        // and second-nearest site give both the gently rounded surface
        // and the thin, darker channels separating adjacent lobules.
        vec2 st=(rest.xy+rest.z*vec2(.127,-.381))*2076.;
        st=mat2(.724,.689,-.689,.724)*st;
        float pixel=max(length(dFdx(st)),length(dFdy(st)));
        float detail=1.-smoothstep(.31,.971,pixel);
        if(detail>.0){
           // Successive folds turn gently across the ridge. Keep the
           // warping in bind space to avoid swimming while the cat nods.
           st+=.299*vec2(noise(st*.613),noise(st.yx*.419));
           vec2 cell=floor(st),f=fract(st);
           vec2 slope=vec2(0.);
           float distance1=3.,distance2=3.,seed=.0;
           for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
             vec2 o=vec2(float(x),float(y));
             vec2 jitter=vec2(hash(cell+o),hash(cell+o+4.29));
             vec2 delta=f-o-.083-.834*jitter;
             float d=dot(delta,delta);
             if(d<distance1){
               distance2=distance1;
               distance1=d;
               slope=delta;
               seed=jitter.y;
             }else distance2=min(d,distance2);
           }
           float edge=1.-smoothstep(.006,.168+.31*pixel,distance2-distance1);
           // A few adjacent groups carry more pigment, especially
           // where the leather turns down towards the alar slit.
           float faint=smoothstep(.76,.922,noise(st*.461));
           float freckles=smoothstep(.914,.989,noise(st*.347+24.31));
           relief+=detail*(.227*(seed-.5)-.244*edge-.199*faint-.469*freckles);
           n=normalize(n+catForward(vec3(slope,.0))*(.44+.48*edge)*detail);
        }
        `}
        l*=relief;
        vec3 r=reflect(-v,n);
        float edgeLight=glint(rail,r,.29)*sky;
        float rose=glint(key,r,.37);
        float beads=glint(key,r,.129);
        float film=(1.-smoothstep(.0044,.009,abs(rest.y+.027)))*wet;
        vec3 reflected=vec3(.203,.142,.118)*rose+.32*beads*vec3(.977,.816,.742);
        reflected*=roomLight*opalVis;
        reflected+=vec3(.119,.169,.207)*edgeLight;
        reflected+=windowTint.rgb*.103*smoothstep(.1,.77,r.y)*(.24+.76*film)*(1.-.82*slats);
        l+=reflected*wet*(.47+.8*film);
        l+=vec3(.021,.008,.006)*wet*roomLight*sat(.28-dot(n,key));
      }
`;

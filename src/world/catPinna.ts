// Separate the dense exterior hair from sparse furnishing on the inner
// cartilage. The dark fold and the two rims follow the sculpt's chart.
export const pinnaCoat = `
   float w=sign(rest.x)*sin(6.283185*(uv.x-.5));
   flow=vec2((h-.19*w)*.77,w*.704+.26*h);
   comb=catForward(vec3(.38*sign(rest.x),1.,-.32));
   if(C.g<.92){
     density=.0;
     return mix(vec3(.541,.367,.283),vec3(.913,.821,.734),(.44+.56*C.b)*smoothstep(.0,.55,h));
   }
   float face=1.-smoothstep(.091,.202,side);
   float hollow=length(vec2((h-.487+.096*w)*7.03,(w-.16)*1.98));
   float tragus=abs(h-.351-.071*w);
   float wall=abs(w+.58-.31*h);
   float hairs=(1.-smoothstep(.047,.26,wall))*(1.-smoothstep(.45,.87,h));
   float crest=(1.-smoothstep(.016,.099,tragus))*(1.-smoothstep(.18,.92,abs(w-.26)));
   float x=151.+162.*h+w*(104.-87.*h);
   float y=294.-266.*h+(49.*w+12.)*(1.-h);
   vec3 plate=texture(tabby,vec2(354.+sign(rest.x)*x,y)/vec2(1408.,704.),-.4).rgb;
   vec3 tissue=mix(vec3(.187,.072,.062),vec3(.801,.493,.425),smoothstep(.24,1.93,hollow));
   vec3 lining=mix(tissue,plate,.33);
   lining=mix(lining,milk,.31*max(crest,hairs));
   vec3 outerFur=mix(ginger,vec3(.762,.445,.296),.51);
   float ridge=1.-smoothstep(.031,.153,abs(abs(w)-.874));
   outerFur=mix(outerFur,milk,.16*ridge);
   float pocket=abs(h-.411+.097*(w-.94));
   float notch=(1.-smoothstep(.01,.048,pocket))*smoothstep(.73,.942,w);
   outerFur*=1.-.39*notch;
   lining*=1.-.57*notch;
   density=.86-.34*face;
   float join=1.-smoothstep(.061,.08,length(rest+vec3(0.,.019,.011)));
   vec2 temple=vec2(361.,365.)+rest.xy*vec2(4496.,-4661.);
   vec3 tint=mix(ginger,texture(tabby,temple/vec2(1408.,704.),-.32).rgb,.66);
   return mix(mix(outerFur,lining,face),tint,join);
`;

export const pinnaLight = (reflection: boolean) => `
        if(C.g<.92){
          // Angle-independent forward scatter on the fine, pale hairs.
          l=mix(l,vec3(.567,.431,.355)*(.23*sky+.298*roomLight+.211*direct),
            (.69+.31*uv.y)*(.73+.27*C.b));
        }else{
          float side=abs(uv.x-.5);
          float w=sign(rest.x)*sin(6.283185*(uv.x-.5));
          float h=uv.y;
          float canal=length(vec2((h-.488+.096*w)*7.1,(w-.15)*1.89));
          float folded=(1.-smoothstep(.22,1.97,canal))*(1.-smoothstep(.13,.236,side));
          float helix=1.-smoothstep(.036,.168,abs(abs(w)-.859));
          float thin=smoothstep(.024,.081,rest.y)*(1.-.41*helix);
          float through=sat(-dot(n,rail))*(.21*sky+.68*open);
          float back=sat(-dot(n,key))*roomLight;
          float source=back+.71*through;
          vec3 transmit=vec3(.381,.081,.052)*thin*source;
          ${reflection ? '' : `
          // Shallow branching vessels show through only under transmitted
          // light. Filter them out as the ear shrinks in screen space.
          float path=w-.141-.29*(h-.52)+.052*sin(16.*h+rest.x*171.);
          float stem=abs(path);
          float branch=abs(path+.95*(h-.66)+.023*sin(32.*h));
          float gate=smoothstep(.49,.62,h)*(1.-smoothstep(.82,.96,h));
          float px=clamp(fwidth(path),.001,.13);
          float veins=1.-smoothstep(.002,.009+px,min(stem,branch));
          veins*=gate*.009/(.009+px);
          transmit*=1.-.56*veins;
          `}
          float tissue=1.-smoothstep(.095,.259,side);
          float border=smoothstep(.62,.94,abs(w));
          float exposed=smoothstep(.027,.051,rest.y);
          l*=1.-(.249*tissue+.22*border+.21*rim)*exposed;
          l=(l+transmit)*(1.-.55*folded);
        }
`;

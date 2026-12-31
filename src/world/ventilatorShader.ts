import { Fx, M } from './mesh';
import { fanAngle } from './space';
import { airPeriod, bladeCount, fanRPM, jetRadius, shaftExposure, spread } from './ventilator';

const axis = `vec3(${-Math.sin(fanAngle)},0.,${Math.cos(fanAngle)})`;
const radiansPerBlade = 2 * Math.PI / bladeCount;

const localDraft = `
      vec3 shaft=${axis};
      vec3 offset=mug+vec3(0.,.117,0.)-rotor;
      float axial=dot(offset,shaft);
      float radius=${jetRadius}+${spread}*max(0.,axial);
      vec3 across=offset-axial*shaft;
      float wind=ventilator.y*smoothstep(.0,.084,axial)*${jetRadius}/radius*
        exp(-.78*dot(across,across)/(radius*radius));
`;

// Evaluate the wind at the surface and rotate it back to cup coordinates.
// The free islands advect downwind. Bubbles touching the glaze stay pinned.
export const coffeeDraft = `
   {
     ${localDraft}
     float c=cos(turn),s=sin(turn);
     vec2 push=mat2(c,-s,s,c)*shaft.xz;
     float gust=1.+.096*(1.-calm)*sin(2.31*time+3.13*uv.x);
     filmUV-=push*(gust*.33*sqrt(wind)*(1.-smoothstep(.42,.968,rim)));
   }
`;

// Keep the cached shadow maps independent of the rotor and ribbon. The
// two-sided cloth bends around a single fixed knot on the guard. Integrate
// the angle of the fabric along its length so the hem cannot stretch.
export const ventilatorPose = `
  }else if(fx==${Fx.FanSwitch}){
    P.y-=.009*ventilator.z;
  }else if(fx==${Fx.Fan}||fx==${Fx.FanRibbon}){
    if(pass==2||pass==3||pass>=6){gl_Position=vec4(0.,0.,2.,1.);return;}
    vec3 shaft=${axis};
    if(fx==${Fx.Fan}){
      vec3 radial=P-rotor;
      bool sweep=mat==${M.Halo};
      float spin=ventilator.y*(1.-calm);
      if(sweep!=(spin>.023)){gl_Position=vec4(0.,0.,2.,1.);return;}
      if(sweep){
        // As the rotor coasts, restore the actual pitch of the vanes.
        // At speed their apparent depth tends towards the averaged plane.
        vec3 spoke=radial-shaft*dot(shaft,radial);
        float radius=length(spoke);
        spoke/=radius;
        float w=sin(coord.x*${radiansPerBlade});
        float phase=fract(coord.y-ventilator.x/${radiansPerBlade}+.5)-.5;
        float k=clamp(sin(phase*${radiansPerBlade})/max(.001,w),-1.,1.);
        P+=shaft*(k*.36-k*k*.13+.043)*radius*w*(1.-smoothstep(.17,.61,spin));
        // Rotate back to the vane's centre line and differentiate its
        // sweep and rolled lip. Collapse to the mean pitch at speed.
        k*=1.-smoothstep(.09,.48,spin);
        float side=k*w;
        vec3 rib=spoke*sqrt(1.-side*side)-side*cross(shaft,spoke);
        float pitch=.36-.26*k;
        float centre=radius*sqrt(1.-w*w);
        float rake=.48*centre*pitch/(.136-.48*side*radius);
        N=normalize(shaft-pitch*cross(shaft,rib)+rake*rib);
      }else{
        float t=ventilator.x*(1.-calm);
        float c=cos(t),s=sin(t);
        P=rotor+c*radial+s*cross(shaft,radial)+(1.-c)*shaft*dot(shaft,radial);
        N=c*N+s*cross(shaft,N)+(1.-c)*shaft*dot(shaft,N);
      }
    }else{
      vec3 up=vec3(0.,1.,0.),side=cross(up,shaft);
      float span=coord.x,tipWeight=span*6.02;
      float drive=ventilator.y;
      float flutter=drive*(1.-calm);
      float load=atan(4.1*drive*drive);
      float wave=time*14.76+.74*sin(time*4.82);
      vec3 pivot=P+up*span-side*coord.y;
      vec3 tangent=vec3(0.),face=shaft;
      vec3 width=side;
      for(int i=0;i<5;i++){
        float u=tipWeight*(float(i)+.5)*.2;
        float a=load*(1.-.081*u)+flutter*(.28*sin(6.7*u-wave)+.17*sin(10.21*u+time*8.15))*(u+.42);
        float sideSlip=drive*(.128+flutter*(.153*sin(4.84*u-wave*.39)+.081*cos(11.25*u-wave)));
        vec3 heading=shaft*cos(sideSlip)+side*sin(sideSlip);
        width=side*cos(sideSlip)-shaft*sin(sideSlip);
        tangent+=heading*sin(a)-up*cos(a);
        face=heading*cos(a)+up*sin(a);
      }
      float twist=tipWeight*(.37+.88*flutter*sin(6.11*tipWeight-wave*.69));
      P=pivot+tangent*(span*.2)+coord.y*(width*cos(twist)+face*sin(twist));
      N=face*cos(twist)-width*sin(twist);
    }
  }else if(fx==${Fx.FanPrint}){
    // Rotate around the two actual brass fasteners at the edge of the jet.
    float upper=step(1.25,P.y);
    vec3 pin=vec3(-.8,1.221+.234*upper,-2.703);
    float wave=time*(6.71-2.7*upper)+.68*sin(time*2.08);
    float draw=ventilator.y*ventilator.y*(1.-calm)*(1.-.58*upper);
    float a=draw*(.032+.021*sin(wave)+.011*sin(time*8.9+upper));
    float yaw=draw*(.061+.039*cos(wave*.58));
    mat2 swing=mat2(cos(a),-sin(a),sin(a),cos(a));
    mat2 torsion=mat2(cos(yaw),sin(yaw),-sin(yaw),cos(yaw));
    P-=pin;
    float hanging=max(0.,-P.y);
    float bend=.087+draw*(.194+.143*sin(wave-.94));
    P.z+=bend*hanging*hanging;
    N=normalize(N+vec3(0.,2.*bend*hanging,0.));
    P.xy=swing*P.xy;
    P.xz=torsion*P.xz;
    P+=pin;
    N.xz=torsion*N.xz;
`;

// Integrate a periodic box over the shutter. A stationary sample between
// the guard wires sees only the fraction of time the brass is actually
// present. No temporal history, screen offset or blur on the wire itself.
export const brassExposure = `
 if(fx==${Fx.Fan}){
   float span=ventilator.y*${fanRPM * bladeCount / 60 * shaftExposure};
   span=max(span,1.08*fwidth(uv.y));
   float phase=uv.y-ventilator.x/${radiansPerBlade};
   vec2 ends=phase+uv.x+span*vec2(-.5,.5);
   float chord=uv.x*2.;
   vec2 area=floor(ends)*chord+min(fract(ends),vec2(chord));
   float occupancy=clamp((area.y-area.x)/max(.001,span),0.,1.);
   vec3 viewDir=normalize(eye-P);
   vec3 spec=reflect(-viewDir,normalize(N));
   float sky=windowTint.a*(1.-.81*slats)+storm.x+.4*storm.y;
   vec3 env=roomRadiance(P,spec,.52+.05*ventilator.y);
   env=env*1.13+mix(vec3(.051,.063,.078)*sky,vec3(.141,.081,.043)*roomLight,
     smoothstep(-.16,.22,spec.y));
   vec3 bronze=C*C*(vec3(.015,.021,.037)*sky+vec3(.042,.018,.009)*roomLight);
   bronze+=env*(.422*C*C+.003);
   bronze*=.85+.15*smoothstep(.03,.095,length(P-rotor));
   frag=vec4(curve(bronze),occupancy);return;
 }
`;

// Rise vertically, then mix into the passing air. Orient each footprint
// along the projected tangent. The cloud keeps its volume looking straight
// down the plume, where a flat steam ribbon folds into a line.
export const steamBend = `
      if(heat<.001||tip>.52){gl_Position=vec4(0.,0.,2.,1.);return;}
      ${localDraft}
      float t=time*(1.-calm),side=sign(position.z);
      float h=fract(abs(position.z)+t*(.736+.057*side));
      float force=wind/(wind+.26);
      float surface=.0165+.022*fillCup;
      float exposed=max(0.,h-(.111-surface)/.24);
      float lift=exposed*sqrt(exposed);
      float pulse=h*9.41-t*3.42+side;
      float eddy=.086*sin(pulse);
      vec3 pull=shaft*.428+vec3(-shaft.z,0.,shaft.x)*eddy;
      pull.y=-.095;
      vec2 curl=vec2(sin(pulse+1.66),cos(pulse*.7))*(.006+.024*exposed);
      P=vec3(0.,surface*cp+.24*h,0.)+pull*lift*force;
      P.xz+=curl+rotate*vec2(side*.011+lag.y*exposed,surface*sp+.005*side);
      vec3 path=vec3(0.,.24,0.)+pull*(1.5*sqrt(exposed)*force);
      vec2 tangent=vec2(dot(rightV,path),dot(upV,path));
      float projected=length(tangent);
      tangent=projected>.001?tangent/projected:vec2(0.,1.);
      vec2 width=vec2(tangent.y,-tangent.x);
      float puff=(.011+.018*h)*(1.+.147*sin(pulse*1.6));
      vec2 local=2.*coord-1.;
      vec2 footprint=width*puff*local.x+tangent*(puff+.078*projected)*local.y;
      P+=rightV*footprint.x+upV*footprint.y;
      // The soft particles use no geometric normal. Pass age, density
      // and phase to the translucent pass in its existing interpolator.
      N=vec3(h,(.86+.44*sin(1.47*pulse))*smoothstep(.03,.16,h)*pow(1.-h,1.56),pulse);
`;

export const steamScatter = `
   vec2 st=uv*2.-1.;
   float r2=dot(st,st);
   if(r2>=1.){frag=vec4(0.);return;}
   // A continuous field of fine, rising eddies crosses adjacent parcels.
   float t=time*(1.-calm);
   vec2 flow=vec2(dot(P-mug,rightV),dot(P-mug,upV));
   float swirl=noise(flow*vec2(57.,32.)+vec2(.08,-2.9)*t);
   float filament=noise(flow*vec2(166.,63.)+vec2(1.63,.32)*swirl+vec2(.36,-3.14)*t);
   float trail=smoothstep(.15,.83,filament*.6+swirl*.4);
   float density=exp(-3.84*r2)*(1.-smoothstep(.54,1.,r2))*(.15+1.93*trail*trail);
   float clear=smoothstep(.08,.26,length(eye-P))*(1.-smoothstep(.16,.52,tip));
   vec3 tint=mix(vec3(.4,.558,.686)*windowTint.a,vec3(.98,.84,.661),sat(roomLight+switched*power.w));
   if(projector.x>.001)tint+=.39*sqrt(projectorAir(P,2.4));
   frag=vec4(tint,heat*N.y*density*clear*.159);return;
`;

export const dustPose = `
   vec2 local=coord*.5;
   P.xy-=local;
   uv=.5+.5*sign(coord);
   float phase=P.z*77.2;
   float t=time*(1.-calm)*(.43+.28*fract(phase));
   vec3 drift=vec3(sin(phase+t),cos(phase*1.53+t*.77),sin(phase*3.1-t*.54));
   if(fx==${Fx.FanDust}){
     if(P.y<0.){
       // Integrating v(s) = v0 / (1 + k*s) gives a continuous path
       // from the grille into the room, even while the motor coasts.
       float age=fract(P.x+ventilator.w*(1.-calm)/${airPeriod.toFixed(1)});
       float axial=.111+(sqrt(1.+35.*age)-1.)*.977;
       float spin=P.z*6.283185+2.91*(1.-exp(-axial*1.41));
       vec3 shaft=${axis};
       vec3 side=vec3(shaft.z,0.,-shaft.x);
       float r=(${jetRadius}+axial*${spread})*(-P.y);
       P=rotor+axial*shaft+r*(side*cos(spin)+vec3(0.,sin(spin),0.));
       local*=smoothstep(.0,.036,age)*(1.-smoothstep(.76,1.,age));
     }else if(projector.x<.001){
       gl_Position=vec4(0.,0.,2.,1.);return;
     }
   }
   float lift=taskLight.a*(1.-smoothstep(.18,.83,length(lamp-P)));
   P+=(drift*vec3(.039,.035+.034*lift,.047)+.013*sin(t*2.07+phase))*(1.-calm);
   P+=rightV*local.x+upV*local.y;
`;

export const dustScatter = `
   if(projector.x>.001){
     // Preserve the chroma and the moving shadows of the projected image.
     vec3 incident=projectorAir(P,2.);
     vec3 outDir=normalize(eye-P);
     float forward=max(0.,dot(projectionAxis,outDir));
     light+=sqrt(incident)*(.89+1.41*forward*forward);
   }
`;

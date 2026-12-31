import { orbitRadius, orbitX, orbitZ } from './catMotion';

// Dimensions in mm. Both canthi stay put. Pull the extra samples towards
// the two corners where the margin turns sharply over the globe.
export const skew = .27;
export const upperLift = 7.72, lowerLift = 6.28;
export const lidClearance = .37;
export const chamberDepth = 5.94, irisRadius = 10.74;

export function eyelidSection(s: number) {
  const u = s * 2 - 1;
  const q = u * (1 + skew * (1 - u * u));
  const bow = Math.max(0, 1 - q * q);
  const x = 26.02 + 11.39 * q + .54 * bow;
  const seam = 1.64 * q - .18 - (.63 - .061 * q) * bow;
  // The rigid cap extends underneath both moving edges, even at full
  // lift. Hide its outermost row inside the wall of the socket.
  const top = seam + (upperLift - .32 * q + 1.49) * bow ** .57 + .26;
  const bottom = seam - (lowerLift + .44 * q + 1.09) * bow ** .56 - .26;
  return { q, x, seam, top, bottom };
}

// Evaluate the same two margins in the deformer and on the glass. The
// turning side opens first when a sound catches one ear. Follow a glance
// vertically, then relax the upper lid as the animal's attention settles.
export const excursion = `
        float bow=max(.0,1.-q*q);
        float relax=.108*(1.-smoothstep(.028,.183,length(catAim.zw)));
        float difference=side*(.038*(catAim.x-catAim.y)-.016);
        float liftLid=catPose.z*(.982+difference-.031*side*(1.-catPose.z));
        vec2 path=vec2(${upperLift}-.32*q,-${lowerLift}-.44*q);
        vec2 gaze=vec2(2.36,1.04)*catAim.w+.28*side*catAim.z;
        vec2 edges=pow(vec2(bow),vec2(.662,.61))*(path+gaze)*liftLid*vec2(1.-relax,1.);
`;

export const eyelidVertex = (depthOnly: boolean) => `
        float u=2.*uv.x-1.;
        float q=u*(1.+${skew}*(1.-u*u));
        bool upper=color.r>.75;
        ${excursion}
        float offset=(upper?edges.x:edges.y)*.001*(1.-uv.y);
        float z=P.z-${orbitZ/1000};
        float delta=offset*(2.*P.y+offset);
        float depth=sqrt(max(.000025,z*z-delta));
        P.y+=offset;
        float amount=smoothstep(.0012,.0081,z)*(1.-smoothstep(.056,.675,uv.y));
        P.z-=amount*delta/max(.005,z+depth);
        // The socket follows the skull. Even when a brow rolls away,
        // never let tissue pass behind the glass on the next loop.
        vec3 centre=vec3(side*${orbitX/1000},0.,${orbitZ/1000});
        vec2 radius=P.xy-centre.xy;
        float contact=${((orbitRadius+lidClearance)/1000)**2}-dot(radius,radius);
        if(contact>.0)P.z=max(P.z,centre.z+sqrt(contact));
        ${depthOnly ? '' : `
        vec3 radial=normalize(P-centre);
        float rollEdge=(upper?1.:-1.)*(.92-1.42*smoothstep(.02,.13,uv.y));
        radial.y+=rollEdge*(1.-smoothstep(.04,.19,uv.y));
        float press=liftLid*(upper?1.-relax:1.);
        N=mix(N,normalize(radial),(1.-smoothstep(.02,.43,uv.y))*(.47+.53*press));`}
`;

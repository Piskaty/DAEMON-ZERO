import { add, scale, sub, type Vec } from './space';

// Coordinates in the same frame as the planted near leg in cat.ts.
// The contact is on the dorsal surface between the two middle toes.
const elbow: Vec = [.042, .041, .049];
const wrist: Vec = [.109, .019, .064];
const glide: Vec = [.01, .019, .016];
const toe: Vec = [.16207, .02459, .07537];
const elevation = 1.012;
const azimuth = 1.39;
export const invitationFlex = -.209;

// Evaluate the small distal segment once per frame to guide the index
// finger. The rendered leg and both shadow passes use the same joints.
export function raisedToe(lift: number, bend: number): Vec {
  const [dx, dy] = sub(toe, wrist);
  const c = Math.cos(bend), s = Math.sin(bend);
  const x = c * dx - s * dy + wrist[0] - elbow[0];
  const y = s * dx + c * dy + wrist[1] - elbow[1];
  const z = toe[2] - elbow[2];
  const a = elevation * lift, b = azimuth * lift;
  const forward = Math.cos(a) * x - Math.sin(a) * y;
  return add(add(elbow, scale(glide, lift)), [
    Math.cos(b) * forward - Math.sin(b) * z,
    Math.sin(a) * x + Math.cos(a) * y,
    Math.sin(b) * forward + Math.cos(b) * z,
  ]);
}

export const invitation = raisedToe(1, invitationFlex);

// Coordinates in the planted sole, in millimetres. Four oblique digital
// pads nest around the three lobes of the metacarpal pad. Share their
// outline between the colour and the displacement of the unloaded sole.
export const sole = `
          vec2 pos=p.xz*1000.-vec2(151.,69.);
          float i=clamp(floor(pos.y*.106),-2.,1.)+.5;
          vec2 digit=vec2(pos.x+3.46*i*i+.8*i,pos.y-9.35*i);
          digit.y+=.17*digit.x*i;
          float bead=length(digit*vec2(.165,.244));
          vec2 heel=(pos+vec2(20.,1.))*vec2(.113,.079);
          float base=min(length(heel),length(vec2((heel.x+.56)*1.71,(abs(heel.y)-.59)*2.17)));
          float pad=min(bead,base);
          float exposed=1.-smoothstep(.004,.009,p.y);`;

export function reachPaw(depthOnly: boolean) {
  return `
        if(nearFoot && catReach.x>.0){
          float pivot=smoothstep(.111,.407,uv.y);
          float wristAngle=catReach.y*smoothstep(.356,.667,uv.y);
          float pitch=catReach.x*${elevation};
          float turn=catReach.x*${azimuth};
          mat2 flexJoint=mat2(cos(wristAngle),sin(wristAngle),-sin(wristAngle),cos(wristAngle));
          mat2 ascend=mat2(cos(pitch),sin(pitch),-sin(pitch),cos(pitch));
          mat2 swing=mat2(cos(turn),sin(turn),-sin(turn),cos(turn));
          vec3 joint=vec3(${elbow.join(',')});
          vec2 knuckle=vec2(${wrist.slice(0, 2).join(',')});
          vec3 limb=p;
          if(p.y<.009&&p.x>.11){
            ${sole}
            limb.y-=.0026*catReach.x*exposed*(1.-smoothstep(.16,1.08,pad));
          }
          limb.xy=knuckle+flexJoint*(limb.xy-knuckle);
          limb-=joint;
          limb.xy=ascend*limb.xy;
          limb.xz=swing*limb.xz;
          limb+=joint+catReach.x*vec3(${glide.join(',')});
          // Transfer weight out of the planted toes and spread their
          // outer edges a little against the offered finger.
          float free=smoothstep(.0,.13,catReach.x);
          float weight=pivot*free;
          float furrow=sin(6.283185*(uv.x-.5));
          limb.x-=.0038*catReach.z*toes*furrow;
          limb.y-=.0018*catReach.z*toes*smoothstep(.012,.024,p.y);
          posed=mix(posed,limb,weight);
          ${depthOnly ? '' : `
          vec3 raised=N;
          raised.xy=ascend*flexJoint*raised.xy;
          raised.xz=swing*raised.xz;
          N=normalize(mix(N,raised,weight));`}
        }`;
}

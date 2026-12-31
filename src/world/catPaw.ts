import { catBed, catHead, forelegSections, headTravel, joint } from './catRig';
import type { CatRest } from './catRest';
import { offset } from './frameUniforms';
import { add, cross, mix, range, scale, sub, unit, type Vec } from './space';

// Coordinates in the same frame as the planted near leg in cat.ts.
// The contact is on the dorsal surface between the two middle toes.
const foreleg = forelegSections[0];
const elbow = add(joint(foreleg[2]), [.002, -.002, .001]);
const wrist = add(joint(foreleg[5]), [.007, -.001, .001]);
const upper = joint(foreleg[0]), carpus = joint(foreleg[5]);
const bow = sub(add(joint(foreleg[2]), joint(foreleg[3])), scale(add(upper, carpus), .5));
const palm = joint(foreleg[8]);
const along = unit(sub(palm, elbow));
const side = unit(cross(along, [0, 1, 0]));
const dorsal = cross(side, along);
const swing: Vec = [.004, .011, .036], up: Vec = [-.171, .507, -.86];
export const washFrame = { palm, elbow, along, side, dorsal, swing, up };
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

// Same skull frame as the GPU. Use it both to place the sounds and to
// keep the washing paw on the face even as the head bends into the paw.
export function headPointInto(out: Vec, data: Float32Array, x: number, y: number, z: number) {
  const i = offset.catPose, turn = offset.catTurn, rig = offset.catRig, poise = offset.catPoise;
  const u = data[rig]! * x - data[rig + 1]! * y;
  const v = data[rig + 1]! * x + data[rig]! * y;
  const depth = data[turn + 3]! * v + data[turn + 2]! * z;
  const h = data[i + 1]!;
  const dx = data[turn]! * u - data[turn + 1]! * depth;
  const dy = data[turn + 2]! * v - data[turn + 3]! * z + .0016 * data[i]!;
  const dz = data[turn + 1]! * u + data[turn]! * depth + .037 * Math.max(0, data[turn + 1]!);
  out[0] = catBed[0] + catHead[0] + h * headTravel[0] + data[poise]! + dx;
  out[1] = catBed[1] + catHead[1] + h * headTravel[1] + data[poise + 1]! + dy;
  out[2] = catBed[2] + catHead[2] + h * headTravel[2] + data[poise + 2]! + dz;
}

export function washPawInto(data: Float32Array, rest: CatRest) {
  const reach = offset.catReach, target = offset.catOffer;
  const { cover, contact, lift, pad, wrist, draw } = rest;
  const x = -.028 - .0015 * cover + .017 * wrist + .003 * draw;
  const y = -.035 + .043 * cover - .0224 * wrist + .003 * draw;
  // Follow the prominence of the whisker pad before cresting the brow.
  const cheek = range(cover, .016, .32) * (1 - range(cover, .38, 1));
  const z = .0885 - .020 * cover - .005 * contact + .010 * cheek + .0036 * range(cover, .79, 1)
    + .0053 * wrist + .00031 * draw;
  headPointInto(pad, data, x, y, z);
  const arc = Math.sin(lift * Math.PI);
  // No hand is extended during grooming. Retain the usual meaning of
  // catOffer.xyz as the shared point for contact shading, in world space.
  data[target] = mix(catBed[0] + palm[0], pad[0], lift) - .009 * arc;
  data[target + 1] = mix(catBed[1] + palm[1], pad[1], lift) + .008 * arc;
  data[target + 2] = mix(catBed[2] + palm[2], pad[2], lift) + .039 * arc;
  data[reach] = lift;
  data[reach + 1] = range(lift, .17, .92);
  data[reach + 2] = contact;
  data[reach + 3] = 0;
}

// Coordinates in the planted sole, in millimetres. Four oblique digital
// pads nest around the three lobes of the metacarpal pad. Share their
// outline between the colour and the displacement of the unloaded sole.
export const sole = `
          vec2 pos=p.xz*1000.-vec2(151.,69.);
          float i=clamp(floor(pos.y*.106),-2.,1.)+.5;
          vec2 digit=vec2(pos.x+3.46*i*i+.8*i,pos.y-9.35*i);
          digit.y+=.16*digit.x*i+.27*sin(i*3.1);
          // A slightly inclined pear shape. The two middle digits are
          // fuller than the outer pair and their toe tips sit forward.
          float bead=length(digit*vec2(.157+.007*abs(i),.246+.012*i-.007*digit.x));
          vec2 heel=(pos+vec2(21.3,.81))*vec2(.111,.082);
          heel.x+=.057*heel.y;
          // One distal cushion and a scalloped three-lobed heel. Soften
          // the union where the lobes overlap under the same skin.
          vec2 knoll=vec2((heel.x-.177)*1.13,heel.y*(1.12+.31*heel.x));
          vec2 wing=vec2((heel.x+.359)*1.62,(abs(heel.y)-.574)*2.09);
          float cleft=length(wing);
          float bulb=length(vec2((heel.x+.537)*1.81,heel.y*2.63));
          float sideLobes=min(cleft,bulb);
          float core=length(knoll);
          float link=max(.0,.32-abs(core-sideLobes));
          float base=min(core,sideLobes)-.78125*link*link;
          float pad=min(bead,base);
          float exposed=1.-smoothstep(.004,.009,p.y);`;

// A direct crossfade between the folded and raised forearm pinches
// the elbow, particularly when the paw rolls over to wash. Interpolate
// the path of the bones instead. Keep the upper end buried in the
// shoulder, meet the carpus with its new tangent and preserve girth
// around this curve. Both gestures use the same bend, in every pass.
const bendElbow = `
          if(uv.y<.45454545){
            float t=uv.y*2.2,s=1.-t;
            vec3 root=vec3(${upper.join(',')});
            vec3 bow=vec3(${bow.join(',')});
            vec3 carpus=vec3(${carpus.join(',')});
            vec3 axis=s*s*root+2.*s*t*bow+t*t*carpus;
            vec3 arm=carpus-bow;
            vec3 endPoint=target+orient*(carpus-p);
            vec3 shift=t*t*(3.-2.*t)*(endPoint-carpus)
              -2.*t*t*s*(orient*arm-arm)
              +3.*t*s*s*catReach.x*vec3(.014,-.02,-.009);
            vec3 radius=p-axis;
            vec3 bent=mix(radius,orient*radius,pivot);
            bent*=sqrt(max(1e-8,dot(radius,radius))/max(1e-8,dot(bent,bent)));
            target=axis+shift+bent+(posed-p)*(1.-pivot);
          }
          posed=mix(posed,target,free);
`;

export function reachPaw(depthOnly: boolean) {
  return `
        if(nearFoot && catReach.x>.0 && catPoise.w>.0){
          // Rotate the forearm about its long axis so that the soft
          // back of the paw, not its claws or pads, rubs the closed lid.
          vec3 joint=vec3(${elbow.join(',')})+catReach.x*vec3(${swing.join(',')});
          vec3 goal=catOffer.xyz-vec3(${catBed.join(',')});
          vec3 reach=normalize(goal-joint);
          vec3 up=mix(vec3(0.,1.,0.),vec3(${up.join(',')}),catReach.y);
          vec3 across=normalize(cross(reach,up));
          mat3 from=mat3(vec3(${along.join(',')}),vec3(${dorsal.join(',')}),vec3(${side.join(',')}));
          mat3 orient=mat3(reach,cross(across,reach),across)*transpose(from);
          vec3 limb=p-vec3(${palm.join(',')});
          if(p.y<.009&&p.x>.11){
            ${sole}
            float loft=color.g<.89?.00128*color.b:.0;
            float relief=mix(.0021,.00277,smoothstep(.72,1.28,base));
            limb.y-=catReach.x*exposed*(loft+relief*(1.-smoothstep(.095,1.089,pad)));
          }
          limb.y-=.0017*catReach.z*smoothstep(.002,.016,limb.y);
          float pivot=smoothstep(.062,.445,uv.y);
          float free=smoothstep(.0,.109,catReach.x);
          vec3 target=goal+orient*limb;
          ${bendElbow}
          ${depthOnly ? '' : 'N=normalize(mix(N,orient*N,pivot*free));'}
        }else if(nearFoot && catReach.x>.0){
          float pivot=smoothstep(.062,.445,uv.y);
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
            float loft=color.g<.89?.00128*color.b:.0;
            float relief=mix(.0021,.00277,smoothstep(.72,1.28,base));
            limb.y-=catReach.x*exposed*(loft+relief*(1.-smoothstep(.095,1.089,pad)));
          }
          limb.xy=knuckle+flexJoint*(limb.xy-knuckle);
          limb-=joint;
          limb.xy=ascend*limb.xy;
          limb.xz=swing*limb.xz;
          limb+=joint+catReach.x*vec3(${glide.join(',')});
          // Transfer weight out of the planted toes and spread their
          // outer edges a little against the offered finger.
          float free=smoothstep(.0,.13,catReach.x);
          float furrow=sin(6.283185*(uv.x-.5));
          limb.x-=.0038*catReach.z*toes*furrow;
          limb.y-=.0018*catReach.z*toes*smoothstep(.012,.024,p.y);
          mat3 orient=mat3(swing[0].x,0.,swing[0].y,0.,1.,0.,swing[1].x,0.,swing[1].y)*mat3(ascend*flexJoint);
          vec3 target=limb;
          ${bendElbow}
          ${depthOnly ? '' : 'N=normalize(mix(N,orient*N,pivot*free));'}
        }`;
}

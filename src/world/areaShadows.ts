import { floor, splash, wall, worktop, type Receiver } from './emitters';
import { Tile } from './mesh';

function sample(p: Receiver, tile: Tile, mask: string) {
  const pos = 'P.' + 'xyz'[p.u] + 'xyz'[p.v];
  const st = '(' + pos + '-vec2(' + p.x + ',' + p.y + '))*vec2(' + (1 / p.width) + ',' + (1 / p.height) + ')';
  return 'textureLod(materials,vec3(clamp(' + st + ',.003,.997),' + tile + '.),0.).' + mask;
}

export const galleyShadow = `
// Fraction of a line light hidden by the silhouette of a moving vessel.
// Find the light's image on a section through its body, then intersect
// that interval with the chord of the circular section. Near a foot the
// projection narrows down to a contact shadow.
float vesselShade(vec3 center,float radius,vec3 d){
  if(center.y<P.y || center.y>P.y+d.y+.046)return 0.;
  float t=clamp((center.y-P.y)/max(.01,d.y),.004,.995);
  vec2 q=center.xz-P.xz-d.xz*t;
  float soft=.003+t*.016;
  if(abs(q.x)>=radius+soft)return 0.;
  float chord=sqrt(max(.0,radius*radius-q.x*q.x));
  float width=.29*t;
  float spread=max(.001,soft);
  float core=max(spread,chord);
  float covered=max(.0,min(q.y+core,width)-max(q.y-core,-width));
  return smoothstep(.0,spread*2.,radius+spread-abs(q.x))*sat(covered/(2.*width));
}
float hotplateShadow(vec3 d){
  float occ=vesselShade(mug+vec3(0.,.068,0.),.054,d);
  if(carafe>.001){
    mat2 hinge=mat2(coffee.x,coffee.y,-coffee.y,coffee.x);
    vec3 center=vec3(-3.551,1.18,.99)+potTravel.xyz;
    center.yz+=hinge*vec2(-.107,-.124);
    occ=max(occ,vesselShade(center,.124,d));
    // The wrist and hand share the handle's translation. The depth
    // tiles still supply the moving fine detail on non-planar surfaces.
    vec3 palm=center+vec3(.056,hinge*vec2(.026,-.175));
    occ=max(occ,.76*vesselShade(palm,.064,d)*potTravel.w);
  }
  return 1.-.91*occ;
}
`;

export const shadowMap = {
  splash: sample(splash, Tile.Galley, 'rg'),
  worktop: sample(worktop, Tile.Galley, 'ba'),
  wall: sample(wall, Tile.Lantern, 'r'),
  floor: sample(floor, Tile.Lantern, 'g'),
};

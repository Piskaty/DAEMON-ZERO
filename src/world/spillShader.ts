import { Fx, M, type Mesh } from './mesh';
import { momentum, rise } from './spill';
import type { Vec } from './space';

// Each satellite has one launch, one secondary hop and a matching
// footprint. The ID is common to its moving bead and its landed mesh.
export function spillMesh(b: Mesh) {
  b.at([0, 0, 0]);
  const joint = b.joint;
  // The lifting sheet pinches off from the rim before separating into
  // beads. Keep these stations outside the moving beads' unit radius.
  b.joint = 0;
  b.lathe([0, 2, 0], [0, 3, 0], [[0, .74], [.076, .873], [.181, .82], [.328, .59],
    [.591, .483], [.739, .653], [.9, .71], [1, .53]], 0x6a3719, M.Water, 7, Fx.Splash);
  for (let id = 0; id <= 11; id++) {
    b.joint = id;
    b.lathe([0, -1, 0], [0, 1, 0], [[0, 0], [.09, .593], [.3, .917], [.59, .984],
      [.87, .673], [1, 0]], 0x5b2813, M.Water, id ? 7 : 10, Fx.Splash);
    const n = id ? 7 : 36;
    let prev: Vec[] | undefined;
    let priorRadius = 0;
    // The thin meniscus catches the light at the uneven edge. Disturb
    // its silhouette in the mesh, so even a grazing view reads cleanly.
    for (const radius of id ? [.001, .79, 1] : [.001, .56, .917, 1]) {
      const ring: Vec[] = [];
      for (let j = 0; j < n; j++) {
        const a = j * Math.PI * 2 / n;
        const size = radius * (1 + .132 * Math.sin(a * 3 + id) + .094 * Math.cos(a * 5 + .81)
          + .063 * Math.sin(a * 9.0 - id * .8) + .054 * Math.cos(a * 14 + 2.15));
        ring.push([size * Math.sin(a), radius === 1 ? 0 : .0012, size * Math.cos(a)]);
      }
      if (prev) for (let j = 0; j < n; j++) {
        const k = (j + 1) % n;
        b.quad(prev[j]!, ring[j]!, ring[k]!, prev[k]!, 0x622810, M.Water, Fx.Spill,
          [0, priorRadius, 0, radius, 0, radius, 0, priorRadius]);
      }
      prev = ring;
      priorRadius = radius;
    }
  }
  b.joint = joint;
}

export const spillVertex = `
if(fx==${Fx.Spill}||fx==${Fx.Splash}){
  float ml=spillEnd.w;
  float age=spillStart.w;
  if(pass!=0||ml<=0.||age>=256.||(fx==${Fx.Splash}&&age>.91)){
    gl_Position=vec4(0.,0.,2.,1.);return;
  }
  float id=coord.x;
  float vy=${rise}+${momentum}*ml;
  vec3 arc=spillEnd.xyz-spillStart.xyz;
  vec2 aim=normalize(arc.xz+vec2(.0001,.0001));
  float dur=(vy+sqrt(vy*vy-19.62*arc.y))/9.81;
  vec2 sideAxis=vec2(aim.y,-aim.x);
  float scatter=fract(id*.718134);
  float span=fract(id*.382443);
  float a=id*2.39996;
  bool bead=id>.5;
  bool cloth=spillEnd.y>.01&&spillEnd.y<.03;
  float spread=sqrt(.000302*ml);
  vec2 centre=bead?spread*((.83+1.66*span)*sideAxis*cos(a)+
    aim*(.68+(.77+1.65*scatter)*sin(a))):vec2(0.);
  float lagTime=bead?.083*scatter:0.;
  float elapsed=age-dur-lagTime;
  float hop=bead?(cloth?.053:.219)*(.45+.55*scatter):0.;
  if(fx==${Fx.Splash}&&P.y>1.5){
    if(age>.162){gl_Position=vec4(0.,0.,2.,1.);return;}
    float u=P.y-2.;
    float t=mix(max(0.,age-.073),age,u);
    vec3 velocity=vec3(arc.x/dur,vy-9.81*t,arc.z/dur);
    vec3 binormal=vec3(sideAxis.x,0.,sideAxis.y);
    vec3 radial=normalize(cross(velocity,binormal));
    float neck=.0067*sqrt(ml*.171)*(1.-smoothstep(.043,.154,age));
    vec3 section=binormal*P.x*(1.68-.68*u)+radial*P.z*.78;
    N=normalize(section+.00001);
    P=spillStart.xyz+vec3(velocity.x*t,t*(vy-4.905*t),velocity.z*t)+neck*section;
  }else if(fx==${Fx.Splash}){
    if(age<lagTime||elapsed>hop){
      gl_Position=vec4(0.,0.,2.,1.);return;
    }
    float t=min(dur,age-lagTime);
    float u=t/dur;
    float r=bead?.00139+.00253*scatter:.00673;
    P*=r*sqrt(ml*.177);
    if(elapsed<=0.){
      vec3 velocity=vec3(arc.x/dur,vy-9.81*t,arc.z/dur);
      vec3 tangent=normalize(velocity);
      float stretch=bead?.161:.836;
      P+=tangent*dot(tangent,P)*stretch;
      P+=spillStart.xyz+vec3(velocity.x*t,t*(vy-4.905*t),velocity.z*t);
      P.xz+=centre*(.316*u);
    }else{
      P+=spillEnd.xyz;
      P.xz+=centre*(.316+.684*elapsed/max(.001,hop));
      P.y+=4.905*elapsed*(hop-elapsed);
    }
  }else{
    if(elapsed<hop){gl_Position=vec4(0.,0.,2.,1.);return;}
    float runoff=elapsed-hop;
    float radius=bead?.042+.131*scatter:1.;
    float flow=.306+.694*smoothstep(0.,bead?.042:.112,runoff);
    flow+=.11*smoothstep(.15,cloth?3.:.79,runoff);
    flow*=1.-smoothstep(196.,256.,age);
    float delta=1.-smoothstep(.21,1.1,runoff);
    vec2 local=P.xz;
    P.xz=spillEnd.xz+centre+spread*radius*flow*(sideAxis*local.x*.809+aim*local.y*1.319);
    P.y=spillEnd.y+(cloth?.00167:.00046)+P.y*(bead?.48:1.)*(1.+delta*.43);
    vec2 edge=(sideAxis*local.x+aim*local.y)*(.016+.334*smoothstep(.87,1.,coord.y));
    N=normalize(vec3(edge.x,1.,edge.y));
  }
}else `;

export const spillSurface = `
   if(fx==${Fx.Spill}){
     float rim=smoothstep(.724,1.,uv.y);
     bool pile=spillEnd.y>.01&&spillEnd.y<.03;
     float dry=smoothstep(.63,pile?3.5:103.,spillStart.w);
     float ebb=1.-smoothstep(.19,1.14,spillStart.w);
     float wave=sin(distance(P.xz,spillEnd.xz)*517.-spillStart.w*64.);
     slope+=vec2(.047,-.032)*wave*ebb+vec2(.063,.084)*rim*(1.-dry);
     slope*=1.+dry*.69;
     rough=mix(pile?.47:.103,pile?.93:.66,dry);
     albedo*=vec3(.47,.68,.5)*(.748+.72*rim+.81*dry);
   }else if(fx==${Fx.Splash}){
     float rim=1.-abs(dot(N0,v));
     albedo*=vec3(.44,.289,.211);
     albedo+=vec3(.195,.072,.012)*rim;
   }else `;

export const spillReflection = `
 if(IS_WATER&&fx==${Fx.Spill}){
   bool pile=spillEnd.y>.01&&spillEnd.y<.03;
   float wet=1.-smoothstep(.7,pile?3.5:103.,spillStart.w);
   float crest=smoothstep(.755,.973,uv.y);
   float sheen=glint(normalize(nearestBulb(P.x)-P),r,.139);
   float paneEdge=smoothstep(.21,.89,-r.z);
   result+=wet*specAO*(.34+.66*crest)*(roomLight*vec3(.94,.568,.272)*sheen+
     vec3(.11,.237,.35)*yard*power.x*(1.-slats)*paneEdge*(.137+.63*crest));
 }
`;

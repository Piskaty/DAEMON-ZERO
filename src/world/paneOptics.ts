import { Tile } from './mesh';

// Focal diameter, broad lobe, narrow line and lost light in the three
// water channels. The same parameters are integrated in the optics tests.
export const dropProfile = {
  spread: [1.76, 1.43], shoulder: 0.047, line: 0.338,
  shade: [0.42, 0.096, 0.14], pinnedRatio: 6.65,
} as const;

// The rain simulation lays out the front and return panes end to end on
// the same 10 m strip. Keep the two optical paths registered even after
// the player wipes the glass or the worker merges two moving droplets.
export const paneWater = `
bool hasRunoff(ivec2 size){
 return size.x==4*size.y;
}
vec2 runoffST(vec2 pane,bool frontPane){
 vec2 p=vec2(pane.x+(frontPane?4.:11.01),pane.y-.53);
 return p*vec2(.1,.4);
}
float surfaceWater(vec3 p){
 // Outside, the top rail shadows the glass from nearly vertical rain.
 // A hand on the room side cannot remove runoff or its light on the sill.
 float shelter=smoothstep(2.31,2.77,p.y);
 return 1.-.63*shelter*(1.-min(.69,abs(weather.z)));
}
vec2 wetCoordinate(vec2 pane,vec2 grain){
 return pane+(grain-.5)*vec2(.036,-.024);
}
vec2 pinnedBeads(vec2 wetUV){
 return wetUV*vec2(23.4,19.5);
}
`;

// Model a lopsided convex cap, with a bright crescent opposite the
// incident ray. The wider, fainter column lies along the falling film.
// The existing MAX blend merges coincident drops without adding energy
// at the joints between consecutive segments of a track.
export const dropSpread = `vec2(${dropProfile.spread.join(',')})`;
export const focusedDrop = `
float concentration(vec2 q,float amount){
 vec2 uv=q/${dropSpread};
 float spread=max(0.,1.-dot(uv,uv));
 float rim=1.-min(1.,abs(dot(uv,uv)-.39)*4.);
 float lip=clamp(.51-.58*uv.y-.36*uv.x,0.,1.);
 float bead=max(.0,amount)*(${dropProfile.shoulder}*spread+rim*rim*lip);
 // A sheet in the wake is only curved across its width. Its two thin
 // edges catch less light than the lens at the bottom of the run.
 float line=max(.0,1.-abs(abs(uv.x)-.46)*4.);
 float track=max(.0,-amount)*${dropProfile.line}*line*line*spread;
 return bead+track;
}
`;

// Integrating the alpha profiles gives the flux stolen from the core
// of the moving bead and wake, within 1% in both cases. The signed
// signal fades with distance as an extended light goes out of focus.
export const transmittedRain = `
uniform sampler2D runoff;
float caustic(vec2 pane,vec2 grain,float travel){
 if(!hasRunoff(textureSize(runoff,0))||travel<=0.||detail<.72)return 0.;
 float water=surfaceWater(vec3(pane,-3.012));
 if(water<=.001)return 0.;
 vec2 uv=runoffST(pane+(grain-.5)*.003,true);
 vec4 cap=textureLod(runoff,uv,0.);
 float focus=1./(1.+.58*travel*travel);
 float shade=dot(cap.rgb,vec3(${dropProfile.shade.join(',')}));
 float energy=2.14*(cap.a-shade);
 // Close to the pane even the pinned drops can resolve a small pool.
 // The height field clears these on exactly the same track as the glass.
 if(travel<.82 && cap.g<.41){
   vec2 glass=textureLod(materials,vec3(pane*vec2(1.46,.52),0.),.65).rg;
   vec2 pinned=pinnedBeads(wetCoordinate(pane,glass));
   vec2 bead=textureLod(materials,vec3(pinned*.1,${Tile.Beads}.),.77+2.34*travel).ba;
   float intact=(1.-smoothstep(.0,.41,cap.g))*(1.-smoothstep(.25,.82,travel));
   // The baked focus and coverage channels integrate in a 1:6.65 ratio.
   energy+=intact*(${dropProfile.pinnedRatio}*bead.y-bead.x);
 }
 return water*focus*clamp(energy,-.48,2.14);
}
`;

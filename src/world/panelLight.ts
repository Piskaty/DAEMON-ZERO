import { tubeSize } from './space';

// Integrate the emitting rectangle as four finite patches. A patch subtends
// a projected solid angle proportional to area * cos(theta) / distance².
// Both the emitting and receiving cosines contribute another inverse distance
// because the vectors below are deliberately left unnormalised.
export const quadrantX = tubeSize.width * .25;
export const quadrantY = tubeSize.height * .25;
export const patchArea = tubeSize.width * tubeSize.height * .25;

export const panelLight = `
vec3 crtMean(){
 return textureLod(screen,vec2(.5),16.).rgb;
}
vec3 tubePatch(vec2 uv,float lod){
 vec3 color=textureLod(screen,uv,lod).rgb;
 // Recover the phosphor energy lost when averaging mostly dark text cells.
 // Preserve chromaticity for dim themes and white balance for grey ones.
 return color*(.76+2.35*color);
}
vec3 panelIrradiance(vec2 pos,float y,vec3 normal,float depth){
 const vec4 dx=vec4(-1.,1.,-1.,1.)*${quadrantX};
 const vec4 dy=vec4(-1.,-1.,1.,1.)*${quadrantY};
 vec4 x=dx-pos.x, h=dy-y;
 vec4 denom=x*x+h*h+depth*depth+${patchArea / Math.PI};
 vec4 nl=max(vec4(0.),normal.x*x+normal.y*h-normal.z*depth);
 vec4 w=nl*(depth*${patchArea})/(denom*denom);
 // Mip 9 is 5 x 3 on the full tube, mip 8 on the economy texture.
 // The native terminal never participates in this light.
 float lod=textureSize(screen,0).x>2000?9.:8.;
 return w.x*tubePatch(vec2(.25,.25),lod)+w.y*tubePatch(vec2(.75,.25),lod)
       +w.z*tubePatch(vec2(.25,.75),lod)+w.w*tubePatch(vec2(.75,.75),lod);
}
`;

import { Fx } from './mesh';

// Evaluate on the undeformed coat. A damp mark follows the bent carpus
// back to the sill. The transferring stroke stops where the paw leaves
// the face, even when a new interaction interrupts the wash.
export const combWashedFur = `
   float damp=.0;
   if(catWash.x>.0&&fx==${Fx.CatPaw}&&C.r>.75&&p.x>.128){
     vec3 toe=p-vec3(.15,.029,.067);
     float row=toe.y-.324*toe.z;
     float ridge=sin(2417.*row+sin(638.*toe.z));
     float spot=length(toe*vec3(57.,102.,86.));
     damp=(1.-smoothstep(.19,1.+.155*ridge,spot))*catWash.x;
     flow+=vec2(.004*ridge,-.012)*damp;
     tint*=1.-(.206+.043*ridge)*damp;
     comb=mix(comb,vec3(.55,-.94,-.66),.57*damp);
   }else if(catWash.y>.0&&fx==${Fx.CatHead}&&rest.x<-.006&&rest.z>.032){
     // Carry the cheek hairs toward the brow in small, irregular locks.
     float level=(rest.y+.035)*23.256;
     float track=rest.x+.025+.006*level+.002*sin(6.12*level);
     float ridge=sin(1832.*track+sin(26.*level));
     float depth=1.-smoothstep(.005,.016+.003*ridge,abs(track));
     float edge=smoothstep(-.123,.217,level)*(1.-smoothstep(catWash.z-.14,catWash.z+.17,level));
     damp=catWash.y*edge*depth*smoothstep(.032,.045,rest.z);
     flow+=vec2(.007*ridge,.024)*damp;
     tint*=1.-(.091+.047*ridge)*damp;
     comb=mix(comb,catForward(vec3(-.26,.91,-.44)),.41*damp);
   }
`;

export const washedHighlight = `
      if(damp>.0){
        vec3 gloss=reflect(-v,n);
        l+=damp*contact*(warm*.215*glint(key,gloss,.341)+pane*.087*glint(rail,gloss,.426));
      }`;

// Finger stations are measured from the web to the fingertip. Keep the
// pinch closed during the lift, leaving some play in the free fingers.
// Rotate around each basal joint in the plane normal to the paper.
export const collectPrint = `
  float digit=floor(coord.x);
  float tip=smoothstep(.15,.83,coord.y);
  float openHand=1.-smoothstep(.765,.987,rollers.x);
  if(digit==1.){
    vec3 angle=vec3(.143,-.182,0.)*(openHand*tip*amplitude);
    vec3 arc=cross(angle,P-vec3(-.094,-.084,.023));
    P+=arc+.5*cross(angle,arc);
  }else if(digit==2.){
    vec3 angle=vec3(0.,.208,.089)*(openHand*tip*amplitude);
    vec3 arc=cross(angle,P-vec3(-.083,-.052,-.014));
    P+=arc+.5*cross(angle,arc);
  }else if(digit>2.){
    float lag=.046*(digit-3.);
    float closeHand=smoothstep(.714+lag,.985+lag,rollers.x+.08*take);
    float follow=take*(1.-take)*4.;
    float flex=(1.-closeHand)*(.89-.1*lag)-.22*follow;
    float angle=.42*flex*tip*amplitude;
    float hinge=digit==3.?-.06:digit==4.?-.047:-.038;
    vec2 arc=vec2(P.z+.019,hinge-P.x)*angle;
    P.xz+=arc+.5*angle*vec2(arc.y,-arc.x);
  }
`;

// Settle on the back of the camera as it comes up. The index is free
// to depress the shutter while the lower three fingers steady the body.
export const holdCamera = `
  float digit=floor(coord.x);
  float tip=smoothstep(.18,.8,coord.y);
  float loosen=finder.z*amplitude*tip;
  if(digit==1.)local+=vec3(-.004,-.003,-.004)*loosen;
  else if(digit==2.)local.y+=.006*loosen-press*tip;
  else if(digit>2.)local+=vec3(-.003,0.,.005)*loosen;
`;

// Finger stations are measured from the web to the fingertip. Keep the
// pinch closed during the lift, leaving some play in the free fingers.
export const collectPrint = `
  float digit=floor(coord.x);
  float tip=smoothstep(.15,.83,coord.y);
  float openHand=1.-smoothstep(.765,.987,rollers.x);
  if(digit==1.){
    P+=vec3(-.004,.003,.017)*(openHand*tip*amplitude);
  }else if(digit==2.){
    P+=vec3(.003,.005,-.009)*(openHand*tip*amplitude);
  }else if(digit>2.){
    float lag=.046*(digit-3.);
    float closeHand=smoothstep(.714+lag,.985+lag,rollers.x+.08*take);
    float follow=take*(1.-take)*4.;
    float flex=(1.-closeHand)*(.89-.1*lag)-.22*follow;
    P+=vec3(.013,.002,-.009)*(flex*tip*amplitude);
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

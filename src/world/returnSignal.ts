import { signatureSize } from './condensation';

// The station, the signed loan ads and the glass-block control room get
// the same handwriting. Only the time of first contact is transmitted.
// The three displays have different pitches, electrical lag and phosphor.
export const returnSignal = `
uniform sampler2D paneFilm;
float returnInk(vec2 st,float delay){
 const int n=${signatureSize};
 ivec2 ij=ivec2(floor(st*float(n)));
 if(any(lessThan(ij,ivec2(0)))||any(greaterThanEqual(ij,ivec2(n))))return 0.;
 float when=texelFetch(paneFilm,ij,0).a;
 float progress=relayImage.y-delay*(1.-relayImage.w);
 if(when<.001||progress<when-.006)return 0.;
 float leading=1.-smoothstep(.0,.13,max(0.,progress-when));
 return 1.+1.37*leading*(1.-relayImage.w)*(1.-calm);
}
float address(vec2 p){
 // Two 5×7 characters in the platform's early dot-matrix face.
 ivec2 pt=ivec2(floor(p));
 if(pt.x<0||pt.x>10||pt.y<0||pt.y>6)return 0.;
 const int mask[7]=int[7](158,145,2001,1182,657,401,158);
 return float((mask[pt.y]>>(10-pt.x))&1);
}
vec3 departureBoard(vec2 p){
 vec2 diode=floor(p*26.)+.5;
 vec2 pos=diode/26.;
 float answer=returnInk(pos/.915+.5,.0);
 float left=address(vec2((pos.x+1.822)*13.,pos.y*13.+3.5));
 // The second set of chevrons clocks toward the centre as the line
 // arrives and stops once the entire path has been received.
 float marks=0.;
 for(int i=0;i<3;i++){
   float dx=abs(pos.x-(.91+.29*float(i)+abs(pos.y)*.86));
   float waiting=.39+.61*smoothstep(float(2-i),float(3-i),relayImage.y*3.);
   marks+=step(dx,.049)*step(abs(pos.y),.236)*waiting;
 }
 return vec3(1.,.304,.058)*(answer*10.4+left*4.36+marks*2.54)+vec3(.014,.007,.002);
}
float exchangeInk(){
 vec2 q=floor((P.xy-vec2(3.04,9.57))/.35)+.5;
 if(abs(q.x)>4.95)return 0.;
 vec2 at=q/10.+.5;
 float lamp=returnInk(at,.061);
 lamp=max(lamp,returnInk(at+vec2(.031,.024),.061));
 lamp=max(lamp,returnInk(at+vec2(-.024,.031),.061));
 lamp=max(lamp,returnInk(at+vec2(.024,-.031),.061));
 lamp=max(lamp,returnInk(at-vec2(.031,.024),.061));
 return lamp*relayImage.x;
}
`;

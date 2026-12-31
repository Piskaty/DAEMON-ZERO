import { range } from './space';

// The two motor pulses follow the same clock as the recorded desk buzz.
// One scalar carries both effects. An incoming page sits at one, motor
// travel uses the range above it. A connected call dims the backlight.
export const firstBuzz = 1.92;
export const secondBuzz = .37;
const idle = .84;
const rangeVU = .02;

export function meterFollow(last: number, level: number, dt: number) {
  const tau = level > last ? .03 : .115;
  return last + (level - last) * (1 - Math.exp(-dt / tau));
}

export function handsetLevel(seconds: number, incoming: boolean, page: boolean, connected: number, meter = 0) {
  if (connected > 0) return (idle + rangeVU * meter) * connected;
  if (incoming && seconds < 18) {
    const dt = seconds - firstBuzz;
    const age = dt >= secondBuzz ? dt - secondBuzz : dt;
    return 1 + .18 * range(age, 0, .027) * (1 - range(age, .19, .26));
  }
  return Number(page);
}

export const handsetMotion = `
    if(calm<.5)P.x+=.011*max(0.,ringing-1.)*sin(time*89.);
`;

// Preserve the case, battery and line labels on the printed atlas.
// The two hundredths above idle encode the recorded speaker level. Use
// steady bars with reduced motion and a flat baseline during pauses.
export const handsetGlass = `
     vec3 toLamp=normalize(lamp-P);
     float gleam=pow(max(0.,dot(toLamp,reflect(-v,n))),39.);
     vec2 st=(fract(uv*vec2(8.,16.))*vec2(256.,128.)-5.)/vec2(246.,118.);
     float screenPower=ringing<.92?min(${idle},ringing):1.;
     if(ringing>.0&&ringing<.92){
       float band=st.x*16.;
       float i=floor(band)-7.5;
       float beat=.5+.5*sin(time*9.1+i*.7)*cos(time*4.4+i*1.73);
       float voice=clamp((ringing-${idle})/${rangeVU},.0,1.);
       float level=mix(voice*(.58+.42*beat),.47,calm);
       float height=.015+.121*level*(1.-abs(i)/7.);
       float bar=(1.-smoothstep(.165,.425,abs(fract(band)-.5)))*
         (1.-smoothstep(height-.017,height+.017,abs(st.y-.309)));
       float wave=bar*step(abs(i),5.5);
       float mask=1.-smoothstep(.121,.15,abs(st.y-.309));
       albedo=mix(albedo,vec3(.006,.041,.039)+vec3(.151,.964,.436)*wave,mask);
       albedo*=vec3(1.,1.16,.65);
     }
     albedo=mix(vec3(.016,.022,.025)+vec3(.17,.089,.033)*gleam*taskLight.w,albedo,screenPower);
     glow=.18+.82*screenPower;
`;

import {smooth} from './strata-noise.js';

// 周期、方向、波幅和初相不同的波列。包络随群速传播，同一片海里有浪组和间歇。
const trains=[
    {x:-.47,z:-.883,wavelength:32,amplitude:.92,phase:.8},
    {x:.15,z:-.989,wavelength:20.5,amplitude:.31,phase:3.3},
    {x:-.928,z:.373,wavelength:45,amplitude:.29,phase:1.9}
].map(w=>({...w,k:2*Math.PI/w.wavelength,omega:Math.sqrt(9.81*2*Math.PI/w.wavelength)}));
export function swellHeight(x,z,t,exposure,nx,nz){
    let h=0;
    for(const w of trains){
        const along=w.x*x+w.z*z,side=-w.z*x+w.x*z;
        const group=.5+.5*Math.sin(.24*w.k*along-.12*w.omega*t+w.phase+1.45*Math.sin(.028*side+w.phase));
        const amp=w.amplitude*(.15+.85*group*group);
        const a=w.k*along-w.omega*t+w.phase+.72*Math.sin(.047*side+.10*t+w.phase);
        h+=amp*(Math.sin(a)-.15*Math.cos(2*a));
    }
    const gain=.25+.75*exposure,near=1-smooth(.32,.99,exposure),face=.47*nx+.883*nz;
    const a=exposure*12*.72+t*1.25+.142*x-.101*z+.82*Math.sin(.12*x+.07*z);
    const set=.63+.37*Math.sin(.36*t-.052*x+.026*z);
    return gain*h+near*(.14+.67*Math.max(0,face))*set*(Math.sin(a)-.21*Math.cos(2*a));
}
const literal=n=>n.toFixed(9);
const calls=trains.map(w=>`    band+=travel(p,time,vec2(${literal(w.x)},${literal(w.z)}),${literal(w.k)},${literal(w.omega)},${literal(w.amplitude)},${literal(w.phase)});`).join('\n');
export const tidalField=`
uniform float time;
uniform sampler2D tideDepth;
vec4 coastAt(vec2 p){
    vec4 a=texture2D(tideDepth,clamp((p+112.)/224.,0.,1.));
    return mix(a,vec4(1.,1.,.5,.5),smoothstep(107.,111.8,max(abs(p.x),abs(p.y))));
}
vec3 travel(vec2 p,float t,vec2 dir,float k,float omega,float amplitude,float offset){
    vec2 side=vec2(-dir.y,dir.x);
    float u=dot(dir,p),v=dot(side,p);
    float g=.24*k*u-.12*omega*t+offset+1.45*sin(.028*v+offset);
    float envelope=.5+.5*sin(g);
    float amp=amplitude*(.15+.85*envelope*envelope);
    vec2 ampD=amplitude*.85*envelope*cos(g)*(.24*k*dir+.0406*cos(.028*v+offset)*side);
    float bend=.047*v+.10*t+offset;
    float phase=k*u-omega*t+offset+.72*sin(bend);
    float shape=sin(phase)-.15*cos(2.*phase);
    vec2 slope=amp*(cos(phase)+.30*sin(2.*phase))*(k*dir+.03384*cos(bend)*side);
    return vec3(amp*shape,slope+ampD*shape);
}
vec3 swellAt(vec2 p,vec4 coast){
    vec3 band=vec3(0.);
${calls}
    float gain=.25+.75*coast.g,near=1.-smoothstep(.32,.99,coast.g);
    vec2 normal=coast.ba*2.-1.;
    float amp=near*(.14+.67*max(0.,dot(normal,vec2(.47,.883))))*(.63+.37*sin(.36*time-.052*p.x+.026*p.y));
    float a=coast.g*8.64+time*1.25+.142*p.x-.101*p.y+.82*sin(.12*p.x+.07*p.y);
    vec2 grad=normal*.72+vec2(.142,-.101)+.82*cos(.12*p.x+.07*p.y)*vec2(.12,.07);
    return band*gain+vec3(amp*(sin(a)-.21*cos(2.*a)),amp*(cos(a)+.42*sin(2.*a))*grad);
}`;

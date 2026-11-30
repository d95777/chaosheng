import {noise,smooth} from './strata-noise.js';

// 各水道断面依次记录纵深、横坐标、水面标高、全宽与水舌下方的净空。
const upper=[
    [-30.65,35.35,46.01,.42,.04],[-29.55,35.51,44.32,1.06,.26],[-28.58,35.82,41.63,1.26,1.55],
    [-27.57,36.30,38.16,1.93,.14],[-26.53,36.52,37.68,2.48,.12],[-25.20,36.36,37.03,3.12,.12],
    [-24.48,36.05,36.72,2.08,.31],[-24.03,35.99,36.42,1.92,1.34],[-23.18,36.10,34.57,1.72,3.85],
    [-22.22,36.48,30.70,1.65,4.78],[-21.24,36.92,25.01,1.83,2.64],
    [-20.57,37.23,20.90,2.07,.18],[-20.13,37.16,20.58,2.76,.09]
];
const broad=[
    [-20.62,37.15,20.92,1.62,.09],[-20.06,36.48,20.64,2.96,.11],[-19.34,35.66,20.34,3.47,.16],
    [-18.43,35.15,20.09,3.13,.80],[-17.43,34.37,19.75,2.77,2.56],[-16.14,33.73,18.03,2.33,4.91],
    [-14.78,33.47,14.37,2.05,5.18],[-13.54,33.42,9.08,1.87,3.68],[-12.27,33.63,3.27,2.15,2.20],
    [-11.42,33.94,.42,2.82,.66],[-10.87,34.13,-1.10,3.17,.35]
];
const narrow=[
    [-20.36,37.82,20.72,.61,.06],[-19.75,38.45,20.40,.85,.08],[-19.03,38.97,20.02,.61,.06],
    [-18.30,39.27,19.52,.50,.10],[-17.50,39.21,18.34,.80,.09],[-16.66,39.03,16.60,.73,.13],
    [-16.04,39.27,15.32,.48,.12],[-15.25,39.86,12.67,.53,.15],[-14.26,40.13,9.31,.62,.31],
    [-13.57,39.94,6.97,.41,.15],[-12.76,40.33,3.70,.66,.37],[-12.07,40.56,.84,.78,.23],[-11.55,40.71,-1.10,.94,.18]
];
export const channels=[upper,broad,narrow];
export const outlets=[broad,narrow].map(c=>{
    const a=c.at(-2),b=c.at(-1),t=(.12-a[2])/(b[2]-a[2]);
    return {x:a[1]+t*(b[1]-a[1]),z:a[0]+t*(b[0]-a[0]),width:a[3]+t*(b[3]-a[3])};
});
export function section(c,z){
    let i=0;
    while(i<c.length-2&&z>c[i+1][0])i++;
    const a=c[i],b=c[i+1],t=Math.max(0,Math.min(1,(z-a[0])/(b[0]-a[0])));
    return {x:a[1]+(b[1]-a[1])*t,y:a[2]+(b[2]-a[2])*t,w:a[3]+(b[3]-a[3])*t,gap:a[4]+(b[4]-a[4])*t};
}
export function nearWatercourse(x,z,margin=0){
    if(x<29-margin||x>47+margin||z< -31-margin||z> -10+margin)return false;
    return channels.some(c=>{
        if(z<c[0][0]-margin||z>c.at(-1)[0]+margin)return false;
        const p=section(c,z);return Math.abs(x-p.x)<p.w*.5+margin;
    });
}
export function cutWatercourse(x,z,h){
    if(x<30||x>47||z<-31.2||z>-10.1)return h;
    const spur=Math.hypot((x-38.44+.16*(z+18.35))/1.98,(z+18.35)/2.62);
    const nose=20.95+.26*(x-38.44)-.22*(z+18.35)+.45*(noise(x*.9,z*.75,11)-.5);
    h+=Math.max(0,nose-h)*(1-smooth(.39,1.0,spur));
    let bestInfluence=0,bedrock=h;
    for(const c of channels){
        if(z<c[0][0]-.42||z>c.at(-1)[0]+.50)continue;
        const p=section(c,z),dx=Math.abs(x-p.x),half=p.w*.50;
        const bank=1-smooth(half+.15,half+1.30+.43*noise(x*.74,z*.86,2),dx);
        const ends=smooth(c[0][0]-.42,c[0][0]+.10,z)*(1-smooth(c.at(-1)[0]-.01,c.at(-1)[0]+.50,z));
        const bed=p.y-.35-p.gap+.23*smooth(half*.43,half,dx);
        const weight=bank*ends;
        if(weight>bestInfluence){
            const shore=smooth(half*.7,half+.36,dx);
            bedrock=bed+shore*(.36+.49*noise(x*.60,z*.40,37));
            bestInfluence=weight;
        }
    }
    return h+(bedrock-h)*bestInfluence;
}
export function dampMap(T){
    const size=160,bytes=new Uint8Array(size*size*4);
    for(let j=0;j<size;j++)for(let i=0;i<size;i++){
        const x=28+(i+.5)*22/size,z=-33+(j+.5)*26/size;let wet=0;
        for(const c of channels){
            if(z<c[0][0]-.30||z>c.at(-1)[0]+.55)continue;
            const p=section(c,z),edge=Math.abs(x-p.x)-p.w*.46;
            const streak=noise(x*1.52,z*.19,34),breadth=.54+p.gap*.23+streak*1.00;
            wet=Math.max(wet,(1-smooth(-.15,breadth,edge))*(.61+.39*streak));
        }
        const n=(j*size+i)*4;bytes[n]=Math.round(255*wet);bytes[n+3]=255;
    }
    const tex=new T.DataTexture(bytes,size,size);tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;return tex;
}

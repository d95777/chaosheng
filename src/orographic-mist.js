import * as T from 'three';
import {flowSampling} from './valley-fluid.js';
import {ground} from './mountain-city.js';
import {noise} from './strata-noise.js';

// 将真实山廓投到风场网格。远岭腰线还原为各三角面的最高交点，避免山峰背后出现空白格。
export function ridgeWind(scene,stone){
    const n=384,span=n*n,raw=new Float32Array(span);
    const next=(x,z)=>Math.min(n-1,Math.max(0,x))+n*Math.min(n-1,Math.max(0,z));
    for(let j=0;j<n;j++)for(let i=0;i<n;i++)raw[j*n+i]=Math.max(0,ground(i-192,j-272));
    scene.traverse(o=>{
        if(!o.isMesh||!o.geometry.attributes.position)return;
        const pos=o.geometry.attributes.position.array;
        if(o.material===stone){
            for(let k=0;k<pos.length;k+=3){
                const ix=Math.round(pos[k])+192,iz=Math.round(pos[k+2])+272;
                if(ix<0||ix>=n||iz<0||iz>=n)continue;
                const cell=iz*n+ix;raw[cell]=Math.max(raw[cell],pos[k+1]);
            }
        }else if(o.userData.windRidge){
            const idx=o.geometry.index.array;
            for(let j=0;j<idx.length;j+=3){
                const a=idx[j]*3,b=idx[j+1]*3,c=idx[j+2]*3;
                const x0=pos[a]+192,z0=pos[a+2]+272;
                const ax=pos[b]-pos[a],az=pos[b+2]-pos[a+2],bx=pos[c]-pos[a],bz=pos[c+2]-pos[a+2];
                const det=ax*bz-bx*az;if(Math.abs(det)<1e-5)continue;
                const left=Math.max(0,Math.ceil(x0+Math.min(0,ax,bx))),right=Math.min(n-1,x0+Math.max(0,ax,bx));
                const bot=Math.max(0,Math.ceil(z0+Math.min(0,az,bz))),top=Math.min(n-1,z0+Math.max(0,az,bz));
                for(let z=bot;z<=top;z++)for(let x=left;x<=right;x++){
                    const u=((x-x0)*bz-(z-z0)*bx)/det,v=((z-z0)*ax-(x-x0)*az)/det;
                    if(u<0||v<0||u+v>1)continue;
                    const k=z*n+x;raw[k]=Math.max(raw[k],pos[a+1]*(1-u-v)+pos[b+1]*u+pos[c+1]*v);
                }
            }
        }
    });
    // 欠风侧取宽坡，迎风侧保留峭壁。编码近坡、宽坡和水平梯度，帧间共用。
    function filter(source,r){
        const temp=new Float32Array(span),out=new Float32Array(span);
        for(let z=0;z<n;z++)for(let x=0;x<n;x++){
            let v=0;
            for(let k=-r;k<=r;k++)v+=source[next(x+k,z)]*(r+1-Math.abs(k));
            temp[x+z*n]=v/((r+1)**2);
        }
        for(let z=0;z<n;z++)for(let x=0;x<n;x++){
            let v=0;
            for(let k=-r;k<=r;k++)v+=temp[next(x,z+k)]*(r+1-Math.abs(k));
            out[x+z*n]=v/((r+1)**2);
        }
        return out;
    }
    const tight=filter(raw,4),wide=filter(tight,18),data=new Uint8Array(span*4);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
        const k=j*n+i,dx=wide[next(i+4,j)]-wide[next(i-4,j)],dz=wide[next(i,j+4)]-wide[next(i,j-4)];
        data[k*4]=Math.min(255,tight[k]*2.5);
        data[k*4+1]=Math.min(255,wide[k]*2.5);
        data[k*4+2]=Math.round(127.5+127.5*Math.tanh(dx*.093));
        data[k*4+3]=Math.round(127.5+127.5*Math.tanh(dz*.093));
    }
    const tex=new T.DataTexture(data,n,n);
    tex.userData.surface=raw;
    tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;return tex;
}

// 三维周期噪声。密度与三向扰动分开，避免云边随整团平移。
export function vortexField(){
    const n=64,bytes=new Uint8Array(n*n*n*4);
    for(let k=0;k<n;k++)for(let j=0;j<n;j++)for(let i=0;i<n;i++){
        const x=i/n,y=j/n,z=k/n,p=((k*n+j)*n+i)*4;
        const a=noise(x*8,y*8,z*8,8),b=noise(x*16,y*16,z*16,16),c=noise(x*32,y*32,z*32,32);
        bytes[p]=255*(.61*a+.27*b+.12*c);
        bytes[p+1]=255*noise(z*8+3,y*8+5,x*8,8);
        bytes[p+2]=255*noise(y*8,x*8+2,z*8+1,8);
        bytes[p+3]=255*noise(z*8,x*8,y*8+4,8);
    }
    const tex=new T.Data3DTexture(bytes,n,n,n);
    tex.format=T.RGBAFormat;tex.type=T.UnsignedByteType;
    tex.wrapS=tex.wrapT=tex.wrapR=T.RepeatWrapping;
    tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;return tex;
}

export const orographicGLSL=`
    ${flowSampling}
    uniform highp sampler3D tEddy;
    uniform sampler2D tRidge,air0,air1;
    uniform float mixAir;
    float sq(float x){return x*x;}
    float mistAt(vec3 p,out float rim,out float shade){
        rim=0.;shade=1.;
        vec3 a=(p-low)/H-.5;
        vec3 edge=min(a,vec3(dim-1)-a);
        float limit=smoothstep(0.,6.,min(edge.x,edge.z))*smoothstep(0.,4.,edge.y+2.);
        float surf=exp(-max(0.,p.y-1.)*.36)*(.001+.004*smoothstep(25.,75.,abs(p.x)));
        if(limit<=.001)return surf;
        vec4 flow=mix(volume(air0,a),volume(air1,a),mixAir);
        if(flow.a<.011)return surf;
        // 雾滴来自物理网格。三维噪声仅补格距以下的碎边，并随局部流速回溯。
        vec4 terr=texture2D(tRidge,(p.xz+vec2(192.5,272.5))/384.);
        float layer=smoothstep(-2.5,2.,p.y-terr.r*102.);
        float phase=fract(time*.54);
        float second=fract(phase+.5);
        vec3 q=p*vec3(.013,.019,.013);
        vec4 u=texture(tEddy,q-flow.xyz*(phase-.5)*.028);
        vec4 v=texture(tEddy,q-flow.xyz*(second-.5)*.028);
        vec4 fringe=mix(u,v,abs(2.*phase-1.));
        vec3 turn=(fringe.gba-.5)*.19;
        float grain=texture(tEddy,q*2.45+turn-flow.xyz*.013-vec3(.024,.041,-.045)*time).r;
        float filaments=smoothstep(.29,.69,.40*fringe.r+.32*fringe.g+.28*grain);
        float water=flow.a*(.30+1.36*filaments);
        float rise=smoothstep(2.,17.,p.y);
        float cooling=.16+.91*rise;
        float cloud=max(0.,water-.050)*smoothstep(.045,.19,water)*cooling;
        float shadow=mix(volume(air0,a+lightDir*2.25).a,volume(air1,a+lightDir*2.25).a,mixAir);
        shade=.44+.56*exp(-shadow*4.6);
        rim=clamp(.33+.65*grain+1.2*(water-shadow),.04,1.);
        return surf+layer*limit*cloud*.061;
    }
`;

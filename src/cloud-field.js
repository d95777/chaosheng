import * as T from 'three';
import {randomSource,noise,smooth} from './strata-noise.js';

export function formCloud(seed,sun){
    const nx=96,ny=48,nz=64,layer=nx*ny,count=layer*nz;
    const field=new Float32Array(count).fill(-.6),bytes=new Uint8Array(count*2),rand=randomSource(seed+831);
    for(let i=0;i<46;i++){
        const x=(.14+.72*rand())*nx,z=(.16+.68*rand())*nz;
        const y=(.36+.18*rand()+.19*Math.exp(-12*((x/nx-.5)**2+(z/nz-.5)**2)))*ny;
        const r=.076+.11*rand(),rx=r*nx,ry=r*ny*1.55,rz=r*nz*1.22;
        for(let k=Math.max(0,Math.floor(z-rz*1.5));k<Math.min(nz,z+rz*1.5);k++)
          for(let j=Math.max(0,Math.floor(y-ry*1.5));j<Math.min(ny,y+ry*1.5);j++)
            for(let u=Math.max(0,Math.floor(x-rx*1.5));u<Math.min(nx,x+rx*1.5);u++){
                const n=k*layer+j*nx+u;
                const ellipsoid=1-Math.sqrt(((u-x)/rx)**2+((j-y)/ry)**2+((k-z)/rz)**2);
                field[n]=Math.max(field[n],ellipsoid);
            }
    }
    for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
        const k=z*layer+y*nx+x;
        const detail=.50*(noise(x*.13+seed,y*.16,z*.11)-.5)+.27*(noise(x*.32,y*.35+seed,z*.25)-.5)+.13*(noise(x*.68,y*.7,z*.63+seed)-.5);
        bytes[k*2]=255*smooth(-.11,.47,field[k]+detail)*smooth(0,4,Math.min(x,y,z,nx-x-1,ny-y-1,nz-z-1));
    }
    for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
        let depth=0;
        for(let s=1;s<=22;s++){
            const a=x+Math.round(sun.x*s*1.70),b=y+Math.round(sun.y*s*2.55),c=z+Math.round(sun.z*s*1.65);
            if(a<0||a>=nx||b<0||b>=ny||c<0||c>=nz)break;
            depth+=bytes[(a+b*nx+c*layer)*2]/255;
        }
        bytes[(x+y*nx+z*layer)*2+1]=255*Math.exp(-.21*depth);
    }
    const tex=new T.Data3DTexture(bytes,nx,ny,nz);tex.format=T.RGFormat;tex.minFilter=tex.magFilter=T.LinearFilter;
    tex.unpackAlignment=1;tex.needsUpdate=true;return tex;
}
export function mistTexture(){
    const n=128,bytes=new Uint8Array(n*n*4);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
        const u=(i+.5)/n*2-1,v=(j+.5)/n*2-1;
        const v1=noise(u*4.8,v*4.1,17),v2=noise(u*14,v*14,5);
        const a=smooth(0,.75,1-Math.hypot(u,v)+(v1-.5)*.42)*(v1*.73+v2*.27);
        bytes.set([244,247,250,Math.round(a*225)],(j*n+i)*4);
    }
    const tex=new T.DataTexture(bytes,n,n);tex.colorSpace=T.SRGBColorSpace;tex.magFilter=tex.minFilter=T.LinearFilter;tex.needsUpdate=true;return tex;
}

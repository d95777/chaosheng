import * as T from 'three';
import {randomSource,noise,smooth} from './strata-noise.js';

export function formCloud(seed,sun){
    const nx=96,ny=48,nz=64,layer=nx*ny,count=layer*nz;
    const field=new Float32Array(count).fill(-.6),bytes=new Uint8Array(count*2),rand=randomSource(seed+831);
    for(let i=0;i<46;i++){
        const x=(.14+.72*rand())*nx,z=(.16+.68*rand())*nz;
        const y=(.36+.18*rand()+.19*Math.exp(-12*((x/nx-.5)**2+(z/nz-.5)**2)))*ny;
        const r=.076+.11*rand(),rx=r*nx,ry=r*ny*1.55,rz=r*nz*1.22;
        const invRx=1/rx,invRy=1/ry,invRz=1/rz;
        const k0=Math.max(0,Math.floor(z-rz*1.5)),k1=Math.min(nz,Math.ceil(z+rz*1.5));
        const j0=Math.max(0,Math.floor(y-ry*1.5)),j1=Math.min(ny,Math.ceil(y+ry*1.5));
        const u0=Math.max(0,Math.floor(x-rx*1.5)),u1=Math.min(nx,Math.ceil(x+rx*1.5));
        for(let k=k0;k<k1;k++){
            const dz=(k-z)*invRz,dz2=dz*dz,kOff=k*layer;
            for(let j=j0;j<j1;j++){
                const dy=(j-y)*invRy,dyz2=dz2+dy*dy;
                if(dyz2>2.56)continue;
                const jkOff=kOff+j*nx;
                for(let u=u0;u<u1;u++){
                    const dx=(u-x)*invRx,d2=dyz2+dx*dx;
                    if(d2>=2.56)continue;
                    const n=jkOff+u;
                    const ellipsoid=1-Math.sqrt(d2);
                    if(ellipsoid>field[n])field[n]=ellipsoid;
                }
            }
        }
    }
    // 外围远空体素（field <= -0.56）即使叠加最大噪声仍为 0，直接跳过三层 3D 噪声计算
    for(let z=0;z<nz;z++){
        const zEdge=Math.min(z,nz-z-1),zOff=z*layer;
        for(let y=0;y<ny;y++){
            const yzEdge=Math.min(zEdge,y,ny-y-1),yzOff=zOff+y*nx;
            for(let x=0;x<nx;x++){
                const k=yzOff+x,fk=field[k];
                if(fk<=-.56)continue;
                const detail=.50*(noise(x*.13+seed,y*.16,z*.11)-.5)+.27*(noise(x*.32,y*.35+seed,z*.25)-.5)+.13*(noise(x*.68,y*.7,z*.63+seed)-.5);
                const v=fk+detail;
                if(v<=-.11)continue;
                const edge=Math.min(yzEdge,x,nx-x-1);
                bytes[k<<1]=(255*smooth(-.11,.47,v)*(edge>=4?1:smooth(0,4,edge)))|0;
            }
        }
    }
    // 预计算太阳方向 22 步整数位移，且只对云体及薄壳过渡区做光线消光采样
    const stepX=new Int16Array(22),stepY=new Int16Array(22),stepZ=new Int16Array(22);
    for(let s=0;s<22;s++){
        stepX[s]=Math.round(sun.x*(s+1)*1.70);
        stepY[s]=Math.round(sun.y*(s+1)*2.55);
        stepZ[s]=Math.round(sun.z*(s+1)*1.65);
    }
    const inv255=1/255;
    for(let z=0;z<nz;z++){
        const zOff=z*layer;
        for(let y=0;y<ny;y++){
            const yzOff=zOff+y*nx;
            for(let x=0;x<nx;x++){
                const k=yzOff+x;
                if(bytes[k<<1]===0&&field[k]<-.26){bytes[(k<<1)+1]=255;continue;}
                let depth=0;
                for(let s=0;s<22;s++){
                    const a=x+stepX[s],b=y+stepY[s],c=z+stepZ[s];
                    if(a<0||a>=nx||b<0||b>=ny||c<0||c>=nz)break;
                    depth+=bytes[(a+b*nx+c*layer)<<1]*inv255;
                }
                bytes[(k<<1)+1]=(255*Math.exp(-.21*depth))|0;
            }
        }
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

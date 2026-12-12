import * as T from 'three';
import {noise} from './strata-noise.js';

export const terrainSurfaces=[];
export function registerSurface(geometry,x,y,z,r,h,wide){terrainSurfaces.push({geometry,x,y,z,r,h,wide});}

// 花园与近岸礁石沿斧劈皴岩棱与层状节理剖分；顶部平台（t<=0.28）保持平整以承托洗剑台与步道。
export function geologicalGeometry(seed){
    const sides=116,rings=48,pos=[],uv=[],index=[];
    for(let j=0;j<=rings;j++)for(let i=0;i<=sides;i++){
        const a=i/sides*Math.PI*2,t=j/rings,c=Math.cos(a),s=Math.sin(a);
        // 斧劈脊线噪声（1 - |2n-1| 强化锐利岩棱，消除圆面包轮廓）
        const ridge1=1-Math.abs(2*noise(c*2.8+seed,s*2.8+11,seed*.3)-1);
        const ridge2=1-Math.abs(2*noise(c*6.5+seed*.7,s*6.5+4,19)-1);
        const head=.84+.13*ridge1+.065*ridge2+.045*Math.sin(3*a+.7*seed);
        const depth=Math.max(0,(t-.28)/.72);
        const lip=.785*head;
        // 水平阶梯层理折面：让崖壁出现天然错落岩阶与硬朗断口
        const strata=Math.sin(depth*15.5+noise(c*3.2,s*3.2,seed)*2.8);
        const terrace=Math.sign(strata)*Math.pow(Math.abs(strata),.55);
        const cleave=(1-Math.abs(2*noise(c*9.5+seed,s*9.5,depth*4.2)-1)-.5)*2;
        const rimSharp=Math.sin(Math.min(1,depth*1.15)*Math.PI);
        const r=t<=.28?lip*t/.28:lip+depth*.31+(.062*terrace+.058*cleave)*rimSharp;
        const rough=noise(c*13+seed,s*13,depth*5.5)-.5;
        const ledgeStep=depth>.08?Math.sin(depth*18+c*2.1)*.022*rimSharp:0;
        const h=t<=.28?1-.023*(t/.28)**4:1-depth*1.17+(rough*.085+ledgeStep)*Math.sin(depth*Math.PI);
        pos.push(c*r,h,s*r);uv.push(i/sides,t);
        if(i<sides&&j<rings){const k=j*(sides+1)+i;index.push(k,k+1,k+sides+1,k+1,k+sides+2,k+sides+1);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();return g;
}

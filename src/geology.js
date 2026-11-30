import * as T from 'three';
import {noise} from './strata-noise.js';

export const terrainSurfaces=[];
export function registerSurface(geometry,x,y,z,r,h,wide){terrainSurfaces.push({geometry,x,y,z,r,h,wide});}

// 花园与近岸礁石沿不规则海蚀线剖分，顶部留给原有步道。
export function geologicalGeometry(seed){
    const sides=112,rings=46,pos=[],uv=[],index=[];
    for(let j=0;j<=rings;j++)for(let i=0;i<=sides;i++){
        const a=i/sides*Math.PI*2,t=j/rings,c=Math.cos(a),s=Math.sin(a);
        const head=.86+.15*noise(c*3+seed,s*3+11)+.055*Math.sin(3*a+.7*seed);
        const depth=Math.max(0,(t-.28)/.72);
        const lip=.785*head;
        const r=t<=.28?lip*t/.28:lip+depth*.30+.075*Math.sin(depth*12+noise(c*4,s*4,seed)*3)*Math.sin(depth*Math.PI);
        const rough=noise(c*12+seed,s*12,depth*5)-.5;
        const h=t<=.28?1-.023*(t/.28)**4:1-depth*1.17+rough*.075*Math.sin(depth*Math.PI);
        pos.push(c*r,h,s*r);uv.push(i/sides,t);
        if(i<sides&&j<rings){const k=j*(sides+1)+i;index.push(k,k+1,k+sides+1,k+1,k+sides+2,k+sides+1);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();return g;
}

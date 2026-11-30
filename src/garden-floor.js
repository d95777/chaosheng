import * as T from 'three';
import {onBridgeApproach} from './tide-bridge.js';
import {terrainSurfaces} from './geology.js';
import {randomSource,noise} from './strata-noise.js';

// 直接按三角形面积取样，根随岩面高差生长，窄小岩架和道路边界留白。
export function groomIslets(groom){
    const rand=randomSource(74103),a=new T.Vector3(),b=a.clone(),c=a.clone(),ab=a.clone(),ac=a.clone();
    const sage=new T.Color('#9fb488'),reed=new T.Color('#ead7a0'),juniper=new T.Color('#a4bfa0');
    for(const surface of terrainSurfaces){
        const {geometry,x,y,z,r,h,wide}=surface,points=geometry.attributes.position,indices=geometry.index.array;
        const beds=[];let area=0;
        function worldPoint(i,v){
            return v.set(x+points.getX(i)*r*wide,y+points.getY(i)*h,z+points.getZ(i)*r);
        }
        for(let i=0;i<indices.length;i+=3){
            worldPoint(indices[i],a);worldPoint(indices[i+1],b);worldPoint(indices[i+2],c);
            const projected=ab.subVectors(b,a).cross(ac.subVectors(c,a));
            const measure=projected.length();
            if(measure<.0001||Math.abs(projected.y)/measure<.88||Math.min(a.y,b.y,c.y)<y+.90*h)continue;
            area+=measure*.5;beds.push({i,area});
        }
        for(let j=0;j<area*3.6;j++){
            const sample=rand()*area;let lo=0,hi=beds.length-1;
            while(lo<hi){const mid=(lo+hi)>>1;if(beds[mid].area<sample)lo=mid+1;else hi=mid;}
            const i=beds[lo].i,q=Math.sqrt(rand()),s=rand();
            worldPoint(indices[i],a);worldPoint(indices[i+1],b);worldPoint(indices[i+2],c);
            a.multiplyScalar(1-q).addScaledVector(b,q*(1-s)).addScaledVector(c,q*s);
            const garden=z===62,px=a.x,pz=a.z;
            if(garden){
                if(onBridgeApproach(px,pz,.24)||Math.hypot(px+22,pz-63)<5.15)continue;
            }
            const pocket=.68*noise(px*.16,pz*.16,17)+.32*noise(px*.49,pz*.41,21);
            if(pocket<.34||rand()>(pocket-.26)*2.5)continue;
            const size=(.59+.57*rand())*(.72+.53*pocket),color=sage.clone().lerp(reed,.14+.46*rand());
            const kind=rand();groom.add(kind<.15?'oats':kind<.195&&garden?'flowers':'grass',px,a.y-.027,pz,size,rand()*Math.PI*2,color);
            if(pocket>.49&&rand()<.036){
                groom.add('brush',px,a.y-.045,pz,(garden?.80:.60)+.76*rand(),rand()*Math.PI*2,juniper);
            }
        }
    }
}

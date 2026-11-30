import {onBridgeApproach} from './tide-bridge.js';
import {terrainSurfaces} from './geology.js';
import {R,random} from './world.js';

export function growCliffGardens(plants){
    let count=0;
    for(const surface of terrainSurfaces){
        const {geometry,x,y,z,r,h,wide}=surface;
        const positions=geometry.attributes.position, normals=geometry.attributes.normal;
        const tall=h/r>2.4;
        const occupied=new Set(), limit=tall?47:13;
        // 等概率抽取整面岩体，防止按顶点顺序取样只覆盖山的一侧。
        for(let trial=0;trial<6500 && occupied.size<limit;trial++){
            const index=Math.floor(random()*positions.count);
            const nx=normals.getX(index)/(r*wide),ny=normals.getY(index)/h,nz=normals.getZ(index)/r;
            const up=ny/Math.hypot(nx,ny,nz);
            if(up<(tall?.18:.48))continue;
            const px=x+positions.getX(index)*r*wide, py=y+positions.getY(index)*h,pz=z+positions.getZ(index)*r;
            if(py<2||py>y+h-.8||(surface.z===62&&onBridgeApproach(px,pz,1)))continue;
            // 让树结成疏密不同的小林带，留出裸露的深槽和岩脊。
            const patch=Math.sin(px*.42+py*.21)+Math.cos(pz*.33+py*.15);
            if(patch<-.24)continue;
            const cell=[px,py,pz].map(v=>Math.floor(v/2.3)).join(',');
            if(occupied.has(cell))continue;
            occupied.add(cell);
            const autumn=patch>.55||random()>.67;
            plants.tree(px,py-.12,pz,tall?R(.62,1.08):R(.34,.64),autumn?1:0);
            count++;
        }
    }
    return count;
}

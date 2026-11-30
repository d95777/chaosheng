import * as T from 'three';
import {noise,smooth} from './strata-noise.js';

// 用倾斜层面与地形的实际交线建立岩檐。檐口越过陡壁，背面插回母岩。
export function exposedBeds(world,material,ground){
    const xyz=[],idx=[];
    const faces=[[-102,-46,-50,4],[-57,-44,-34,-14],[23,-62,67,-19],[-21,19,18,29]];
    const spacing=.85;
    const beds=[-7,-3.6,2.4,4.1,9.6,15.8,17.15,24.5,28,35.7,39.8,45.1,51.3,59.7,62.35,71.8,83,90];
    const level=(x,z)=>.18*x-.16*z+3.7*noise(x*.062,z*.068,41)+.76*noise(x*.21,z*.16,11)
        +2.8*smooth(-1.3,1.1,x*.76+z*.33+54)+1.7*smooth(-.8,1.5,z+.25*x+24);
    function section(x,z,y,k){
        const dx=(ground(x+.45,z)-ground(x-.45,z))/.9,dz=(ground(x,z+.45)-ground(x,z-.45))/.9;
        const grade=Math.hypot(dx,dz),nx=-dx/Math.max(.01,grade),nz=-dz/Math.max(.01,grade);
        const patch=noise(x*.071,z*.078,k+24)+.3*noise(x*.23,z*.21,k+2);
        const west=x< -55;
        const strike=x+.29*(z+23)+1.3*noise(x*.14,z*.17,9);
        const end=west?smooth(.5,2.4,Math.min(Math.abs(strike+79.7),Math.abs(strike+68.8),Math.abs(strike+89.4))):1;
        const visible=smooth(west?.61:.52,.85,patch)*smooth(1.0,2.4,grade)*end;
        const rib=(west?.38+1.03*noise(x*.12,z*.11,k):.16+.56*noise(x*.12,z*.11,k))*visible;
        const thickness=(.15+.32*noise(x*.22,z*.18,k+1))*visible;
        const points=[[-.39,.055],[rib*.60,.04],[rib,-thickness*.32],[rib*.76,-thickness],[-.48,-thickness-.17]];
        return {nx,nz,rib,points:points.map(([d,h])=>[x+nx*d,y+h,z+nz*d])};
    }
    for(const [xmin,zmin,xmax,zmax] of faces){
        for(let z=zmin;z<zmax;z+=spacing)for(let x=xmin;x<xmax;x+=spacing){
            const corners=[[x,z],[x+spacing,z],[x+spacing,z+spacing],[x,z+spacing]];
            const h=corners.map(([a,b])=>ground(a,b)),y=ground(x+.5,z+.5);
            if(y<1.1||Math.max(...h)-Math.min(...h)<.74)continue;
            const scalar=corners.map(([a,b],i)=>h[i]-level(a,b));
            const low=Math.min(...scalar),high=Math.max(...scalar);
            for(let k=0;k<beds.length;k++){
                const bed=beds[k];if(bed<low||bed>high)continue;
                const hits=[];
                for(let i=0;i<4;i++){
                    const j=(i+1)%4;if((scalar[i]<bed)===(scalar[j]<bed))continue;
                    const t=(bed-scalar[i])/(scalar[j]-scalar[i]);
                    hits.push([T.MathUtils.lerp(corners[i][0],corners[j][0],t),T.MathUtils.lerp(corners[i][1],corners[j][1],t),T.MathUtils.lerp(h[i],h[j],t)]);
                }
                for(let i=0;i+1<hits.length;i+=2){
                    // 断面采样采用横坐标、纵深、海拔的次序。
                    const [ax,az,ay]=hits[i],[bx,bz,by]=hits[i+1];
                    const a=section(ax,az,ay,k),b=section(bx,bz,by,k);
                    if(a.rib+b.rib<.12)continue;
                    const direction=(bz-az)*a.nx-(bx-ax)*a.nz;
                    const start=xyz.length/3;
                    for(let v=0;v<5;v++)xyz.push(...a.points[v],...b.points[v]);
                    for(let v=0;v<4;v++){
                        const n=start+v*2;
                        if(direction>0)idx.push(n,n+1,n+2,n+1,n+3,n+2);
                        else idx.push(n,n+2,n+1,n+1,n+2,n+3);
                    }
                }
            }
        }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setIndex(idx);
    g.computeVertexNormals();world.add(g,material);g.dispose();
}

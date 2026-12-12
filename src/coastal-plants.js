import * as T from 'three';
import {V} from './world.js';
import {ground,dwellings} from './mountain-city.js';
import {nearLane} from './hillside-lanes.js';
import {randomSource} from './strata-noise.js';

export function windPine(w,groom,x,y,z,S,heading,seed=Math.round(30000+x*41+z*17)){
    const rand=randomSource(seed),c=Math.cos(heading),s=Math.sin(heading);
    const at=(u,h,v)=>V(x+S*(u*c-v*s),y+S*h,z+S*(u*s+v*c));
    // 生长轴先探出岩棚再向光回抬。高度、探出量和侧弯由落点固定。
    const exposed=Math.abs(x)>42,coast=y<14,wind=.65+.68*rand()+(exposed?.46:0);
    const lean=.58+rand()*.84,turn=(rand()-.5)*1.34;
    const h=(.87+rand()*.33)*(exposed?.95:1);
    const spine=[[0,-.34,0],[-.14*lean,.51,.09],[.48*wind,1.16*h,turn*.36],
        [.27*lean,1.94*h,turn*.68],[1.21*wind,2.48*h,turn*.42],
        [.88*wind,3.36*h,-.17],[1.47*wind,3.94*h,.21*lean]];
    if(wind>1.29){
        spine[2][0]+=.38;spine[3][0]+=.63;
        spine[4][1]-=.18;spine[5][0]+=.62;
    }
    function wood(points,radii){
        const path=new T.CatmullRomCurve3(points,false,'centripetal'),thick=radii[0]*S>.155,segments=(points.length-1)*(thick?10:4),
            sides=thick?28:8,geo=new T.TubeGeometry(path,segments,1,sides,false),p=geo.attributes.position;
        for(let i=0;i<=segments;i++){
            const u=i/segments,mid=path.getPointAt(u),j=Math.min(radii.length-2,Math.floor(u*(radii.length-1))),a=u*(radii.length-1)-j,rad=S*T.MathUtils.lerp(radii[j],radii[j+1],a);
            for(let k=0;k<=sides;k++){
                const n=i*(sides+1)+k,a=2*Math.PI*k/sides;
                const fold=1+.085*Math.sin(3*a+u*4)+.06*Math.cos(4*a-.7*u)
                    +(thick?.044*Math.sin(8*a+u*3.4)*(.5+.5*Math.sin(7*u+a)):0);
                const v=V().fromBufferAttribute(p,n).sub(mid).multiplyScalar(rad*fold).add(mid);
                p.setXYZ(n,v.x,v.y,v.z);
            }
        }
        geo.computeVertexNormals();w.add(geo,groom.bark);
    }
    wood(spine.map(q=>at(...q)),[.34,.26,.204,.173,.12,.065,.019]);
    for(let j=0;j<4;j++){
        const a=j*1.59+.27;wood([at(0,.35,0),at(.44*Math.cos(a),.05,.44*Math.sin(a)),at(.86*Math.cos(a),-.16,.86*Math.sin(a))],[.13,.093,.012]);
    }
    // 主枝留出负空间。长枝下压后折返，侧生短梢的着叶点集中在外段。
    const tint=new T.Color(),lightTip=new T.Color('#c5d49c'), side=rand()>.5?1:-1, hero=exposed||coast;
    const hue=rand();
    for(let j=0;j<9;j++){
        const level=[2,3,3,4,4,4,5,5,6][j],q=spine[level];
        const a=side*[.09,2.86,-1.2,.58,2.33,-2.19,-.49,2.77,1.05][j]+(rand()-.5)*.66;
        const length=(j===0?2.94:2.36-.167*j)*(.82+rand()*.42)*(hero?1.13:.91);
        const dx=Math.cos(a)*length+.25*wind,dz=Math.sin(a)*length;
        const droop=(.21+.31*rand())*length*.52;
        const base=at(...q),joint=at(q[0]+dx*.34,q[1]-.09,q[2]+dz*.45);
        const bend=at(q[0]+dx*.68,q[1]-droop,q[2]+dz*.62);
        const tip=at(q[0]+dx,q[1]+.17+rand()*.29,q[2]+dz);
        wood([base,joint,bend,tip],[.125-.009*j,.076-.004*j,.047,.011]);
        const count=j<3?5:4;
        for(let k=0;k<count;k++){
            const amount=(k+rand()*.41)/count,dir=k%2?1:-1;
            const root=amount<.38?joint.clone().lerp(bend,amount/.38):bend.clone().lerp(tip,(amount-.38)/.62);
            const ang=a+dir*(.83+.56*rand())+heading;
            const reach=(.43+.38*rand())*(1-.28*amount);
            const knuckle=root.clone().add(V(Math.cos(ang)*reach*.69,.08,Math.sin(ang)*reach*.69).multiplyScalar(S));
            const bud=root.clone().add(V(Math.cos(ang)*reach,.27+.23*rand(),Math.sin(ang)*reach).multiplyScalar(S));
            w.beam(root,knuckle,S*.043,groom.bark,S*.026);
            w.beam(knuckle,bud,S*.028,groom.bark,S*.009);
            tint.set('#748e72').lerp(lightTip,.21+.43*hue+.23*amount);
            groom.add('pinePad',bud.x,bud.y,bud.z,S*(z>70?.64+rand()*.35:.76+rand()*.4),ang,tint.clone(),.23*rand()-.12,.16*rand()-.04);
        }
    }
    // 迎风侧保留一两截折枝，不给枯枝铺针叶。
    if(hero&&rand()>.24){
        const q=spine[3],fork=at(q[0]-.57,q[1]+.37,q[2]-.28);
        wood([at(...q),fork,at(q[0]-.94,q[1]+.42,q[2]-.61)],[.081,.046,.012]);
        w.beam(fork,at(q[0]-.6,q[1]+.79,q[2]-.41),S*.035,groom.bark,S*.008);
    }
}

export function courtyardBamboo(w,groom){
    const shoreX=23.45,shoreZ=18.65;
    windPine(w,groom,shoreX,ground(shoreX,shoreZ)-.18,shoreZ,1.04,-.48);
    const culm=new T.MeshStandardMaterial({color:'#73794b',roughness:.77}),node=new T.MeshStandardMaterial({color:'#9d9b6d',roughness:.85});
    const green=new T.Color('#a7b482'),rand=randomSource(2943);
    // 让竹丛在院墙外沿扎根，给石巷和门口留出实际通行宽度。
    const pockets=dwellings.filter((_,i)=>i%3===1);
    const quayBank={x:25.4,z:10.75,w:.62,d:2.3,angle:-.24,y:ground(25.4,10.75)};
    for(const p of [...pockets,quayBank]){
        const a=p.angle||0,c=Math.cos(a),s=Math.sin(a),side=rand()>.5?1:-1;
        for(let k=0;k<12;k++){
            const u=side*(p.w*.5+.83+rand()*.53),v=(rand()-.5)*p.d*.88,x=p.x+c*u+s*v,z=p.z-s*u+c*v,y=ground(x,z);
            if(nearLane(x,z,.50)||y<(p===quayBank?.65:3)||Math.abs(y-p.y)>2.9)continue;
            const height=2.3+rand()*2.3,lean=rand()*.53+.10,theta=rand()*6.28;
            const pos=t=>V(x+Math.cos(theta)*lean*t*t,y-.13+height*t,z+Math.sin(theta)*lean*t*t);
            for(let j=0;j<7;j++){
                const t=j/7,q=pos(t),e=pos((j+1)/7),r=.046-.025*t;
                w.beam(q,e,r,culm,r-.0035);w.cyl(r+.007,r+.007,.041,node,q);
                if(j<3)continue;
                const az=theta+j*2.39,tip=e.clone().add(V(Math.cos(az)*.46,.24,Math.sin(az)*.46));
                w.beam(q,tip,.019,culm,.005);groom.add('bambooSpray',tip.x,tip.y,tip.z,.77+rand()*.29,-az,green);
            }
        }
    }
}

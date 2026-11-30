import * as T from 'three';
import {V} from './world.js';
import {ground,dwellings} from './mountain-city.js';
import {nearLane} from './hillside-lanes.js';
import {randomSource} from './strata-noise.js';

export function windPine(w,groom,x,y,z,S,heading){
    const rand=randomSource(Math.round(30000+x*41+z*17)),c=Math.cos(heading),s=Math.sin(heading);
    const at=(u,h,v)=>V(x+S*(u*c-v*s),y+S*h,z+S*(u*s+v*c));
    const spine=[[0,-.32,0],[-.23,.77,-.09],[.36,1.52,.12],[.22,2.28,.08],[1.04,3.08,-.15],[.81,3.69,.06],[1.25,4.22,.13]];
    function wood(points,radii){
        const path=new T.CatmullRomCurve3(points,false,'centripetal'),segments=(points.length-1)*4,geo=new T.TubeGeometry(path,segments,1,8,false),p=geo.attributes.position;
        for(let i=0;i<=segments;i++){
            const u=i/segments,mid=path.getPointAt(u),j=Math.min(radii.length-2,Math.floor(u*(radii.length-1))),a=u*(radii.length-1)-j,rad=S*T.MathUtils.lerp(radii[j],radii[j+1],a);
            for(let k=0;k<9;k++){const n=i*9+k,v=V().fromBufferAttribute(p,n).sub(mid).multiplyScalar(rad).add(mid);p.setXYZ(n,v.x,v.y,v.z);}
        }
        geo.computeVertexNormals();w.add(geo,groom.bark);
    }
    wood(spine.map(q=>at(...q)),[.25,.235,.19,.155,.11,.075,.025]);
    for(let j=0;j<4;j++){
        const a=j*1.59+.27;wood([at(0,.35,0),at(.44*Math.cos(a),.05,.44*Math.sin(a)),at(.86*Math.cos(a),-.16,.86*Math.sin(a))],[.13,.093,.012]);
    }
    const tint=new T.Color();
    for(let j=0;j<10;j++){
        const q=spine[2+Math.floor(j/2)],h=q[1],a=j*2.4+rand()*.48,reach=(1.95-j*.106)*(.82+.40*rand()),dx=Math.cos(a)*reach+.41,dz=Math.sin(a)*reach;
        const elbow=at(q[0]+dx*.46,h-.22,q[2]+dz*.47),tip=at(q[0]+dx,h+.23,q[2]+dz);
        wood([at(...q),elbow,tip],[.105*(1-j*.056),.057,.014]);
        for(let k=0;k<4;k++){
            const t=.29+k*.21,root=elbow.clone().lerp(tip,t),ang=a+(k%2?1:-1)*.90+heading;
            const bud=root.clone().add(V(Math.cos(ang)*.43,.19+rand()*.11,Math.sin(ang)*.43).multiplyScalar(S));
            w.beam(root,bud,S*.036,groom.bark,S*.009);
            tint.set(k%3?'#96ab8b':'#a6b497');
            groom.add('pinePad',bud.x,bud.y,bud.z,S*(.64+rand()*.27),ang,tint.clone(),rand()*.18-.09,rand()*.18-.09);
        }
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

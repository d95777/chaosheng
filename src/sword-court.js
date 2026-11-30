import * as T from 'three';
import {V,createWorld} from './world.js';
import {ground} from './mountain-city.js';

// 菱形剖面和脊线让法剑在不同角度各自接住天光。尺寸为场景中的陈设比例。
function blade(){
    const sections=[[0,.32,.11],[.34,.38,.145],[1.34,.24,.12],[2.75,.18,.08],[3.43,.009,.008]];
    const pos=[],uv=[],idx=[];
    for(let face=0;face<4;face++){
        const k=pos.length/3;
        for(const [y,w,d] of sections){
            const ring=[[w,0],[0,d],[-w,0],[0,-d]];
            for(const [n,i] of [[face,0],[(face+1)%4,1]]){pos.push(ring[n][0],y,ring[n][1]);uv.push(i,y/3.43);}
        }
        for(let j=0;j<sections.length-1;j++){const a=k+2*j;idx.push(a,a+2,a+1,a+1,a+2,a+3);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
function inlay(w,m,x,y,z,r,thickness=.021){
    w.add(new T.TorusGeometry(r,thickness,5,90),m,V(x,y,z),V(Math.PI/2,0,0));
}
export function swordCourt(scene,w,m,p){
    const cx=-22,cz=63,floor=11.16,geo=blade();
    for(let j=0;j<4;j++)w.cyl(4.9-j*.24,5.02-j*.24,.28,j%2?m.trim:m.stone,V(cx,10.18+j*.28,cz),72);
    w.cyl(4.16,4.18,.12,p.ink,V(cx,floor-.047,cz),72);
    for(const r of [1.05,2.45,3.64,3.83])inlay(w,p.gold,cx,floor+.036,cz,r);
    for(let i=0;i<8;i++){
        const a=i*Math.PI/4;
        for(let row=0;row<3;row++){
            const r=2.81+row*.21;
            const point=t=>V(cx+Math.cos(a)*r-Math.sin(a)*t,floor+.035,cz+Math.sin(a)*r+Math.cos(a)*t);
            if((i>>row)&1)w.beam(point(-.37),point(.37),.027,p.gold);
            else{w.beam(point(-.37),point(-.075),.027,p.gold);w.beam(point(.075),point(.37),.027,p.gold);}
        }
    }
    w.cyl(.80,1.04,.41,m.stone,V(cx,floor+.23,cz),8);w.cyl(.65,.82,.17,p.gold,V(cx,floor+.49,cz),8);
    // 西峰的剑碑立在独立岩座上；剑坛的七柄小剑则沿各自的环线悬行。
    const bx=-37,bz=-29,by=ground(bx,bz);
    w.cyl(1.55,2.13,1.05,m.rock,V(bx,by+.33,bz),7);
    w.cyl(1.12,1.52,.50,p.ridge,V(bx,by+1.01,bz),8);
    w.add(geo,p.ridge,V(bx,by+1.2,bz),V(0,-.25,-.08),V(3.1,4.7,3.5));
    w.tube([V(bx-1.65,by+2.1,bz),V(bx-.65,by+1.6,bz+.13),V(bx,by+1.7,bz+.2),V(bx+.8,by+1.65,bz+.26),V(bx+1.62,by+2.25,bz+.4)],.19,p.gold);
    const relic=new T.Group(),batch=createWorld(relic);
    const moonsteel=new T.MeshStandardMaterial({color:'#c2dbd9',metalness:.41,roughness:.27,emissive:'#518b87',emissiveIntensity:.34});
    batch.add(geo,moonsteel);
    for(const sign of [-1,1]){
        batch.tube([V(0,.37,.148*sign),V(-.072,.65,.119*sign),V(0,1.03,.139*sign),V(.045,1.42,.121*sign),V(0,2.73,.084*sign)],.019,p.jade);
    }
    batch.add(new T.OctahedronGeometry(.15),p.jade,V(0,.16,.12));
    batch.tube([V(-.66,.32,0),V(-.37,.11,.03),V(0,.02,.04),V(.38,.13,.03),V(.65,.34,0)],.073,p.gold);
    batch.cyl(.074,.095,.61,p.blue,V(0,-.30,0),10);batch.add(new T.OctahedronGeometry(.145),p.gold,V(0,-.67,0));batch.flush();
    const orbit=new T.Group();orbit.position.set(cx,floor,cz);scene.add(orbit);
    const blades=Array.from({length:7},(_,i)=>{const obj=relic.clone();obj.scale.setScalar(i===0?.87:.51);orbit.add(obj);return obj;});
    return t=>{
        for(let i=0;i<blades.length;i++){
            const a=(i-1)*Math.PI/3+t*.132,obj=blades[i];
            if(i===0){obj.position.set(0,2.03+.21*Math.sin(t*.80),0);obj.rotation.set(.035,t*.32,.03);continue;}
            obj.position.set(2.28*Math.cos(a),1.26+.27*Math.sin(t*.93+i),2.28*Math.sin(a));
            obj.rotation.order='YXZ';obj.rotation.set(.12+.05*Math.sin(t*.77+i),-a,.17);
        }
    };
}

import {windPine} from './coastal-plants.js';
import * as T from 'three';
import { V, fbm } from './world.js';

// 前景海角的树冠用独立的枫叶组成，分枝和叶片均留在世界坐标中。
export function plantHeadland(scene,world,materials,groom){
    let seed=9147;
    function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
    const between=(a,b)=>a+(b-a)*rand();
    const center=V(-2,0,82),sx=17,sz=11;
    const top=(x,z)=>{
        const dx=(x-center.x)/sx,dz=(z-center.z)/sz;
        return 23+3.6*fbm(x*.17,z*.16)-3.2*dx+1.8*dz-3.7*(dx*dx+dz*dz);
    };
    const pos=[],uv=[],idx=[],rings=46,segments=136;
    for(let j=0;j<=rings;j++){
        const t=j/rings;
        for(let i=0;i<=segments;i++){
            const a=i/segments*2*Math.PI;
            const lip=.91+.13*Math.sin(a*3+.5)+.05*Math.sin(a*7);
            const radius=t<.31?t/.31:1+.19*(t-.31)+.04*Math.sin(t*32+1.4*Math.cos(a*4));
            const x=center.x+Math.cos(a)*sx*lip*radius,z=center.z+Math.sin(a)*sz*lip*radius;
            const y=t<.31?top(x,z):top(x,z)-(t-.31)*41+2.8*(fbm(x*.7,t*14,z*.7)-.5)*Math.sin((t-.31)*Math.PI/.69);
            pos.push(x,y,z);uv.push(x*.16,y*.15+z*.08);
            if(j<rings&&i<segments){const k=j*(segments+1)+i;idx.push(k,k+1,k+segments+1,k+1,k+segments+2,k+segments+1);}
        }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();world.add(g,materials.rock);
    const bark=groom.bark;
    const colors=['#d1be80','#e7c381','#d29c65','#f2cd81','#c4c58d','#acc98d'].map(c=>new T.Color(c));
    function twig(start,dir,length,radius,level){
        const end=start.clone().addScaledVector(dir,length);
        const bend=start.clone().lerp(end,.52).add(V(between(-.15,.15)*length,.1*length,between(-.08,.08)*length));
        world.beam(start,bend,radius,bark,radius*.77);
        world.beam(bend,end,radius*.8,bark,radius*.58);
        if(level<2){
            const groupColor=Math.floor(rand()*colors.length);
            for(let j=0;j<4;j++){
                const t=(j+.6)/4,p=bend.clone().lerp(end,t),a=Math.atan2(dir.z,dir.x)+(j%2?1:-1)*between(.55,1.28);
                const tip=p.clone().add(V(Math.cos(a)*.29,between(.16,.39),Math.sin(a)*.29));
                world.beam(p,tip,.018,bark,.009);
                groom.add('leaves',tip.x,tip.y,tip.z,between(.53,.98),a,colors[groupColor],between(-.55,.16),between(-.34,.34));
            }
        }
        if(level===0)return;
        const azimuth=Math.atan2(dir.z,dir.x);
        for(const sign of [-1,1]){
            const a=azimuth+sign*between(.4,1.02);
            const next=V(Math.cos(a),between(.1,.83),Math.sin(a)).normalize();
            twig(sign<0?bend:end,next,length*between(.56,.79),radius*.61,level-1);
        }
    }
    for(const [x,z,size] of [[-4,80,1.22],[-10,82,1.05],[2,83,.88],[-7,77,1.02],[-11,86,.72],[-1,76,.7]]){
        if(x!==-11 && x!==-7){windPine(world,groom,x,top(x,z)-.08,z,size*1.48,2.68+.16*Math.sin(z));continue;}
        const root=V(x,top(x,z)-.35,z);
        const sweep=x===-7?1:-1;
        const topPoint=root.clone().add(V(sweep*2.16*size,7.85*size,.72*size));
        // 根颈和迎风侧的露根贴合岩顶，枝干从地表逐渐收细。
        for(let k=0;k<6;k++){
            const a=k*2.39996+x,dx=Math.cos(a)*size,dz=Math.sin(a)*size;
            const toe=V(x+1.38*dx,top(x+1.38*dx,z+1.38*dz)-.06,z+1.38*dz);
            const knee=V(x+.45*dx,top(x+.45*dx,z+.45*dz)+.12*size,z+.45*dz);
            world.beam(root.clone().add(V(0,.88*size,0)),knee,.31*size,bark,.19*size);
            world.beam(knee,toe,.21*size,bark,.027*size);
        }
        // 近岸主松沿风伸展，在回弯处发出横枝。用同一条骨架给分枝定位。
        const trunk=[root,...[[.23,1,.14],[1.03,2.52,.51],[.61,3.92,.63],
            [1.62,4.8,.38],[1.37,6.1,.33],[2.33,6.85,.44]].map(([u,h,v])=>
            root.clone().add(V(u*sweep,h,v).multiplyScalar(size))),topPoint];
        const axis=new T.CatmullRomCurve3(trunk),radii=[.56,.46,.39,.34,.27,.205,.14,.055];
        const bole=new T.TubeGeometry(axis,84,1,24,false),verts=bole.attributes.position;
        for(let i=0;i<=84;i++){
            const t=i/84,mid=axis.getPointAt(t),j=Math.min(6,Math.floor(t*7));
            const radius=size*T.MathUtils.lerp(radii[j],radii[j+1],t*7-j);
            for(let k=0;k<=24;k++){
                const n=i*25+k;
                const v=V().fromBufferAttribute(verts,n).sub(mid)
                    .multiplyScalar(radius*(1+.098*Math.sin(k*Math.PI*.25+t*6)+.067*Math.cos(k*Math.PI/6-t*3)+.022*Math.sin(k*Math.PI*.75+t*9))).add(mid);
                verts.setXYZ(n,v.x,v.y,v.z);
            }
        }
        bole.computeVertexNormals();world.add(bole,bark);
        for(let i=0;i<8;i++){
            const a=i*2.4+rand(),origin=axis.getPointAt(.46+i*.072);
            const slope=between(.35,.92)-(i<4?.47:.13);
            twig(origin,V(Math.cos(a)+.24*sweep,slope,Math.sin(a)).normalize(),
                size*between(2.8,4.4)*(i===0?1.32:1-.043*i),.18*size,3);
        }
    }
    // 裸岩之间的背风土窝，使用一批按地表高度种植的草簇。
    const sage=new T.Color('#acbe88'),gold=new T.Color('#e5ce91'),brush=new T.Color('#aebc92');
    for(let i=0;i<3700;i++){
        const x=center.x+between(-sx,sx),z=center.z+between(-sz,sz);
        const radial=((x-center.x)/sx)**2+((z-center.z)/sz)**2;
        if(radial>.68)continue;
        const cover=fbm(x*.24,z*.24,12);
        if(cover<.38||rand()>(cover-.31)*3.2)continue;
        const y=top(x,z)-.07,h=between(.53,1.02)*(.64+.66*cover);
        groom.add(rand()<.17?'oats':'grass',x,y,z,h,rand()*6.28,sage.clone().lerp(gold,.22+.49*rand()));
        if(cover>.53&&rand()<.035)groom.add('brush',x,y,z,between(.72,1.36),rand()*6.28,brush);
    }
}

import {rainStone} from './rain-stone.js';
import * as T from 'three';
import {lanes,station} from './hillside-lanes.js';
import {noise,smooth,randomSource} from './strata-noise.js';

const mix=T.MathUtils.lerp;
function pavingStone(){
    const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.88});
    m.onBeforeCompile=s=>{
        s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 flagPosition;')
            .replace('#include <begin_vertex>','#include <begin_vertex>\nflagPosition=position;');
        s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
            varying vec3 flagPosition;
            float paveHash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+31.32);return fract((q.x+q.y)*q.z);}
            float paveNoise(vec2 p){vec2 a=floor(p),v=fract(p);v=v*v*(3.-2.*v);
                return mix(mix(paveHash(a),paveHash(a+vec2(1,0)),v.x),mix(paveHash(a+vec2(0,1)),paveHash(a+1.),v.x),v.y);}`)
            .replace('#include <color_fragment>',`#include <color_fragment>
                vec2 q=flagPosition.xz+.37*flagPosition.y;
                float mineral=paveNoise(q*2.2),vein=paveNoise(vec2(q.x+q.y*.61,q.y*.18)*12.+mineral*2.3);
                float grit=(paveNoise(q*61.)-.5)*(1.-smoothstep(.007,.03,length(fwidth(q))));
                diffuseColor.rgb*=.85+.23*mineral+.16*grit+.06*smoothstep(.76,.91,vein);`);
    };return rainStone(m);
}
function batch(){
    const pos=[],color=[],idx=[];
    function vertex(p,c,shade){pos.push(...p);color.push(c.r*shade,c.g*shade,c.b*shade);}
    function flag(poly,c,thickness){
        const center=[0,0,0];for(const p of poly)for(let j=0;j<3;j++)center[j]+=p[j]/poly.length;
        const k=pos.length/3,n=poly.length;
        vertex(center,c,1.018);
        for(const [inset,lower,shade] of [[.10,.0,1.0],[.017,.025,.89],[.023,thickness,.73]]){
            for(const p of poly)vertex([mix(p[0],center[0],inset),p[1]-lower,mix(p[2],center[2],inset)],c,shade);
        }
        for(let j=0;j<n;j++){
            const a=k+1+j,b=k+1+(j+1)%n;
            idx.push(k,b,a,a,b,b+n,a,b+n,a+n,a+n,b+n,b+2*n,a+n,b+2*n,a+2*n);
        }
    }
    function finish(world,material){
        const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.setIndex(idx);
        const flat=g.toNonIndexed();flat.computeVertexNormals();world.add(flat,material);flat.dispose();g.dispose();
    }
    return {flag,finish};
}
function doorway(h){
    const u=-.15*h.bw*.89,v=h.bd*.435+.016,x=h.x+h.c*u+h.s*v,z=h.z-h.s*u+h.c*v;
    return {h,x,z,d:h.roadD+(x-h.x)*h.land.tx+(z-h.z)*h.land.tz};
}
function crossSection(road,p,d,doors,ground){
    const normal=[-p.tz,p.tx],widths=[];
    for(const sign of [-1,1]){
        const base=road.width*.41,edgeX=p.x+normal[0]*base*sign,edgeZ=p.z+normal[1]*base*sign;
        const flank=ground(edgeX+normal[0]*sign*.55,edgeZ+normal[1]*sign*.55);
        const weather=noise(edgeX*.39,edgeZ*.36,11);
        const cut=.14*smooth(-.32,.32,flank-p.y);
        let half=base+.39*(weather-.5)+.12*Math.sin(d*.39+sign)-cut;
        for(const door of doors){
            if(door.h.side!==sign)continue;
            const f=1-smooth(.72,2.35,Math.abs(d-door.d));
            half=mix(half,road.width*.5+Math.min(.68,door.h.porch*.53),f);
        }
        widths.push(half);
    }
    return {...p,d,widths,at(u,y){const off=mix(-widths[0],widths[1],u);return [p.x+normal[0]*off,y,p.z+normal[1]*off];}};
}
export function paveLanes(world,skirt,homes,foot,ground){
    const flags=batch(),material=pavingStone(),rand=randomSource(40671);
    const palette=['#92948b','#a19c8b','#999987','#969c97','#898f89','#aaa48f'].map(c=>new T.Color(c));
    const baseTint=new T.Color('#676b5f');
    const verge=[],vergeColor=[],vergeIndex=[];
    const soil=new T.Color('#726e5e'),moss=new T.Color('#72785f'),gravel=new T.Color('#959287');
    function shoulder(a,b,y0,y1,side){
        const k=verge.length/3,u=side<0?0:1;
        for(const [p,y] of [[a,y0],[b,y1]]){
            const [x,,z]=p.at(u,y),nx=-p.tz*side,nz=p.tx*side;
            const damp=noise(x*.42,z*.42,24),height=ground(x+.39*nx,z+.39*nz);
            const shelf=1-smooth(.32,1.18,y-height);
            const spread=.055+(.10+.52*damp)*shelf;
            const xx=x+nx*spread,zz=z+nz*spread;
            const middle=[x+nx*spread*.44,y-.10-.065*(1-damp),z+nz*spread*.44];
            const color=soil.clone().lerp(moss,.86*smooth(.35,.71,damp));
            verge.push(x-nx*.04,y-.06,z-nz*.04,...middle,xx,Math.min(y-.12,ground(xx,zz)-.035),zz);
            for(const c of [gravel.clone().lerp(color,.67),color,color.clone().multiplyScalar(.86)])vergeColor.push(c.r,c.g,c.b);
        }
        for(let i=0;i<2;i++){
            const a=k+i,b=a+3;
            if(side<0)vergeIndex.push(a,b,a+1,b,b+1,a+1);
            else vergeIndex.push(a,a+1,b,b,a+1,b+1);
        }
    }
    const trunk=lanes[0],lowerLane=lanes[2];
    const fork=trunk.segs.filter(s=>Math.hypot(s.a.x-lowerLane.segs[0].a.x,s.a.z-lowerLane.segs[0].a.z)<11);
    for(const road of lanes){
        // 港巷先和上街共用一块平缓的路口，出岔后再逐级消化高差。
        function gradeAt(d){
            const p=station(road,d);
            if(road!==lowerLane||d>4.8)return p;
            let dist=Infinity,trunkY=p.y;
            for(const seg of fork){
                const u=T.MathUtils.clamp(((p.x-seg.a.x)*seg.dx+(p.z-seg.a.z)*seg.dz)/seg.len**2,0,1);
                const delta=Math.hypot(p.x-seg.a.x-u*seg.dx,p.z-seg.a.z-u*seg.dz);
                if(delta<dist){dist=delta;trunkY=mix(seg.a.y,seg.b.y,u);}
            }
            const sill=trunkY-.078-.48*Math.max(0,dist-trunk.width*.52);
            p.y=mix(p.y,Math.max(p.y,sill),1-smooth(2.65,4.8,d));return p;
        }
        const doors=homes.filter(h=>h.road===road).map(doorway);
        const section=d=>crossSection(road,gradeAt(d),d,doors,ground);
        const rows=[];let a=section(0);
        while(a.d<road.length-.00001){
            const ahead=gradeAt(Math.min(road.length,a.d+.82)),grade=Math.abs(ahead.y-a.y)/Math.max(.01,Math.min(.82,road.length-a.d));
            const length=Math.min(.72+rand()*.39,(.124+.035*rand())/Math.max(.08,grade));
            let end=Math.min(road.length,a.d+length);
            if(road.length-end<.12)end=road.length;
            const b=section(end),bank=Math.round((a.y+b.y)*.5/.04)*.04;
            const flight=smooth(.11,.28,grade);
            const y0=mix(a.y,bank,flight)+.025,y1=mix(b.y,bank,flight)+.025;
            rows.push({a,b,y0,y1});
            const left=a.at(0,y0),right=a.at(1,y0),farLeft=b.at(0,y1),farRight=b.at(1,y1);
            // 路床垫住石板，在坡肩外侧一直收至采样地形。
            const groundPoly=[left,farLeft,farRight,right].map(p=>[p[0],p[2]]);
            skirt(world,foot,groundPoly,(y0+y1)*.5-.075);
            shoulder(a,b,y0,y1,-1);shoulder(a,b,y0,y1,1);
            const count=grade>.32&&rand()<.44?1:(Math.max(...a.widths)>1.22||rand()<.31?3:2);
            const split=[0];
            for(let i=1;i<count;i++)split.push((i+(.5-rand())*.48)/count);
            split.push(1);
            const splitsEnd=split.map((u,i)=>i&&i<count?u+(rand()-.5)*.11:u);
            for(let i=0;i<count;i++){
                const c=palette[Math.floor(rand()*palette.length)].clone();
                c.lerp(baseTint,.31*noise(a.x*.22,a.z*.23,5));
                const corners=[a.at(split[i],y0),b.at(splitsEnd[i],y1),b.at(splitsEnd[i+1],y1),a.at(split[i+1],y0)];
                // 石角小面积崩缺，缝内能看见下方深色垫层。
                const pts=[];
                for(let j=0;j<4;j++){
                    const p=corners[j],prev=corners[(j+3)%4],next=corners[(j+1)%4],clip=.027+rand()**2*.11;
                    pts.push(p.map((v,k)=>mix(v,prev[k],clip)),p.map((v,k)=>mix(v,next[k],clip*.85)));
                }
                flags.flag(pts,c,.18);
            }
            a=b;
        }
        for(const door of doors){
            const {h,x,z,d}=door,row=rows.find(r=>d<=r.b.d)||rows.at(-1),sectionAt=section(d);
            const laneY=mix(row.y0,row.y1,T.MathUtils.clamp((d-row.a.d)/(row.b.d-row.a.d),0,1));
            const half=sectionAt.widths[h.side>0?1:0]-.09;
            const bx=sectionAt.x-sectionAt.tz*h.side*half,bz=sectionAt.z+sectionAt.tx*h.side*half;
            const top=h.y+.23,steps=Math.max(2,Math.ceil((top-laneY)/.16));
            for(let i=0;i<steps;i++){
                const t=i/steps,next=(i+1)/steps,y=mix(laneY,top,next),point=(s,side)=>{
                    const w=mix(.70+h.porch*.13,.57,s);
                    return [mix(bx,x,s)+h.c*w*side,y,mix(bz,z,s)-h.s*w*side];
                };
                const poly=[point(t,-1),point(next,-1),point(next,1),point(t,1)];
                const winding=poly.reduce((sum,p,j)=>{const q=poly[(j+1)%4];return sum+p[0]*q[2]-q[0]*p[2];},0);
                if(winding<0)poly.reverse();
                skirt(world,foot,poly.map(p=>[p[0],p[2]]),y-.084);
                flags.flag(poly,palette[(i+steps)%palette.length],.145);
            }
        }
    }
    flags.finish(world,material);
    const bank=new T.BufferGeometry();
    bank.setAttribute('position',new T.Float32BufferAttribute(verge,3));bank.setAttribute('color',new T.Float32BufferAttribute(vergeColor,3));
    bank.setIndex(vergeIndex);bank.computeVertexNormals();world.add(bank,material);bank.dispose();
}

import * as T from 'three';
import {noise,randomSource,smooth} from './strata-noise.js';

// 跨越不平岩面的基础以乱石逐层找平；第二纹理坐标记录距实际岩面的高度。
export function footingMaterial(){
    const m=new T.MeshStandardMaterial({color:'#9b9684',roughness:.97});
    m.onBeforeCompile=shader=>{
        shader.vertexShader=shader.vertexShader.replace('#include <common>',
            '#include <common>\nvarying vec3 posStone; varying float clearance; varying float alongWall;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nposStone=position;clearance=uv.y;alongWall=uv.x;');
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        varying vec3 posStone;varying float clearance;varying float alongWall;
        float salt(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float grain(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(salt(i),salt(i+vec2(1.,0.)),f.x),mix(salt(i+vec2(0.,1.)),salt(i+1.),f.x),f.y);}
        `).replace('#include <color_fragment>',`#include <color_fragment>
        vec3 p=posStone;vec2 uvw=vec2(alongWall,p.y);
        float grit=grain(uvw*9.3),wash=grain(p.xz*.54+vec2(0.,p.y*.37));
        float rowY=p.y*3.3+.33*grain(uvw*vec2(1.13,.29))+.12*grit;
        float row=floor(rowY),u=alongWall*(1.45+.66*salt(vec2(row,3.)))+salt(vec2(row,14.))*6.+.12*grain(uvw*1.8);
        float id=salt(vec2(floor(u),row));vec2 f=fract(vec2(u,rowY));vec2 d=min(f,1.-f);
        float seam=min(d.x,d.y*.78);
        float joint=1.-smoothstep(.010,.054,seam);
        float foot=(1.-smoothstep(.16,1.8+wash,clearance))*(.35+.55*wash);
        diffuseColor.rgb*=mix(vec3(.70,.76,.79),vec3(1.10,1.02,.91),id)*(.79+.14*grit+.24*wash)*(1.-.43*joint);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.48,.57,.43),foot);
        `);
    };
    return m;
}
function slab(world,m,x,y,z,rx,ry,rz,angle,seed){
    const rand=randomSource(seed),n=8+Math.floor(rand()*3),pos=[],idx=[],u=[];
    const rim=Array.from({length:n},(_,i)=>{
        const a=2*Math.PI*(i+.28*(rand()-.5))/n;
        return [Math.cos(a)*(.77+.29*rand()),Math.sin(a)*(.80+.25*rand()),rand()];
    });
    for(let j=0;j<4;j++)for(let i=0;i<n;i++){
        const [a,b,k]=rim[i],radius=[.70,1,.95,.57][j];
        const h=[-.8,-.19,.29,.64][j]+a*.22+b*.10+.26*(k-.5);
        pos.push(a*rx*radius+(j-1)*rx*.043,h*ry,b*rz*radius);u.push(a,b);
        if(j<3){const q=j*n+i,r=j*n+(i+1)%n;idx.push(q,q+n,r,q+n,r+n,r);}
    }
    const center=pos.length/3;pos.push(.13*rx,.78*ry,.04*rz);u.push(0,0);
    for(let i=0;i<n;i++)idx.push(center,3*n+(i+1)%n,3*n+i);
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));
    g.setIndex(idx);g.computeVertexNormals();world.add(g,m,new T.Vector3(x,y,z),new T.Vector3(.04,angle,.08));g.dispose();
}

export function fitCurtains(world,mat,ground,skirt,foot){
    const rand=randomSource(3718);
    // 在门洞与崖角之间分别起墙。大段岩肋本身充当天然屏障。
    const reaches=[
        [[-11.5,25,12],[-12.8,25.9,11.25],[-14.8,26.1,10.2],[-16.1,25.2,9.8]],
        [[-17.9,23.9,10.4],[-19.1,23.4,11.1],[-20.8,21.2,12.1],[-20,20,12.25]],
        [[-20.8,19.7,12.4],[-22.5,18.2,12.1],[-23.4,14.9,11.85],[-25,12.3,13.4],[-24.1,9.5,14.4]],
        [[-4.5,25,12],[-3.5,25.7,11.15],[-1.9,26.1,10],[-.1,26.4,9.3],[1.7,25.8,9.8]],
        [[3.6,26.4,10.5],[5.5,25.5,11],[6.8,24.3,11.65],[6.1,23.3,12.2]],
        [[6.8,22.7,12.2],[8.1,22.0,11.5],[9.1,20.2,11.7],[11.1,18.3,12.3]]
    ];
    for(const points of reaches){
        const curve=new T.CatmullRomCurve3(points.map(([x,z,y])=>new T.Vector3(x,y,z)));
        const count=Math.ceil(curve.getLength()/.66);
        const sample=t=>{
            const p=curve.getPointAt(t),v=curve.getTangentAt(t),n=Math.hypot(v.x,v.z);
            return {x:p.x,z:p.z,y:p.y,nx:-v.z/n,nz:v.x/n};
        };
        let tooth=rand();
        for(let i=0;i<count;i++){
            const a=sample(i/count),b=sample((i+1)/count),p=sample((i+.5)/count);
            const run=Math.hypot(a.x-b.x,a.z-b.z),y=Math.round((p.y+.68)*4)/4;
            // 墙顶低于裸岩时在岩体内结束，靠岩端不再加垛。
            const rock=ground(p.x,p.z);if(rock>y+.16)continue;
            const inset=.60+.20*noise(p.x*.36,p.z*.4,2);
            const edge=(k,width,sign)=>[k.x+k.nx*width*sign,k.z+k.nz*width*sign];
            const corners=[edge(a,inset,-1),edge(b,inset,-1),edge(b,inset,1),edge(a,inset,1)];
            skirt(world,foot,corners,y);
            const angle=Math.atan2(b.x-a.x,b.z-a.z);
            if(rock>y-.13)continue;
            world.box(inset*2+.16,.15,run+.05,mat.trim,new T.Vector3(p.x,y+.06,p.z),angle);
            tooth-=run;
            if(tooth<=0&&rock<y-.30){
                const length=.52+.41*rand(),h=.34+.19*rand();
                world.box(inset*1.25,h,length,foot,new T.Vector3(p.x,y+.13+h*.5,p.z),angle);
                tooth=length+.57+.62*rand();
            }
        }
    }
}
export function rubbleContacts(world,mat,ground,sites){
    const rand=randomSource(6913);
    for(const p of sites){
        const corners=[[-p.w*.49,0],[p.w*.49,0],[0,-p.d*.49],[0,p.d*.49]];
        const ranked=corners.map(([a,b])=>{
            const x=p.x+p.c*a+p.s*b,z=p.z-p.s*a+p.c*b;
            return {x,z,drop:p.y-ground(x,z),a,b};
        }).filter(k=>!p.land||k.b<p.d*.4).sort((a,b)=>b.drop-a.drop);
        if(!ranked.length||ranked[0].drop<.62)continue;
        const edge=ranked[0],dx=edge.x-p.x,dz=edge.z-p.z,l=Math.hypot(dx,dz);
        const angle=Math.atan2(-dx,dz),rx=Math.min(2.7,Math.max(1.0,l*.80)),ry=Math.min(2.1,edge.drop*.55);
        for(let j=0;j<3;j++){
            const across=(j-1)*rx*.73,dist=.32+j*.13;
            const x=edge.x+(dx*dist-dz*across)/l,z=edge.z+(dz*dist+dx*across)/l;
            slab(world,mat.rock,x,ground(x,z)-.12,z,rx*(.6+.23*rand()),ry*(.7+.46*rand()),.85+.25*rand(),angle,Math.round(rand()*9e6));
        }
    }
    // 崩落物沿几条断裂的坡脚积聚，顺岩层走向斜插入山面。
    for(const [x,z,span] of [[-72,-8,15],[-50,-18,11],[46,-25,12],[55,-34,10],[-18,25,4],[3,27,4]]){
        for(let i=0;i<24;i++){
            const u=(rand()-.5)*span*2,v=(rand()-.5)*span*.45,xx=x+u,zz=z+.27*u+v,h=ground(xx,zz);
            const grade=Math.hypot(ground(xx+.6,zz)-ground(xx-.6,zz),ground(xx,zz+.6)-ground(xx,zz-.6))/1.2;
            if(h<.0||grade>1.25)continue;
            const size=.22+rand()**2*Math.min(2.5,span*.24);
            slab(world,mat.rock,xx,h-.08,zz,size*1.34,size*.67,size*.69,-.32+(rand()-.5)*.6,Math.round(rand()*9e6));
        }
    }
}

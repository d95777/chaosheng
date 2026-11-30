import * as T from 'three';
import {bridgeLevel} from './tide-bridge.js';
import {smooth} from './strata-noise.js';

// 山门、岩肩折返台和殿前仪阶共用一条中心线；坐标依次为东、南、标高、半宽。
const knots=[
    [-8,25.4,11.63,2.18],[-8,21.7,12.05,1.82],[-9.6,17.8,12.82,1.52],
    [-10.9,14.1,13.75,1.40],[-11.3,12.4,14.25,1.46],[-9.75,11.25,15.10,1.48],
    [-3.1,9.15,18.26,1.54],[-.80,8.55,19.30,1.66],[.68,7.60,19.60,1.80],
    [.72,6.60,19.60,1.82],[-.72,5.63,19.72,1.55],[-5.8,4.40,22.06,1.52],
    [-6.35,2.3,23.28,1.50],[-5,.23,24.70,1.64],[-5,-2.10,25.95,1.84],[-5,-7.52,30.02,2.35]
];
const mix=(a,b,t)=>a+(b-a)*t;
const lerp=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
const points=[knots[0]];
for(let i=1;i<knots.length-1;i++){
    const a=lerp(knots[i],knots[i-1],.19),b=knots[i],c=lerp(b,knots[i+1],.19);
    for(let j=0;j<=5;j++){
        const t=j/5;
        points.push(lerp(lerp(a,b,t),lerp(b,c,t),t));
    }
}
points.push(knots.at(-1));
let length=0;
const segments=points.slice(1).map((b,i)=>{
    const a=points[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),start=length;
    length+=len;
    return {a,b,dx,dz,len,start,nx:-dz/len,nz:dx/len};
});
function station(d){
    const s=segments.find(s=>d<=s.start+s.len)||segments.at(-1);
    const t=Math.min(1,Math.max(0,(d-s.start)/s.len));
    const [x,z,y,w]=lerp(s.a,s.b,t);
    // 横断面切线取相邻两点的方向，避免折返处台阶两侧撕开。
    const index=segments.indexOf(s),prev=segments[Math.max(0,index-1)],next=segments[Math.min(segments.length-1,index+1)];
    const ax=mix((s.nx+prev.nx)*.5,(s.nx+next.nx)*.5,t),az=mix((s.nz+prev.nz)*.5,(s.nz+next.nz)*.5,t),n=Math.hypot(ax,az);
    return {x,z,y,w,nx:ax/n,nz:az/n};
}
const sections=Math.ceil(length/.32);
const treadRows=Array.from({length:sections},(_,i)=>{
    const a=station(length*i/sections),b=station(length*(i+1)/sections);
    const mid=station(length*(i+.5)/sections),y=Math.round(mid.y/.14)*.14;
    const split=.18*Math.sin(i*2.4);
    const edge=(p,offset)=>[p.x+p.nx*offset,p.z+p.nz*offset];
    const flags=[[-1,split],[split,1]].map(([l,r])=>polygon([
        edge(a,l*a.w+.008),edge(b,l*b.w+.008),edge(b,r*b.w-.008),edge(a,r*a.w-.008)]));
    const points=flags.flat();
    return {flags,y,left:Math.min(...points.map(p=>p[0])),right:Math.max(...points.map(p=>p[0])),
        near:Math.min(...points.map(p=>p[1])),far:Math.max(...points.map(p=>p[1]))};
});
function inTriangle(x,z,a,b,c){
    const ab=(x-a[0])*(b[1]-a[1])-(z-a[1])*(b[0]-a[0]);
    const bc=(x-b[0])*(c[1]-b[1])-(z-b[1])*(c[0]-b[0]);
    const ca=(x-c[0])*(a[1]-c[1])-(z-c[1])*(a[0]-c[0]);
    return (ab>=0&&bc>=0&&ca>=0)||(ab<=0&&bc<=0&&ca<=0);
}
export function treadHeight(x,z,fallback){
    let highest=-Infinity;
    for(const row of treadRows){
        if(x<row.left||x>row.right||z<row.near||z>row.far)continue;
        for(const [a,b,c,d] of row.flags){
            if(inTriangle(x,z,a,b,c)||inTriangle(x,z,a,c,d))highest=Math.max(highest,row.y);
        }
    }
    return Number.isFinite(highest)?highest:fallback;
}
export const ascentLength=length;
export const overlookStation=segments.reduce((best,s)=>
    Math.hypot(s.a[0]-.72,s.a[1]-7.22)<Math.hypot(best.a[0]-.72,best.a[1]-7.22)?s:best,segments[0]).start;
export function stairPoint(distance,side=0){
    if(distance<0){
        const z=25.4-distance,y=bridgeLevel(z);return {x:-8+side,z,y,floor:y,nx:1,nz:0};
    }
    const d=Math.min(length,distance),p=station(d);
    const index=Math.min(sections-1,Math.floor(d*sections/length));
    const x=p.x+p.nx*side,z=p.z+p.nz*side;
    return {...p,x,z,floor:treadHeight(x,z,treadRows[index].y)};
}
export function ascentSample(x,z){
    let best=Infinity,y=0,w=0;
    for(const s of segments){
        const u=x-s.a[0],v=z-s.a[1],t=Math.min(1,Math.max(0,(u*s.dx+v*s.dz)/(s.len*s.len)));
        const sq=(u-t*s.dx)**2+(v-t*s.dz)**2;
        if(sq<best){best=sq;y=mix(s.a[2],s.b[2],t);w=mix(s.a[3],s.b[3],t);}
    }
    return {d:Math.sqrt(best),y,w};
}
export function ascentReservations(){
    const pads=[];
    for(let d=0;d<length;d+=1.75){
        const a=station(d),yaw=Math.atan2(-a.nz,a.nx);
        pads.push({x:a.x,z:a.z,w:2*a.w+.48,d:2.20,c:Math.cos(yaw),s:Math.sin(yaw)});
    }
    return pads;
}
export function carveAscent(x,z,h){
    if(x< -15||x>5||z< -10||z>29)return h;
    const p=ascentSample(x,z),edge=p.d-p.w;
    return mix(Math.min(Math.max(h,p.y-1.45),p.y-.41),h,smooth(.08,1.6,edge));
}
const border=(p,offset)=>[p.x+p.nx*offset,p.z+p.nz*offset];
// 沿两侧分别砌墙。石板只做自身的厚度，岩脚以下不再叠加内部接缝。
function risers(w,material,ground,stations,levels){
    for(const side of [-1,1]){
        const vertices=[],uv=[],indices=[],outer=[];
        let distance=0;
        for(const [i,p] of stations.entries()){
            const [x,z]=border(p,side*(p.w-.04));
            const [bx,bz]=border(p,side*(p.w+.09));
            if(i)distance+=Math.hypot(x-outer[i-1].x,z-outer[i-1].z);
            outer.push({x,z,bx,bz,bottom:ground(bx,bz)-.23,distance});
        }
        for(let i=0;i<levels.length;i++){
            const top=levels[i]-.13;
            for(const v of [outer[i],outer[i+1]]){
                const bottom=Math.min(v.bottom,top-.07);
                vertices.push(v.x,top,v.z,v.bx,bottom,v.bz);
                uv.push(v.distance,top-bottom,v.distance,0);
            }
            const k=4*i;
            if(side===-1)indices.push(k,k+2,k+1,k+2,k+3,k+1);
            else indices.push(k,k+1,k+2,k+2,k+1,k+3);
        }
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
        geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);
        geo.computeVertexNormals();w.add(geo,material);geo.dispose();
    }
}
function flag(w,mat,corners,top,thick,midDistance){
    const a=polygon(corners),v=[],idx=[],uv=[];
    for(const [x,z] of a){
        v.push(x,top,z,x,top-thick,z);
        // 两块踏石共用横向坐标，让磨痕跨过石缝连续。
        const edge=ascentSample(x,z),s=station(midDistance);
        const u=((x-s.x)*s.nx+(z-s.z)*s.nz)/edge.w;
        uv.push(u,1,u,0);
    }
    idx.push(0,4,2,0,6,4);
    for(let j=0;j<4;j++){const i=j*2,k=(i+2)%8;idx.push(i,k,i+1,k,k+1,i+1);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);const faces=g.toNonIndexed();faces.computeVertexNormals();w.add(faces,mat);faces.dispose();g.dispose();
}
function polygon(points){
    let area=0;
    for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];area+=a[0]*b[1]-a[1]*b[0];}
    return area>0?points:points.reverse();
}
export function buildAscent(w,m,ground,skirt,foot){
    const treads=['#a39d90','#b2ac9e','#a7a79a','#aca697'].map(color=>new T.MeshStandardMaterial({color,roughness:.93}));

    for(const mat of treads){
        mat.onBeforeCompile=s=>{
            s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 slabPosition; varying vec2 treadUV;')
                .replace('#include <begin_vertex>','#include <begin_vertex>\nslabPosition=position; treadUV=uv;');
            s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 slabPosition; varying vec2 treadUV;')
                .replace('#include <color_fragment>',`#include <color_fragment>
                    vec2 stone=slabPosition.xz+slabPosition.y*vec2(.0,1.7);
                    float seam=sin(dot(stone,vec2(5.5,12.8))+2.4*sin(stone.x*2.73)+sin(stone.y*5.7));
                    float vein=pow(.5+.5*seam,12.);
                    float grains=fract(sin(dot(floor(stone*115.),vec2(12.9898,78.233)))*43758.5453)-.5;
                    grains*=1.-smoothstep(.002,.018,length(fwidth(stone)));
                    float streak=sin(slabPosition.z*3.8+sin(slabPosition.x*2.6));
                    float polish=(1.-smoothstep(.18,.88,abs(treadUV.x+.075*streak)))*treadUV.y;
                    float fleck=sin(dot(slabPosition.xz,vec2(79.,57.)))*sin(dot(slabPosition.xz,vec2(37.,69.)));
                    diffuseColor.rgb*=(.87+.13*polish+.026*fleck+.046*vein+.075*grains);`)
                .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor-=.32*polish;');
        };
        mat.customProgramCacheKey=()=>'walked-stone';
    }
    const stations=Array.from({length:sections+1},(_,i)=>station(length*i/sections));
    const levels=[];
    let previous=null,priorSide=0;
    for(let i=0;i<sections;i++){
        const a=stations[i],b=stations[i+1],mid=station(length*(i+.5)/sections);
        const {y,flags}=treadRows[i];
        levels.push(y);
        for(const [j,corners] of flags.entries()){
            const thick=.19+Math.max(0,y-(levels[i-1]??y));
            flag(w,treads[(i+j)%4],corners,y,thick,length*(i+.5)/sections);
        }
        if(i%5)continue;
        const formal=mid.z<-1.5;
        const options=formal?[-1,1]:[1,-1];
        let next=null,side=0;
        for(const sign of options){
            const [x,z]=border(mid,sign*(mid.w-.14)),[ox,oz]=border(mid,sign*(mid.w+.56));
            if(!formal&&y-ground(ox,oz)<.75)continue;
            const base=new T.Vector3(x,y,z);
            w.cyl(.105,.17,.80,foot,base.clone().add(new T.Vector3(0,.40,0)),8);
            w.cyl(.18,.135,.14,m.trim,base.clone().add(new T.Vector3(0,.81,0)),8);
            if(formal){const [x2,z2]=border(a,sign*(a.w-.14));w.box(.19,.18,.60,foot,new T.Vector3(x2,y+.14,z2),Math.atan2(-mid.nz,mid.nx));}
            if(!next){next=base.add(new T.Vector3(0,.66,0));side=sign;}
        }
        if(previous&&next&&priorSide===side&&previous.distanceTo(next)<2.4)w.beam(previous,next,.055,m.wood);
        previous=next;priorSide=side;
    }
    risers(w,foot,ground,stations,levels);
    // 折返外侧的一小块岩肩铺成望海平台，栏杆只围向海的三面。
    const ledge=[[1.45,7.80],[1.63,6.25],[3.16,6.18],[4.18,6.80],[4.05,7.95],[3.06,8.50]];
    skirt(w,foot,polygon(ledge.slice()),19.60);
    const tops=ledge.slice(2).map(([x,z])=>new T.Vector3(x,20.43,z));
    for(const t of tops)w.cyl(.10,.16,.82,m.trim,t.clone().add(new T.Vector3(0,-.41,0)),8);
    for(let j=1;j<tops.length;j++){w.beam(tops[j-1],tops[j],.066,m.wood);w.beam(tops[j-1].clone().add(new T.Vector3(0,-.36,0)),tops[j].clone().add(new T.Vector3(0,-.36,0)),.038,m.wood);}
}

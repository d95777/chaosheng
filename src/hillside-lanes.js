import * as T from 'three';
import {smooth} from './strata-noise.js';

function lane(points,width){
    const curve=new T.CatmullRomCurve3(points.map(([x,z,y])=>new T.Vector3(x,y,z)));
    const n=Math.ceil(curve.getLength()/.7),samples=curve.getSpacedPoints(n);
    const segs=[];let length=0;
    for(let i=1;i<samples.length;i++){
        const a=samples[i-1],b=samples[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
        segs.push({a,b,dx,dz,len,start:length});length+=len;
    }
    return {width,segs,length,minX:Math.min(...samples.map(p=>p.x))-13,maxX:Math.max(...samples.map(p=>p.x))+13,
        minZ:Math.min(...samples.map(p=>p.z))-13,maxZ:Math.max(...samples.map(p=>p.z))+13};
}
export const lanes=[
    lane([[-8.6,19,12.4],[-3.5,18.5,12.65],[3.7,16.8,13.4],[9,11.2,15.4],[12.4,6.2,17.1],
        [16.6,2.8,18.75],[20.3,-2.4,20.1],[23.5,-8.7,21.8],[22,-16.2,24],[15,-21.6,26],[5,-25,27.8]],2.25),
    lane([[-8.7,14.8,13.1],[-15.1,14,14.2],[-19.8,11.7,15.3],[-21.65,6.0,16.6],
        [-27.1,2.3,18],[-27.6,-3.9,19.4],[-22.8,-9.7,21.2],[-19.2,-15.3,23.4],[-18.1,-22.9,25.7],[-14.3,-26.6,27.2]],1.93),
    lane([[5.4,15.5,13.85],[8,17.7,12.4],[8.9,21.8,10.6],[11.2,24.2,9.1],[15.8,24.2,7.3],
        [19.2,21.5,5.6],[21.3,17.5,4.25],[23.8,15.1,3.05],[26.9,13.8,1.28]],1.83)
];
function at(s,t){
    return {x:s.a.x+s.dx*t,z:s.a.z+s.dz*t,y:s.a.y+(s.b.y-s.a.y)*t,tx:s.dx/s.len,tz:s.dz/s.len};
}
export function station(road,d){
    const s=road.segs.find(s=>s.start+s.len>=d)||road.segs.at(-1);
    return at(s,Math.max(0,Math.min(1,(d-s.start)/s.len)));
}
function nearest(road,x,z){
    let d2=Infinity,level=0;
    for(const s of road.segs){
        const u=x-s.a.x,v=z-s.a.z,t=Math.min(1,Math.max(0,(u*s.dx+v*s.dz)/(s.len*s.len)));
        const d=(u-t*s.dx)**2+(v-t*s.dz)**2;
        if(d<d2){d2=d;level=s.a.y+(s.b.y-s.a.y)*t;}
    }
    return {distance:Math.sqrt(d2),level};
}
export function laneBed(x,z,h){
    let best=Infinity,level=0,width=0,raised=h;
    for(const road of lanes){
        if(x<road.minX||x>road.maxX||z<road.minZ||z>road.maxZ)continue;
        const sample=nearest(road,x,z);
        const apron=Math.max(0,sample.distance-road.width*.5);
        const bench=sample.level-.25-.19*apron-.037*apron*apron;
        raised=Math.max(raised,h+Math.max(0,bench-h)*(1-smooth(3.4,11,apron)));
        if(sample.distance<best){best=sample.distance;level=sample.level;width=road.width;}
    }
    if(best<12){
        const edge=Math.max(0,best-width*.5);
        // 一整条坡肩托住相邻的住宅，向海一侧渐渐露出天然岩层。
        h=raised;
        h+=(Math.min(h,level-.19)-h)*(1-smooth(.1,2.1,edge));
    }
    return h;
}
// 建筑切台之后再清出车辙和路肩，不能让相邻庭院的填土盖过石板。
export function clearPaving(x,z,h){
    for(const road of lanes){
        if(x<road.minX||x>road.maxX||z<road.minZ||z>road.maxZ)continue;
        const s=nearest(road,x,z),edge=s.distance-.5*road.width;
        if(edge<1.2)h+=(Math.min(h,s.level-.21)-h)*(1-smooth(.14,1.2,edge));
    }
    return h;
}
export function nearLane(x,z,margin){
    return lanes.some(r=>x>=r.minX&&x<=r.maxX&&z>=r.minZ&&z<=r.maxZ&&nearest(r,x,z).distance<r.width*.5+margin);
}
function overlaps(a,b){
    const dx=a.x-b.x,dz=a.z-b.z;
    for(const [x,z] of [[a.c,-a.s],[a.s,a.c],[b.c,-b.s],[b.s,b.c]]){
        const extent=p=>.5*(Math.abs(p.c*x-p.s*z)*p.w+Math.abs(p.s*x+p.c*z)*p.d);
        if(Math.abs(dx*x+dz*z)>extent(a)+extent(b)+.3)return false;
    }
    return true;
}
export function fitHouses(reserved){
    const result=[];
    // 三条街的拐角留作院口；屋宽、进深、脊高和离街距离分别控制。
    const parcels=[
        [[7,-1,3.3,3.7,5.1],[11,1,4.4,5.2,6.1],[17,-1,3.7,4.6,5.4],[21,1,4.6,5.1,6.4],
         [29,-1,3.5,4.2,5.3],[34,1,4.1,4.6,6.5],[39,-1,4.2,5.2,6.1],[47,1,4.7,5.4,7.2],[55,-1,4.3,4.5,6.5],[62,1,3.7,4.3,5.5]],
        [[8,-1,3.8,4.3,5.4],[14,1,4.2,5,6.5],[19,-1,3.5,3.9,5.1],[25,1,4,4.1,5.6],
         [31,-1,4.2,4.8,6.2],[38,1,3.5,4.4,5.6],[45,-1,4.3,4.8,6.3],[51,1,3.6,4.1,5.2]],
        [[7,1,3.2,3.6,4.2],[12,-1,3.5,3.8,4.8],[17,1,3.2,3.6,4.1],[22,-1,3.1,3.4,4.7],[26,1,3.2,3.6,4.4],[23,1,2.9,3.2,4.1],[28,-1,3.25,3.6,4.0],[30,1,2.7,3.2,3.8]]
    ];
    parcels.forEach((list,index)=>{
        const road=lanes[index];
        for(const [location,side,w,d,height] of list){
            for(const delta of [0,1.2,-1.2,2.5,-2.5,3.6,-3.6]){
                const land=station(road,location+delta),sx=-land.tz*side,sz=land.tx*side;
                const porch=.72+.27*(location%4),offset=road.width/2+porch+d/2;
                const x=land.x+sx*offset,z=land.z+sz*offset,angle=Math.atan2(-sx,-sz);
                const rise=.25+.18*(location%4);
                const p={x,z,y:land.y+rise,w:w+.55,d:d+.55,bw:w,bd:d,bh:height,c:Math.cos(angle),s:Math.sin(angle),angle,
                    land,porch,rise,road,side,roadD:location+delta};
                if([...reserved,...result].some(other=>overlaps(p,other)))continue;
                if(result.some(other=>Math.abs(other.y-p.y)>4.5&&Math.hypot(other.x-x,other.z-z)<8.7))continue;
                if(lanes.some(other=>other.segs.some(seg=>{
                    const u=seg.a.x-x,v=seg.a.z-z;
                    return Math.abs(u*p.c-v*p.s)<p.w/2+other.width*.47&&Math.abs(u*p.s+v*p.c)<p.d/2+other.width*.47;
                })))continue;
                result.push(p);break;
            }
        }
    });
    // 同一条巷中按行走顺序错开屋型，两侧宅地也算相邻。
    const uses=['forge','study','herbs','tea'];
    lanes.forEach((road,street)=>{
        const along=result.filter(h=>h.road===road).sort((a,b)=>a.roadD-b.roadD);
        along.forEach((h,i)=>{h.use=uses[(i+[0,1,2][street])%uses.length];});
    });
    return result;
}

import {buildHallTerrace} from './mountain-terraces.js';
import {exposedBeds} from './bedding-ledges.js';
import * as T from 'three';
import {noise,smooth,randomSource} from './strata-noise.js';

import {ascentSample,ascentReservations,carveAscent,buildAscent} from './mountain-ascent.js';
import {fitCourts,courtBed,buildCourts} from './hillside-courts.js';
import {cutWatercourse,nearWatercourse} from './fall-channel.js';
import {faultHeight} from './fault-scarps.js';
import {paveLanes} from './lane-paving.js';
import {fitHouses,laneBed,clearPaving,nearLane,lanes,station} from './hillside-lanes.js';
import {footingMaterial,fitCurtains,rubbleContacts} from './cliff-masonry.js';

const mix=(a,b,t)=>a+(b-a)*t;
// 城区的缓坡沿古岩脊入海。两侧山体由独立的倾斜地层生成。
const spines=[
    [[-16,-51,24,23],[-11,-33,29,28],[-6,-19,32,29],[-4,-6,25,26],[-7,7,16,23],[-8,21,12.8,18],[-9,28,4,8]],
    [[-7,-21,28,21],[-20,-12,22,19],[-28,-2,15,15],[-24,8,15,12],[-19,17,9,11],[-20,21,11,8]],
    [[-4,-17,24,20],[8,-11,22,19],[19,-5,20,16],[17,4,17,15],[10,13,14,15],[6,22,11,10]],
    [[8,15,12,13],[12,21,9.5,12],[16,24,6.2,10],[20,22,4.6,8],[24,16,2.1,6]]
];
const segs=spines.flatMap(path=>path.slice(1).map((b,i)=>{
    const a=path[i],dx=b[0]-a[0],dz=b[1]-a[1];
    return {a,b,dx,dz,len2:dx*dx+dz*dz};
}));
function nativeHeight(x,z){
    const u=x+1.4*(noise(x*.077,z*.073,8)-.5),v=z+1.5*(noise(x*.13,z*.106,5)-.5);
    let h=-5;
    for(const {a,b,dx,dz,len2} of segs){
        const t=Math.max(0,Math.min(1,((u-a[0])*dx+(v-a[1])*dz)/len2));
        const f=Math.hypot(u-a[0]-dx*t,v-a[1]-dz*t)/mix(a[3],b[3],t);
        if(f<1)h=Math.max(h,-5+(mix(a[2],b[2],t)+5)*(1-smooth(.04,1,f)));
    }
    return Math.max(faultHeight(x,z),h+(noise(x*.29,z*.16,11)-.5)*1.25*smooth(-4,4,h));
}
function site(x,z,y,w,d,angle=0){
    return {x,z,y,w,d,angle,c:Math.cos(angle),s:Math.sin(angle)};
}
// 沿西涧、藏书台和东岭留出有朝向的建筑用地，先接岩肩，再落柱础。
export const shelves=[
    [-31.4,-15.8,27.6,7.65,5.8,.24,'藏经阁'],
    [-20.9,-35.1,30.75,7.55,4.18,.22,''],
    [-31.9,3.0,17.6,5.1,4.4,.46,''],
    [10.85,-31.6,31.25,7.1,5.7,-.15,'听风楼'],
    [12.2,-6.4,21.0,5.5,4.7,-.18,''],
    [26.45,9.7,15.65,4.15,3.35,-.20,'']
];
const outposts=shelves.map(([x,z,y,w,d,a])=>site(x,z,y,w+1.15,d+1.15,a));
const court=site(-5,-15.3,30,25.7,15.8);
const wings=[site(-12.3,-2,24,6.2,12),site(2.3,-2,24,6.2,12)];
const towers=[[-12.3,-11,29,2.7],[2.3,-11,29,2.7],[-15,-20,24,2.15],[6,-21,24,2.25],
    [19,-10,19,1.8],[-24,9,14,1.8],[12,17,13,2.1],[-20,20,12,2],[6,23,12,1.8],
    [-11.5,25,11.6,1.58],[-4.5,25,11.6,1.58],[33,-34,49,3.6]];
const gate=site(-8,24.1,11.63,9.3,4.1), pavilion=site(-37,-22,43,5.8,5.8,.12);
// 望海台朝东峰上涧的窄视廊。两侧仍保留院落，近处山墙退到街道的下一块宅地。
const fallsVista=site(13.3,-2.8,0,22,2.0,.79);
const fixedPads=[court,...wings,pavilion,gate,...towers.map(([x,z,y,r])=>site(x,z,y,2*r,2*r))];
export const dwellings=fitHouses([...fixedPads,fallsVista,...ascentReservations(),site(2.75,7.32,19.60,3.1,2.45)]);
const sharedCourts=fitCourts(dwellings,(x,z)=>laneBed(x,z,nativeHeight(x,z)));
const pads=[...fixedPads,...dwellings,...outposts];
function distToPad(p,x,z){
    const dx=x-p.x,dz=z-p.z;
    return Math.max(Math.abs(dx*p.c-dz*p.s)-p.w/2, Math.abs(dx*p.s+dz*p.c)-p.d/2);
}
function carvedHeight(x,z){
    let h=laneBed(x,z,nativeHeight(x,z));
    // 折返的两条石阶之间留出层状岩肩。
    if(x>-10&&x<1&&z>3&&z<12){
        const crown=Math.max(0,1-((x+5.6)/4.8)**2-((z-7.1+.18*(x+5.6))/2.85)**2);
        h+=crown*(1.35+.67*noise(x*.48,z*.28,4));
    }
    // 让山脊向藏经阁、问道殿两翼、东岭连续延伸，保留主殿两侧的沟谷。
    if(x> -41&&x<33&&z> -49&&z<18){
        for(const q of outposts){
            const d=distToPad(q,x,z);
            if(d>8.7)continue;
            const grain=noise(x*.36,z*.22,19);
            const sweep=smooth(-.7,7.7,d+.62*(grain-.5));
            const shelf=q.y-.37-.36*grain-(q.x<0?23:15)*sweep;
            h=Math.max(h,shelf);
        }
        const u=Math.abs(x+5),v=Math.abs(z+15.5);
        if(u<16.5&&v<10.5)h=Math.max(h,29.38-10*smooth(10.8,16.5,u)-12*smooth(4.7,10.5,v));
    }
    for(const p of pads){
        if(Math.abs(p.x-x)>p.w+p.d||Math.abs(p.z-z)>p.w+p.d)continue;
        const d=distToPad(p,x,z);
        if(p.land){
            if(d<2.1)h=courtBed(p,x,z,h,d);
            continue;
        }
        if(p===court||wings.includes(p)){
            const bed=noise(x*.22,z*.24,35),rib=smooth(.36,.74,bed);
            const reach=1.4+2.6*rib;
            if(d<reach){
                const weathered=p.y-.27-.24*noise(x*.63,z*.49,13);
                const height=Math.min(weathered,Math.max(h,weathered-3.7+3.38*rib));
                h=mix(height,h,smooth(-.55,reach,d));
            }
            continue;
        }
        const extent=2.2;
        if(d<extent){
            const top=p.y-.32;
            const bearing=2.2;
            const bed=Math.min(Math.max(h,top-bearing),top);
            h=mix(bed,h,smooth(-.04,extent,d));
        }
    }
    return cutWatercourse(x,z,carveAscent(x,z,clearPaving(x,z,h)));
}
const x0=-120,z0=-147,step=.5,nx=430,nz=368,heights=new Float32Array((nx+1)*(nz+1));
for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++)heights[j*(nx+1)+i]=carvedHeight(x0+i*step,z0+j*step);
export function ground(x,z){
    const u=(x-x0)/step,v=(z-z0)/step,i=Math.floor(u),j=Math.floor(v);
    if(i<0||j<0||i>=nx||j>=nz)return -5;
    const k=j*(nx+1)+i,a=heights[k],b=heights[k+1],c=heights[k+nx+1],d=heights[k+nx+2],s=u-i,t=v-j;
    return s+t<=1?a+s*(b-a)+t*(c-a):d+(1-s)*(c-d)+(1-t)*(b-d);
}
export function addMountain(world,mat){
    const g=new T.PlaneGeometry(nx*step,nz*step,nx,nz);g.rotateX(-Math.PI/2);
    const p=g.attributes.position;
    for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const k=j*(nx+1)+i;p.setXYZ(k,x0+i*step,heights[k],z0+j*step);}
    g.computeVertexNormals();world.add(g,mat.rock);g.dispose();
    exposedBeds(world,mat.rock,ground);
}
function local(p,u,v){
    return [p.x+u*p.c+v*p.s,p.z-u*p.s+v*p.c];
}
// 各段墙脚沿三角面采高；各段外倾宽度随外露墙高变化。
function skirt(world,m,polygon,top){
    const pos=[],uv=[],idx=[];
    const center=polygon.reduce(([x,z],[a,b])=>[x+a/polygon.length,z+b/polygon.length],[0,0]);
    for(let j=0;j<polygon.length;j++){
        const [ax,az]=polygon[j],[bx,bz]=polygon[(j+1)%polygon.length],dx=bx-ax,dz=bz-az;
        const len=Math.hypot(dx,dz),count=Math.ceil(len/.5),start=pos.length/3;
        for(let i=0;i<=count;i++){
            const t=i/count,x=ax+t*dx,z=az+t*dz;
            const flare=Math.max(.06,Math.min(.85,(top-ground(x,z))*.115));
            const fx=x+flare*(x-center[0])/Math.max(.1,Math.hypot(x-center[0],z-center[1]));
            const fz=z+flare*(z-center[1])/Math.max(.1,Math.hypot(x-center[0],z-center[1]));
            const bottom=Math.min(top-.2,ground(fx,fz)-.35);
            pos.push(x,top,z,fx,bottom,fz);const along=(x*dx+z*dz)/len;
            uv.push(along,Math.max(0,top-ground(x,z)),along,0);
            if(i<count){const k=start+i*2;idx.push(k,k+2,k+1,k+2,k+3,k+1);}
        }
    }
    const capStart=pos.length/3;pos.push(center[0],top,center[1]);uv.push(0,3);
    for(const [x,z] of polygon){pos.push(x,top,z);uv.push(x,3);}
    for(let j=0;j<polygon.length;j++)idx.push(capStart,capStart+1+(j+1)%polygon.length,capStart+j+1);
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();world.add(g,m);g.dispose();
}
function rectangle(p){
    const x=p.w/2,z=p.d/2;
    return [[-x+.6,-z],[x-.55,-z],[x,-z+.55],[x,z-.75],[x-.75,z],[-x+.35,z],[-x,z-.35],[-x,-z+.6]].map(([a,b])=>local(p,a,b));
}
function rectangleWall(p){
    return [[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(([u,v])=>local(p,u*p.w,v*p.d));
}
export function buildFootings(world,mat){
    const foot=footingMaterial();
    for(const p of marketSites)skirt(world,foot,rectangleWall(p),p.y);
    [court,...wings].forEach((p,i)=>buildHallTerrace(world,mat,ground,p,i));
    for(const p of [gate,pavilion,...outposts])skirt(world,foot,rectangle(p),p.y+.015);
    // 三间山门的外柱比旧场坪更宽。侧台沿桥台外翼收口，中央留出入宗踏步。
    for(const side of [-1,1]){
        const outline=[[2.17,22.64],[5.52,22.57],[6.28,23.08],[6.31,25.94],
            [6.01,26.81],[5.39,27.00],[3.34,26.74],[2.17,26.56]];
        const poly=outline.map(([u,z])=>[-8+side*u,z]);
        if(side<0)poly.reverse();
        skirt(world,foot,poly,11.711);
    }
    for(const [x,z,y,r] of towers){
        const polygon=Array.from({length:12},(_,i)=>[x+r*Math.cos(i*Math.PI/6),z+r*Math.sin(i*Math.PI/6)]);
        skirt(world,foot,polygon,y);
    }
    buildCourts(world,mat,dwellings,sharedCourts,ground,skirt,foot);
    fitCurtains(world,mat,ground,skirt,foot);
    rubbleContacts(world,mat,ground,[...dwellings,pavilion]);
    paveLanes(world,skirt,dwellings,foot,ground);
    // 在已有坡道的上端分出观星塔小径。
    const trail=[[22,-16.2],[26,-20],[29.7,-21.8],[32.8,-26],[30.4,-29.8],[31.4,-34]];
    for(let j=1;j<trail.length;j++){
        const [ax,az]=trail[j-1],[bx,bz]=trail[j],dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz),angle=Math.atan2(dx,dz);
        const n=Math.ceil(len/.40);
        for(let i=0;i<n;i++){
            const t=(i+.5)/n,x=ax+dx*t,z=az+dz*t;
            const poly=rectangleWall(site(x,z,0,1.28,len/n+.10,angle));
            skirt(world,mat.stone,poly,Math.max(...poly.map(([u,v])=>ground(u,v)))+.072);
        }
    }
    buildAscent(world,mat,ground,skirt,foot);
}
export function cityOccupied(x,z,margin=1){
    if(x>-16-margin&&x<6+margin&&z>-11-margin&&z<29+margin){
        const path=ascentSample(x,z);
        if(path.d<path.w+margin||Math.hypot(x-2.8,z-7.3)<1.65+margin)return true;
    }
    return pads.some(p=>distToPad(p,x,z)<margin)||nearLane(x,z,margin);
}
// 市集占用拐角的闲置路肩，摊脚按各角点的坡高放置。
export const marketSites=[];
for(const road of [lanes[2],lanes[1],lanes[0]]){
    let placed=0;
    for(let d=2;d<road.length-2&&placed<3;d+=1.25){
        const q=station(road,d);
        for(const side of [-1,1]){
            const reach=(road.width/2+2.02)*side,x=q.x-q.tz*reach,z=q.z+q.tx*reach;
            if(cityOccupied(x,z,1.0)||marketSites.some(p=>Math.hypot(p.x-x,p.z-z)<6.0))continue;
            const angle=Math.atan2(q.tz*side,-q.tx*side),pad=site(x,z,0,2.85,2.05,angle);
            const corners=rectangleWall(pad);
            if(corners.some(([a,b])=>cityOccupied(a,b,.10)))continue;
            const groundLevels=corners.map(([a,b])=>ground(a,b));
            if(Math.max(...groundLevels)-Math.min(...groundLevels)>1.5)continue;
            pad.y=Math.max(...groundLevels)+.055;
            marketSites.push(pad);placed++;break;
        }
    }
}
export function plantSlopes(plants){
    const rand=randomSource(27513),cells=new Set();
    for(let i=0;i<8500&&cells.size<230;i++){
        const x=-92+rand()*150,z=-99+rand()*126,h=ground(x,z);
        if(h<2||h>55||Math.hypot(ground(x-.7,z)-ground(x+.7,z),ground(x,z-.7)-ground(x,z+.7))>3.1)continue;
        if(nearWatercourse(x,z,1.75)||cityOccupied(x,z,1.9)||marketSites.some(p=>distToPad(p,x,z)<1.3))continue;
        const band=noise(x*.12,z*.11,17);
        if(band<.51)continue;
        const key=Math.floor(x/2.4)+','+Math.floor(z/2.4);
        if(cells.has(key))continue;cells.add(key);
        plants.tree(x,h-.15,z,.36+rand()*.72,band>.61?1:0);
    }
    return cells.size;
}

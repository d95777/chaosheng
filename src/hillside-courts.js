import * as T from 'three';
import {yardPlan} from './court-yards.js';
import {smooth,noise} from './strata-noise.js';

function point(p,u,v){return [p.x+p.c*u+p.s*v,p.z-p.s*u+p.c*v];}
export function fitCourts(homes,terrain){
    const pairs=[],available=new Set(homes);
    const choices=[];
    for(const [i,a] of homes.entries())for(const b of homes.slice(i+1)){
        const d=Math.hypot(a.x-b.x,a.z-b.z),dy=Math.abs(a.y-b.y);
        if(a.road===b.road&&a.side===b.side&&d<9.4&&dy<2.85)choices.push({a,b,cost:d+dy});
    }
    for(const {a,b} of choices.sort((a,b)=>a.cost-b.cost)){
        if(!available.has(a)||!available.has(b))continue;
        pairs.push([a,b]);available.delete(a);available.delete(b);
    }
    for(const p of homes){
        const back=point(p,0,-p.d/2-1.1);
        p.courtType=!available.has(p)?'court':terrain(...back)<p.y-2.0?'gallery':'cut';
    }
    return pairs;
}
export function courtBed(p,x,z,original,d){
    const u=(x-p.x)*p.c-(z-p.z)*p.s,v=(x-p.x)*p.s+(z-p.z)*p.c;
    const inward=-v/p.d+.5;
    const blend=1-smooth(-.12,2.1,d),floor=p.y-.38;
    let h;
    if(p.courtType==='gallery'){
        // 外侧廊柱落在原来的坡上，房屋内半跨才整平。
        const rear=smooth(.38,.92,inward),seat=Math.min(floor,Math.max(original,floor-.52));
        h=seat+(Math.min(original,floor-.45)-seat)*rear;
    }else if(p.courtType==='cut'){
        const bank=smooth(.73,1.27,inward),ragged=noise(u*.59,p.x*.18,z*.25);
        h=Math.min(Math.max(original,floor-.72),floor+bank*(.78+.76*ragged));
    }else{
        h=Math.min(Math.max(original,floor-1.05),floor+.24*smooth(.8,1.1,inward));
    }
    return original+(h-original)*blend;
}
function oriented(poly){
    const area=poly.reduce((sum,a,i)=>{const b=poly[(i+1)%poly.length];return sum+a[0]*b[1]-a[1]*b[0];},0);
    return area>0?poly:poly.reverse();
}
function rearGallery(w,m,p,ground){
    const exposure=noise(p.x*.38,p.z*.41,19);
    const span=p.bw*(.70+.23*exposure),front=-p.bd*.43,depth=1.04+.55*exposure,back=front-depth;
    const at=(u,y,v)=>{const [x,z]=point(p,u,v);return new T.Vector3(x,y,z);};
    const box=(a,b,d,mat,u,y,v)=>w.box(a,b,d,mat,at(u,y,v),p.angle);
    const joist=p.y+.13;
    const under=-p.bd*.32;
    box(p.bw*.89,.24,.30,m.wood,0,p.y-.06,under);
    for(const u of [-p.bw*.34,p.bw*.34]){
        const anchor=at(u,0,under),lower=Math.min(p.y-.38,ground(anchor.x,anchor.z)-.23);
        const height=p.y-lower;
        box(.52,height,.66,m.stone,u,lower+height*.5,under);
        box(.69,.24,.76,m.trim,u,p.y-.20,under);
        box(.17,.22,depth+1.0,m.wood,u,joist-.19,back+(depth+1.0)*.5);
        w.beam(at(u,Math.max(lower+.15,p.y-1.4),under),at(u,joist-.10,back+.14),.105,m.wood);
    }
    const rearDoor=-span*.045,doorZ=-p.bd*.435;
    box(.70,1.74,.12,m.wood,rearDoor,p.y+1.14,doorZ-.05);
    for(const offset of [-.22,0,.22])box(.033,1.60,.14,m.bronze,rearDoor+offset,p.y+1.14,doorZ-.07);
    const seats=[];
    for(const u of [-span*.44,0,span*.44]){
        const anchor=at(u,0,back+.14),bottom=Math.min(joist-.30,ground(anchor.x,anchor.z)-.21),pier=Math.max(bottom+.22,joist-2.50);
        if(pier>bottom+.01){
            box(.58,pier-bottom,.63,m.stone,u,(bottom+pier)/2,back+.14);
            // 青石磉墩倒角柱础，衔接石墩与木桩
            box(.44,.16,.46,m.trim,u,pier+.06,back+.14);
        }
        box(.24,joist-pier,.24,m.wood,u,(pier+joist)/2,back+.14);
        w.beam(at(u,Math.max(pier,joist-.92),back+.14),at(u,joist,front+.15),.09,m.wood);
        seats.push({u,low:Math.max(joist-1.5,pier+.16)});
        box(.14,2.23,.14,m.wood,u,p.y+1.30,back+.14);
        // 檐下斜向木雀替，增强传统穿斗木构精致度
        if(u!==0){
            const sgn=Math.sign(u);
            w.beam(at(u,p.y+1.96,back+.14),at(u-sgn*.42,p.y+2.28,back+.14),.044,m.wood);
        }
    }
    for(let j=1;j<seats.length;j++){
        const a=seats[j-1],b=seats[j];
        if(joist-Math.max(a.low,b.low)>.45){
            w.beam(at(a.u,a.low,back+.14),at(b.u,joist-.11,back+.14),.075,m.wood);
            w.beam(at(b.u,b.low,back+.14),at(a.u,joist-.11,back+.14),.075,m.wood);
        }
    }
    box(span+.16,.20,.17,m.wood,0,joist-.04,back+.14);
    const n=Math.ceil(span/.19);
    for(let i=0;i<n;i++)box(span/n-.009,.12,depth+.09,m.wood,-span/2+span*(i+.5)/n,joist+.08,(front+back)/2);
    for(const y of [.56,1.06])box(span+.06,.08,.10,m.wood,0,p.y+y,back+.14);
    const bays=p.use==='tea'?4:8;
    for(let i=1;i<bays;i++)box(.052,.52,.060,m.wood,span*(i/bays-.5),p.y+.82,back+.14);
    if(p.use==='study'){
        for(const sign of [-1,1]){
            const x=sign*span*.32;
            box(span*.30,1.03,.10,m.trim,x,p.y+1.66,back+.17);
            for(let j=-1;j<=1;j++)box(.032,1.03,.14,m.wood,x+j*span*.08,p.y+1.66,back+.17);
            box(span*.32,.054,.14,m.wood,x,p.y+1.58,back+.17);
        }
    }
    if(p.use==='herbs'){
        box(span+.26,.12,.12,m.wood,0,p.y+2.33,back+.08);
        for(let j=0;j<13;j++){
            const x=(j/12-.5)*span;
            w.beam(at(x,p.y+2.31,back-.15),at(x,p.y+2.61,front+.08),.035,m.wood);
        }
        for(let j=0;j<3;j++)box(span+.18,.044,.062,m.bronze,0,p.y+2.35+j*.085,back+depth*(j+.3)/3);
        return;
    }
    const width=p.use==='forge'?span*.60:span+.48;
    const cx=p.use==='forge'?-span*.19:0,roof=new T.BoxGeometry(width,.115,depth+.46);
    roof.rotateX(-.19);roof.rotateY(p.angle);w.add(roof,m.roof,at(cx,p.y+2.48,(front+back)/2));roof.dispose();
    box(width,.11,.14,m.wood,cx,p.y+2.31,back-.13);
    if(p.use==='tea'){
        const c=new T.MeshStandardMaterial({color:'#966047',side:T.DoubleSide,roughness:.94});
        for(let j=0;j<3;j++)box(span*.28,.24+(j%2)*.13,.036,c,(j-1)*span*.30,p.y+2.16,back-.14);
    }
}
export function buildCourts(w,m,homes,pairs,ground,skirt,foot){
    const stone=new T.MeshStandardMaterial({color:'#989784',roughness:.94});
    for(const p of homes){
        const a=p.bw*.46,b=p.bd*.45,back=p.courtType==='gallery'?-.18*b:-b;
        const poly=[[-a+.36,back],[a-.17,back],[a,back+.23],[a,b-.17],[a-.13,b],[-a,b],[-a,back+.50]];
        skirt(w,foot,poly.map(([u,v])=>point(p,u,v)),p.y+.013);
        const yard=yardPlan(p);
        skirt(w,foot,yard.polygon.map(([u,v])=>point(p,u,v)),p.y+(p.use==='tea'?.033:.086));
        if(p.courtType==='gallery')rearGallery(w,m,p,ground);
        if(p.courtType==='cut'){
            const rim=[[-a-.39,b*.28],[-a-.45,-b*.77],[-a*.61,-b-.46],[a*.38,-b-.57],[a+.18,-b*.77]];
            for(let j=1;j<rim.length;j++){
                const a0=point(p,...rim[j-1]),b0=point(p,...rim[j]),dx=b0[0]-a0[0],dz=b0[1]-a0[1],l=Math.hypot(dx,dz);
                const nx=-dz/l*.15,nz=dx/l*.15,top=Math.min(p.y+1.18,Math.max(p.y+.24,ground(...a0)+.19,ground(...b0)+.19));
                skirt(w,foot,oriented([[a0[0]+nx,a0[1]+nz],[b0[0]+nx,b0[1]+nz],[b0[0]-nx,b0[1]-nz],[a0[0]-nx,a0[1]-nz]]),top);
            }
        }
    }
    // 共坪位于两道门与坡巷之间。各户门前为平坪，中段消化高差。
    for(const [a,b] of pairs){
        const edge=(p,other)=>{
            const sign=Math.sign((other.x-p.x)*p.c-(other.z-p.z)*p.s)||1;
            return point(p,sign*p.bw*.27,p.bd*.45+.43);
        };
        const start=edge(a,b),end=edge(b,a),dx=end[0]-start[0],dz=end[1]-start[1],l=Math.hypot(dx,dz);
        if(l<.05)continue;
        const n=Math.max(8,Math.ceil(Math.abs(a.y-b.y)/.13)+4),nx=-dz/l,nz=dx/l;
        const pos=(t,s)=>{const width=.52+.35*Math.pow(Math.cos(t*Math.PI),2);return [start[0]+dx*t+nx*width*s,start[1]+dz*t+nz*width*s];};
        for(let j=0;j<n;j++){
            const t=j/n,u=(j+1)/n,k=Math.max(0,Math.min(1,((t+u)/2-.13)/.74));
            skirt(w,stone,oriented([pos(t,-1),pos(u,-1),pos(u,1),pos(t,1)]),a.y+.07+(b.y-a.y)*k);
        }
    }
}

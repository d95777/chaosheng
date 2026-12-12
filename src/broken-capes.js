import * as T from 'three';
import {edgeTable,triTable} from 'three/addons/objects/MarchingCubes.js';
import {noise,randomSource,smooth} from './strata-noise.js';
import {windPine} from './coastal-plants.js';
import {ground} from './mountain-city.js';

// 局部等值面，保留同一平面位置的洞顶、悬挑下缘和岩冠。三轴格边缓存让相邻单元共用法线。
function contour(bounds,step,field){
    const [X,Y,Z,x1,y1,z1]=bounds;
    const w=1+Math.ceil((x1-X)/step),h=1+Math.ceil((y1-Y)/step),d=1+Math.ceil((z1-Z)/step),wh=w*h;
    const values=new Float32Array(wh*d),edges=new Uint32Array(wh*d*3);
    for(let k=0,i=0;k<d;k++)for(let j=0;j<h;j++)for(let a=0;a<w;a++,i++){
        values[i]=field(X+step*a,Y+step*j,Z+step*k);
    }
    const xyz=[],faces=[],id=new Int32Array(12),off=[0,1,1+w,w,wh,wh+1,wh+w+1,wh+w];
    const from=[0,1,3,0,4,5,7,4,0,1,2,3],to=[1,2,2,3,5,6,6,7,4,5,6,7];
    const dx=[0,1,1,0,0,1,1,0],dy=[0,0,1,1,0,0,1,1];
    for(let k=0;k<d-1;k++)for(let j=0;j<h-1;j++)for(let a=0;a<w-1;a++){
        const i=k*wh+j*w+a;
        let mask=0;
        for(let n=0;n<8;n++)if(values[i+off[n]]>0)mask|=1<<n;
        const bits=edgeTable[mask];if(!bits)continue;
        for(let e=0;e<12;e++)if((1<<e)&bits){
            const l=from[e],r=to[e],u=i+off[l],axis=e<8?e%2:2,key=u*3+axis;
            if(!edges[key]){
                const t=values[u]/(values[u]-values[i+off[r]]);
                xyz.push(X+step*(a+dx[l]+(axis===0?t:0)),Y+step*(j+dy[l]+(axis===1?t:0)),Z+step*(k+(l>>2)+(axis===2?t:0)));
                edges[key]=xyz.length/3;
            }
            id[e]=edges[key]-1;
        }
        for(let n=mask*16;triTable[n]>=0;n+=3)faces.push(id[triTable[n]],id[triTable[n+1]],id[triTable[n+2]]);
    }
    // 把孤立的小石屑从等值面里筛掉，避免悬在崖边半空。
    const root=new Int32Array(xyz.length/3).fill(-1);
    function find(i){while(root[i]>=0)i=root[i];return i;}
    function join(a,b){
        a=find(a);b=find(b);if(a===b)return;
        if(root[a]>root[b])[a,b]=[b,a];root[a]+=root[b];root[b]=a;
    }
    for(let j=0;j<faces.length;j+=3){join(faces[j],faces[j+1]);join(faces[j],faces[j+2]);}
    const remap=new Int32Array(root.length);let count=0,valid=0;
    for(let i=0;i<root.length;i++){
        if(root[find(i)]> -160)continue;
        remap[i]=++count;
        for(let k=0;k<3;k++)xyz[(count-1)*3+k]=xyz[i*3+k];
    }
    for(let i=0;i<faces.length;i++)if(remap[faces[i]])faces[valid++]=remap[faces[i]]-1;
    xyz.length=count*3;faces.length=valid;
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setIndex(faces);g.computeVertexNormals();
    // 沿法线回推采样造成的圆角，保持共边和洞顶连通。
    const p=g.attributes.position,n=g.attributes.normal,delta=new Float32Array(count);
    const weight=new Uint8Array(count);
    for(let i=0;i<valid;i++){
        const a=faces[i],b=faces[i%3===2?i-2:i+1];
        const h=(p.getX(a)-p.getX(b))*n.getX(a)+(p.getY(a)-p.getY(b))*n.getY(a)+(p.getZ(a)-p.getZ(b))*n.getZ(a);
        delta[a]+=h;weight[a]++;
    }
    for(let i=0;i<count;i++){
        const s=T.MathUtils.clamp(.68*delta[i]/weight[i],-.17*step,.17*step);
        p.setXYZ(i,p.getX(i)+s*n.getX(i),p.getY(i)+s*n.getY(i),p.getZ(i)+s*n.getZ(i));
    }
    g.computeVertexNormals();
    return g;
}
// 只分割迎海面上的长边。相邻三角形依边号查同一中点，避免细分交界处的裂缝。
function erodeSeaFace(g){
    const pos=g.attributes.position,tri=g.index.array;
    const xyz=Array.from(pos.array),faces=[],edgeMap=new Map(),count=pos.count;
    const mid=(i,j)=>{
        const ix=3*i,jx=3*j;
        const x=.5*(xyz[ix]+xyz[jx]),y=.5*(xyz[ix+1]+xyz[jx+1]),z=.5*(xyz[ix+2]+xyz[jx+2]);
        if(y<1.2||z<(x<0?-21:-29))return -1;
        const limit=z>0?.48:.59;
        if((xyz[ix]-xyz[jx])**2+(xyz[ix+1]-xyz[jx+1])**2+(xyz[ix+2]-xyz[jx+2])**2<limit*limit)return -1;
        const key=Math.min(i,j)*count+Math.max(i,j);
        let k=edgeMap.get(key);
        if(k===undefined){k=xyz.push(x,y,z)/3-1;edgeMap.set(key,k);}
        return k;
    };
    for(let i=0;i<tri.length;i+=3){
        let a=tri[i],b=tri[i+1],c=tri[i+2];
        const u=mid(a,b),v=mid(b,c),w=mid(c,a);
        switch((u>=0?1:0)|(v>=0?2:0)|(w>=0?4:0)){
        case 0:faces.push(a,b,c);break;
        case 1:faces.push(a,u,c,u,b,c);break;
        case 2:faces.push(b,v,a,v,c,a);break;
        case 4:faces.push(c,w,b,w,a,b);break;
        case 3:faces.push(u,b,v,a,u,v,a,v,c);break;
        case 5:faces.push(w,a,u,c,w,u,c,u,b);break;
        case 6:faces.push(v,c,w,b,v,w,b,w,a);break;
        case 7:faces.push(a,u,w,u,b,v,w,v,c,u,v,w);break;
        }
    }
    // 沿倾斜节理剥蚀。用同一空间位移场带动岩棚和树根，不动潮线以下的支承面。
    for(let i=0;i<xyz.length;i+=3){
        const x=xyz[i],y=xyz[i+1],z=xyz[i+2],s=x<0?1:-1;
        const u=.71*x+.53*z+s*.18*y,level=y-.26*x+.17*z;
        const strata=noise(u*.43,level*1.27,z*.54,64);
        const grain=noise(x*1.57,y*1.78,z*1.28);
        const crack=noise(u*.98,y*.21,z*.72);
        const pit=1-smooth(.008,.139,Math.abs(crack-.51));
        const pocket=smooth(.25,.72,noise(x*.32,y*.31,z*.27));
        const depth=smooth(.8,3.5,y)*(.23*(strata-.47)+.091*(grain-.45)-.152*pit*(.34+.66*pocket));
        xyz[i]+=depth*(s*.53+crack-.5);
        xyz[i+1]+=depth*.33;
        xyz[i+2]+=depth;
    }
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(new Float32Array(xyz.length),3));
    g.setIndex(faces);g.computeVertexNormals();
}
function chiselEdges(g){
    const p=g.attributes.position,tri=g.index.array;
    const xyz=Array.from(p.array),idx=Array.from(tri);
    const head=new Int32Array(p.count).fill(-1),next=new Int32Array(tri.length);
    const unit=new Float32Array(tri.length);
    const u=new T.Vector3(),v=new T.Vector3(),w=new T.Vector3();
    for(let i=0;i<tri.length;i+=3){
        u.fromBufferAttribute(p,tri[i]);
        v.fromBufferAttribute(p,tri[i+1]).sub(u);
        w.fromBufferAttribute(p,tri[i+2]).sub(u);
        v.cross(w);v.normalize().toArray(unit,i);
        for(let j=i;j<i+3;j++){next[j]=head[tri[j]];head[tri[j]]=j;}
    }
    const groups=[],ref=[];
    for(let i=0;i<p.count;i++){
        let n=0;
        for(let j=head[i];j!==-1;j=next[j]){
            const f=j-j%3;
            let best=.667,k=-1;
            for(let m=0;m<n;m++){
                const h=ref[m];
                const d=unit[f]*unit[h]+unit[f+1]*unit[h+1]+unit[f+2]*unit[h+2];
                if(d>best){k=m;best=d;}
            }
            if(k<0){
                k=n++;ref[k]=f;
                groups[k]=k===0?i:xyz.push(p.getX(i),p.getY(i),p.getZ(i))/3-1;
            }
            idx[j]=groups[k];
        }
    }
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setIndex(idx);
    g.setAttribute('normal',new T.Float32BufferAttribute(new Float32Array(xyz.length),3));
    g.computeVertexNormals();
}
// 基底、岩冠、横截面、倾向和顶面倾角。沿断层向两侧滑移，裂隙到坡脚逐渐收窄。
function block([x,z,base,top,rx,rz,lean,bow,angle,dip]){
    const c=Math.cos(angle),s=Math.sin(angle);
    return (X,Y,Z)=>{
        const t=Math.max(0,Math.min(1,(Y-base)/(top-base)));
        const a=X-x-lean*t,b=Z-z-bow*t,u=a*c+b*s,v=b*c-a*s;
        // 劈理面按山体走向倾斜，迎海侧崩落，背坡留下不等宽的肩台。
        const U=u/rx,V=v/rz,short=Math.min(rx,rz);
        const r=1.05-.22*t-.29*Math.max(0,t-.49)-1.04*Math.max(0,t-.91);
        const wall=Math.max(U,-U*.97,V,-V,.86*U+.59*V,-.72*U+.79*V,
            .59*U-.83*V,-.97*U-.35*V);
        const crown=Y-top+Math.max(u*dip+.18*v,-.77*u+.52*v-.38*rx,
            1.75*v+.38*u-.72*rz,-1.56*v-.57*rz);
        return Math.max((wall-r)*short,crown,base-Y);
    };
}
// 相邻破裂面共享倾向，按段错位。两侧落差不同，裂面不再呈正弦波起伏。
function stratum(spec,seed,cut){
    const planes=spec.map(block);
    return (x,y,z)=>{
        const side=x<0?1:-1;
        const u=x+side*(.166*y+.29*z), v=z-.081*y;
        const fault=noise(.066*u,.021*y,.057*v+seed)-.5;
        const j=noise(u*.27,y*.046,v*.23+seed)-.5;
        const k=noise(.056*x,.047*y+seed,z*.071)-.5;
        const dip=y+side*.36*x-.19*z+1.36*k+fault;
        const offset=.36*smooth(-.08,.18,fault+.29*k);
        const level=dip*.074+.16*noise(.047*x,.032*y,z*.035+seed)+.08*j+offset;
        const f=level-Math.floor(level);
        const slip=(smooth(.41,.56,f)-f)*(.76+.52*fault);
        const X=x+1.06*fault+.22*j+.38*slip*side,Z=z+1.03*k+.22*j+.86*slip,Y=y+.8*k+.5*fault;
        let dist=500;
        for(const face of planes)dist=Math.min(dist,face(X,Y,Z));
        if(cut)dist=Math.max(dist,cut(X,Y,Z));
        if(Math.abs(dist)>4.6)return dist;
        // 走向不同的节理组。沿断层逐步尖灭，不绕山形成等距的腰线。
        const strike=u*.75+v*.58;
        const line=(strike+.073*y+.91*k)*.076+seed*.623;
        const t=line-Math.floor(line);
        const fold=Math.max(0,1-Math.abs(t-.57)*(t>.57?5.8:16));
        const wedge=smooth(.22,.62,noise(strike*.079,y*.069,seed+66));
        const joint=(u+fault*2.72+.35*j)*.118+seed*.2;
        const g=joint-Math.round(joint);
        const trough=Math.max(0,1-Math.abs(g)*(g<0?4.4:10.6));
        const cleft=Math.max(0,1-Math.abs(f-.49)*10);
        const crack=Math.max(0,1-Math.abs(j-.084+fault*.3)*12);
        const grit=noise(.55*x,.39*y,.51*z)-.5;
        const major=seed===11||seed===27;
        const scarp=major?1.94*fold*wedge:0;
        const bed=smooth(.11,.67,.42+k+.63*fault);
        return dist+trough*(1.95+1.42*k)+cleft*(.14+bed*(.83+.66*j))+scarp+.38*crack+.27*grit-.42;
    };
}
export function brokenCapes(w,m,groom){
    const rng=randomSource(17331),crowns=[];
    function crag(bounds,step,spec,seed,cut){
        const g=contour(bounds,step,stratum(spec,seed,cut));
        const v=g.attributes.position,n=g.attributes.normal;
        erodeSeaFace(g);
        const moved=g.attributes.position;
        // 仅在原有候选点取样，细分不会改变随机序列。
        for(let i=0;i<n.count;i++){
            if(n.getY(i)<.51||rng()>.34)continue;
            const x=v.getX(i),y=v.getY(i),z=v.getZ(i);
            if(y<5||z<-40||Math.abs(x)<39||y<ground(x,z)+.28)continue;
            const up=n.getY(i),moist=noise(x*.072+y*.043,z*.086,15);
            const grove=.68*moist+.32*noise(x*.18,z*.23,y*.08);
            if(grove+.28*up<.65||y>86)continue;
            crowns.push({x,y,z,up,grove,foot:[moved.getX(i),moved.getY(i),moved.getZ(i)],angle:Math.atan2(n.getZ(i),n.getX(i)),rank:grove+.24*up+.39*rng()});
        }
        chiselEdges(g);w.add(g,m.rock);g.dispose();
    }
    crag([-115,-9,-47,-44,93,17],.69,[
        [-99,-17,45,91,4.6,5.4,-4.4,2,.31,-.44],
        [-92,-12,29,73,3.6,5.3,-.2,2,.57,.93],
        [-88,-8,22,68,4.3,5.2,3.1,-.35,.42,.68],
        [-78,-6,13,52,3.7,4.8,.7,5.1,.24,.9],
        [-72,3,-2,36,4.4,4.8,4.5,2.5,.38,-.58],
        [-96,-15,34,77,4.8,5.4,-7,1,.35,.75],[-89,-7,7,64,4.6,6,-5,-1,.32,-.31],
        [-77,-5,12,54,4.1,5,4,-2,.38,.45],[-70,-9,42,63,4.8,4.2,1,-3,.52,-.5],
        [-80,3,8,41,3.8,3.8,-1,3,.45,-.91],[-86,1,-4,46,6.8,5,-3,1,.46,.39],[-62,-6,7,52,4,4,4,-1,-.18,.64],
        [-93,-24,30,81,9.4,11,-6,-2,.42,.84],[-99,-22,59,87,5.4,6.8,-2,1,.21,1.19],[-98,-19,52,83,3.1,4.9,1,2,.36,-.71],[-97,-10,26,70,4.3,3.4,1,1,.21,.73],[-91,-23,52,79,5.3,5,-2,1,.26,-.61],[-91,-10,9,70,11,8,-4,-6,.36,.31],
        [-83,-11,14,60,9,9,-4,-2,-.3,.42],[-75,-18,28,68,7.6,7,4,1,.53,.61],[-67,-11,29,60,5.5,6.1,5,-2,-.37,-.58],
        [-70,-10,2,62,10,7,4,-2,.37,.36],[-66,-4,7,47,7,6,4,-1,.76,.63],
        [-82,0,-4,38,12,8,4,1,.4,.33],[-70,3,-4,27,10,6,-4,2,.24,.64],
        [-57,-14,2,35,5,7,-.5,-2,.6,.57],[-90,5,-4,16,11,6,5,2,-.4,.4]
    ],11,(x,y,z)=>{
        // 西崖冠部劈开一条上宽下窄的斜槽，海侧多一层断口。
        const ridge=x+.154*(y-74)+.21*(z+17);
        const ravine=Math.min((y-60)*.203-Math.abs(x-.84*(z+17)+.23*(y-76)+94.8),y-60);
        const scar=Math.min((y-38)*.22-Math.abs(ridge+80.6),y-38,z+14);
        const shoulder=Math.min((z+5.2)*.72+(y-64)*.41,x+102,-x-84);
        return Math.max(ravine,scar,shoulder);
    });
    crag([38,-10,-54,85,81,-5],.63,[
        [60,-31,35,66,5,6.6,5,-2,-.49,-.74],[61,-24,22,62,4.1,5.5,-.4,4.3,-.59,-.53],
        [67,-23,17,55,4.8,4.7,5,2,-.28,-.84],
        [68,-19,9,41,4.1,5.3,5,5,-.31,.58],[64,-23,15,59,5.4,5.8,5,-2,-.34,.38],
        [70,-25,7,46,5.2,5.3,6,-2,-.54,-.5],[56,-17,2,37,5.4,5,3,-2,-.62,-.69],
        [57,-34,9,67,10,9,4,-3,-.59,-.54],[52,-28,4,51,7,9,1,-2,-.38,-.23],
        [66,-30,6,54,9,7,2,0,-.32,.31],[67,-20,2,35,9,9,4,1,-.69,.29],
        [47,-21,3,32,5,7,.7,-.8,.3,.47],[56,-23,-4,41,7,7,3,0,.64,.33]
    ],27,(x,y,z)=>Math.min(15-Math.hypot(1.28*(x-55+.19*(z+8)-.13*y),Math.max(0,y-1.5)),z+39));
    // 潮水穿过拱脚，洞口偏东，下部被海水拓宽。
    crag([37,-10,-23,81,41,12],.46,[
        [46,-8,-5,28,6.2,8,2,-1,.45,-.37],[68,-6,-5,23,7,8,-2,0,-.44,.55],
        [56,-8,-4,21,15,6,-2,-1,.08,.22],[44,-1,-5,10,5,7,-1,-1,.23,-.26],
        [73,-4,-5,13,6,6,2,2,-.25,.48]
    ],39,(x,y,z)=>12.5-Math.hypot((x-55+.22*(z+8)-.11*y)*1.62,Math.max(0,y-2.3)));
    crag([-50,-10,-23,-26,42,14],.47,[
        [-42,-9,-5,32,5.1,7,1,-2,.41,.6],[-39,1,-5,19,5,6,1,-3,-.37,.3],
        [-36,7,-5,10,5,4,.3,-1,.51,.5]
    ],51);
    crag([5,-10,0,41,23,36],.38,[
        [32,9,-5,11,3.6,3.3,.8,-1,.38,.46],[31.6,21,-5,6,3.5,4,-1,1,.3,.47],
        [13,29.4,-5,5.6,3,2.3,-1,-1,-.6,.58]
    ],17);
    // 将岩棚实测落点交给松林。崖顶只留少量迎风孤松，林下灌丛沿节理生长。
    const stands=[];
    let masters=0;
    for(const site of crowns.sort((a,b)=>b.rank-a.rank)){
        const {x,y,z,grove,up}=site;
        const s=(.73+.68*rng())*(.68+.49*grove)*(.57+.57*up)*(1-.28*smooth(47,86,y));
        const size=site.size=s*(rng()<.29?.51:1);
        if(stands.some(p=>(p.x-x)**2+(p.z-z)**2+.45*(p.y-y)**2<1.79*(p.size+size)**2))continue;
        site.angle+=.74*(rng()-.5);
        if(masters<29&&up>.76&&size>.98){
            windPine(w,groom,site.foot[0],site.foot[1]-.23,site.foot[2],size*1.18,site.angle,Math.round(30000+x*41+z*17));
            site.old=true;masters++;
        }
        stands.push(site);
        if(stands.length>=246)break;
    }
    // 排序与株距使用未侵蚀的坐标，根部随后随对应顶点落到新岩面。
    for(const site of stands)[site.x,site.y,site.z]=site.foot;
    return stands;
}

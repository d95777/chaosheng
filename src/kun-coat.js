import {carvedMane} from './kun-mane-shape.js';
import * as T from 'three';
import {noise,randomSource,smooth} from './strata-noise.js';

const tau=Math.PI*2;
function locksAtlas(){
    const width=1024,height=512,tile=256,atlas=document.createElement('canvas');
    atlas.width=width;atlas.height=height;
    const ctx=atlas.getContext('2d'),rand=randomSource(271877);
    for(let k=0;k<8;k++){
        ctx.save();ctx.translate((k%4)*tile,Math.floor(k/4)*tile);
        ctx.beginPath();ctx.rect(1,1,254,254);ctx.clip();
        const lean=(rand()-.5)*32,part=rand()*.38+.27;
        // 每束由不同长度的纤维构成，中部密实，两侧与尖梢逐渐透光。
        for(let i=0;i<185;i++){
            const r=rand(),w=r*2-1,bundle=r<part?-1:1,phase=rand();
            const x=128+w*101,y=254+rand()*4;
            const tip=124+lean+w*(27+19*phase)+bundle*(9+rand()*6)+11*(rand()-.5);
            const end=8+28*Math.abs(w)**1.8+17*rand()+((i%8===0)?39:0);
            const shade=Math.round(145+95*rand()),g=ctx.createLinearGradient(0,250,0,end);
            g.addColorStop(0,'rgb('+Math.floor(shade*.60)+','+Math.floor(shade*.66)+','+Math.floor(shade*.68)+')');
            g.addColorStop(.48,'rgb('+shade+','+shade+','+shade+')');
            g.addColorStop(1,'rgb(255,250,234)');
            const bend=lean*.52+bundle*7+7*Math.sin(phase*5.8);
            ctx.beginPath();ctx.moveTo(x,y);
            ctx.bezierCurveTo(x+bend,179,tip-bend+8*w,68,tip,end);
            ctx.bezierCurveTo(tip-bend+8*w+1.05,68,x+bend+2.4,179,x+2.8+2.6*phase,y);
            ctx.closePath();ctx.fillStyle=g;ctx.fill();
        }
        ctx.restore();
    }
    const texture=new T.CanvasTexture(atlas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=8;
    return texture;
}
export const coatMotion=`
attribute vec3 wetShift,coatLift;
attribute vec3 coatBend;
vec3 groom(vec3 p,float t,float wet){
    float wind=.55*sin(2.1*t+coatBend.z)+.29*sin(3.73*t+1.23*coatBend.z)+.16*sin(1.11*t-.32*p.x);
    vec3 down=normalize(vec3(0.,-1.,0.)*mat3(modelMatrix));
    float load=wet*coatBend.y*(1.30+.52*length(coatLift));
    float lag=.21*sin(.77*t-.85*coatBend.x+.22*sin(coatBend.z));
    return p+wet*wetShift+down*load*(1.+lag)+coatLift*wind*(1.-.95*wet)*coatBend.y;
}`;
const color=x=>new T.Color(x);
const sea=color('#356576'),belly=color('#c5c3a9'),shadow=color('#234758'),
    frost=color('#dce5d5'),silver=color('#accac9'),bronze=color('#ad9473');
export function growCoat(group,flank,swimming){
    const rand=randomSource(819664),atlas=locksAtlas(),positions=[],normals=[],colors=[],uv=[],indices=[];
    const wet=[],lift=[],bend=[],p=new T.Vector3(),widthAxis=new T.Vector3();
    const longitudinal=new T.Vector3(),azimuth=new T.Vector3(),outward=new T.Vector3();
    const strips=5;
    function lock(x,a,length,width,loft,sweep,mane,plume=0){
        if(mane){width*=.21;loft*=.42;if(!plume)length*=.70;}
        const latitude=Math.atan2(Math.sin(a),Math.abs(Math.cos(a)));
        const brow=Math.exp(-((x-13.35)**2/8.8+(latitude-.91)**2/.19));
        const clearance=smooth(.18,.61,brow);
        length*=1-.74*clearance;loft*=1-.94*clearance;width*=1-.72*clearance;
        const base=positions.length/3,variant=Math.floor(rand()*8),col=variant%4,row=Math.floor(variant/4);
        const wave=rand()*tau,hue=rand(),sx=Math.sin(a),side=Math.cos(a)>=0?1:-1;
        const pale=(.32+.68*smooth(-.95,.48,-sx))*(mane?.78:.63);
        const root=shadow.clone().lerp(sea,.31+.36*hue).lerp(belly,pale);
        const tip=sea.clone().lerp(mane?silver:belly,(mane?.53:.28)+.24*hue).lerp(frost,mane?.23:.08);
        if(mane&&hue>.83)tip.lerp(bronze,.40);
        if(plume){
            root.lerp(silver,.31+.16*hue);tip.lerp(frost,.35+.31*hue);
        }
        const curl=(.10+.15*rand())*side,phase=.27*x+1.25*Math.sin(2*a)+.36*rand();
        for(let j=0;j<=strips;j++){
            const u=j/strips,arch=Math.sin(Math.PI*u),xx=x-u*length;
            const aa=a+sweep*(u*u*.62+.38*u)+curl*Math.sin(u*Math.PI)*.41;
            p.copy(flank(xx,aa));
            longitudinal.copy(flank(xx+.025,aa)).sub(flank(xx-.025,aa)).normalize();
            azimuth.copy(flank(xx,aa+.007)).sub(flank(xx,aa-.007)).normalize();
            outward.crossVectors(longitudinal,azimuth).normalize();
            const raise=loft*(.92*u+.47*arch+plume*.22*Math.sin(tau*u+wave)*u)-.045-.16*clearance;
            p.addScaledVector(outward,raise);
            // 长鬃末端有重量，弧度向下；细底绒顺着体表，主流向始终指向尾部。
            const droop=mane?length*u*u*(.21*smooth(-.45,.88,sx)+plume*(.18+.55*smooth(.1,.8,-sx))):.032*length*u*u;
            p.y-=droop;
            widthAxis.copy(azimuth).addScaledVector(outward,.24*Math.sin(wave+1.7*u)).normalize();
            const half=width*(.73+.34*arch-.24*u);
            const c=root.clone().lerp(tip,.21+.68*u);
            for(const sign of [-1,1]){
                const w=sign*half,delta=widthAxis.clone().multiplyScalar(w);
                positions.push(p.x+delta.x,p.y+delta.y,p.z+delta.z);
                normals.push(outward.x,outward.y,outward.z);colors.push(c.r,c.g,c.b);
                uv.push((col+(sign<0?.012:.988))/4,1-(row+.987-.975*u)/2);
                const press=-.78*(raise+.045);
                wet.push(outward.x*press-.10*length*u*u-delta.x*.55*u,
                    outward.y*press+.71*droop-delta.y*.55*u,outward.z*press-delta.z*.55*u);
                lift.push(.17*length*outward.x,.17*length*outward.y+.055*length,.17*length*outward.z+side*.085*length);
                bend.push(u,u*u,phase);
            }
            if(j<strips){const k=base+2*j;indices.push(k,k+1,k+2,k+1,k+3,k+2);}
        }
    }
    // 依据截面周长分配底绒；眼眶、口缘与喷水孔各自留出裸露区。
    for(let i=0;i<11700;i++){
        const x=-24.2+46.4*rand(),a=tau*rand(),sy=Math.sin(a),sz=Math.cos(a);
        const radius=flank(x,0).z;
        if(rand()>Math.min(1,radius/5.1)||x>15.0||x>10.4&&sy>-.82&&sy<.76)continue;
        if(x>9.25&&x<14&&Math.abs(sy-.085)<.26||Math.abs(x-10.5)<1.8&&sy>.89)continue;
        const patch=noise(.15*x,1.22*sz,1.3*sy),len=(.57+.55*rand()+.23*patch)*(1-.36*smooth(12,22,x));
        lock(x,a,len,.15+.11*rand(),(.14+.21*rand())*(1-.4*smooth(0,.9,-sy)),.055*sz*(patch-.38),false);
    }
    // 主鬃从后脑和双肩扇形展开，银青色覆毛较长，下颌有垂向的须鬃。
    for(const side of [-1,1]){
        const angle=lat=>side===1?lat:Math.PI-lat;
        for(let i=0;i<480;i++){
            const x=1.2+rand()*16.5,lat=-.94+2.45*rand(),s=Math.sin(lat);
            if(x>11.2||x>8.4&&s<.58&&s>-.55||x>4.3&&x<10.5&&s<-.10&&s>-.60)continue;
            if(Math.abs(x-10.5)<2.0&&s>.86)continue;
            const band=.55+.45*Math.sin((x*.24+lat*2.4));
            const len=(2.0+rand()*2.25+band*1.2)*(1-.22*smooth(14,18,x));
            lock(x,angle(lat),len,.34+.26*rand(),.68+rand()*.73+band*.48,
                -side*(.11+.25*band+.07*rand()),true);
        }
        for(let i=0;i<245;i++){
            const x=-19.5+rand()*22.3,u=(x+19.5)/22.3,lat=.75+rand()*.80;
            lock(x,angle(lat),(2.0+2.45*u)*(.78+.51*rand()),.26+.23*rand(),(.64+.86*u)*(.72+.63*rand()),-side*.19,true);
        }
        // 颊后、颌下和披肩各有独立的生长中心。长绺跳出底绒轮廓，留下错落的分缝。
        const crests=[[10.2,.66,5.7,1.7],[7.7,.36,7.7,2.4],[6.6,-.56,6.4,1.9],
            [11.7,-.91,5.7,1.9],[4.5,1.18,7.9,3.25],[-3.9,1.14,6.6,2.7],
            [-12.3,1.23,5.0,1.85],[9.1,1.28,5.4,1.7]];
        for(const [cx,lat,len,rise] of crests)for(let strand=0;strand<36;strand++){
            const offset=rand()-.5,y=rand()-.5;
            const x=cx+3.2*offset,latitude=lat+.45*y+.075*Math.sin(4*offset);
            const sweep=lat>1?-.32:lat<0?-.56:-.44;
            lock(x,angle(latitude),len*(.77+.39*rand()),.30+.22*rand(),rise*(.70+.45*rand()),
                side*(sweep+.12*y),true,1);
        }
        for(let i=0;i<118;i++){
            const x=8.2+rand()*5.4,lat=-.61-.56*rand();
            lock(x,angle(lat),2.45+2.08*rand(),.24+.20*rand(),.68+.72*rand(),-side*(.20+.17*rand()),true);
        }
    }
    carvedMane(group,flank,swimming);
    const g=new T.BufferGeometry();
    for(const [name,values,n] of [['position',positions,3],['normal',normals,3],['color',colors,3],['uv',uv,2],
        ['wetShift',wet,3],['coatLift',lift,3],['coatBend',bend,3]])g.setAttribute(name,new T.Float32BufferAttribute(values,n));
    g.setIndex(indices);g.computeBoundingSphere();
    const mat=swimming(new T.MeshPhysicalMaterial({specularIntensity:.10,ior:1.32,map:atlas,alphaTest:.27,side:T.DoubleSide,
        vertexColors:true,roughness:.91,metalness:0}),null,true);
    const mesh=new T.Mesh(g,mat);mesh.name='银青长鬃';mesh.userData.kunCoat=true;mesh.frustumCulled=false;group.add(mesh);
    return atlas;
}

import {shelves,ground} from './mountain-city.js';
import {buildWendao} from './wendao-hall.js';
import * as T from 'three';
import {slopeCourts} from './slope-courts.js';
import {V} from './world.js';
import {localFrame,tiledRoof,sectPalette} from './sect-roofs.js';

function plaque(f,p,label,x,y,z,width,height){
    const cv=document.createElement('canvas');cv.width=1024;cv.height=256;
    const ctx=cv.getContext('2d');
    ctx.fillStyle='#173837';ctx.fillRect(0,0,1024,256);
    for(const [inset,stroke] of [[12,7],[25,2]]){
        ctx.lineWidth=stroke;ctx.strokeStyle='#bd995a';ctx.strokeRect(inset,inset,1024-2*inset,256-2*inset);
    }
    ctx.fillStyle='#efd9a3';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold 146px KaiTi, STKaiti, "Noto Serif CJK SC", SimSun, serif';
    Array.from(label).forEach((c,i)=>ctx.fillText(c,512+(i-(label.length-1)/2)*Math.min(197,800/label.length),134));
    const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    f.box(width+.17,height+.14,.19,p.beam,x,y,z);
    f.w.add(new T.PlaneGeometry(width,height),new T.MeshStandardMaterial({map,roughness:.63}),f.at(x,y,z+.107),V(0,f.yaw,0));
}
function bracket(f,p,x,y,z,s){
    for(let j=0;j<3;j++){
        const a=s*(.56+.40*j),base=y+j*.173*s;
        f.box(a,.13*s,.22*s,j===1?p.blue:p.wood,x,base,z);
        f.box(.22*s,.13*s,a,j===1?p.blue:p.wood,x,base+.073*s,z);
        for(const sign of [-1,1]){
            f.box(.18*s,.17*s,.24*s,p.gold,x+sign*a*.40,base+.105*s,z);
        }
    }
}
function lantern(f,p,m,x,y,z,s){
    f.bar([x,y+.52*s,z],[x,y+1.11*s,z],.025*s,p.gold);
    f.w.add(new T.SphereGeometry(.43*s,14,10),m.light,f.at(x,y,z),V(),V(1,1.27,1));
    for(const dir of [-1,1])f.post(.29*s,.30*s,.10*s,p.gold,x,y+dir*.47*s,z);
    for(let k=0;k<6;k++){
        const a=k*Math.PI/3;
        f.w.tube([f.at(x+.25*s*Math.cos(a),y-.44*s,z+.25*s*Math.sin(a)),f.at(x+.43*s*Math.cos(a),y,z+.43*s*Math.sin(a)),
            f.at(x+.25*s*Math.cos(a),y+.44*s,z+.25*s*Math.sin(a))],.017*s,p.wood);
    }
    f.bar([x,y-.45*s,z],[x,y-.92*s,z],.047*s,p.lacquer,.011*s);
}
function lattice(f,p,x,y,z,w,h){
    f.box(w,h,.11,p.paper,x,y,z);
    for(const sign of [-1,1]){
        f.box(.085,h+.12,.15,p.beam,x+sign*w*.5,y,z+.045);
        f.box(w+.10,.085,.15,p.beam,x,y+sign*h*.5,z+.045);
    }
    for(const a of [-.3,-.10,.10,.3])f.box(.044,h,.14,p.wood,x+a*w,y,z+.07);
    for(const v of [-.35,-.20,0,.22,.36])f.box(w,.041,.14,p.wood,x,y+v*h,z+.07);
}
function hall(w,m,p,{x,y,z,width,depth,height,yaw=0,rank=0,open=false,name}){
    const f=localFrame(w,x,y,z,yaw),hx=width/2,hz=depth/2,eave=rank===2?1.9:rank===1?1.12:.62;
    f.box(width+.59,.35,depth+.55,m.trim,0,.20,0);
    f.box(width+.34,.16,depth+.33,m.stone,0,.43,0);
    const wallWidth=width*.81,wallDepth=depth*.79;
    if(!open){
        f.box(wallWidth,height-.65,wallDepth,p.plaster,0,(height+.38)/2,0);
        for(const dir of [-1,1]){
            f.box(wallWidth,.34,wallDepth+.13,p.blue,0,height-.28,0);
            f.box(.18,height-.45,wallDepth+.12,p.wood,dir*wallWidth*.5,height/2+.18,0);
        }
        const bays=rank===2?5:3,slot=wallWidth/bays;
        for(let k=0;k<bays;k++){
            const u=(k-(bays-1)/2)*slot;
            if(k===(bays-1)/2){
                f.box(slot*.91,height*.69,.17,p.beam,u,.51+height*.35,wallDepth*.5+.05);
                for(const sign of [-1,1]){
                    lattice(f,p,u+sign*slot*.207,height*.52,wallDepth*.5+.17,slot*.31,height*.27);
                    f.w.add(new T.TorusGeometry(Math.min(.15,slot*.045),.026,6,14),p.gold,f.at(u+sign*.11,height*.35,wallDepth*.5+.19),V(0,yaw,0));
                }
            }else lattice(f,p,u,height*.52,wallDepth*.5+.08,slot*.75,height*.48);
        }
        for(const sign of [-1,1])for(let i=-1;i<=1;i++){
            f.box(.12,height*.49,depth*.17,p.ink,sign*(wallWidth/2+.045),height*.52,i*depth*.245);
            for(const dz of [-.055,0,.055])f.box(.14,height*.5,.045,p.wood,sign*(wallWidth/2+.08),height*.52,(i*.245+dz)*depth);
        }
    }
    const n=rank===2?6:rank===1?4:3,s=rank===2?1.08:rank===1?.71:.42;
    for(const sign of [-1,1])for(let i=0;i<n;i++){
        const u=-hx+(i/(n-1))*width,rr=rank===2?.32:rank===1?.22:.115;
        f.post(rr*1.57,rr*1.82,.36,m.trim,u,.57,sign*hz);
        f.post(rr*.89,rr,height-.71,p.lacquer,u,.71+(height-.71)/2,sign*hz,16);
        f.post(rr*1.18,rr*1.23,.12,p.gold,u,.79,sign*hz);
        bracket(f,p,u,height-.24,sign*hz,s);
        if(rank===2){
            const z0=sign*hz;
            f.post(.55,.63,.12,m.stone,u,.52,z0,24);
            f.post(.41,.54,.14,m.trim,u,.73,z0,24);
            for(const hand of [-1,1]){
                const toe=u+hand*.70;
                f.bar([u+hand*.17,height-.36,z0],[toe,height+.13,z0+sign*.31],.112,p.beam,.099);
                f.box(.27,.14,.36,p.wood,toe,height+.19,z0+sign*.33);
                f.bar([toe,height+.22,z0+sign*.26],[toe+hand*.14,height+.46,z0+sign*.60],.076,p.blue);
            }
        }
    }
    for(const sign of [-1,1]){
        f.box(width+.60,.42*s+.16,.28,p.blue,0,height+.20*s,sign*hz);
        f.box(width+.55,.082,.35,p.gold,0,height+.36*s,sign*hz);
        f.box(.27,.40*s+.15,depth+.30,p.wood,sign*hx,height+.20*s,0);
    }
    f.box(width+.75,.18,depth+.75,p.beam,0,height+.47*s,0);
    const base=height+.52*s;
    if(rank===2){
        tiledRoof(f,p,width+2*eave,depth+2*eave,3.8,base,{detail:true,rafters:true,turn:.34});
        const apron=hz+.22,blocks=13;
        for(let i=0;i<blocks;i++){
            const cell=(width+.55)/blocks,u=cell*(i-(blocks-1)/2);
            f.box(cell-.025,.23,.24,m.trim,u,.32,apron);
            f.box(cell-.018,.065,.32,m.stone,u,.46,apron);
        }
        const upper=base+3.0;
        f.box(width*.71,2.5,depth*.60,p.wood,0,upper+.85,0);
        for(let i=-3;i<=3;i++)lattice(f,p,i*width*.084,upper+1.03,depth*.302,width*.060,1.05);
        for(const sx of [-1,1]){
            f.box(.14,.19,depth*.68,p.gold,sx*width*.36,upper+1.96,0);
            for(let j=-2;j<=2;j++){
                f.box(.15,.94,.62,p.paper,sx*width*.357,upper+1.02,j*depth*.094);
                for(const v of [-.20,0,.20])f.box(.17,1.01,.046,p.wood,sx*width*.36,upper+1.02,j*depth*.094+v);
            }
        }
        // 额枋彩画以连续回纹围合，梁心嵌菱花，檐下留出阴影层次。
        for(const face of [-1,1])for(let i=0;i<5;i++){
            const bx=(i-2)*width*.20,z0=face*(hz+.17);
            f.box(width*.168,.36,.075,p.blue,bx,height+.13,z0);
            f.box(width*.146,.041,.095,p.gold,bx,height+.25,z0);
            for(const sign of [-1,1]){
                f.bar([bx,height-.01,z0],[bx+sign*.34,height+.13,z0],.034,p.gold);
                f.bar([bx+sign*.34,height+.13,z0],[bx,height+.27,z0],.034,p.gold);
            }
        }
        tiledRoof(f,p,width*.89,depth*.81,4.55,upper+2.10,{detail:true,turn:.31,ridge:.57});
    }else tiledRoof(f,p,width+2*eave,depth+2*eave,rank===1?height*.51:height*.43,base,{turn:rank===1?.33:.20,detail:rank===1,ridge:rank===1?.38:.63});
    if(name)plaque(f,p,name,0,height-.38,hz+.26,Math.min(width*.54,6.9),rank===2?1.50:1.0);
    if(rank>0)for(const sign of [-1,1])lantern(f,p,m,sign*width*.34,height-1.25,hz+.33,rank===2?.84:.56);
    return f;
}
function mountainGate(w,m,p){
    const f=localFrame(w,-8,11.72,25);
    for(const x of [-5.5,-2.76,2.76,5.5])for(const z of [-1.22,1.22]){
        const inner=Math.abs(x)<4,h=inner?6.15:4.28;
        f.box(.93,.46,.89,m.trim,x,.22,z);f.post(.33,.42,.39,m.stone,x,.65,z);
        f.post(.29,.335,h-.72,p.lacquer,x,(h+.72)/2,z,16);bracket(f,p,x,h-.17,z,.74);
    }
    for(const s of [-1,1]){
        const wing=localFrame(w,-8+s*4.15,11.72,25);
        wing.box(3.3,.52,2.65,p.blue,0,4.24,0);
        tiledRoof(wing,p,4.32,3.46,1.29,4.54,{detail:true});
    }
    f.box(6.35,.57,2.85,p.blue,0,6.12,0);
    tiledRoof(f,p,8.24,4.62,2.27,6.43,{detail:true,ridge:.55,turn:.34});
    plaque(f,p,'听澜剑宗',0,5.29,1.49,4.9,1.18);
    for(const s of [-1,1])lantern(f,p,m,s*2.02,4.54,1.52,.65);
    // 听澜山门两侧精雕青石抱鼓石（须弥方座 + 厚重圆鼓石 + 仰莲抱鼓托 + 镇门云纹饰）
    for(const s of [-1,1]){
        const gx=s*2.68,gz=1.92;
        f.box(.66,.26,1.12,m.trim,gx,.13,gz);
        f.box(.54,.30,.94,m.stone,gx,.40,gz);
        f.box(.60,.12,1.02,m.trim,gx,.60,gz);
        const drum=new T.CylinderGeometry(.42,.42,.34,24);
        drum.rotateZ(Math.PI/2);
        f.w.add(drum,m.trim,f.at(gx,1.02,gz+.06));drum.dispose();
        const boss=new T.CylinderGeometry(.24,.24,.39,18);
        boss.rotateZ(Math.PI/2);
        f.w.add(boss,p.gold,f.at(gx,1.02,gz+.06));boss.dispose();
        f.box(.36,.52,.44,m.stone,gx,.88,gz-.24);
        f.w.add(new T.SphereGeometry(.16,12,10),m.trim,f.at(gx,1.46,gz+.06));
    }
}
// 问道殿仪阶正中浮雕云龙丹陛石（御路石）与古朴青石灯笼
function imperialRamp(w,m,p){
    const c=document.createElement('canvas');c.width=512;c.height=1024;
    const ctx=c.getContext('2d');
    ctx.fillStyle='#9ea49b';ctx.fillRect(0,0,512,1024);
    // 外框卷草纹
    ctx.strokeStyle='#6d746d';ctx.lineWidth=18;ctx.strokeRect(24,24,464,976);
    ctx.strokeStyle='#c8ccc2';ctx.lineWidth=6;ctx.strokeRect(42,42,428,940);
    // 底部海水江崖与云海盘龙浮雕
    ctx.strokeStyle='#d6d9ce';ctx.lineWidth=10;
    for(let row=0;row<4;row++){
        const y=840+row*36;
        ctx.beginPath();
        for(let x=52;x<=460;x+=12){
            const yy=y+Math.sin(x*.055+row)*14;
            if(x===52)ctx.moveTo(x,yy);else ctx.lineTo(x,yy);
        }
        ctx.stroke();
    }
    // 盘旋云龙主脊与祥云卷涡
    ctx.strokeStyle='#e0e2d6';ctx.lineWidth=22;ctx.lineCap='round';
    ctx.beginPath();
    ctx.moveTo(256,820);
    ctx.bezierCurveTo(110,720,400,610,240,490);
    ctx.bezierCurveTo(100,380,410,270,256,145);
    ctx.stroke();
    ctx.fillStyle='#e8e6d4';ctx.beginPath();ctx.arc(256,120,34,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#c5cabf';ctx.lineWidth=8;
    for(const [cx,cy,r] of [[155,660,34],[355,560,36],[150,410,38],[355,310,34],[185,200,28],[325,205,28]]){
        ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*1.65);ctx.stroke();
    }
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    const rampMat=new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.12,roughness:.76});

    // 仪阶起止坐标：(-5, 25.95, -2.15) -> (-5, 30.02, -7.45)
    const z0=-2.15,y0=26.02,z1=-7.45,y1=30.06,cx=-5;
    const len=Math.hypot(z1-z0,y1-y0),pitch=Math.atan2(y1-y0,z0-z1);
    const midY=(y0+y1)/2+.05,midZ=(z0+z1)/2;
    const slab=new T.BoxGeometry(1.56,.26,len);
    w.add(slab,m.trim,V(cx,midY-.04,midZ),V(pitch,0,0));slab.dispose();
    const face=new T.PlaneGeometry(1.36,len-.18);
    face.rotateX(-Math.PI/2);
    w.add(face,rampMat,V(cx,midY+.105,midZ),V(pitch,0,0));face.dispose();
    // 两侧青石夹边条石与仪阶底端石灯笼
    for(const s of [-1,1]){
        const curb=new T.BoxGeometry(.18,.34,len+.08);
        w.add(curb,m.stone,V(cx+s*.84,midY+.03,midZ),V(pitch,0,0));curb.dispose();
        const lx=cx+s*2.32,lz=-1.92,ly=25.95;
        w.box(.54,.16,.54,m.stone,V(lx,ly+.08,lz));
        w.cyl(.12,.17,1.25,m.trim,V(lx,ly+.78,lz),6);
        w.cyl(.30,.19,.16,m.stone,V(lx,ly+1.48,lz),6);
        w.cyl(.21,.21,.36,m.light,V(lx,ly+1.74,lz),6);
        w.cyl(.08,.44,.22,m.stone,V(lx,ly+2.02,lz),6);
        w.add(new T.SphereGeometry(.075,8,6),p.gold,V(lx,ly+2.18,lz));
    }
}
function starTower(w,m,p,scene){
    const x=33,z=-34,y=49;let base=y;
    for(let i=0;i<3;i++){
        const width=6.04-i*.94,height=i===0?3.65:2.81;
        hall(w,m,p,{x,y:base,z,width,depth:width,height,rank:1,open:i>0,name:i===0?'七星阁':null});
        const floor=localFrame(w,x,base,z);
        // 内筒贯穿逐层收分的屋顶，承托上一层回廊；开敞的外圈保留远望通道。
        const core=width*.55;
        floor.box(core,height+1.97,core,p.wood,0,(height+1.97)/2,0);
        floor.box(core+.14,.14,core+.14,p.blue,0,height+1.70,0);
        for(const sign of [-1,1]){
            if(i>0){
                for(let j=-1;j<=1;j++)lattice(floor,p,j*core*.26,height*.57,sign*(core*.50+.08),core*.18,height*.42);
                for(let n=-2;n<=2;n++){
                    floor.post(.04,.055,.72,p.wood,n*width*.20,.75,sign*.49*width);
                    floor.post(.04,.055,.72,p.wood,sign*.49*width,.75,n*width*.20);
                }
                floor.box(width-.14,.093,.12,p.gold,0,1.10,sign*width*.49);
                floor.box(.12,.093,width-.14,p.gold,sign*width*.49,1.10,0);
            }
        }
        base+=height+1.88;
    }
    const f=localFrame(w,x,base-.1,z);
    f.post(.19,.43,1.45,p.gold,0,.46,0);
    f.post(.67,.94,.46,p.blue,0,.3,0);
    // 七星阁顶三重浑仪改为动态节点，按星象倾角缓慢自转、中心青玉星核呼吸微光
    if(scene){
        const armillary=new T.Group();
        armillary.name='七星浑仪';
        armillary.position.copy(f.at(0,1.66,0));
        const rings=[];
        const ringGeo=new T.TorusGeometry(1.38,.055,8,72);
        const specs=[
            {rot:[.18,0,.30],scale:1.0,axis:'y',speed:.16},
            {rot:[1.25,.14,.55],scale:.88,axis:'x',speed:-.21},
            {rot:[.71,.21,-.76],scale:.75,axis:'z',speed:.28}
        ];
        for(const sp of specs){
            const holder=new T.Group();
            holder.rotation.set(...sp.rot);
            const ring=new T.Mesh(ringGeo,p.gold);
            ring.scale.setScalar(sp.scale);
            ring.castShadow=true;
            holder.add(ring);
            armillary.add(holder);
            rings.push({ring,axis:sp.axis,speed:sp.speed});
        }
        const core=new T.Mesh(new T.SphereGeometry(.31,20,14),p.jade);
        armillary.add(core);
        scene.add(armillary);
        return t=>{
            armillary.rotation.y=t*.065;
            for(const r of rings)r.ring.rotation[r.axis]=t*r.speed;
            core.scale.setScalar(1+.06*Math.sin(t*2.1));
        };
    }
    for(const [a,b,c] of [[.18,0,.30],[1.25,.14,.55],[.71,.21,-.76]]){
        w.add(new T.TorusGeometry(1.38,.055,7,72),p.gold,f.at(0,1.66,0),V(a,b,c));
    }
    w.add(new T.SphereGeometry(.30,18,12),p.jade,f.at(0,1.66,0));
    return ()=>{};
}
export function buildSect(w,m,homes,scene){
    const p=sectPalette();
    buildWendao(w,m,p,plaque);
    for(const [x,z,y,width,depth,yaw,name] of shelves){
        const tower=!!name;
        const f=hall(w,m,p,{x,y,z,width,depth,yaw,rank:tower?1:0,height:tower?4.12:3.05});
        if(tower){
            hall(w,m,p,{x,y:y+5.18,z,width:width*.78,depth:depth*.76,yaw,rank:1,height:3.85,name});
            f.box(width*.76,1.48,depth*.72,p.wood,0,5.19,0);
            for(const side of [-1,1]){
                f.box(.22,.19,depth+1.36,m.trim,side*(width*.5+.38),1.21,0);
                for(let j=-3;j<=3;j++)f.post(.076,.11,1.15,m.trim,side*(width*.5+.38),.74,j*depth/5.4);
            }
        }
        // 岩台向下消化高差，正门留出踏步。
        const stairRun=depth*.5+.41;
        for(let j=0;j<4;j++){
            const zz=stairRun+.36*j;
            f.box(width*.50+.16*j,.18,.388,m.trim,0,.43-.165*j,zz);
            if(j===3)for(const side of [-1,1]){
                const a=f.at(side*width*.21,-.13,zz);
                w.beam(V(a.x,Math.min(a.y-.28,ground(a.x,a.z)-.28),a.z),a,.098,p.beam);
            }
        }
        for(const side of [-1,1])f.bar([side*width*.21,.27,stairRun-.23],[side*width*.21,-.26,stairRun+1.15],.119,p.wood);
    }

    for(const x of [-12.3,2.3])hall(w,m,p,{x,y:24,z:-1.9,width:4.48,depth:8.1,height:3.55,yaw:x<0?.04:-.04});
    for(const [x,y,z,sz] of [[19,19,-10,3.1],[-24,14,9,3.0],[12,13,17,3.05],[-20,12,20,2.9],[6,12,23,2.55]])
        hall(w,m,p,{x,y,z,width:sz,depth:sz*.90,height:sz*.97,open:true});
    // 木栈支柱从实际岩面起算，按坡长分段，端部落在原有山巷边上。
    function trestle(points,span){
        for(let k=1;k<points.length;k++){
            const [x,y,z]=points[k-1], [xx,yy,zz]=points[k];
            const length=Math.hypot(xx-x,zz-z),yaw=Math.atan2(xx-x,zz-z);
            const n=Math.ceil(Math.max(Math.abs(yy-y)/.224,length/.41));
            const at=(i,s)=>{
                const u=i/n;
                return V(x+(xx-x)*u+s*Math.cos(yaw),y+(yy-y)*u,z+(zz-z)*u-s*Math.sin(yaw));
            };
            for(let i=0;i<=n;i++){
                const q=at(i,0);q.y-=.09;
                w.box(span,.18,length/n+.04,i%6?p.beam:p.wood,q,yaw);
            }
            for(const s of [-1,1]){
                const count=Math.ceil(length/1.52);
                for(let j=0;j<=count;j++){
                    const a=at(n*j/count,s*(span*.5-.1));
                    const foot=a.clone();foot.y=Math.min(ground(foot.x,foot.z)-.35,a.y-.4);
                    w.beam(foot,a.clone().add(V(0,.92,0)),.087,p.wood);
                    if(j===count)continue;
                    const b=at(n*(j+1)/count,s*(span*.5-.1));
                    for(const h of [-.24,.42,.86])w.beam(a.clone().add(V(0,h,0)),b.clone().add(V(0,h,0)),h<0?.125:.055,h<0?p.beam:p.lacquer);
                    if(foot.y<a.y-1.5)w.beam(a.clone().add(V(0,-1.45,0)),b.clone().add(V(0,-.28,0)),.068,p.beam);
                }
            }
        }
    }
    trestle([[-30.34,27.43,-11.62],[-29.3,25.81,-9.11],[-25.8,23.4,-9.48],[-23.73,21.17,-9.93]],1.43);
    trestle([[10.21,31.14,-27.38],[9,29.8,-25.95],[5.42,27.82,-25.35]],1.55);
    trestle([[-20.1,30.65,-31.58],[-19.7,28.42,-29.94]],1.32);
    slopeCourts(w,m,p,homes);
    const fore=localFrame(w,-5,30,-15.5);
    for(const x of [-6.2,6.2]){
        const z=6.65;
        fore.post(.50,.62,.26,m.trim,x,.13,z);
        for(const dx of [-.30,.30])fore.bar([x+dx,.22,z],[x+dx*.75,.75,z],.075,p.gold);
        const profile=[[.13,.52],[.37,.60],[.53,.78],[.58,.94],[.46,1.01],[.52,1.10]];
        w.add(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),28),p.ridge,fore.at(x,0,z));
        for(const dir of [-1,1])w.tube([fore.at(x+dir*.44,.84,z),fore.at(x+dir*.71,1.12,z),fore.at(x+dir*.63,1.27,z)],.056,p.gold);
        for(let j=-1;j<=1;j++)fore.bar([x+j*.12,.92,z],[x+j*.19,1.67+.08*Math.cos(j),z],.018,p.beam);
    }
    for(const dir of [-1,1]){
        for(let i=0;i<7;i++){
            const z=-6.6+i*2.15;fore.post(.13,.18,.86,m.trim,dir*12.04,.53,z,8);
            if(i<6)for(const yy of [.38,.75])fore.bar([dir*12.04,yy,z],[dir*12.04,yy,z+2.15],.075,m.trim);
        }
    }
    mountainGate(w,m,p);imperialRamp(w,m,p);p.animateArmillary=starTower(w,m,p,scene);
    hall(w,m,p,{x:-37,y:43,z:-22,width:4.45,depth:3.94,height:3.83,rank:1,open:true,name:'听涛亭'});
    return p;
}

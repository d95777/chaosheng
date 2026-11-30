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
}
function starTower(w,m,p){
    const x=33,z=-34,y=49;let base=y;
    for(let i=0;i<3;i++){
        const width=5.3-i*.85,height=i===0?3.65:2.81;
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
    for(const [a,b,c] of [[.18,0,.30],[1.25,.14,.55],[.71,.21,-.76]]){
        w.add(new T.TorusGeometry(1.38,.055,7,72),p.gold,f.at(0,1.66,0),V(a,b,c));
    }
    w.add(new T.SphereGeometry(.30,18,12),p.jade,f.at(0,1.66,0));
}
export function buildSect(w,m,homes){
    const p=sectPalette();
    buildWendao(w,m,p,plaque);
    for(const x of [-12.3,2.3])hall(w,m,p,{x,y:24,z:-1.9,width:4.48,depth:8.1,height:3.55,yaw:x<0?.04:-.04});
    for(const [x,y,z,sz] of [[-15,24,-20,3.15],[6,24,-21,3.3],[19,19,-10,3.1],[-24,14,9,3.0],[12,13,17,3.05],[-20,12,20,2.9],[6,12,23,2.55]])
        hall(w,m,p,{x,y,z,width:sz,depth:sz*.90,height:sz*.97,open:true});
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
            const z=-6.6+i*2.15;fore.post(.13,.18,.86,m.trim,dir*8.72,.53,z,8);
            if(i<6)for(const yy of [.38,.75])fore.bar([dir*8.72,yy,z],[dir*8.72,yy,z+2.15],.075,m.trim);
        }
    }
    mountainGate(w,m,p);starTower(w,m,p);
    hall(w,m,p,{x:-37,y:43,z:-22,width:4.45,depth:3.94,height:3.83,rank:1,open:true,name:'听涛亭'});
    return p;
}

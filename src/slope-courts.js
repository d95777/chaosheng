import * as T from 'three';
import {V} from './world.js';
import {localFrame,tiledRoof} from './sect-roofs.js';

import {leanRoof,vessel,grille,threshold,pillar,bench,circularWindow} from './court-carpentry.js';
import {dressYard} from './court-yards.js';

// 弟子院的硬山屋面从正脊向前后两侧落水，端部随山墙收住。
function gables(f,p,width,depth,top,rise,stepped){
    const hw=width/2,hd=depth/2;
    const profile=z=>top+rise*(1-Math.abs(z)/hd)**1.36;
    for(const sign of [-1,1]){
        const pos=[],uv=[],idx=[],n=15;
        for(let j=0;j<=n;j++)for(const u of [-1,1]){
            const z=sign*hd*j/n,pt=f.at(u*hw,profile(z),z);pos.push(pt.x,pt.y,pt.z);uv.push((u+1)*hw/.62,(z+hd)/.98);
            if(j&&u===1){const k=j*2;idx.push(k-2,k,k-1,k-1,k,k+1);}
        }
        const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();f.w.add(g,p.slate);
        f.box(width,.13,.15,p.ridge,0,top,sign*hd);
    }
    f.box(width+.18,.18,.23,p.ridge,0,top+rise+.045,0);
    for(const side of [-1,1]){
        const x=side*(hw-.10),inner=hd*.80;
        const line=stepped?[[ -inner,top+.21],[-inner*.63,top+.21],[-inner*.63,top+rise*.70],[-inner*.27,top+rise*.70],
            [-inner*.27,top+rise+.34],[inner*.27,top+rise+.34],[inner*.27,top+rise*.70],[inner*.63,top+rise*.70],
            [inner*.63,top+.21],[inner,top+.21]]:
            [[-inner,top+.02],[0,top+rise+.06],[inner,top+.02]];
        const bottom=top-(stepped?.82:.13);
        const shape=new T.Shape();shape.moveTo(-inner,bottom);for(const q of line)shape.lineTo(...q);shape.lineTo(inner,bottom);shape.closePath();
        const g=new T.ExtrudeGeometry(shape,{depth:.16,bevelEnabled:false});
        g.rotateY(-Math.PI/2);f.w.add(g,p.plaster,f.at(x,0,0),V(0,f.yaw,0));
        for(let j=1;j<line.length;j++){
            const [z0,h0]=line[j-1],[z1,h1]=line[j];
            if(Math.abs(z1-z0)>.03)f.bar([x,h0+.04,z0],[x,h1+.04,z1],.095,p.ridge);
        }
    }
}

function plasterGrain(){
    const size=256,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d'),image=ctx.createImageData(size,size);
    function patch(u,v,nx,ny){
        const x=u*nx,y=v*ny,i=Math.floor(x),j=Math.floor(y);
        const hash=(a,b)=>{const h=Math.sin((a%nx)*127.1+(b%ny)*311.7+4.2)*43758.5453;return h-Math.floor(h);};
        const fade=t=>t*t*(3-2*t),a=fade(x-i),b=fade(y-j);
        return T.MathUtils.lerp(T.MathUtils.lerp(hash(i,j),hash(i+1,j),a),T.MathUtils.lerp(hash(i,j+1),hash(i+1,j+1),a),b);
    }
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
        const u=x/size,v=y/size;
        const grain=202+patch(u,v,4,5)*24+patch(u,v,17,12)*14+patch(u,v,55,9)*9+patch(u,v,128,128)*6;
        const at=(y*size+x)*4;image.data.set([grain,grain,grain-2,255],at);
    }
    ctx.putImageData(image,0,0);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    return map;
}
function palette(p){
    const solid=(color,roughness=.86)=>new T.MeshStandardMaterial({color,roughness,side:T.DoubleSide});
    const grain=plasterGrain();
    const plaster=color=>{
        const mat=new T.MeshStandardMaterial({color,map:grain,bumpMap:grain,bumpScale:.038,roughness:.94,side:T.DoubleSide});
        // 3A 建筑粉墙岁月做旧：世界空间垂直雨水冲刷渍 + 墙脚返潮青苔 + 局部斑驳风化
        mat.customProgramCacheKey=()=>'aaa-plaster-'+color;
        mat.onBeforeCompile=s=>{
            s.vertexShader=s.vertexShader
                .replace('#include <common>','#include <common>\nvarying vec3 wallWorld;')
                .replace('#include <begin_vertex>','#include <begin_vertex>\nwallWorld=(modelMatrix*vec4(position,1.)).xyz;');
            s.fragmentShader=s.fragmentShader
                .replace('#include <common>',`#include <common>
                    varying vec3 wallWorld;
                    float wHash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
                    float wNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(wHash(i),wHash(i+vec2(1,0)),f.x),mix(wHash(i+vec2(0,1)),wHash(i+1.),f.x),f.y);}`)
                .replace('#include <color_fragment>',`#include <color_fragment>
                    vec2 wp2=vec2(wallWorld.x+wallWorld.z,wallWorld.y);
                    float blotch=wNoise(wp2*.45);
                    float streak=wNoise(vec2((wallWorld.x+wallWorld.z)*2.6,wallWorld.y*.28+blotch*1.2));
                    float dampStreak=smoothstep(.52,.88,streak)*(.4+.6*blotch);
                    // 垂直雨痕压暗与古旧暖灰斑驳
                    diffuseColor.rgb*=mix(vec3(1.),vec3(.68,.72,.70),dampStreak*.52);
                    diffuseColor.rgb*=.89+.20*blotch;
                    // 局部墙面返潮淡青苔渍
                    float moss=smoothstep(.64,.90,blotch*.65+wNoise(wp2*1.9)*.35);
                    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.66,.78,.60),moss*.42);`);
        };
        return mat;
    };
    const tile=p.tile.clone();tile.color.set('#aab3af');tile.clearcoat=.13;tile.clearcoatRoughness=.40;tile.roughnessMap=null;tile.roughness=.59;
    const canvas=document.createElement('canvas');canvas.width=192;canvas.height=300;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#9c553c';ctx.fillRect(0,0,192,300);
    ctx.strokeStyle='#c5a16e';ctx.lineWidth=3;ctx.strokeRect(10,13,172,269);
    ctx.fillStyle='#f3d7a2';ctx.textAlign='center';ctx.font='bold 138px "KaiTi","SimSun",serif';ctx.fillText('茶',96,193);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    return {...p,slate:tile,plaster:plaster(p.plaster.color),ochre:plaster('#bcab80'),ash:plaster('#9e9c91'),timber:solid('#695146'),
        wicker:solid('#9b7951'),straw:solid('#bd9d70'),leaf:solid('#596d45'),dryLeaf:solid('#89814c'),
        stem:solid('#687e50'),ceramic:solid('#51716a',.38),grit:solid('#737773'),
        pool:solid('#435451',.35),cloth:new T.MeshStandardMaterial({map,roughness:.95,side:T.DoubleSide})};
}
function planks(f,p,x,z,w,d,y){
    const count=Math.ceil(d/.22);
    for(let j=0;j<count;j++)f.box(w,.08,d/count-.012,p.wood,x,y,z+d*((j+.5)/count-.5));
}
function room(f,p,m,h,w,d,height,setback,sideCut,wall){
    const front=d/2,back=-front,facade=front-setback,ww=w-sideCut,cx=-sideCut/2,door=-.15*w;
    f.box(w+.16,.255,d+.18,m.trim,0,.128,0);
    if(h.use==='tea'){
        const recess=.68,inside=facade-recess,opening=.50;
        f.box(ww,height,inside-back,wall,cx,.24+height/2,(back+inside)/2);
        for(const [left,right] of [[cx-ww/2,door-opening],[door+opening,cx+ww/2]]){
            f.box(right-left,height,recess,wall,(left+right)/2,.24+height/2,(facade+inside)/2);
        }
        f.box(opening*2,height-1.91,recess,wall,door,.24+1.91+(height-1.91)/2,(facade+inside)/2);
        f.box(.92,1.86,.055,p.timber,door,1.18,inside+.032);
        for(const side of [-1,1])f.box(.082,1.92,.17,p.beam,door+side*opening,1.20,facade+.048);
        f.box(1.12,.14,.16,p.beam,door,2.17,facade+.06);
        for(let j=0;j<4;j++)f.box(.055,1.73,.064,p.wood,door-.41,1.16,facade-j*.15);
    }else f.box(ww,height,facade-back,wall,cx,.24+height/2,(back+facade)/2);
    if(h.use!=='tea')f.box(ww+.05,.31,facade-back+.05,h.use==='forge'?m.stone:p.beam,cx,.395,(back+facade)/2);
    f.box(ww+.08,.12,facade-back+.10,p.beam,cx,height+.17,(back+facade)/2);
    for(const sign of [-1,1]){
        const u=cx+sign*(ww/2-.045);
        for(const z of [facade-.04,back+.07])f.box(.12,height,.12,p.wood,u,.24+height/2,z);
        const at=f.at(u+sign*.085,0,-.12*d),side=localFrame(f.w,at.x,at.y,at.z,f.yaw+sign*Math.PI/2);
        if(h.use==='study'){
            circularWindow(side,p,0,1.95,.018,.49);
            side.box(d*.76,.083,.15,p.beam,0,2.79,0);
        }else if(h.use==='herbs'){
            const span=d*.49;
            side.box(span,.55,.06,p.ink,0,1.78,0);
            for(let j=0;j<5;j++)side.box(span+.04,.058,.12,p.wicker,0,1.56+j*.108,.045);
            leanRoof(side,p,0,span+.29,-.01,.30,2.20,2.10);
        }else if(h.use==='forge'){
            for(const x of [-d*.155,d*.155]){
                side.box(.33,.52,.065,p.ink,x,1.71,.002);
                side.box(.51,.095,.18,m.stone,x,2.02,.019);
                side.box(.49,.086,.16,m.stone,x,1.42,.019);
                side.box(.042,.54,.093,m.bronze,x,1.71,.038);
            }
        }else{
            grille(side,p,0,1.57,.012,d*.53,.67,'tea');
            side.box(d*.61,.078,.23,p.wood,0,1.17,.07);
        }
    }
    // 从对坡也能分清后立面，临崖木廊的后门另由院基模块生成。
    if(h.use==='study'){
        const at=f.at(0,0,back-.044),rf=localFrame(f.w,at.x,at.y,at.z,f.yaw+Math.PI);
        circularWindow(rf,p,-w*.23,height*.63,0,Math.min(.43,height*.15));
    }else{
        for(const u of [cx-ww*.24,cx+ww*.24]){
            f.box(ww*.29,.66,.078,p.ink,u,height*.61,back-.03);
            const slats=h.use==='herbs'?4:2;
            for(let i=0;i<slats;i++)f.box(ww*.31,.038,.12,p.wood,u,height*.61+.52*((i+.5)/slats-.5),back-.064);
        }
    }
    if(h.use!=='tea')threshold(f,p,m,door,facade+.075);
    if(h.use==='study'){
        for(const s of [-1,1])grille(f,p,door+s*.18,1.53,facade+.20,.267,.65,'books');
        grille(f,p,door,2.33,facade+.085,.93,.21,'books');
    }else if(h.use==='forge'){
        for(const y of [.76,1.62])for(const s of [-1,1]){
            f.box(.33,.065,.047,m.dark,door+s*.183,y,facade+.235);
            for(const r of [-1,1])f.post(.020,.023,.072,m.bronze,door+s*.183+r*.119,y,facade+.258);
        }
    }
    return facade;
}
function study(f,p,m,h,w,d,H){
    const front=d/2,z=room(f,p,m,h,w,d,H,.64,0,p.plaster);
    const e=front+Math.min(.59,.32*h.porch+.12),post=.43*w;
    planks(f,p,0,(z+front)/2,w-.06,front-z+.09,.255);
    for(const side of [-1,1]){
        pillar(f,p,m,side*post,front+.07,.25,2.09,.070);
        f.bar([side*post,1.90,front+.07],[side*(post-.29),2.29,front+.07],.041,p.wood);
    }
    leanRoof(f,p,0,w+.18,z-.085,e,2.72,2.32);
    f.box(w-.11,.16,.15,p.beam,0,2.29,front+.07);
    const wx=w*.265;
    grille(f,p,wx,1.49,z+.07,w*.25,1.00,'books');
    // 高封火墙、挑出的影壁和月窗共同形成书舍的入口轮廓。
    const screenX=-w*.40;
    f.box(w*.24,1.09,.15,p.plaster,screenX,.84,front+.10);
    f.box(w*.265,.10,.22,p.ridge,screenX,1.42,front+.10);
    for(let j=0;j<4;j++)f.box(.034,.71,.17,p.wood,screenX+(j-1.5)*w*.047,.88,front+.11);
    if(H>3.22)circularWindow(f,p,0,H-.37,z+.07,.27);
    gables(f,p,w+.24,d+.39,H+.19,.94+.13*h.porch,true);
}
function herbs(f,p,m,h,w,d,H){
    const front=d/2,z=room(f,p,m,h,w,d,H,.42,0,p.ochre);
    const lip=front+Math.min(.62,h.porch*.50),ridge=-d*.25,back=-front-.23;
    const high=H+1.06,low=H+.06,rear=H+.37;
    leanRoof(f,p,0,w+.48,ridge-.02,lip,high,low);
    leanRoof(f,p,0,w+.48,ridge,back,high,rear);
    f.box(w+.55,.12,.14,p.ridge,0,high+.028,ridge);
    for(const sign of [-1,1]){
        const x=sign*(w/2-.045);
        for(let j=0;j<9;j++){
            const v=(j+.5)/9,zz=back+(lip-back)*v;
            const roofY=zz<ridge?rear+(high-rear)*(zz-back)/(ridge-back):high+(low-high)*(zz-ridge)/(lip-ridge);
            const size=roofY-H-.14;
            if(size>.05)f.box(.09,size,.042,p.wood,x,H+.15+size/2,zz);
        }
        f.bar([x,H+.16,back],[x,high-.08,ridge],.061,p.beam);
        f.bar([x,high-.08,ridge],[x,low-.09,lip],.061,p.beam);
    }
    // 竹排敞廊压低到可触及的位置，筛匾在檐边接光。
    const outer=front+.46*h.porch;
    for(const sign of [-1,1])pillar(f,p,m,sign*w*.43,front+.06,.22,2.04,.049);
    f.bar([-w*.48,2.27,outer],[w*.48,2.27,outer],.060,p.wicker);
    for(let i=0;i<16;i++){
        const x=w*((i+.5)/16-.5);
        f.bar([x,2.58,z-.05],[x,2.28,outer+.10],.027,p.wicker);
    }
    for(let i=0;i<5;i++){
        const u=(i+.5)/5;
        f.bar([-w*.50,2.58-.30*u,z+(outer-z)*u],[w*.50,2.58-.30*u,z+(outer-z)*u],.019,p.straw);
    }
    f.box(w*.37,.79,.06,p.ink,w*.24,1.40,z+.057);
    for(let i=0;i<5;i++)f.box(w*.38,.055,.115,p.wood,w*.24,1.11+.14*i,z+.08);
}
function forge(f,p,m,h,w,d,H){
    const front=d/2,z=room(f,p,m,h,w,d,H,.23,0,p.ash),door=-.15*w;
    for(const [left,right] of [[-w/2,door-.48],[door+.48,w/2]]){
        f.box(right-left,.72,.13,m.stone,(left+right)/2,.64,z+.07);
    }
    for(const sign of [-1,1])f.box(.10,.72,d-.26,m.stone,sign*w/2,.64,-.11);
    // 正山墙朝街，门上的窄檐由插入墙身的斜撑托起。
    const turn=localFrame(f.w,h.x,h.y,h.z,h.angle+Math.PI/2);
    gables(turn,{...p,plaster:p.ash},d+.50,w+.54,H+.17,.97,false);
    leanRoof(f,p,door,1.52,z-.06,front+.45,2.47,2.20);
    for(const sign of [-1,1])f.bar([door+sign*.57,1.88,z+.06],[door+sign*.57,2.17,front+.29],.061,p.beam);
    const gableZ=front+.36;
    f.box(w+.20,.13,.125,p.beam,0,H+.19,gableZ);
    f.bar([-w*.48,H+.24,gableZ],[-.06,H+.98,gableZ],.051,p.wood);
    f.bar([w*.48,H+.24,gableZ],[.06,H+.98,gableZ],.051,p.wood);
    f.box(.081,.73,.12,p.beam,0,H+.64,gableZ);
    f.box(.42,.40,.08,p.ink,0,H+.43,gableZ+.02);
    for(let j=-1;j<=1;j++)f.box(.42,.035,.11,p.wood,0,H+.43+j*.10,gableZ+.06);
    const cx=w*.31,cz=-d*.06;
    f.box(.42,H+1.59,.48,m.stone,cx,(H+1.59)/2,cz);
    f.box(.45,.36,.52,p.ash,cx,H+1.70,cz);
    for(const side of [-1,1])f.box(.12,.17,.51,p.beam,cx+side*.15,H+1.95,cz);
    f.box(.58,.09,.63,p.ridge,cx,H+2.07,cz);
    const wx=w*.29;
    f.box(w*.26,.60,.09,p.ink,wx,1.65,z+.07);
    for(let i=0;i<3;i++)f.box(.032,.64,.090,m.bronze,wx+(i-1)*w*.066,1.65,z+.12);
}
function tea(f,p,m,h,w,d,H){
    const front=d/2,cut=Math.min(.74,w*.20),z=room(f,p,m,h,w,d,H,.74,cut,p.plaster);
    const edge=w*.5;
    planks(f,p,0,(z+front)/2,w+.03,front-z+.20,.25);
    planks(f,p,edge-cut/2,-.40,cut,d-.69,.25);
    for(const [x,zz] of [[-edge+.09,front+.06],[edge-.06,front+.06],[edge-.06,-.16*d],[edge-.06,-front+.08]]){
        pillar(f,p,m,x,zz,.25,H-.01,.060);
    }
    // 茶寮檐下木雀替与挂廊小暖灯
    f.bar([-edge+.09,H-.42,front+.06],[-edge+.52,H-.04,front+.06],.042,p.beam);
    f.bar([edge-.06,H-.42,front+.06],[edge-.49,H-.04,front+.06],.042,p.beam);
    f.w.add(new T.SphereGeometry(.14,10,8),m.light,f.at(edge-.16,H-.32,front+.06),V(),V(1,1.35,1));
    for(const y of [.63,1.01])f.box(.074,.075,d*.78,p.wood,edge-.05,y,-d*.05);
    bench(f,p,edge-cut*.62,0,cut*.75,.54);
    const eaves={...p,tile:p.slate,gold:p.wood};
    tiledRoof(f,eaves,w+.91,d+.94,1.05,H+.25,{turn:.16,ridge:.29});
    // 正廊和侧廊连成转角。幌子从檐下挑出，坡路两个行进方向都能看到。
    f.bar([edge-.10,2.30,front-.21],[edge-.10,2.35,front+.55],.032,p.beam);
    const g=new T.PlaneGeometry(.40,.62,8,14),pos=g.attributes.position;
    for(let i=0;i<pos.count;i++)pos.setZ(i,.025*Math.sin(pos.getX(i)*17+pos.getY(i)*5)+.025*Math.sin(pos.getY(i)*8));
    g.computeVertexNormals();f.w.add(g,p.cloth,f.at(edge-.10,1.97,front+.45),V(0,f.yaw+Math.PI*.34,0));g.dispose();
    f.box(w*.19,.55,.09,p.ink,w*.13,1.65,z+.068);
    f.box(w*.27,.083,.23,p.wood,w*.13,1.36,z+.14);
}
export function slopeCourts(w,m,sect,homes){
    const p=palette(sect);
    const types={study,herbs,forge,tea},heights={study:3.60,herbs:2.52,forge:2.81,tea:2.46};
    for(const h of homes){
        const f=localFrame(w,h.x,h.y,h.z,h.angle);
        const H=heights[h.use]+.115*(h.bh-5);
        types[h.use](f,p,m,h,h.bw*.89,h.bd*.87,H);
        dressYard(f,p,m,h);
    }
}

import * as T from 'three';
import {localFrame,tiledRoof} from './sect-roofs.js';
import {V} from './world.js';
import {lectureRoof} from './wendao-roof.js';

function mountainScreen(){
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=640;
    const c=canvas.getContext('2d'),sky=c.createLinearGradient(0,0,0,640);
    sky.addColorStop(0,'#a49c7e');sky.addColorStop(.58,'#cfbea0');sky.addColorStop(1,'#aeaa8c');
    c.fillStyle=sky;c.fillRect(0,0,1024,640);
    let seed=4921;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    function profile(x,layer){return 266+layer*68-(47+21*layer)*Math.cos(x*.008+layer*1.7)
        -49*Math.abs(Math.sin(x*.017+layer))-.12*(x-490)*Math.sin(layer+1)+7*Math.sin(x*.077+.7*layer);}
    for(let j=0;j<4;j++){
        c.fillStyle=['#a7ac97','#929b88','#718677','#4d685e'][j];c.beginPath();c.moveTo(0,640);
        for(let x=0;x<=1024;x+=4)c.lineTo(x,profile(x,j));c.lineTo(1024,640);c.fill();
        c.strokeStyle='rgba(49,64,53,.24)';c.lineWidth=1.5;
        for(let n=0;n<230;n++){
            const x=1024*rand(),y=profile(x,j)+4+rand()*24,len=10+rand()*75;
            c.beginPath();c.moveTo(x,y);c.bezierCurveTo(x-7,y+12,x-6,y+len*.62,x-18-rand()*13,y+len);c.stroke();
        }
    }
    c.fillStyle='#a66045';c.beginPath();c.arc(711,133,26,0,2*Math.PI);c.fill();
    for(let i=0;i<11000;i++){c.fillStyle=rand()<.5?'rgba(240,219,178,.09)':'rgba(45,43,31,.08)';c.fillRect(rand()*1024,rand()*640,2,1);}
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    return new T.MeshStandardMaterial({map,roughness:.96,emissive:'#a3956f',emissiveMap:map,emissiveIntensity:.16});
}
function cloudBand(){
    const canvas=document.createElement('canvas');canvas.width=768;canvas.height=96;
    const c=canvas.getContext('2d');c.fillStyle='#334f4d';c.fillRect(0,0,768,96);
    for(const y of [8,86]){c.fillStyle='#aa8957';c.fillRect(0,y,768,2);}
    for(const mirror of [false,true]){
        c.save();if(mirror){c.translate(768,0);c.scale(-1,1);}
        c.strokeStyle='#9f8b66';c.lineWidth=3;
        c.beginPath();c.moveTo(13,62);c.bezierCurveTo(66,71,50,23,95,30);c.bezierCurveTo(127,34,122,62,99,56);
        c.bezierCurveTo(83,48,91,39,102,43);c.stroke();
        c.beginPath();c.moveTo(119,51);c.bezierCurveTo(168,13,185,70,226,55);c.bezierCurveTo(259,30,300,34,334,47);c.stroke();
        c.restore();
    }
    c.strokeStyle='#bb9e70';c.lineWidth=3;c.beginPath();c.moveTo(341,48);c.lineTo(382,31);c.lineTo(427,48);c.lineTo(382,65);c.closePath();c.stroke();
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    return new T.MeshStandardMaterial({map,roughness:.84});
}
export function lightWendao(scene){
    // 东侧漏窗投进的暖反射，衰减到门槛之内。
    const bounce=new T.SpotLight(0xffe1ad,72,9.1,.77,.74,2);
    bounce.position.set(.35,34.02,-15.05);bounce.target.position.set(-5,31.93,-18.4);
    scene.add(bounce,bounce.target);
}
function carvedArm(f,p,x,y,z,width,turn){
    const W=width/2,shape=new T.Shape();
    shape.moveTo(-W,.24);shape.lineTo(W,.24);shape.lineTo(W,.075);shape.lineTo(.82*W,.075);
    shape.quadraticCurveTo(.71*W,-.13,.41*W,-.15);shape.lineTo(.18*W,-.19);
    shape.lineTo(-.18*W,-.19);shape.lineTo(-.41*W,-.15);shape.quadraticCurveTo(-.71*W,-.13,-.82*W,.075);
    shape.lineTo(-W,.075);shape.closePath();
    const g=new T.ExtrudeGeometry(shape,{depth:.24,bevelEnabled:true,bevelSegments:1,bevelSize:.021,bevelThickness:.017});
    g.translate(0,0,-.12);f.w.add(g,p.wood,f.at(x,y,z),V(0,turn,0));g.dispose();
}
function dougong(f,p,x,z,outward,turn){
    const dx=Math.sin(turn),dz=Math.cos(turn);
    const tip=(reach)=>[x+dx*reach*outward,z+dz*reach*outward];
    f.box(.67,.33,.64,p.beam,x,5.10,z);
    for(let j=0;j<3;j++){
        const y=5.34+j*.40,[tx,tz]=tip(j*.37),span=1.06+j*.50;
        carvedArm(f,p,tx,y,tz,span,turn);
        carvedArm(f,p,tx,y+.14,tz,1.09+j*.37,turn+Math.PI/2);
        const [fx,fz]=tip((j+1)*.37);
        f.box(.35,.21,.36,p.blue,fx,y+.27,fz);
        for(const s of [-1,1])f.box(.34,.20,.32,p.beam,tx+s*.40*span*dz,y+.29,tz-s*.40*span*dx);
    }
    const [outerX,outerZ]=tip(1.42);
    f.bar([x,5.10,z],[outerX,6.39,outerZ],.145,p.wood,.175);
}
export function buildWendao(w,m,p,plaque){
    const f=localFrame(w,-5,30,-15.5),axes=[-8.05,-5.05,-2.14,2.14,5.05,8.05],Z=4.42;
    const band=cloudBand();
    const paper=new T.MeshStandardMaterial({color:'#a89e81',roughness:.96});
    const stone=new T.MeshStandardMaterial({color:'#7c8076',roughness:.82});
    // 柱础落在现有台地内，前廊占整进深的一间，踏道落回仪阶轴线。
    f.box(17.4,.30,10.58,m.stone,0,.14,0);f.box(17.60,.17,10.76,m.trim,0,.365,0);
    for(let j=0;j<3;j++)f.box(4.96+.13*j,.15*(3-j),.47,stone,0,.075*(3-j),5.45+.39*j);
    for(let j=0;j<7;j++){
        const n=9,z=-4.85+j*1.56;
        for(let i=0;i<n;i++)f.box(1.91,.065,1.50,stone,(i-4)*1.93,.48,z);
    }
    function column(x,z){
        const shape=[[.66,.50],[.67,.54],[.56,.60],[.53,.67],[.48,.75],[.43,.80],[.42,.86]];
        const g=new T.LatheGeometry(shape.map(([r,h])=>new T.Vector2(r,h)),32);w.add(g,m.trim,f.at(x,0,z));g.dispose();
        const drum=new T.LatheGeometry([[.435,.78],[.422,1.2],[.401,3.48],[.365,4.90],[.38,5.07]]
            .map(([r,h])=>new T.Vector2(r,h)),32);w.add(drum,p.lacquer,f.at(x,0,z));drum.dispose();
        f.post(.44,.445,.085,p.beam,x,.89,z,28);
    }
    for(const s of [-1,1]){
        for(const x of axes){column(x,s*Z);dougong(f,p,x,s*Z,s,0);}
        for(let i=0;i<5;i++){
            const x=(axes[i]+axes[i+1])/2,span=axes[i+1]-axes[i];
            f.box(span,.54,.37,p.beam,x,4.88,s*Z);
            f.box(span-.19,.28,.39,p.blue,x,4.90,s*Z);
            if(s>0){
                const painted=new T.PlaneGeometry(span-.43,.30);
                w.add(painted,band,f.at(x,4.90,Z+.202));painted.dispose();
            }
            for(const hand of [-1,1]){
                const t=x+hand*(span*.5-.70);
                f.bar([t-hand*.32,4.69,s*Z],[t+hand*.24,4.43,s*Z],.085,p.wood);
            }
        }
        f.box(18.58,.31,.38,p.wood,0,6.46,s*(Z+.91));
        f.box(19.41,.20,.26,p.beam,0,6.65,s*(Z+1.35));
        for(const z of [-1.44,1.44]){column(s*8.05,z);dougong(f,p,s*8.05,z,s,Math.PI/2);}
        f.box(.34,.48,9.26,p.beam,s*8.05,4.92,0);
        f.box(.32,.28,10.28,p.wood,s*9.0,6.48,0);
    }
    // 退到檐柱之后的隔扇，门洞正中留空，斜向可以看见屏风和讲席。
    const wallZ=2.20;
    function leaf(frame,x,y,z,width,height,lit){
        frame.box(width,height,.125,p.wood,x,y,z);
        frame.box(width-.13,height*.51,.055,lit?paper:p.ink,x,y+height*.134,z+.082);
        frame.box(width-.17,height*.22,.072,p.beam,x,y-height*.304,z+.084);
        for(const side of [-1,1])frame.box(.062,height-.04,.105,p.beam,x+side*(width*.5-.047),y,z+.079);
        for(const a of [-.26,0,.26])frame.box(.036,height*.52,.086,p.wood,x+a*width,y+height*.134,z+.105);
        for(const b of [-.10,.13,.35])frame.box(width-.12,.044,.086,p.wood,x,y+height*b,z+.11);
    }
    for(const s of [-1,1]){
        for(let b=0;b<2;b++){
            const lo=b?5.05:2.14,hi=b?8.05:5.05,span=hi-lo;
            for(let j=0;j<4;j++)leaf(f,s*(lo+(j+.5)*span/4),2.38,wallZ,span/4-.025,3.70,b===0);
        }
        const hinge=f.at(s*2.09,0,wallZ);
        const door=localFrame(w,hinge.x,hinge.y,hinge.z,s*(-1.06));
        leaf(door,-s*.59,2.39,0,1.17,3.71,false);
        const side=localFrame(w,-5+s*7.8,30,-15.9,s*Math.PI/2);
        for(const z of [-2.8,-.9,.98,2.82]){
            side.box(1.84,.99,.20,p.plaster,z,1.01,0);
            for(let j=0;j<8;j++)side.box(.07,2.44,.14,p.wood,z+(j-3.5)*.22,2.78,0);
            side.box(1.83,.34,.20,p.wood,z,4.17,0);
        }
    }
    f.box(15.8,.38,.30,p.beam,0,4.42,wallZ);
    f.box(15.7,1.72,.18,p.wood,0,5.43,wallZ-.11);
    for(const hand of [-1,1]){
        f.box(.20,1.99,6.58,p.wood,hand*7.8,5.34,-1.12);
        for(const x of [3.55,6.46])f.box(2.5,.54,.085,p.blue,hand*x,5.0,wallZ+.018);
    }
    f.box(16.1,.24,8.25,p.beam,0,6.38,0);
    for(const x of axes)f.box(.33,.48,9.76,p.wood,x,5.77,0);
    f.box(15.53,4.83,.25,p.plaster,0,2.92,-4.30);
    for(let j=-3;j<=3;j++)f.box(.14,4.70,.22,p.wood,j*2.15,2.88,-4.12);
    const back=-3.82;
    f.box(5.02,3.64,.15,p.beam,0,2.87,back);
    const g=new T.PlaneGeometry(4.80,3.42);w.add(g,mountainScreen(),f.at(0,2.87,back+.085));g.dispose();
    for(const s of [-1,1])f.post(.074,.074,3.66,p.gold,s*2.43,2.87,back+.12);
    f.box(4.82,.26,2.42,p.wood,0,.66,-2.19);
    f.box(2.94,.16,.90,p.wood,0,1.44,-1.59);
    f.box(2.63,.20,.13,p.lacquer,0,1.27,-1.14);
    for(const sign of [-1,1]){
        const x=sign*2.06;
        f.post(.25,.30,.13,p.beam,x,.85,-2.35,20);
        f.post(.075,.085,1.03,p.gold,x,1.41,-2.35,14);
        f.post(.27,.21,.36,p.paper,x,2.06,-2.35,8);
        f.post(.28,.28,.05,p.beam,x,2.26,-2.35,8);
    }
    for(const x of [-1.04,1.04])for(const z of [-1.85,-1.35])f.box(.14,.58,.14,p.beam,x,1.05,z);
    for(const x of [-.46,.23])f.box(.56,.10,.36,p.paper,x,1.57,-1.60);
    for(const s of [-1,1])for(let j=0;j<3;j++)f.post(.38,.40,.065,p.wood,s*1.27,.556,.13+j*.63,32);
    // 柱间的斗栱拱卫横匾，匾后仍有门楣和完整的廊深。
    plaque(f,p,'问道殿',0,4.90,Z+.29,3.86,.93);
    // 外槽在原内柱网两边多出一间，保持礼仪轴、门槛和弟子行走面。
    for(const side of [-1,1]){
        f.box(3.32,.34,10.5,m.stone,side*10.35,.17,0);
        f.box(3.48,.18,10.72,m.trim,side*10.35,.41,0);
        for(const z of [-4.42,-1.45,1.45,4.42]){
            const x=side*11.21;
            column(x,z);
            f.box(3.37,.45,.29,p.wood,side*9.64,5.24,z);
            f.box(3.4,.09,.38,p.gold,side*9.64,5.49,z);
            f.box(4.91,.33,.28,p.beam,side*10.52,6.08,z);
            for(let i=0;i<3;i++){
                f.box(.68+.54*i,.24,.45,p.blue,side*(11.26+i*.47),5.58+.29*i,z);
                f.box(.38,.28,.92+i*.37,p.wood,side*(11.27+i*.47),5.68+.29*i,z);
            }
        }
        f.box(.34,.42,9.42,p.wood,side*11.2,5.31,0);
        f.box(.15,.14,9.73,p.gold,side*11.25,5.57,0);
        for(let i=0;i<=10;i++){
            const z=i*.91-4.55;
            f.post(.09,.13,.87,m.trim,side*11.84,.92,z,8);
            if(i<10)for(const y of [.68,1.19])f.box(.15,.11,.93,m.trim,side*11.84,y,z+.455);
        }
    }
    f.box(24.8,.42,10.58,p.beam,0,6.38,0);
    tiledRoof(f,p,30.2,16.6,4.44,6.62,{turn:.46,ridge:.59,rafters:true,detail:true});
    // 两重檐间是通长的窗带。上檐斗栱按每间分攒，上层瓦作沿用逐行瓦垄。
    f.box(17.38,3.43,8.15,p.wood,0,10.06,0);
    for(const s of [-1,1]){
        const z=s*4.13;
        for(const h of [9.08,10.94,11.54]){
            f.box(18.26,.27,.48,p.blue,0,h,z);
            f.box(18.44,.073,.53,p.gold,0,h+.15,z);
        }
        for(let i=-4;i<=4;i++){
            const x=i*1.91;
            f.box(1.41,1.13,.16,p.paper,x,10.03,z);
            for(let j=-3;j<=3;j++)f.box(.061,1.25,.13,p.beam,x+j*.223,10.03,z+s*.108);
            for(const y of [9.5,9.89,10.52])f.box(1.51,.079,.13,p.wood,x,y,z+s*.13);
        }
        for(let i=-5;i<5;i++){
            const x=(i+.5)*1.91;
            f.post(.172,.209,2.26,p.lacquer,x,10.01,z,12);
            for(let j=0;j<3;j++){
                f.box(.57+j*.49,.18,.30,p.wood,x,11.07+.228*j,z+s*.26*j);
                f.box(.19,.16,.76+.31*j,p.gold,x,11.15+.228*j,z+s*.26*j);
            }
        }
        for(let j=-3;j<=3;j++){
            f.box(.15,1.08,.78,p.paper,s*8.72,10.05,j*1.06);
            f.box(.17,1.10,.065,p.wood,s*8.82,10.05,j*1.06);
        }
    }
    lectureRoof(localFrame(w,-5,35.04,-15.5),p);
}

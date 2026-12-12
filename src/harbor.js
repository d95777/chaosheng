import {fleet} from './coastal-craft.js';
import {stoneLanding} from './stone-landing.js';
import {bridgeLevel} from './tide-bridge.js';
import {marketSites} from './mountain-city.js';
import * as T from 'three';
import {V} from './world.js';

function cloth(color, seed){
    const canvas=document.createElement('canvas');
    canvas.width=512;canvas.height=512;
    const c=canvas.getContext('2d');
    c.fillStyle=color;c.fillRect(0,0,512,512);
    for(let i=0;i<512;i+=3){
        c.fillStyle=i%2?'#fff3d00b':'#260d1f15';
        c.fillRect(i,0,1,512);c.fillRect(0,i,512,1);
    }
    c.strokeStyle='#f6c57c';c.lineWidth=3;
    c.strokeRect(15,13,482,485);c.strokeRect(23,21,466,469);
    c.translate(256,250);c.scale(1,1.12);
    c.beginPath();c.arc(0,0,116,-Math.PI*.84,Math.PI*.84);c.stroke();
    c.lineWidth=5;c.beginPath();c.moveTo(-96,51);c.lineTo(-48,-14);c.lineTo(-17,12);c.lineTo(0,-72);c.lineTo(39,8);c.lineTo(62,-15);c.lineTo(100,50);c.stroke();
    c.fillStyle='#f1d394';c.beginPath();c.moveTo(0,-110);c.lineTo(7,-59);c.lineTo(3,39);c.lineTo(-3,39);c.lineTo(-7,-59);c.closePath();c.fill();
    for(let i=0;i<3;i++){c.beginPath();c.moveTo(-82,60+i*11);c.bezierCurveTo(-32,34+i*11,13,86+i*11,80,55+i*11);c.stroke();}
    const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
    return new T.MeshStandardMaterial({map:tex,side:T.DoubleSide,roughness:.83});
}
function panel(w,point,material,nx=14,ny=16){
    const g=new T.PlaneGeometry(1,1,nx,ny),p=g.attributes.position,uv=g.attributes.uv;
    for(let i=0;i<p.count;i++){const v=point(uv.getX(i),uv.getY(i));p.setXYZ(i,v.x,v.y,v.z);}
    g.computeVertexNormals();w.add(g,material);
}

export function buildHarbor(scene,w,m){
    const crimson=cloth('#2b5a59',1),ivory=cloth('#bd986d',2);
    // 摊棚随坡地错落布置，在廊街拐角留出行人的位置。
    for(const [i,p] of marketSites.slice(0,4).entries()){
        const {x,y,z,angle}=p,clothMat=i%2?crimson:ivory;
        const at=(u,v,d)=>V(u,v,d).applyAxisAngle(V(0,1,0),angle).add(V(x,y,z));
        for(const u of [-1.2,1.2])for(const d of [-.76,.76])
            w.beam(at(u,.02,d),at(u,d<0?2.55:2.05,d),.059,m.wood,.04);
        panel(w,(u,v)=>at((u-.5)*2.8,2.54-v*.49-.15*Math.sin(v*Math.PI),v*1.8-.9),clothMat,16,8);
        w.box(2.25,.84,.68,m.wood,at(0,.46,.31),angle);
        for(let i=0;i<6;i++){const p=at(-.87+i*.34,.99,.37);w.add(new T.SphereGeometry(.155,10,8),i%3?m.bronze:m.glass,p);}
    }
    // 听潮桥面 4 位观潮/交谈弟子改由 sect-disciples.js 复用精致 MakeHuman hm08 人模生成，消除简模棋子穿帮。
    return fleet(scene,stoneLanding(w,m));
}

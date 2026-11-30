import {weathered} from './quay-surfaces.js';
import * as T from 'three';
import {V,createWorld} from './world.js';

const mat=(color,kind='wood')=>new T.MeshStandardMaterial({color,...weathered(kind),roughness:.89,side:T.DoubleSide});
const tar=mat('#392e28'),elm=mat('#856346'),edge=mat('#aa8760'),reed=mat('#99845b'),cord=mat('#806c50');
const canvas=mat('#ddc9a3','cloth'),ochre=mat('#ac7852','cloth'),ink=mat('#394f4e');
// 板缝与木纹画在同一张带多级过滤的船板上，远处一个像素可覆盖多条纹理。
function planking(hull){
    const sheet=document.createElement('canvas');sheet.width=1024;sheet.height=512;
    const ctx=sheet.getContext('2d');
    ctx.fillStyle='#c5bbad';ctx.fillRect(0,0,sheet.width,sheet.height);
    ctx.globalAlpha=.47;ctx.drawImage(weathered('wood').map.image,0,0,sheet.width,sheet.height);ctx.globalAlpha=1;
    if(hull){
        ctx.fillStyle='rgba(47,32,26,.68)';ctx.fillRect(0,0,1024,512);
        for(const [v,width,color] of [[.37,6,'#957966'],[.56,7,'#a08470'],[.74,8,'#b09981'],[.91,13,'#c6ab87']]){
            const y=(1-v)*sheet.height;
            ctx.fillStyle='rgba(32,22,16,.38)';ctx.fillRect(0,y+width*.42,1024,2.3);
            ctx.fillStyle=color;ctx.fillRect(0,y-width*.5,1024,width);
        }
    }else{
        const rows=9,dy=sheet.height/rows;
        for(let row=0;row<rows;row++){
            const y=row*dy;
            ctx.fillStyle='rgba(62,40,23,.55)';ctx.fillRect(0,y-.8,1024,2.5);
            ctx.fillStyle='rgba(247,214,161,.18)';ctx.fillRect(0,y+1.7,1024,1.3);
            for(let j=0;j<4;j++){
                const x=((j+.27+(row%3)*.23)/4.2)*1024;
                ctx.fillStyle='rgba(64,43,29,.50)';ctx.fillRect(x,y,2,dy);
            }
        }
    }
    const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace;map.anisotropy=16;
    return new T.MeshStandardMaterial({map,roughness:.96,
        color:hull?'#736054':'#876b50',side:T.DoubleSide});
}
const deckBoards=planking(false),sideBoards=planking(true);
function skin(b,fn,m,n=20,k=5){
    const g=new T.PlaneGeometry(1,1,n,k),uv=g.attributes.uv,p=g.attributes.position;
    for(let i=0;i<p.count;i++){const v=fn(uv.getX(i),uv.getY(i));p.setXYZ(i,v.x,v.y,v.z);}
    g.computeVertexNormals();b.add(g,m);
}
const trace=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
function battenSail(b,z,h,span,furl,cloth){
    const mast=V(0,h+1.5,z-.22),foot=V(0,.55,z);
    b.beam(foot,mast,.12,elm,.055);
    const sheet=(u,v)=>{
        const a=(u-.23)*span*(1-.26*v*v);
        const y=furl?1.92+.56*v+.46*u+.075*Math.sin(v*Math.PI*12):1.85+(h-1.3)*v+u*(.3+v*1.25)-.18*Math.sin(Math.PI*u);
        return V(a*.87+.27*Math.sin(u*Math.PI)*Math.sin(v*Math.PI),y,z+a*.48-.22*v+.10*Math.sin(v*6*Math.PI)**2);
    };
    skin(b,sheet,cloth,14,30);
    for(let j=0;j<=6;j++)b.tube(trace(6,u=>sheet(u,j/6)),j===0||j===6?.057:.032,reed);
    b.tube([mast,sheet(.23,1)],.028,cord);
    for(const s of [-1,1])b.beam(mast,V(s*.98,.83,z+.42),.021,cord);
    const knot=V(span*.58,1.65,z+.55);
    for(const j of [0,2,4,6])b.beam(sheet(1,j/6),knot,.021,cord);
    b.beam(knot,V(.75,.92,z-1.4),.032,cord);
    if(furl)for(let j=1;j<=4;j++){const u=j/5;b.beam(sheet(u,0),sheet(u,1),.036,cord);}
}
function cabin(b,L,W){
    const center=-.16*L,half=.21*L,r=W*.83;
    for(const sign of [-1,1]){
        b.box(.06,.55,2*half,elm,V(sign*r*.95,1.11,center));
        for(const u of [-1,-.33,.33,1])b.beam(V(sign*r,.79,center+half*u),V(sign*r,1.55,center+half*u),.056,elm);
    }
    const canopy=(u,v)=>{const a=(u-.5)*Math.PI;return V(Math.sin(a)*r*1.1,1.48+.83*Math.cos(a),center+(v-.5)*half*2.22);};
    skin(b,canopy,reed,18,9);
    for(let j=0;j<8;j++)b.tube(trace(10,u=>canopy(u,j/7)),.035,elm);
    for(let j=1;j<16;j++)b.tube(trace(3,v=>canopy(j/16,v)),.013,edge);
}
function craft(scene,kind,L,W,x,z,yaw){
    const boat=new T.Group(),b=createWorld(boat);
    boat.name=kind; boat.position.set(x,0,z);boat.rotation.order='YXZ';boat.rotation.y=yaw;
    const width=t=>W*(.50*(1-t)+.14*t+.70*Math.sin(Math.PI*t)**.74);
    const deck=t=>.72+.58*(1-t)**4+.8*t**4;
    const rim=(t,s,v=1)=>V(s*width(t)*(.54+.46*v),-.58+(deck(t)+.58)*v,(t-.5)*L);
    for(const side of [-1,1]){
        skin(b,(t,v)=>rim(t,side,v),sideBoards,34);
        b.tube(trace(30,t=>rim(t,side).add(V(side*.020,.028,0))),.062,edge);
    }
    for(const end of [0,1])skin(b,(u,v)=>rim(end,u*2-1,v),elm,6);
    skin(b,(t,u)=>rim(t,u*2-1),deckBoards,32);
    b.box(.11,1.65,.60,tar,V(0,.22,-L*.5-.22));b.beam(V(0,-.57,-L*.5-.37),V(0,1.67,-L*.5-.15),.069,elm);
    b.beam(V(0,1.60,-L*.5-.16),V(.62,1.38,-L*.36),.05,edge);
    if(kind==='双桅商船'){
        battenSail(b,L*.14,7.5,4.7,false,canvas);battenSail(b,-L*.28,4.9,3.1,false,ochre);
        b.box(W*1.25,.68,L*.21,ink,V(0,1.11,-L*.14));
        b.box(W*1.43,.105,L*.23,elm,V(0,1.5,-L*.14));
    }else if(kind==='收帆货船'){
        battenSail(b,L*.20,4.7,3.18,true,ochre);cabin(b,L,W);
        for(const side of [-1,1])for(const t of [.57,.67]){const p=rim(t,side*.52);b.box(.49,.44,.58,reed,p.add(V(0,.22,0)));b.box(.065,.455,.59,cord,p);}
    }else{
        for(const t of [.25,.40,.58])b.box(width(t)*1.82,.10,.33,edge,V(0,deck(t)+.11,(t-.5)*L));
        b.beam(V(-.39,1.65,-L*.28),V(1.15,1.02,-L*.5),.05,elm);
        b.beam(V(1.15,1.02,-L*.5),V(1.58,-.25,-L*.73),.082,elm,.13);
    }
    for(const s of [-1,1]){const p=rim(.84,s*.85);b.beam(p,p.clone().add(V(0,.26,0)),.065,tar);}
    b.flush();scene.add(boat);return {boat,x,z,yaw,L,cleat:rim(.84,-.85).add(V(0,.19,0))};
}
export function fleet(scene,post){
    const ships=[craft(scene,'双桅商船',12.4,1.65,6,47,1.27),craft(scene,'收帆货船',8.5,1.26,35.7,10.2,.04),craft(scene,'摇橹渡船',6.8,.94,41,19.7,-2.06)];
    const tied=ships[1],mesh=new T.InstancedMesh(new T.CylinderGeometry(.033,.033,1,6),cord,12);
    mesh.frustumCulled=false;scene.add(mesh);const dummy=new T.Object3D(),up=V(0,1,0);
    return (time,swell)=>{
        for(const [i,{boat,x,z,yaw,L}] of ships.entries()){
            const a=yaw+.024*Math.sin(time*.24+i),dx=Math.sin(a),dz=Math.cos(a);
            const px=x+.21*Math.sin(time*.25+i),pz=z+.16*Math.cos(time*.22+i);
            const bow=swell.height(px+dx*L*.31,pz+dz*L*.31),stern=swell.height(px-dx*L*.31,pz-dz*L*.31);
            boat.position.set(px,.17+(bow+stern)*.45,pz);
            boat.rotation.set(-Math.atan2(bow-stern,L*.62)*.78,a,Math.atan2(swell.height(px+dz,pz-dx)-swell.height(px-dz,pz+dx),2)*.64,'YXZ');
        }
        const end=tied.boat.localToWorld(tied.cleat.clone()),at=t=>post.clone().lerp(end,t).add(V(0,-.45*Math.sin(t*Math.PI),0));
        for(let j=0;j<12;j++){const p=at(j/12),q=at((j+1)/12),v=q.clone().sub(p);dummy.position.copy(p).lerp(q,.5);dummy.scale.set(1,v.length(),1);dummy.quaternion.setFromUnitVectors(up,v.normalize());dummy.updateMatrix();mesh.setMatrixAt(j,dummy.matrix);}
        mesh.instanceMatrix.needsUpdate=true;
    };
}

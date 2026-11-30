import {weathered} from './quay-surfaces.js';
import * as T from 'three';
import {V} from './world.js';
import {lanes,station} from './hillside-lanes.js';

export function stoneLanding(w,m){
    const road=lanes[2],end=station(road,road.length);
    const paving=['#918e79','#87897d','#a19c88','#959588','#a09a87'].map(color=>new T.MeshStandardMaterial({color,...weathered('stone'),roughness:.80}));
    const wet=new T.MeshStandardMaterial({...weathered('stone'),color:'#626f65',roughness:.53});
    const cedar=new T.MeshStandardMaterial({color:'#67503b',roughness:.87});
    const anchorX=end.x,anchorZ=end.z,top=end.y;
    function block(x,z,width,depth,height,y,variant){
        w.box(width,height,depth,variant,V(anchorX+x,y-height*.5,anchorZ+z));
    }
    // 从坡巷末级到埠面连续铺石。错缝收边，梯口向东临水。
    const xmin=-.76,xmax=5.5,zmin=-5.2,zmax=4.3;
    block((xmin+xmax)/2,(zmin+zmax)/2,xmax-xmin,zmax-zmin,4,top-.12,wet);
    for(let row=0;row<12;row++){
        const depth=(zmax-zmin)/12;let x=xmin,i=0;
        while(x<xmax-.01){
            const dx=Math.min(xmax-x,(row%2&&i===0?.72:1.45)+.13*Math.sin(row*31+i*4));
            block(x+dx/2,zmin+(row+.5)*depth,dx-.018,depth-.019,.18,top+.008*Math.sin(i+row),paving[(i+row*3)%5]);x+=dx;i++;
        }
    }
    for(let j=0;j<7;j++){
        const y=top-.14-j*.40;let z=zmin,k=0;
        while(z<zmax-.01){
            const dz=Math.min(zmax-z,(j%2&&k===0?.65:1.23)+.12*Math.sin(k*5+j));
            block(xmax-.10+.013*Math.sin(k*3+j),z+dz/2,.26,dz-.023,.388,y,j<3?paving[(k+j+2)%5]:wet);z+=dz;k++;
        }
        for(let k=0;k<5;k++)block(xmin+(k+.5)*(xmax-xmin)/5,zmax-.05,(xmax-xmin)/5-.023,.17,.388,y,j<3?paving[(k+j)%5]:wet);
    }
    for(let j=0;j<9;j++){
        const h=top-.19*(j+1),d=.43;
        for(let k=0;k<3;k++)block(xmax+(j+.5)*d,2.65+(k-1)*.95,d-.012,.94,2.9,h,j<4?paving[(j+k)%5]:wet);
    }
    for(const z of [-4.5,-.65,4.0]){
        const p=V(anchorX+xmax-.42,top,anchorZ+z);
        w.cyl(.24,.34,.25,paving[1],p.clone().add(V(0,.12,0)),8);
        w.cyl(.15,.21,.42,paving[0],p.clone().add(V(0,.42,0)),8);
        w.cyl(.27,.17,.16,paving[2],p.clone().add(V(0,.67,0)),8);
    }
    // 候渡棚沿岸展开，船上能透过柱间看到上山的石路。
    const cx=anchorX+2.05,cz=anchorZ-2.67;
    for(const s of [-1,1])for(const t of [-1,1]){
        const p=V(cx+s*1.55,top,cz+t*1.15);
        w.cyl(.19,.25,.27,paving[2],p.clone().add(V(0,.135,0)),8);
        w.beam(p.clone().add(V(0,.27,0)),p.clone().add(V(0,2.66,0)),.11,cedar,.095);
        w.beam(p.clone().add(V(0,2.05,0)),p.clone().add(V(-s*.54,2.55,0)),.061,cedar);
    }
    for(const t of [-1,1])w.box(3.78,.19,.17,cedar,V(cx,top+2.59,cz+t*1.15));
    for(const side of [-1,1]){
        const roof=(x,u)=>V(cx+x,top+3.56-.95*Math.sin(u*Math.PI*.5)+.20*(Math.abs(x)/2.14)**5*u*u,cz+side*u*1.52);
        const g=new T.PlaneGeometry(1,1,30,12),uv=g.attributes.uv,p=g.attributes.position;
        for(let i=0;i<p.count;i++){const q=roof((uv.getX(i)-.5)*4.28,uv.getY(i));p.setXYZ(i,q.x,q.y,q.z);}
        if(side>0)g.setIndex(Array.from(g.index.array).reverse());g.computeVertexNormals();w.add(g,m.roof);
        for(let j=0;j<30;j++){const x=-2.14+4.28*j/29;w.tube(Array.from({length:7},(_,i)=>roof(x,i/6)),.048,m.dark);}
        w.tube([-2.14,-1.25,0,1.25,2.14].map(x=>roof(x,1)),.065,cedar);
    }
    w.tube([V(cx-2.23,top+3.75,cz),V(cx-1.74,top+3.61,cz),V(cx+1.74,top+3.61,cz),V(cx+2.23,top+3.75,cz)],.09,m.dark);
    w.box(2.58,.14,.42,cedar,V(cx,top+.50,cz-.74));
    for(const s of [-1,1])w.box(.15,.45,.38,cedar,V(cx+s*.94,top+.23,cz-.74));
    const sign=document.createElement('canvas');sign.width=512;sign.height=160;
    const ctx=sign.getContext('2d');ctx.fillStyle='#33423d';ctx.fillRect(0,0,512,160);
    ctx.strokeStyle='#b69968';ctx.lineWidth=5;ctx.strokeRect(10,10,492,140);
    ctx.fillStyle='#deceab';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 100px serif';ctx.fillText('雲舟渡',256,82);
    const board=new T.CanvasTexture(sign);board.colorSpace=T.SRGBColorSpace;board.anisotropy=8;
    const boardMat=new T.MeshStandardMaterial({map:board,roughness:.85});
    w.add(new T.PlaneGeometry(1.40,.44),boardMat,V(cx+1.59,top+2.34,cz),V(0,Math.PI/2,0));
    for(let h=0;h<3;h++){
        const rope=Array.from({length:52},(_,i)=>{const a=i*.38,r=.27+.0034*i;return V(anchorX+3.98+r*Math.cos(a),top+.040+h*.030,anchorZ-1.12+r*.50*Math.sin(a));});
        w.tube(rope,.022,cedar);
    }
    return V(anchorX+xmax-.42,top+.49,anchorZ-.65);
}

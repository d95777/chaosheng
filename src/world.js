import {unwrapBark} from './plant-surfaces.js';
import {geologicalGeometry,registerSurface} from './geology.js';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
export const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
let seed=7831;export function random(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}export const R=(a,b)=>a+(b-a)*random();
export function noise(x,y,z=0){const f=n=>n-Math.floor(n);const hash=(a,b,c)=>f(Math.sin(a*127.1+b*311.7+c*74.7)*43758.5453123);const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z);x=f(x);y=f(y);z=f(z);x=x*x*(3-2*x);y=y*y*(3-2*y);z=z*z*(3-2*z);const mix=(a,b,t)=>a+(b-a)*t;return mix(mix(mix(hash(ix,iy,iz),hash(ix+1,iy,iz),x),mix(hash(ix,iy+1,iz),hash(ix+1,iy+1,iz),x),y),mix(mix(hash(ix,iy,iz+1),hash(ix+1,iy,iz+1),x),mix(hash(ix,iy+1,iz+1),hash(ix+1,iy+1,iz+1),x),y),z);}
export function fbm(x,y,z=0){let n=0,a=.5;for(let i=0;i<5;i++){n+=noise(x,y,z)*a;x=x*2.03+13;y=y*2.03+5;z=z*2.03+7;a*=.5;}return n;}
export function createWorld(scene){
 const batches=new Map(),o=new T.Object3D();
 function add(g,m,p=V(),rot=V(),s=V(1,1,1)){let c=g.clone();if(m.userData.barkUV)unwrapBark(c);if(!c.index){const idx=new Uint32Array(c.attributes.position.count);for(let i=0;i<idx.length;i++)idx[i]=i;c.setIndex(new T.BufferAttribute(idx,1));}o.position.copy(p);o.rotation.set(rot.x,rot.y,rot.z);o.scale.copy(s);o.updateMatrix();c.applyMatrix4(o.matrix);if(!c.attributes.uv)c.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(c.attributes.position.count*2),2));for(const k of Object.keys(c.attributes))if(!['position','normal','uv'].includes(k)&&!(k==='color'&&m.vertexColors))c.deleteAttribute(k);if(!batches.has(m))batches.set(m,[]);batches.get(m).push(c);}
 const box=(w,h,d,m,p,ry=0)=>add(new T.BoxGeometry(w,h,d),m,p,V(0,ry,0));
 const cyl=(r1,r2,h,m,p,n=16)=>add(new T.CylinderGeometry(r1,r2,h,n),m,p);
 function beam(a,b,r,m,r2=r){const g=new T.CylinderGeometry(r2,r,a.distanceTo(b),7);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0,1,0),b.clone().sub(a).normalize()));add(g,m,a.clone().add(b).multiplyScalar(.5));}
 function tube(points,r,m){add(new T.TubeGeometry(new T.CatmullRomCurve3(points),points.length*5,r,5,false),m);}
 function flush(){for(const [m,gs] of batches){const geo=mergeGeometries(gs);const mesh=new T.Mesh(geo,m);mesh.castShadow=!m.isMeshBasicMaterial;mesh.receiveShadow=true;mesh.userData.landBatch=true;scene.add(mesh);gs.forEach(g=>g.dispose());}batches.clear();}
 return {add,box,cyl,beam,tube,flush};
}
function texture(kind){const N=512,invN=1/N,twoPi=2*Math.PI,canvas=document.createElement('canvas');canvas.width=canvas.height=N;const ctx=canvas.getContext('2d'),img=ctx.createImageData(N,N),bump=ctx.createImageData(N,N);const id=img.data,bd=bump.data;
for(let y=0;y<N;y++){const v=y*invN,rowOff=y*N;for(let x=0;x<N;x++){const u=x*invN;const n=fbm(u*18,v*18),grain=noise(x*.8,y*.8);let r,g,bl,h;
 if(kind==='stone'){const courses=v*8+.021*Math.sin(twoPi*u*3)+.027*(n-.5),row=Math.floor(courses);
 const block=u*5+.48*(row&1)+.12*Math.sin(row*4.71)+.022*(n-.5);
 const dx=Math.abs(block-Math.round(block)),dy=Math.abs(courses-Math.round(courses));
 const edge=dx*1.6<dy?dx*1.6:dy,face=T.MathUtils.smoothstep(edge,.014,.068);
 const individuality=noise((Math.floor(block)+5)%5,(row+8)%8,13);
 const value=155+33*n+17*individuality+7*grain,f=.79+.21*face;
 h=.42+.22*face+.13*n+.045*grain;
 r=(value+4)*f;g=(value+2)*f;bl=(value-4)*f;}
 else if(kind==='roof'){const seam=Math.abs(Math.sin(u*Math.PI*16));const row=(v*20)%1;h=.3+seam*.4+(row<.08?-.15:0)+n*.12;const dim=row<.06?.55:1;r=(25+n*40)*dim;g=(91+n*56)*dim;bl=(101+n*55)*dim;}
 else {const stripe=Math.pow(Math.abs(Math.sin(v*42+fbm(u*6,v*8)*9)),7);h=n*.65+grain*.12+stripe*.12;r=99+n*90+stripe*15;g=102+n*83+stripe*12;bl=92+n*71;}
 const i=(rowOff+x)<<2,jitter=(grain-.5)*14,hb=h<=0?0:(h>=1?255:(h*255)|0);
 id[i]=r+jitter;id[i+1]=g+jitter;id[i+2]=bl+jitter;id[i+3]=255;
 bd[i]=bd[i+1]=bd[i+2]=hb;bd[i+3]=255;}}
 ctx.putImageData(img,0,0);const b=document.createElement('canvas');b.width=b.height=N;b.getContext('2d').putImageData(bump,0,0);const map=new T.CanvasTexture(canvas),bm=new T.CanvasTexture(b);map.colorSpace=T.SRGBColorSpace;for(const t of [map,bm]){t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;}return {map,bumpMap:bm};}
export function materials(){const stone=texture('stone'),roof=texture('roof');return {
 stone:new T.MeshStandardMaterial({color:'#e2dfd3',...stone,bumpScale:.07,roughness:.88}),
 trim:new T.MeshStandardMaterial({color:'#c9c3b5',roughness:.76}),
 rock:new T.MeshStandardMaterial({color:'#adae9b',roughness:.96}),
 roof:new T.MeshStandardMaterial({color:'#abb6aa',...roof,bumpScale:.13,roughness:.56,metalness:.22}),
 bronze:new T.MeshStandardMaterial({color:'#a88c51',roughness:.37,metalness:.65}),
 dark:new T.MeshStandardMaterial({color:'#293d40',roughness:.8}),
 wood:new T.MeshStandardMaterial({color:'#574936',roughness:.95}),
 earth:new T.MeshStandardMaterial({color:'#58604b',roughness:1}),
 light:new T.MeshStandardMaterial({color:'#d8bc8d',emissive:'#f3a258',emissiveIntensity:.43,roughness:.78}),
 glass:new T.MeshStandardMaterial({color:'#4c6871',roughness:.23,metalness:.3,emissive:'#39798c',emissiveIntensity:.055})};}

export function cliff(world,mat,x,y,z,r,h,phase=0,wide=1){const geo=geologicalGeometry(phase);registerSurface(geo,x,y,z,r,h,wide);world.add(geo,mat,V(x,y,z),V(),V(r*wide,h,r));return{x,y:y+h,z,r:r*.7};}
export function arch(r,h,t,depth){const s=new T.Shape();s.moveTo(-r,0);s.lineTo(-r,h-r);s.absarc(0,h-r,r,Math.PI,0,true);s.lineTo(r,0);s.lineTo(r-t,0);s.lineTo(r-t,h-r);s.absarc(0,h-r,r-t,0,Math.PI,false);s.lineTo(-r+t,0);s.closePath();const g=new T.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelSize:.045,bevelThickness:.04,bevelSegments:2,curveSegments:16});g.translate(0,0,-depth/2);return g;}

export function architecture(w,m){
 function window(x,y,z,r=0,size=1){w.add(arch(.45*size,1.5*size,.12*size,.18),m.trim,V(x,y,z),V(0,r,0));const o=new T.PlaneGeometry(.64*size,1.15*size);w.add(o,m.dark,V(x,y+.66*size,z),V(0,r,0));const p=V(x,y+.7*size,z).add(V(Math.sin(r),0,Math.cos(r)).multiplyScalar(.015));w.add(new T.PlaneGeometry(.42*size,.92*size),random()>.92?m.light:m.glass,p,V(0,r,0));w.box(.055*size,1.13*size,.07,m.bronze,V(x,y+.68*size,z).add(V(Math.sin(r),0,Math.cos(r)).multiplyScalar(.04)),r);}
 function roof(x,y,z,width,depth,height,angle=0){const g=new T.BufferGeometry(),pos=[],uv=[],idx=[],nx=24,nz=28;
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const u=i/nx*2-1,v=j/nz*2-1;const yy=height*Math.pow(1-Math.abs(u),1.45)+Math.pow(Math.abs(u),9)*.4;pos.push(u*width/2,yy,v*depth/2);uv.push((u+1)*.5,(v+1)*.5);if(i<nx&&j<nz){const k=j*(nx+1)+i;idx.push(k,k+nx+1,k+1,k+1,k+nx+1,k+nx+2);}}g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();w.add(g,m.roof,V(x,y,z),V(0,angle,0));
 const transform=p=>p.applyAxisAngle(V(0,1,0),angle).add(V(x,y,z));for(const end of [-1,1]){const ps=[];for(let i=0;i<=24;i++){const u=i/24*2-1;ps.push(transform(V(u*width/2,height*Math.pow(1-Math.abs(u),1.45)+Math.pow(Math.abs(u),9)*.4+.045,end*depth/2)));}w.tube(ps,.09,m.bronze);}w.beam(transform(V(0,height,-depth/2-.2)),transform(V(0,height,depth/2+.2)),.13,m.bronze);for(const end of [-1,1])w.add(new T.OctahedronGeometry(.22),m.bronze,transform(V(0,height+.32,end*depth/2)),V(),V(.65,1.5,.65));
 const cap=new T.Shape();cap.moveTo(-(width-1.2)/2,0);cap.lineTo((width-1.2)/2,0);for(let j=0;j<=24;j++){const xx=(.5-j/24)*(width-1.2),u=Math.abs(xx/(width/2));cap.lineTo(xx,height*Math.pow(1-u,1.45)+Math.pow(u,9)*.4-.045);}cap.closePath();for(const end of [-1,1])w.add(new T.ShapeGeometry(cap),m.stone,transform(V(0,0,end*(depth-1.3)/2)),V(0,angle+(end<0?Math.PI:0),0));
 for(let i=0;i<Math.ceil(depth/.33);i++){const zz=-depth/2+i*.33;for(const side of [-1,1]){const ps=[];for(let j=0;j<8;j++){const u=j/7;ps.push(transform(V(side*u*width/2,height*Math.pow(1-u,1.45)+Math.pow(u,9)*.4+.035,zz)));}w.tube(ps,.022,m.roof);}}
 }
 function building(x,y,z,width=5,depth=5,height=7,angle=0){const transform=(xx,yy,zz)=>V(xx,yy,zz).applyAxisAngle(V(0,1,0),angle).add(V(x,y,z));w.box(width,height,depth,m.stone,transform(0,height/2,0),angle);w.box(width+.45,.35,depth+.45,m.trim,transform(0,.16,0),angle);for(const h of [height*.48,height-.2])w.box(width+.22,.18,depth+.22,m.trim,transform(0,h,0),angle);
 for(const xx of [-width/2+.2,width/2-.2])for(const zz of [-depth/2+.2,depth/2-.2])w.box(.32,height+.2,.34,m.trim,transform(xx,height/2,zz),angle);
 for(const level of [0,1]){let yy=1+level*(height*.47);for(let i=0;i<Math.floor(width/1.5);i++){let xx=(i-(Math.floor(width/1.5)-1)/2)*1.4;for(const side of [-1,1]){const p=transform(xx,yy,side*(depth/2+.035));window(p.x,p.y,p.z,angle+(side===1?0:Math.PI),.8);}}for(const side of [-1,1]){const p=transform(side*(width/2+.035),yy,0);window(p.x,p.y,p.z,angle+side*Math.PI/2,.85);}}
 roof(x,y+height,z,width+1.2,depth+1.3,Math.min(width*.55,3.5),angle);
 }
 function tower(x,y,z,r=2,height=14){w.cyl(r,r*1.15,height,m.stone,V(x,y+height/2,z),12);for(const h of [0,.6,height*.38,height*.7,height]){w.cyl(r*1.15,r*1.15,.24,m.trim,V(x,y+h,z),12);}for(let i=0;i<8;i++){const a=i/8*Math.PI*2;for(const h of [height*.25,height*.6])window(x+Math.sin(a)*(r+.03),y+h,z+Math.cos(a)*(r+.03),a,r*.48);}
 for(let i=0;i<8;i++){const aa=i/8*Math.PI*2;const xx=x+Math.sin(aa)*(r+.035),zz=z+Math.cos(aa)*(r+.035);w.cyl(r*.045,r*.065,height*.9,m.trim,V(xx,y+height*.47,zz),7);w.cyl(r*.11,r*.11,.18,m.trim,V(xx,y+height*.92,zz),8);} const points=[new T.Vector2(0,height+5.8),new T.Vector2(r*.15,height+4.7),new T.Vector2(r*.65,height+3.2),new T.Vector2(r*.95,height+1.5),new T.Vector2(r*1.3,height+.35),new T.Vector2(r*1.45,height+.45)];w.add(new T.LatheGeometry([...points].reverse(),64),m.roof,V(x,y,z));for(let i=0;i<12;i++){const a=i/12*Math.PI*2;w.tube(points.map(p=>V(x+Math.cos(a)*p.x,y+p.y,z+Math.sin(a)*p.x)),.045,m.bronze);}w.cyl(.02,.12,2,m.bronze,V(x,y+height+6.5,z));
 }
 function wall(x,y,z,width,height,angle=0){w.box(width,height,1.2,m.stone,V(x,y+height/2,z),angle);w.box(width+.2,.3,1.55,m.trim,V(x,y+height,z),angle);for(let i=0;i<width;i+=.8){const p=V(i-width/2+.4,y+height+.35,0).applyAxisAngle(V(0,1,0),angle);p.x+=x;p.z+=z;w.box(.47,.55,1.3,m.trim,p,angle);}}
 return {building,roof,tower,window,wall};
}

export function vegetation(w,groom){
    // 沉稳青绿山水树冠色板：松石青、苍苔绿与温润赭黄点缀
    const palette=['#8ea882','#7a9d82','#adb07f','#baa878','#cf915d','#cfa66d'].map(c=>new T.Color(c));
    function tree(x,y,z,size=1,type=0){
        const h=size*R(3,5),top=V(x+size*.25,y+h,z);
        const curve=new T.CatmullRomCurve3([V(x,y,z),V(x-size*.1,y+h*.28,z+size*.17),V(x+size*.21,y+h*.63,z-size*.09),top]);
        const trunk=new T.TubeGeometry(curve,14,.17*size,8,false),tp=trunk.attributes.position;
        for(let i=0;i<tp.count;i++){
            const u=Math.floor(i/9)/14,c=curve.getPointAt(u),v=V().fromBufferAttribute(tp,i).sub(c).multiplyScalar(1-u*.73).add(c);
            tp.setXYZ(i,v.x,v.y,v.z);
        }
        trunk.computeVertexNormals();w.add(trunk,groom.bark);
        for(let i=0;i<5;i++){
            const a=i/5*2*Math.PI;
            w.beam(V(x,y+.3*size,z),V(x+Math.cos(a)*.5*size,y+.03,z+Math.sin(a)*.5*size),.065*size,groom.bark,.015*size);
        }
        for(let k=0;k<9;k++){
            const a=k/9*2*Math.PI+R(-.2,.2),r=R(1.1,2.3)*size,ty=y+h*R(.55,1);
            const tip=V(x+Math.cos(a)*r,ty,z+Math.sin(a)*r);
            const elbow=V(x+Math.cos(a)*r*.45,ty-size*.35,z+Math.sin(a)*r*.45);
            w.tube([V(x,y+h*.45,z),elbow,tip],.045*size,groom.bark);
            for(let j=0;j<4;j++){
                const t=(j+.55)/4,az=a+(j%2?1:-1)*(.65+.21*j);
                const root=elbow.clone().lerp(tip,t);
                const fork=root.clone().add(V(Math.cos(az)*.52*size,(.24+.10*j)*size,Math.sin(az)*.52*size));
                w.beam(root,fork,.021*size,groom.bark,.008*size);
                const tint=palette[type?4+Math.floor(random()*2):Math.floor(random()*4)];
                groom.add('leaves',fork.x,fork.y,fork.z,size*R(.90,1.38),az,tint,R(-.29,.31),R(-.32,.32));
            }
        }
    }
    return {tree,flush:groom.flush};
}

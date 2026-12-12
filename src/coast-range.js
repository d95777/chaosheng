import {nearWatercourse} from './fall-channel.js';
import * as T from 'three';
import {sunVector} from './painted-sky.js';
import {ground} from './mountain-city.js';
import {noise,smooth,randomSource} from './strata-noise.js';

// 海蚀窗切穿层状岩脊，内壁与外壁从同一个标量场取等值面。
function seaWindow(world,material,groom){
    const nx=87,ny=88,nz=58,step=.64,ox=-28,oy=-7,oz=-18;
    const sy=nx+1,sz=sy*(ny+1),values=new Float32Array(sz*(nz+1));
    function sdf(u,y,w){
        const fracture=2.6*(noise(u*.13,y*.12,w*.12)-.5)+1.2*(noise(u*.31,y*.23,w*.31,17)-.5)+.5*(noise(u*.8,y*.53,w*.75,22)-.5);
        const tilt=u-y*.095,offset=w+.1*u-.11*y;
        const ridge=32+12*noise(tilt*.096,3.1,11)+5*Math.sin(tilt*.23)-.045*(tilt+1)**2;
        const a=Math.hypot((tilt+1)/22,offset/(8.1-.051*Math.max(0,y)));
        const shear=u+.30*y+1.2*noise(u*.13,w*.16,31);
        const notch=(1-smooth(.45,2.55,Math.abs(shear-5.5)))*4.35;
        const block=Math.max(y-ridge+notch,(a-1)*13);
        // 抗蚀硬层向海侧挑出，裂谷截断石檐，退蚀面留在石檐下方。
        const bedding=y-.19*u+.18*w+.71*noise(u*.18,w*.13,32);
        const cap=Math.max(Math.abs(bedding-29.35)-1.70,
            Math.max(Math.abs(u+1.1)-14.2, Math.abs(offset-4.3)-5.78));
        const gaps=Math.max(1.1-Math.abs(shear-5.5),.81-Math.abs(shear+4.2));
        const cantilever=Math.max(cap,gaps);
        const rebate=(1-smooth(.13,1.56,Math.abs(bedding-26.65)))*smooth(2.6,6.5,offset)*2.6;
        const broken=Math.min(block+rebate,cantilever);
        const hole=Math.hypot((u+3.7-.16*y+.14*w)/8.7,(y-13.7-.14*u)/12.8);
        // 海蚀拱门拱腹顶部雕刻自然悬垂钟乳岩牙与错落崩岩
        const archTooth=Math.exp(-((u+3.2)**2/10.5+(y-24.2)**2/9.0))*2.45*(.55+.45*Math.sin(u*1.75+w*1.3));
        return Math.max(broken,(1-hole)*8.5-archTooth)+fracture;
    }
    const point=i=>[ox+(i%sy)*step,oy+(Math.floor(i/sy)%(ny+1))*step,oz+Math.floor(i/sz)*step];
    for(let i=0;i<values.length;i++)values[i]=sdf(...point(i));
    const cache=new Map(),positions=[],normals=[],indices=[];
    function crossing(a,b){
        const key=Math.min(a,b)*values.length+Math.max(a,b);if(cache.has(key))return cache.get(key);
        const p=point(a),q=point(b),f=values[a]/(values[a]-values[b]);
        const u=p[0]+f*(q[0]-p[0]),y=p[1]+f*(q[1]-p[1]),w=p[2]+f*(q[2]-p[2]);
        const eps=.08,du=sdf(u+eps,y,w)-sdf(u-eps,y,w),dy=sdf(u,y+eps,w)-sdf(u,y-eps,w),dw=sdf(u,y,w+eps)-sdf(u,y,w-eps);
        const id=positions.length/3,l=Math.hypot(du,dy,dw)||1;
        positions.push(-77+.91*u+.415*w,y,12-.415*u+.91*w);
        normals.push((.91*du+.415*dw)/l,dy/l,(-.415*du+.91*dw)/l);cache.set(key,id);return id;
    }
    const ab=new T.Vector3(),ac=new T.Vector3(),pa=new T.Vector3(),normal=new T.Vector3();
    function tri(a,b,c){
        pa.fromArray(positions,a*3);ab.fromArray(positions,b*3).sub(pa);ac.fromArray(positions,c*3).sub(pa);
        if(ab.cross(ac).dot(normal.fromArray(normals,3*a))<0)indices.push(a,c,b);else indices.push(a,b,c);
    }
    const cube=[0,1,sy,sy+1,sz,sz+1,sz+sy,sz+sy+1],tets=[[0,1,3,7],[0,3,2,7],[0,2,6,7],[0,6,4,7],[0,4,5,7],[0,5,1,7]];
    for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
        const k=x+sy*y+sz*z;
        if(cube.every(d=>values[k+d]>=0)||cube.every(d=>values[k+d]<0))continue;
        for(const t of tets){
            const inside=[],out=[];for(const c of t){const id=k+cube[c];(values[id]<0?inside:out).push(id);}
            if(!inside.length||!out.length)continue;
            if(inside.length===1||out.length===1){
                const lone=inside.length===1?inside[0]:out[0],rest=inside.length===1?out:inside;
                tri(...rest.map(id=>crossing(lone,id)));
            }else{
                const a=crossing(inside[0],out[0]),b=crossing(inside[0],out[1]),c=crossing(inside[1],out[0]),d=crossing(inside[1],out[1]);
                tri(a,b,c);tri(b,d,c);
            }
        }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));g.setIndex(indices);world.add(g,material);g.dispose();
    const occupied=new Set(),rand=randomSource(92413),tint=new T.Color('#889879');
    for(let n=0;n<positions.length;n+=3){
        const x=positions[n],y=positions[n+1],z=positions[n+2],up=normals[n+1];
        if(y<15||up<.57||normals[n+2] < -.15||noise(x*.18,z*.22,33)<.56||rand()>.028)continue;
        const cell=Math.floor(x/1.43)+','+Math.floor(z/1.43);
        if(occupied.has(cell))continue;
        occupied.add(cell);groom.add('brush',x,y-.065,z,.71+rand()*.60,rand()*6.28,tint,.12,-.17);
    }
}
function distantRanges(scene){
    for(const [radius,base,scale,color] of [[440,6,59,'#728b9c'],[325,1,42,'#586f81'],[242,-5,28,'#485e6b']]){
        const slices=1240,rows=62,pos=[],indices=[],colors=[],tint=new T.Color(color);
        for(let j=0;j<=rows;j++)for(let i=0;i<=slices;i++){
            const angle=i/slices*2*Math.PI,c=Math.cos(angle),s=Math.sin(angle),t=j/rows;
            const detail=(f,k)=>noise(f*c+radius,f*s,k);
            const ridge=.37+.21*detail(8,5)+.074*(detail(26,7)-.5);
            const span=90+38*detail(7,24),r=radius+span*(t-.51)+(detail(5,24)-.5)*28;
            const x=r*c,z=r*s;
            const shoulder=t<ridge?t/ridge:(1-t)/(1-ridge);
            const section=Math.pow(Math.max(0,shoulder),.77);
            const backbone=.32+.43*detail(4,18)+.29*detail(12,7)+.21*(1-Math.abs(2*detail(26,3)-1));
            const erosion=noise(x*.079,z*.079,13),spurs=1-Math.abs(2*noise(x*.037,z*.037,17)-1);
            const headland=smooth(.17,.65,detail(3,44))*.79+.21;
            const h=-9+section*((10+base+scale*backbone)*headland+10*(erosion-.5)+13*(spurs-.47));
            pos.push(x,h,z);
            const strata=.76+.27*erosion+.20*spurs+.08*noise(x*.31,z*.31,8);
            const forest=smooth(.21,.68,noise(x*.066,z*.066,44))*(1-smooth(.45,.98,section));
            colors.push(tint.r*strata*(1-.17*forest),tint.g*strata,tint.b*strata*(1-.10*forest));
            if(i<slices&&j<rows){const k=j*(slices+1)+i;indices.push(k,k+1,k+slices+1,k+1,k+slices+2,k+slices+1);}
        }
        const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);
        g.computeVertexNormals();
        const normals=g.attributes.normal;
        for(let k=0;k<normals.count;k++){
            const lighting=.65+.59*Math.max(0,sunVector.x*normals.getX(k)+sunVector.y*normals.getY(k)+sunVector.z*normals.getZ(k));
            const attr=g.attributes.color;
            const y=pos[k*3+1],valley=1.-smooth(-4.,42.,y);
            const air=.22+.39*smooth(215.,465.,radius)+.14*valley;
            const warm=.5+.5*(pos[k*3]*sunVector.x+pos[k*3+2]*sunVector.z)/radius;
            const red=.36+.12*warm,green=.43+.034*warm,blue=.52-.045*warm;
            attr.setXYZ(k,attr.getX(k)*lighting*(1-air)+red*air,attr.getY(k)*lighting*(1-air)+green*air,attr.getZ(k)*lighting*(1-air)+blue*air);
        }
        // 远山烟波着色器：山脚渐隐融入海雾 + 距离空气透视 + 太阳/月光方向山脊逆光轮廓
        const rangeMat=new T.ShaderMaterial({
            side:T.DoubleSide,
            uniforms:{
                uTint:{value:new T.Color('#ffffff')},
                uMist:{value:new T.Color('#9bb8c9')},
                uRim:{value:new T.Color('#ffdcb0')},
                uSun:{value:sunVector},
                uRing:{value:radius}
            },
            vertexShader:`
                attribute vec3 color;
                varying vec3 vColor,vWorld,vNormal;
                void main(){
                    vColor=color;
                    vec4 wp=modelMatrix*vec4(position,1.);
                    vWorld=wp.xyz;
                    vNormal=normalize(mat3(modelMatrix)*normal);
                    gl_Position=projectionMatrix*viewMatrix*wp;
                }`,
            fragmentShader:`
                uniform vec3 uTint,uMist,uRim,uSun;
                uniform float uRing;
                varying vec3 vColor,vWorld,vNormal;
                void main(){
                    vec3 viewDir=normalize(vWorld-cameraPosition);
                    // 山体受光与国风淡墨色阶
                    float sunSide=clamp(dot(normalize(vNormal),uSun)*.5+.5,0.,1.);
                    vec3 col=vColor*uTint*(.84+.24*sunSide);
                    // 越靠近远环越淡雅，呈现水墨三远层次
                    float farFade=smoothstep(230.,540.,uRing);
                    col=mix(col,uMist,farFade*.42);
                    // 山脚烟波融底：低处平滑隐没在海雾之中
                    float baseMist=1.-smoothstep(-2.,34.+farFade*16.,vWorld.y);
                    col=mix(col,uMist,baseMist*.86);
                    // 逆光山脊边缘暖金/银白空气散射光
                    float toward=pow(max(0.,dot(viewDir,uSun)),5.5);
                    float ridge=smoothstep(12.,58.,vWorld.y)*(1.-abs(vNormal.y)*.45);
                    col+=uRim*toward*ridge*(.22+.32*farFade);
                    gl_FragColor=vec4(col,1.);
                }`
        });
        rangeMat.userData.distantRange=true;
        scene.add(new T.Mesh(g,rangeMat));
    }
}
function pines(world,mat,groom){
    const rand=randomSource(8371),tint=new T.Color('#a4b9a3'),light=new T.Color('#c1c298');
    let count=0;
    for(let i=0;i<13000&&count<2600;i++){
        const x=-100+rand()*163,z=-106+rand()*135,h=ground(x,z);
        if(h<2||h>58||Math.abs(x+3)<34&&z>-31||Math.hypot(x-33,z+34)<6||Math.hypot(x+37,z+22)<5)continue;
        const slope=Math.hypot(ground(x+.6,z)-ground(x-.6,z),ground(x,z+.6)-ground(x,z-.6));
        const cluster=noise(x*.09,z*.08,48)+.29*noise(x*.27,z*.21,23);
        if(nearWatercourse(x,z,1.22)||slope>3.0||cluster<.54+slope*.06)continue;
        const size=(.55+rand()*1.12)*(1-.32*smooth(37,59,h));
        const yaw=rand()*6.28;
        world.beam(new T.Vector3(x,h-.16,z),new T.Vector3(x,h+2.03*size,z),.06*size,groom.bark,.012*size);
        groom.add('pine',x,h-.1,z,size,yaw,tint.clone().lerp(light,rand()*.47));count++;
    }
}
// 程序化斧劈棱角乱石：用于双涧飞瀑源头/岩棚压水乱石与海湾水线崩落礁块
function craggyBoulders(world,material){
    const base=new T.IcosahedronGeometry(1,2);
    const items=[
        // 东峰上涧瀑口左右压水乱石与条石壁野逸挑石（破除笔直砌墙出水感）
        [34.1,45.3,-30.3,1.55,1.25,1.35,.2,.4,.1,11],
        [36.7,45.2,-30.2,1.65,1.35,1.40,-.1,1.1,.2,17],
        [34.4,43.1,-29.2,1.40,1.15,1.20,.15,2.0,-.1,23],
        [37.0,42.8,-29.0,1.45,1.20,1.25,-.2,2.7,.1,29],
        [33.6,39.2,-27.4,1.75,1.45,1.40,.1,1.3,-.2,73],
        [33.9,34.5,-25.2,1.65,1.35,1.35,-.15,.7,.15,79],
        [34.3,28.8,-22.9,1.80,1.40,1.50,.2,2.2,-.1,83],
        // 东峰中段分流岩棚错落崩石
        [34.8,20.3,-20.1,1.85,1.30,1.65,.1,.8,-.15,31],
        [39.0,20.5,-19.8,1.70,1.35,1.50,-.15,1.9,.1,37],
        [37.3,19.4,-18.3,1.25,.95,1.15,.2,2.4,.2,41],
        // 海湾小岛周边与近岸水线崩落棱角礁块（避开航道与云舟渡机位视线）
        [24.2,.15,27.5,2.2,1.4,1.9,.1,.5,-.1,43],
        [28.5,-.15,38.4,2.6,1.65,2.1,-.1,1.4,.15,47],
        [42.8,.05,34.8,2.1,1.35,1.8,.15,2.1,-.1,53],
        [-28.5,.10,36.2,2.4,1.5,1.9,-.1,.9,.2,59],
        [-38.8,.25,47.5,2.3,1.6,2.0,.2,1.8,-.15,61],
        [-26.2,.15,48.5,1.9,1.25,1.7,-.15,2.9,.1,67],
        [15.8,.10,33.5,1.85,1.15,1.6,.1,3.5,-.1,71]
    ];
    for(const [x,y,z,sx,sy,sz,rx,ry,rz,seed] of items){
        const g=base.clone(),p=g.attributes.position;
        for(let i=0;i<p.count;i++){
            let vx=p.getX(i),vy=p.getY(i),vz=p.getZ(i);
            const r1=1-Math.abs(2*noise(vx*1.8+seed,vy*1.8+seed,vz*1.8)-1);
            const r2=noise(vx*3.6+seed,vy*2.8,vz*3.6+seed)-.5;
            const k=.74+.36*r1+.18*r2;
            // 顶部略削平、侧面强化折棱
            vx*=k;vy=vy>0?vy*k*.86:vy*k;vz*=k;
            p.setXYZ(i,vx,vy,vz);
        }
        g.computeVertexNormals();
        world.add(g,material,new T.Vector3(x,y,z),new T.Vector3(rx,ry,rz),new T.Vector3(sx,sy,sz));
        g.dispose();
    }
    base.dispose();
}
export function shapeCoast(scene,world,mat,groom){seaWindow(world,mat.rock,groom);craggyBoulders(world,mat.rock);distantRanges(scene);pines(world,mat,groom);}

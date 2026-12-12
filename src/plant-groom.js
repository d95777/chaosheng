import * as T from 'three';
import {bladeSurface,treeBark} from './plant-surfaces.js';
import {randomSource} from './strata-noise.js';
import {sunVector} from './painted-sky.js';

const tau=2*Math.PI,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const C=value=>new T.Color(value);
const mixColor=(a,b,t)=>a.clone().lerp(b,t);
// 去荧光感：收敛为沉稳国风松石青绿、苍苔绿与温润枯草赭
const bark=C('#766b4f'),sunLeaf=C('#9bb572'),shadeLeaf=C('#395c48'),grassBase=C('#425d3b'),awn=C('#c8ae79');

// 每个顶点带有距导向曲线根部的弯曲权重、叶尖权重、局部相位。
// 直接在实例顶点上计算，阴影与镜面反射沿用同一个风场。
const windShader=`
attribute vec3 strand;
uniform float plantTime;
vec3 plantWind(vec3 local){
    vec3 root=instanceMatrix[3].xyz;
    mat3 axes=mat3(instanceMatrix);
    vec3 world=root+axes*local;
    vec2 wind=vec2(-.47,-.883),crossWind=vec2(.883,-.47);
    float along=dot(root.xz,wind),across=dot(root.xz,crossWind);
    float front=.16*along-.95*plantTime+.93*sin(.083*across+.12*plantTime);
    float gust=smoothstep(-.6,.85,sin(front)+.32*sin(front*.59+.6));
    float bend=.19+.91*gust+.22*sin(.34*along-2.1*plantTime+strand.z);
    float flick=sin(4.1*plantTime+.69*world.x+strand.z)*(.24+.76*gust);
    vec2 tilt=wind*(strand.x*bend+strand.y*.19*flick)
        +crossWind*(.19*strand.x*sin(.27*across+plantTime)+.43*strand.y*flick);
    vec3 delta=vec3(tilt.x,-.23*length(tilt)*gust,tilt.y)*length(axes[1]);
    return vec3(dot(delta,axes[0])/dot(axes[0],axes[0]),dot(delta,axes[1])/dot(axes[1],axes[1]),dot(delta,axes[2])/dot(axes[2],axes[2]));
}`;
function moving(material,clock,lighting){
    material.onBeforeCompile=s=>{
        s.uniforms.plantTime=clock;
        if(lighting)s.uniforms.plantSun={value:sunVector};
        s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\n'+windShader+(lighting?'\nvarying vec3 leafWorld;':''))
            .replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed+=plantWind(position);'+(lighting?'\nleafWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;':''));
        if(lighting){
            s.vertexShader=s.vertexShader.replace('#include <beginnormal_vertex>',
                '#include <beginnormal_vertex>\nobjectNormal=normalize(objectNormal+plantWind(position)*.34);');
            s.fragmentShader=s.fragmentShader
                .replace('#include <common>','#include <common>\nuniform vec3 plantSun; varying vec3 leafWorld;')
                .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
                    // 叶片与草梢逆光次表面透射（SSS）：阳光穿过树冠呈现温润暖绿呼吸感
                    vec3 leafView=normalize(cameraPosition-leafWorld);
                    float backLit=pow(clamp(dot(-leafView,plantSun),0.,1.),3.4);
                    float sunLift=smoothstep(.04,.35,plantSun.y);
                    totalEmissiveRadiance+=diffuseColor.rgb*((gl_FrontFacing?.032:.085)+vec3(.24,.28,.11)*backLit*sunLift);`);
        }
    };
    material.customProgramCacheKey=()=>lighting?'植被风场光照SSS':'植被风场深度';
    return material;
}

function builder(){
    const pos=[],rgb=[],strand=[],uv=[],idx=[];
    function vertex(p,c,bend,tip,phase,u,v){
        pos.push(p.x,p.y,p.z);rgb.push(c.r,c.g,c.b);strand.push(bend,tip,phase);uv.push(u,v);
        return pos.length/3-1;
    }
    // 圆弧导向线的中脊和两侧边缘有独立位置，草叶和叶片绕拍时仍然有折面。
    function ribbon(path,side,width,color,bend,flutter,phase,fold=.14,n=4){
        let last;
        for(let j=0;j<=n;j++){
            const u=j/n,center=path(u),span=width(u),c=color(u),b=bend(u),f=flutter(u);
            const left=vertex(center.clone().addScaledVector(side,-span),c,b,f,phase,0,u);
            const mid=center.clone();mid.y+=fold*span;
            vertex(mid,c.clone().multiplyScalar(1.10),b,f,phase,.5,u);
            vertex(center.clone().addScaledVector(side,span),c.clone().multiplyScalar(.89),b,f,phase,1,u);
            if(j)idx.push(last,left,last+1,last+1,left,left+1,last+1,left+1,last+2,last+2,left+1,left+2);
            last=left;
        }
    }
    function leaf(path,side,size,widths,color,bend,flutter,phase){
        const center=path(.48);center.y+=size*.095;
        const middle=vertex(center,color(.48).multiplyScalar(1.08),bend(.48),flutter(.48),phase,.5,.48);
        const edge=[];
        for(const sign of [-1,1]){
            for(let j=0;j<widths.length;j++){
                const k=sign<0?j:widths.length-1-j,u=k/(widths.length-1);
                const p=path(u).addScaledVector(side,sign*size*widths[k]);
                edge.push(vertex(p,color(u).multiplyScalar(sign<0?.97:1.02),bend(u),flutter(u),phase,sign<0?0:1,u));
            }
        }
        for(let i=0;i<edge.length;i++)idx.push(middle,edge[i],edge[(i+1)%edge.length]);
    }
    function finish(){
        const g=new T.BufferGeometry();
        for(const [k,a,n] of [['position',pos,3],['color',rgb,3],['strand',strand,3],['uv',uv,2]])g.setAttribute(k,new T.Float32BufferAttribute(a,n));
        g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();return g;
    }
    return {ribbon,leaf,finish};
}
// 两套轮廓共用草根、朝向、相位和拓扑，镜头移动时按每簇距离连续收并。
function grassTemplate(seed,flowering,coarse=false){
    const rand=randomSource(seed),b=builder(),count=flowering?11:19;
    for(let i=0;i<count;i++){
        const a=rand()*tau,rad=Math.sqrt(rand())*.26,d=V(Math.cos(a),0,Math.sin(a)),side=V(-d.z,0,d.x);
        const origin=V(d.x*rad,0,d.z*rad),h=.36+.54*rand(),lean=.13+.40*rand(),width=.017+.025*rand(),phase=rand()*tau;
        const keep=!coarse||i%3===0;
        const curve=u=>origin.clone().addScaledVector(d,lean*u*u).add(V(-.10*u*u,h*(u-.20*u**3)*(coarse?.87:1),-.12*u*u));
        const straw=i<3&&flowering;
        const span=u=>coarse?.112*(.15+.85*Math.sin(Math.PI*(.14+.86*u))**.68):width*(1-.96*u)**.65;
        b.ribbon(curve,side,u=>keep?span(u):0,u=>mixColor(grassBase,straw?awn:sunLeaf,.10+.78*u),
            u=>h*.34*u*u,u=>.10*u**3,phase,.38,3);
        if(!straw)continue;
        for(let j=0;j<8;j++){
            const u=.70+.038*j,base=curve(u),sign=j%2?1:-1;
            b.ribbon(v=>base.clone().addScaledVector(side,sign*.071*v).add(V(-.047*v,.125*v,-.027*v)),d,
                v=>coarse?0:.014*(.05+Math.sin(Math.PI*v)),v=>mixColor(awn,sunLeaf,.25*v),
                v=>h*.34*(u+.08*v)**2,v=>.09+.02*v,phase,.25,2);
        }
    }
    return b.finish();
}
function meadowMaterial(map,clock,eye){
    const mat=moving(new T.MeshStandardMaterial({map,vertexColors:true,roughness:.95,side:T.DoubleSide}),clock,true);
    const wind=mat.onBeforeCompile;
    mat.onBeforeCompile=shader=>{
        wind(shader);
        shader.uniforms.meadowEye=eye;
        shader.vertexShader=shader.vertexShader.replace('#include <common>',
            '#include <common>\nattribute vec3 tuftPosition; uniform vec3 meadowEye; varying float tuftBlend;')
            .replace('#include <begin_vertex>',`#include <begin_vertex>
                tuftBlend=smoothstep(11.,43.,distance(instanceMatrix[3].xyz,meadowEye));
                transformed=mix(position,tuftPosition,tuftBlend);`)
            .replace('transformed+=plantWind(position);','transformed+=plantWind(transformed)*(1.-.29*tuftBlend);');
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float tuftBlend;')
            .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
                normal=normalize(mix(normal,mat3(viewMatrix)*vec3(0.,1.,0.),.84*tuftBlend));
                diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.79,.84,.84),tuftBlend);`);
    };
    mat.customProgramCacheKey=()=>'草簇连续轮廓';
    return mat;
}

function wildflowers(){
    const b=builder(),rand=randomSource(1162),stem=C('#718556'),petal=C('#d5bada'),heart=C('#e6ba61');
    for(let i=0;i<5;i++){
        const a=rand()*tau,base=V((rand()-.5)*.36,0,(rand()-.5)*.36),h=.30+rand()*.37;
        const curve=u=>base.clone().add(V(.12*u*u*Math.cos(a),h*u,.12*u*u*Math.sin(a)));
        b.ribbon(curve,V(Math.cos(a),0,Math.sin(a)),u=>.012*(1-.5*u),()=>stem,u=>.2*u*u,()=>0,a,0,3);
        for(let j=0;j<5;j++){
            const phi=a+j*tau/5,d=V(Math.cos(phi),0,Math.sin(phi)),at=curve(1);
            b.ribbon(u=>at.clone().addScaledVector(d,.085*u).add(V(0,.045*u*u,0)),V(-d.z,0,d.x),
                u=>.039*(.03+Math.sin(Math.PI*u)),u=>mixColor(heart,petal,Math.min(1,2*u)),
                ()=>.2,u=>.02*u,a,0,3);
        }
    }
    return b.finish();
}
function shoot(b,base,dir,len,hue,rand,maple,flex){
    const phase=rand()*tau,side=V(-dir.z,0,dir.x).normalize(),bow=.11*len;
    const path=u=>base.clone().addScaledVector(dir,len*u).add(V(0,bow*Math.sin(Math.PI*u),0));
    b.ribbon(path,side,u=>len*(.013-.010*u),()=>bark,u=>flex*u*u,()=>0,phase,.5,3);
    const n=maple?7:11;
    for(let i=0;i<n;i++){
        const u=.19+.77*i/(n-1),s=i%2?1:-1,at=path(u);
        const axis=dir.clone().multiplyScalar(.24+.36*rand()).addScaledVector(side,s*(.78+.25*rand()));
        axis.y+=.17+.49*rand();
        const spread=V(-axis.z,.23*(rand()-.5),axis.x).normalize(),size=len*(maple?.38:.31)*(.79+.39*rand())*(1-.26*u);
        const warm=mixColor(hue,sunLeaf,rand()*.38),tilt=rand()*.12;
        const shape=maple?[.02,.32,.78,.52,1,.51,.73,.24,.005]:[.024,.69,1,.73,.012];
        b.leaf(v=>at.clone().addScaledVector(axis,size*v).add(V(0,size*(.28*Math.sin(Math.PI*v)-tilt*v*v),0)),
            spread,size*(maple?.57:.24),shape,
            v=>mixColor(shadeLeaf,warm,.56+.40*v),v=>flex*u*u+.065*size*v*v,
            v=>size*.34*v*v,phase+1.4*i);
    }
}
function woodyTemplate(seed,shrub){
    const rand=randomSource(seed),b=builder(),n=shrub?13:3;
    for(let i=0;i<n;i++){
        const a=i*2.39996+.44*rand(),rad=shrub?.27:.22;
        const base=shrub?V(rad*Math.cos(a)*rand(),0,rad*Math.sin(a)*rand()):V();
        const dir=V(Math.cos(a)*(.5+rand()*.28),shrub?.37+.63*rand():.12+.54*rand(),Math.sin(a)*(.5+rand()*.28)).normalize();
        const len=shrub?.56+.50*rand():.55+.40*rand();
        shoot(b,base,dir,len,mixColor(shadeLeaf,sunLeaf,.3+.49*rand()),rand,!shrub,shrub?.19:.13);
    }
    return b.finish();
}
// 松枝图集从枝轴长出侧枝，再沿侧枝绘制成对针叶。用弯折的枝片承载针叶以降低远林成本。
function needleMap(){
    const c=document.createElement('canvas');c.width=256;c.height=512;
    const g=c.getContext('2d'),rand=randomSource(7361);
    function line(x,y,xx,yy,w,color){g.beginPath();g.moveTo(x,y);g.lineTo(xx,yy);g.lineWidth=w;g.strokeStyle=color;g.stroke();}
    line(128,507,128,5,5,'#b5a07c');
    for(let i=0;i<47;i++)for(const side of [-1,1]){
        const f=i/47,y=500-477*f,x=128,w=(1-f*.92)*(64+38*rand()),dy=27+52*rand();
        line(x,y,x+side*w,y-dy,2.4,'#b9b98c');
        for(let j=0;j<22;j++){
            const u=j/22,bx=x+side*w*u,by=y-dy*u;
            const green=Math.round(138+83*rand());
            for(const s of [-1,1])line(bx,by,bx+side*(8+11*rand()),by-8+s*(11+13*rand()),1.9+1.8*rand(),`rgb(${green-16},${green+9},${green-28})`);
        }
    }
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;return tex;
}
function pineTemplate(){
    const b=builder(),rand=randomSource(18331);
    for(let tier=0;tier<7;tier++)for(let ray=0;ray<7;ray++){
        const a=ray*tau/7+tier*2.4+rand()*.27,d=V(Math.cos(a),0,Math.sin(a)),side=V(-d.z,.12,d.x);
        const whorl=tier/7,reach=(.65-.53*whorl)*(.8+.4*rand()),y=.36+tier*.24;
        b.ribbon(u=>V(d.x*reach*u,y+.32*u*u-.18*Math.sin(Math.PI*u),d.z*reach*u),side,
            u=>reach*(.36-.10*u),u=>mixColor(shadeLeaf,sunLeaf,.24+.49*u),u=>.035*whorl+.094*u*u,u=>.09*u*u,a,.6,2);
    }
    return b.finish();
}

function coastSpray(bamboo){
    const b=builder(),rand=randomSource(bamboo?2619:826);
    for(let i=0;i<(bamboo?15:34);i++){
        const a=bamboo?(i%2?1:-1)*(.3+rand()*.82):rand()*tau;
        const d=V(Math.cos(a),0,Math.sin(a)),side=V(-d.z,.08,d.x);
        const along=bamboo?i/21:rand()*.55,root=bamboo?V(along,.12*Math.sin(along*3),0):d.clone().multiplyScalar(along);
        const length=bamboo?.28+.22*rand():.40+.47*rand(),lift=.12+.21*rand();
        b.ribbon(u=>root.clone().addScaledVector(d,length*u).add(V(0,lift*Math.sin(u*Math.PI*.80)+(bamboo?-.20:.05)*u*u,0)),side,
            u=>bamboo?.043*Math.sin(Math.PI*u)**.70+.001:.13*(1-.45*u),
            u=>mixColor(shadeLeaf,sunLeaf,.24+.49*u),u=>.055+.078*u,u=>.08*u*u,a,.28,4);
    }
    return b.finish();
}

function distantShoot(){
    const canvas=document.createElement('canvas');canvas.width=192;canvas.height=256;
    const c=canvas.getContext('2d'),rand=randomSource(4613);
    c.strokeStyle='#999378';c.lineWidth=4;c.beginPath();c.moveTo(97,250);c.quadraticCurveTo(87,150,104,13);c.stroke();
    for(let i=0;i<15;i++){
        const t=i/15,y=235-211*t,sign=i%2?1:-1,sz=38-17*t,shade=Math.floor(164+rand()*68);
        c.save();c.translate(96,y);c.rotate(sign*(.75+.32*rand()));c.scale(sz,sz);
        c.beginPath();const edge=[[0,0],[-.26,-.19],[-.66,-.32],[-.45,-.42],[-.71,-.73],[-.29,-.68],[-.32,-.95],[0,-1.42],[.27,-.91],[.27,-.67],[.69,-.76],[.44,-.42],[.61,-.31],[.27,-.22]];
        edge.forEach(([x,z],n)=>n?c.lineTo(x,z):c.moveTo(x,z));c.closePath();
        c.fillStyle='rgb('+shade+','+(shade+10)+','+(shade-25)+')';c.fill();c.restore();
    }
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    const b=builder();
    for(let i=0;i<4;i++){
        const a=i*2.4,dir=V(Math.cos(a),.28+.11*i,Math.sin(a)),side=V(-dir.z,.27,dir.x);
        b.ribbon(u=>dir.clone().multiplyScalar(.94*u).add(V(0,.11*Math.sin(Math.PI*u),0)),side,
            u=>.33-.10*u,u=>mixColor(shadeLeaf,sunLeaf,.32+.5*u),u=>.15*u*u,u=>.09*u*u,a,.6,3);
    }
    return {map,geometry:b.finish()};
}

export function plantGroom(scene){
    const clock={value:0},sets=new Map(),o=new T.Object3D(),white=C('#ffffff');
    const material=(map=null,cutout=false)=>moving(new T.MeshStandardMaterial({map,vertexColors:true,roughness:.84,side:T.DoubleSide,alphaTest:cutout ? .32 : 0}),clock,true);
    const eye={value:V()},solid=material(),grass=meadowMaterial(bladeSurface(false),clock,eye),broad=material(bladeSurface(true)),needle=material(needleMap(),true);
    const depth=map=>moving(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map,alphaTest:map ? .32 : 0,side:T.DoubleSide}),clock,false);
    function define(name,geometry,mat,shadows){
        sets.set(name,{geometry,mat,depth:shadows?depth(mat.alphaTest>0?mat.map:null):null,shadows,tiles:new Map()});
    }
    for(const [name,seed] of [['grass',3087],['oats',9557]]){
        const near=grassTemplate(seed,name==='oats'),far=grassTemplate(seed,name==='oats',true);
        // 远处只提交仍有面积的叶片。切换点在形变已完成的距离之外。
        const indices=far.index.array,used=[],a=V(),b=V(),c=V();
        for(let i=0;i<indices.length;i+=3){
            a.fromBufferAttribute(far.attributes.position,indices[i]);
            b.fromBufferAttribute(far.attributes.position,indices[i+1]).sub(a);
            c.fromBufferAttribute(far.attributes.position,indices[i+2]).sub(a);
            if(b.cross(c).lengthSq()>1e-16)used.push(indices[i],indices[i+1],indices[i+2]);
        }
        const coarse=near.clone();coarse.setIndex(used);coarse.setAttribute('tuftPosition',far.attributes.position);
        near.setAttribute('tuftPosition',far.attributes.position);
        define(name,near,grass,false);sets.get(name).coarse=coarse;
    }
    define('flowers',wildflowers(),solid,false);
    define('brush',woodyTemplate(3273,true),broad,true);
    define('leaves',woodyTemplate(9163,false),broad,true);
    define('pine',pineTemplate(),needle,true);
    define('pinePad',coastSpray(false),needle,true);
    define('bambooSpray',coastSpray(true),solid,true);
    const low=distantShoot(),lowMat=material(low.map,true),lowDepth=depth(low.map),lod=[];

    function add(name,x,y,z,size,yaw,tint=white,pitch=0,roll=0){
        const set=sets.get(name),tile=name==='leaves'||name==='grass'?19:45,key=Math.floor(x/tile)+','+Math.floor(z/tile);
        if(!set.tiles.has(key))set.tiles.set(key,[]);
        o.position.set(x,y,z);o.scale.setScalar(size);o.rotation.set(pitch,yaw,roll,'YXZ');o.updateMatrix();
        set.tiles.get(key).push([o.matrix.clone(),tint]);
    }
    function flush(){
        for(const [name,set] of sets)for(const group of set.tiles.values()){
            const mesh=new T.InstancedMesh(set.geometry,set.mat,group.length);
            mesh.name='风植 · '+name;mesh.castShadow=set.shadows;mesh.receiveShadow=true;
            if(set.depth)mesh.customDepthMaterial=set.depth;
            group.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
            mesh.computeBoundingSphere();mesh.boundingSphere.radius+=2;scene.add(mesh);
            if(set.coarse){
                const far=new T.InstancedMesh(set.coarse,set.mat,group.length);
                far.name='风植 · 远'+name;far.instanceColor=mesh.instanceColor;far.instanceMatrix=mesh.instanceMatrix;
                far.boundingSphere=mesh.boundingSphere.clone();far.receiveShadow=true;far.visible=false;
                scene.add(far);lod.push([mesh,far,true]);
            }
            if(name==='leaves'){
                const far=new T.InstancedMesh(low.geometry,lowMat,group.length);
                far.name='风植 · 远冠';far.instanceMatrix=mesh.instanceMatrix;far.instanceColor=mesh.instanceColor;
                far.boundingSphere=mesh.boundingSphere.clone();far.castShadow=true;far.receiveShadow=true;
                far.customDepthMaterial=lowDepth;far.visible=false;scene.add(far);lod.push([mesh,far]);
            }
        }
        for(const set of sets.values())set.tiles.clear();
    }
    return {add,flush,bark:treeBark(),update(t,camera){
        eye.value.copy(camera.position);clock.value=t;
        for(const [near,far,meadow] of lod){
            const bounds=near.boundingSphere;
            const distance=camera.position.distanceTo(bounds.center)-bounds.radius;
            near.visible=distance<(meadow?(near.visible?48:45):(near.visible?17:13));far.visible=!near.visible;
        }
    }};
}

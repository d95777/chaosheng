import * as T from 'three';
import {randomSource} from './strata-noise.js';
import {sprayPool} from './kun-spray.js';
import {swellHeight} from './bay-swell.js';
import {coastalFoam,bubbleFilm} from './shore-foam.js';
import {seaSpectrum} from './bay-spectrum.js';
import {waterVertex,waterFragment} from './sea-optics.js';

// 从场景中已合批的真实岩面俯视栅格化，礁石、岸脚和离岸岛都参与水色变化。
function coastalDepth(scene, rock){
    const size=384,span=224,start=-112,meters=span/size;
    const heights=new Float32Array(size*size).fill(-20);
    const mesh=scene.children.find(child=>child.isMesh && child.material===rock);
    if(mesh){
        const geometry=mesh.geometry,points=geometry.attributes.position.array,idx=geometry.index.array;
        for(let i=0;i<idx.length;i+=3){
            const a=3*idx[i],b=3*idx[i+1],c=3*idx[i+2];
            const ax=points[a],az=points[a+2],bx=points[b]-ax,bz=points[b+2]-az,cx=points[c]-ax,cz=points[c+2]-az;
            const det=bx*cz-bz*cx;
            if(Math.abs(det)<1e-6)continue;
            const left=Math.max(0,Math.ceil((ax+Math.min(0,bx,cx)-start)/meters-.5));
            const right=Math.min(size-1,Math.floor((ax+Math.max(0,bx,cx)-start)/meters-.5));
            const front=Math.max(0,Math.ceil((az+Math.min(0,bz,cz)-start)/meters-.5));
            const back=Math.min(size-1,Math.floor((az+Math.max(0,bz,cz)-start)/meters-.5));
            for(let row=front;row<=back;row++)for(let col=left;col<=right;col++){
                const dx=start+(col+.5)*meters-ax,dz=start+(row+.5)*meters-az;
                const u=(dx*cz-dz*cx)/det,v=(bx*dz-bz*dx)/det;
                if(u>=0&&v>=0&&u+v<=1){
                    const k=col+size*row;
                    heights[k]=Math.max(heights[k],points[a+1]+u*(points[b+1]-points[a+1])+v*(points[c+1]-points[a+1]));
                }
            }
        }
    }
    const distance=Float32Array.from(heights,h=>h>.12?0:1000);
    // 双向距离传播使垂直崖脚也有浅色涌浪。
    for(const sign of [1,-1])for(let i=0;i<size*size;i++){
        const k=sign===1?i:size*size-1-i,x=k%size,y=Math.floor(k/size),prev=k-sign*size;
        if(x-sign>=0&&x-sign<size)distance[k]=Math.min(distance[k],meters+distance[k-sign]);
        if(y-sign<0||y-sign>=size)continue;
        distance[k]=Math.min(distance[k],meters+distance[prev]);
        for(const delta of [-1,1])if(x+delta>=0&&x+delta<size)distance[k]=Math.min(distance[k],1.4142*meters+distance[prev+delta]);
    }
    // 岩体网格底盖在水下结束。由已知水深向外延拓砾石缓坡，消除底盖直边。
    const floor=Float32Array.from(heights,h=>Math.min(.12,h));
    for(const sign of [1,-1])for(let i=0;i<size*size;i++){
        const k=sign===1?i:size*size-1-i,x=k%size,y=Math.floor(k/size);
        const across=k-sign*size,fall=meters*.72;
        if(x-sign>=0&&x-sign<size)floor[k]=Math.max(floor[k],floor[k-sign]-fall);
        if(y-sign<0||y-sign>=size)continue;
        floor[k]=Math.max(floor[k],floor[across]-fall);
        for(const dx of [-1,1])if(x+dx>=0&&x+dx<size)floor[k]=Math.max(floor[k],floor[across+dx]-fall*1.4142);
    }
    const bytes=new Uint8Array(size*size*4);
    for(let k=0;k<heights.length;k++){
        const x=k%size,z=Math.floor(k/size),loX=Math.max(0,x-1),hiX=Math.min(size-1,x+1);
        const loZ=Math.max(0,z-1),hiZ=Math.min(size-1,z+1);
        const dx=(distance[z*size+hiX]-distance[z*size+loX])/((hiX-loX)*meters);
        const dz=(distance[hiZ*size+x]-distance[loZ*size+x])/((hiZ-loZ)*meters);
        bytes[k*4]=255*T.MathUtils.clamp((.12-floor[k])/14,0,1);
        bytes[k*4+1]=255*Math.min(1,distance[k]/12);
        bytes[k*4+2]=Math.round(127.5*(1+T.MathUtils.clamp(dx,-1,1)));
        bytes[k*4+3]=Math.round(127.5*(1+T.MathUtils.clamp(dz,-1,1)));
    }
    const tex=new T.DataTexture(bytes,size,size,T.RGBAFormat);
    tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
    // 与着色器使用相同的像素中心、双线性插值和图外过渡。
    function sample(x,z,out){
        const edge=Math.max(Math.abs(x),Math.abs(z));
        if(edge>=111.8)return out.set(1,0,0);
        const u=T.MathUtils.clamp((x-start)/meters-.5,0,size-1),v=T.MathUtils.clamp((z-start)/meters-.5,0,size-1);
        const a=Math.floor(u),b=Math.floor(v),c=Math.min(a+1,size-1),d=Math.min(b+1,size-1);
        const fade=T.MathUtils.smoothstep(edge,107,111.8);
        function channel(k){
            const at=(i,j)=>bytes[(j*size+i)*4+k]/255;
            return T.MathUtils.lerp(T.MathUtils.lerp(at(a,b),at(c,b),u-a),T.MathUtils.lerp(at(a,d),at(c,d),u-a),v-b);
        }
        return out.set(T.MathUtils.lerp(channel(1),1,fade),(2*channel(2)-1)*(1-fade),(2*channel(3)-1)*(1-fade));
    }
    const sites=[],pick=randomSource(37601);
    for(let attempt=0;attempt<44000&&sites.length<48;attempt++){
        const k=Math.floor(pick()*heights.length),d=distance[k];
        if(d<.58||d>1.8)continue;
        const ix=k%size,iz=Math.floor(k/size),nx=bytes[k*4+2]/127.5-1,nz=bytes[k*4+3]/127.5-1;
        const face=nx*.47+nz*.883;
        if(face<.26||ix<7||iz<7||ix>size-8||iz>size-8)continue;
        const land=Math.round(ix-4*nx)+Math.round(iz-4*nz)*size;
        if(heights[land]<.85)continue;
        const x=start+(ix+.5)*meters,z=start+(iz+.5)*meters;
        if(sites.some(s=>(s.x-x)**2+(s.z-z)**2<40))continue;
        sites.push({x,z,nx,nz,face,previous:0,ready:0,end:0,power:0});
    }
    return {texture:tex,sample,sites};
}
export function dressWater(water,scene,rock,sun){
    const mat=water.material,spectrum=seaSpectrum(),coast=coastalDepth(scene,rock);
    const foam=coastalFoam(coast.texture),contact=new T.Vector3();
    Object.assign(mat.uniforms,{foamFilm:{value:bubbleFilm()},foamHistory:foam.output,time:{value:0},tideDepth:{value:coast.texture},sunDirection:{value:sun},seaDaylight:{value:1},seaRain:{value:0},
        longSea:{value:spectrum.long.texture},shortSea:{value:spectrum.short.texture},longRange:{value:spectrum.long.heightRange}});
    mat.vertexShader=waterVertex;mat.fragmentShader=waterFragment;
    function height(x,z){
        coast.sample(x,z,contact);
        return spectrum.height(x,z)*(.4+.6*contact.x)+swellHeight(x,z,mat.uniforms.time.value,contact.x,contact.y,contact.z);
    }
    const spray=sprayPool(scene,1600),rand=randomSource(6143),point=new T.Vector3(),velocity=new T.Vector3();
    let last=-1;
    function update(t){
        spectrum.update(t);mat.uniforms.time.value=t;
        if(last<0||t-last>.7||t<last){
            spray.reset();
            for(const s of coast.sites){s.previous=height(s.x,s.z);s.ready=t+.3;s.end=t;}
            last=t;
        }
        if(t-last>=1/20){
            const dt=t-last;
            for(const s of coast.sites){
                const h=height(s.x,s.z),rise=(h-s.previous)/dt;s.previous=h;
                if(t>s.ready&&h>.18&&rise>.42){
                    s.power=Math.min(1.35,rise*.58)*s.face;s.end=t+.2+.15*s.power;s.ready=t+2.2+rand()*1.7;
                }
                if(t>=s.end)continue;
                const count=Math.ceil(dt*(26+38*s.power));
                for(let i=0;i<count;i++){
                    const along=(rand()-.5)*(1.5+2*s.power),out=rand()*.62;
                    point.set(s.x+s.nz*along+s.nx*out,Math.max(.08,h+.12),s.z-s.nx*along+s.nz*out);
                    const side=(rand()-.5)*3,push=rand()*(1.6+s.power);
                    velocity.set(s.nx*push+s.nz*side-.55,1.9+rand()*(2.1+2.4*s.power),s.nz*push-s.nx*side-.6);
                    const mist=rand()<.11;
                    spray.emit(t,point,velocity,mist?1.05:.85+rand()*.36,mist?.38+.42*s.power:.035+.095*rand(),mist?1:0,rand());
                }
            }
            last=t;
        }
        spray.update(t,true);
    }
    return {...spectrum,height,update,updateFoam:foam.update};
}

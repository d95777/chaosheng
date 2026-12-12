import * as T from 'three';
import {V} from './world.js';

function glaze(){
    // 八垄八行组成一块无缝瓦样。釉色、瓦身起伏和水膜使用同一组瓦片坐标。
    const n=512, height=new Float32Array(n*n);
    function layer(){
        const canvas=document.createElement('canvas');canvas.width=canvas.height=n;
        const ctx=canvas.getContext('2d');
        return {canvas,ctx,pixels:ctx.createImageData(n,n)};
    }
    const clay=layer(),normals=layer(),finish=layer();
    const tau=2*Math.PI;
    const kiln=(a,b)=>{const v=Math.sin((a+12)*37.17+(b+2)*91.7)*42347.7;return v-Math.floor(v);};
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
        const u=(x+.5)/n,v=(y+.5)/n,across=8*u,along=8*v;
        const curve=Math.cos(tau*across);
        const crown=Math.pow(.5+.5*curve,1.7);
        const rows=along+.12*crown,lap=rows-Math.floor(rows);
        const fired=kiln(Math.floor(across+.5)%8,Math.floor(rows)%8);
        const lip=Math.exp(-Math.min(lap,1-lap)*31);
        const mottling=Math.sin(tau*(3*u+2*v)+Math.sin(tau*(u-v)));
        const value=8*crown-14*lip+13*(fired-.5)+2.5*mottling;
        const k=y*n+x;
        clay.pixels.data.set([55+value+4*fired,73+value,80+value-2*fired,255],k*4);
        height[k]=.69*crown+.125*(1-lap)-.13*lip+.014*mottling;
        const channel=(1-crown)*(.72+.28*fired);
        const rough=.44+.16*lip-.22*channel+.045*mottling;
        // 绿通道控制陶面粗糙度，红通道记录有薄水膜的瓦沟，供表层釉光使用。
        finish.pixels.data.set([255*(.17+.78*channel),255*rough,255,255],4*k);
    }
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
        const dx=(height[y*n+(x+1)%n]-height[y*n+(x+n-1)%n])*8.4;
        const dy=(height[((y+1)%n)*n+x]-height[((y+n-1)%n)*n+x])*2.1;
        const scale=127.5/Math.hypot(dx,dy,1);
        normals.pixels.data.set([127.5-dx*scale,127.5+dy*scale,127.5+scale,255],(y*n+x)*4);
    }
    function texture(layer){
        layer.ctx.putImageData(layer.pixels,0,0);
        const tex=new T.CanvasTexture(layer.canvas);
        tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=8;return tex;
    }
    const map=texture(clay),normalMap=texture(normals),roughnessMap=texture(finish);
    map.colorSpace=T.SRGBColorSpace;
    return new T.MeshPhysicalMaterial({map,normalMap,roughnessMap,roughness:1,metalness:0,ior:1.52,
        clearcoat:.85,clearcoatMap:roughnessMap,clearcoatRoughness:.19,
        clearcoatNormalMap:normalMap,clearcoatNormalScale:new T.Vector2(.78,.72),side:T.DoubleSide});
}
function pigment(color,roughness=.74,metalness=0){return new T.MeshStandardMaterial({color,roughness,metalness});}
function patina(color,wood,lacquer=false){
    const mat=lacquer?new T.MeshPhysicalMaterial({color,roughness:.37,clearcoat:.82,clearcoatRoughness:.215,ior:1.49}):pigment(color,wood?.70:.88);
    mat.onBeforeCompile=s=>{
        s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 timberPosition;').replace('#include <begin_vertex>','#include <begin_vertex>\ntimberPosition=position;');
        s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
            varying vec3 timberPosition;
            float grainHash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
            float grainNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
                vec4 a=vec4(grainHash(i),grainHash(i+vec3(0,1,0)),grainHash(i+vec3(0,0,1)),grainHash(i+vec3(0,1,1)));
                vec4 b=vec4(grainHash(i+vec3(1,0,0)),grainHash(i+vec3(1,1,0)),grainHash(i+vec3(1,0,1)),grainHash(i+1.));
                vec4 c=mix(a,b,f.x);return mix(mix(c.x,c.y,f.y),mix(c.z,c.w,f.y),f.z);}`)
            .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
                ${lacquer?'roughnessFactor=mix(.28,.52,wear);':''}`)
            .replace('#include <color_fragment>',`#include <color_fragment>
                vec3 pt=timberPosition;
                float wash=grainNoise(pt*vec3(2.4,.44,2.4));
                float fiber=grainNoise(pt*vec3(32.,1.8,32.)+wash);
                diffuseColor.rgb*=.86+.18*wash+.10*fiber;
                ${lacquer?`float wear=smoothstep(.55,.82,.70*wash+.30*fiber);
                diffuseColor.rgb*=mix(vec3(1.10,.98,.93),vec3(.66,.86,.94),wear);
                diffuseColor.rgb*=.95+.08*smoothstep(.22,.8,wash);`:wood?'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.076,.042),.38*smoothstep(.49,.81,fiber)*smoothstep(.26,.75,wash));':'diffuseColor.rgb*=.87+.15*grainNoise(pt*.42)+.08*grainNoise(pt*22.);'}`);
    };
    mat.customProgramCacheKey=()=>lacquer?'朱漆罩面':wood?'漆木细纹':'山墙粉灰';return mat;
}
export function sectPalette(){
    return {tile:glaze(),gold:pigment('#be975a',.40,.58),ridge:pigment('#4d6560',.56,.24),wood:patina('#743e33',true),
        lacquer:patina('#9f3626',true,true),beam:pigment('#49332a'),blue:pigment('#234e4d',.60),plaster:patina('#cfc2a5',false),
        ink:pigment('#1f3436'),paper:new T.MeshStandardMaterial({color:'#e0c7a1',emissive:'#d69a5a',emissiveIntensity:.14,roughness:.87}),
        silver:pigment('#98b7ba',.32,.49),jade:new T.MeshStandardMaterial({color:'#7dc2b1',emissive:'#4eaa98',emissiveIntensity:.40,metalness:.21,roughness:.31})};
}
export function localFrame(w,x,y,z,yaw=0){
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const at=(a,b,d)=>V(x+a*c+d*s,y+b,z-a*s+d*c);
    return {at,w,yaw,box:(a,b,d,m,px,py,pz)=>w.box(a,b,d,m,at(px,py,pz),yaw),
        post:(rt,rb,h,m,px,py,pz,n=12)=>w.cyl(rt,rb,h,m,at(px,py,pz),n),
        bar:(a,b,r,m,r2=r)=>w.beam(at(...a),at(...b),r,m,r2)};
}
// 四片坡面共用从檐角通到正脊的垂脊。檐口反曲，越近翼角上翘越明显。
export function tiledRoof(frame,p,width,depth,h,base,opt={}){
    const {at,w}=frame,A=width/2,B=depth/2,R=A*(opt.ridge??.49),turn=opt.turn??.30;
    const pt=(face,u,v)=>{
        const t=2*u-1,q=1-v,end=Math.abs(t);
        let x,z;
        if(face<2){x=t*(R+(A-R)*q);z=(face===0?1:-1)*B*q;}
        else{x=(face===2?1:-1)*(R+(A-R)*q);z=t*B*q;}
        const lift=h*(v*(.42+.58*v)+turn*Math.pow(end,3.8)*q*q);
        return [x,base+lift,z];
    };
    const thickness=Math.max(.095,Math.min(.31,h*.062));
    for(let side=0;side<4;side++){
        const span=side<2?width:depth,nx=Math.max(16,Math.ceil(span*2)),ny=12,pos=[],uv=[],idx=[];
        for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
            const u=i/nx,v=j/ny,local=pt(side,u,v);const t=at(...local);
            pos.push(t.x,t.y,t.z);uv.push((side<2?local[0]:local[2])/2.48,v*Math.hypot(B,h)/1.96);
            const k=j*(nx+1)+i;
            if(j<ny&&i<nx)idx.push(k,k+1,k+nx+1,k+1,k+nx+2,k+nx+1);
        }
        const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
        g.setIndex(idx);g.computeVertexNormals();w.add(g,p.tile);g.dispose();
        const rim=Array.from({length:17},(_,i)=>at(...pt(side,i/16,0)));
        w.tube(rim,thickness,p.ridge);
        w.tube(rim.map(t=>t.clone().add(V(0,-thickness*.86,0))),thickness*.51,p.gold);
        // 瓦当收在檐口，檐下露出椽头。主要建筑保留可从近处观看的瓦列。
        if(opt.rafters){
            const count=Math.ceil(span/.44);
            for(let i=0;i<count;i++){
                const u=(i+.5)/count,end=pt(side,u,.018),heel=pt(side,u,.36);
                end[1]-=thickness+.15;heel[1]-=thickness+.10;
                frame.bar(end,heel,.093,p.wood,.118);
                const cap=end.map((v,k)=>v+(end[k]-heel[k])*.023);
                frame.bar(cap,end,.088,p.beam,.096);
            }
        }
        if(opt.detail){
            const n=Math.ceil(span/.35);
            for(let i=1;i<n;i++){const e=pt(side,i/n,0),b=pt(side,i/n,.13);
                frame.bar([e[0],e[1]-.07,e[2]],[b[0],b[1]-.07,b[2]],.09,p.ridge);
            }
        }
    }
    for(const f of [0,1])for(const u of [0,1]){
        const path=Array.from({length:12},(_,i)=>at(...pt(f,u,i/11)));
        w.tube(path,thickness*.95,p.ridge);
        const end=pt(f,u,0),sx=u?1:-1,sz=f?-1:1;
        const horn=[end,[end[0]+sx*.31,end[1]+.17,end[2]+sz*.19],[end[0]+sx*.47,end[1]+.51,end[2]+sz*.25],[end[0]+sx*.42,end[1]+.76,end[2]+sz*.21]];
        if(opt.detail){
            w.tube(horn.map(t=>at(...t)),thickness*.65,p.gold);
            // 重要殿阁、山门与七星阁垂脊添加脊兽列队与翼角悬垂青铜风铎
            const beastCount=width>7?4:3;
            for(let b=0;b<beastCount;b++){
                const q=pt(f,u,.055+b*.085),sc=(.75-b*.08)*Math.min(1.15,width/6.5);
                const bp=at(q[0],q[1]+thickness*1.05,q[2]);
                w.box(.14*sc,.13*sc,.19*sc,p.ridge,bp,frame.yaw+Math.atan2(sx,sz));
                w.cyl(.042*sc,.068*sc,.17*sc,b===0?p.gold:p.ridge,bp.clone().add(V(0,.12*sc,0)),6);
            }
            const bell=at(end[0]+sx*.22,end[1]-.04,end[2]+sz*.16);
            w.beam(bell,bell.clone().add(V(0,-.26,0)),.013,p.gold);
            w.cyl(.05,.105,.17,p.gold,bell.clone().add(V(0,-.35,0)),6);
            w.box(.072,.11,.015,p.gold,bell.clone().add(V(0,-.54,0)),frame.yaw+Math.atan2(sx,sz));
        }
    }
    if(R>.08){
        frame.box(2*R,thickness*1.7,thickness*2.1,p.ridge,0,base+h,0);
        for(const sign of [-1,1]){
            const a=R*sign,scale=Math.min(.95,h*.23);
            const pts=[[a-sign*.74*scale,base+h+.06,0],[a+.05*sign,base+h+.20*scale,0],
                [a+sign*.32*scale,base+h+.93*scale,0],[a-sign*.12*scale,base+h+1.22*scale,0]];
            w.tube(pts.map(t=>at(...t)),thickness*.90,p.gold);
        }
    }
}

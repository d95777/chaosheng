import * as T from 'three';
import {V} from './world.js';

// 屋面用实际米数展开瓦纹；自由檐缘同时给檩条、椽头和封檐板定位。
export function roofSheet(f,material,point,width,depth){
    const pos=[],uv=[],idx=[],nx=16,nz=8;
    for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
        const u=i/nx,v=j/nz,p=f.at(...point(u,v));pos.push(p.x,p.y,p.z);
        uv.push(u*width/.62,v*depth/.98);
        const k=j*(nx+1)+i;
        if(j<nz&&i<nx)idx.push(k,k+nx+1,k+1,k+1,k+nx+1,k+nx+2);
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
    f.w.add(g,material);g.dispose();
}
export function leanRoof(f,p,x,width,back,lip,high,low,tile=p.slate){
    const at=(u,v)=>[x+(u-.5)*width,high+(low-high)*v-.078*Math.sin(v*Math.PI)+.064*v*(2*u-1)**4,back+(lip-back)*v];
    roofSheet(f,tile,at,width,Math.hypot(lip-back,high-low));
    const n=Math.max(4,Math.ceil(width/.32));
    for(let i=0;i<=n;i++){
        const a=at(i/n,.04),b=at(i/n,1);a[1]-=.075;b[1]-=.072;
        f.bar(a,b,.044,p.wood);
    }
    f.bar(at(0,1),at(1,1),.084,p.ridge);
}
export function vessel(f,m,x,y,z,profile,sides=24){
    const g=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),sides);f.w.add(g,m,f.at(x,y,z));g.dispose();
}
export function grille(f,p,x,y,z,w,h,pattern){
    f.box(w,h,.063,p.paper,x,y,z);
    for(const k of [-1,1]){
        f.box(.065,h+.082,.11,p.beam,x+k*w/2,y,z+.042);
        f.box(w+.06,.069,.11,p.beam,x,y+k*h/2,z+.042);
    }
    const count=pattern==='books'?5:3;
    for(let k=1;k<count;k++)f.box(.026,h,.085,p.wood,x+w*(k/count-.5),y,z+.05);
    for(const k of [-.31,.24])f.box(w,.034,.095,p.wood,x,y+k*h,z+.052);
    if(pattern==='books'){
        for(let j=0;j<2;j++)for(const sign of [-1,1]){
            const u=x+(j-.5)*w*.46;
            f.bar([u,y-.19*h,z+.073],[u+sign*w*.17,y+.011*h,z+.073],.018,p.beam);
            f.bar([u+sign*w*.17,y+.011*h,z+.073],[u,y+.20*h,z+.073],.018,p.beam);
        }
    }
}
export function threshold(f,p,m,u,z){
    f.box(.82,1.84,.08,p.ink,u,1.18,z+.022);
    for(const s of [-1,1]){
        f.box(.082,1.98,.14,p.beam,u+s*.44,1.21,z+.07);
        f.box(.34,1.74,.093,p.wood,u+s*.183,1.16,z+.061);
        f.box(.25,.53,.08,p.beam,u+s*.183,.72,z+.09);
        f.post(.024,.026,.10,m.bronze,u+s*.083,1.11,z+.15);
    }
    f.box(1.02,.145,.17,p.beam,u,2.16,z+.08);
}
export function pillar(f,p,m,x,z,y,height,r=.066){
    f.post(r*1.43,r*1.75,.16,m.trim,x,y+.08,z);
    f.post(r*.91,r,height-.16,p.wood,x,y+(height+.16)/2,z,12);
    f.box(r*3,.095,r*3,p.beam,x,y+height-.042,z);
}
export function bench(f,p,x,z,w,y=.57){
    f.box(w,.095,.34,p.wood,x,y,z);
    for(const sign of [-1,1])f.box(.10,y-.18,.24,p.beam,x+sign*(w/2-.13),(y+.18)*.5,z);
}
export function circularWindow(f,p,x,y,z,r){
    const disk=new T.CircleGeometry(r,36);f.w.add(disk,p.paper,f.at(x,y,z),V(0,f.yaw,0));disk.dispose();
    const rim=new T.TorusGeometry(r,.052,8,40);f.w.add(rim,p.beam,f.at(x,y,z+.016),V(0,f.yaw,0));rim.dispose();
    for(const k of [-.57,0,.57]){
        const w=r*Math.sqrt(1-k*k);f.bar([x+r*k,y-w,z+.026],[x+r*k,y+w,z+.026],.018,p.wood);
        f.bar([x-w,y+r*k,z+.030],[x+w,y+r*k,z+.030],.018,p.wood);
    }
}

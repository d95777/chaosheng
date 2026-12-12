import * as T from 'three';
import {noise,smooth,randomSource} from './strata-noise.js';

function texture(width,height,pixel,repeat){
    const data=new Uint8Array(width*height*4);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++)data.set(pixel((x+.5)/width,(y+.5)/height),4*(y*width+x));
    const map=new T.DataTexture(data,width,height);map.colorSpace=T.SRGBColorSpace;
    if(repeat)map.wrapS=map.wrapT=T.RepeatWrapping;
    map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;map.generateMipmaps=true;
    map.anisotropy=8;map.needsUpdate=true;return map;
}
export function bladeSurface(broad){
    return texture(128,256,(u,v)=>{
        const x=Math.abs(2*u-1),grain=noise(u*13,v*25,5),mottle=noise(u*5,v*9,28);
        const spine=Math.exp(-x*(broad?30:13));
        const diag=v-.22*x+.043*x*x+.025*(grain-.5);
        const ribs=broad?Math.exp(-17*Math.abs(Math.sin(22.0*diag)))*(.24+.76*x):
            (.5+.5*Math.cos(u*39+.9*Math.sin(6*v)))**5;
        const edge=x**7,age=edge*(.3+.7*mottle)*v;
        const lum=199+18*mottle+13*grain+19*spine+14*ribs;
        return [Math.min(255,lum+14*age),Math.min(255,lum+6),Math.min(255,lum-9-25*age),255];
    },false);
}
// 树干沿弧长展开，绕轴一周正好落在纹理的整数周期上。
// 管状枝的横向坐标在第二维，圆柱短枝则沿第一维环绕。
export function unwrapBark(g){
    const {uv,position}=g.attributes;
    const tube=g.type==='TubeGeometry',cylinder=g.type==='CylinderGeometry';
    if(!uv||!(tube||cylinder))return;
    const p=g.parameters;
    const length=tube?p.path.getLength():p.height;
    const offset=position.getY(0)*.23+position.getX(0)*.79+position.getZ(0)*.34;
    const pitch=Math.max(.54,Math.min(2.52,length*.62));
    for(let i=0;i<uv.count;i++){
        const u=uv.getX(i),v=uv.getY(i);
        uv.setXY(i,(tube?v:u)+offset,(tube?u:v)*length/pitch+.43*offset);
    }
    if(!tube)return;
    const norm=g.attributes.normal,dir=new T.Vector3(),r=p.radialSegments;
    for(let j=0;j<=p.tubularSegments;j++){
        const k=(r+1)*j;
        dir.set(norm.getX(k)+norm.getX(k+r),norm.getY(k)+norm.getY(k+r),norm.getZ(k)+norm.getZ(k+r)).normalize();
        for(const a of [k,k+r])norm.setXYZ(a,dir.x,dir.y,dir.z);
    }
}

export function treeBark(){
    // 生成可无缝平铺的松鳞。用两个最近生长中心的距离差刻出暗缝及翘起的鳞缘。
    const n=512,relief=new Float32Array(n*n),cells=20,rows=10;
    const seeds=randomSource(35822),sites=Array.from({length:cells*rows},()=>
        [.14+.72*seeds(),.11+.78*seeds(),seeds()]);
    const albedo=texture(n,n,(u,v)=>{
        const wave=noise(u*8,v*8,7,8)-.5,fiber=noise(u*32+wave,v*16,17,16)-.5;
        const grit=noise(128*u,128*v,32)-.5;
        const a=u*cells+.83*wave+.32*fiber+.134*grit;
        const b=v*rows+.84*(noise(u*16,v*16,12,16)-.5)+.28*fiber+.14*grit;
        const col=Math.floor(a),row=Math.floor(b);
        let best=9,next=9,tint=0,tip=0;
        for(let j=row-1;j<=row+1;j++)for(let i=col-1;i<=col+1;i++){
            const site=sites[((j+rows)%rows)*cells+((i+cells)%cells)];
            const x=a-i-site[0],y=b-j-site[1],d=x*x+y*y;
            if(d<best){next=best;best=d;tint=site[2];tip=y;}else if(d<next)next=d;
        }
        const gap=Math.sqrt(next)-Math.sqrt(best);
        const cut=1-smooth(.008,.122+.056*wave,gap);
        const lip=(1-smooth(.014,.116,Math.abs(gap-.15)))*(.56+.44*tip);
        const stria=noise(u*128+4*wave+fiber*2,v*16,29,16);
        const split=1-smooth(.012,.135,Math.abs(stria-.56));
        const crack=split*smooth(.32,.76,.52+fiber+.22*wave);
        const pale=noise(16*u,16*v,28,16);
        const lichen=smooth(.64,.86,pale+.22*grit+.1*fiber)*(1-.8*cut);
        const h=.45+.29*tint-.34*cut+.12*lip+.13*tip+.12*fiber+.073*grit-.14*crack;
        relief[Math.floor(v*n)*n+Math.floor(u*n)]=h;
        const level=91+52*tint+32*wave+26*fiber+32*grit+18*tip+30*lip-63*cut-24*crack;
        const tone=T.MathUtils.clamp(level*.88+7,25,191);
        return [tone+17*(1-tint)+lichen*9,.83*tone+6+lichen*24,.68*tone+7+lichen*13,255];
    },true);
    const normals=texture(n,n,(u,v)=>{
        const i=Math.floor(u*n),j=Math.floor(v*n),k=j*n+i;
        const dx=(relief[j*n+((i-1)&(n-1))]-relief[j*n+((i+1)&(n-1))])*2.24;
        const dy=(relief[(k-n)&(n*n-1)]-relief[(k+n)&(n*n-1)])*1.83;
        const inv=127/Math.hypot(dx,dy,1);
        return [128+dx*inv,128+dy*inv,128+inv,255];
    },true);
    normals.colorSpace=T.NoColorSpace;
    const material=new T.MeshStandardMaterial({map:albedo,normalMap:normals,roughness:.93});
    material.userData.barkUV=true;
    return material;
}

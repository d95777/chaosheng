import * as T from 'three';
import {randomSource} from './strata-noise.js';

// 逆变换重复使用蝶形索引和旋转因子，每条波以深水色散关系传播。
function transform(n){
    const reverse=new Uint16Array(n),cs=new Float64Array(n),sn=new Float64Array(n);
    for(let i=0;i<n;i++){
        reverse[i]=(reverse[i>>1]>>1)|((i&1)*(n>>1));
        cs[i]=Math.cos(2*Math.PI*i/n);sn[i]=Math.sin(2*Math.PI*i/n);
    }
    return (re,im,offset,stride)=>{
        for(let i=0;i<n;i++)if(reverse[i]>i){
            const a=offset+i*stride,b=offset+reverse[i]*stride;
            let t=re[a];re[a]=re[b];re[b]=t;t=im[a];im[a]=im[b];im[b]=t;
        }
        for(let width=2;width<=n;width*=2){
            const half=width/2;
            for(let i=0;i<n;i+=width)for(let j=0;j<half;j++){
                const a=offset+(i+j)*stride,b=a+half*stride,k=j*n/width;
                const rr=re[b]*cs[k]-im[b]*sn[k],ii=re[b]*sn[k]+im[b]*cs[k];
                re[b]=re[a]-rr;im[b]=im[a]-ii;re[a]+=rr;im[a]+=ii;
            }
        }
    };
}
function band(size,length,peak,amplitude,heading,seed){
    const count=size*size,mask=size-1,rand=randomSource(seed),fft=transform(size);
    const re=new Float64Array(count),im=new Float64Array(count),modes=[];
    const pixels=new Uint8Array(count*4),texture=new T.DataTexture(pixels,size,size);
    texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.minFilter=T.LinearMipmapLinearFilter;
    texture.magFilter=T.LinearFilter;texture.generateMipmaps=true;texture.anisotropy=8;
    let variance=0;
    for(let z=0;z<size;z++)for(let x=0;x<size;x++){
        const i=x+z*size,mirror=((-x)&mask)+((-z)&mask)*size;
        if(i>=mirror||x===size/2||z===size/2)continue;
        const kx=(x<size/2?x:x-size)*2*Math.PI/length,kz=(z<size/2?z:z-size)*2*Math.PI/length,k=Math.hypot(kx,kz);
        const wind=(kx*Math.cos(heading)+kz*Math.sin(heading))/k;
        const power=Math.exp(-1.18*(2*Math.PI/(k*peak))**2)*(.085+.915*wind**4)/k**4;
        const a=Math.sqrt(power*-Math.log(Math.max(.0001,rand()))),phase=rand()*Math.PI*2;
        modes.push([i,mirror,a,phase,Math.sqrt(9.81*k)*(wind>0?-1:1)]);variance+=2*a*a;
    }
    const scale=amplitude/Math.sqrt(variance);
    for(const mode of modes)mode[2]*=scale;
    const pack=x=>Math.round(255*T.MathUtils.clamp(x,0,1)),heightRange=amplitude*4.4;
    const bubbles=new Float32Array(count);
    let stamp=-1;
    function update(time){
        const tick=Math.floor(time*30);if(tick===stamp)return;
        const elapsed=(tick-stamp)/30;
        const decay=stamp<0||elapsed<0?0:Math.exp(-1.15*elapsed);
        stamp=tick;
        re.fill(0);im.fill(0);
        for(const [i,j,a,p,w] of modes){
            const angle=p+w*tick/30;re[i]=re[j]=a*Math.cos(angle);im[i]=a*Math.sin(angle);im[j]=-im[i];
        }
        for(let j=0;j<size;j++)fft(re,im,j*size,1);
        for(let j=0;j<size;j++)fft(re,im,j,size);
        for(let z=0;z<size;z++)for(let x=0;x<size;x++){
            const i=x+z*size,l=re[((x-1)&mask)+z*size],r=re[((x+1)&mask)+z*size];
            const b=re[x+((z-1)&mask)*size],f=re[x+((z+1)&mask)*size],h=re[i];
            pixels[4*i]=pack(.5+.5*h/heightRange);pixels[4*i+1]=pack(.5+(r-l)*size/(2*length));
            pixels[4*i+2]=pack(.5+(f-b)*size/(2*length));
            const curvature=(4*h-l-r-b-f)*size/(2*length);
            const breaking=T.MathUtils.smoothstep(curvature,.028,.11)*T.MathUtils.smoothstep(h/amplitude,.68,1.65);
            bubbles[i]=Math.max(breaking,bubbles[i]*decay);
            pixels[4*i+3]=pack(.5+.63*curvature+.11*bubbles[i]);
        }
        texture.needsUpdate=true;
    }
    function height(x,z){
        const u=x*size/length-.5,v=z*size/length-.5,i=Math.floor(u),j=Math.floor(v);
        const at=(a,b)=>(pixels[4*((a&mask)+(b&mask)*size)]/255-.5)*2*heightRange;
        return T.MathUtils.lerp(T.MathUtils.lerp(at(i,j),at(i+1,j),u-i),T.MathUtils.lerp(at(i,j+1),at(i+1,j+1),u-i),v-j);
    }
    update(0);return {texture,update,height,heightRange};
}
export function seaSpectrum(){
    const long=band(64,113,19,.32,.61,9163),short=band(64,13.7,2.4,.044,-.32,79381);
    return {long,short,update(t){long.update(t);short.update(t);},height(x,z){
        return long.height(x,z)+.42*long.height(.60*x-.80*z+21,.80*x+.60*z-17);
    }};
}
// 将网格密度集中在海湾内，外侧平滑展开至远处地平线。
export function oceanGrid(){
    const n=352,g=new T.PlaneGeometry(2,2,n,n),p=g.attributes.position;
    function spread(v){const a=Math.abs(v);return Math.sign(v)*(255*a+1745*Math.pow(a,14));}
    for(let i=0;i<p.count;i++)p.setXY(i,spread(p.getX(i)),spread(p.getY(i)));
    g.computeBoundingSphere();return g;
}

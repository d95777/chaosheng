// 周期晶格可复用于无缝岩纹、空气密度和山体侵蚀。
export function randomSource(seed){
    return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
const rand=randomSource(496729);
const side=64, lattice=Float32Array.from({length:side**3},rand);
const blend=(a,b,t)=>a+(b-a)*t;
export function smooth(a,b,x){
    const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
    return t*t*(3-2*t);
}
export function noise(x,y,z=0,period=64){
    const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z),mask=period-1;
    let u=x-ix,v=y-iy,w=z-iz;u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w);
    const a=ix&mask,b=(ix+1)&mask,c=(iy&mask)*64,d=((iy+1)&mask)*64,e=(iz&mask)*4096,f=((iz+1)&mask)*4096;
    return blend(blend(blend(lattice[e+c+a],lattice[e+c+b],u),blend(lattice[e+d+a],lattice[e+d+b],u),v),
                 blend(blend(lattice[f+c+a],lattice[f+c+b],u),blend(lattice[f+d+a],lattice[f+d+b],u),v),w);
}
// 可平铺的裂隙场记录不规则节理的深度及横、纵斜率。
function jointMap(T){
    const size=512,cells=12,rand=randomSource(52191);
    const seeds=Array.from({length:cells*cells},()=>[.08+.84*rand(),.08+.84*rand(),rand()]);
    const field=new Float32Array(size*size),bytes=new Uint8Array(size*size*4);
    const mod=(n,k)=>(n%k+k)%k;
    for(let z=0;z<size;z++)for(let x=0;x<size;x++){
        const u=x/size,v=z/size;
        const a=u*cells+.66*(noise(u*8,v*8,7,8)-.5),b=v*cells+.63*(noise(u*8,v*8,3,8)-.5);
        let first=Infinity,second=Infinity,seedId=0;
        for(let j=Math.floor(b)-1;j<=Math.floor(b)+1;j++)for(let i=Math.floor(a)-1;i<=Math.floor(a)+1;i++){
            const seed=seeds[mod(i,cells)+cells*mod(j,cells)];
            const d=Math.hypot(i+seed[0]-a,j+seed[1]-b);
            if(d<first){second=first;first=d;seedId=seed[2];}else if(d<second)second=d;
        }
        const dx=second-first;
        const broken=smooth(.29,.64,noise(u*8,v*8,4,8)+.23*noise(u*32,v*32,6,32));
        const height=broken*(1-smooth(.011,.118,dx))*(.74+.26*noise(u*64,v*64,18));
        const k=z*size+x;field[k]=height;bytes[k*4]=255*height;bytes[k*4+3]=255*seedId;
    }
    for(let z=0;z<size;z++)for(let x=0;x<size;x++){
        const at=(dx,dz)=>field[mod(z+dz,size)*size+mod(x+dx,size)];
        const k=(z*size+x)*4;bytes[k+1]=127.5+127*(at(1,0)-at(-1,0));bytes[k+2]=127.5+127*(at(0,1)-at(0,-1));
    }
    const t=new T.DataTexture(bytes,size,size);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;
    t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;return t;
}
export function seededRockMaps(T){
    const n=768,count=n*n,height=new Float32Array(count),color=new Uint8Array(count*4),normals=new Uint8Array(count*4);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
        const k=j*n+i,u=i/n,v=j/n;
        const warp=noise(u*4,v*4,13,4)-.5,fold=noise(8*u,8*v,3,8)-.5;
        const x=u+.057*warp, y=v+.085*warp+.014*fold;
        const bedding=y*6+u+.55*Math.sin(2*Math.PI*u)+1.5*fold;
        // 整数周期确保接缝处的色彩和法线一致。
        const seam=Math.pow(.5+.5*Math.cos(2*Math.PI*bedding),16);
        const fault=Math.pow(1-Math.abs(2*noise(16*x,16*y,5,16)-1),13);
        const rubble=noise(32*x,32*y,8,32), grain=noise(192*u,192*v,17);
        const mineral=noise(8*x,8*y,1,8),rust=smooth(.48,.82,mineral)*(.4+.6*rubble);
        height[k]=.32*rubble+.22*mineral+.065*grain-.074*seam-.095*fault;
        const level=127+42*mineral+28*(rubble-.5)+23*(grain-.5)-10*seam-22*fault;
        color.set([level+15*rust,level+2-8*rust,level+6-22*rust,255],k*4);
    }
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
        const h=(dx,dy)=>height[((j+dy+n)%n)*n+(i+dx+n)%n];
        const x=(h(-1,0)-h(1,0))*3.6,y=(h(0,-1)-h(0,1))*3.6,l=Math.hypot(x,y,1);
        normals.set([127.5+127.5*x/l,127.5+127.5*y/l,127.5+127.5/l,255],(j*n+i)*4);
    }
    function texture(bytes){
        const tex=new T.DataTexture(bytes,n,n);
        tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
        tex.generateMipmaps=true;tex.anisotropy=8;tex.needsUpdate=true;return tex;
    }
    const map=texture(color);map.colorSpace=T.SRGBColorSpace;
    return {map,normalMap:texture(normals),normalScale:new T.Vector2(.7,.7),userData:{joints:jointMap(T)}};
}

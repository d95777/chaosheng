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
    // 扁平化种子坐标与编号，避免对象数组间接寻址开销
    const seedX=new Float32Array(cells*cells),seedY=new Float32Array(cells*cells),seedV=new Float32Array(cells*cells);
    for(let k=0;k<cells*cells;k++){seedX[k]=.08+.84*rand();seedY[k]=.08+.84*rand();seedV[k]=rand();}
    const field=new Float32Array(size*size),bytes=new Uint8Array(size*size*4);
    const invSize=1/size,maskSize=size-1;
    for(let z=0;z<size;z++){
        const v=z*invSize,rowOff=z*size;
        for(let x=0;x<size;x++){
            const u=x*invSize;
            const a=u*cells+.66*(noise(u*8,v*8,7,8)-.5),b=v*cells+.63*(noise(u*8,v*8,3,8)-.5);
            const ia=Math.floor(a),ib=Math.floor(b);
            let first2=Infinity,second2=Infinity,seedId=0;
            // 用平方距离筛选最近两点，每像素仅做 2 次开方替代 9 次 Math.hypot
            for(let j=ib-1;j<=ib+1;j++){
                const mj=j<0?j+cells:(j>=cells?j-cells:j);
                const row=mj*cells;
                for(let i=ia-1;i<=ia+1;i++){
                    const mi=i<0?i+cells:(i>=cells?i-cells:i);
                    const idx=row+mi;
                    const ddx=i+seedX[idx]-a,ddy=j+seedY[idx]-b;
                    const d2=ddx*ddx+ddy*ddy;
                    if(d2<first2){second2=first2;first2=d2;seedId=seedV[idx];}
                    else if(d2<second2)second2=d2;
                }
            }
            const dx=Math.sqrt(second2)-Math.sqrt(first2);
            const broken=smooth(.29,.64,noise(u*8,v*8,4,8)+.23*noise(u*32,v*32,6,32));
            const height=broken*(1-smooth(.011,.118,dx))*(.74+.26*noise(u*64,v*64,18));
            const k=rowOff+x,o=k<<2;
            field[k]=height;bytes[o]=255*height;bytes[o+3]=255*seedId;
        }
    }
    for(let z=0;z<size;z++){
        const zUp=((z-1)&maskSize)*size,zMid=z*size,zDn=((z+1)&maskSize)*size;
        for(let x=0;x<size;x++){
            const xL=(x-1)&maskSize,xR=(x+1)&maskSize;
            const o=(zMid+x)<<2;
            bytes[o+1]=127.5+127*(field[zMid+xR]-field[zMid+xL]);
            bytes[o+2]=127.5+127*(field[zDn+x]-field[zUp+x]);
        }
    }
    const t=new T.DataTexture(bytes,size,size);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;
    t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;return t;
}
export function seededRockMaps(T){
    const n=768,count=n*n,height=new Float32Array(count),color=new Uint8Array(count*4),normals=new Uint8Array(count*4);
    const invN=1/n,twoPi=2*Math.PI;
    for(let j=0;j<n;j++){
        const v=j*invN,rowOff=j*n;
        for(let i=0;i<n;i++){
            const k=rowOff+i,u=i*invN;
            const warp=noise(u*4,v*4,13,4)-.5,fold=noise(8*u,8*v,3,8)-.5;
            const x=u+.057*warp, y=v+.085*warp+.014*fold;
            const bedding=y*6+u+.55*Math.sin(twoPi*u)+1.5*fold;
            // 整数周期确保接缝处的色彩和法线一致。
            const c0=.5+.5*Math.cos(twoPi*bedding),c2=c0*c0,c4=c2*c2,c8=c4*c4,seam=c8*c8;
            const f0=1-Math.abs(2*noise(16*x,16*y,5,16)-1),f2=f0*f0,f4=f2*f2,f8=f4*f4,fault=f8*f4*f0;
            const rubble=noise(32*x,32*y,8,32), grain=noise(192*u,192*v,17);
            const mineral=noise(8*x,8*y,1,8),rust=smooth(.48,.82,mineral)*(.4+.6*rubble);
            height[k]=.32*rubble+.22*mineral+.065*grain-.074*seam-.095*fault;
            const level=127+42*mineral+28*(rubble-.5)+23*(grain-.5)-10*seam-22*fault;
            const o=k<<2;
            color[o]=level+15*rust;
            color[o+1]=level+2-8*rust;
            color[o+2]=level+6-22*rust;
            color[o+3]=255;
        }
    }
    for(let j=0;j<n;j++){
        const jUp=(j===0?n-1:j-1)*n,jMid=j*n,jDn=(j===n-1?0:j+1)*n;
        for(let i=0;i<n;i++){
            const iL=i===0?n-1:i-1,iR=i===n-1?0:i+1;
            const dx=(height[jMid+iL]-height[jMid+iR])*3.6;
            const dy=(height[jUp+i]-height[jDn+i])*3.6;
            const invL=127.5/Math.sqrt(dx*dx+dy*dy+1);
            const o=(jMid+i)<<2;
            normals[o]=127.5+dx*invL;
            normals[o+1]=127.5+dy*invL;
            normals[o+2]=127.5+invL;
            normals[o+3]=255;
        }
    }
    function texture(bytes){
        const tex=new T.DataTexture(bytes,n,n);
        tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
        tex.generateMipmaps=true;tex.anisotropy=8;tex.needsUpdate=true;return tex;
    }
    const map=texture(color);map.colorSpace=T.SRGBColorSpace;
    return {map,normalMap:texture(normals),normalScale:new T.Vector2(.7,.7),userData:{joints:jointMap(T)}};
}

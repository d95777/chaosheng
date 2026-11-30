import * as T from 'three';
import {noise} from './world.js';

const cache=new Map();
export function weathered(kind){
    if(cache.has(kind))return cache.get(kind);
    const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
    const ctx=canvas.getContext('2d'),img=ctx.createImageData(256,256);
    for(let y=0;y<256;y++)for(let x=0;x<256;x++){
        const u=x/256,v=y/256;
        const knot=noise(1.8*u,4*v),grain=noise(u*7,v*112+4*knot),strand=Math.sin(v*411+8*knot+3*Math.sin(u*7+v*3));
        const value=kind==='wood'?181+34*grain+18*strand+13*noise(82*u,154*v):
            kind==='cloth'?213+10*Math.sin(x*1.57)+9*Math.sin(y*1.57)+14*knot:
            175+34*noise(u*8,v*8)+30*noise(u*34,v*34)+19*noise(x,y);
        const i=(x+y*256)*4;
        img.data[i]=value;img.data[i+1]=value;img.data[i+2]=value;img.data[i+3]=255;
    }
    ctx.putImageData(img,0,0);const tex=new T.CanvasTexture(canvas);
    tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.MirroredRepeatWrapping;tex.anisotropy=8;
    const surface={map:tex,bumpMap:tex,bumpScale:kind==='stone'?.045:.018};
    cache.set(kind,surface);return surface;
}

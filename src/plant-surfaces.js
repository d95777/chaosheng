import * as T from 'three';
import {noise} from './strata-noise.js';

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
export function treeBark(){
    const map=texture(256,512,(u,v)=>{
        const warp=noise(u*8,v*8,3,8),coarse=noise(u*32+2.4*warp,v*8,11,8);
        const veins=Math.abs(Math.sin(Math.PI*(19*u+.48*Math.sin(4*Math.PI*v)+.84*warp+.33*coarse)));
        const groove=Math.exp(-5.6*veins)*(.32+.68*coarse);
        const grit=noise(64*u,64*v,31,64),height=.36+.33*coarse+.14*grit-.29*groove;
        const lichen=Math.max(0,(noise(u*8,v*8,3,8)-.63)*2.8);
        return [71+68*height+21*lichen,59+64*height+31*lichen,49+58*height+23*lichen,255*height];
    },true);
    const material=new T.MeshStandardMaterial({roughness:.92});
    material.onBeforeCompile=s=>{
        s.uniforms.treeBark={value:map};
        s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 barkP,barkN;')
            .replace('#include <begin_vertex>','#include <begin_vertex>\nbarkP=position;barkN=normal;');
        s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 barkP,barkN;uniform sampler2D treeBark;')
            .replace('#include <color_fragment>',`#include <color_fragment>
                vec2 face=pow(abs(barkN.xz)+.001,vec2(3.));
                vec4 grain=mix(texture2D(treeBark,barkP.xy*vec2(.95,.29)),texture2D(treeBark,barkP.zy*vec2(.95,.29)),face.x/(face.x+face.y));
                diffuseColor.rgb*=grain.rgb;`)
            .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
                vec3 xp=dFdx(-vViewPosition),yp=dFdy(-vViewPosition);
                vec3 r1=cross(yp,normal),r2=cross(normal,xp);
                float det=dot(xp,r1);
                normal=normalize(normal-sign(det)*.019*(dFdx(grain.a)*r1+dFdy(grain.a)*r2)/max(.00001,abs(det)));`);
    };
    return material;
}

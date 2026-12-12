import * as T from 'three';
import {noise} from './strata-noise.js';
import {causticsState,causticsGLSL} from './water-caustics.js';

const localReflection={value:null},probeReady={value:0},probeEye=new T.Vector3(-8,13.28,40);
export const rainStoneState={rain:{value:0},time:{value:0}};
let rainMap;
export function captureBridgeReflection(renderer,scene,omit){
    if(localReflection.value)return;
    const target=new T.WebGLCubeRenderTarget(256,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
    const camera=new T.CubeCamera(.25,2100,target);camera.position.copy(probeEye);
    const hidden=omit.filter(o=>o.visible);
    try{
        hidden.forEach(o=>{o.visible=false;});
        camera.update(renderer,scene);
        localReflection.value=target.texture;probeReady.value=1;
    }finally{hidden.forEach(o=>{o.visible=true;});}
}
function dryingMap(){
    if(rainMap)return rainMap;
    const n=192,data=new Uint8Array(4*n*n);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
        const u=x/n,v=y/n;
        const wide=noise(u*8,v*8,3,8),grain=noise(u*32,v*32,4,32);
        const hollow=.62*wide+.25*noise(u*16,v*16,9,16)+.13*grain;
        const i=4*(x+y*n);
        data[i]=Math.round(hollow*255);data[i+1]=Math.round(grain*255);
        data[i+2]=0;data[i+3]=255;
    }
    rainMap=new T.DataTexture(data,n,n);
    rainMap.wrapS=rainMap.wrapT=T.RepeatWrapping;
    rainMap.generateMipmaps=true;rainMap.minFilter=T.LinearMipmapLinearFilter;rainMap.magFilter=T.LinearFilter;
    rainMap.anisotropy=4;rainMap.needsUpdate=true;return rainMap;
}

// 石料吸水变深，凹部水膜降低粗糙度。直立石面只留下渗水纹。
export function rainStone(material,slabJoints=false){
    const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+'-rain-'+Number(slabJoints);
    material.onBeforeCompile=function(shader,renderer){
        previous.call(this,shader,renderer);
        shader.uniforms.dryingField={value:dryingMap()};
        shader.uniforms.rainActive=rainStoneState.rain;
        shader.uniforms.rainClock=rainStoneState.time;
        shader.uniforms.uCausticTime=causticsState.time;
        shader.uniforms.uCausticDay=causticsState.day;
        shader.uniforms.uCausticDusk=causticsState.dusk;
        shader.vertexShader=shader.vertexShader
            .replace('#include <common>','#include <common>\nvarying vec4 rainSurface; varying vec2 stoneUV;')
            .replace('#include <begin_vertex>',`#include <begin_vertex>
                rainSurface=vec4((modelMatrix*vec4(position,1.)).xyz,normalize(mat3(modelMatrix)*normal).y);
                stoneUV=uv;`);
        shader.fragmentShader=shader.fragmentShader
            .replace('#include <common>',`#include <common>
                uniform sampler2D dryingField; uniform float rainActive,rainClock; varying vec4 rainSurface; varying vec2 stoneUV;
                ${causticsGLSL}
                // 青石水洼雨滴扩散涟漪（双层错相环纹）
                float stoneRipple(vec2 p,float t){
                    vec2 cell=floor(p),f=fract(p);
                    vec2 rnd=fract(sin(vec2(dot(cell,vec2(127.1,311.7)),dot(cell,vec2(269.5,183.3))))*43758.5453);
                    float phase=fract(t*.92+rnd.x);
                    float d=length(f-(.22+.56*rnd));
                    float ring=exp(-pow((d-phase*.46)*26.,2.))*(1.-phase)*smoothstep(0.,.08,phase);
                    return ring*sin((d-phase*.46)*44.);
                }`)
            .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
                vec2 rainXZ=rainSurface.xz*.073+rainSurface.y*vec2(.003,-.004);
                vec2 wetSample=texture2D(dryingField,rainXZ).rg;
                float faceUp=smoothstep(.48,.94,rainSurface.w);
                float hollow=smoothstep(.44,.64,wetSample.r+.08*(wetSample.g-.5));
                ${slabJoints?`// 每块青石中部微拱，凿低处能存水；石缝吸水但不会形成镜面。
                vec2 slabEdge=min(stoneUV,1.-stoneUV);
                float rim=min(slabEdge.x,slabEdge.y);
                vec2 chipUV=rainSurface.xz*vec2(.37,.49)+vec2(.27,-.43);
                vec2 strata=texture2D(dryingField,chipUV).rg;
                vec2 fineUV=rainSurface.xz*vec2(.83,.94);
                float grains=texture2D(dryingField,fineUV).g;
                float hollowLevel=.60*wetSample.r+.27*strata.r+.13*wetSample.g;
                hollowLevel+=.08*(1.-smoothstep(.025,.29,rim))-.055*smoothstep(.20,.44,rim);
                float pool=smoothstep(.509,.595,hollowLevel+rainActive*.065)*smoothstep(.006,.031,rim)*faceUp;
                float soak=faceUp*max(.78*(1.-smoothstep(.008,.13,rim)),smoothstep(.345,.605,hollowLevel+rainActive*.11));
                float damp=max(pool,soak);
                diffuseColor.rgb*=mix(vec3(.85,.89,.93),vec3(.37,.44,.48),damp);
                diffuseColor.rgb*=(.86+.25*strata.r+.075*grains);
                roughnessFactor=mix(mix(.83,.48,soak),.115+.065*grains,pool);`:
                `float damp=mix(.24*smoothstep(.49,.67,wetSample.r)+rainActive*.14,hollow+rainActive*.16,faceUp);
                damp=clamp(damp,0.,1.);
                diffuseColor.rgb*=mix(vec3(1.),vec3(.40,.47,.51),damp);
                roughnessFactor=mix(roughnessFactor,.18+.10*wetSample.g,damp);`}`);
        if(slabJoints){
            shader.uniforms.localRainReflection=localReflection;
            shader.uniforms.probeEye={value:probeEye};shader.uniforms.probeReady=probeReady;
            shader.fragmentShader=shader.fragmentShader
                .replace('#include <common>','#include <common>\nuniform samplerCube localRainReflection; uniform vec3 probeEye; uniform float probeReady;')
                .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
                    // 毫米量级的石皮起伏与细雨打在水洼上的动态涟漪，屏幕导数使纹理随距离自然消退。
                    float rip=rainActive>.01?(stoneRipple(rainSurface.xz*1.35,rainClock)+stoneRipple(rainSurface.xz*2.15+vec2(4.7,1.9),rainClock*1.15+.37))*pool*rainActive*.0048:0.;
                    float rind=(.0032*strata.r+.0012*grains)*(1.-.92*pool)+rip;
                    vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
                    vec3 tx=cross(dy,normal),ty=cross(normal,dx);
                    float det=dot(dx,tx);
                    normal=normalize(normal-sign(det)*(tx*dFdx(rind)+ty*dFdy(rind))/max(abs(det),1.e-8));`)
                .replace('#include <opaque_fragment>',`// 岸墙与门廊在有限空间内投影，越接近平视，水面的菲涅耳反射越明显。
                    vec3 rainView=normalize(cameraPosition-rainSurface.xyz);
                    vec3 skyRay=reflect(-rainView,inverseTransformDirection(normal,viewMatrix));
                    vec3 raySign=mix(vec3(-1.),vec3(1.),step(vec3(0.),skyRay));
                    vec3 extent=mix(vec3(-11.0,8.,24.),vec3(-5.,27.,60.),step(vec3(0.),skyRay));
                    vec3 lengths=(extent-rainSurface.xyz)/(raySign*max(abs(skyRay),vec3(.0001)));
                    float exitDist=min(lengths.x,min(lengths.y,lengths.z));
                    vec3 corrected=rainSurface.xyz+skyRay*max(0.,exitDist)-probeEye;
                    vec3 rainRadiance=textureLod(localRainReflection,corrected,.65+roughnessFactor*4.5).rgb;
                    float fresnel=.021+.979*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),5.);
                    float inBridge=1.-smoothstep(2.7,4.7,abs(rainSurface.x+8.));
                    float film=probeReady*inBridge*pool;
                    outgoingLight+=film*(rainRadiance*fresnel-reflectedLight.indirectSpecular);
                    #include <opaque_fragment>`);
        }else{
            shader.fragmentShader=shader.fragmentShader
                .replace('#include <opaque_fragment>',`outgoingLight+=waterCausticBounce(rainSurface.xyz,vec3(0.,rainSurface.w,0.),6.4,.42)*diffuseColor.rgb;
                    #include <opaque_fragment>`);
        }
    };
    return material;
}

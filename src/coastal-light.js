import * as T from 'three';
import {skySampling} from './painted-sky.js';
import {cloudOpeningGLSL} from './cloud-window.js';

// 从与相机相同的天空采样镜面和漫反射环境。下半球保留海岸反射的暗部。
export function coastalEnvironment(renderer, panorama){
    const stage=new T.Scene();
    const geometry=new T.SphereGeometry(12,32,16);
    const material=new T.ShaderMaterial({
        side:T.BackSide,depthWrite:false,uniforms:{panorama:{value:panorama}},
        vertexShader:`varying vec3 direction;
        void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:skySampling+`
        varying vec3 direction;
        void main(){
            vec3 d=normalize(direction);
            vec3 coast=mix(vec3(.045,.055,.055),vec3(.19,.23,.25),pow(1.-abs(d.y),3.));
            vec3 sky=min(skyRadiance(d),vec3(2.8));
            gl_FragColor=vec4(mix(coast,sky,smoothstep(-.09,.035,d.y)),1.);
        }`
    });
    stage.add(new T.Mesh(geometry,material));
    const generator=new T.PMREMGenerator(renderer);
    const environment=generator.fromScene(stage,0,.1,30);
    generator.dispose();geometry.dispose();material.dispose();
    return environment;
}

// 天空贴图的透明通道保存沿太阳方向透过云层的比例。石材、瓦面和木作共用同一片云影。
export function cloudShadows(scene,aperture,sun){
    const source=T.ShaderChunk.lights_fragment_begin;
    const light='getDirectionalLightInfo( directionalLight, directLight );';
    const lights=source.replace(light,light+`
        #if UNROLLED_LOOP_INDEX == 0
        {
            vec3 surfaceWorld=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
            float opening=cloudOpening(surfaceWorld,coastSun);
            directLight.color*=mix(.17,1.69,opening);
        }
        #endif
    `);
    const materials=new Set();
    scene.traverse(obj=>{
        for(const mat of Array.isArray(obj.material)?obj.material:[obj.material]){
            if(mat?.isMeshStandardMaterial)materials.add(mat);
        }
    });
    for(const mat of materials){
        const previous=mat.onBeforeCompile,key=mat.customProgramCacheKey();
        mat.customProgramCacheKey=()=>key+'-coast-cloud';
        mat.onBeforeCompile=function(shader,renderer){
            previous.call(this,shader,renderer);
            shader.uniforms.coastAperture={value:aperture};
            shader.uniforms.coastSun={value:sun};
            shader.fragmentShader=shader.fragmentShader
                .replace('#include <common>','#include <common>\nuniform vec3 coastSun;\n'+cloudOpeningGLSL)
                .replace('#include <lights_fragment_begin>',lights);
        };
        mat.needsUpdate=true;
    }
}

import * as T from 'three';
import {skySampling,cloudOpeningGLSL} from './painted-sky.js';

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
export function cloudShadows(scene,panorama,sun,clock){
    const source=T.ShaderChunk.lights_fragment_begin;
    const light='getDirectionalLightInfo( directionalLight, directLight );';
    const lights=source.replace(light,light+`
        #if UNROLLED_LOOP_INDEX == 0
        {
            vec3 surfaceWorld=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
            vec2 directionXZ=coastSun.xz/coastSun.y;
            vec2 projected=surfaceWorld.xz-surfaceWorld.y*directionXZ;
            vec2 drift=vec2(.17*sin(cloudClock*.011),.12*sin(cloudClock*.014+.6));
            vec3 cloudRay=normalize(vec3(directionXZ.x+projected.x*.014+drift.x,1.,
                directionXZ.y+projected.y*.014+drift.y));
            vec2 cloudUV=vec2(.5+atan(cloudRay.z,cloudRay.x)/6.2831853,
                (asin(cloudRay.y)+.2)/1.771);
            float passage=texture2D(coastSky,cloudUV).a;
            // 低空残云的边缘投影穿过山脊与山门，移动时沿同一太阳方向越过不同高度的屋面。
            float opening=cloudOpening(surfaceWorld,coastSun,cloudClock);
            directLight.color*=mix(.42,1.20,opening)*mix(.75,1.06,smoothstep(.13,.91,passage));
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
            shader.uniforms.coastSky={value:panorama};shader.uniforms.coastSun={value:sun};
            shader.uniforms.cloudClock=clock;
            shader.fragmentShader=shader.fragmentShader
                .replace('#include <common>','#include <common>\nuniform sampler2D coastSky; uniform vec3 coastSun; uniform float cloudClock;\n'+cloudOpeningGLSL)
                .replace('#include <lights_fragment_begin>',lights);
        };
        mat.needsUpdate=true;
    }
}

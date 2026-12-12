import * as T from 'three';
import {randomSource} from './strata-noise.js';

// 模块 B：动态天气「烟雨听澜」—— 跟随相机环绕的 GPU 实例化斜织银丝细雨幕（单 DrawCall，0 CPU 顶点更新）
export function createRainWeather(scene){
    const count=1150;
    const quad=new T.PlaneGeometry(1,1);
    const g=new T.InstancedBufferGeometry();
    g.index=quad.index;
    g.setAttribute('position',quad.attributes.position);
    g.setAttribute('uv',quad.attributes.uv);

    const rand=randomSource(44819);
    const seeds=new Float32Array(count*4);
    for(let i=0;i<count;i++){
        seeds[i*4]=rand();        // x 随机
        seeds[i*4+1]=rand();      // y 相位
        seeds[i*4+2]=rand();      // z 随机
        seeds[i*4+3]=.75+.5*rand();// 速度/长度差异
    }
    g.setAttribute('aDrop',new T.InstancedBufferAttribute(seeds,4));
    g.instanceCount=count;

    const uniforms={
        uTime:{value:0},
        uRain:{value:0},
        uDay:{value:1},
        uCenter:{value:new T.Vector3()}
    };

    const mat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,
        uniforms,
        vertexShader:`
            attribute vec4 aDrop;
            uniform float uTime,uRain;
            uniform vec3 uCenter;
            varying vec2 vUv;
            varying float vAlpha;
            void main(){
                vUv=uv;
                if(uRain<.005){gl_Position=vec4(3.,3.,3.,1.);vAlpha=0.;return;}
                // 在相机周围 56×34×56 空间内循环包裹雨丝，随东海海风微斜飘落
                vec3 span=vec3(56.,34.,56.);
                float speed=18.*aDrop.w;
                vec3 wind=vec3(-2.6,-speed,-1.8);
                vec3 raw=vec3(aDrop.x,aDrop.y,aDrop.z)*span+wind*uTime;
                vec3 rel=mod(raw-uCenter,span)-span*.5;
                vec3 world=uCenter+rel;
                // 避免穿入海面以下
                if(world.y<.18){vAlpha=0.;gl_Position=vec4(3.,3.,3.,1.);return;}
                float dist=length(rel);
                float nearFade=smoothstep(2.6,6.8,dist)*(1.-smoothstep(18.,29.,dist));
                vAlpha=nearFade*uRain*(.16+.20*aDrop.w);

                vec3 viewDir=normalize(cameraPosition-world);
                vec3 fallDir=normalize(wind);
                vec3 sideDir=normalize(cross(viewDir,fallDir));
                float len=.85+.65*aDrop.w;
                float thick=.011+.007*aDrop.w;
                vec3 p=world+sideDir*(position.x*thick)+fallDir*(position.y*len);
                gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
            }`,
        fragmentShader:`
            uniform float uDay;
            varying vec2 vUv;
            varying float vAlpha;
            void main(){
                if(vAlpha<.003)discard;
                float across=1.-abs(vUv.x*2.-1.);
                float along=sin(vUv.y*3.14159);
                float a=across*across*along*vAlpha;
                if(a<.004)discard;
                vec3 col=mix(vec3(.52,.68,.82),vec3(.88,.94,.95),uDay);
                gl_FragColor=vec4(col,a);
            }`
    });

    const mesh=new T.Mesh(g,mat);
    mesh.frustumCulled=false;mesh.renderOrder=8;mesh.visible=false;
    scene.add(mesh);

    let target=0,current=0;
    return {
        mesh,
        setTarget(on){target=on?1:0;},
        getIntensity:()=>current,
        setPreset(preset){
            uniforms.uDay.value=preset.id==='night'?.28:(preset.id==='dusk'?.72:1.0);
        },
        update(t,dt,camPos){
            current+=(target-current)*Math.min(1,dt*2.4);
            if(Math.abs(target-current)<.002)current=target;
            uniforms.uTime.value=t;
            uniforms.uRain.value=current;
            uniforms.uCenter.value.copy(camPos);
            mesh.visible=current>.005;
            return current;
        }
    };
}

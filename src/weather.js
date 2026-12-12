import * as T from 'three';
import {skySampling,bakeSky,sunVector,skyPresets} from './painted-sky.js';

import {formCloud,mistTexture} from './cloud-field.js';

const vertexShader = `
out vec3 cloudPosition;
out vec3 localEye;
void main(){
    cloudPosition=position;
    localEye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const fragmentShader = `
precision highp sampler3D;
uniform sampler3D field;
uniform vec3 extent;
uniform float extinction,drift;
uniform float samples;
uniform vec3 sunlight;
uniform vec3 ambLow, ambHigh, sunCol;
in vec3 cloudPosition;
in vec3 localEye;
out vec4 cloudColor;
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){
    vec3 ray=normalize(cloudPosition-localEye);
    vec3 safeRay=mix(vec3(.00001),ray,greaterThan(abs(ray),vec3(.00001)));
    vec3 a=(-.5-localEye)/safeRay, b=(.5-localEye)/safeRay;
    vec3 nearT=min(a,b),farT=max(a,b);
    float entry=max(0.,max(nearT.x,max(nearT.y,nearT.z)));
    float leave=min(farT.x,min(farT.y,farT.z));
    if(leave<=entry) discard;
    float dt=(leave-entry)/samples;
    float ds=length(ray*extent)*dt;
    // 屏幕空间交错梯度抖动，消除低步数下的体积切片条带
    float jitter=ign(gl_FragCoord.xy);
    vec3 p=localEye+ray*(entry+jitter*dt)+.5;
    vec3 stepVec=ray*dt;
    vec3 sum=vec3(0.);
    float transmit=1.;
    float forward=pow(max(dot(normalize(ray*extent),sunlight),0.),5.);
    vec3 sunStep=sunlight*3.6/extent;
    for(int i=0;i<44;i++){
        if(float(i)>=samples || transmit<.014) break;
        vec3 warp=vec3(sin(31.*p.y+3.*sin(11.*p.z)),sin(28.*p.z+2.*sin(14.*p.x)),sin(29.*p.x+2.*sin(15.*p.y)))*.009;
        vec3 point=p+warp;
        point.x+=.028*sin(13.*p.z+drift*.37)+.013*sin(p.y*29.-drift*.63);
        point.y+=.058*sin(10.*p.x-4.*p.z-drift*.31)+.028*cos(p.x*27.-drift*.52);
        point.z+=.021*sin(15.*p.y+drift*.36);
        // 立方体边界 12% 柔和羽化衰减，杜绝体积云盒与山体/视线边缘产生硬直线截断
        vec3 edgeD=min(p,1.-p);
        float boxFade=smoothstep(0.,.12,min(edgeD.x,min(edgeD.y,edgeD.z)));
        vec2 vol=texture(field,point).rg;
        vol.r*=boxFade;
        // 空体素早跳过：无云密度时跳过第二次 3D 纹理阴影采样和光照计算
        if(vol.r>.0025){
            float opacity=1.-exp(-vol.r*ds*extinction);
            float flank=texture(field,point+sunStep).r;
            float edgeLight=clamp(.60+1.3*(vol.r-flank),.24,1.);
            vec3 ambient=mix(ambLow,ambHigh,smoothstep(.23,.78,p.y));
            vec3 light=ambient+sunCol*vol.g*edgeLight*(.76+forward*.84);
            sum+=transmit*opacity*light;
            transmit*=1.-opacity;
        }
        p+=stepVec;
    }
    float coverage=1.-transmit;
    if(coverage<.004) discard;
    cloudColor=vec4(sum/coverage,coverage);
}`;

export function buildWeather(scene,sky,renderer){
    const fields=[42,57,86].map(seed=>formCloud(seed,sunVector)),cloudmap=mistTexture(),sunlight=sunVector.clone();
    sky.material.uniforms.sun.value.copy(sunlight);
    const panorama=bakeSky(renderer,skyPresets.day);
    sky.material.uniforms.panorama={value:panorama};
    sky.material.fragmentShader=`varying vec3 dir;
    ${skySampling}
    void main(){gl_FragColor=vec4(skyRadiance(dir),1.);}`;
    sky.material.needsUpdate=true;
    const banks=[
        // 近山交给地形风场。开阔外海的云团有不同纵深与厚度，给峰顶留出轮廓。
        [-181,56,-153,65,44,76],[-60,31,-233,104,49,75],[67,55,-246,83,55,86],
        [175,61,-119,92,53,79],[140,57,66,95,38,54],[42,68,169,155,57,83],
        [-73,57,155,109,29,65],[-147,46,65,96,38,58],
        [-133,33,-98,66,44,54],[130,41,-152,59,52,62],
        [-184,79,-86,88,45,60],[45,84,-234,75,48,65]
    ];
    const geometry=new T.BoxGeometry();
    const ambLow=new T.Vector3(...skyPresets.day.cloudAmbLow);
    const ambHigh=new T.Vector3(...skyPresets.day.cloudAmbHigh);
    const sunCol=new T.Vector3(...skyPresets.day.cloudSun);
    const clouds=banks.map(([x,y,z,w,h,d],i)=>{
        const extent=new T.Vector3(w,h,d);
        const material=new T.ShaderMaterial({
            glslVersion:T.GLSL3,vertexShader,fragmentShader,transparent:true,depthWrite:false,
            side:T.BackSide,uniforms:{field:{value:fields[i%3]},extent:{value:extent},
            drift:{value:0},extinction:{value:i<4?.042:i<8?.068:.037},samples:{value:36},sunlight:{value:sunlight},
            ambLow:{value:ambLow},ambHigh:{value:ambHigh},sunCol:{value:sunCol}}
        });
        const mesh=new T.Mesh(geometry,material);
        mesh.scale.copy(extent);mesh.position.set(x,y,z);scene.add(mesh);
        return {mesh,x};
    });
    const stepByTier=[18,28,36];
    return {
        cloudmap,panorama,
        setQuality(tier){
            const s=typeof tier==='number'?stepByTier[tier]??28:(tier?36:18);
            clouds.forEach(c=>c.mesh.material.uniforms.samples.value=s);
        },
        setPreset(preset,r){
            sunlight.copy(preset.sun);
            sky.material.uniforms.sun.value.copy(preset.sun);
            ambLow.set(...preset.cloudAmbLow);
            ambHigh.set(...preset.cloudAmbHigh);
            sunCol.set(...preset.cloudSun);
            bakeSky(r,preset,panorama._rt);
        },
        update(time){
            clouds.forEach(({mesh,x},i)=>{
                mesh.position.x=x+2.7*Math.sin(time*.046+i*2.32);
                mesh.position.y=banks[i][1]+1.95*Math.sin(time*.17+i*.83);
                mesh.scale.y=banks[i][4]*(1.+.15*Math.cos(time*.23+i*1.44));
                mesh.material.uniforms.drift.value=time+i*13.;
            });
        }
    };
}

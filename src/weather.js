import * as T from 'three';
import {skySampling,bakeSky,sunVector} from './painted-sky.js';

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
uniform float extinction;
uniform float samples;
uniform vec3 sunlight;
in vec3 cloudPosition;
in vec3 localEye;
out vec4 cloudColor;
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
    vec3 p=localEye+ray*(entry+.5*dt)+.5;
    vec3 stepVec=ray*dt;
    vec3 sum=vec3(0.);
    float transmit=1.;
    float forward=pow(max(dot(normalize(ray*extent),sunlight),0.),5.);
    for(int i=0;i<56;i++){
        if(float(i)>=samples || transmit<.014) break;
        vec3 warp=vec3(sin(31.*p.y+3.*sin(11.*p.z)),sin(28.*p.z+2.*sin(14.*p.x)),sin(29.*p.x+2.*sin(15.*p.y)))*.009;
        vec3 point=p+warp;
        vec2 vol=texture(field,point).rg;
        float opacity=1.-exp(-vol.r*ds*extinction);
        float flank=texture(field,point+sunlight*3.6/extent).r;
        float edgeLight=clamp(.60+1.3*(vol.r-flank),.24,1.);
        vec3 ambient=mix(vec3(.16,.22,.32),vec3(.45,.54,.66),smoothstep(.23,.78,p.y));
        vec3 light=ambient+vec3(1.87,1.46,1.02)*vol.g*edgeLight*(.76+forward*.84);
        sum+=transmit*opacity*light;
        transmit*=1.-opacity;
        p+=stepVec;
    }
    float coverage=1.-transmit;
    if(coverage<.004) discard;
    cloudColor=vec4(sum/coverage,coverage);
}`;

export function buildWeather(scene,sky,renderer){
    const fields=[42,57,86].map(seed=>formCloud(seed,sunVector)),cloudmap=mistTexture(),sunlight=sunVector;
    sky.material.uniforms.sun.value.copy(sunlight);
    const panorama=bakeSky(renderer);
    sky.material.uniforms.panorama={value:panorama};
    sky.material.fragmentShader=`varying vec3 dir;
    ${skySampling}
    void main(){gl_FragColor=vec4(skyRadiance(dir),1.);}`;
    sky.material.needsUpdate=true;
    const banks=[
        [-147,40,-119,89,20,61],[-52,25,-173,111,19,66],[57,41,-185,112,26,85],
        [132,52,-64,102,43,61],[140,57,66,95,38,54],[42,68,169,155,57,83],
        [-73,57,155,109,29,65],[-147,46,65,96,38,58],[-65,17,-65,63,17,32],
        [48,28,-60,50,18,31],
        [-171,73,-73,123,66,63],[55,76,-175,116,65,63]
    ];
    const geometry=new T.BoxGeometry();
    const clouds=banks.map(([x,y,z,w,h,d],i)=>{
        const extent=new T.Vector3(w,h,d);
        const material=new T.ShaderMaterial({
            glslVersion:T.GLSL3,vertexShader,fragmentShader,transparent:true,depthWrite:false,
            side:T.BackSide,uniforms:{field:{value:fields[i%3]},extent:{value:extent},
            extinction:{value:i<8?.082:.073},samples:{value:40},sunlight:{value:sunlight}}
        });
        const mesh=new T.Mesh(geometry,material);
        mesh.scale.copy(extent);mesh.position.set(x,y,z);scene.add(mesh);
        return {mesh,x};
    });
    return {cloudmap,panorama,setQuality(high){clouds.forEach(c=>c.mesh.material.uniforms.samples.value=high?40:22);},
        update(time){clouds.forEach(({mesh,x},i)=>mesh.position.x=x+2*Math.sin(time*.023+i));}};
}

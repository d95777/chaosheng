import * as T from 'three';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {cloudOpeningGLSL} from './painted-sky.js';
import {noise} from './strata-noise.js';

const vertexShader=`
    varying vec2 vUv;
    void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const depthTools=`
    varying vec2 vUv;
    uniform sampler2D tDepth;
    uniform mat4 projectionInverse;
    vec3 viewAt(vec2 uv){
        float z=texture2D(tDepth,uv).r;
        vec4 p=projectionInverse*vec4(uv*2.-1.,z*2.-1.,1.);
        return p.xyz/p.w;
    }
`;

function marineNoise(){
    const n=128,data=new Uint8Array(n*n*4);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
        const x=i/n,z=j/n;
        const val=.55*noise(x*4,z*4,3,4)+.29*noise(x*8,z*8,6,8)+.16*noise(x*16,z*16,2,16);
        const at=(j*n+i)*4;data[at]=Math.round(255*val);data[at+3]=255;
    }
    const t=new T.DataTexture(data,n,n);
    t.wrapS=t.wrapT=T.RepeatWrapping;t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true;
    return t;
}

export function contactPass(sceneTarget,camera,sun,profile){
    const mistTarget=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
    const skyMist=new ShaderPass({uniforms:{tDepth:{value:null},tShadow:{value:null},tField:{value:null},
        shadowMatrix:{value:new T.Matrix4()},projectionInverse:{value:new T.Matrix4()},
        cameraWorld:{value:new T.Matrix4()},lightDir:{value:new T.Vector3()},
        time:{value:0},steps:{value:24}},vertexShader,fragmentShader:`
        #include <packing>
        ${depthTools}
        ${cloudOpeningGLSL}
        uniform sampler2D tShadow,tField;
        uniform mat4 shadowMatrix,cameraWorld;
        uniform vec3 lightDir;
        uniform float time,steps;
        void main(){
            vec3 eye=cameraWorld[3].xyz,end=viewAt(vUv);
            vec3 dir=normalize(mat3(cameraWorld)*end);
            float distance=min(length(end),285.);
            // 只在海面至山腰的空气层内积分。高处天空不会铺上同一层灰。
            float nearDist=0.,farDist=distance;
            if(abs(dir.y)>.0001){
                vec2 plane=(vec2(-2.,36.)-eye.y)/dir.y;
                nearDist=max(0.,min(plane.x,plane.y));
                farDist=min(distance,max(plane.x,plane.y));
            }else if(eye.y< -2.||eye.y>36.){farDist=0.;}
            if(nearDist>=farDist){gl_FragColor=vec4(0.,0.,0.,1.);return;}
            float ds=(farDist-nearDist)/steps;
            float toward=max(0.,dot(dir,lightDir)),transmit=1.;
            vec3 scatter=vec3(0.);
            for(int i=0;i<24;i++){
                if(float(i)>=steps)break;
                vec3 p=eye+dir*(nearDist+(float(i)+.5)*ds);
                vec2 uv=p.xz*.0048+vec2(-.00064,.00031)*time;
                float weather=texture2D(tField,uv).r;
                float ripple=texture2D(tField,uv*2.8+vec2(.19,.47)).r;
                float sea=exp(-max(0.,p.y-1.)*.245);
                float shelf=10.+(weather-.5)*8.+.05*p.x-.036*p.z;
                float layer=exp(-.055*pow(p.y-shelf,2.));
                float banks=smoothstep(.26,.72,weather+.20*(ripple-.5));
                float local=1.-smoothstep(85.,205.,length((p.xz-vec2(-6.,4.))*vec2(.86,1.)));
                vec2 cut=(p.xz-vec2(-45.,4.))/vec2(33.,27.);
                vec2 bay=(p.xz-vec2(51.,-15.))/vec2(40.,23.);
                float inlets=max(exp(-dot(cut,cut)),exp(-dot(bay,bay)));
                float back=1.-smoothstep(-42.,10.,p.z);
                float pockets=clamp(.045+.93*inlets+.56*back,0.,1.);
                float density=local*(sea*(.003+.016*banks)*(.32+.68*pockets)+layer*.020*banks*pockets);
                float absorb=1.-exp(-ds*density);
                vec4 sh=shadowMatrix*vec4(p,1.);
                vec3 q=sh.xyz/sh.w;
                float lit=1.;
                if(all(greaterThan(q,vec3(0.)))&&all(lessThan(q,vec3(1.)))){
                    lit=smoothstep(-.003,.003,unpackRGBAToDepth(texture2D(tShadow,q.xy))-q.z);
                }
                float opening=cloudOpening(p,lightDir,time);
                vec3 source=vec3(.105,.21,.32)+vec3(1.34,.85,.37)*lit*mix(.18,1.12,opening)*(.52+1.4*pow(toward,5.));
                scatter+=transmit*absorb*source;
                transmit*=1.-absorb;
            }
            gl_FragColor=vec4(scatter,transmit);
        }`},'unused');
    skyMist.uniforms.tField.value=marineNoise();
    const composite=new ShaderPass({uniforms:{tScene:{value:null},tDepth:{value:null},tMist:{value:null},
        mistSize:{value:new T.Vector2()},projectionInverse:{value:new T.Matrix4()},
        radiusUV:{value:new T.Vector2()},taps:{value:12}},vertexShader,fragmentShader:`
        ${depthTools}
        uniform sampler2D tScene,tMist;
        uniform vec2 mistSize,radiusUV;
        uniform float taps;
        void main(){
            vec3 base=texture2D(tScene,vUv).rgb,p=viewAt(vUv);
            vec3 crossN=cross(dFdx(p),dFdy(p));
            vec3 n=crossN*inversesqrt(max(dot(crossN,crossN),1.e-14));
            float occ=0.;
            if(-p.z<225.){
                vec2 r=min(vec2(.075),radiusUV/max(1.,-p.z));
                for(int i=0;i<12;i++){
                    if(float(i)>=taps)break;
                    float a=float(i)*2.39996323,h=sqrt((float(i)+.5)/taps);
                    vec3 delta=viewAt(clamp(vUv+r*h*vec2(cos(a),sin(a)),vec2(.0001),vec2(.9999)))-p;
                    float d=length(delta);
                    occ+=max(dot(n,delta/max(d,.001))-.13,0.)*(1.-smoothstep(.25,1.85,d));
                }
            }
            base*=1.-.42*clamp(2.15*occ/taps,0.,.65);
            // 用全分辨率深度引导雾的四邻域上采样，檐口与山脊两侧单独取色。
            vec2 grid=vUv*mistSize-.5,k=floor(grid),f=fract(grid);
            vec4 fog=vec4(0.);float total=0.;
            for(int i=0;i<4;i++){
                vec2 corner=vec2(float(i-2*(i/2)),float(i/2));
                vec2 tap=clamp((k+corner+.5)/mistSize,vec2(0.),vec2(1.));
                vec2 b=mix(1.-f,f,corner);
                float z=viewAt(tap).z;
                float w=b.x*b.y/(1.+abs(z-p.z)*2.1/max(1.,-p.z*.033));
                fog+=texture2D(tMist,tap)*w;total+=w;
            }
            fog/=max(total,1.e-7);
            // 在线性光空间轻分冷暖；接近白色的泡沫与云边逐步回到中性。
            float luminance=dot(base,vec3(.2126,.7152,.0722));
            float shade=1.-smoothstep(.035,.30,luminance);
            float mids=smoothstep(.10,.43,luminance)*(1.-smoothstep(.94,2.0,luminance));
            base*=mix(vec3(1.),vec3(.94,.988,1.072),shade);
            base*=mix(vec3(1.),vec3(1.024,1.002,.986),mids);
            // 在海雾合成前按亮度调整中间调。三通道共享增益，保留暗部趾段和高光肩部。
            float surfaceY=dot(base,vec3(.2126,.7152,.0722));
            float lowMid=smoothstep(.022,.065,surfaceY)*(1.-smoothstep(.078,.15,surfaceY));
            float highMid=smoothstep(.15,.245,surfaceY)*(1.-smoothstep(.29,.64,surfaceY));
            base*=exp2(.29*highMid-.34*lowMid);
            // 海雾合成前拉开近中景的表面色相，保护低照度、白沫和湿石亮部。
            float peak=max(base.r,max(base.g,base.b));
            float floorChannel=min(base.r,min(base.g,base.b));
            float chroma=(peak-floorChannel)/max(peak,.0001);
            float rangeMask=smoothstep(.025,.11,surfaceY)*(1.-smoothstep(.8,2.2,surfaceY));
            float colorWeight=smoothstep(.04,.24,chroma)*(1.-smoothstep(.68,.98,chroma));
            float distanceWeight=1.-smoothstep(155.,310.,-p.z);
            float strength=.46*rangeMask*colorWeight*distanceWeight;
            float luma=dot(base,vec3(.2126,.7152,.0722));
            strength=min(strength,.92*floorChannel/max(.0001,luma-floorChannel));
            base+=(base-vec3(luma))*strength;
            base=base*fog.a+fog.rgb;
            gl_FragColor=vec4(max(base,vec3(0.)),1.);
        }`},'unused');
    composite.uniforms.tMist.value=mistTarget.texture;
    const render=composite.render.bind(composite);
    composite.render=(renderer,write,read,...args)=>{
        const u=skyMist.uniforms;
        u.cameraWorld.value.copy(camera.matrixWorld);
        u.lightDir.value.copy(sun.position).sub(sun.target.position).normalize();
        u.shadowMatrix.value.copy(sun.shadow.matrix);u.tShadow.value=sun.shadow.map.texture;
        for(const pass of [skyMist,composite]){
            pass.uniforms.tDepth.value=sceneTarget.depthTexture;
            pass.uniforms.projectionInverse.value.copy(camera.projectionMatrixInverse);
        }
        const proj=camera.projectionMatrix.elements;
        composite.uniforms.radiusUV.value.set(.63*proj[0],.63*proj[5]);
        composite.uniforms.tScene.value=sceneTarget.texture;
        profile?.begin('mist');skyMist.render(renderer,mistTarget,read);profile?.end('mist');
        render(renderer,write,read,...args);
    };
    composite.setMistQuality=(w,h,high)=>{
        const scale=high?.5:1/3;
        const x=Math.max(1,Math.round(w*scale)),y=Math.max(1,Math.round(h*scale));
        mistTarget.setSize(x,y);composite.uniforms.mistSize.value.set(x,y);
        skyMist.uniforms.steps.value=high?24:14;composite.uniforms.taps.value=high?12:7;
    };
    composite.clock=skyMist.uniforms.time;
    return composite;
}

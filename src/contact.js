import * as T from 'three';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {cloudOpeningGLSL} from './cloud-window.js';
import {seaBreeze} from './valley-fluid.js';
import {ridgeWind,vortexField,orographicGLSL} from './orographic-mist.js';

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

export function contactPass(sceneTarget,camera,sun,profile,scene,rock,aperture){
    const mistTarget=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
    const terrain=ridgeWind(scene,rock),eddy=vortexField();
    const wind=seaBreeze(terrain.userData.surface,eddy);
    delete terrain.userData.surface;
    const skyMist=new ShaderPass({uniforms:{tDepth:{value:null},coastAperture:{value:aperture.texture},tShadow:{value:null},tRidge:{value:terrain},tEddy:{value:eddy},air0:{value:null},air1:{value:null},mixAir:{value:0},
        shadowMatrix:{value:new T.Matrix4()},projectionInverse:{value:new T.Matrix4()},
        cameraWorld:{value:new T.Matrix4()},lightDir:{value:new T.Vector3()},
        mistAmbient:{value:new T.Vector3(.105,.21,.32)},mistSun:{value:new T.Vector3(1.34,.85,.37)},
        time:{value:0},steps:{value:22},rainMist:{value:0}},vertexShader,fragmentShader:`
        #include <packing>
        ${depthTools}
        ${cloudOpeningGLSL}
        uniform sampler2D tShadow;
        uniform mat4 shadowMatrix,cameraWorld;
        uniform vec3 lightDir,mistAmbient,mistSun;
        uniform float time,steps,rainMist;
        ${orographicGLSL}
        float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
        void main(){
            vec3 eye=cameraWorld[3].xyz,end=viewAt(vUv);
            vec3 dir=normalize(mat3(cameraWorld)*end);
            float distance=min(length(end),350.);
            // 只在海面至山腰的空气层内积分。高处天空不会铺上同一层灰。
            float nearDist=0.,farDist=distance;
            if(abs(dir.y)>.0001){
                vec2 plane=(vec2(-2.,89.)-eye.y)/dir.y;
                nearDist=max(0.,min(plane.x,plane.y));
                farDist=min(distance,max(plane.x,plane.y));
            }else if(eye.y< -2.||eye.y>89.){farDist=0.;}
            if(dir.z<-.001&&eye.z>54.&&min(eye.y,eye.y+dir.y*(54.-eye.z)/dir.z)>14.)
                nearDist=max(nearDist,(54.-eye.z)/dir.z);
            if(nearDist>=farDist){gl_FragColor=vec4(0.,0.,0.,1.);return;}
            float ds=(farDist-nearDist)/steps;
            float jitter=ign(gl_FragCoord.xy);
            float toward=max(0.,dot(dir,lightDir)),transmit=1.;
            // 增强云隙前向米氏散射，凸显斜穿东峰云口的丁达尔体积光束
            float phase=.50+1.75*pow(toward,5.2)+.65*pow(toward,16.);
            vec3 scatter=vec3(0.);
            for(int i=0;i<44;i++){
                if(float(i)>=steps||transmit<.02)break;
                vec3 p=eye+dir*(nearDist+(float(i)+jitter)*ds);
                float rim,shade;
                float fogDensity=mistAt(p,rim,shade)*(1.+.42*rainMist);
                // 稀薄空气与凝结水滴分开积分。晴空也能看见光柱，雾团维持自己的暗部与透射率。
                float height=smoothstep(-1.,9.,p.y)*(1.-smoothstep(57.,88.,p.y));
                float range=1.-smoothstep(38.,110.,length(p.xz*vec2(.87,1.)));
                float air=height*range*.00092;
                float density=fogDensity+air;
                // 低密度空白空气层跳过阴影图投影采样
                if(density<.00012)continue;
                float absorb=1.-exp(-ds*density);
                vec4 sh=shadowMatrix*vec4(p,1.);
                vec3 q=sh.xyz/sh.w;
                float lit=1.;
                if(all(greaterThan(q,vec3(0.)))&&all(lessThan(q,vec3(1.)))){
                    float cover=smoothstep(-.003,.002,unpackRGBAToDepth(texture2D(tShadow,q.xy))-q.z);
                    vec3 e=min(q,1.-q);
                    lit=mix(1.,cover,smoothstep(0.,.055,min(e.x,min(e.y,e.z))));
                }
                vec2 windowAtP=windowLight(p,lightDir);
                float opening=windowAtP.x;
                float shaft=lit*windowAtP.y*(1.-.68*rainMist);
                vec3 source=mistAmbient*.97+mistSun*lit*(.10+1.52*opening+.42*shaft)*phase;
                source=source*shade+mistSun*(.035+.15*rim)*(.36+.64*lit);
                source+=mistAmbient*rim*.35;
                vec3 aerosol=mistAmbient*.16+mistSun*shaft*(4.9+3.4*toward*toward);
                source=mix(source,aerosol,air/density);
                scatter+=transmit*absorb*source;
                transmit*=1.-absorb;
            }
            gl_FragColor=vec4(scatter,transmit);
        }`},'unused');

    const composite=new ShaderPass({uniforms:{tScene:{value:null},tDepth:{value:null},tMist:{value:null},
        mistSize:{value:new T.Vector2()},projectionInverse:{value:new T.Matrix4()},
        projectionMatrixCam:{value:new T.Matrix4()},
        viewLightDir:{value:new T.Vector3()},
        worldAxes:{value:new T.Matrix3()},nightAmount:{value:0},
        sunScreen:{value:new T.Vector3(-2,-2,0)},
        sunColor:{value:new T.Vector3(1.,.82,.58)},
        shockParams:{value:new T.Vector4(.5,.5,0,0)},
        shockTint:{value:new T.Color(.55,.95,.92)},
        radiusUV:{value:new T.Vector2()},texelSize:{value:new T.Vector2()},
        focusDist:{value:95},dofStrength:{value:0},inkStyle:{value:0},time:{value:0},taps:{value:10}},vertexShader,fragmentShader:`
        ${depthTools}
        uniform sampler2D tScene,tMist;
        uniform mat4 projectionMatrixCam;
        uniform mat3 worldAxes;
        uniform float nightAmount;
        uniform vec3 viewLightDir,sunScreen,sunColor,shockTint;
        uniform vec4 shockParams;
        uniform vec2 mistSize,radiusUV,texelSize;
        uniform float taps,focusDist,dofStrength,inkStyle,time;
        float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
        float paperHash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
        float paperNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(paperHash(i),paperHash(i+vec2(1,0)),f.x),mix(paperHash(i+vec2(0,1)),paperHash(i+1.),f.x),f.y);}
        vec2 projectToUV(vec3 vp){
            vec4 clip=projectionMatrixCam*vec4(vp,1.);
            return clip.xy/max(.0001,clip.w)*.5+.5;
        }
        void main(){
            // 0. 3A 屏幕空间灵气冲击波折射扭曲与微色散（结元婴突破/灵珠初凝时真实震荡全屏空间）
            vec2 sampleUv=vUv;
            vec3 shockAdd=vec3(0.);
            float shockSplit=0.;
            if(shockParams.w>.0005){
                float asp=texelSize.y/max(1e-5,texelSize.x);
                vec2 sDelta=(vUv-shockParams.xy)*vec2(asp,1.);
                float sDist=length(sDelta);
                float diff=sDist-shockParams.z;
                float band=exp(-196.*diff*diff);
                if(band>.005){
                    vec2 dir2=sDelta/max(1e-4,sDist);
                    float wave=sin(diff*36.)*band*shockParams.w;
                    sampleUv=clamp(vUv-dir2*vec2(1./asp,1.)*wave,vec2(.001),vec2(.999));
                    shockSplit=band*shockParams.w*.55;
                    shockAdd=shockTint*band*shockParams.w*6.5;
                }
            }
            vec3 base=texture2D(tScene,sampleUv).rgb;
            if(shockSplit>.0008){
                base.r=texture2D(tScene,clamp(sampleUv+vec2(shockSplit,0.),vec2(.001),vec2(.999))).r;
                base.b=texture2D(tScene,clamp(sampleUv-vec2(shockSplit,0.),vec2(.001),vec2(.999))).b;
            }
            base+=shockAdd;
            vec3 p=viewAt(vUv);
            float viewDist=-p.z;
            // 1. 3A 电影级微对比清晰度增强（Unsharp Micro-Contrast）：让岩壁、瓦片与石砌锐利扎实
            if(viewDist<260.){
                vec3 nb=(texture2D(tScene,clamp(vUv+vec2(texelSize.x,0.),vec2(.001),vec2(.999))).rgb
                        +texture2D(tScene,clamp(vUv-vec2(texelSize.x,0.),vec2(.001),vec2(.999))).rgb
                        +texture2D(tScene,clamp(vUv+vec2(0.,texelSize.y),vec2(.001),vec2(.999))).rgb
                        +texture2D(tScene,clamp(vUv-vec2(0.,texelSize.y),vec2(.001),vec2(.999))).rgb)*.25;
                vec3 detail=base-nb;
                float dLuma=abs(dot(detail,vec3(.2126,.7152,.0722)));
                // 抑制极强高光噪点，只增强真实物理表面微肌理
                float sharpMask=(1.-smoothstep(120.,260.,viewDist))*(1.-smoothstep(.25,.85,dLuma));
                base+=clamp(detail,vec3(-.14),vec3(.14))*(.34*sharpMask);
            }
            // 特写机位极克制的深度柔焦景深：仅轻柔化焦外背景，100% 保护主体锐度
            if(dofStrength>.005){
                float coc=smoothstep(focusDist*.42,focusDist*2.6,abs(viewDist-focusDist))*dofStrength;
                coc*=smoothstep(focusDist*.85,focusDist*1.35,viewDist);
                if(coc>.04){
                    float r=min(2.6,coc*2.6);
                    float ang=ign(gl_FragCoord.xy)*6.2831853;
                    vec3 acc=base;float wsum=1.;
                    for(int i=0;i<4;i++){
                        float a=ang+float(i)*1.5707963;
                        vec2 tapUv=clamp(vUv+vec2(cos(a),sin(a))*texelSize*r,vec2(.001),vec2(.999));
                        float tapDist=-viewAt(tapUv).z;
                        float w=smoothstep(focusDist*.75,focusDist*1.2,tapDist);
                        acc+=texture2D(tScene,tapUv).rgb*w;
                        wsum+=w;
                    }
                    base=mix(base,acc/wsum,min(.68,coc));
                }
            }
            // 深度断层处用同侧差分，避免屋檐轮廓向远山借到错误法线。
            if(viewDist<245.){
                vec2 ex=vec2(texelSize.x,0.),ey=vec2(0.,texelSize.y);
                vec3 l=p-viewAt(vUv-ex),r=viewAt(vUv+ex)-p;
                vec3 b=p-viewAt(vUv-ey),t=viewAt(vUv+ey)-p;
                vec3 N=cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t);
                vec3 n=N*inversesqrt(max(dot(N,N),1.e-18));
                float noiseJ=ign(gl_FragCoord.xy);
                float pixel=max(.001,viewDist*texelSize.y*2./projectionMatrixCam[1][1]);
                float fade=1.-smoothstep(173.,245.,viewDist);
                float occ=0.;
                vec3 bounce=vec3(0.);
                float slices=taps>9.?6.:(taps>7.?4.:3.);
                // 成对扫描切面，保存局部地平线仰角；被近檐挡住的远处样本不参与反弹。
                for(int i=0;i<6;i++){
                    if(float(i)>=slices)break;
                    float ang=3.14159265*(float(i)+.36*noiseJ)/slices;
                    vec2 ray=vec2(cos(ang),sin(ang))*texelSize;
                    for(int j=0;j<2;j++){
                        float horizon=0.;
                        for(int k=0;k<3;k++){
                            float s=(k==0?1.3:(k==1?3.4:7.8));
                            float px=s*clamp(.145/pixel,1.,3.8)*(.94+.12*noiseJ);
                            vec2 uv=vUv+ray*(j==0?px:-px);
                            if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))break;
                            vec3 d=viewAt(uv)-p;
                            float len=max(.001,length(d));
                            float angle=max(0.,dot(n,d)/len-.10);
                            float solid=angle*(1.-smoothstep(.42,4.2,len));
                            float delta=max(0.,solid-horizon);
                            horizon=max(horizon,solid);
                            // 局部一次漫反射。限制窗灯峰值，防止小亮点在远景产生闪烁。
                            if(delta>.005){
                                vec3 incident=texture2D(tScene,uv).rgb;
                                incident/=1.+.48*max(incident.r,max(incident.g,incident.b));
                                bounce+=incident*delta;
                            }
                        }
                        occ+=horizon;
                    }
                }
                occ*=.5/slices;
                bounce*=.5/slices;
                float lum=dot(base,vec3(.2126,.7152,.0722));
                float diffuse=1.-smoothstep(.54,1.75,lum);
                float ao=min(.59,occ*1.46)*fade;
                float nl=dot(n,viewLightDir);
                float penumbra=0.;
                if(nl>.08){
                    // 分辨率相关的偏置与厚度：全景能落到柱脚，走进廊下也不悬空。
                    float stride=clamp(pixel*1.31,.038,.42);
                    vec3 origin=p+n*(.014+.34*pixel);
                    for(int s=0;s<10;s++){
                        if(float(s)>=taps)break;
                        float dist=stride*(float(s)+.78+noiseJ*.21);
                        vec3 pos=origin+viewLightDir*dist;
                        if(pos.z>=-.01)break;
                        vec2 uv=projectToUV(pos);
                        if(any(lessThan(uv,vec2(.001)))||any(greaterThan(uv,vec2(.999))))break;
                        float diff=viewAt(uv).z-pos.z;
                        float thick=.12+2.25*pixel+.21*dist;
                        float hit=smoothstep(.006,.015+.21*pixel,diff)*(1.-smoothstep(.54*thick,thick,diff));
                        penumbra=max(penumbra,hit*(1.-float(s)/taps));
                    }
                }
                float shadow=penumbra*fade*smoothstep(.08,.38,nl);
                base*=1.-vec3(.51,.46,.39)*shadow*diffuse;
                base*=1.-vec3(.76,.70,.62)*ao*diffuse;
                vec3 worldNormal=worldAxes*n;
                // 视野外的海天回光以半球近似补齐；檐下仅接收未被地平线遮蔽的部分。
                float facingSea=max(0.,dot(worldNormal,vec3(.12,-.61,.78)));
                vec3 coastal=mix(vec3(.018,.060,.077),vec3(.011,.038,.075),nightAmount);
                vec3 tint=clamp((base+.014)/(lum+.028),.35,1.55);
                vec3 transfer=bounce*mix(.43,1.25,nightAmount);
                transfer+=coastal*facingSea*(1.-ao)*(.44+.56*(1.-max(0.,nl)));
                base+=transfer*mix(vec3(1.),tint,.57)*fade*diffuse*smoothstep(.001,.039,lum);
            }

            // 用全分辨率深度引导雾的四邻域上采样，檐口与山脊两侧单独取色。
            vec2 grid=vUv*mistSize-.5,k=floor(grid),f=fract(grid);
            vec4 fog=vec4(0.);float total=0.;
            for(int i=0;i<4;i++){
                vec2 corner=vec2(float(i-2*(i/2)),float(i/2));
                vec2 tap=clamp((k+corner+.5)/mistSize,vec2(0.),vec2(1.));
                vec2 b=mix(1.-f,f,corner);
                float z=viewAt(tap).z;
                float w=b.x*b.y/(1.+abs(z-p.z)*2.1/max(1.,viewDist*.033));
                fog+=texture2D(tMist,tap)*w;total+=w;
            }
            fog/=max(total,1.e-7);

            // 4. 3A 电影级青绿冷暖分色与 AgX 风格高光滚降（压实暗部厚重感，高光丝滑不发干）
            float luminance=dot(base,vec3(.2126,.7152,.0722));
            float shade=1.-smoothstep(.025,.30,luminance);
            float mids=smoothstep(.08,.44,luminance)*(1.-smoothstep(.92,2.0,luminance));
            float highs=smoothstep(.48,1.55,luminance)*(1.-smoothstep(2.4,4.5,luminance));
            base*=mix(vec3(1.),vec3(.88,.97,1.10),shade);
            base*=mix(vec3(1.),vec3(1.018,1.006,.984),mids);
            base*=mix(vec3(1.),vec3(1.055,1.015,.948),highs*.60);
            // 中间调电影 S 曲线微压暗部、提亮受光面雕塑感
            float surfaceY=dot(base,vec3(.2126,.7152,.0722));
            float lowMid=smoothstep(.018,.062,surfaceY)*(1.-smoothstep(.076,.155,surfaceY));
            float highMid=smoothstep(.15,.25,surfaceY)*(1.-smoothstep(.31,.72,surfaceY));
            base*=exp2(.34*highMid-.42*lowMid);
            // 保护高光区色相自然滚降（类似 AgX 去饱和，防止云边与金瓦干曝）
            float hiRoll=smoothstep(1.25,3.2,surfaceY);
            base=mix(base,vec3(dot(base,vec3(.2126,.7152,.0722))),hiRoll*.26);

            // 海雾合成前拉开近中景的表面色相，收敛荧光绿、保护低照度与白沫。
            float peak=max(base.r,max(base.g,base.b));
            float floorChannel=min(base.r,min(base.g,base.b));
            float chroma=(peak-floorChannel)/max(peak,.0001);
            float rangeMask=smoothstep(.025,.11,surfaceY)*(1.-smoothstep(.8,2.2,surfaceY));
            float colorWeight=smoothstep(.04,.24,chroma)*(1.-smoothstep(.68,.98,chroma));
            float distanceWeight=1.-smoothstep(155.,310.,viewDist);
            float strength=.42*rangeMask*colorWeight*distanceWeight;
            float luma=dot(base,vec3(.2126,.7152,.0722));
            strength=min(strength,.92*floorChannel/max(.0001,luma-floorChannel));
            base+=(base-vec3(luma))*strength;
            base=base*fog.a+fog.rgb;
            base=max(vec3(0.),mix(vec3(dot(base,vec3(.2126,.7152,.0722))),base,1.085));

            // 5. 3A 电影变形宽银幕太阳光晕（Anamorphic Lens Flare）：仅当太阳在视野前向且未被近山遮挡时柔美浮现
            if(sunScreen.z>.02&&sunScreen.x>-.35&&sunScreen.x<1.35&&sunScreen.y>-.35&&sunScreen.y<1.35){
                vec2 sUv=clamp(sunScreen.xy,vec2(.01),vec2(.99));
                float sunVis=smoothstep(420.,1100.,-viewAt(sUv).z)*sunScreen.z;
                if(sunVis>.01){
                    vec2 delta=vUv-sunScreen.xy;
                    float aspect=texelSize.y/max(1e-5,texelSize.x);
                    // 柔和太阳光环 + 电影横向变形拉丝光晕
                    float halo=exp(-length(vec2(delta.x*aspect,delta.y))*3.8)*.20;
                    float streak=exp(-abs(delta.y)*36.)*exp(-abs(delta.x)*2.4)*.14;
                    float ghost=exp(-length(vec2((vUv.x-(1.-sunScreen.x))*aspect,vUv.y-(1.-sunScreen.y)))*9.5)*.05;
                    base+=sunColor*(halo+streak+ghost)*sunVis;
                }
            }

            // 可选「宋画水墨」青绿绢本画风（通过顶部风格按钮切换）
            if(inkStyle>.01){
                float zL=-viewAt(clamp(vUv-vec2(texelSize.x,0.),vec2(.001),vec2(.999))).z;
                float zR=-viewAt(clamp(vUv+vec2(texelSize.x,0.),vec2(.001),vec2(.999))).z;
                float zU=-viewAt(clamp(vUv-vec2(0.,texelSize.y),vec2(.001),vec2(.999))).z;
                float zD=-viewAt(clamp(vUv+vec2(0.,texelSize.y),vec2(.001),vec2(.999))).z;
                float zGrad=(abs(zR-zL)+abs(zD-zU))/max(2.5,viewDist*.075);
                float inkEdge=smoothstep(.45,1.65,zGrad)*(1.-smoothstep(180.,420.,viewDist))*smoothstep(.04,.45,dot(base,vec3(.2126,.7152,.0722)));
                float yInk=dot(base,vec3(.2126,.7152,.0722));
                vec3 mineral=mix(vec3(yInk),base,.74);
                vec3 celadon=mineral*vec3(.96,1.02,.95);
                vec3 ochreTint=mix(vec3(.13,.22,.24),vec3(1.06,.98,.84),smoothstep(.05,.62,yInk));
                vec3 painted=mix(celadon,celadon*ochreTint,.42);
                float wash=smoothstep(130.,380.,viewDist)*.22;
                vec3 silkPaper=vec3(.91,.88,.79);
                painted=mix(painted,silkPaper*max(.28,min(1.05,yInk*1.35+.24)),wash);
                float weave=.965+.035*paperNoise(gl_FragCoord.xy*.42)+.02*paperNoise(gl_FragCoord.xy*vec2(.08,.95));
                painted*=weave;
                painted=mix(painted,vec3(.07,.11,.13),inkEdge*.44);
                base=mix(base,painted,inkStyle);
            }

            // 6. 极克制的电影镜头渐晕 + 有机 35mm 胶片微颗粒（消除塑料数码感）
            vec2 vig=vUv*2.-1.;
            float vigR2=dot(vig*vec2(.88,1.),vig*vec2(.88,1.));
            float vignette=1.-.115*smoothstep(.38,1.36,vigR2);
            base*=vignette;
            float grain=(ign(gl_FragCoord.xy+fract(time*17.3)*120.)-.5)*.014;
            base+=vec3(grain)*smoothstep(.01,.28,dot(base,vec3(.2126,.7152,.0722)));
            gl_FragColor=vec4(max(base,vec3(0.)),1.);
        }`},'unused');
    composite.uniforms.tMist.value=mistTarget.texture;
    const render=composite.render.bind(composite);
    const tmpSunWorld=new T.Vector3(),tmpSunProj=new T.Vector3(),tmpSunView=new T.Vector3();
    const shockWorld=new T.Vector3(),shockProj=new T.Vector3();
    let shockActive=false,shockAge=0,shockDur=1.35,shockPower=.024;
    composite.triggerShockwave=(worldPos,strength=.024,duration=1.35,colorHex='#7cf6ea')=>{
        shockWorld.copy(worldPos);
        shockPower=strength*.38;shockDur=duration;shockAge=0;shockActive=true;
        composite.uniforms.shockTint.value.set(colorHex);
    };
    composite.updateShockwave=(dt)=>{
        if(!shockActive){composite.uniforms.shockParams.value.w=0;return;}
        shockAge+=dt;
        const u=shockAge/shockDur;
        if(u>=1){shockActive=false;composite.uniforms.shockParams.value.w=0;return;}
        shockProj.copy(shockWorld).project(camera);
        if(shockProj.z>1){composite.uniforms.shockParams.value.w=0;return;}
        const ease=1-Math.pow(1-u,2.2);
        const fade=(1-u)*(1-u);
        composite.uniforms.shockParams.value.set(shockProj.x*.5+.5,shockProj.y*.5+.5,ease*1.45,shockPower*fade);
    };
    composite.render=(renderer,write,read,...args)=>{
        const u=skyMist.uniforms;
        wind.advance(renderer,u.time.value,u);
        u.cameraWorld.value.copy(camera.matrixWorld);
        u.lightDir.value.copy(sun.position).sub(sun.target.position).normalize();
        u.shadowMatrix.value.copy(sun.shadow.matrix);u.tShadow.value=sun.shadow.map.texture;
        for(const pass of [skyMist,composite]){
            pass.uniforms.tDepth.value=sceneTarget.depthTexture;
            pass.uniforms.projectionInverse.value.copy(camera.projectionMatrixInverse);
        }
        const proj=camera.projectionMatrix.elements;
        composite.uniforms.projectionMatrixCam.value.copy(camera.projectionMatrix);
        composite.uniforms.radiusUV.value.set(.63*proj[0],.63*proj[5]);
        composite.uniforms.tScene.value=sceneTarget.texture;
        composite.uniforms.time.value=u.time.value;
        // 太阳视图空间方向与屏幕投影，供屏幕空间接触阴影与电影镜头光晕使用
        tmpSunView.copy(u.lightDir.value).transformDirection(camera.matrixWorldInverse).normalize();
        composite.uniforms.worldAxes.value.setFromMatrix4(camera.matrixWorld);
        composite.uniforms.viewLightDir.value.copy(tmpSunView);
        tmpSunWorld.copy(camera.position).addScaledVector(u.lightDir.value,1500);
        tmpSunProj.copy(tmpSunWorld).project(camera);
        const facing=Math.max(0,Math.min(1,-tmpSunView.z*1.6));
        composite.uniforms.sunScreen.value.set(tmpSunProj.x*.5+.5,tmpSunProj.y*.5+.5,tmpSunProj.z<1?facing:0);
        composite.uniforms.sunColor.value.set(sun.color.r,sun.color.g,sun.color.b);
        profile?.begin('mist');skyMist.render(renderer,mistTarget,read);profile?.end('mist');
        render(renderer,write,read,...args);
    };
    composite.setMistQuality=(w,h,tier)=>{
        const t=typeof tier==='number'?tier:(tier?2:0);
        const scale=t===2?.5:(t===1?.4:1/3);
        const x=Math.max(1,Math.round(w*scale)),y=Math.max(1,Math.round(h*scale));
        mistTarget.setSize(x,y);composite.uniforms.mistSize.value.set(x,y);
        composite.uniforms.texelSize.value.set(1/Math.max(1,w),1/Math.max(1,h));
        skyMist.uniforms.steps.value=t===2?44:(t===1?28:16);
        composite.uniforms.taps.value=t===2?10:(t===1?8:6);
    };
    composite.setFocus=(dist,strength)=>{
        composite.uniforms.focusDist.value=dist;
        composite.uniforms.dofStrength.value=strength;
    };
    composite.setRain=(v)=>{
        skyMist.uniforms.rainMist.value=v;
    };
    composite.setInkStyle=(v)=>{
        composite.uniforms.inkStyle.value=v;
    };
    composite.setPreset=(preset)=>{
        composite.uniforms.nightAmount.value=preset.nightMix;
        skyMist.uniforms.mistAmbient.value.set(...preset.mistAmbient);
        skyMist.uniforms.mistSun.value.set(...preset.mistSun);
    };
    composite.clock=skyMist.uniforms.time;
    composite.checkFluid=wind.audit;
    const release=composite.dispose.bind(composite);
    composite.dispose=()=>{wind.dispose();aperture.dispose();mistTarget.dispose();skyMist.dispose();terrain.dispose();eddy.dispose();release();};
    return composite;
}

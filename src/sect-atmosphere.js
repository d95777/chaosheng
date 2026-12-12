import * as T from 'three';
import {sunVector} from './painted-sky.js';
import {randomSource} from './strata-noise.js';

// 绘制青黛金纹宗门剑幡贴图：云水回纹、青玉剑意徽记与流苏底边
function bannerTexture(){
    const c=document.createElement('canvas');c.width=256;c.height=512;
    const ctx=c.getContext('2d');
    const bg=ctx.createLinearGradient(0,0,0,512);
    bg.addColorStop(0,'#173b3e');
    bg.addColorStop(.55,'#1d4a4c');
    bg.addColorStop(1,'#143235');
    ctx.fillStyle=bg;ctx.fillRect(0,0,256,512);

    // 丝织纹理微噪
    ctx.fillStyle='rgba(235,218,180,.04)';
    for(let y=0;y<512;y+=4)ctx.fillRect(0,y,256,1);

    // 双重鎏金边饰
    ctx.strokeStyle='#cba565';ctx.lineWidth=6;
    ctx.strokeRect(14,16,228,450);
    ctx.strokeStyle='rgba(218,186,125,.55)';ctx.lineWidth=2;
    ctx.strokeRect(24,26,208,430);

    // 听澜水纹与剑意纹饰
    ctx.strokeStyle='#d7b575';ctx.lineWidth=3.5;
    ctx.beginPath();ctx.arc(128,150,48,0,Math.PI*2);ctx.stroke();
    ctx.beginPath();ctx.moveTo(128,84);ctx.lineTo(138,148);ctx.lineTo(128,228);ctx.lineTo(118,148);ctx.closePath();
    ctx.fillStyle='rgba(235,210,152,.78)';ctx.fill();
    // 剑格
    ctx.beginPath();ctx.moveTo(96,154);ctx.quadraticCurveTo(128,142,160,154);ctx.stroke();

    // 下部海潮云纹
    ctx.strokeStyle='rgba(210,185,132,.62)';ctx.lineWidth=3;
    for(let row=0;row<3;row++){
        const y=296+row*44;
        ctx.beginPath();
        for(let x=34;x<=222;x+=4){
            const yy=y+Math.sin((x/256)*Math.PI*6+row*1.2)*9;
            if(x===34)ctx.moveTo(x,yy);else ctx.lineTo(x,yy);
        }
        ctx.stroke();
    }

    // 底部燕尾金饰
    ctx.fillStyle='#c49c59';
    ctx.fillRect(14,458,228,10);

    const tex=new T.CanvasTexture(c);
    tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
    return tex;
}

// 构建宗门生命力氛围：山门与问道殿迎风剑幡、双铜香炉袅袅青烟、洗剑台与殿前微光剑气萤点
export function createSectAtmosphere(scene){
    const group=new T.Group();
    group.name='宗门氛围';
    scene.add(group);

    const clock={value:0};
    const presetGlow={value:.82};
    const daylight={value:1};

    // 1. 宗门迎风剑幡（听澜山门两侧 + 问道殿前庭两侧）
    const poleMat=new T.MeshStandardMaterial({color:'#5d2b22',roughness:.58,metalness:.08});
    const goldMat=new T.MeshStandardMaterial({color:'#c49d5a',roughness:.36,metalness:.68});
    const bannerTex=bannerTexture();
    const bannerMat=new T.ShaderMaterial({
        side:T.DoubleSide,
        transparent:true,
        uniforms:{
            uTime:clock,
            uMap:{value:bannerTex},
            uSun:{value:sunVector},
            uDay:daylight
        },
        vertexShader:`
            uniform float uTime;
            attribute float aPhase;
            varying vec2 vUv;
            varying vec3 vWorld,vNorm;
            void main(){
                vUv=uv;
                // uv.y=1 为顶部挂杆固定端，uv.y=0 为自由飘动垂尾
                float free=1.-uv.y;
                float amp=free*free;
                vec3 p=position;
                float wave1=sin(uTime*2.9-uv.y*5.2+aPhase)*.28;
                float wave2=sin(uTime*5.3-uv.y*9.5+uv.x*3.4+aPhase)*.09;
                p.z+=(wave1+wave2)*amp;
                p.x+=sin(uTime*1.8+uv.y*3.1+aPhase)*.08*amp;
                p.y+=abs(wave1)*.06*amp;
                vec4 wp=modelMatrix*vec4(p,1.);
                vWorld=wp.xyz;
                // 近似法线随波纹偏转，让织物褶皱出现明暗高光
                float dz=cos(uTime*2.9-uv.y*5.2+aPhase)*1.1*amp;
                vNorm=normalize(mat3(modelMatrix)*normalize(vec3(0.,dz,1.)));
                gl_Position=projectionMatrix*viewMatrix*wp;
            }`,
        fragmentShader:`
            uniform sampler2D uMap;
            uniform vec3 uSun;
            uniform float uDay;
            varying vec2 vUv;
            varying vec3 vWorld,vNorm;
            void main(){
                // 底部剪裁出经典燕尾缺口
                float notch=abs(vUv.x-.5)*2.;
                if(vUv.y<.12*(1.-notch))discard;
                vec4 tex=texture2D(uMap,vUv);
                vec3 n=normalize(gl_FrontFacing?vNorm:-vNorm);
                vec3 v=normalize(cameraPosition-vWorld);
                float ndl=max(0.,dot(n,uSun));
                float sunLift=smoothstep(.03,.38,uSun.y)*uDay;
                // 丝绸逆光透射 + 柔和环境漫反射（月夜自动压暗为月华柔光）
                float sss=pow(clamp(dot(-v,uSun),0.,1.),2.8)*sunLift;
                vec3 lit=tex.rgb*(mix(.22,.46,uDay)+(.68*uDay+.14)*ndl+vec3(.42,.36,.20)*sss);
                gl_FragColor=vec4(lit,1.);
            }`
    });

    const bannerSites=[
        // 听澜山门两侧
        {x:-14.6,y:11.65,z:26.9,h:5.6,yaw:.12},
        {x:-1.4,y:11.65,z:26.9,h:5.6,yaw:-.12},
        // 问道殿前庭两侧
        {x:-14.5,y:30.05,z:-9.1,h:6.2,yaw:.08},
        {x:4.5,y:30.05,z:-9.1,h:6.2,yaw:-.08}
    ];
    const poleGeo=new T.CylinderGeometry(.045,.068,1,8);
    const barGeo=new T.CylinderGeometry(.028,.028,1.18,6);
    barGeo.rotateZ(Math.PI/2);
    const finialGeo=new T.OctahedronGeometry(.11,0);
    const baseGeo=new T.CylinderGeometry(.18,.24,.28,8);

    for(const [idx,s] of bannerSites.entries()){
        const holder=new T.Group();
        holder.position.set(s.x,s.y,s.z);
        holder.rotation.y=s.yaw;

        const base=new T.Mesh(baseGeo,goldMat);base.position.y=.14;holder.add(base);
        const pole=new T.Mesh(poleGeo,poleMat);pole.scale.set(1,s.h,1);pole.position.y=s.h*.5;pole.castShadow=true;holder.add(pole);
        const bar=new T.Mesh(barGeo,goldMat);bar.position.set(.56,s.h-.28,0);holder.add(bar);
        const tip=new T.Mesh(finialGeo,goldMat);tip.scale.set(.8,1.6,.8);tip.position.y=s.h+.14;holder.add(tip);

        const clothGeo=new T.PlaneGeometry(1.04,2.85,8,20);
        const phases=new Float32Array(clothGeo.attributes.position.count).fill(idx*1.7);
        clothGeo.setAttribute('aPhase',new T.BufferAttribute(phases,1));
        const cloth=new T.Mesh(clothGeo,bannerMat);
        cloth.position.set(.56,s.h-1.74,0);
        holder.add(cloth);
        group.add(holder);
    }

    // 2. 问道殿前双铜香炉袅袅青烟（程序化粒子丝带，极克制雅致）
    const smokeCount=72;
    const smokeGeo=new T.InstancedBufferGeometry();
    const quad=new T.PlaneGeometry(1,1);
    smokeGeo.index=quad.index;
    smokeGeo.setAttribute('position',quad.attributes.position);
    smokeGeo.setAttribute('uv',quad.attributes.uv);
    const smokeData=new Float32Array(smokeCount*4);
    const smokeOrigin=new Float32Array(smokeCount*3);
    const rand=randomSource(90421);
    const censers=[[-11.2,31.65,-8.85],[1.2,31.65,-8.85]];
    for(let i=0;i<smokeCount;i++){
        const c=censers[i&1];
        smokeOrigin[i*3]=c[0]+(rand()-.5)*.22;
        smokeOrigin[i*3+1]=c[1]+rand()*.12;
        smokeOrigin[i*3+2]=c[2]+(rand()-.5)*.22;
        smokeData[i*4]=rand();          // 相位
        smokeData[i*4+1]=.75+.45*rand();// 速度
        smokeData[i*4+2]=.45+.55*rand();// 尺寸
        smokeData[i*4+3]=rand()*6.283;  // 旋转随机
    }
    smokeGeo.setAttribute('aOrigin',new T.InstancedBufferAttribute(smokeOrigin,3));
    smokeGeo.setAttribute('aData',new T.InstancedBufferAttribute(smokeData,4));
    smokeGeo.instanceCount=smokeCount;

    const smokeMat=new T.ShaderMaterial({
        transparent:true,
        depthWrite:false,
        uniforms:{uTime:clock,uSun:{value:sunVector},uDay:daylight},
        vertexShader:`
            attribute vec3 aOrigin;
            attribute vec4 aData;
            uniform float uTime;
            varying vec2 vUv;
            varying float vLife,vSeed;
            void main(){
                vUv=uv;vSeed=aData.w;
                float life=fract(aData.x+uTime*.11*aData.y);
                vLife=life;
                vec3 p=aOrigin;
                // 缓缓升腾并随东海微风偏转摇曳
                p.y+=life*5.8;
                p.x+=sin(uTime*.85+aData.w+life*5.2)*.34*life-life*life*1.1;
                p.z+=cos(uTime*.72+aData.w+life*4.6)*.28*life+life*life*.75;
                float size=aData.z*(.35+life*1.95);
                vec4 mv=viewMatrix*vec4(p,1.);
                float ang=aData.w+life*1.6;
                float ca=cos(ang),sa=sin(ang);
                vec2 q=mat2(ca,-sa,sa,ca)*position.xy;
                mv.xy+=q*size;
                gl_Position=projectionMatrix*mv;
            }`,
        fragmentShader:`
            uniform vec3 uSun;
            uniform float uDay;
            varying vec2 vUv;
            varying float vLife,vSeed;
            float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.545);}
            float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
            void main(){
                vec2 p=vUv*2.-1.;
                float r2=dot(p,p);
                if(r2>1.)discard;
                float wisp=n2(p*2.8+vec2(vSeed,vLife*2.4))*.62+n2(p*5.6-vLife*3.2)*.38;
                float edge=pow(1.-r2,1.7)*smoothstep(.15,.78,wisp);
                float env=smoothstep(0.,.14,vLife)*(1.-smoothstep(.38,1.,vLife));
                float alpha=edge*env*mix(.12,.22,uDay);
                if(alpha<.003)discard;
                vec3 col=mix(vec3(.22,.28,.36),vec3(.88,.93,.90),uDay);
                gl_FragColor=vec4(col,alpha);
            }`
    });
    const smokeMesh=new T.Mesh(smokeGeo,smokeMat);
    smokeMesh.frustumCulled=false;smokeMesh.renderOrder=6;
    group.add(smokeMesh);

    // 3. 洗剑台与问道殿前灵气微光（克制淡青金萤点，夜色下更显仙家气象）
    const spiritCount=96;
    const spiritPos=new Float32Array(spiritCount*3);
    const spiritSeed=new Float32Array(spiritCount*4);
    for(let i=0;i<spiritCount;i++){
        const atCourt=i<48;
        const angle=rand()*Math.PI*2;
        const rad=atCourt?(1.6+rand()*6.8):(2.0+rand()*12.5);
        spiritPos[i*3]=(atCourt?-22:-5)+Math.cos(angle)*rad;
        spiritPos[i*3+1]=(atCourt?11.2:30.6)+rand()*(atCourt?6.5:8.0);
        spiritPos[i*3+2]=(atCourt?63:-11.5)+Math.sin(angle)*rad;
        spiritSeed[i*4]=rand()*6.283;
        spiritSeed[i*4+1]=.6+.8*rand();
        spiritSeed[i*4+2]=atCourt?1:0; // 1=洗剑台清玉色，0=殿前暖金色
        spiritSeed[i*4+3]=.5+.7*rand();
    }
    const spiritGeo=new T.BufferGeometry();
    spiritGeo.setAttribute('position',new T.BufferAttribute(spiritPos,3));
    spiritGeo.setAttribute('aSeed',new T.BufferAttribute(spiritSeed,4));
    const spiritMat=new T.ShaderMaterial({
        transparent:true,
        depthWrite:false,
        blending:T.AdditiveBlending,
        uniforms:{uTime:clock,uGlow:presetGlow},
        vertexShader:`
            attribute vec4 aSeed;
            uniform float uTime;
            varying float vPulse,vKind;
            void main(){
                vec3 p=position;
                float t=uTime*aSeed.y+aSeed.x;
                p.y+=sin(t*.7)*.85+fract(uTime*.045*aSeed.y+aSeed.x*.15)*2.2;
                p.x+=cos(t*.55)*.65;
                p.z+=sin(t*.48)*.65;
                vPulse=.45+.55*sin(t*2.1);
                vKind=aSeed.z;
                vec4 mv=modelViewMatrix*vec4(p,1.);
                gl_PointSize=clamp((18.*aSeed.w)/max(6.,-mv.z),1.6,7.5);
                gl_Position=projectionMatrix*mv;
            }`,
        fragmentShader:`
            uniform float uGlow;
            varying float vPulse,vKind;
            void main(){
                vec2 d=gl_PointCoord*2.-1.;
                float r2=dot(d,d);
                if(r2>1.)discard;
                float core=exp(-r2*4.2);
                vec3 col=mix(vec3(1.0,.86,.56),vec3(.56,.96,.88),vKind);
                gl_FragColor=vec4(col*core*uGlow*.65,core*vPulse*min(1.,.38*uGlow));
            }`
    });
    const spiritPoints=new T.Points(spiritGeo,spiritMat);
    spiritPoints.frustumCulled=false;spiritPoints.renderOrder=7;
    group.add(spiritPoints);

    // 4. 模块 C：真实暖光局部补光（6 盏无阴影暖橘灯笼光源，晴昼为 0，暮色/细雨/月夜照亮朱柱、桥面与石阶）
    const lampSpecs=[
        {pos:[-8,15.6,25.6],dist:20,maxInt:28,phase:0},   // 听澜山门檐下
        {pos:[-8,13.6,33.5],dist:17,maxInt:22,phase:1.1}, // 听潮桥北拱头
        {pos:[-8,12.8,45.2],dist:17,maxInt:22,phase:2.3}, // 听潮桥南桥头
        {pos:[-5,34.4,-10.2],dist:24,maxInt:34,phase:3.4},// 问道殿前廊
        {pos:[33,55.2,-34],dist:20,maxInt:26,phase:4.6},  // 七星阁回廊
        {pos:[28.5,4.6,13.6],dist:18,maxInt:24,phase:5.5} // 云舟渡码头
    ];
    const warmLamps=lampSpecs.map(sp=>{
        const l=new T.PointLight('#ffaa58',0,sp.dist,1.75);
        l.position.set(...sp.pos);
        l.castShadow=false;
        group.add(l);
        return {...sp,light:l};
    });

    // 5. 模块 C：听潮桥、花园引道与弟子院东坡石巷的落英流叶（GPU 实例化单 DrawCall）
    const petalCount=136;
    const petalGeo=new T.InstancedBufferGeometry();
    const pQuad=new T.PlaneGeometry(.15,.085);
    petalGeo.index=pQuad.index;
    petalGeo.setAttribute('position',pQuad.attributes.position);
    petalGeo.setAttribute('uv',pQuad.attributes.uv);
    const petalBase=new Float32Array(petalCount*3);
    const petalMeta=new Float32Array(petalCount*4);
    for(let i=0;i<petalCount;i++){
        const inBridge=i<76;
        petalBase[i*3]=inBridge?(-23+rand()*24):(1+rand()*23);
        petalBase[i*3+1]=inBridge?(11.2+rand()*7.5):(13.5+rand()*12.0);
        petalBase[i*3+2]=inBridge?(24+rand()*42):(-2+rand()*26);
        petalMeta[i*4]=rand();          // 相位
        petalMeta[i*4+1]=.65+.65*rand();// 飘落速度
        petalMeta[i*4+2]=rand();        // 颜色（0~0.55 淡白/浅金花瓣，0.55~1 青绿细叶）
        petalMeta[i*4+3]=rand()*6.283;  // 翻飞随机角
    }
    petalGeo.setAttribute('aBase',new T.InstancedBufferAttribute(petalBase,3));
    petalGeo.setAttribute('aMeta',new T.InstancedBufferAttribute(petalMeta,4));
    petalGeo.instanceCount=petalCount;

    const petalMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,
        uniforms:{uTime:clock,uDay:daylight},
        vertexShader:`
            attribute vec3 aBase;
            attribute vec4 aMeta;
            uniform float uTime;
            varying vec2 vUv;
            varying float vHue,vFade;
            void main(){
                vUv=uv;vHue=aMeta.z;
                float cycle=fract(aMeta.x+uTime*.055*aMeta.y);
                float t=uTime*aMeta.y+aMeta.w;
                vec3 center=aBase;
                // 随东海微风缓慢螺旋飘落
                center.y-=cycle*7.2;
                center.x+=sin(t*1.15)*1.45-cycle*4.2;
                center.z+=cos(t*.92)*1.25+cycle*2.8;
                // 花瓣与落叶绕三轴轻盈翻转
                float rx=t*2.1,ry=t*1.6,rz=t*1.3;
                vec3 p=position*(.75+.65*fract(aMeta.w));
                float cx=cos(rx),sx=sin(rx);p.yz=mat2(cx,-sx,sx,cx)*p.yz;
                float cy=cos(ry),sy=sin(ry);p.xz=mat2(cy,-sy,sy,cy)*p.xz;
                float cz=cos(rz),sz=sin(rz);p.xy=mat2(cz,-sz,sz,cz)*p.xy;
                vFade=smoothstep(0.,.12,cycle)*(1.-smoothstep(.80,1.,cycle));
                gl_Position=projectionMatrix*modelViewMatrix*vec4(center+p,1.);
            }`,
        fragmentShader:`
            uniform float uDay;
            varying vec2 vUv;
            varying float vHue,vFade;
            void main(){
                vec2 q=vUv*2.-1.;
                // 削成柔和柳叶/花瓣轮廓
                float shape=q.x*q.x+q.y*q.y*1.45;
                if(shape>1.||vFade<.01)discard;
                vec3 petalCol=mix(vec3(.96,.92,.82),vec3(.92,.78,.58),smoothstep(0.,.55,vHue));
                vec3 leafCol=vec3(.42,.62,.44);
                vec3 col=mix(petalCol,leafCol,step(.58,vHue))*mix(.34,1.0,uDay);
                float a=(1.-smoothstep(.65,1.,shape))*vFade*.88;
                gl_FragColor=vec4(col,a);
            }`
    });
    const petalMesh=new T.Mesh(petalGeo,petalMat);
    petalMesh.frustumCulled=false;petalMesh.renderOrder=6;
    group.add(petalMesh);

    let lampLevel=0,currentPresetId='day',currentRain=0;
    function refreshLampLevel(){
        const base=currentPresetId==='night'?1.0:(currentPresetId==='dusk'?.46:0);
        lampLevel=Math.min(1,base+currentRain*(currentPresetId==='day'?.28:.22));
    }

    return {
        group,
        setPreset(preset){
            currentPresetId=preset.id;
            presetGlow.value=preset.id==='night'?2.2:(preset.id==='dusk'?1.45:.82);
            daylight.value=preset.id==='night'?.18:(preset.id==='dusk'?.78:1.0);
            refreshLampLevel();
        },
        setRain(rain){
            currentRain=rain;
            refreshLampLevel();
        },
        update(t){
            clock.value=t;
            // 柔和烛火微曳（晴昼无雨时完全置 0）
            for(const lp of warmLamps){
                if(lampLevel<=.005){lp.light.intensity=0;continue;}
                const flicker=.93+.07*Math.sin(t*4.2+lp.phase)+.04*Math.sin(t*9.7+lp.phase*2.1);
                lp.light.intensity=lp.maxInt*lampLevel*flicker;
            }
        }
    };
}

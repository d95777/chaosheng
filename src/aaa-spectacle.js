import * as T from 'three';
import {V} from './world.js';
import {ground} from './mountain-city.js';
import {lanes,station} from './hillside-lanes.js';
import {randomSource} from './strata-noise.js';
import {sunVector} from './painted-sky.js';

// 第五阶段 3A 气象奇观与人间灯火模块：
// 1. 东峰双涧飞瀑「雨霁虹霓」（晴昼阳光穿过瀑雾呈现柔美七彩弧虹，暮夜/细雨自动淡隐）
// 2. 近海礁岩与海门双阙「拍岸惊涛白浪喷溅」（32 束 GPU 周期性涌浪飞沫）
// 3. 凌空铁索悬桥与云舟渡「赤金风曳宫灯阵列」（物理悬绳随海风轻摆，暮夜燃起暖光晕）
// 4. 暮夜「沧溟祈愿天灯」（48 盏孔明灯在暮色与月夜自港湾与山城徐徐升空）

function warmHaloTexture(){
    const c=document.createElement('canvas');c.width=c.height=96;
    const ctx=c.getContext('2d'),g=ctx.createRadialGradient(48,48,2,48,48,44);
    g.addColorStop(0,'rgba(255,244,205,1)');
    g.addColorStop(.32,'rgba(255,172,74,.65)');
    g.addColorStop(.70,'rgba(255,108,36,.18)');
    g.addColorStop(1,'rgba(255,80,20,0)');
    ctx.fillStyle=g;ctx.fillRect(0,0,96,96);
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;
}

export function createAAASpectacle(scene){
    const group=new T.Group();
    group.name='3A奇观与灯火';
    scene.add(group);

    const rand=randomSource(93107);
    const clock={value:0};
    const daylight={value:1};
    const duskMix={value:0};
    const rainbowStrength={value:1};
    const skyLanternMix={value:0};
    let targetRainbow=1,targetSkyLantern=0,lanternGlowTarget=.35,lanternGlow=.35;
    let isDayPreset=true,isRainActive=false;

    // =========================================================================
    // 1. 东峰双涧飞瀑「雨霁虹霓」（晴昼瀑雾折射七彩弧虹）
    // =========================================================================
    const rbGeo=new T.RingGeometry(5.5,7.9,64,6,Math.PI*.08,Math.PI*.84);
    const rbMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,
        blending:T.AdditiveBlending,
        uniforms:{uTime:clock,uStrength:rainbowStrength},
        vertexShader:`
            varying vec2 vPos;
            varying vec3 vWorld;
            void main(){
                vPos=position.xy;
                vec4 wp=modelMatrix*vec4(position,1.);
                vWorld=wp.xyz;
                gl_Position=projectionMatrix*viewMatrix*wp;
            }`,
        fragmentShader:`
            uniform float uTime,uStrength;
            varying vec2 vPos;
            varying vec3 vWorld;
            float h2(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
            float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
            vec3 spectral(float t){
                // 内紫到外红的自然物理彩虹光谱
                vec3 violet=vec3(.42,.24,.88);
                vec3 blue=vec3(.18,.58,.96);
                vec3 cyan=vec3(.16,.86,.78);
                vec3 green=vec3(.42,.92,.44);
                vec3 yellow=vec3(1.0,.90,.28);
                vec3 orange=vec3(1.0,.54,.18);
                vec3 red=vec3(.96,.24,.22);
                vec3 c=mix(violet,blue,smoothstep(.0,.18,t));
                c=mix(c,cyan,smoothstep(.16,.34,t));
                c=mix(c,green,smoothstep(.32,.50,t));
                c=mix(c,yellow,smoothstep(.48,.66,t));
                c=mix(c,orange,smoothstep(.64,.82,t));
                c=mix(c,red,smoothstep(.80,1.0,t));
                return c;
            }
            void main(){
                if(uStrength<.005)discard;
                float r=length(vPos);
                float u=clamp((r-5.5)/(7.9-5.5),0.,1.);
                float ang=atan(vPos.y,vPos.x);
                // 径向与弧端柔顺羽化
                float radEnv=sin(u*3.14159265);
                radEnv=pow(max(0.,radEnv),1.55);
                float arcEnv=smoothstep(.26,.95,ang)*smoothstep(2.88,2.15,ang);
                // 水雾流动微颤调制，让彩虹仿佛真正悬浮在动态水汽里
                float mist=.65+.35*n2(vPos*.38+vec2(0.,uTime*.45));
                float alpha=radEnv*arcEnv*mist*uStrength*.23;
                if(alpha<.002)discard;
                vec3 col=spectral(u)*(.88+.22*mist);
                gl_FragColor=vec4(col,alpha);
            }`
    });
    const rainbow=new T.Mesh(rbGeo,rbMat);
    rainbow.position.set(35.8,3.6,-9.6);
    rainbow.rotation.set(-.08,.34,0);
    rainbow.renderOrder=6;
    group.add(rainbow);

    // =========================================================================
    // 2. 近海礁岩与海门双阙「拍岸惊涛白浪喷溅」（32 束 GPU 周期性浪花喷柱）
    // =========================================================================
    const splashCount=32;
    const sQuad=new T.PlaneGeometry(1,1);
    sQuad.translate(0,.48,0);
    const sGeo=new T.InstancedBufferGeometry();
    sGeo.index=sQuad.index;
    sGeo.setAttribute('position',sQuad.attributes.position);
    sGeo.setAttribute('uv',sQuad.attributes.uv);

    const sOrigin=new Float32Array(splashCount*3);
    const sMeta=new Float32Array(splashCount*4);
    const reefCenters=[
        // [cx, cz, radius, count]
        [16,67,10.2,9],    // 海门西阙外海巨礁
        [54,49,10.2,9],    // 海门东阙外海巨礁
        [34,32,9.2,8],     // 东侧离岸礁岛迎浪面
        [-35,40,6.6,6]     // 西侧海蚀拱门外礁
    ];
    let si=0;
    for(const [cx,cz,rad,cnt] of reefCenters){
        for(let k=0;k<cnt&&si<splashCount;k++){
            // 偏向朝海迎浪侧分布（东南与正南方向）
            const a=(k/cnt)*Math.PI*1.65-.35+rand()*.32;
            const r=rad*(.92+rand()*.16);
            sOrigin[si*3]=cx+Math.cos(a)*r;
            sOrigin[si*3+1]=.15;
            sOrigin[si*3+2]=cz+Math.sin(a)*r;
            sMeta[si*4]=2.6+rand()*2.4;   // 喷浪高度
            sMeta[si*4+1]=rand()*6.283;   // 相位
            sMeta[si*4+2]=.42+rand()*.26; // 拍岸节拍频率
            sMeta[si*4+3]=rand()*6.283;   // 随机纹理种子
            si++;
        }
    }
    sGeo.setAttribute('aOrigin',new T.InstancedBufferAttribute(sOrigin,3));
    sGeo.setAttribute('aMeta',new T.InstancedBufferAttribute(sMeta,4));
    sGeo.instanceCount=si;

    const splashMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,
        uniforms:{uTime:clock,uDay:daylight,uDusk:duskMix,uSun:{value:sunVector}},
        vertexShader:`
            attribute vec3 aOrigin;
            attribute vec4 aMeta;
            uniform float uTime;
            varying vec2 vUv;
            varying float vBurst,vSeed;
            varying vec3 vWorld;
            void main(){
                vUv=uv;vSeed=aMeta.w;
                float cycle=fract(uTime*aMeta.z*.16+aMeta.y*.159);
                // 快速上冲、缓慢飘散的真实浪花拍岸包络
                float rise=smoothstep(0.,.22,cycle);
                float fall=1.-smoothstep(.25,.92,cycle);
                float burst=rise*fall;
                vBurst=burst;
                float h=aMeta.x*(.28+.92*pow(rise,.65))*(1.+.25*cycle);
                float w=aMeta.x*(.65+.78*cycle);
                vec3 center=aOrigin+vec3(0.,cycle*.45,0.);
                vWorld=center+vec3(0.,uv.y*h,0.);
                vec4 mv=viewMatrix*vec4(center,1.);
                mv.xy+=position.xy*vec2(w,h);
                gl_Position=projectionMatrix*mv;
            }`,
        fragmentShader:`
            uniform float uTime,uDay,uDusk;
            uniform vec3 uSun;
            varying vec2 vUv;
            varying float vBurst,vSeed;
            varying vec3 vWorld;
            float h2(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
            float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
            void main(){
                if(vBurst<.01)discard;
                // 扇形上冲水花轮廓：底部略收、顶部散开为水珠水雾
                float x=abs(vUv.x*2.-1.);
                float spread=.42+.56*pow(vUv.y,.65);
                float shape=smoothstep(spread,spread*.15,x)*smoothstep(0.,.18,vUv.y)*smoothstep(1.,.22,vUv.y);
                vec2 np=vUv*vec2(4.2,3.4)+vec2(vSeed,vSeed*.7-uTime*1.3);
                float foam=n2(np)*.55+n2(np*2.4+vec2(2.1,4.3))*.45;
                float droplets=smoothstep(.24,.78,foam*shape);
                float alpha=droplets*vBurst*mix(.34,.58,uDay);
                if(alpha<.008)discard;
                vec3 vDir=normalize(vWorld-cameraPosition);
                float back=pow(max(0.,dot(vDir,uSun)),3.);
                vec3 dayCol=mix(vec3(.78,.89,.90),vec3(1.08,1.02,.92),vUv.y*.65+back*.35);
                vec3 duskCol=mix(vec3(.62,.48,.48),vec3(1.12,.76,.48),vUv.y*.7+back*.35);
                vec3 nightCol=vec3(.24,.38,.48);
                vec3 col=mix(nightCol,mix(dayCol,duskCol,uDusk),uDay);
                gl_FragColor=vec4(col,alpha);
            }`
    });
    const splashMesh=new T.Mesh(sGeo,splashMat);
    splashMesh.frustumCulled=false;splashMesh.renderOrder=5;
    group.add(splashMesh);

    // =========================================================================
    // 3. 凌空悬桥 & 云舟渡「赤金风曳宫灯阵列」（精确挂接悬桥高缆与码头木吊架）
    // =========================================================================
    const lanternBodyMat=new T.MeshStandardMaterial({
        color:'#c23828',emissive:'#ff7e2c',emissiveIntensity:.65,roughness:.52
    });
    const lanternCapMat=new T.MeshStandardMaterial({color:'#b8904c',roughness:.38,metalness:.68});
    const cordMat=new T.MeshStandardMaterial({color:'#382f2a',roughness:.85});
    const haloTex=warmHaloTexture();
    const lanternHaloMat=new T.SpriteMaterial({
        map:haloTex,color:'#ff9f46',transparent:true,opacity:.22,depthWrite:false,blending:T.AdditiveBlending
    });

    const swayingLanterns=[];
    function addSwayingLantern(anchor,scale=1.0,phase=0){
        const pivot=new T.Group();
        pivot.position.copy(anchor);
        // 细绳
        const cordLen=.42*scale;
        const cord=new T.Mesh(new T.CylinderGeometry(.014*scale,.014*scale,cordLen,5),cordMat);
        cord.position.y=-cordLen*.5;
        pivot.add(cord);
        // 上下鎏金灯盖
        const topCap=new T.Mesh(new T.CylinderGeometry(.14*scale,.18*scale,.08*scale,8),lanternCapMat);
        topCap.position.y=-cordLen-.03*scale;
        const botCap=new T.Mesh(new T.CylinderGeometry(.16*scale,.12*scale,.08*scale,8),lanternCapMat);
        botCap.position.y=-cordLen-.56*scale;
        // 饱满红绸灯身
        const body=new T.Mesh(new T.SphereGeometry(.26*scale,10,8),lanternBodyMat);
        body.scale.set(1,1.22,1);
        body.position.y=-cordLen-.30*scale;
        // 底部红穗
        const tassel=new T.Mesh(new T.ConeGeometry(.055*scale,.28*scale,6),lanternBodyMat);
        tassel.rotation.x=Math.PI;
        tassel.position.y=-cordLen-.73*scale;
        // 暖光晕精灵
        const halo=new T.Sprite(lanternHaloMat);
        halo.position.y=-cordLen-.30*scale;
        halo.scale.set(2.4*scale,2.4*scale,1);
        pivot.add(topCap,body,botCap,tassel,halo);
        group.add(pivot);
        swayingLanterns.push({pivot,phase,amp:.09+.05*rand()});
    }

    // 3A. 云海铁索悬桥双侧高缆悬灯（与 aaa-world.js 悬桥曲线完全一致）
    const sbStart=V(9.2,30.2,-18.8),sbEnd=V(27.6,44.4,-30.8);
    const sbDir=sbEnd.clone().sub(sbStart);
    const sbAng=Math.atan2(sbDir.x,sbDir.z),sbSide=V(Math.cos(sbAng),0,-Math.sin(sbAng));
    const sbDeckAt=u=>{
        const p=sbStart.clone().lerp(sbEnd,u);
        p.y-=2.45*4*u*(1-u);
        return p;
    };
    for(const [idx,u] of [.16,.30,.44,.58,.72,.86].entries()){
        for(const s of [-1,1]){
            if((idx+(s>0?1:0))%2===0)continue; // 错落交错悬挂 6 盏，疏朗雅致
            const hiCable=sbDeckAt(u).addScaledVector(sbSide,s*.98).add(V(0,1.24+.45*(1-4*u*(1-u)),0));
            addSwayingLantern(hiCable,1.12,idx*1.1+s*.7);
        }
    }
    // 悬桥两端牌坊横梁正中各挂 1 盏大宫灯
    addSwayingLantern(sbStart.clone().add(V(0,3.02,0)),1.25,.4);
    addSwayingLantern(sbEnd.clone().add(V(0,3.02,0)),1.25,2.1);

    // 3B. 云舟渡古木悬臂吊架中段悬灯 + 码头亭畔暖灯
    const quayEnd=station(lanes[2],lanes[2].length);
    addSwayingLantern(V(quayEnd.x+5.25,quayEnd.y+3.95,quayEnd.z+.65),1.05,1.5);
    addSwayingLantern(V(quayEnd.x+4.35,quayEnd.y+3.62,quayEnd.z+.65),.92,3.2);

    // =========================================================================
    // 4. 暮夜「沧溟祈愿天灯」（48 盏孔明灯在暮色与月夜自港湾与山谷徐徐升空）
    // =========================================================================
    const skyLanternCount=48;
    // 八角收口孔明灯几何
    const klProto=new T.LatheGeometry([
        new T.Vector2(.15,0),new T.Vector2(.29,.22),new T.Vector2(.31,.56),
        new T.Vector2(.24,.78),new T.Vector2(0,.84)
    ],8);
    const klGeo=new T.InstancedBufferGeometry();
    klGeo.index=klProto.index;
    klGeo.setAttribute('position',klProto.attributes.position);
    klGeo.setAttribute('uv',klProto.attributes.uv);

    const klOrigin=new Float32Array(skyLanternCount*3);
    const klMeta=new Float32Array(skyLanternCount*4);
    for(let i=0;i<skyLanternCount;i++){
        // 分布在港湾、听潮桥海面与主山坡上空
        const zone=i%3;
        if(zone===0){ // 港湾与外海
            klOrigin[i*3]=16+rand()*46;
            klOrigin[i*3+2]=4+rand()*44;
        }else if(zone===1){ // 听潮桥与花园湾
            klOrigin[i*3]=-28+rand()*36;
            klOrigin[i*3+2]=22+rand()*46;
        }else{ // 问道殿与东峰山谷
            klOrigin[i*3]=-18+rand()*52;
            klOrigin[i*3+2]=-28+rand()*32;
        }
        klOrigin[i*3+1]=8+rand()*12;
        klMeta[i*4]=rand();               // 初始升空循环进度 [0,1]
        klMeta[i*4+1]=.009+rand()*.008;   // 缓慢上升速度
        klMeta[i*4+2]=.82+rand()*.55;     // 灯体尺寸
        klMeta[i*4+3]=rand()*6.283;       // 摇曳相位
    }
    klGeo.setAttribute('aOrigin',new T.InstancedBufferAttribute(klOrigin,3));
    klGeo.setAttribute('aMeta',new T.InstancedBufferAttribute(klMeta,4));
    klGeo.instanceCount=skyLanternCount;

    const klMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,
        uniforms:{uTime:clock,uMix:skyLanternMix},
        vertexShader:`
            attribute vec3 aOrigin;
            attribute vec4 aMeta;
            uniform float uTime,uMix;
            varying vec2 vUv;
            varying float vLife,vPhase,vViewFade;
            void main(){
                if(uMix<.01){
                    gl_Position=vec4(2.,2.,2.,1.);
                    return;
                }
                vUv=uv;vPhase=aMeta.w;
                float life=fract(aMeta.x+uTime*aMeta.y);
                vLife=life;
                float rise=life*82.;
                vec3 p=position*aMeta.z;
                // 微微随风倾斜
                float tilt=sin(uTime*1.2+aMeta.w)*.11;
                float ct=cos(tilt),st=sin(tilt);
                p.xy=mat2(ct,-st,st,ct)*p.xy;
                vec3 drift=vec3(
                    sin(uTime*.18+aMeta.w)*4.2+life*7.5,
                    rise,
                    cos(uTime*.15+aMeta.w)*3.5-life*4.5
                );
                vec4 mv=modelViewMatrix*vec4(aOrigin+drift+p,1.);
                vViewFade=smoothstep(25.,54.,-mv.z);
                gl_Position=projectionMatrix*mv;
            }`,
        fragmentShader:`
            uniform float uTime,uMix;
            varying vec2 vUv;
            varying float vLife,vPhase,vViewFade;
            void main(){
                float fade=smoothstep(0.,.10,vLife)*(1.-smoothstep(.78,1.,vLife))*uMix*vViewFade;
                if(fade<.01)discard;
                // 底部灯芯炽白金黄，顶部宣纸暖橘透红
                float flicker=.90+.10*sin(uTime*5.2+vPhase*3.);
                vec3 core=vec3(1.55,1.22,.62);
                vec3 paper=vec3(1.02,.25,.065);
                vec3 col=mix(core,paper,smoothstep(.08,.82,vUv.y))*flicker;
                gl_FragColor=vec4(col,fade*.94);
            }`
    });
    const skyLanterns=new T.Mesh(klGeo,klMat);
    skyLanterns.frustumCulled=false;skyLanterns.renderOrder=6;
    group.add(skyLanterns);

    // =========================================================================
    // 5. 古松「祈福红绸带」（32 条迎风翻飞的朱红描金祈愿丝带，缀于听潮桥畔与山门迎客古松枝干）
    // =========================================================================
    const ribCount=32;
    const ribPlane=new T.PlaneGeometry(.15,1.45,1,7);
    ribPlane.translate(0,-.725,0);
    const ribGeo=new T.InstancedBufferGeometry();
    ribGeo.index=ribPlane.index;
    ribGeo.setAttribute('position',ribPlane.attributes.position);
    ribGeo.setAttribute('uv',ribPlane.attributes.uv);

    const ribOrigin=new Float32Array(ribCount*3);
    const ribMeta=new Float32Array(ribCount*4);
    const pineCanopies=[
        // 严格贴合实际松树主枝下沿（花园岛松基高 y=10、主冠底约 y=12.4；山坡迎客古松用真实 ground + 枝下高）
        [-13.0,12.5,66.8,1.25,7],
        [-5.0,12.4,69.0,1.25,6],
        [-22.5,ground(-22.5,51.2)+3.6,51.2,1.65,7],
        [16.2,ground(16.2,22.8)+3.1,22.8,1.45,6],
        [-19.8,ground(-19.8,-2.5)+3.3,-2.5,1.50,6]
    ];
    let rbi=0;
    for(const [cx,cy,cz,rad,cnt] of pineCanopies){
        for(let k=0;k<cnt&&rbi<ribCount;k++){
            const ang=rand()*6.283,rr=(.22+.68*rand())*rad;
            ribOrigin[rbi*3]=cx+Math.cos(ang)*rr;
            ribOrigin[rbi*3+1]=cy+(rand()-.5)*.45;
            ribOrigin[rbi*3+2]=cz+Math.sin(ang)*rr;
            ribMeta[rbi*4]=.72+.58*rand();
            ribMeta[rbi*4+1]=rand()*6.283;
            ribMeta[rbi*4+2]=rand()*6.283;
            ribMeta[rbi*4+3]=rand();
            rbi++;
        }
    }
    ribGeo.setAttribute('aOrigin',new T.InstancedBufferAttribute(ribOrigin,3));
    ribGeo.setAttribute('aMeta',new T.InstancedBufferAttribute(ribMeta,4));
    ribGeo.instanceCount=rbi;

    const ribMat=new T.ShaderMaterial({
        side:T.DoubleSide,
        uniforms:{uTime:clock,uDay:daylight,uDusk:duskMix},
        vertexShader:`
            attribute vec3 aOrigin;
            attribute vec4 aMeta;
            uniform float uTime;
            varying vec2 vUv;
            varying float vShade;
            void main(){
                vUv=uv;
                float hang=1.-uv.y; // 顶部 0 固定，末端 1 自由翻飞
                vec3 p=position*vec3(1.,aMeta.x,1.);
                float gust=sin(uTime*2.8+aMeta.y+hang*4.2)*.32+cos(uTime*4.6+aMeta.y*1.4+hang*6.5)*.14;
                // 随海风向西偏北方向轻扬舒展
                p.x+=hang*hang*(.58+gust);
                p.z-=hang*hang*(.32-gust*.45);
                p.y+=hang*hang*.22;
                float cy=cos(aMeta.z),sy=sin(aMeta.z);
                p.xz=mat2(cy,sy,-sy,cy)*p.xz;
                vShade=.78+.22*sin(uTime*3.4+aMeta.y+hang*5.);
                gl_Position=projectionMatrix*modelViewMatrix*vec4(aOrigin+p,1.);
            }`,
        fragmentShader:`
            uniform float uDay,uDusk;
            varying vec2 vUv;
            varying float vShade;
            void main(){
                // 燕尾尖端剪裁
                float tail=step(.06,vUv.y)+step(.22,abs(vUv.x-.5));
                if(vUv.y<.08&&abs(vUv.x-.5)<(.08-vUv.y)*2.8)discard;
                // 朱红绸带 + 描金边线
                float goldEdge=smoothstep(.36,.46,abs(vUv.x-.5));
                vec3 silkCol=mix(vec3(.74,.16,.13),vec3(.88,.68,.30),goldEdge*.85);
                vec3 lit=silkCol*vShade*mix(.34,1.0,uDay)*mix(vec3(1.),vec3(1.12,.90,.74),uDusk);
                gl_FragColor=vec4(lit,1.);
            }`
    });
    const ribbons=new T.Mesh(ribGeo,ribMat);
    ribbons.frustumCulled=false;
    group.add(ribbons);

    // =========================================================================
    // 6. 3D 地标点击「点景共鸣」灵气扩散光环池（点击洗剑台/问道殿/七星阁/灵鲲时触发）
    // =========================================================================
    const pulseGeo=new T.RingGeometry(.92,1.0,96);
    const pulses=Array.from({length:4},()=>{
        const mat=new T.MeshBasicMaterial({
            color:'#72f0df',transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending
        });
        const mesh=new T.Mesh(pulseGeo,mat);
        mesh.rotation.x=-Math.PI/2;
        mesh.visible=false;mesh.renderOrder=7;
        group.add(mesh);
        return {mesh,mat,active:false,age:0,dur:2.2,maxR:14};
    });
    let pulseCursor=0;
    function triggerPulse(worldPos,colorHex='#72f0df',maxR=14){
        const p=pulses[pulseCursor++%pulses.length];
        p.mesh.position.copy(worldPos);
        p.mat.color.set(colorHex);
        p.active=true;p.age=0;p.maxR=maxR;
        p.mesh.visible=true;
        p.mesh.scale.setScalar(.5);
    }

    function syncVisibility(){
        targetRainbow=(isDayPreset&&!isRainActive)?1.0:0.0;
    }

    return {
        omissions:[rainbow,splashMesh,skyLanterns,ribbons,...pulses.map(p=>p.mesh)],
        triggerPulse,
        setPreset(preset){
            isDayPreset=preset.id==='day';
            daylight.value=preset.id==='night'?.24:(preset.id==='dusk'?.78:1.0);
            duskMix.value=preset.id==='dusk'?1.0:0.0;
            targetSkyLantern=preset.id==='night'?1.0:(preset.id==='dusk'?.72:0.0);
            lanternGlowTarget=preset.id==='night'?2.2:(preset.id==='dusk'?1.4:.48);
            syncVisibility();
        },
        setRain(active){
            isRainActive=!!active;
            syncVisibility();
        },
        update(t,dt){
            clock.value=t;
            const k=Math.min(1,dt*2.4);
            rainbowStrength.value+=(targetRainbow-rainbowStrength.value)*k;
            skyLanternMix.value+=(targetSkyLantern-skyLanternMix.value)*k;
            const gTarget=lanternGlowTarget+(isRainActive?.45:0);
            lanternGlow+=(gTarget-lanternGlow)*k;
            lanternBodyMat.emissiveIntensity=lanternGlow;
            lanternHaloMat.opacity=Math.min(.88,.14+lanternGlow*.30);
            // 宫灯风曳摆动
            for(const l of swayingLanterns){
                l.pivot.rotation.z=Math.sin(t*1.65+l.phase)*l.amp;
                l.pivot.rotation.x=Math.cos(t*1.25+l.phase*.7)*l.amp*.65;
            }
            // 地标点击共鸣灵气光环扩散
            for(const p of pulses){
                if(!p.active)continue;
                p.age+=dt;
                const u=p.age/p.dur;
                if(u>=1){p.active=false;p.mesh.visible=false;continue;}
                const easeOut=1-Math.pow(1-u,2.4);
                p.mesh.scale.setScalar(.8+p.maxR*easeOut);
                p.mat.opacity=(1-u)*(1-u)*.38;
            }
        }
    };
}

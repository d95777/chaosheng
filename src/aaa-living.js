import * as T from 'three';
import {V} from './world.js';
import {ground} from './mountain-city.js';
import {onBridgeApproach} from './tide-bridge.js';
import {randomSource} from './strata-noise.js';
import {sunVector} from './painted-sky.js';
import {buildCruisingJunk} from './coastal-craft.js';
import {sharedSea} from './sea-optics.js';

// 构建 128x128 地形软粒子高度包络图（合并 ground 与场景真实 mat.rock 岩体，经水平膨胀 + 平滑，消除云片穿崖硬截线）
function buildTerrainSoftMap(scene,rockMat){
    const size=128,span=280,half=140,step=span/size;
    const raw=new Float32Array(size*size);
    for(let j=0;j<size;j++)for(let i=0;i<size;i++){
        const x=-half+(i+.5)*step,z=-half+(j+.5)*step;
        raw[j*size+i]=Math.max(-10,ground(x,z));
    }
    // 叠加独立 cliff() 岩体高度（前景花园崖岛、离岸礁岛、海蚀拱门等）
    if(rockMat){
        scene.traverse(o=>{
            if(!o.isMesh||o.material!==rockMat||!o.geometry?.attributes?.position)return;
            const pos=o.geometry.attributes.position.array;
            for(let k=0;k<pos.length;k+=3){
                const x=pos[k],y=pos[k+1],z=pos[k+2];
                const ix=Math.floor((x+half)/step),iz=Math.floor((z+half)/step);
                if(ix>=0&&ix<size&&iz>=0&&iz<size){
                    const idx=iz*size+ix;
                    if(y>raw[idx])raw[idx]=y;
                }
            }
        });
    }
    return {sample(x,z){
        const ix=T.MathUtils.clamp(Math.floor((x+half)/step),0,size-1);
        const iz=T.MathUtils.clamp(Math.floor((z+half)/step),0,size-1);
        return raw[iz*size+ix];
    }};
}

// 第四阶段 3A 活态世界生态模块：
// 1. 延续原有山谷采样的随机序列。
// 2. 外海缓行归帆舰队（复用精雕双桅木帆船 + 严格贴合 3D 海浪起伏的 V 形开尔文尾迹）
// 3. 听潮桥下与云舟渡浅滩巡游锦鲤/银鱼群（GPU 摆尾游弋）
// 4. 《对马岛之魂》式前景迎风银芒花穗草海（逆光银浪摇曳）

export function createAAALivingWorld(scene,water,swell,rockMat){
    const group=new T.Group();
    group.name='3A活态生态';
    scene.add(group);

    const clock={value:0},daylight={value:1},duskMix={value:0};
    const rand=randomSource(88241);
    const terrainSoft=buildTerrainSoftMap(scene,rockMat);

    // =========================================================================
    // 沿用旧版的随机序列，保持鱼群和草穗位置与历史录制一致。雾由深度体积通道负责。
    const cloudZones=[
        // [xMin,xMax, yMin,yMax, zMin,zMax, sMin,sMax, count]
        [12,30, 20,31, -34,-15, 13,20, 16],    // 凌空铁索悬桥正下方东峰深涧
        [-32,12, 22,34, -56,-28, 16,26, 16],   // 问道殿后山谷底与剑碑云岚
        [-112,96, 18,38, -120,-64, 26,42, 14], // 外山奇峰与主峰之间云海带
        [-78,-44, 12,24, -26,14, 14,22, 10]    // 西峰绝壁外海与海蚀拱门外云纱
    ];
    for(const [x0,x1,y0,y1,z0,z1,s0,s1,cnt] of cloudZones){
        let placed=0;
        for(let tries=0;tries<cnt*5&&placed<cnt;tries++){
            const x=x0+rand()*(x1-x0);
            const z=z0+rand()*(z1-z0);
            const y=y0+rand()*(y1-y0);
            // 避开山体内部生成云心，避免大片云体卡死在悬崖内
            if(y<terrainSoft.sample(x,z)+2.8)continue;
            rand();rand();rand();rand();placed++;
        }
    }

    // =========================================================================
    // 2. 外海缓行归帆舰队（3 艘复用 museum-grade 精雕双桅木帆船 + 3D 海浪贴合 V 形开尔文尾迹）
    // =========================================================================
    const lampMat=new T.MeshStandardMaterial({color:'#ffe4b2',emissive:'#ff9c40',emissiveIntensity:.85,roughness:.45});
    const wu=water?.material?.uniforms;
    const wakeMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,
        polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
        uniforms:{
            uTime:clock,uDay:daylight,uDusk:duskMix,
            time:wu?.time??clock,
            tideDepth:wu?.tideDepth??{value:null},
            longSea:wu?.longSea??{value:null},
            longRange:wu?.longRange??{value:.35}
        },
        vertexShader:sharedSea+`
            varying vec2 vUv;
            void main(){
                vUv=uv;
                vec4 wp=modelMatrix*vec4(position,1.);
                // 与海面 Reflector 使用 100% 相同的 3D 波浪高度公式，令尾迹严丝合缝贴合起伏浪峰
                vec4 coast=coastAt(wp.xz);
                vec3 rolling=swellAt(wp.xz,coast);
                wp.y=.12+rolling.x+level(wp.xz)*mix(.40,1.,coast.g)+.075;
                gl_Position=projectionMatrix*viewMatrix*wp;
            }`,
        fragmentShader:`
            uniform float uTime,uDay,uDusk;
            varying vec2 vUv;
            float h2(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
            float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
            void main(){
                // PlaneGeometry 经 rotation.x = -PI/2 后，vUv.y=0 对应 +Z（紧贴船尾），vUv.y=1 对应 -Z（尾波远端消散）
                float u=vUv.y;
                float x=vUv.x*2.-1.;
                // 四边严格柔顺羽化，彻底消除任何矩形硬边界
                float edgeMask=smoothstep(0.,.14,u)*smoothstep(1.,.12,u)*smoothstep(1.,.62,abs(x));
                if(edgeMask<.005)discard;
                // 动态滚涌水沫噪声（向船尾方向后推）
                vec2 np=vec2(x*5.2,u*9.5-uTime*1.85);
                float foamN=n2(np)*.58+n2(np*2.35+vec2(3.1,-uTime*1.1))*.42;
                float lace=smoothstep(.28,.82,foamN);
                // 经典 V 形开尔文尾波双翼 + 中央舵流细碎白沫
                float spread=.12+.62*pow(u,.78);
                float vArm=exp(-pow((abs(x)-spread)*9.2,2.))*(.55+.45*lace);
                float ripple=exp(-pow((abs(x)-spread*.66)*11.,2.))*lace*.48;
                float core=exp(-pow(x/(.11+.26*u),2.))*(.32+.68*lace)*(1.-u*.78);
                float pattern=clamp(vArm*.85+ripple+core*.62,0.,1.);
                float alpha=pattern*edgeMask*mix(.34,.62,uDay);
                if(alpha<.008)discard;
                vec3 dayCol=mix(vec3(.68,.88,.88),vec3(.98,1.01,.98),lace);
                vec3 duskCol=mix(vec3(.62,.54,.54),vec3(1.06,.82,.62),lace);
                // 月映沧溟下尾波泛起微弱东海蓝眼泪荧光
                vec3 nightCol=mix(vec3(.12,.46,.76),vec3(.24,.82,1.08),lace);
                vec3 col=mix(nightCol,mix(dayCol,duskCol,uDusk),uDay);
                gl_FragColor=vec4(col,alpha);
            }`
    });

    const fleetHalos=[];
    function makeDistantJunk(scale){
        const {boat,L,halo}=buildCruisingJunk(group,scale,lampMat);
        fleetHalos.push(halo);
        // 16×28 细分曲面尾迹网格，随 3D 海浪实时起伏不切波
        const wakeLen=17.5*scale,wakeWid=6.8*scale;
        const wake=new T.Mesh(new T.PlaneGeometry(wakeWid,wakeLen,16,28),wakeMat);
        wake.rotation.x=-Math.PI/2;
        wake.position.set(0,.07,-L*.44-wakeLen*.46);
        wake.renderOrder=3;
        boat.add(wake);
        return {boat,L};
    }

    const fleetRoutes=[
        // 1 号远舟穿过左侧海蚀拱门天然石窗远海视野，画意十足
        {...makeDistantJunk(1.02),cx:-102,cz:-48,rx:18,rz:24,speed:.022,phase:.6},
        // 2 号远舟巡弋在东侧深水外海航道（远离港湾礁岸，既能远眺也能近赏精雕船身）
        {...makeDistantJunk(.96),cx:88,cz:40,rx:16,rz:20,speed:-.019,phase:1.8},
        // 3 号远舟巡弋在南侧深水外海湾航道（听潮桥与礁岸观潮远景可见）
        {...makeDistantJunk(.92),cx:28,cz:118,rx:36,rz:18,speed:.017,phase:3.9}
    ];

    // =========================================================================
    // 3. 听潮桥下翡翠潭与云舟渡浅滩巡游锦鲤/银鱼群（贴水浅层折射半透明渲染，避免被不透明水面深度遮盖）
    // =========================================================================
    const fishCount=24;
    const fGeo=new T.BufferGeometry();
    // 梭形鱼体 + 尾鳍（长度约 0.85m，在听潮桥俯视视角下清晰灵动）
    fGeo.setAttribute('position',new T.Float32BufferAttribute([
        0,0,.48, -.14,0,.10, .14,0,.10,
        -.14,0,.10, .14,0,.10, 0,0,-.34,
        0,0,-.30, -.12,.04,-.54, .12,-.04,-.54
    ],3));
    const fMeta=new Float32Array(fishCount*4);
    const fCenter=new Float32Array(fishCount*3);
    for(let i=0;i<fishCount;i++){
        const atBridge=i<15;
        fCenter[i*3]=atBridge?(-8+(rand()-.5)*6.5):(33.5+(rand()-.5)*7.5);
        fCenter[i*3+1]=.24+rand()*.06; // 紧贴海浪微上层，用翡翠水体折射色彩模拟浅水游鱼
        fCenter[i*3+2]=atBridge?(37.5+(rand()-.5)*10.0):(14.5+(rand()-.5)*9.0);
        fMeta[i*4]=1.5+rand()*2.3;
        fMeta[i*4+1]=.28+rand()*.24;
        fMeta[i*4+2]=rand()*6.283;
        fMeta[i*4+3]=rand();
    }
    fGeo.setAttribute('aCenter',new T.InstancedBufferAttribute(fCenter,3));
    fGeo.setAttribute('aMeta',new T.InstancedBufferAttribute(fMeta,4));
    const fishMat=new T.ShaderMaterial({
        transparent:true,side:T.DoubleSide,depthWrite:false,
        uniforms:{uTime:clock,uDay:daylight},
        vertexShader:`
            attribute vec3 aCenter;
            attribute vec4 aMeta;
            uniform float uTime;
            varying float vHue,vShimmer;
            void main(){
                vHue=aMeta.w;
                float a=uTime*aMeta.y+aMeta.z;
                vec3 p=position;
                float tail=smoothstep(.15,-.50,p.z);
                p.x+=sin(uTime*8.5+aMeta.z+p.z*5.5)*.095*tail;
                float yaw=-a;
                float cy=cos(yaw),sy=sin(yaw);
                p.xz=mat2(cy,sy,-sy,cy)*p.xz;
                vShimmer=.72+.28*sin(uTime*2.6+aMeta.z);
                vec3 pos=aCenter+vec3(cos(a)*aMeta.x,sin(uTime*1.3+aMeta.z)*.04,sin(a)*aMeta.x*.72);
                gl_Position=projectionMatrix*modelViewMatrix*vec4(pos+p,1.);
            }`,
        fragmentShader:`
            uniform float uDay;
            varying float vHue,vShimmer;
            void main(){
                // 融入翡翠海水浅层折射色调的锦鲤朱金与碧银鱼影
                vec3 koi=vec3(.92,.44,.18);
                vec3 silver=vec3(.55,.88,.84);
                vec3 raw=mix(silver,koi,step(.38,vHue));
                vec3 refracted=mix(raw,vec3(.08,.42,.44),.26)*mix(.30,1.0,uDay)*vShimmer;
                gl_FragColor=vec4(refracted,.66);
            }`
    });
    const fishMesh=new T.InstancedMesh(fGeo,fishMat,fishCount);
    fishMesh.frustumCulled=false;fishMesh.renderOrder=4;
    group.add(fishMesh);

    // =========================================================================
    // 4. 《对马岛之魂》式迎风银芒花穗草海（380 簇 GPU 实例化银金芦芒，逆光微光摇曳）
    // =========================================================================
    const reedCount=380;
    const rPlane=new T.PlaneGeometry(.24,1.18,1,5);
    rPlane.translate(0,.59,0);
    const rGeo=new T.InstancedBufferGeometry();
    rGeo.index=rPlane.index;
    rGeo.setAttribute('position',rPlane.attributes.position);
    rGeo.setAttribute('uv',rPlane.attributes.uv);

    const rPos=new Float32Array(reedCount*3);
    const rMeta=new Float32Array(reedCount*4);
    const reedPatches=[
        // 前景花园岛台面（听潮桥南岸与洗剑台周边，定高 y≈9.92，避开洗剑台与花园引道）
        {kind:'garden',cx:-16,cz:62,rx:15.2,rz:11.0,fixedY:9.92,n:240},
        // 东侧离岸礁岛顶面（定高 y≈5.90，在云舟渡/礁岸观潮形成迎风银浪）
        {kind:'islet',cx:34,cz:32,rx:5.8,rz:4.8,fixedY:5.90,n:80},
        // 主山坡望海台与东坡绿野（使用真实 ground 采样）
        {kind:'slope',cx:6,cz:16,rx:9,rz:7,yMin:9.5,yMax:15.5,n:60}
    ];
    let ri=0;
    for(const patch of reedPatches){
        let placed=0;
        for(let tries=0;tries<patch.n*6&&placed<patch.n&&ri<reedCount;tries++){
            const ang=rand()*6.283,rad=Math.sqrt(rand());
            const x=patch.cx+Math.cos(ang)*patch.rx*rad;
            const z=patch.cz+Math.sin(ang)*patch.rz*rad;
            if(patch.kind==='garden'){
                if(Math.hypot(x+22,z-63)<5.65||onBridgeApproach(x,z,.95))continue;
            }
            const y=patch.fixedY!==undefined?patch.fixedY:ground(x,z);
            if(patch.fixedY===undefined&&(y<patch.yMin||y>patch.yMax))continue;
            rPos[ri*3]=x;rPos[ri*3+1]=y-.06;rPos[ri*3+2]=z;
            rMeta[ri*4]=.75+.68*rand();
            rMeta[ri*4+1]=rand()*6.283;
            rMeta[ri*4+2]=rand()*6.283;
            rMeta[ri*4+3]=rand();
            ri++;placed++;
        }
    }
    rGeo.setAttribute('aPos',new T.InstancedBufferAttribute(rPos,3));
    rGeo.setAttribute('aMeta',new T.InstancedBufferAttribute(rMeta,4));
    rGeo.instanceCount=ri;

    const reedMat=new T.ShaderMaterial({
        transparent:true,side:T.DoubleSide,
        uniforms:{uTime:clock,uDay:daylight,uSun:{value:sunVector}},
        vertexShader:`
            attribute vec3 aPos;
            attribute vec4 aMeta;
            uniform float uTime;
            varying vec2 vUv;
            varying float vHue;
            varying vec3 vWorld;
            void main(){
                vUv=uv;vHue=aMeta.w;
                vec3 p=position;
                p.y*=aMeta.x;
                float ca=cos(aMeta.y),sa=sin(aMeta.y);
                p.xz=mat2(ca,-sa,sa,ca)*p.xz;
                // 大尺度海风阵浪吹拂，呈现银芒草浪层层推涌
                float bend=uv.y*uv.y;
                float gust=.55+.45*sin(uTime*1.35+aPos.x*.18+aPos.z*.15);
                float sway=(.28+.55*gust+.14*sin(uTime*3.6+aMeta.z))*bend;
                p.x-=sway*.72;p.z-=sway*.52;p.y-=sway*.18;
                vec3 wp=aPos+p;
                vWorld=wp;
                gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
            }`,
        fragmentShader:`
            uniform float uDay;
            uniform vec3 uSun;
            varying vec2 vUv;
            varying float vHue;
            varying vec3 vWorld;
            void main(){
                float x=vUv.x*2.-1.;
                // 下部细茎 + 上部羽毛状银芒花穗
                float stem=smoothstep(.16,.04,abs(x))*(1.-smoothstep(.45,.62,vUv.y));
                float plumeWidth=(1.-abs(vUv.y-.76)*3.6);
                float plume=smoothstep(.0,.5,plumeWidth)*smoothstep(.95,.12,abs(x)/(max(.08,plumeWidth)));
                float feather=.65+.35*sin(vUv.y*58.+x*12.);
                float mask=max(stem,plume*feather);
                if(mask<.24)discard;
                vec3 vDir=normalize(cameraPosition-vWorld);
                float rim=pow(clamp(dot(-vDir,uSun),0.,1.),2.6)*uDay;
                vec3 stemCol=vec3(.28,.39,.24);
                vec3 plumeCol=mix(vec3(.88,.84,.72),vec3(.96,.94,.86),vHue);
                vec3 col=mix(stemCol,plumeCol,smoothstep(.42,.66,vUv.y));
                col=col*mix(.26,.95,uDay)+vec3(.55,.46,.28)*rim*smoothstep(.45,.85,vUv.y);
                gl_FragColor=vec4(col,min(1.,mask*1.15));
            }`
    });
    const reedMesh=new T.Mesh(rGeo,reedMat);
    reedMesh.frustumCulled=false;
    group.add(reedMesh);

    return {
        omissions:[fishMesh],
        setPreset(preset){
            daylight.value=preset.id==='night'?.22:(preset.id==='dusk'?.78:1.0);
            duskMix.value=preset.id==='dusk'?1:0;
            lampMat.emissiveIntensity=preset.id==='night'?3.2:(preset.id==='dusk'?1.9:.55);
            const hOp=preset.id==='night'?.82:(preset.id==='dusk'?.52:.14);
            for(const h of fleetHalos)h.material.opacity=hOp;
        },
        update(t){
            clock.value=t;
            for(const r of fleetRoutes){
                const a=t*r.speed+r.phase;
                const x=r.cx+Math.cos(a)*r.rx,z=r.cz+Math.sin(a)*r.rz;
                const dx=-Math.sin(a)*r.rx*r.speed,dz=Math.cos(a)*r.rz*r.speed;
                const yaw=Math.atan2(dx,dz),sx=Math.sin(yaw),sz=Math.cos(yaw);
                if(swell?.height){
                    const bow=swell.height(x+sx*r.L*.31,z+sz*r.L*.31);
                    const stern=swell.height(x-sx*r.L*.31,z-sz*r.L*.31);
                    const rollH=swell.height(x+sz,z-sx)-swell.height(x-sz,z+sx);
                    r.boat.position.set(x,.17+(bow+stern)*.45,z);
                    r.boat.rotation.set(-Math.atan2(bow-stern,r.L*.62)*.75,yaw,Math.atan2(rollH,2)*.55,'YXZ');
                }else{
                    r.boat.position.set(x,.16+.12*Math.sin(t*1.1+r.phase),z);
                    r.boat.rotation.set(.03*Math.sin(t*1.4+r.phase),yaw,.04*Math.cos(t*1.2+r.phase),'YXZ');
                }
            }
        }
    };
}

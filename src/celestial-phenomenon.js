import * as T from 'three';
import {V} from './world.js';
import {makeCrown} from './guardian-crown.js';
import {noise,randomSource} from './strata-noise.js';

// 第十阶段 · 电影级「五气归元 · 结元婴」终极优化：
// 1. 预烘焙 256×256 无缝 RGBA 多频 fBm + 龟裂雷纹纹理：替代片元高开销 12 倍频循环，纹理更锐利且帧率翻倍
// 2. 三阶有机分形折曲「遮天五行灵树」（10 盘龙光干 + 16 折曲主枝 + 48 二级叉枝 + 64 电光微梢 + 36 远云飘带 + 42 丰盈碧金云冠 + 260 四芒星灵叶）
// 3. 旋涡眼核心「九天八卦星篆法阵」+「元婴金莲光核」+ 5 条实时追踪金木水火土灵珠的「五气归元灵链」
// 4. 天地异象动态全城天光联动（输出实时天光色温与强度照亮问道殿、群峰与海面）

function buildHaloTex(){
    const c=document.createElement('canvas');c.width=c.height=128;
    const ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,2,64,64,62);
    g.addColorStop(0,'rgba(255,252,240,1)');
    g.addColorStop(.24,'rgba(140,242,232,.78)');
    g.addColorStop(.58,'rgba(82,165,255,.26)');
    g.addColorStop(1,'rgba(40,90,200,0)');
    ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;
}

// 预烘焙 256×256 无缝四通道特效噪声图（R: 4倍频柔和 fBm, G: 错相域扭曲 fBm, B: 锐利龟裂/电光脊纹, A: 高频星屑微粒）
function buildVfxNoiseTex(){
    const n=256,data=new Uint8Array(n*n*4);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
        const u=x/n,v=y/n;
        const f1=.52*noise(u*4,v*4,11,4)+.28*noise(u*8,v*8,23,8)+.14*noise(u*16,v*16,37,16)+.06*noise(u*32,v*32,53,32);
        const f2=.52*noise(u*4,v*4,71,4)+.28*noise(u*8,v*8,89,8)+.14*noise(u*16,v*16,107,16)+.06*noise(u*32,v*32,127,32);
        const rA=1-Math.abs(2*noise(u*6,v*6,41,6)-1);
        const rB=1-Math.abs(2*noise(u*12,v*12,67,12)-1);
        const ridge=Math.pow(rA*.62+rB*.38,2.2);
        const spark=Math.pow(noise(u*32,v*32,149,32)*noise(u*16,v*16,163,16),1.5);
        const idx=(y*n+x)*4;
        data[idx]=Math.round(Math.min(1,Math.max(0,f1))*255);
        data[idx+1]=Math.round(Math.min(1,Math.max(0,f2))*255);
        data[idx+2]=Math.round(Math.min(1,Math.max(0,ridge))*255);
        data[idx+3]=Math.round(Math.min(1,Math.max(0,spark))*255);
    }
    const tex=new T.DataTexture(data,n,n,T.RGBAFormat);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.generateMipmaps=true;
    tex.minFilter=T.LinearMipmapLinearFilter;
    tex.magFilter=T.LinearFilter;
    tex.needsUpdate=true;
    return tex;
}

function buildBranchGeometry(curves,radii,tubularSegs,radialSegs,colorAt,stageAt){
    const pos=[],uv=[],col=[],stage=[],idx=[];
    const frameF=new T.Vector3(),frameN=new T.Vector3(),frameB=new T.Vector3();
    const upRef=new T.Vector3(0,1,0),altRef=new T.Vector3(1,0,0),pt=new T.Vector3(),c=new T.Color();
    for(let ci=0;ci<curves.length;ci++){
        const curve=curves[ci],[r0,r1]=radii[ci],segs=tubularSegs[ci];
        const st=stageAt?stageAt(ci):0;
        const baseVert=pos.length/3;
        for(let i=0;i<=segs;i++){
            const v=i/segs;
            curve.getPoint(v,pt);
            curve.getTangent(v,frameF).normalize();
            const ref=Math.abs(frameF.y)>.92?altRef:upRef;
            frameN.crossVectors(frameF,ref).normalize();
            frameB.crossVectors(frameF,frameN).normalize();
            const rad=T.MathUtils.lerp(r0,r1,Math.pow(v,.72));
            colorAt(v,ci,c);
            for(let j=0;j<=radialSegs;j++){
                const u=j/radialSegs,ang=u*Math.PI*2;
                const ca=Math.cos(ang),sa=Math.sin(ang);
                pos.push(
                    pt.x+(frameN.x*ca+frameB.x*sa)*rad,
                    pt.y+(frameN.y*ca+frameB.y*sa)*rad,
                    pt.z+(frameN.z*ca+frameB.z*sa)*rad
                );
                uv.push(u,v);
                col.push(c.r,c.g,c.b);
                stage.push(st);
            }
        }
        const stride=radialSegs+1;
        for(let i=0;i<segs;i++){
            for(let j=0;j<radialSegs;j++){
                const a=baseVert+i*stride+j;
                const b=a+stride;
                idx.push(a,b,a+1,a+1,b,b+1);
            }
        }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('color',new T.Float32BufferAttribute(col,3));
    g.setAttribute('aStage',new T.Float32BufferAttribute(stage,1));
    g.setIndex(idx);
    return g;
}

const clamp01=x=>Math.max(0,Math.min(1,x));
const easeOut=x=>{x=clamp01(x);return 1-Math.pow(1-x,3);};
const easeInOut=x=>{x=clamp01(x);return x*x*(3-2*x);};
const easeOutBack=x=>{x=clamp01(x);const c1=1.45,c3=c1+1;return 1+c3*Math.pow(x-1,3)+c1*Math.pow(x-1,2);};

export function createCelestialPhenomenon(scene){
    const root=new T.Group();
    root.name='太虚天象_结元婴';
    root.position.set(-5,34,-15.5);
    scene.add(root);

    const rand=randomSource(12102026);
    const clock={value:0};
    const masterFade={value:1};
    const daylight={value:1};
    const duskMix={value:0};

    const uPillarGrow={value:0};
    const uVortexGrow={value:0};
    const uLinkGrow={value:0};
    const uTreeGrow={value:0};
    const uVeilGrow={value:0};
    const uHaloGrow={value:0};

    const RITUAL_DURATION=26.5;
    let enabled=true,targetFade=1;
    let ritualTime=0,started=false;
    const firedMilestones=new Set();

    const vortexY=22.5;
    const haloTex=buildHaloTex();
    const noiseTex=buildVfxNoiseTex();

    // =========================================================================
    // 1. 第一境 · 通天灵柱 + 4 道噪声侵蚀盘龙灵带 + 全城天穹异象动态照山光源
    // =========================================================================
    function makePillarLayer(rTop,rBot,h,speed,twist,colA,colB,alphaMul,hdrBoost=1.5){
        const geo=new T.CylinderGeometry(rTop,rBot,h,32,16,true);
        geo.translate(0,h*.5,0);
        const mat=new T.ShaderMaterial({
            transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
            uniforms:{
                uTime:clock,uFade:masterFade,uGrow:uPillarGrow,uDay:daylight,uNoise:{value:noiseTex},
                uColA:{value:new T.Color(colA)},uColB:{value:new T.Color(colB)},
                uSpeed:{value:speed},uTwist:{value:twist},uAlpha:{value:alphaMul},uHdr:{value:hdrBoost}
            },
            vertexShader:`
                varying vec2 vUv;
                varying vec3 vNorm,vView;
                void main(){
                    vUv=uv;
                    vec4 mv=modelViewMatrix*vec4(position,1.);
                    vNorm=normalize(normalMatrix*normal);
                    vView=normalize(-mv.xyz);
                    gl_Position=projectionMatrix*mv;
                }`,
            fragmentShader:`
                uniform float uTime,uFade,uGrow,uDay,uSpeed,uTwist,uAlpha,uHdr;
                uniform vec3 uColA,uColB;
                uniform sampler2D uNoise;
                varying vec2 vUv;
                varying vec3 vNorm,vView;
                void main(){
                    if(uFade<.005||uGrow<.005)discard;
                    float y=vUv.y;
                    float growMask=smoothstep(uGrow+.02,max(0.,uGrow-.16),y);
                    if(growMask<.005)discard;
                    float headFlash=exp(-pow((y-uGrow)*14.,2.))*(1.-smoothstep(.92,1.,uGrow))*1.8;
                    float vFade=smoothstep(0.,.08,y)*smoothstep(1.,.76,y)*growMask;
                    float ndv=abs(dot(normalize(vNorm),normalize(vView)));
                    float rimSoft=pow(ndv,1.25);
                    float ang=vUv.x*6.2831853;
                    vec4 nA=texture2D(uNoise,vec2(vUv.x*1.6,y*1.2-uTime*uSpeed*.09));
                    vec4 nB=texture2D(uNoise,vec2(vUv.x*3.2+nA.r*.25,y*2.4-uTime*uSpeed*.16));
                    float helix1=pow(.5+.5*sin(ang*3.-y*uTwist-uTime*uSpeed+nA.r*2.4),2.6);
                    float helix2=pow(.5+.5*sin(ang*5.+y*uTwist*.75-uTime*uSpeed*1.35),3.2);
                    float filament=smoothstep(.45,.88,nA.b*.65+nB.b*.55+helix1*.38);
                    float energy=.055+helix1*helix1*.41+helix2*.24+filament*.23+headFlash;
                    float a=vFade*rimSoft*energy*uAlpha*uFade*mix(1.12,.84,uDay);
                    if(a<.004)discard;
                    vec3 col=mix(uColA,uColB,clamp(helix2*.65+y*.35,0.,1.))*(1.0+filament*(uHdr-1.0));
                    col+=vec3(1.4,1.3,1.05)*headFlash*.75;
                    gl_FragColor=vec4(col,clamp(a,0.,1.));
                }`
        });
        const m=new T.Mesh(geo,mat);
        m.renderOrder=7;
        return m;
    }

    const pillarCore=makePillarLayer(1.5,1.05,68,5.2,10.,'#fff9ec','#88ecff',.92,2.15);
    const pillarMid=makePillarLayer(3.8,2.2,72,3.6,16.,'#2ee6ff','#ffb842',.50,1.85);
    const pillarOuter=makePillarLayer(7.2,3.8,74,2.2,8.,'#3a72ff','#18e8b0',.22,1.40);
    root.add(pillarCore,pillarMid,pillarOuter);

    // 4 道噪声侵蚀灼烧边「盘龙螺旋灵带」
    const helixCurves=[],helixRadii=[],helixSegs=[];
    for(let i=0;i<4;i++){
        const pts=[],a0=i*Math.PI*.5;
        for(let k=0;k<=32;k++){
            const u=k/32;
            const ang=a0+u*Math.PI*5.2;
            const r=2.6+Math.sin(u*Math.PI)*3.4+u*2.8;
            pts.push(V(Math.cos(ang)*r,u*66,Math.sin(ang)*r));
        }
        helixCurves.push(new T.CatmullRomCurve3(pts));
        helixRadii.push([.56,.14]);
        helixSegs.push(44);
    }
    const helixGeo=buildBranchGeometry(helixCurves,helixRadii,helixSegs,5,(v,ci,out)=>{
        out.set(ci%2?'#ffc048':'#38f2ff').lerp(new T.Color(ci%2?'#28f09c':'#84a8ff'),v);
    });
    const helixMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,blending:T.AdditiveBlending,
        uniforms:{uTime:clock,uFade:masterFade,uGrow:uPillarGrow,uDay:daylight,uNoise:{value:noiseTex}},
        vertexShader:`attribute vec3 color;varying vec3 vColor;varying vec2 vUv;void main(){vColor=color;vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`
            uniform float uTime,uFade,uGrow,uDay;
            uniform sampler2D uNoise;
            varying vec3 vColor;varying vec2 vUv;
            void main(){
                if(uFade<.005||uGrow<.05)discard;
                float gMask=smoothstep(uGrow+.02,max(0.,uGrow-.15),vUv.y);
                if(gMask<.005)discard;
                vec4 ns=texture2D(uNoise,vec2(vUv.x*1.2,vUv.y*2.6-uTime*.55));
                float erosion=ns.r*.65+ns.b*.45;
                float thr=.34+.28*abs(vUv.y-.5)*2.;
                float body=smoothstep(thr,thr+.16,erosion);
                float edgeBurn=smoothstep(thr-.04,thr+.04,erosion)*(1.-smoothstep(thr+.04,thr+.16,erosion));
                float env=sin(vUv.y*3.14159265)*gMask;
                float a=(body*.16+edgeBurn*.34)*env*uFade*mix(1.0,.72,uDay);
                if(a<.005)discard;
                vec3 col=vColor*(1.15+body*.45)+vec3(2.3,1.85,.95)*edgeBurn;
                gl_FragColor=vec4(col,clamp(a,0.,.96));
            }`
    });
    const helixMesh=new T.Mesh(helixGeo,helixMat);
    helixMesh.renderOrder=7;
    root.add(helixMesh);

    const baseGlow=new T.Sprite(new T.SpriteMaterial({
        map:haloTex,color:'#9cf6ff',transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending
    }));
    baseGlow.position.set(0,3.5,0);baseGlow.scale.set(24,20,1);baseGlow.renderOrder=7;
    const hubGlow=new T.Sprite(new T.SpriteMaterial({
        map:haloTex,color:'#ffe8a8',transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending
    }));
    hubGlow.position.set(0,vortexY,0);hubGlow.scale.set(20,14,1);hubGlow.renderOrder=7;
    // 主峰灵柱近景照顶光 + 高空大范围天象染色光（随五境演变把翡翠金辉洒向群峰与屋檐）
    const pillarLight=new T.PointLight('#7ce8ff',0,115,1.45);
    pillarLight.position.set(0,14,0);
    const skyCastLight=new T.PointLight('#3af0b8',0,230,1.25);
    skyCastLight.position.set(0,vortexY+16,8);
    root.add(baseGlow,hubGlow,pillarLight,skyCastLight);

    // =========================================================================
    // 2. 第二境 · 硬件纹理域扭曲星河旋涡 + 九天八卦星篆法阵 + 元婴金莲光核
    // =========================================================================
    const vortexGroup=new T.Group();
    vortexGroup.position.y=vortexY;
    vortexGroup.rotation.set(.055,0,-.04);
    root.add(vortexGroup);

    // 2A. 深空对比底盘（单次纹理采样，零 GPU 负担）
    const vortexBaseMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,
        uniforms:{uTime:clock,uFade:masterFade,uGrow:uVortexGrow,uDay:daylight,uNoise:{value:noiseTex}},
        vertexShader:`varying vec2 vP;void main(){vP=position.xy/36.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`
            uniform float uTime,uFade,uGrow,uDay;uniform sampler2D uNoise;varying vec2 vP;
            void main(){
                if(uFade<.005||uGrow<.02)discard;
                float r=length(vP);
                float maxR=mix(.14,1.0,uGrow);
                if(r<.08||r>maxR)discard;
                float ang=atan(vP.y,vP.x);
                float swirl=ang+2.6/(r+.22)-uTime*1.0;
                vec2 wuv=vec2(cos(swirl),sin(swirl))*r*.55;
                float n=texture2D(uNoise,wuv+vec2(uTime*.03,-uTime*.025)).r;
                float env=smoothstep(.08,.24,r)*smoothstep(maxR,max(.14,maxR*.52),r);
                vec3 deepCol=mix(vec3(.02,.08,.18),vec3(.04,.16,.24),n);
                float a=env*(.38+.30*n)*uFade*smoothstep(0.,.25,uGrow)*mix(.64,.50,uDay);
                if(a<.005)discard;
                gl_FragColor=vec4(deepCol,a);
            }`
    });
    const vortexBase=new T.Mesh(new T.RingGeometry(3.2,36.5,96,4),vortexBaseMat);
    vortexBase.rotation.x=-Math.PI/2;vortexBase.position.y=-.55;vortexBase.renderOrder=6;
    vortexGroup.add(vortexBase);

    // 2B. 硬件纹理双层递归 Domain Warping 星河主盘（3 次纹理查找替代 40 次 ALU 噪声，更快更锐利！）
    const vortexMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
        uniforms:{uTime:clock,uFade:masterFade,uGrow:uVortexGrow,uDay:daylight,uNoise:{value:noiseTex}},
        vertexShader:`varying vec2 vP;void main(){vP=position.xy/36.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`
            uniform float uTime,uFade,uGrow,uDay;
            uniform sampler2D uNoise;
            varying vec2 vP;
            void main(){
                if(uFade<.005||uGrow<.005)discard;
                float r=length(vP);
                float maxR=mix(.14,1.0,uGrow);
                if(r<.10||r>maxR)discard;
                float ang=atan(vP.y,vP.x);
                float env=smoothstep(.10,.22,r)*smoothstep(maxR,max(.14,maxR*.60),r);
                float rimWave=exp(-pow((r-maxR*.92)*18.,2.))*(1.-smoothstep(.88,1.,uGrow))*1.35;

                // 反比半径开普勒差速旋转 + 3 次硬件纹理域扭曲（液态星河等离子撕裂纹）
                float swirl=ang+3.4/(r+.20)-uTime*1.45;
                vec2 wuv=vec2(cos(swirl),sin(swirl))*r*.52;
                vec4 q=texture2D(uNoise,wuv+vec2(uTime*.045,-uTime*.035));
                vec4 w=texture2D(uNoise,wuv*1.35+(q.rg-.5)*.48+vec2(-uTime*.03,uTime*.04));
                vec4 hi=texture2D(uNoise,vec2(ang*.95-uTime*.18,r*1.8+(w.r-.5)*.32));

                float plasmaBands=pow(clamp(1.-abs(sin(r*24.-uTime*3.6+w.r*5.4)),0.,1.),3.2);
                float ridgeCrest=smoothstep(.42,.90,w.b*.65+hi.b*.50);
                float logArm=pow(.5+.5*sin(ang*3.-log(max(.08,r))*10.+uTime*2.1+w.r*2.4),2.4);
                float spark=smoothstep(.58,.92,hi.a);

                vec3 innerCyan=vec3(.08,.86,1.22);
                vec3 midSapphire=vec3(.16,.44,1.28);
                vec3 outerGold=vec3(1.42,.70,.10);
                vec3 edgeJade=vec3(.08,1.02,.64);
                vec3 col=mix(innerCyan,midSapphire,smoothstep(.16,.44,r));
                col=mix(col,outerGold,smoothstep(.30,.78,r)*(.52+.48*w.r+.30*logArm));
                col=mix(col,edgeJade,smoothstep(.76,.96,r)*.58);
                float hdrCrest=plasmaBands*(.60+.55*w.r)+ridgeCrest*.65+spark*.90+rimWave;
                col+=mix(vec3(.55,1.38,1.48),vec3(1.90,1.28,.42),smoothstep(.28,.72,r))*hdrCrest*.71;

                float alpha=env*(.011+logArm*.16+plasmaBands*.25+ridgeCrest*.17+spark*.49+rimWave*.54)*uFade*smoothstep(0.,.18,uGrow)*mix(.92,.72,uDay);
                if(alpha<.005)discard;
                gl_FragColor=vec4(col,clamp(alpha,0.,.95));
            }`
    });

    // 精简为 2 层高对比交错星河盘（较 3 层减少 33% 屏幕填充率且更通透锐利）
    for(const [dy,sc,rotY] of [[0,1.0,0],[.65,.86,1.5]]){
        const disc=new T.Mesh(new T.RingGeometry(4.0,36.0,96,4),vortexMat);
        disc.rotation.x=-Math.PI/2;
        disc.rotation.z=rotY;
        disc.position.y=dy;
        disc.scale.setScalar(sc);
        disc.renderOrder=7;
        vortexGroup.add(disc);
    }

    // 2C. 旋涡眼「九天八卦星篆光阵」+「元婴金莲光核」（12 片双层绽放玉瓣 + 炽亮金丹内核）
    const runeMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
        uniforms:{uTime:clock,uFade:masterFade,uGrow:uVortexGrow,uLink:uLinkGrow,uDay:daylight},
        vertexShader:`varying vec2 vP;void main(){vP=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`
            uniform float uTime,uFade,uGrow,uLink,uDay;varying vec2 vP;
            void main(){
                if(uFade<.005||uGrow<.08)discard;
                float r=length(vP);if(r>1.)discard;
                float a=atan(vP.y,vP.x);
                // 外圈八方卦纹 + 中圈二十四气节刻度 + 内圈太极双仪流转
                float ring1=exp(-pow((r-.92)*42.,2.))*(.55+.45*sin(a*8.+uTime*.8));
                float ring2=exp(-pow((r-.72)*38.,2.))*(.45+.55*sin(a*24.-uTime*1.2));
                float ring3=exp(-pow((r-.48)*34.,2.))*(.50+.50*sin(a*12.+uTime*1.8));
                // 八道辐射卦线
                float spoke=pow(max(0.,cos(a*4.+uTime*.4)),28.)*smoothstep(.46,.52,r)*smoothstep(.94,.88,r);
                float boost=1.+.85*uLink;
                float glow=(ring1*.65+ring2*.51+ring3*.58+spoke*.69)*smoothstep(.15,.75,uGrow)*uFade*mix(1.0,.72,uDay);
                if(glow<.005)discard;
                vec3 col=mix(vec3(.32,1.35,1.28),vec3(1.85,1.32,.48),ring1*.65+spoke*.85)*boost;
                gl_FragColor=vec4(col,clamp(glow,0.,.96));
            }`
    });
    const skyRuneDisk=new T.Mesh(new T.PlaneGeometry(34,34),runeMat);
    skyRuneDisk.rotation.x=-Math.PI/2;
    skyRuneDisk.position.y=1.15;
    skyRuneDisk.renderOrder=8;
    vortexGroup.add(skyRuneDisk);

    // 「元婴金莲光核」：12 片双层发光青金玉瓣 + 中央炽亮元婴金核（随五气归元盛放！）
    const lotusGroup=new T.Group();
    lotusGroup.position.y=2.2;
    vortexGroup.add(lotusGroup);
    const petalShape=new T.Shape();
    petalShape.moveTo(0,0);
    petalShape.quadraticCurveTo(1.15,1.4,.55,3.5);
    petalShape.quadraticCurveTo(0,4.6,0,4.9);
    petalShape.quadraticCurveTo(0,4.6,-.55,3.5);
    petalShape.quadraticCurveTo(-1.15,1.4,0,0);
    const petalGeo=new T.ShapeGeometry(petalShape,10);
    const petalMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
        uniforms:{uTime:clock,uFade:masterFade,uGrow:uVortexGrow,uLink:uLinkGrow},
        vertexShader:`varying vec2 vUv;void main(){vUv=position.xy/vec2(1.2,4.9);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`
            uniform float uTime,uFade,uGrow,uLink;varying vec2 vUv;
            void main(){
                if(uFade<.01||uGrow<.2)discard;
                float edge=smoothstep(0.,.18,vUv.y)*smoothstep(1.,.65,vUv.y);
                float rim=smoothstep(.45,.95,abs(vUv.x));
                float pulse=.75+.25*sin(uTime*3.5+vUv.y*6.);
                vec3 col=mix(vec3(.25,1.15,1.10),vec3(1.95,1.48,.58),vUv.y*.65+rim*.55)*(1.+.65*uLink)*pulse;
                float a=(.32+.55*rim)*edge*smoothstep(.2,.85,uGrow)*uFade;
                gl_FragColor=vec4(col,clamp(a,0.,.92));
            }`
    });
    const lotusPetals=[];
    for(let layer=0;layer<2;layer++){
        const count=layer===0?6:8;
        for(let i=0;i<count;i++){
            const holder=new T.Group();
            holder.rotation.y=(i/count)*Math.PI*2+layer*.4;
            const pm=new T.Mesh(petalGeo,petalMat);
            pm.scale.setScalar(layer===0?.85:1.18);
            pm.renderOrder=8;
            holder.add(pm);
            lotusGroup.add(holder);
            lotusPetals.push({pm,layer});
        }
    }
    const nascentCoreMat=new T.MeshBasicMaterial({
        color:'#fff6cc',transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false
    });
    const nascentCore=new T.Mesh(new T.OctahedronGeometry(1.65,2),nascentCoreMat);
    nascentCore.position.y=2.2;nascentCore.renderOrder=8;
    lotusGroup.add(nascentCore);

    // 10 道 3D 倾角流光弧带
    const orbitArcCurves=[],orbitArcRadii=[],orbitArcSegs=[];
    for(let i=0;i<10;i++){
        const rad=10.5+i*2.65,tilt=(rand()-.5)*.24,baseA=rand()*Math.PI*2,arcLen=Math.PI*(1.15+rand()*.65);
        const pts=[];
        for(let k=0;k<=16;k++){
            const a=baseA+(k/16)*arcLen;
            pts.push(V(Math.cos(a)*rad,Math.sin(a-baseA)*rad*tilt+(i%2?1:-1)*.85,Math.sin(a)*rad));
        }
        orbitArcCurves.push(new T.CatmullRomCurve3(pts));
        orbitArcRadii.push([.07,.38]);
        orbitArcSegs.push(28);
    }
    const arcGeo=buildBranchGeometry(orbitArcCurves,orbitArcRadii,orbitArcSegs,5,(v,ci,out)=>{
        const c1=new T.Color(ci%2?'#ffae24':'#34ecff');
        const c2=new T.Color(ci%3===0?'#4888ff':'#18ec9c');
        out.copy(c1).lerp(c2,v);
    });
    const arcMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,blending:T.AdditiveBlending,
        uniforms:{uTime:clock,uFade:masterFade,uGrow:uVortexGrow,uDay:daylight},
        vertexShader:`attribute vec3 color;varying vec3 vColor;varying vec2 vUv;void main(){vColor=color;vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`
            uniform float uTime,uFade,uGrow,uDay;
            varying vec3 vColor;varying vec2 vUv;
            void main(){
                if(uFade<.005||uGrow<.08)discard;
                float env=sin(vUv.y*3.14159265);
                float pulse=.55+.45*sin(vUv.y*14.-uTime*4.8);
                float a=env*pulse*.68*uFade*smoothstep(.15,.85,uGrow)*mix(1.0,.72,uDay);
                if(a<.005)discard;
                gl_FragColor=vec4(vColor*(1.25+.75*pulse),a);
            }`
    });
    const arcMesh=new T.Mesh(arcGeo,arcMat);
    arcMesh.renderOrder=7;
    vortexGroup.add(arcMesh);

    // =========================================================================
    // 3. 第四境 · 三阶有机分形折曲「遮天五行灵树」+ 丰盈云冠 + 260 四芒星灵叶 + 6 瑞光束
    // =========================================================================
    const treeGroup=new T.Group();
    treeGroup.position.y=vortexY-1.5;
    root.add(treeGroup);

    const bCurves=[],bRadii=[],bSegs=[],bKinds=[],growth=[];
    const canopyCenters=[];

    // 3A. 10 股交织缠绕的「盘龙光干」
    for(let i=0;i<10;i++){
        const a0=(i/10)*Math.PI*2;
        const pts=[];
        for(let k=0;k<=14;k++){
            const u=k/14;
            const ang=a0+u*Math.PI*1.95*(i%2?1:-1);
            const r=1.25+Math.pow(u,1.55)*5.6+Math.sin(u*Math.PI*3)*.75;
            pts.push(V(Math.cos(ang)*r,-8+u*28,Math.sin(ang)*r));
        }
        bCurves.push(new T.CatmullRomCurve3(pts));
        bRadii.push([.68,.32]);
        bSegs.push(18);
        bKinds.push(0);growth.push([0,.39]);
    }

    // 3B. 16 条有机折曲主枝 → 48 条二级叉枝 → 64 条细碎电光微梢（真实苍松/闪电分形感，告别平滑条带！）
    for(let i=0;i<16;i++){
        const a=(i/16)*Math.PI*2+(rand()-.5)*.22;
        const spread=24+rand()*15;
        const topH=28+rand()*18;
        const twist=(rand()-.5)*1.05;
        // 5 控制点加入自然折曲节点（有机古树+电弧分叉感）
        const pts=[V(Math.cos(a)*2.2,-2+rand()*2.5,Math.sin(a)*2.2)];
        for(let k=1;k<=4;k++){
            const u=k/4;
            const jag=(rand()-.5)*3.4*Math.sin(u*Math.PI);
            const ang=a+twist*u+(rand()-.5)*.16;
            const rad=spread*Math.pow(u,1.78)+jag+1.1;
            pts.push(V(Math.cos(ang)*rad,topH*Math.pow(u,.78)+(rand()-.5)*2.8,Math.sin(ang)*rad));
        }
        const mainC=new T.CatmullRomCurve3(pts);
        bCurves.push(mainC);
        bRadii.push([.89,.22]);
        bSegs.push(20);
        bKinds.push(0);growth.push([0,.72]);
        canopyCenters.push(pts[2].clone(),pts[3].clone(),pts[4].clone());

        // 二级叉枝（每主枝 3 条）
        for(let s=0;s<3;s++){
            const u0=.32+s*.23;
            const sStart=mainC.getPoint(u0);
            const sa=a+twist*u0+(s%2?1:-1)*(.36+rand()*.48);
            const sLen=9+rand()*12;
            const sLift=5+rand()*10;
            const sm=sStart.clone().add(V(Math.cos(sa)*sLen*.48+(rand()-.5)*2.5,sLift*.62+(rand()-.5)*2.2,Math.sin(sa)*sLen*.48+(rand()-.5)*2.5));
            const se=sStart.clone().add(V(Math.cos(sa+(rand()-.5)*.45)*sLen,sLift,Math.sin(sa+(rand()-.5)*.45)*sLen));
            const subC=new T.CatmullRomCurve3([sStart,sm,se]);
            bCurves.push(subC);
            bRadii.push([.46,.07]);
            bSegs.push(10);
            bKinds.push(1);growth.push([.72*u0,.30]);
            canopyCenters.push(sm.clone(),se.clone());

            // 三级电光微梢（48 条中抽 64 条细密树梢，形成繁茂树冠轮廓）
            if(s>=1||i%2===0){
                const tw0=subC.getPoint(.55);
                const ta=sa+(s%2?-1:1)*(.45+rand()*.55);
                const tLen=5.5+rand()*7.5;
                const tm=tw0.clone().add(V(Math.cos(ta)*tLen*.5,2.5+rand()*4.5,Math.sin(ta)*tLen*.5));
                const te=tw0.clone().add(V(Math.cos(ta+(rand()-.5)*.4)*tLen,4.5+rand()*7.0,Math.sin(ta+(rand()-.5)*.4)*tLen));
                bCurves.push(new T.CatmullRomCurve3([tw0,tm,te]));
                bRadii.push([.18,.025]);
                bSegs.push(7);
                bKinds.push(2);growth.push([.72*u0+.165,.21]);
                canopyCenters.push(te.clone());
            }
        }
    }

    // 外层灵枝从树梢长出，保留天际线的负空间。
    for(let i=0;i<12;i++){
        const src=canopyCenters[i*11+3];
        const reach=src.clone().setY(0).normalize();
        const far=src.clone().addScaledVector(reach,7+rand()*9);
        far.y+=4+rand()*3;
        const mid=src.clone().lerp(far,.58);
        mid.y+=2.2*Math.sin(i);
        bCurves.push(new T.CatmullRomCurve3([src,mid,far]));
        bRadii.push([.14,.018]);
        bSegs.push(9);
        bKinds.push(2);growth.push([.78,.19]);
    }

    const colRoot=new T.Color('#e98c26');
    const colJade=new T.Color('#12e6ae');
    const colGold=new T.Color('#ffb020');
    const colAzure=new T.Color('#159bb2');
    const treeGeo=buildBranchGeometry(bCurves,bRadii,bSegs,5,(v,ci,out)=>{
        const kind=bKinds[ci];
        if(kind===0){
            out.copy(colRoot).lerp(colJade,Math.min(1,v*1.45)).lerp(ci%3===0?colGold:colAzure,Math.max(0,v-.42)*1.15);
        }else if(kind===1){
            out.copy(colJade).lerp(ci%2?colGold:colAzure,v*.74);
        }else{
            out.copy(ci%3===0?colGold:colJade).lerp(colAzure,v*.45);
        }
    },ci=>growth[ci][0]);
    // 把父枝的分叉时刻写入顶点。枝条之间共用同一个生长前沿。
    let cursor=0;
    const spine=new Float32Array(treeGeo.attributes.position.count*3),axis=V(0,0,0);
    for(let i=0;i<bSegs.length;i++){
        const [start,duration]=growth[i];
        for(let j=0;j<=bSegs[i];j++){
            const time=start+duration*j/bSegs[i];
            bCurves[i].getPoint(j/bSegs[i],axis);
            for(let k=0;k<=5;k++){
                axis.toArray(spine,cursor*3);
                treeGeo.attributes.aStage.setX(cursor++,time);
            }
        }
    }

    treeGeo.setAttribute('aSpine',new T.BufferAttribute(spine,3));
    const treeMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,blending:T.NormalBlending,
        uniforms:{uTime:clock,uFade:masterFade,uGrow:uTreeGrow,uDay:daylight,uNoise:{value:noiseTex}},
        vertexShader:`
            attribute vec3 color;
            attribute float aStage;
            attribute vec3 aSpine;
            uniform float uTime,uGrow;
            varying vec3 vColor;
            varying vec2 vUv;
            varying vec3 vPos;
            varying float vStage;
            void main(){
                vColor=color;vUv=uv;vPos=position;vStage=aStage;
                float sway=pow(uv.y,1.6);
                vec3 p=mix(aSpine,position,smoothstep(0.,.085,uGrow-aStage));
                p.x+=sin(uTime*.78+position.z*.08+position.y*.06)*sway*1.2;
                p.z+=cos(uTime*.68+position.x*.08+position.y*.05)*sway*1.2;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
            }`,
        fragmentShader:`
            uniform float uTime,uFade,uGrow,uDay;
            uniform sampler2D uNoise;
            varying vec3 vColor;
            varying vec2 vUv;
            varying vec3 vPos;
            varying float vStage;
            void main(){
                if(uFade<.005||uGrow<=vStage)discard;
                float growMask=smoothstep(0.,.036,uGrow-vStage);
                if(growMask<.005)discard;
                float growTip=exp(-pow(abs((uGrow-vStage)*16.),2.))*(1.-smoothstep(.91,1.,uGrow))*1.2;
                vec4 vn=texture2D(uNoise,vec2(vUv.x*1.5,vUv.y*2.8-uTime*.65+vPos.x*.01));
                float crackle=smoothstep(.44,.88,vn.b);
                float surge=.56+.44*sin(vUv.y*14.-uTime*3.4+vPos.x*.07);
                float tipFade=(1.-smoothstep(.86,1.,vUv.y))*(.85+.15*smoothstep(0.,.05,vUv.y))*growMask;
                float a=(.52+.37*surge+crackle*.21+growTip*.54)*tipFade*uFade*mix(.92,.74,uDay);
                if(a<.005)discard;
                vec3 col=vColor*(.74+1.32*surge)+vec3(1.0,.49,.08)*crackle*.58+vec3(1.8,1.15,.37)*growTip*.60;
                gl_FragColor=vec4(col*vec3(.90,1.,.94),clamp(a,0.,.95));
            }`
    });
    const treeMesh=new T.Mesh(treeGeo,treeMat);
    treeMesh.renderOrder=7;
    treeGroup.add(treeMesh,makeCrown(canopyCenters,clock,uTreeGrow,masterFade));

    // 3D. 260 簇树冠四芒星灵叶星丛
    const leafCount=260;
    const lGeo=new T.BufferGeometry();
    const lPos=new Float32Array(leafCount*3),lMeta=new Float32Array(leafCount*4);
    for(let i=0;i<leafCount;i++){
        const src=canopyCenters[i%canopyCenters.length];
        lPos[i*3]=src.x+(rand()-.5)*11;
        lPos[i*3+1]=src.y+(rand()-.5)*6.5;
        lPos[i*3+2]=src.z+(rand()-.5)*11;
        lMeta[i*4]=.65+rand()*1.45;
        lMeta[i*4+1]=rand()*6.283;
        lMeta[i*4+2]=rand();
        lMeta[i*4+3]=.35+rand()*.65;
    }
    lGeo.setAttribute('position',new T.BufferAttribute(lPos,3));
    lGeo.setAttribute('aMeta',new T.BufferAttribute(lMeta,4));
    const leafMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,blending:T.AdditiveBlending,
        uniforms:{uTime:clock,uFade:masterFade,uGrow:uVeilGrow,uDay:daylight},
        vertexShader:`
            attribute vec4 aMeta;
            uniform float uTime,uFade,uGrow;
            varying float vHue,vTwinkle;
            void main(){
                if(uFade<.01||uGrow<.01){gl_Position=vec4(2.,2.,2.,1.);return;}
                vHue=aMeta.z;
                vTwinkle=.55+.45*sin(uTime*2.8*aMeta.w+aMeta.y);
                vec3 p=position+vec3(sin(uTime*.7+aMeta.y)*1.1,cos(uTime*.8+aMeta.y)*.8,cos(uTime*.6+aMeta.y)*1.1);
                vec4 mv=modelViewMatrix*vec4(p,1.);
                gl_PointSize=clamp((280.*aMeta.x/max(12.,-mv.z))*uGrow,3.0,19.0);
                gl_Position=projectionMatrix*mv;
            }`,
        fragmentShader:`
            uniform float uFade,uGrow,uDay;
            varying float vHue,vTwinkle;
            void main(){
                vec2 q=gl_PointCoord*2.-1.;
                float r=length(q);if(r>1.)discard;
                float star=exp(-abs(q.x)*7.)*exp(-abs(q.y)*1.8)+exp(-abs(q.y)*7.)*exp(-abs(q.x)*1.8);
                float core=pow(1.-r,2.2);
                float glow=(core*.75+star*.48)*vTwinkle;
                vec3 c1=vec3(.16,1.62,.94);
                vec3 c2=vec3(1.70,1.22,.34);
                vec3 c3=vec3(.45,1.38,1.68);
                vec3 col=vHue<.5?c1:(vHue<.82?c2:c3);
                gl_FragColor=vec4(col,clamp(glow*uFade*uGrow*mix(.92,.68,uDay),0.,1.));
            }`
    });
    const leafMesh=new T.Points(lGeo,leafMat);
    leafMesh.frustumCulled=false;leafMesh.renderOrder=8;
    treeGroup.add(leafMesh);

    // 3E. 42 团丰盈碧金灵树云冠光雾（大幅增强灵树体量感，解决远看枝干偏细问题）
    const veilCount=42;
    const vQuad=new T.PlaneGeometry(1,1);
    const vGeo=new T.InstancedBufferGeometry();
    vGeo.index=vQuad.index;
    vGeo.setAttribute('position',vQuad.attributes.position);
    vGeo.setAttribute('uv',vQuad.attributes.uv);
    const vOrg=new Float32Array(veilCount*3),vMeta=new Float32Array(veilCount*4);
    for(let i=0;i<veilCount;i++){
        const src=canopyCenters[i%canopyCenters.length];
        vOrg[i*3]=src.x+(rand()-.5)*11;
        vOrg[i*3+1]=src.y+(rand()-.5)*6;
        vOrg[i*3+2]=src.z+(rand()-.5)*11;
        vMeta[i*4]=22+rand()*20;
        vMeta[i*4+1]=rand()*6.283;
        vMeta[i*4+2]=rand();
        vMeta[i*4+3]=rand();
    }
    vGeo.setAttribute('aOrg',new T.InstancedBufferAttribute(vOrg,3));
    vGeo.setAttribute('aMeta',new T.InstancedBufferAttribute(vMeta,4));
    vGeo.instanceCount=veilCount;

    const veilMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,blending:T.AdditiveBlending,
        uniforms:{uTime:clock,uFade:masterFade,uGrow:uVeilGrow,uDay:daylight,uNoise:{value:noiseTex}},
        vertexShader:`
            attribute vec3 aOrg;attribute vec4 aMeta;
            uniform float uTime,uGrow;
            varying vec2 vUv;varying float vHue,vSeed;
            void main(){
                vUv=uv;vHue=aMeta.z;vSeed=aMeta.w;
                vec3 c=aOrg+vec3(sin(uTime*.3+aMeta.y)*2.5,cos(uTime*.35+aMeta.y)*1.6,cos(uTime*.28+aMeta.y)*2.5);
                vec4 mv=modelViewMatrix*vec4(c,1.);
                mv.xy+=position.xy*aMeta.x*(.35+.65*uGrow);
                gl_Position=projectionMatrix*mv;
            }`,
        fragmentShader:`
            uniform float uTime,uFade,uGrow,uDay;
            uniform sampler2D uNoise;
            varying vec2 vUv;varying float vHue,vSeed;
            void main(){
                if(uFade<.005||uGrow<.005)discard;
                vec2 q=vUv*2.-1.;float r2=dot(q,q);if(r2>1.)discard;
                vec4 fn=texture2D(uNoise,vUv*.85+vec2(vSeed,vSeed*.6-uTime*.045));
                float a=pow(1.-r2,1.95)*smoothstep(.16,.80,fn.r*.7+fn.g*.3)*.030*uFade*uGrow*mix(1.0,.64,uDay);
                if(a<.004)discard;
                vec3 cJade=vec3(.08,.96,.56);
                vec3 cGold=vec3(1.12,.68,.16);
                vec3 cBlue=vec3(.18,.68,1.16);
                vec3 col=vHue<.5?mix(cJade,cGold,vHue*2.):mix(cGold,cBlue,(vHue-.5)*2.);
                gl_FragColor=vec4(col,a);
            }`
    });
    const veilMesh=new T.Mesh(vGeo,veilMat);
    veilMesh.frustumCulled=false;veilMesh.renderOrder=7;
    treeGroup.add(veilMesh);

    // 3F. 6 道更清晰神圣的放射状「天穹破云瑞光束」
    const rayMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
        uniforms:{uTime:clock,uFade:masterFade,uGrow:uVeilGrow,uDay:daylight},
        vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`
            uniform float uTime,uFade,uGrow,uDay;varying vec2 vUv;
            void main(){
                if(uFade<.005||uGrow<.01)discard;
                float x=abs(vUv.x*2.-1.);
                float beams=pow(.5+.5*sin(vUv.x*20.+uTime*.45),2.6)*.65+pow(.5+.5*sin(vUv.x*11.-uTime*.3),2.)*.35;
                float env=smoothstep(1.,.12,x)*smoothstep(0.,.20,vUv.y)*smoothstep(1.,.16,vUv.y);
                float a=env*(.30+.70*beams)*.045*uFade*uGrow*mix(1.0,.60,uDay);
                if(a<.003)discard;
                vec3 col=mix(vec3(.24,1.08,.86),vec3(1.18,.92,.50),vUv.y);
                gl_FragColor=vec4(col,a);
            }`
    });
    const rayGroup=new T.Group();
    rayGroup.position.y=vortexY+14;
    for(let i=0;i<6;i++){
        const rm=new T.Mesh(new T.PlaneGeometry(58,68),rayMat);
        rm.rotation.y=(i/6)*Math.PI;
        rm.rotation.z=(i%2?1:-1)*.15;
        rm.renderOrder=6;
        rayGroup.add(rm);
    }
    root.add(rayGroup);

    // =========================================================================
    // 4. 第三境 · 五行灵珠（金木水火土）+ 气态大气日冕 + 五气归元动态灵链
    // =========================================================================
    const orbSpecs=[
        ['金灵珠','庚金 · 锐白耀金', 9.0, 2.38, 14.5, .42, .20,  .05, '#687b9c', '#eef3ff', '#fff9d6', '#fff2ba'],
        ['木灵珠','青木 · 翡翠生机',10.6, 2.50, 18.8, .35, 1.48, -.05, '#0c603e', '#1ef088', '#d6ffa4', '#48f8a4'],
        ['水灵珠','玄水 · 沧溟湛蓝',12.2, 2.35, 23.0, .29, 2.75,  .05, '#0a4294', '#22c2ff', '#d4fbff', '#52d6ff'],
        ['火灵珠','离火 · 赤焰流丹',13.8, 2.54, 27.2, .24, 4.05, -.06, '#9c1406', '#ff5416', '#ffee94', '#ff7a36'],
        ['土灵珠','戊土 · 玄黄厚德',15.4, 2.32, 31.2, .20, 5.30,  .04, '#78460a', '#e8a228', '#fff2aa', '#f2bd52']
    ];
    const orbGeo=new T.SphereGeometry(1,28,20);
    const orbRingGeo=new T.RingGeometry(1.30,1.98,48);
    const orbs=[];

    for(const [name,desc,awakeAt,r,orbitR,speed,phase,tilt,cDeep,cMain,cBright,cPulse] of orbSpecs){
        const orbitPlane=new T.Group();
        orbitPlane.position.y=3.4;
        orbitPlane.rotation.set(tilt,0,tilt*.55);
        vortexGroup.add(orbitPlane);

        const holder=new T.Group();
        holder.name=name;
        const uAppear={value:0};
        const uTailGrow={value:0};

        // 4A. 三平面硬件纹理域扭曲内核（无极点畸变且极速渲染！）
        const oMat=new T.ShaderMaterial({
            transparent:true,
            uniforms:{
                uTime:clock,uFade:masterFade,uAppear,uNoise:{value:noiseTex},
                uDeep:{value:new T.Color(cDeep)},
                uMain:{value:new T.Color(cMain)},
                uBright:{value:new T.Color(cBright)}
            },
            vertexShader:`
                varying vec3 vObj,vNorm,vView;
                void main(){
                    vObj=position;
                    vec4 mv=modelViewMatrix*vec4(position,1.);
                    vNorm=normalize(normalMatrix*normal);
                    vView=normalize(-mv.xyz);
                    gl_Position=projectionMatrix*mv;
                }`,
            fragmentShader:`
                uniform float uTime,uFade,uAppear;
                uniform vec3 uDeep,uMain,uBright;
                uniform sampler2D uNoise;
                varying vec3 vObj,vNorm,vView;
                vec4 triSample(vec3 p,vec2 shift){
                    vec3 w=pow(abs(p),vec3(4.));w/=max(.001,w.x+w.y+w.z);
                    return texture2D(uNoise,p.zy*.65+shift)*w.x
                          +texture2D(uNoise,p.xz*.65+shift)*w.y
                          +texture2D(uNoise,p.xy*.65+shift)*w.z;
                }
                void main(){
                    float vis=uFade*uAppear;
                    if(vis<.01)discard;
                    vec3 p=normalize(vObj);
                    vec4 q=triSample(p,vec2(uTime*.08,-uTime*.06));
                    vec4 f=triSample(normalize(p+(q.rgb-.5)*.55),vec2(-uTime*.05,uTime*.07));
                    float fissure=smoothstep(.42,.88,f.b*.72+q.b*.42);
                    float ndv=clamp(dot(normalize(vNorm),normalize(vView)),0.,1.);
                    float fresnel=pow(1.-ndv,2.0);
                    vec3 col=mix(uDeep,uMain,smoothstep(.12,.72,f.r));
                    col=mix(col,uBright,clamp(fissure*.43+fresnel*.74,0.,1.));
                    float flash=(1.-smoothstep(0.,.65,uAppear))*1.8;
                    col=col*(1.15+.55*fresnel)+uBright*(fissure*.54+flash);
                    gl_FragColor=vec4(col,clamp(vis,0.,1.));
                }`
        });
        const sphere=new T.Mesh(orbGeo,oMat);
        sphere.scale.setScalar(r);
        holder.add(sphere);

        // 4B. 1.20× 气态大气日冕外球壳
        const atmoMat=new T.ShaderMaterial({
            transparent:true,depthWrite:false,side:T.FrontSide,blending:T.AdditiveBlending,
            uniforms:{
                uTime:clock,uFade:masterFade,uAppear,uNoise:{value:noiseTex},
                uColA:{value:new T.Color(cMain)},uColB:{value:new T.Color(cBright)}
            },
            vertexShader:`
                varying vec3 vObj,vNorm,vView;
                void main(){
                    vObj=position;
                    vec4 mv=modelViewMatrix*vec4(position,1.);
                    vNorm=normalize(normalMatrix*normal);
                    vView=normalize(-mv.xyz);
                    gl_Position=projectionMatrix*mv;
                }`,
            fragmentShader:`
                uniform float uTime,uFade,uAppear;uniform vec3 uColA,uColB;uniform sampler2D uNoise;
                varying vec3 vObj,vNorm,vView;
                void main(){
                    float vis=uFade*uAppear;
                    if(vis<.01)discard;
                    float ndv=clamp(dot(normalize(vNorm),normalize(vView)),0.,1.);
                    float rim=pow(1.-ndv,2.5)*smoothstep(0.,.28,ndv);
                    vec3 p=normalize(vObj);
                    float swirl=texture2D(uNoise,vec2(atan(p.z,p.x)*.45+uTime*.14,p.y*.85-uTime*.10)).r;
                    float a=rim*(.45+.92*swirl)*vis;
                    if(a<.005)discard;
                    vec3 col=mix(uColA,uColB,swirl)*1.72;
                    gl_FragColor=vec4(col,clamp(a,0.,.94));
                }`
        });
        const atmoShell=new T.Mesh(orbGeo,atmoMat);
        atmoShell.scale.setScalar(r*1.20);
        atmoShell.renderOrder=8;
        holder.add(atmoShell);

        // 4C. 噪声侵蚀旋转护珠星环
        const rMat=new T.ShaderMaterial({
            transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
            uniforms:{uTime:clock,uFade:masterFade,uAppear,uNoise:{value:noiseTex},uColA:{value:new T.Color(cMain)},uColB:{value:new T.Color(cBright)}},
            vertexShader:`varying vec2 vP;void main(){vP=position.xy/1.98;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
            fragmentShader:`
                uniform float uTime,uFade,uAppear;uniform vec3 uColA,uColB;uniform sampler2D uNoise;varying vec2 vP;
                void main(){
                    float vis=uFade*uAppear;
                    if(vis<.01)discard;
                    float d=length(vP);float a=atan(vP.y,vP.x);
                    float env=smoothstep(.65,.78,d)*smoothstep(1.,.78,d);
                    float er=texture2D(uNoise,vec2(a*.5+uTime*.22,d*1.8)).r;
                    float wave=(.42+.58*sin(a*3.+uTime*3.2))*smoothstep(.24,.78,er);
                    vec3 col=mix(uColA,uColB,wave)*1.78;
                    gl_FragColor=vec4(col,env*wave*.88*vis);
                }`
        });
        const haloRing=new T.Mesh(orbRingGeo,rMat);
        haloRing.scale.setScalar(r);
        haloRing.rotation.set(Math.PI*.42,tilt*4,0);
        haloRing.renderOrder=8;
        holder.add(haloRing);

        const corona=new T.Sprite(new T.SpriteMaterial({
            map:haloTex,color:cMain,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending
        }));
        corona.scale.setScalar(r*5.6);corona.renderOrder=8;
        holder.add(corona);

        // 4D. 92° 加长脉动能量彗尾弧带
        const tailPts=[];
        for(let k=0;k<=20;k++){
            const backA=-(k/20)*1.62;
            tailPts.push(V(Math.cos(backA)*orbitR,0,Math.sin(backA)*orbitR));
        }
        const tailGeo=buildBranchGeometry([new T.CatmullRomCurve3(tailPts)],[[r*.62,.05]],[24],5,(v,_,out)=>{
            out.set(cBright).lerp(new T.Color(cMain),v);
        });
        const tailMat=new T.ShaderMaterial({
            transparent:true,depthWrite:false,blending:T.AdditiveBlending,
            uniforms:{uTime:clock,uFade:masterFade,uTailGrow,uNoise:{value:noiseTex}},
            vertexShader:`attribute vec3 color;varying vec3 vColor;varying vec2 vUv;void main(){vColor=color;vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
            fragmentShader:`
                uniform float uTime,uFade,uTailGrow;uniform sampler2D uNoise;varying vec3 vColor;varying vec2 vUv;
                void main(){
                    if(uFade<.01||uTailGrow<.01)discard;
                    float clip=smoothstep(uTailGrow+.02,max(0.,uTailGrow-.18),vUv.y);
                    if(clip<.01)discard;
                    float streak=.62+.38*texture2D(uNoise,vec2(vUv.x,vUv.y*2.2-uTime*.55)).b;
                    float fade=pow(1.-vUv.y,1.35)*smoothstep(0.,.05,vUv.y)*clip*streak;
                    gl_FragColor=vec4(vColor*(1.68+.55*(1.-vUv.y)),clamp(fade*.95*uFade,0.,1.));
                }`
        });
        const tailMesh=new T.Mesh(tailGeo,tailMat);
        tailMesh.renderOrder=7;
        orbitPlane.add(tailMesh);

        // 4E. 「五气归元灵链」：沿径向拱起连接该灵珠与中心元婴金莲光核的动态能量弧（随轨道旋转精准锁定！）
        const linkPts=[];
        for(let k=0;k<=14;k++){
            const u=k/14;
            const x=T.MathUtils.lerp(orbitR,0,u);
            const arch=Math.sin(u*Math.PI)*(3.2+orbitR*.12);
            const curveZ=Math.sin(u*Math.PI*1.5)*2.2;
            linkPts.push(V(x,arch-u*1.1,curveZ));
        }
        const linkGeo=buildBranchGeometry([new T.CatmullRomCurve3(linkPts)],[[.24,.42]],[18],4,(v,_,out)=>{
            out.set(cMain).lerp(new T.Color(cBright),v);
        });
        const linkMat=new T.ShaderMaterial({
            transparent:true,depthWrite:false,blending:T.AdditiveBlending,
            uniforms:{uTime:clock,uFade:masterFade,uLink:uLinkGrow,uNoise:{value:noiseTex}},
            vertexShader:`attribute vec3 color;varying vec3 vColor;varying vec2 vUv;void main(){vColor=color;vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
            fragmentShader:`
                uniform float uTime,uFade,uLink;uniform sampler2D uNoise;varying vec3 vColor;varying vec2 vUv;
                void main(){
                    if(uFade<.01||uLink<.01)discard;
                    float clip=smoothstep(uLink+.02,max(0.,uLink-.20),vUv.y);
                    if(clip<.01)discard;
                    float bolt=texture2D(uNoise,vec2(vUv.x*1.5,vUv.y*2.4-uTime*1.2)).b;
                    float env=sin(vUv.y*3.14159265)*clip;
                    float a=(.38+.75*bolt)*env*uFade;
                    gl_FragColor=vec4(vColor*(1.45+1.1*bolt),clamp(a,0.,.95));
                }`
        });
        const linkMesh=new T.Mesh(linkGeo,linkMat);
        linkMesh.renderOrder=8;
        orbitPlane.add(linkMesh);

        orbitPlane.add(holder);
        orbs.push({name,desc,awakeAt,cPulse,r,orbitPlane,holder,sphere,atmoShell,haloRing,corona,tailMesh,linkMesh,uAppear,uTailGrow,orbitR,speed,phase});
    }

    // =========================================================================
    // 5. 旋涡星尘与飞升灵片（480 粒 GPU 粒子，星芒闪耀）
    // =========================================================================
    const pCount=480;
    const pGeo=new T.BufferGeometry();
    const pPos=new Float32Array(pCount*3);
    const pMeta=new Float32Array(pCount*4);
    for(let i=0;i<pCount;i++){
        const isVortex=i<280;
        pPos[i*3]=isVortex?1:0;
        pPos[i*3+1]=isVortex?(vortexY+(rand()-.5)*7.5):(2+rand()*68);
        pPos[i*3+2]=rand()*6.283;
        pMeta[i*4]=isVortex?(7+rand()*31):(1.8+rand()*10.);
        pMeta[i*4+1]=isVortex?(.35+rand()*.68):(.08+rand()*.10);
        pMeta[i*4+2]=rand()*6.283;
        pMeta[i*4+3]=rand();
    }
    pGeo.setAttribute('position',new T.BufferAttribute(pPos,3));
    pGeo.setAttribute('aMeta',new T.BufferAttribute(pMeta,4));
    const pMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,blending:T.AdditiveBlending,
        uniforms:{uTime:clock,uFade:masterFade,uPillar:uPillarGrow,uVortex:uVortexGrow,uTree:uTreeGrow,uDay:daylight},
        vertexShader:`
            attribute vec4 aMeta;
            uniform float uTime,uFade,uPillar,uVortex,uTree;
            varying float vHue,vFade;
            void main(){
                if(uFade<.01){gl_Position=vec4(2.,2.,2.,1.);return;}
                vHue=aMeta.w;
                vec3 p;
                if(position.x>.5){
                    if(uVortex<.02){gl_Position=vec4(2.,2.,2.,1.);return;}
                    float a=position.z+uTime*aMeta.y;
                    float r=aMeta.x*(.22+.78*uVortex)+sin(uTime*.9+aMeta.z)*1.6;
                    p=vec3(cos(a)*r,position.y+sin(a*2.+uTime)*1.4,sin(a)*r);
                    vFade=(.65+.35*sin(uTime*3.5+aMeta.z))*uVortex;
                }else{
                    if(uPillar<.02){gl_Position=vec4(2.,2.,2.,1.);return;}
                    float life=fract(position.y/68.+uTime*aMeta.y);
                    float maxH=68.*uPillar;
                    float a=position.z+life*9.+uTime*.6;
                    float spread=aMeta.x*(.30+pow(life,1.8)*(1.0+3.0*uTree));
                    p=vec3(cos(a)*spread,life*maxH,sin(a)*spread);
                    vFade=sin(life*3.14159265)*uPillar;
                }
                vec4 mv=modelViewMatrix*vec4(p,1.);
                gl_PointSize=clamp((210./max(8.,-mv.z))*(.65+.55*vFade),2.2,11.0);
                gl_Position=projectionMatrix*mv;
            }`,
        fragmentShader:`
            uniform float uFade,uDay;
            varying float vHue,vFade;
            void main(){
                vec2 q=gl_PointCoord*2.-1.;
                float d=length(q);if(d>1.)discard;
                float g=pow(1.-d,2.1)+exp(-abs(q.x)*8.)*exp(-abs(q.y)*2.2)*.35+exp(-abs(q.y)*8.)*exp(-abs(q.x)*2.2)*.35;
                vec3 c1=vec3(.32,1.35,1.28);
                vec3 c2=vec3(1.55,1.18,.48);
                vec3 c3=vec3(.55,1.02,1.55);
                vec3 col=vHue<.45?c1:(vHue<.8?c2:c3);
                gl_FragColor=vec4(col,clamp(g*vFade*uFade*mix(.95,.68,uDay),0.,1.));
            }`
    });
    const particles=new T.Points(pGeo,pMat);
    particles.frustumCulled=false;particles.renderOrder=8;
    root.add(particles);

    // =========================================================================
    // 6. 第五境 · 双重环峰七彩仙晕（主虹霓环 + 外围微光副晕）
    // =========================================================================
    const skyHaloMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
        uniforms:{uTime:clock,uFade:masterFade,uGrow:uHaloGrow,uDay:daylight},
        vertexShader:`varying vec2 vP;void main(){vP=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`
            uniform float uTime,uFade,uGrow,uDay;varying vec2 vP;
            void main(){
                if(uFade<.01||uGrow<.01)discard;
                float r=length(vP);if(r<.64||r>1.)discard;
                float mainU=clamp((r-.68)/.24,0.,1.);
                float mainEnv=pow(sin(mainU*3.14159265),1.6)*step(.68,r)*step(r,.92);
                float subEnv=exp(-pow((r-.95)*46.,2.))*.45;
                float yEnv=smoothstep(-.38,.25,vP.y);
                vec3 col=mix(vec3(.28,.85,1.18),vec3(.22,1.12,.74),smoothstep(0.,.42,mainU));
                col=mix(col,vec3(1.22,.86,.42),smoothstep(.35,.75,mainU));
                col=mix(col,vec3(.98,.52,1.04),smoothstep(.70,1.0,mainU));
                float shimmer=.80+.20*sin(atan(vP.y,vP.x)*8.+uTime*.8);
                float a=(mainEnv*.54+subEnv)*yEnv*shimmer*.19*uFade*uGrow*mix(1.0,.82,uDay);
                if(a<.004)discard;
                gl_FragColor=vec4(col,a);
            }`
    });
    const skyHalo=new T.Mesh(new T.PlaneGeometry(142,142),skyHaloMat);
    skyHalo.position.set(0,18,0);
    skyHalo.renderOrder=6;
    root.add(skyHalo);

    const worldTmp=new T.Vector3();
    const skyCol1=new T.Color('#5ce4ff'),skyCol2=new T.Color('#ffb848'),skyCol3=new T.Color('#28f29c');

    function replay(){
        enabled=true;targetFade=1;
        ritualTime=0;started=true;
        firedMilestones.clear();
        uPillarGrow.value=0;uVortexGrow.value=0;uLinkGrow.value=0;uTreeGrow.value=0;uVeilGrow.value=0;uHaloGrow.value=0;
        for(const o of orbs){o.uAppear.value=0;o.uTailGrow.value=0;o.holder.visible=false;o.tailMesh.visible=false;o.linkMesh.visible=false;}
    }

    return {
        root,
        omissions:[root],
        duration:RITUAL_DURATION,
        isEnabled:()=>enabled,
        getTime:()=>ritualTime,
        snapshot:()=>({enabled,targetFade,ritualTime,started,fade:masterFade.value,marks:[...firedMilestones]}),
        restore(state){
            ({enabled,targetFade,ritualTime,started}=state);
            masterFade.value=state.fade;
            firedMilestones.clear();
            for(const key of state.marks)firedMilestones.add(key);
        },
        isComplete:()=>ritualTime>=RITUAL_DURATION,
        getStage:()=>ritualTime<4.5?1:(ritualTime<9.0?2:(ritualTime<17.5?3:(ritualTime<23.0?4:5))),
        replay,
        setEnabled(on){
            enabled=!!on;
            targetFade=enabled?1:0;
            if(enabled&&!started)replay();
        },
        setPreset(preset){
            daylight.value=preset.id==='night'?.24:(preset.id==='dusk'?.72:1.0);
            duskMix.value=preset.id==='dusk'?1.0:0.0;
        },
        update(t,dt,camera,onEvent,shotTime=null){
            if(shotTime!==null){t=shotTime;masterFade.value=1;}
            clock.value=t;
            const cut=(shotTime!==null && t-ritualTime>5) || dt>5;
            if(!enabled)ritualTime+=dt;
            masterFade.value+=(targetFade-masterFade.value)*Math.min(1,dt*2.6);
            const active=masterFade.value>.004;
            root.visible=active;
            if(!active)return;

            if(enabled){
                if(!started){started=true;ritualTime=0;firedMilestones.clear();}
                ritualTime=shotTime??(ritualTime+dt);
            }
            const rt=ritualTime;

            const pGrow=easeOut(rt/4.2);
            const vGrow=easeInOut((rt-4.5)/4.2);
            const linkG=easeInOut((rt-16.4)/1.6); // 五颗灵珠齐聚后即刻射出五气归元灵链引爆灵树！
            const tGrow=easeInOut((rt-17.5)/5.2);
            const veilG=easeInOut((rt-19.6)/3.6);
            const haloG=easeOut((rt-23.0)/3.2);

            uPillarGrow.value=pGrow;
            uVortexGrow.value=vGrow;
            uLinkGrow.value=linkG;
            uTreeGrow.value=tGrow;
            uVeilGrow.value=veilG;
            uHaloGrow.value=haloG;
            const surge=Math.exp(-(((rt-23.25)/.66)**2));
            const beam=.96-.84*tGrow+.17*surge;
            pillarCore.material.uniforms.uAlpha.value=.74*beam;
            pillarMid.material.uniforms.uAlpha.value=.42*beam;
            pillarOuter.material.uniforms.uAlpha.value=.19*beam;
            helixMesh.scale.x=helixMesh.scale.z=.96-.67*tGrow;
            helixMesh.scale.y=1-.65*tGrow;

            const emit=(key,payload)=>{
                if(firedMilestones.has(key))return;
                firedMilestones.add(key);
                if(!cut||payload.stage===4)onEvent?.(payload);
            };
            if(rt>=.15)emit('s1',{type:'stage',stage:1,title:'第一境 · 灵气倒灌',caption:'天地灵气汇聚主峰，通天光柱破云冲霄',worldPos:V(-5,38,-15.5),color:'#7cf6ff',maxR:26,shock:.018});
            if(rt>=4.55)emit('s2',{type:'stage',stage:2,title:'第二境 · 星河成涡',caption:'九天八卦星阵与太虚旋涡凌空舒展',worldPos:V(-5,56.5,-15.5),color:'#ffca58',maxR:36,shock:.022});
            if(rt>=16.45)emit('s3b',{type:'stage',stage:3,title:'五气归元 · 金莲盛放',caption:'金木水火土五道灵链汇聚元婴金莲光核',worldPos:V(-5,58.5,-15.5),color:'#ffe27a',maxR:32,shock:.020});
            if(rt>=17.55)emit('s4',{type:'stage',stage:4,title:'第四境 · 灵树破云',caption:'五行合道生造化，遮天分形灵树冲天绽放',worldPos:V(-5,64,-15.5),color:'#30f29c',maxR:40,shock:.026});
            if(rt>=23.05)emit('s5',{type:'stage',stage:5,title:'第五境 · 结婴大成',caption:'元婴初成，双重七彩仙晕映照沧溟诸峰',worldPos:V(-5,56.5,-15.5),color:'#ffe48c',maxR:48,shock:.030});

            if(camera)skyHalo.quaternion.copy(camera.quaternion);
            skyHalo.scale.setScalar(.70+.17*haloG);
            rayGroup.rotation.y=t*.08;
            helixMesh.rotation.y=t*.45;

            skyRuneDisk.rotation.z=-t*.24;
            lotusGroup.rotation.y=t*.36;
            // 金莲花瓣随五气归元由含苞缓缓怒放
            const bloomOpen=.35+.58*linkG;
            for(const lp of lotusPetals){
                lp.pm.rotation.x=-(lp.layer===0?.42+bloomOpen*.45:.68+bloomOpen*.52);
            }
            nascentCore.rotation.y=-t*1.1;nascentCore.rotation.x=t*.65;
            nascentCore.scale.setScalar((.45+.75*linkG)*(.92+.08*Math.sin(t*4.5)));
            nascentCoreMat.opacity=(.25*vGrow+.72*linkG)*masterFade.value;

            arcMesh.rotation.y=t*.44;
            arcMesh.scale.setScalar(.22+.78*vGrow);

            for(let idx=0;idx<orbs.length;idx++){
                const o=orbs[idx];
                const raw=(rt-o.awakeAt)/1.35;
                const vis=clamp01(raw);
                const tailG=easeOut((rt-(o.awakeAt+.35))/1.45);
                o.uAppear.value=vis;
                o.uTailGrow.value=tailG;
                o.holder.visible=vis>.005;
                o.tailMesh.visible=tailG>.005;
                o.linkMesh.visible=linkG>.01&&vis>.5;

                const a=t*o.speed+o.phase;
                o.holder.position.set(Math.cos(a)*o.orbitR,0,Math.sin(a)*o.orbitR);
                const popScale=vis<.999?easeOutBack(vis):1.0;
                o.holder.scale.setScalar(Math.max(.001,popScale));
                o.sphere.rotation.y=t*.68+o.phase;
                o.atmoShell.rotation.y=-t*.45+o.phase;
                o.haloRing.rotation.z=t*1.5+o.phase;
                o.tailMesh.rotation.y=-a;
                o.linkMesh.rotation.y=-a;

                const igniteFlash=vis>0?Math.exp(-Math.pow((raw-.25)*3.5,2.))*1.25:0;
                o.corona.material.opacity=Math.min(1,(.32+.14*Math.sin(t*3.2+o.phase)+igniteFlash)*vis*masterFade.value);
                o.corona.scale.setScalar(o.r*(5.4+3.0*igniteFlash));

                if(rt>=o.awakeAt){
                    o.holder.getWorldPosition(worldTmp);
                    emit('orb_'+idx,{
                        type:'orb',stage:3,orbIndex:idx,
                        title:`第三境 · 五行凝珠（${o.name}）`,
                        caption:`${o.desc} — 金木水火土五气逐一凝结`,
                        worldPos:worldTmp.clone(),color:o.cPulse,maxR:15,shock:.012
                    });
                }
            }

            // 天地异象动态全城照山光源：随五境演变将冰蓝 → 熔金 → 翡翠金辉实时投射到山峰屋檐
            const pulse=.88+.12*Math.sin(t*2.8);
            baseGlow.material.opacity=.39*pGrow*masterFade.value*pulse;
            hubGlow.material.opacity=(.12*pGrow+.14*vGrow+.08*linkG+.36*surge)*masterFade.value*pulse;
            pillarLight.intensity=(10*pGrow+22*vGrow+18*surge)*masterFade.value*pulse;
            skyCastLight.color.copy(skyCol1).lerp(skyCol2,vGrow).lerp(skyCol3,tGrow*.72);
            skyCastLight.intensity=(15*vGrow+43*tGrow+12*haloG+68*surge)*masterFade.value*pulse*(1.35-.65*daylight.value);
        }
    };
}

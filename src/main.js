import {brokenCapes} from './broken-capes.js';
import {cloudWindow} from './cloud-window.js';
import {courtyardBamboo,windPine} from './coastal-plants.js';
import {lightWendao} from './wendao-hall.js';
import {buildTideBridge,onBridgeApproach} from './tide-bridge.js';
import {terrainSurfaces} from './geology.js';
import {captureBridgeReflection,rainStoneState} from './rain-stone.js';
import {courtyardWalk} from './courtyard-walk.js';
import {walkPose,walkDuration} from './sect-walk.js';
import {sectDisciples} from './sect-disciples.js';
import {renderProfile} from './render-profile.js';
import {eastFalls} from './east-falls.js';
import {shapeCoast} from './coast-range.js';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {SMAAPass} from 'three/addons/postprocessing/SMAAPass.js';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {coastalEnvironment,cloudShadows} from './coastal-light.js';
import {oceanGrid} from './bay-spectrum.js';
import {dressWater} from './tidal-water.js';
import {V,R,random,createWorld,materials,cliff,vegetation} from './world.js';
import {enrichTerrain} from './detail.js';
import {contactPass} from './contact.js';
import {dressRock} from './ridge-relief.js';
import {plantRidgeForests} from './ridge-forest.js';
import {seededRockMaps} from './strata-noise.js';
import {addMountain,buildFootings,dwellings,plantSlopes,ground} from './mountain-city.js';
import {buildSect} from './sect-architecture.js';
import {swordCourt} from './sword-court.js';
import {buildWeather} from './weather.js';
import {sunVector,skyPresets} from './painted-sky.js';
import {plantGroom} from './plant-groom.js';
import {groomIslets} from './garden-floor.js';
import {plantHeadland} from './headland.js';
import {buildHarbor} from './harbor.js';
import {kunSea} from './kun-sea.js';
import {replayFrom,voyagePhase} from './kun-voyage.js';
import {createKun} from './sky-kun.js';
import {growCliffGardens} from './ecology.js';
import {createSoundscape} from './soundscape.js';
import {createSectAtmosphere} from './sect-atmosphere.js';
import {createKunCloudTrail} from './kun-cloud-trail.js';
import {createRainWeather} from './rain-weather.js';
import {goldenRaptor} from './golden-raptor.js';
import {createGuardianShots,guardianDuration} from './guardian-flight.js';
import {createCinematicTour} from './cinematic-tour.js';
import {buildAAAWorld} from './aaa-world.js';
import {createAAALivingWorld} from './aaa-living.js';
import {createAAASpectacle} from './aaa-spectacle.js';
import {createSwordFlight} from './sword-flight.js';
import {createXianAura} from './xian-aura.js';
import {createCelestialPhenomenon} from './celestial-phenomenon.js';
import {causticsState} from './water-caustics.js';

const loadStageEl=document.querySelector('#load-stage');
const loadBarEl=document.querySelector('#load-bar');
const loadPctEl=document.querySelector('#load-pct');
function setProgress(pct,text){
    if(loadStageEl&&text)loadStageEl.textContent=text;
    if(loadBarEl)loadBarEl.style.width=`${pct}%`;
    if(loadPctEl)loadPctEl.textContent=`${Math.round(pct)}%`;
}
const yieldFrame=()=>new Promise(r=>requestAnimationFrame(()=>r()));

setProgress(8,'初启画卷，凝练沧溟山势');
await yieldFrame();
await yieldFrame();

const dayPreset=skyPresets.day;
const scene=new T.Scene();scene.fog=new T.Fog(dayPreset.fogColor,145,480);
const camera=new T.PerspectiveCamera(42,innerWidth/innerHeight,.2,2200);
const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
const profile=renderProfile(renderer);
renderer.setPixelRatio(Math.min(devicePixelRatio*2,2));renderer.setSize(innerWidth,innerHeight);
// 启用 Three.js AgX 现代电影级色调映射（UE5 / Blender 4 3A 写实标准，高光自然滚降不偏橘发干）
renderer.toneMapping=T.AgXToneMapping;renderer.toneMappingExposure=dayPreset.exposure;
renderer.info.autoReset=false;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
document.querySelector('#stage').appendChild(renderer.domElement);

// 三组主光：保留可动态调节的引用以支持三时辰天光切换
const hemi=new T.HemisphereLight(dayPreset.hemiSky,dayPreset.hemiGround,dayPreset.hemiIntensity);
scene.add(hemi);
// 海面与开阔天空的回光照进朝海的檐廊。
const seaFill=new T.DirectionalLight(dayPreset.seaFillColor,dayPreset.seaFillIntensity);
seaFill.position.set(.52,.43,1.0);scene.add(seaFill);
const sun=new T.DirectionalLight(dayPreset.sunColor,dayPreset.sunIntensity);
sun.position.copy(sunVector).multiplyScalar(115);sun.castShadow=true;
sun.shadow.mapSize.set(4096,4096);
Object.assign(sun.shadow.camera,{left:-78,right:78,top:85,bottom:-71,near:1,far:235});
sun.shadow.bias=-.00016;sun.shadow.normalBias=.037;scene.add(sun);

const sky=new T.Mesh(new T.SphereGeometry(1800,48,32),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{sun:{value:V(-.62,.43,-.65).normalize()}},vertexShader:'varying vec3 dir;void main(){dir=position;vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=clip.xyww;}',fragmentShader:`varying vec3 dir;uniform vec3 sun;void main(){vec3 d=normalize(dir);float h=max(d.y,0.);vec3 c=mix(vec3(.42,.62,.68),vec3(.065,.22,.36),pow(h,.6));float glow=pow(max(dot(d,sun),0.),14.);c+=vec3(.64,.37,.13)*glow;float disc=smoothstep(.9991,.9994,dot(d,sun));c=mix(c,vec3(3.,2.5,1.6),disc);gl_FragColor=vec4(c,1.);}`}));
sky.frustumCulled=false;scene.add(sky);

setProgress(22,'雕琢岩层纹理与东海山脊');
await yieldFrame();

const world=createWorld(scene),mat=materials(),groom=plantGroom(scene),plants=vegetation(world,groom);
Object.assign(mat.rock,seededRockMaps({DataTexture:T.DataTexture,LinearFilter:T.LinearFilter,LinearMipmapLinearFilter:T.LinearMipmapLinearFilter,RepeatWrapping:T.RepeatWrapping,SRGBColorSpace:T.SRGBColorSpace,Vector2:T.Vector2}));
mat.rock.color.set(0xffffff);
addMountain(world,mat);
shapeCoast(scene,world,mat,groom);
const cliffStands=brokenCapes(world,mat,groom);

setProgress(42,'筑起听澜山门、问道殿与石桥');
await yieldFrame();

buildFootings(world,mat);
const sect=buildSect(world,mat,dwellings,scene);lightWendao(scene);
// 前景花园岩体注册之后，桥台按实际岸壁三角面埋脚。
cliff(world,mat.rock,-16,-3,62,20,13,23,1.4);
buildTideBridge(world,mat,ground,terrainSurfaces.at(-1));
const animateCourt=swordCourt(scene,world,mat,sect);
animateCourt.setPreset?.(dayPreset);
for(const p of [[-35,-2,40,8,10,6,1],[34,-2,32,11,8,9,1],[-42,-3,66,8,9,12,1]])cliff(world,mat.rock,...p);

setProgress(58,'栽植崖松竹影与临海栈道');
await yieldFrame();

// 植物扎根在明确的庭院和山体平台上。
for(const [x,y,z] of [[-30,10,63],[-30,10,57],[-24,10,55],[-26,10,72],[-13,10,66.8],[-5,10,69],[-2,10,63],[-33,7,40],[31,6,33],[37,6,29]])windPine(world,groom,x,y-.25,z,R(.84,1.35),2.77+.27*Math.sin(z));
for(let i=0;i<18;i++){let aa=R(0,Math.PI*2),rr=R(9,13);const x=-15+Math.cos(aa)*rr,z=62+Math.sin(aa)*rr;if(Math.hypot(x+22,z-63)>5.55&&!onBridgeApproach(x,z,.75))plants.tree(x,10,z,R(.35,.65),i%3?0:1);}
const ridgeTrees=plantSlopes(plants);
// 西侧栈道从宫后山肩通向古亭，隔段把支撑落到岩面。
const walk=[V(-34.2,43,-22),V(-32.9,40.9,-24.8),V(-30.5,37.8,-27.1),
    V(-17.85,27.4,-29.4),V(-15.9,27.25,-27.8)];
for(let j=1;j<walk.length;j++){
    const start=walk[j-1],end=walk[j],n=Math.ceil(start.distanceTo(end)/.38);
    const angle=Math.atan2(end.x-start.x,end.z-start.z),side=V(Math.cos(angle),0,-Math.sin(angle));
    const deck=t=>{
        const p=start.clone().lerp(end,t);
        if(j===3)p.y-=1.25*4*t*(1-t);
        p.y=Math.max(p.y,ground(p.x,p.z)+.13);return p;
    };
    for(let i=0;i<n;i++){
        const t=i/n,p=deck(t),next=deck((i+1)/n);
        world.box(1.75,.16,.48,mat.wood,p,angle);
        for(const sign of [-1,1]){
            const at=p.clone().addScaledVector(side,sign*.82),q=next.clone().addScaledVector(side,sign*.82);
            const post=(j===3?1.75-.76*Math.sin(Math.PI*t):.92);
            if(i%3===0)world.beam(at,at.clone().add(V(0,post,0)),.051,mat.wood);
            if(!(j===3&&sign<0&&Math.abs(p.x+19.7)<1.02))world.beam(at.clone().add(V(0,post,0)),q.add(V(0,j===3?1.75-.76*Math.sin(Math.PI*(i+1)/n):.92,0)),.051,mat.wood);
            if(i===0&&j!==4)world.beam(V(at.x,Math.min(ground(at.x,at.z),at.y)-.2,at.z),at,.17,mat.stone);
        }
    }
}
courtyardBamboo(world,groom);
groomIslets(groom);plantHeadland(scene,world,mat,groom);
const cliffGardenCount=ridgeTrees+growCliffGardens(plants);enrichTerrain(scene,world,mat,plants);const sailTide=buildHarbor(scene,world,mat);
const aaaWorld=buildAAAWorld(scene,world,mat,sect,groom);
aaaWorld.setPreset(dayPreset);
const forestSoil=plantRidgeForests(scene,world,groom,cliffStands);
dressRock(mat.rock,forestSoil);
plants.flush();world.flush();

setProgress(74,'汇聚潮汐波谱与实时海面反射');
await yieldFrame();

// 反射纹理按画质档位自适应（极致 1024 / 均衡 768 / 流畅 512），兼顾海面波纹倒影细腻度与高帧率
const water=new Reflector(oceanGrid(),{textureWidth:1024,textureHeight:1024,clipBias:.01,color:'#6e9dae',multisample:0});
water.rotation.x=-Math.PI/2;water.position.y=.12;
const swell=dressWater(water,scene,mat.rock,sunVector);
scene.add(water);const reflect=water.onBeforeRender.bind(water);water.onBeforeRender=()=>{};

const updateDisciples=sectDisciples(scene);
const sectAtmo=createSectAtmosphere(scene);

setProgress(86,'烘焙积云天光与护山灵鲲');
await yieldFrame();

const weather=await buildWeather(scene,sky,renderer);const {cloudmap}=weather;water.material.uniforms.panorama={value:weather.panorama};
const kun=createKun(scene),seaAction=kunSea(scene,water,kun,swell);
const kunTrail=createKunCloudTrail(scene,kun);
const rainWeather=createRainWeather(scene);
const livingWorld=createAAALivingWorld(scene,water,swell,mat.rock);
livingWorld.setPreset(dayPreset);
const spectacle=createAAASpectacle(scene);
spectacle.setPreset(dayPreset);
const xianAura=createXianAura(scene,mat,sect);
xianAura.setPreset(dayPreset);
const celestial=createCelestialPhenomenon(scene);
celestial.setPreset(dayPreset);
const guardian=goldenRaptor(scene);
const guardianShot=createGuardianShots();
let guardianSession=null,scriptedTime=null;
function lightGuardian(t,dt,callback,at=null){
    celestial.update(t,dt,camera,callback,at);
    const flight=at??celestial.getTime();
    const pulse=celestial.isEnabled()?Math.exp(-(((flight-23.25)/.66)**2)):0;
    guardian.update(flight,pulse);
    if(guardian.root.position.y<32&&camera.position.distanceToSquared(guardian.root.position)<70*70)
        renderer.shadowMap.needsUpdate=true;
}
const swordFlight=createSwordFlight(scene);
let outdoor=coastalEnvironment(renderer,weather.panorama);
scene.environment=outdoor.texture;scene.environmentIntensity=dayPreset.envIntensity;

const updateEastFalls=eastFalls(scene,swell,weather.panorama);
// 西峰细流沿原有山沟入海。
const fallMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{time:{value:0}},vertexShader:'varying vec2 uvv;void main(){uvv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec2 uvv;uniform float time;void main(){float lines=sin(uvv.x*119.+sin(uvv.y*17.+time+uvv.x*9.)*3.6+sin(uvv.x*39.)*3.)*.5+.5;float flow=sin(uvv.y*90.+time*8.+uvv.x*15.)*.5+.5;float edge=smoothstep(0.,.13,uvv.x)*smoothstep(0.,.13,1.-uvv.x);float alpha=edge*(.12+pow(lines,3.)*.23+flow*.08);gl_FragColor=vec4(mix(vec3(.42,.69,.72),vec3(.91,.97,.89),lines*.6+flow*.2),alpha);}`});
const streams=[
    {width:1.15,path:[[-39,-15],[-41.4,-13.5],[-44.1,-10],[-45.1,-7.5],[-44.8,-4.5],[-43.7,-1],[-43.5,4],[-41,9]]}
];
for(const {width,path} of streams){
    const curve=new T.CatmullRomCurve3(path.map(([x,z])=>V(x,0,z))),rows=90,cols=10;
    const pos=[],uv=[],idx=[];let mouth;
    for(let j=0;j<=rows;j++){
        const t=j/rows,p=curve.getPointAt(t),dir=curve.getTangentAt(t),normal=V(dir.z,0,-dir.x);
        const breadth=width*(.16+.84*T.MathUtils.smoothstep(t,0,.12))*(1+.14*Math.sin(t*23));
        const centerY=ground(p.x,p.z),finish=centerY<.12;
        for(let i=0;i<=cols;i++){
            const u=i/cols,q=p.clone().addScaledVector(normal,(u-.5)*breadth);
            const h=ground(q.x,q.z);
            pos.push(q.x,Math.max(.17,h+.11+.035*Math.sin(u*13+t*11)),q.z);uv.push(u,1-t);
            if(i<cols&&j>0){const k=j*(cols+1)+i;idx.push(k,k-cols-1,k+1,k+1,k-cols-1,k-cols);}
        }
        mouth=p;if(finish)break;
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
    scene.add(new T.Mesh(g,fallMaterial));
    if(ground(mouth.x,mouth.z)<.5)for(let i=0;i<4;i++){
        const spray=new T.Sprite(new T.SpriteMaterial({map:cloudmap,transparent:true,opacity:.17,depthWrite:false,color:'#daeae1'}));
        spray.position.set(mouth.x+(i-1.5)*width*.31,.33+.10*i,mouth.z+.1);
        spray.scale.set(1.8+width,1.1+width*.29,1);scene.add(spray);
    }
}

// 18 只空中海鸟改为单 InstancedMesh + GPU 顶点振翅合批（18 DrawCalls -> 1 DrawCall，0 CPU 顶点上传）
const birdCount=18;
const birdGeo=new T.BufferGeometry();
birdGeo.setAttribute('position',new T.Float32BufferAttribute([-.6,0,0,0,0,.15,0,.03,-.15,0,0,.15,.6,0,0,0,.03,-.15],3));
birdGeo.computeVertexNormals();
const birdParams=new Float32Array(birdCount*4);
for(let i=0;i<birdCount;i++){
    birdParams[i*4]=R(19,40);
    birdParams[i*4+1]=R(27,48);
    birdParams[i*4+2]=R(0,Math.PI*2);
    birdParams[i*4+3]=R(.035,.075);
}
birdGeo.setAttribute('aBird',new T.InstancedBufferAttribute(birdParams,4));
const birdUniforms={uTime:{value:0}};
const birdMat=new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:birdUniforms,
    vertexShader:`
        attribute vec4 aBird;
        uniform float uTime;
        void main(){
            float r=aBird.x,h=aBird.y,off=aBird.z,spd=aBird.w;
            float a=uTime*spd+off;
            vec3 p=position;
            // 翼尖（|x|>0.3）按各自相位扇动
            float wing=step(.3,abs(p.x));
            p.y+=wing*sin(uTime*3.+off)*.2;
            float roll=sin(uTime*2.+off)*.15;
            float cr=cos(roll),sr=sin(roll);
            p.xy=mat2(cr,-sr,sr,cr)*p.xy;
            float cy=cos(-a),sy=sin(-a);
            p.xz=mat2(cy,sy,-sy,cy)*p.xz;
            vec3 center=vec3(cos(a)*r-3.,h+sin(uTime*.3+off)*1.4,sin(a)*r-8.);
            gl_Position=projectionMatrix*modelViewMatrix*vec4(center+p,1.);
        }`,
    fragmentShader:`void main(){gl_FragColor=vec4(.204,.239,.235,1.);}`
});
const birdMesh=new T.InstancedMesh(birdGeo,birdMat,birdCount);
birdMesh.frustumCulled=false;
scene.add(birdMesh);

const motegeo=new T.BufferGeometry(),motes=[];for(let i=0;i<160;i++)motes.push(R(-34,18),R(10,24),R(12,75));motegeo.setAttribute('position',new T.Float32BufferAttribute(motes,3));
const motesMesh=new T.Points(motegeo,new T.PointsMaterial({color:'#ffe6a7',size:.065,transparent:true,opacity:.7,depthWrite:false}));scene.add(motesMesh);

setProgress(96,'装配后期光影与海雾管线');
await yieldFrame();

// 先在有独立覆盖样本的场景缓冲区解析颜色和深度，再处理雾与辉光。
const gl=renderer.getContext();
const colorSamples=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES);
const depthSamples=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,gl.SAMPLES);
const sceneSamples=Math.max(0,...Array.from(colorSamples??[]).filter(n=>n<=4&&depthSamples?.includes(n)));
const sceneTarget=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,
    depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),samples:sceneSamples});

const coverageMaterials=new Set();
// 收集场景中已有的自发光材质（窗纸、灯火、灵鲲碧光、洗剑台剑阵等）与远山剪影材质，用于三时辰联动
const emissiveMaterials=[];
const distantRangeMaterials=[];
const seenMats=new Set();
scene.traverse(o=>{
    const mats=Array.isArray(o.material)?o.material:[o.material];
    for(const m of mats){
        if(!m||seenMats.has(m))continue;
        seenMats.add(m);
        if(m.isMeshStandardMaterial&&m.alphaTest>0)coverageMaterials.add(m);
        if(m.isMeshStandardMaterial&&m.emissive&&m.emissiveIntensity>0&&m.emissive.getHex()!==0){
            emissiveMaterials.push({mat:m,base:m.emissiveIntensity});
        }
        if(m.userData?.distantRange)distantRangeMaterials.push(m);
    }
});

const composer=new EffectComposer(renderer);
composer.renderTarget1.depthBuffer=false;composer.renderTarget2.depthBuffer=false;
const aperture=cloudWindow(weather.panorama,sunVector);
water.material.uniforms.coastAperture={value:aperture.texture};
const atmosphere=contactPass(sceneTarget,camera,sun,profile,scene,mat.rock,aperture);
atmosphere.setPreset(dayPreset);
if(profile)scene.traverse(mesh=>{
    if(mesh.material!==mat.rock)return;
    mesh.onBeforeRender=(r,s,c)=>{if(c===camera)profile.begin('rock');};
    mesh.onAfterRender=(r,s,c)=>{if(c===camera)profile.end('rock');};
});
composer.addPass(atmosphere);
cloudShadows(scene,aperture.texture,sunVector);
const bloom=new UnrealBloomPass(new T.Vector2(innerWidth,innerHeight),.125,.68,1.58);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const smaa=new SMAAPass(innerWidth*renderer.getPixelRatio(),innerHeight*renderer.getPixelRatio());
composer.addPass(smaa);

const controls=new OrbitControls(camera,renderer.domElement);
controls.enableDamping=true;controls.dampingFactor=.05;controls.minDistance=4.5;controls.maxDistance=220;controls.maxPolarAngle=Math.PI*.49;controls.target.set(-3,25,0);

const views=[
    {p:V(40,44,119),t:V(-4,37.5,-5)},
    {p:V(0,18.5,49),t:V(-8,17.6,24)},
    {p:V(-11.8,22.2,72.4),t:V(-21.2,12.8,63.4)},
    {p:V(49,65,-12),t:V(33,56.8,-34)},
    {p:V(46.2,5.2,18.2),t:V(26.2,4.3,12.4)},
    {p:V(-12,55,-54),t:V(-34,42,-23)},
    {p:V(44,44,36),t:V(10,15,7.5)},
    {p:V(66,13.5,84),t:V(24,9.5,42)},
    {p:V(17,44,19),t:V(-5,38,-14)},
    {p:V(56,31,60),t:V(37.6,20,-19.2)},
    {p:V(17.5,17.5,40.4),t:V(-8,9.45,37.4)},
    {p:V(31,36,134),t:V(52,66,-5)},
    {p:V(44,34,118),t:V(-5,58,-15.5)},
    {p:V(36,72,24),t:V(-5,58.5,-15.5)}
];
const viewHashes={'0':'sect','12':'celestial','13':'orbs','11':'sunbreak','10':'bridge','1':'gate','8':'hall','2':'court','3':'stars','4':'harbor','5':'ridge','6':'yards','7':'tide','9':'falls','kun':'kun'};
let frameSummit=true,summitLift=0;
function mountainView(lift){
    const t=V(-4,37.5+lift*14.5,-5);
    const p=V(40-7*lift,44+3*lift,119+14*lift);
    const fit=Math.max(1,Math.min(1.74,1.43/camera.aspect));
    p.sub(t);p.multiplyScalar(Math.min(fit,219/p.length())).add(t);
    const fov=46+4*lift+Math.max(0,1-camera.aspect)*32;
    return {p,t,fov};
}
function frameMountain(lift){
    const {p,t,fov}=mountainView(lift);
    controls.maxPolarAngle=Math.PI*.522;
    controls.target.copy(t);camera.position.copy(p);
    if(Math.abs(fov-camera.fov)>.003){camera.fov=fov;camera.updateProjectionMatrix();}
}
camera.position.copy(views[0].p);controls.target.copy(views[0].t);frameMountain(0);controls.update();

// 三档画质配置：2=极致，1=均衡，0=流畅（结合显示器原生 DPR 避免在 1x 屏幕上无效过度超采样）
const qualityTiers=[
    {name:'流畅画质',short:'流畅',budget:1_350_000,dprScale:.85,maxRatio:1.0,samples:0,reflectSize:512,shadowSize:2048,mirrorMoveMs:100,mirrorIdleMs:360},
    {name:'均衡画质',short:'均衡',budget:2_150_000,dprScale:1.0,maxRatio:1.35,samples:Math.min(2,sceneSamples),reflectSize:768,shadowSize:2048,mirrorMoveMs:60,mirrorIdleMs:260},
    {name:'极致画质',short:'极致',budget:3_150_000,dprScale:1.25,maxRatio:2.0,samples:sceneSamples,reflectSize:1024,shadowSize:4096,mirrorMoveMs:36,mirrorIdleMs:200}
];
let qualityTier=2;

const presetOrder=['day','dusk','night'];
let presetIdx=0;
let currentPlaceName='听澜剑宗';

let transition=null,touring=false;
let followKun=false,lastKunYaw=0,actionOffset=0,worldTime=0;
const trackingCenter=new T.Vector3();
const verticalAxis=V(0,1,0);
const lastKunPosition=new T.Vector3(),kunTarget=new T.Vector3(),kunEye=new T.Vector3();
const soundscape=createSoundscape();

// 轻提示 Toast
const toastEl=document.querySelector('#toast');
let toastTimer=null;
function showToast(msg){
    if(!toastEl)return;
    toastEl.textContent=msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>toastEl.classList.remove('show'),2000);
}

// 标题切换柔缓动效
const titleBox=document.querySelector('#title');
const titleRegion=document.querySelector('#title span');
const titleHeading=document.querySelector('#title h1');
const titleCaption=document.querySelector('#title p');
let titleTimer=null;
function setTitle(region,name,caption){
    currentPlaceName=name;
    if(!titleBox)return;
    clearTimeout(titleTimer);
    titleBox.classList.add('switching');
    titleTimer=setTimeout(()=>{
        titleRegion.textContent=region;
        titleHeading.textContent=name;
        titleCaption.textContent=caption;
        titleBox.classList.remove('switching');
    },160);
}

// 低空段固定在外湾内侧观察，避免跟随转弯把相机甩进远山。
function shotYaw(){
    const phase=kun.pose.phase;
    const seaShot=T.MathUtils.smoothstep(phase,19,29)*(1-T.MathUtils.smoothstep(phase,79,94));
    return kun.pose.yaw*(1-seaShot);
}
function sightKun(){
    trackingCenter.copy(kun.group.position);trackingCenter.y=Math.max(1.4,trackingCenter.y);
    kunTarget.set(-5.0,1.6,0).applyQuaternion(kun.group.quaternion).add(trackingCenter);
    kunTarget.y+=5.8*kun.pose.breath;
    kunEye.set(27,37,-101).applyAxisAngle(verticalAxis,shotYaw()).add(kunTarget);
}

const places={
    '11':['东海山门','云开见日','右峰云开，日光穿过瀑雾。'],
    '12':['结婴天象','修士结元婴','灵气倒灌、星河成涡、金木水火土凝珠、灵树破云大成。'],
    '13':['五行灵珠','金木水火土','近观太虚星河旋涡，金木水火土五行灵珠依次凝结疾旋。'],
    '0':['东海山门','听澜剑宗','渡听潮桥，登问道殿。'],
    '1':['入山','听澜山门','过三间山门，石阶绕过望海台，再折上问道殿。'],
    '8':['主峰','问道殿','诸峰弟子在此听讲、会课。'],
    '2':['外院','洗剑台','一剑居中，六剑循阵而行。'],
    '3':['东峰','七星阁','登重楼，观星定潮。'],
    '4':['山下','云舟渡','宗门的补给随潮入港。'],
    '5':['西峰','听涛亭','过栈道可见西峰镇海剑碑。'],
    '6':['内山','弟子院','靠山筑院，临崖架廊，门前石坪通坡巷。'],
    '10':['入山','听潮桥','循青石引道过主拱，穿山门入宗。'],
    '9':['东峰','双涧飞瀑','上涧撞岩分流，白沫顺着湾流离岸。'],
    '7':['山下','礁岸观潮','潮头绕过礁石，回流沿岸散开。'],
    kun:['外海','护山灵鲲','随鲲巡海，或重看入海换气。']
};

const walkButton=document.querySelector('#walk');
const yardButton=document.querySelector('#yardWalk'),yardRoute=courtyardWalk(dwellings);
const tourButton=document.querySelector('#tour');
const qualityButton=document.querySelector('#quality');
const timeButton=document.querySelector('#timeBtn');
const rainButton=document.querySelector('#rainBtn');
const styleButton=document.querySelector('#styleBtn');
const celestialButton=document.querySelector('#celestialBtn');
const flightButton=document.querySelector('#flightBtn');
const cinemaButton=document.querySelector('#cinemaBtn');
const cinemaExitButton=document.querySelector('#cinemaExit');
const cinemaCurtainEl=document.querySelector('#cinemaCurtain');
const cinemaTitleEl=document.querySelector('#cinemaTitle');
const cinemaCaptionEl=document.querySelector('#cinemaCaption');
const audioButton=document.querySelector('#audioBtn');
const cinematicTour=createCinematicTour();
let raining=false,inkMode=false,inkBlend=0;
let cinemaActive=false,cinemaStart=null,cinemaShotIdx=-1;
const navShell=document.querySelector('#navShell');
const viewNav=document.querySelector('#viewNav');
const navPrev=document.querySelector('#navPrev');
const navNext=document.querySelector('#navNext');
const perfPanel=document.querySelector('#perfPanel');
const perfGrid=document.querySelector('#perfGrid');
const helpModal=document.querySelector('#helpModal');
const helpBtn=document.querySelector('#helpBtn');

let walking=false,walkingYards=false,walkStart=null,walkPart='',previousFov=camera.fov;
const walkLabels={
    '登山':['山门','沿听潮桥入山'],
    '望海台':['望海台','东峰双涧'],
    '殿前石阶':['殿前石阶','沿岩肩登上主峰'],
    '问道殿':['问道殿','沧溟山 · 主殿']
};

function endWalk(){
    if(!walking)return;
    walking=false;walkingYards=false;
    camera.fov=previousFov;camera.updateProjectionMatrix();
    walkButton.textContent='步行入宗';walkButton.setAttribute('aria-pressed','false');
    yardButton.textContent='沿巷看院';yardButton.setAttribute('aria-pressed','false');yardButton.classList.remove('active');
}
function startWalk(yards){
    if(cinemaActive)endCinema(false);
    if(swordFlight.isActive())endFlight(false);
    if(walking){const same=walkingYards===yards;endWalk();if(same)return;}
    walkingYards=yards;previousFov=camera.fov;
    if(yards){camera.fov=58;camera.updateProjectionMatrix();}
    walking=true;walkStart=null;walkPart='';followKun=false;touring=false;transition=null;
    controls.maxPolarAngle=Math.PI*.92;
    const btn=yards?yardButton:walkButton;btn.textContent=yards?'结束看院':'结束步行';btn.setAttribute('aria-pressed','true');
    document.querySelectorAll('nav .active').forEach(b=>b.classList.remove('active'));
    tourButton.classList.remove('active');tourButton.setAttribute('aria-pressed','false');
    if(yards){yardButton.classList.add('active');yardButton.scrollIntoView({inline:'center',block:'nearest',behavior:'smooth'});}
    soundscape.chime(yards?4:2);
    showToast(yards?'沿弟子院东坡石巷缓行（拖动画面或按 Esc 接管）':'步行入宗（拖动画面或按 Esc 接管）');
}
walkButton.onclick=()=>startWalk(false);
yardButton.onclick=()=>startWalk(true);

// 底部导航栏溢出检测、左右翻页按钮与滚轮横向滑动
function updateNavOverflow(){
    if(!viewNav||!navShell)return;
    const overflow=viewNav.scrollWidth-viewNav.clientWidth>6;
    const atLeft=viewNav.scrollLeft<=4;
    const atRight=viewNav.scrollLeft+viewNav.clientWidth>=viewNav.scrollWidth-4;
    navPrev.hidden=!overflow;
    navNext.hidden=!overflow;
    navPrev.style.opacity=atLeft?.35:1;
    navNext.style.opacity=atRight?.35:1;
    navShell.classList.toggle('overflow-left',overflow&&!atLeft);
    navShell.classList.toggle('overflow-right',overflow&&!atRight);
}
navPrev.onclick=()=>viewNav.scrollBy({left:-220,behavior:'smooth'});
navNext.onclick=()=>viewNav.scrollBy({left:220,behavior:'smooth'});
viewNav.addEventListener('scroll',updateNavOverflow,{passive:true});
viewNav.addEventListener('wheel',e=>{
    if(viewNav.scrollWidth>viewNav.clientWidth&&Math.abs(e.deltaY)>Math.abs(e.deltaX)){
        e.preventDefault();
        viewNav.scrollLeft+=e.deltaY;
    }
},{passive:false});

const viewButtons=Array.from(document.querySelectorAll('[data-view]'));
let reflectedAt=-Infinity;

function selectViewButton(b,silentHash=false){
    if(cinemaActive)endCinema(false);
    if(swordFlight.isActive())endFlight(false);
    endWalk();
    const key=b.dataset.view;
    frameSummit=key==='0';summitLift=frameSummit&&celestial.isEnabled()?T.MathUtils.smoothstep(celestial.getTime(),15.7,21.4):0;
    const [region,name,caption]=places[key];
    setTitle(region,name,caption);
    if(key==='12'&&(!celestial.isEnabled()||celestial.isComplete())){
        celestial.replay();
        celestialButton.setAttribute('aria-pressed','true');
        celestialButton.textContent='结婴天象';
    }
    followKun=key==='kun';
    sightKun();
    controls.maxPolarAngle=Math.PI*.92;
    const view=frameSummit?mountainView(summitLift):followKun?{p:kunEye,t:kunTarget}:views[Number(key)];
    transition={from:camera.position.clone(),target:controls.target.clone(),to:view.p,toTarget:view.t,fromFov:camera.fov,toFov:view.fov??42,start:null,polar:frameSummit?Math.PI*.522:['4','11'].includes(key)?1.93:Math.PI*.49};
    lastKunPosition.copy(trackingCenter);lastKunYaw=shotYaw();
    viewButtons.forEach(x=>x.classList.toggle('active',x===b));
    b.scrollIntoView({inline:'center',block:'nearest',behavior:'smooth'});
    touring=false;tourButton.classList.remove('active');tourButton.setAttribute('aria-pressed','false');
    soundscape.chime(viewButtons.indexOf(b));
    if(!silentHash&&viewHashes[key]&&location.protocol!=='file:'){
        try{history.replaceState(null,'','#'+viewHashes[key]);}catch{}
    }
}
viewButtons.forEach(b=>b.onclick=()=>selectViewButton(b));

document.querySelector('#dive').onclick=()=>{
    actionOffset=replayFrom-worldTime;kun.update(replayFrom);seaAction.reset();
    selectViewButton(document.querySelector('[data-view="kun"]'));
    showToast('护山灵鲲 · 重播入海跃出');
};

function toggleTour(){
    if(cinemaActive)endCinema(false);
    if(swordFlight.isActive())endFlight(false);
    endWalk();
    touring=!touring;
    tourButton.classList.toggle('active',touring);
    tourButton.setAttribute('aria-pressed',String(touring));
    showToast(touring?'已开启缓慢巡游（按 Space 暂停）':'已暂停缓慢巡游');
}
tourButton.onclick=toggleTour;

controls.addEventListener('start',()=>{
    frameSummit=false;
    if(cinemaActive)endCinema(false);
    if(swordFlight.isActive())endFlight(false);
    endWalk();transition=null;touring=false;
    tourButton.classList.remove('active');tourButton.setAttribute('aria-pressed','false');
});

function immersive(){
    const on=document.body.classList.toggle('immersed');
    if(on)helpModal.hidden=true;
}
document.querySelector('#hide').onclick=immersive;
document.querySelector('#restore').onclick=immersive;

// 三时辰天光切换
function applyTimePreset(idx,notify=true){
    presetIdx=((idx%presetOrder.length)+presetOrder.length)%presetOrder.length;
    const preset=skyPresets[presetOrder[presetIdx]];
    sunVector.copy(preset.sun);
    sun.position.copy(sunVector).multiplyScalar(115);
    sun.color.set(preset.sunColor);sun.intensity=preset.sunIntensity;
    hemi.color.set(preset.hemiSky);hemi.groundColor.set(preset.hemiGround);hemi.intensity=preset.hemiIntensity;
    seaFill.color.set(preset.seaFillColor);seaFill.intensity=preset.seaFillIntensity;
    scene.fog.color.set(preset.fogColor);
    renderer.toneMappingExposure=preset.exposure;
    bloom.strength=preset.bloomStrength;bloom.threshold=preset.bloomThreshold;
    weather.setPreset(preset,renderer);
    atmosphere.setPreset(preset);
    const nextEnv=coastalEnvironment(renderer,weather.panorama);
    scene.environment=nextEnv.texture;
    scene.environmentIntensity=preset.envIntensity;
    outdoor?.dispose();
    outdoor=nextEnv;
    // 动态调节建筑窗纸、灯火、灵鲲与剑阵自发光，以及远山烟波着色器时辰参数
    for(const item of emissiveMaterials){
        item.mat.emissiveIntensity=item.base*preset.emissiveScale;
    }
    for(const m of distantRangeMaterials){
        if(m.uniforms){
            m.uniforms.uTint.value.set(preset.rangeTint);
            m.uniforms.uMist.value.set(preset.rangeMist);
            m.uniforms.uRim.value.set(preset.rangeRim);
        }else if(m.color){
            m.color.set(preset.rangeTint);
        }
    }
    const dayFactor=preset.id==='night'?.24:(preset.id==='dusk'?.82:1.0);
    water.material.uniforms.seaDaylight.value=dayFactor;
    updateEastFalls.setDaylight?.(dayFactor);
    sectAtmo.setPreset(preset);
    aaaWorld.setPreset(preset);
    livingWorld.setPreset(preset);
    spectacle.setPreset(preset);
    xianAura.setPreset(preset);
    celestial.setPreset(preset);
    causticsState.day.value=dayFactor;
    causticsState.dusk.value=preset.id==='dusk'?1.0:0.0;
    animateCourt.setPreset?.(preset);
    kunTrail.setPreset(preset);
    rainWeather.setPreset(preset);
    const boatLampBase=preset.id==='night'?1.0:(preset.id==='dusk'?.55:0);
    sailTide.setLamp?.(Math.min(1,boatLampBase+(raining?.32:0)));
    renderer.shadowMap.needsUpdate=true;
    reflectedAt=-Infinity;
    timeButton.textContent=preset.label;
    if(notify){
        soundscape.chime(presetIdx*2+1);
        showToast(`天光时辰 · ${preset.label}`);
    }
}
timeButton.onclick=()=>applyTimePreset(presetIdx+1);

// 烟雨细雨天气切换（R 键 / 顶部按钮）
function toggleRain(){
    raining=!raining;
    rainWeather.setTarget(raining);
    spectacle.setRain(raining);
    rainButton.setAttribute('aria-pressed',String(raining));
    rainButton.textContent=raining?'烟雨细雨':'晴岚';
    soundscape.chime(raining?5:1);
    showToast(raining?'烟雨听澜 · 细雨拂瓦，水洼生漪':'雨歇风清 · 晴岚初霁');
}
rainButton.onclick=toggleRain;

// 3A 映画 / 宋画水墨 双画风切换（V 键 / 顶部按钮）
function toggleStyle(){
    inkMode=!inkMode;
    styleButton.setAttribute('aria-pressed',String(inkMode));
    styleButton.textContent=inkMode?'宋画水墨':'3A 映画';
    soundscape.chime(inkMode?3:0);
    showToast(inkMode?'画风 · 宋画青绿绢本水墨':'画风 · 3A 写实电影映画');
}
styleButton.onclick=toggleStyle;

// 2.39:1 宽银幕 3A 电影巡礼模式（C 键 / 顶部按钮）
let preCinemaPos=null,preCinemaTarget=null;
function endCinema(restoreCamera=true){
    if(!cinemaActive)return;
    cinemaActive=false;cinemaStart=null;cinemaShotIdx=-1;followKun=false;
    if(guardianSession){
        const state=guardianSession;
        guardianSession=null;scriptedTime=null;
        celestial.restore(state.ritual);
        camera.fov=state.fov;camera.updateProjectionMatrix();
        actionOffset=state.offset;seaAction.reset();
        if(presetIdx!==state.preset)applyTimePreset(state.preset,false);
        document.querySelector('#guardianBtn').setAttribute('aria-pressed','false');
    }
    document.body.classList.remove('cinema','guardian');
    cinemaButton.setAttribute('aria-pressed','false');
    cinemaButton.textContent='电影巡礼';
    if(cinemaCurtainEl)cinemaCurtainEl.style.opacity='0';
    // 点击退出按钮或按 Esc 时平滑复位至巡礼前机位，保持画面与左下角标题 100% 一致
    if(restoreCamera&&preCinemaPos&&preCinemaTarget){
        transition={from:camera.position.clone(),target:controls.target.clone(),to:preCinemaPos.clone(),toTarget:preCinemaTarget.clone(),start:null,polar:Math.PI*.49};
    }
}
function startCinema(patrol=false){
    if(cinemaActive){endCinema(true);return;}
    if(swordFlight.isActive())endFlight(false);
    endWalk();touring=false;transition=null;
    preCinemaPos=camera.position.clone();preCinemaTarget=controls.target.clone();
    if(patrol===true){
        guardianSession={elapsed:0,preset:presetIdx,fov:camera.fov,ritual:celestial.snapshot(),offset:actionOffset};
        scriptedTime=0;actionOffset=28-worldTime;seaAction.reset();followKun=false;
        celestial.replay();
        document.querySelector('#guardianBtn').setAttribute('aria-pressed','true');
        document.body.classList.add('guardian');
    }
    tourButton.classList.remove('active');tourButton.setAttribute('aria-pressed','false');
    document.body.classList.remove('immersed');
    helpModal.hidden=true;
    cinemaActive=true;cinemaStart=null;cinemaShotIdx=-1;
    document.body.classList.add('cinema');
    cinemaButton.setAttribute('aria-pressed','true');
    cinemaButton.textContent='退出巡礼';
    controls.maxPolarAngle=Math.PI*.92;
    soundscape.chime(2);
}
cinemaButton.onclick=()=>startCinema();
document.querySelector('#guardianBtn').onclick=()=>startCinema(true);
cinemaExitButton.onclick=()=>endCinema(true);

// 3A「御剑巡天」模式（F 键 / 顶部按钮）：自动穿拱飞跃全宗，按 WASD/QE 随时无缝接管自由御剑
function endFlight(restoreCamera=true){
    if(!swordFlight.isActive())return;
    const saved=swordFlight.stop(camera);
    flightButton.setAttribute('aria-pressed','false');
    flightButton.textContent='御剑巡天';
    soundscape.setFlightSpeed(0);
    if(restoreCamera&&saved){
        transition={from:camera.position.clone(),target:controls.target.clone(),to:saved.pos,toTarget:saved.target,start:null,polar:Math.PI*.49};
        setTitle('东海山门','听澜剑宗','御剑归来，渡桥听潮。');
    }
}
function toggleFlight(){
    if(swordFlight.isActive()){endFlight(true);showToast('已收剑落山');return;}
    if(cinemaActive)endCinema(false);
    endWalk();touring=false;transition=null;followKun=false;
    tourButton.classList.remove('active');tourButton.setAttribute('aria-pressed','false');
    document.querySelectorAll('nav .active').forEach(b=>b.classList.remove('active'));
    helpModal.hidden=true;
    controls.maxPolarAngle=Math.PI*.92;
    swordFlight.start(camera,controls);
    flightButton.setAttribute('aria-pressed','true');
    flightButton.textContent='收剑落山';
    setTitle('御剑巡天','青冥御风','自动穿拱巡山 · 按 W/A/S/D/Q/E 随时接管自由飞行');
    soundscape.playSwordHum();
    showToast('御剑巡天 · 按 WASD/QE 接管自由飞行，Shift 疾驰，Esc 收剑');
}
flightButton.onclick=toggleFlight;

// 五阶段结元婴天象控制（G 键 / 顶部按钮）：未开启或已大成时重演全过程；演绎中点击则平滑隐去
function toggleCelestial(){
    if(!celestial.isEnabled()||celestial.isComplete()){
        celestial.replay();
        celestialButton.setAttribute('aria-pressed','true');
        celestialButton.textContent='结婴天象';
        showToast('结元婴大典重演 · 灵气倒灌主峰（演绎中按 G 可隐去）');
    }else{
        celestial.setEnabled(false);
        celestialButton.setAttribute('aria-pressed','false');
        celestialButton.textContent='启结婴';
        soundscape.chime(0);
        showToast('已隐去结婴天象（按 G 重新演绎全过程）');
    }
}
celestialButton.onclick=toggleCelestial;

// 结元婴五阶段事件回调：自动驱动 3D 灵气冲击波、全屏折射扭曲冲击波、五声共鸣音效与诗意阶段提示
function onCelestialEvent(ev){
    if(ev.worldPos){
        spectacle.triggerPulse(ev.worldPos,ev.color,ev.maxR);
        if(ev.shock)atmosphere.triggerShockwave(ev.worldPos,ev.shock,ev.type==='orb'?.95:1.45,ev.color);
    }
    if(ev.type==='orb'){
        soundscape.chime(ev.orbIndex+1);
    }else if(ev.stage===1){
        soundscape.playBell();
    }else if(ev.stage===2||ev.stage===4){
        soundscape.playSwordHum();
    }else if(ev.stage===5){
        soundscape.playCelestialChord();
    }
    if(!cinemaActive&&!swordFlight.isActive()){
        showToast(`${ev.title} · ${ev.caption}`);
        if(currentPlaceName==='修士结元婴'||currentPlaceName==='金木水火土'||currentPlaceName.startsWith('第')){
            setTitle('结婴天象',ev.title,ev.caption);
        }
    }
}

// 3D 地标轻点共鸣交互（仅在非拖动纯点击时触发，零三角面遍历开销）
const clickRay=new T.Raycaster(),clickNdc=new T.Vector2();
let downX=0,downY=0;
renderer.domElement.addEventListener('pointerdown',e=>{downX=e.clientX;downY=e.clientY;});
renderer.domElement.addEventListener('pointerup',e=>{
    if(e.button!==0||cinemaActive||swordFlight.isActive())return;
    if(Math.hypot(e.clientX-downX,e.clientY-downY)>5)return;
    clickNdc.set((e.clientX/innerWidth)*2-1,-(e.clientY/innerHeight)*2+1);
    clickRay.setFromCamera(clickNdc,camera);
    const landmarks=[
        {pos:V(-22,12.2,63),r:6.2,color:'#6cf5e2',maxR:13,msg:'洗剑台 · 万剑清鸣，青莲剑意涌动',sfx:()=>soundscape.playSwordHum()},
        {pos:V(-5,34.5,-15.5),r:10.5,color:'#ffd478',maxR:18,msg:'问道殿 · 沧溟古钟长鸣，声震东海',sfx:()=>soundscape.playBell()},
        {pos:V(33,57.5,-34),r:7.5,color:'#8ce0ff',maxR:14,msg:'七星阁 · 浑仪星辉共鸣，潮汐自定',sfx:()=>soundscape.chime(6)},
        {pos:V(55,55.5,-48),r:10.0,color:'#78f5e6',maxR:18,msg:'太虚浮岛 · 天瀑灵脉共鸣，仙岚涌动',sfx:()=>soundscape.playSwordHum()},
        ...(celestial.isEnabled()?[{pos:V(-5,56.5,-15.5),r:16.0,color:'#ffe48c',maxR:34,msg:'太虚天象 · 五行灵树生辉，星河灵珠共鸣',sfx:()=>soundscape.playCelestialChord()}]:[]),
        {pos:kun.group.position,r:14.0,color:'#58e8d4',maxR:22,msg:'护山灵鲲 · 沧溟长吟，云涛相应',sfx:()=>soundscape.playKunSong()}
    ];
    let hit=null,bestDist=Infinity;
    for(const lm of landmarks){
        const dRay=clickRay.ray.distanceToPoint(lm.pos);
        if(dRay<lm.r){
            const camD=camera.position.distanceTo(lm.pos);
            if(camD<bestDist){bestDist=camD;hit=lm;}
        }
    }
    if(hit){
        spectacle.triggerPulse(hit.pos,hit.color,hit.maxR);
        atmosphere.triggerShockwave(hit.pos,.016,1.15,hit.color);
        hit.sfx();
        showToast(hit.msg);
    }
});

// 听潮音开关
function toggleAudio(){
    const on=soundscape.toggle();
    audioButton.setAttribute('aria-pressed',String(on));
    audioButton.textContent=on?'潮音开启':'听潮音';
    showToast(on?'已开启海潮松风与双涧自然声景':'已静音自然声景');
}
audioButton.onclick=toggleAudio;

// 纯净高清留影（PNG 导出）
const flashEl=document.querySelector('#flash');
function takePhoto(){
    if(flashEl){flashEl.classList.add('on');requestAnimationFrame(()=>requestAnimationFrame(()=>flashEl.classList.remove('on')));}
    renderer.setRenderTarget(sceneTarget);renderer.render(scene,camera);renderer.setRenderTarget(null);
    composer.render();
    try{
        const link=document.createElement('a');
        const presetLabel=skyPresets[presetOrder[presetIdx]].label;
        link.download=`听澜剑宗_${currentPlaceName}_${presetLabel}.png`;
        link.href=renderer.domElement.toDataURL('image/png');
        link.click();
        showToast(`已保存画卷：${currentPlaceName} · ${presetLabel}`);
    }catch(err){
        showToast('截图导出受限：'+err.message);
    }
}
document.querySelector('#photoBtn').onclick=takePhoto;

// 指南模态框与性能面板开关
function toggleHelp(force){
    const open=force!==undefined?force:helpModal.hidden;
    helpModal.hidden=!open;
    helpBtn.setAttribute('aria-expanded',String(open));
}
helpBtn.onclick=()=>toggleHelp();
document.querySelector('#helpClose').onclick=()=>toggleHelp(false);
helpModal.onclick=e=>{if(e.target===helpModal)toggleHelp(false);};

function togglePerf(){perfPanel.hidden=!perfPanel.hidden;}
document.querySelector('#status').onclick=togglePerf;
document.querySelector('#perfClose').onclick=()=>{perfPanel.hidden=true;};

// 键盘自由漫游与快捷键
const moveKeys=new Set();
const forwardVec=new T.Vector3(),rightVec=new T.Vector3(),moveDelta=new T.Vector3();
addEventListener('keydown',e=>{
    if(e.target&&(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'))return;
    const k=e.key.toLowerCase();
    if(['w','a','s','d','q','e','shift','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){
        moveKeys.add(k);
        if(cinemaActive)endCinema(false);
        if(!swordFlight.isActive()&&(walking||touring)){endWalk();touring=false;tourButton.classList.remove('active');tourButton.setAttribute('aria-pressed','false');}
        return;
    }
    if(e.key==='Escape'){
        if(swordFlight.isActive()){endFlight(true);return;}
        if(cinemaActive){endCinema();return;}
        if(!helpModal.hidden){toggleHelp(false);return;}
        endWalk();
        return;
    }
    if(k==='h'){if(!cinemaActive)immersive();return;}
    if(k==='f'){toggleFlight();return;}
    if(k==='g'){toggleCelestial();return;}
    if(k==='c'){startCinema();return;}
    if(k==='t'){applyTimePreset(presetIdx+1);return;}
    if(k==='r'){toggleRain();return;}
    if(k==='v'){toggleStyle();return;}
    if(k==='m'){toggleAudio();return;}
    if(k==='p'){takePhoto();return;}
    if(k==='i'){togglePerf();return;}
    if(e.key==='?'){toggleHelp();return;}
    if(e.code==='Space'){e.preventDefault();toggleTour();return;}
    if(k>='0'&&k<='9'){
        const idx=k==='0'?0:Number(k);
        if(viewButtons[idx])selectViewButton(viewButtons[idx]);
    }
});
addEventListener('keyup',e=>moveKeys.delete(e.key.toLowerCase()));
addEventListener('blur',()=>moveKeys.clear());

function resize(){
    const cfg=qualityTiers[qualityTier];
    const maxDimension=renderer.capabilities.maxTextureSize;
    const samples=cfg.samples;
    const ratio=Math.min(
        Math.max(devicePixelRatio||1,1)*cfg.dprScale,
        cfg.maxRatio,
        Math.sqrt(cfg.budget/(innerWidth*innerHeight)),
        maxDimension/Math.max(innerWidth,innerHeight)
    );
    if(sceneTarget.samples!==samples){sceneTarget.dispose();sceneTarget.samples=samples;}
    for(const m of coverageMaterials){
        if(m.alphaToCoverage!==(samples>0)){m.alphaToCoverage=samples>0;m.needsUpdate=true;}
    }
    // 动态更新海面 Reflector 分辨率与太阳阴影贴图尺寸
    const rTarget=water.getRenderTarget?.();
    if(rTarget&&(rTarget.width!==cfg.reflectSize||rTarget.height!==cfg.reflectSize)){
        rTarget.setSize(cfg.reflectSize,cfg.reflectSize);
        reflectedAt=-Infinity;
    }
    if(sun.shadow.mapSize.x!==cfg.shadowSize){
        sun.shadow.mapSize.set(cfg.shadowSize,cfg.shadowSize);
        sun.shadow.map?.dispose();
        sun.shadow.map=null;
        renderer.shadowMap.needsUpdate=true;
    }
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
    renderer.setPixelRatio(ratio);renderer.setSize(innerWidth,innerHeight);
    sceneTarget.setSize(renderer.domElement.width,renderer.domElement.height);
    atmosphere.setMistQuality(sceneTarget.width,sceneTarget.height,qualityTier);
    composer.setPixelRatio(ratio);composer.setSize(innerWidth,innerHeight);
    smaa.setSize(renderer.domElement.width,renderer.domElement.height);
    updateNavOverflow();
}
qualityButton.onclick=()=>{
    qualityTier=(qualityTier+2)%qualityTiers.length; // 极致 -> 均衡 -> 流畅 -> 极致
    const cfg=qualityTiers[qualityTier];
    weather.setQuality(qualityTier);
    resize();
    qualityButton.textContent=cfg.name;
    showToast(`画质已切换：${cfg.name}`);
};
resize();addEventListener('resize',resize);

// 仅在性能分析模式下扫描 badVertices，避免首屏无谓 CPU 遍历几十万顶点
let badVertices=0,vertices=0,objects=0;
scene.traverse(o=>{
    if(o.geometry?.attributes.position){
        objects++;
        const p=o.geometry.attributes.position;
        vertices+=p.count;
        if(profile)for(const n of p.array)if(!Number.isFinite(n))badVertices++;
    }
});

// WebGL 上下文丢失与恢复保护
renderer.domElement.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    showToast('渲染上下文暂时中断，正在尝试恢复…');
});
renderer.domElement.addEventListener('webglcontextrestored',()=>{
    renderer.shadowMap.needsUpdate=true;
    reflectedAt=-Infinity;
    showToast('山海画面已恢复');
});

// 风过树梢时刷新枝叶的投影，同一帧的水面反射和主画面共用阴影图。
let foliageShadowAt=-Infinity;
renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
let reflectionAspect=0;
const mirrorEye=new T.Vector3(Infinity,0,0),mirrorOrientation=new T.Quaternion();
let frames=0,last=performance.now(),fps=0,frameMs=16.6;
const start=performance.now();
const reflectionOmissions=[water,kun.group,motesMesh,birdMesh,kunTrail.mesh,rainWeather.mesh,...aaaWorld.omissions,...livingWorld.omissions,...spectacle.omissions,...xianAura.omissions,...celestial.omissions,...swordFlight.omissions];
let previousFrame=start,paused=false,pausedAt=0,pausedTotal=0,rafId=0;

document.addEventListener('visibilitychange',()=>{
    if(document.hidden){
        paused=true;pausedAt=performance.now();
        cancelAnimationFrame(rafId);
        soundscape.setPaused(true);
    }else if(paused){
        paused=false;
        const gap=performance.now()-pausedAt;
        pausedTotal+=gap;
        previousFrame=performance.now();
        last=previousFrame;frames=0;
        soundscape.setPaused(false);
        rafId=requestAnimationFrame(tick);
    }
});

function tick(now){
    if(paused)return;
    rafId=requestAnimationFrame(tick);
    const rawDt=Math.max(0,Math.min(.12,(now-previousFrame)/1000));
    previousFrame=now;
    const t=Math.max(0,(now-start-pausedTotal)/1000);

    // 键盘自由漫游（御剑巡天期间交由 swordFlight 接管飞行操控）
    if(moveKeys.size>0&&!walking&&!swordFlight.isActive()){
        transition=null;
        const speed=(moveKeys.has('shift')?32:14)*rawDt;
        camera.getWorldDirection(forwardVec);
        forwardVec.y=0;
        if(forwardVec.lengthSq()>1e-6)forwardVec.normalize();
        rightVec.crossVectors(forwardVec,verticalAxis).normalize();
        moveDelta.set(0,0,0);
        if(moveKeys.has('w')||moveKeys.has('arrowup'))moveDelta.add(forwardVec);
        if(moveKeys.has('s')||moveKeys.has('arrowdown'))moveDelta.sub(forwardVec);
        if(moveKeys.has('d')||moveKeys.has('arrowright'))moveDelta.add(rightVec);
        if(moveKeys.has('a')||moveKeys.has('arrowleft'))moveDelta.sub(rightVec);
        if(moveKeys.has('e'))moveDelta.y+=.75;
        if(moveKeys.has('q'))moveDelta.y-=.75;
        if(moveDelta.lengthSq()>0){
            moveDelta.normalize().multiplyScalar(speed);
            camera.position.add(moveDelta);
            controls.target.add(moveDelta);
            if(camera.position.y<1.8){
                const lift=1.8-camera.position.y;
                camera.position.y=1.8;controls.target.y+=lift;
            }
            const horiz=Math.hypot(camera.position.x,camera.position.z);
            if(horiz>215){
                const scale=215/horiz;
                camera.position.x*=scale;camera.position.z*=scale;
            }
        }
    }

    weather.update(t);atmosphere.clock.value=t;aperture.update(renderer,t);swell.update(t);swell.updateFoam(renderer,t);sailTide(t,swell);
    worldTime=t;const voyageTime=t+actionOffset;kun.update(voyageTime);seaAction.update(voyageTime);
    if(followKun){
        sightKun();
        if(!transition){
            camera.position.sub(lastKunPosition).applyAxisAngle(verticalAxis,shotYaw()-lastKunYaw).add(trackingCenter);
            controls.target.sub(lastKunPosition).applyAxisAngle(verticalAxis,shotYaw()-lastKunYaw).add(trackingCenter);
        }
        lastKunPosition.copy(trackingCenter);lastKunYaw=shotYaw();
    }
    fallMaterial.uniforms.time.value=t;updateEastFalls(t);
    if(touring||walking||moveKeys.size||cinemaActive||swordFlight.isActive()||followKun)frameSummit=false;
    if(frameSummit){
        const rise=celestial.isEnabled()?T.MathUtils.smoothstep(celestial.getTime(),15.7,21.4):0;
        summitLift=T.MathUtils.damp(summitLift,rise,4.5,rawDt);
        if(transition){
            const next=mountainView(summitLift);
            transition.to=next.p;transition.toTarget=next.t;transition.toFov=next.fov;
        }else frameMountain(summitLift);
    }
    if(transition){
        transition.start??=now;
        const progress=T.MathUtils.clamp((now-transition.start)/2000,0,1);
        const eased=progress*progress*(3-2*progress);
        if(transition.toFov){
            camera.fov=T.MathUtils.lerp(transition.fromFov,transition.toFov,eased);camera.updateProjectionMatrix();
        }
        camera.position.lerpVectors(transition.from,transition.to,eased);
        controls.target.lerpVectors(transition.target,transition.toTarget,eased);
        if(progress===1){controls.maxPolarAngle=transition.polar??Math.PI*.49;transition=null;}
    }
    if(touring){
        const offset=camera.position.clone().sub(controls.target);
        offset.applyAxisAngle(verticalAxis,.036*rawDt);
        camera.position.copy(controls.target).add(offset);
    }
    if(swordFlight.isActive()){
        const fSpeed=swordFlight.update(t,rawDt,camera,controls,moveKeys,(zone,cap)=>{
            setTitle('御剑巡天',zone,cap);
        });
        soundscape.setFlightSpeed(fSpeed);
    }else if(cinemaActive){
        cinemaStart??=now;
        const elapsed=guardianSession?guardianSession.elapsed:(now-cinemaStart)/1000;
        const shot=guardianSession?guardianShot(elapsed,camera.aspect):cinematicTour.sample(elapsed);
        if(guardianSession){
            guardianSession.elapsed+=rawDt;
            scriptedTime=shot.stageTime;
            camera.fov=shot.fov;camera.updateProjectionMatrix();
            if(presetIdx!==shot.preset)applyTimePreset(shot.preset,false);
        }
        if(cinemaCurtainEl)cinemaCurtainEl.style.opacity=shot.curtain.toFixed(3);
        if(shot.shotIdx!==cinemaShotIdx){
            cinemaShotIdx=shot.shotIdx;
            if(cinemaTitleEl)cinemaTitleEl.textContent=shot.title;
            if(cinemaCaptionEl)cinemaCaptionEl.textContent=shot.caption;
            followKun=shot.followKun;
            if(shot.followKun){
                actionOffset=replayFrom-worldTime;kun.update(replayFrom);seaAction.reset();
                sightKun();
                camera.position.copy(kunEye);controls.target.copy(kunTarget);
                lastKunPosition.copy(trackingCenter);lastKunYaw=shotYaw();
            }
            if(cinemaShotIdx>0)soundscape.chime(cinemaShotIdx);
        }
        if(shot.followKun){
            sightKun();
            camera.position.lerp(kunEye,Math.min(1,rawDt*2.2));
            controls.target.lerp(kunTarget,Math.min(1,rawDt*3.0));
            camera.lookAt(controls.target);
        }else{
            camera.position.copy(shot.position);
            controls.target.copy(shot.target);
            camera.lookAt(shot.target);
        }
        if(guardianSession&&elapsed>=guardianDuration){
            endCinema(false);
            camera.position.copy(preCinemaPos);controls.target.copy(preCinemaTarget);camera.lookAt(controls.target);
        }
    }else if(walking){
        walkStart??=now;
        const seconds=(now-walkStart)/1000,pose=walkingYards?yardRoute.sample(seconds):walkPose(seconds);
        camera.position.copy(pose.position);controls.target.copy(pose.target);camera.lookAt(pose.target);
        if(walkPart!==pose.part){
            walkPart=pose.part;
            setTitle(walkingYards?'弟子院':'步行入宗',walkingYards?walkPart:walkLabels[walkPart][0],walkingYards?pose.caption:walkLabels[walkPart][1]);
        }
        if(walkingYards&&seconds>yardRoute.duration-1.5){
            const blend=T.MathUtils.smoothstep(seconds,yardRoute.duration-1.5,yardRoute.duration);
            camera.fov=T.MathUtils.lerp(58,previousFov,blend);camera.updateProjectionMatrix();
        }
        if(seconds>=(walkingYards?yardRoute.duration:walkDuration))endWalk();
    }else controls.update();

    updateDisciples(t);groom.update(t,camera);sectAtmo.update(t);aaaWorld.update(t);livingWorld.update(t);spectacle.update(t,rawDt);xianAura.update(t);lightGuardian(t,rawDt,onCelestialEvent,scriptedTime);sect.animateArmillary?.(t);
    causticsState.time.value=t;
    kunTrail.update(t);
    const rainAmt=rainWeather.update(t,rawDt,camera.position);
    rainStoneState.rain.value=rainAmt;
    rainStoneState.time.value=t;
    water.material.uniforms.seaRain.value=rainAmt;
    atmosphere.setRain(rainAmt);
    // 画风平滑过渡（3A 映画 <-> 宋画水墨）
    const inkTarget=inkMode?1:0;
    inkBlend+=(inkTarget-inkBlend)*Math.min(1,rawDt*4.5);
    if(Math.abs(inkTarget-inkBlend)<.002)inkBlend=inkTarget;
    atmosphere.setInkStyle(inkBlend);
    sectAtmo.setRain(rainAmt);
    soundscape.setRain(rainAmt);
    // 细雨渐入时顺滑柔和压暗直射日光并微亮孤舟渔火
    const activePreset=skyPresets[presetOrder[presetIdx]];
    sun.intensity=activePreset.sunIntensity*(1-.28*rainAmt);
    const boatLampBase=activePreset.id==='night'?1.0:(activePreset.id==='dusk'?.55:0);
    sailTide.setLamp?.(Math.min(1,boatLampBase+.34*rainAmt));
    if(t-foliageShadowAt>(fps>32 ? .36 : .82)){renderer.shadowMap.needsUpdate=true;foliageShadowAt=t;}
    animateCourt(t);
    birdUniforms.uTime.value=t;
    soundscape.update(t,camera.position);
    soundscape.updateGuardian(scriptedTime??celestial.getTime(),guardian.root.position,camera);
    // 根据相机距焦点距离自动调节极克制的电影感柔焦景深（近景特写柔化远景，大远景保持通透）
    const focusD=camera.position.distanceTo(controls.target);
    const dofAmt=(qualityTier>0&&!walking)?T.MathUtils.clamp((62-focusD)/44,0,.42):0;
    atmosphere.setFocus(focusD,dofAmt);
    atmosphere.updateShockwave(rawDt);

    renderer.info.reset();scene.updateMatrixWorld();camera.updateMatrixWorld();
    const moved=mirrorEye.distanceToSquared(camera.position)>.0004||mirrorOrientation.angleTo(camera.quaternion)>.0006;
    if(Math.abs(camera.position.x+8)<52&&Math.abs(camera.position.z-41)<42&&camera.position.y<42)
        captureBridgeReflection(renderer,scene,reflectionOmissions);

    // 水面反射智能节流：大幅消除阻尼惯性尾段的冗余全场景反射渲染
    const cfg=qualityTiers[qualityTier];
    const nearSea=followKun&&kun.pose.phase>=26&&kun.pose.phase<=81;
    const sinceReflect=now-reflectedAt;
    const refreshMirror=nearSea?sinceReflect>140:(moved?sinceReflect>=cfg.mirrorMoveMs:sinceReflect>=cfg.mirrorIdleMs);
    if(refreshMirror||reflectionAspect!==camera.aspect){
        profile?.begin('mirror');reflect(renderer,scene,camera);profile?.end('mirror');
        reflectedAt=now;reflectionAspect=camera.aspect;
        mirrorEye.copy(camera.position);mirrorOrientation.copy(camera.quaternion);
    }
    seaAction.updateWaves(renderer,voyageTime);seaAction.renderBelow(renderer,camera,innerWidth,innerHeight);

    renderer.setRenderTarget(sceneTarget);renderer.render(scene,camera);renderer.setRenderTarget(null);
    composer.render();

    if(++frames>=18||now-last>=450){
        const span=Math.max(1,now-last);
        fps=Math.round(frames*1000/span);
        frameMs=+(span/frames).toFixed(1);
        frames=0;last=now;
        const statusEl=document.querySelector('#status');
        statusEl.textContent=(followKun?voyagePhase(kun.pose.phase)+' · ':'')+`${cfg.short} · ${fps} FPS`;
        const metricsObj={
            walking,walkPart,profile:profile?.result(),fps,frameMs,
            qualityTier:cfg.short,preset:skyPresets[presetOrder[presetIdx]].id,
            objects,vertices,badVertices,samples:sceneTarget.samples,
            reflectSize:cfg.reflectSize,
            kunPhase:kun.pose.phase,kunHeight:kun.pose.p.y,
            drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,
            resolution:[renderer.domElement.width,renderer.domElement.height],
            camera:camera.position.toArray().map(v=>+v.toFixed(2))
        };
        document.querySelector('#metrics').textContent=JSON.stringify(metricsObj);
        if(!perfPanel.hidden){
            perfGrid.innerHTML=`
                <span>帧率 / 耗时</span><strong>${fps} FPS (${frameMs} ms)</strong>
                <span>画质档位</span><strong>${cfg.name}</strong>
                <span>渲染分辨率</span><strong>${renderer.domElement.width} × ${renderer.domElement.height}</strong>
                <span>多重采样</span><strong>${sceneTarget.samples>0?sceneTarget.samples+'× MSAA':'关闭'}</strong>
                <span>水面反射</span><strong>${cfg.reflectSize}²</strong>
                <span>绘制调用</span><strong>${renderer.info.render.calls}</strong>
                <span>三角面数</span><strong>${(renderer.info.render.triangles/1000).toFixed(1)}k</strong>
                <span>相机坐标</span><strong>${camera.position.x.toFixed(0)}, ${camera.position.y.toFixed(0)}, ${camera.position.z.toFixed(0)}</strong>
            `;
        }
    }
}

function openLinkedView(){
    if(location.hash==='#jinling'){if(cinemaActive)endCinema(false);startCinema(true);return;}
    if(location.hash==='#courtyards'){if(!walking||!walkingYards)startWalk(true);return;}
    if(location.hash==='#walk'){if(!walking||walkingYards)startWalk(false);return;}
    const view={celestial:'12',orbs:'13',sunbreak:'11',sect:'0',harbor:'4',gate:'1',bridge:'10',grove:'2',court:'2',stars:'3',hall:'8',kun:'kun',tide:'7',yards:'6',falls:'9',ridge:'5'}[location.hash.slice(1)];
    if(view){
        const btn=document.querySelector(`[data-view="${view}"]`);
        if(btn)selectViewButton(btn,true);
    }
}
addEventListener('hashchange',openLinkedView);
openLinkedView();
setProgress(100,'云开见日，山海已成');
await yieldFrame();
document.body.classList.add('ready');
document.querySelector('#loading').setAttribute('aria-hidden','true');
updateNavOverflow();

// 电影级离线确定性逐帧录制接口（仅 URL 携带 ?capture=1 时启用，正常游览零开销）
if(new URLSearchParams(location.search).has('capture')){
    let capT=0;
    const silentEvent=ev=>{
        if(ev.worldPos){
            spectacle.triggerPulse(ev.worldPos,ev.color,ev.maxR);
            if(ev.shock)atmosphere.triggerShockwave(ev.worldPos,ev.shock,ev.type==='orb'?.95:1.45,ev.color);
        }
    };
    window.__CAPTURE__={
        clay(){
            // 仅供审模。只从静态建模批次和远山取几何体，排除天气、法术、生物和后期。
            const set=new T.Scene(),stone=new T.MeshStandardMaterial({color:0xaaaaa8,roughness:.94,side:T.DoubleSide});
            set.background=new T.Color(0xe6e7e7);
            set.fog=new T.Fog(0xe6e7e7,157,330);
            for(const o of scene.children){
                if(!o.isMesh||!o.visible||!(o.userData.windRidge||o.userData.landBatch))continue;
                if(o.material.transparent||o.material.isMeshBasicMaterial)continue;
                const g=new T.Mesh(o.geometry,stone);g.castShadow=g.receiveShadow=true;set.add(g);
            }
            const waterline=new T.PlaneGeometry(810,810);
            const seaFloor=new T.Mesh(waterline,stone);
            seaFloor.rotation.x=-Math.PI/2;seaFloor.receiveShadow=true;set.add(seaFloor);
            const key=new T.DirectionalLight(0xffffff,3.25);
            key.position.set(86,128,53);key.castShadow=true;
            Object.assign(key.shadow.camera,{left:-117,right:117,bottom:-104,top:104,far:360});
            key.shadow.mapSize.set(4096,4096);key.shadow.normalBias=.047;key.shadow.bias=-.00008;
            set.add(key,new T.HemisphereLight(0xffffff,0xaaa9a8,1.04));
            renderer.shadowMap.needsUpdate=true;renderer.setRenderTarget(null);renderer.render(set,camera);
            key.shadow.dispose();waterline.dispose();stone.dispose();renderer.shadowMap.needsUpdate=true;
        },
        checkFluid(){return atmosphere.checkFluid(renderer);},
        ready:true,
        setPreset(idx){applyTimePreset(idx,false);},
        setCinemaUI(on,title='',caption='',curtain=0){
            document.body.classList.toggle('cinema',!!on);
            if(cinemaExitButton)cinemaExitButton.style.display='none';
            if(toastEl)toastEl.style.display='none';
            if(cinemaTitleEl)cinemaTitleEl.textContent=title;
            if(cinemaCaptionEl)cinemaCaptionEl.textContent=caption;
            if(cinemaCurtainEl)cinemaCurtainEl.style.opacity=String(curtain);
        },
        setCelestial(mode){
            if(mode==='off'){celestial.setEnabled(false);celestial.root.visible=false;}
            else if(mode==='replay'){celestial.replay();}
            else{celestial.setEnabled(true);}
        },
        setCamera(px,py,pz,tx,ty,tz,fov=42){
            camera.position.set(px,py,pz);
            controls.target.set(tx,ty,tz);
            if(Math.abs(camera.fov-fov)>.01){camera.fov=fov;camera.updateProjectionMatrix();}
            camera.lookAt(controls.target);
        },
        setGuardianTake(on=true){actionOffset=on?28:0;seaAction.reset();},
        step(dt=1/30){
            capT+=dt;
            const t=capT;
            weather.update(t);atmosphere.clock.value=t;aperture.update(renderer,t);swell.update(t);swell.updateFoam(renderer,t);sailTide(t,swell);
            worldTime=t;const voyageTime=t+actionOffset;kun.update(voyageTime);seaAction.update(voyageTime);
            fallMaterial.uniforms.time.value=t;updateEastFalls(t);
            updateDisciples(t);groom.update(t,camera);sectAtmo.update(t);aaaWorld.update(t);
            livingWorld.update(t);spectacle.update(t,dt);xianAura.update(t);
            lightGuardian(t,dt,silentEvent);sect.animateArmillary?.(t);
            causticsState.time.value=t;kunTrail.update(t);
            rainWeather.update(t,dt,camera.position);
            animateCourt(t);birdUniforms.uTime.value=t;
            const focusD=camera.position.distanceTo(controls.target);
            atmosphere.setFocus(focusD,T.MathUtils.clamp((62-focusD)/44,0,.38));
            atmosphere.updateShockwave(dt);
            renderer.shadowMap.needsUpdate=true;
            scene.updateMatrixWorld();camera.updateMatrixWorld();
            if(Math.abs(camera.position.x+8)<52&&Math.abs(camera.position.z-41)<42&&camera.position.y<42)
                captureBridgeReflection(renderer,scene,reflectionOmissions);
            reflect(renderer,scene,camera);
            seaAction.updateWaves(renderer,voyageTime);seaAction.renderBelow(renderer,camera,innerWidth,innerHeight);

            renderer.setRenderTarget(sceneTarget);renderer.render(scene,camera);renderer.setRenderTarget(null);
            composer.render();
            return t;
        }
    };
}else{
    rafId=requestAnimationFrame(tick);
}

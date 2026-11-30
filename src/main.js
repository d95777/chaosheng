import {courtyardBamboo,windPine} from './coastal-plants.js';
import {lightWendao} from './wendao-hall.js';
import {buildTideBridge,onBridgeApproach} from './tide-bridge.js';
import {terrainSurfaces} from './geology.js';
import {captureBridgeReflection} from './rain-stone.js';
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
import {V,R,random,fbm,createWorld,materials,cliff,vegetation} from './world.js';

import {enrichTerrain} from './detail.js';
import {contactPass} from './contact.js';
import {seededRockMaps} from './strata-noise.js';
import {addMountain,buildFootings,dwellings,plantSlopes,ground} from './mountain-city.js';
import {buildSect} from './sect-architecture.js';
import {swordCourt} from './sword-court.js';
import {buildWeather} from './weather.js';
import {sunVector} from './painted-sky.js';
import {plantGroom} from './plant-groom.js';
import {groomIslets} from './garden-floor.js';
import {plantHeadland} from './headland.js';
import {buildHarbor} from './harbor.js';
import {kunSea} from './kun-sea.js';
import {replayFrom,voyagePhase} from './kun-voyage.js';
import {createKun} from './sky-kun.js';
import {growCliffGardens} from './ecology.js';

await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));

const scene=new T.Scene();scene.fog=new T.Fog('#9bb8c9',145,480);
const camera=new T.PerspectiveCamera(42,innerWidth/innerHeight,.2,2200);
const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
const profile=renderProfile(renderer);
renderer.setPixelRatio(Math.min(devicePixelRatio*2,2));renderer.setSize(innerWidth,innerHeight);
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.98;
renderer.info.autoReset=false;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
document.querySelector('#stage').appendChild(renderer.domElement);
scene.add(new T.HemisphereLight('#c6def7','#b49b79',.54));
// 海面与开阔天空的回光照进朝海的檐廊。
const seaFill=new T.DirectionalLight('#c4dbeb',.29);
seaFill.position.set(.52,.43,1.0);scene.add(seaFill);
const sun=new T.DirectionalLight('#ffd39a',5.9);
sun.position.copy(sunVector).multiplyScalar(115);sun.castShadow=true;
sun.shadow.mapSize.set(4096,4096);
Object.assign(sun.shadow.camera,{left:-78,right:78,top:85,bottom:-71,near:1,far:235});
sun.shadow.bias=-.00016;sun.shadow.normalBias=.037;scene.add(sun);

const sky=new T.Mesh(new T.SphereGeometry(1800,48,32),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{sun:{value:V(-.62,.43,-.65).normalize()}},vertexShader:'varying vec3 dir;void main(){dir=position;vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=clip.xyww;}',fragmentShader:`varying vec3 dir;uniform vec3 sun;void main(){vec3 d=normalize(dir);float h=max(d.y,0.);vec3 c=mix(vec3(.42,.62,.68),vec3(.065,.22,.36),pow(h,.6));float glow=pow(max(dot(d,sun),0.),14.);c+=vec3(.64,.37,.13)*glow;float disc=smoothstep(.9991,.9994,dot(d,sun));c=mix(c,vec3(3.,2.5,1.6),disc);gl_FragColor=vec4(c,1.);}`}));sky.frustumCulled=false;scene.add(sky);
const world=createWorld(scene),mat=materials(),groom=plantGroom(scene),plants=vegetation(world,groom);

Object.assign(mat.rock,seededRockMaps(T));
mat.rock.color.set(0xffffff);
addMountain(world,mat);
shapeCoast(scene,world,mat,groom);
buildFootings(world,mat);
const sect=buildSect(world,mat,dwellings);lightWendao(scene);
// 前景花园岩体注册之后，桥台按实际岸壁三角面埋脚。
cliff(world,mat.rock,-16,-3,62,20,13,23,1.4);
buildTideBridge(world,mat,ground,terrainSurfaces.at(-1));
const animateCourt=swordCourt(scene,world,mat,sect);
for(const p of [[-35,-2,40,8,10,6,1],[34,-2,32,11,8,9,1],[-42,-3,66,8,9,12,1]])cliff(world,mat.rock,...p);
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
            world.beam(at.clone().add(V(0,post,0)),q.add(V(0,j===3?1.75-.76*Math.sin(Math.PI*(i+1)/n):.92,0)),.051,mat.wood);
            if(i===0&&j!==4)world.beam(V(at.x,Math.min(ground(at.x,at.z),at.y)-.2,at.z),at,.17,mat.stone);
        }
    }
}
// 地表草叶和花簇，真实交叉花瓣与弯曲草叶。
courtyardBamboo(world,groom);
groomIslets(groom);plantHeadland(scene,world,mat,groom);
const cliffGardenCount=ridgeTrees+growCliffGardens(plants);enrichTerrain(scene,world,mat,plants);const sailTide=buildHarbor(scene,world,mat);plants.flush();world.flush();

// 真实平面反射叠加连续变化的细浪与远处雾色。
const water=new Reflector(oceanGrid(),{textureWidth:2048,textureHeight:2048,clipBias:.01,color:'#6e9dae',multisample:0});water.rotation.x=-Math.PI/2;water.position.y=.12;
const swell=dressWater(water,scene,mat.rock,sunVector);
scene.add(water);const reflect=water.onBeforeRender.bind(water);water.onBeforeRender=()=>{};

const updateDisciples=sectDisciples(scene);
const weather=await buildWeather(scene,sky,renderer);const {cloudmap}=weather;water.material.uniforms.panorama={value:weather.panorama};
const kun=createKun(scene),seaAction=kunSea(scene,water,kun,swell);
const outdoor=coastalEnvironment(renderer,weather.panorama);
scene.environment=outdoor.texture;scene.environmentIntensity=.68;

const updateEastFalls=eastFalls(scene,swell,weather.panorama);
// 西峰细流沿原有山沟入海。
const fallMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{time:{value:0}},vertexShader:'varying vec2 uvv;void main(){uvv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec2 uvv;uniform float time;void main(){float lines=sin(uvv.x*119.+sin(uvv.y*17.+time+uvv.x*9.)*3.6+sin(uvv.x*39.)*3.)*.5+.5;float flow=sin(uvv.y*90.+time*8.+uvv.x*15.)*.5+.5;float edge=smoothstep(0.,.13,uvv.x)*smoothstep(0.,.13,1.-uvv.x);float alpha=edge*(.12+pow(lines,3.)*.23+flow*.08);gl_FragColor=vec4(mix(vec3(.42,.69,.72),vec3(.91,.97,.89),lines*.6+flow*.2),alpha);}`});
// 水带的每条横断面分别贴合网格，水源嵌进岩缝，抵达海平面时收口。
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

// 城旗、空中海鸟与飘浮种子提供不同尺度的生命感。
const birds=[];const birdmat=new T.MeshBasicMaterial({color:'#343d3c'});for(let i=0;i<18;i++){let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-.6,0,0,0,0,.15,0,.03,-.15,0,0,.15,.6,0,0,0,.03,-.15],3));g.computeVertexNormals();const b=new T.Mesh(g,birdmat);b.material.side=T.DoubleSide;scene.add(b);birds.push({mesh:b,r:R(19,40),height:R(27,48),offset:R(0,Math.PI*2),speed:R(.035,.075)});}
const motegeo=new T.BufferGeometry(),motes=[];for(let i=0;i<160;i++)motes.push(R(-34,18),R(10,24),R(12,75));motegeo.setAttribute('position',new T.Float32BufferAttribute(motes,3));const motesMesh=new T.Points(motegeo,new T.PointsMaterial({color:'#ffe6a7',size:.065,transparent:true,opacity:.7,depthWrite:false}));scene.add(motesMesh);

// 先在有独立覆盖样本的场景缓冲区解析颜色和深度，再处理雾与辉光。
const gl=renderer.getContext();
const colorSamples=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES);
const depthSamples=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,gl.SAMPLES);
const sceneSamples=Math.max(0,...Array.from(colorSamples??[]).filter(n=>n<=4&&depthSamples?.includes(n)));
const sceneTarget=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,
    depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),samples:sceneSamples});
const coverageMaterials=new Set();
scene.traverse(o=>{
    const m=o.material;
    if(m?.isMeshStandardMaterial&&m.alphaTest>0)coverageMaterials.add(m);
});
const composer=new EffectComposer(renderer);
composer.renderTarget1.depthBuffer=false;composer.renderTarget2.depthBuffer=false;
const atmosphere=contactPass(sceneTarget,camera,sun,profile);
if(profile)scene.traverse(mesh=>{
    if(mesh.material!==mat.rock)return;
    mesh.onBeforeRender=(r,s,c)=>{if(c===camera)profile.begin('rock');};
    mesh.onAfterRender=(r,s,c)=>{if(c===camera)profile.end('rock');};
});
composer.addPass(atmosphere);
cloudShadows(scene,weather.panorama,sunVector,atmosphere.clock);
const bloom=new UnrealBloomPass(new T.Vector2(innerWidth,innerHeight),.105,.48,1.78);composer.addPass(bloom);composer.addPass(new OutputPass());composer.addPass(new SMAAPass(innerWidth*renderer.getPixelRatio(),innerHeight*renderer.getPixelRatio()));
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.045;controls.minDistance=4.5;controls.maxDistance=220;controls.maxPolarAngle=Math.PI*.49;controls.target.set(-3,25,0);
const views=[{p:V(55,46,111),t:V(-4,24,-2)},{p:V(0,18.5,49),t:V(-8,17.6,24)},{p:V(-14.9,21.1,69.4),t:V(-22,12.8,63)},{p:V(49,65,-12),t:V(33,56.8,-34)},{p:V(43.1,3.15,20.8),t:V(25.5,4.8,12.8)},{p:V(3,77,-102),t:V(-5,23,-13)},{p:V(44,44,36),t:V(10,15,7.5)},{p:V(52,7.8,70),t:V(20,4.2,22)},{p:V(17,44,19),t:V(-5,38,-14)},{p:V(56,31,60),t:V(37.6,20,-19.2)},{p:V(17.5,17.5,40.4),t:V(-8,9.45,37.4)},{p:V(31,36,134),t:V(52,66,-5)}];camera.position.copy(views[0].p);controls.target.copy(views[0].t);controls.update();
let transition=null,touring=false,quality=true;
let followKun=false,lastKunYaw=0,actionOffset=0,worldTime=0;
const trackingCenter=new T.Vector3();
const verticalAxis=V(0,1,0);
const lastKunPosition=new T.Vector3(),kunTarget=new T.Vector3(),kunEye=new T.Vector3();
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
    if(walking){const same=walkingYards===yards;endWalk();if(same)return;}
    walkingYards=yards;previousFov=camera.fov;
    if(yards){camera.fov=58;camera.updateProjectionMatrix();}
    walking=true;walkStart=null;walkPart='';followKun=false;touring=false;transition=null;
    controls.maxPolarAngle=Math.PI*.92;
    const btn=yards?yardButton:walkButton;btn.textContent=yards?'结束看院':'结束步行';btn.setAttribute('aria-pressed','true');
    document.querySelectorAll('nav .active').forEach(b=>b.classList.remove('active'));
    document.querySelector('#tour').classList.remove('active');
    if(yards)yardButton.classList.add('active');
}
walkButton.onclick=()=>startWalk(false);yardButton.onclick=()=>startWalk(true);
addEventListener('keydown',e=>{if(e.key==='Escape')endWalk();});
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{
    endWalk();
    const [region,name,caption]=places[b.dataset.view];
    document.querySelector('#title span').textContent=region;
    document.querySelector('#title h1').textContent=name;
    document.querySelector('#title p').textContent=caption;
    followKun=b.dataset.view==='kun';
    sightKun();
    controls.maxPolarAngle=Math.PI*.92;
    const view=followKun?{p:kunEye,t:kunTarget}:views[Number(b.dataset.view)];
    transition={from:camera.position.clone(),target:controls.target.clone(),to:view.p,toTarget:view.t,start:null,polar:['4','11'].includes(b.dataset.view)?1.93:Math.PI*.49};
    lastKunPosition.copy(trackingCenter);lastKunYaw=shotYaw();
    document.querySelectorAll('[data-view]').forEach(x=>x.classList.toggle('active',x===b));
    touring=false;document.querySelector('#tour').classList.remove('active');
});
document.querySelector('#dive').onclick=()=>{
    actionOffset=replayFrom-worldTime;kun.update(replayFrom);seaAction.reset();
    document.querySelector('[data-view="kun"]').click();
};
document.querySelector('#tour').onclick=()=>{endWalk();touring=!touring;document.querySelector('#tour').classList.toggle('active',touring);};
controls.addEventListener('start',()=>{endWalk();transition=null;touring=false;document.querySelector('#tour').classList.remove('active');});
function immersive(){document.body.classList.toggle('immersed');}document.querySelector('#hide').onclick=immersive;document.querySelector('#restore').onclick=immersive;addEventListener('keydown',e=>{if(e.key.toLowerCase()==='h')immersive();});
function resize(){
    const maxDimension=renderer.capabilities.maxTextureSize;
    const samples=quality?sceneSamples:0;
    const pixelBudget=samples>0?4_450_000:8_300_000;
    const ratio=quality?Math.min(2,Math.sqrt(pixelBudget/(innerWidth*innerHeight)),maxDimension/Math.max(innerWidth,innerHeight)):1;
    if(sceneTarget.samples!==samples){sceneTarget.dispose();sceneTarget.samples=samples;}
    for(const m of coverageMaterials){
        if(m.alphaToCoverage!==(samples>0)){m.alphaToCoverage=samples>0;m.needsUpdate=true;}
    }
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
    renderer.setPixelRatio(ratio);renderer.setSize(innerWidth,innerHeight);
    sceneTarget.setSize(renderer.domElement.width,renderer.domElement.height);
    atmosphere.setMistQuality(sceneTarget.width,sceneTarget.height,quality);
    composer.setPixelRatio(ratio);composer.setSize(innerWidth,innerHeight);
}
document.querySelector('#quality').onclick=()=>{
    quality=!quality;weather.setQuality(quality);resize();
    document.querySelector('#quality').textContent=quality?'极致画质':'流畅画质';
};
resize();addEventListener('resize',resize);
let badVertices=0,vertices=0,objects=0;scene.traverse(o=>{if(o.geometry?.attributes.position){objects++;const p=o.geometry.attributes.position;vertices+=p.count;for(const n of p.array)if(!Number.isFinite(n))badVertices++;}});console.info('主城几何检查',JSON.stringify({objects,vertices,badVertices,cliffGardenCount}));
// 风过树梢时刷新枝叶的投影，同一帧的水面反射和主画面共用阴影图。
let foliageShadowAt=-Infinity;
renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
let reflectedAt=-Infinity,reflectionAspect=0;
const mirrorEye=new T.Vector3(Infinity,0,0),mirrorOrientation=new T.Quaternion();
let frames=0,last=performance.now(),fps=0;const start=performance.now();
const reflectionOmissions=[water,kun.group,motesMesh,...birds.map(b=>b.mesh)];
let previousFrame=start;
function tick(now){requestAnimationFrame(tick);
 const elapsed=Math.max(0,Math.min(.12,(now-previousFrame)/1000));previousFrame=now;
 const t=Math.max(0,(now-start)/1000);weather.update(t);swell.update(t);swell.updateFoam(renderer,t);sailTide(t,swell);worldTime=t;const voyageTime=t+actionOffset;kun.update(voyageTime);seaAction.update(voyageTime);
 if(followKun){
     sightKun();
     if(!transition){
         camera.position.sub(lastKunPosition).applyAxisAngle(verticalAxis,shotYaw()-lastKunYaw).add(trackingCenter);
         controls.target.sub(lastKunPosition).applyAxisAngle(verticalAxis,shotYaw()-lastKunYaw).add(trackingCenter);
     }
     lastKunPosition.copy(trackingCenter);lastKunYaw=shotYaw();
 }
 fallMaterial.uniforms.time.value=t;updateEastFalls(t);
 if(transition){
     transition.start??=now;
     const progress=T.MathUtils.clamp((now-transition.start)/2200,0,1);
     const eased=progress*progress*(3-2*progress);
     camera.position.lerpVectors(transition.from,transition.to,eased);
     controls.target.lerpVectors(transition.target,transition.toTarget,eased);
     if(progress===1){controls.maxPolarAngle=transition.polar??Math.PI*.49;transition=null;}
 }
 if(touring){const offset=camera.position.clone().sub(controls.target);offset.applyAxisAngle(V(0,1,0),.036*elapsed);camera.position.copy(controls.target).add(offset);}
 if(walking){
     walkStart??=now;
     const seconds=(now-walkStart)/1000,pose=walkingYards?yardRoute.sample(seconds):walkPose(seconds);
     camera.position.copy(pose.position);controls.target.copy(pose.target);camera.lookAt(pose.target);
     if(walkPart!==pose.part){
         walkPart=pose.part;
         document.querySelector('#title span').textContent=walkingYards?'弟子院':'步行入宗';
         document.querySelector('#title h1').textContent=walkingYards?walkPart:walkLabels[walkPart][0];
         document.querySelector('#title p').textContent=walkingYards?pose.caption:walkLabels[walkPart][1];
     }
     if(walkingYards&&seconds>yardRoute.duration-1.5){
         const blend=T.MathUtils.smoothstep(seconds,yardRoute.duration-1.5,yardRoute.duration);
         camera.fov=T.MathUtils.lerp(58,previousFov,blend);camera.updateProjectionMatrix();
     }
     if(seconds>=(walkingYards?yardRoute.duration:walkDuration))endWalk();
 }else controls.update();
 updateDisciples(t);groom.update(t,camera);
 if(t-foliageShadowAt>(fps>28 ? .32 : .78)){renderer.shadowMap.needsUpdate=true;foliageShadowAt=t;}
 animateCourt(t);
 for(const b of birds){const a=t*b.speed+b.offset;b.mesh.position.set(Math.cos(a)*b.r-3,b.height+Math.sin(t*.3+b.offset)*1.4,Math.sin(a)*b.r-8);b.mesh.rotation.y=-a;b.mesh.rotation.z=Math.sin(t*2+b.offset)*.15;const p=b.mesh.geometry.attributes.position;p.setY(0,Math.sin(t*3+b.offset)*.2);p.setY(4,Math.sin(t*3+b.offset)*.2);p.needsUpdate=true;}
 renderer.info.reset();scene.updateMatrixWorld();camera.updateMatrixWorld();const moved=mirrorEye.distanceToSquared(camera.position)>.00001||mirrorOrientation.angleTo(camera.quaternion)>.0001;
 if(Math.abs(camera.position.x+8)<52&&Math.abs(camera.position.z-41)<42&&camera.position.y<42)
     captureBridgeReflection(renderer,scene,reflectionOmissions);
 const nearSea=followKun&&kun.pose.phase>=26&&kun.pose.phase<=81;
 const refreshMirror=nearSea?now-reflectedAt>150:moved||now-reflectedAt>(quality?180:330);
 if(refreshMirror||reflectionAspect!==camera.aspect){
     profile?.begin('mirror');reflect(renderer,scene,camera);profile?.end('mirror');reflectedAt=now;reflectionAspect=camera.aspect;
     mirrorEye.copy(camera.position);mirrorOrientation.copy(camera.quaternion);
 }
 seaAction.updateWaves(renderer,voyageTime);seaAction.renderBelow(renderer,camera,innerWidth,innerHeight);
 atmosphere.clock.value=t;
 renderer.setRenderTarget(sceneTarget);renderer.render(scene,camera);renderer.setRenderTarget(null);
 composer.render();
 if(++frames>=22||now-last>=600){fps=Math.round(frames*1000/(now-last));frames=0;last=now;
     document.querySelector('#status').textContent=(followKun?voyagePhase(kun.pose.phase)+' · ':'')+`${quality?'极致':'流畅'} · ${fps} 帧/秒`;document.querySelector('#metrics').textContent=JSON.stringify({walking,walkPart,profile:profile?.result(),fps,objects,vertices,badVertices,samples:sceneTarget.samples,kunPhase:kun.pose.phase,kunHeight:kun.pose.p.y,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,resolution:[renderer.domElement.width,renderer.domElement.height],camera:camera.position.toArray()});}
}
function openLinkedView(){
    if(location.hash==='#courtyards'){if(!walking||!walkingYards)startWalk(true);return;}
    if(location.hash==='#walk'){if(!walking||walkingYards)startWalk(false);return;}
    const view={sunbreak:'11',sect:'0',harbor:'4',gate:'1',bridge:'10',grove:'2',court:'2',stars:'3',hall:'8',kun:'kun',tide:'7',yards:'6',falls:'9'}[location.hash.slice(1)];
    if(view)document.querySelector(`[data-view="${view}"]`).click();
}
addEventListener('hashchange',openLinkedView);openLinkedView();
document.body.classList.add('ready');document.querySelector('#loading').setAttribute('aria-hidden','true');requestAnimationFrame(tick);

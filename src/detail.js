import {sunVector} from './painted-sky.js';
import {rainStone} from './rain-stone.js';
import {causticsState,causticsGLSL} from './water-caustics.js';
import {dampMap} from './fall-channel.js';
import {ground,cityOccupied,marketSites} from './mountain-city.js';
import * as T from 'three';
import {V,R,random,cliff,fbm} from './world.js';

export function enrichTerrain(scene,world,mat,plants){
 mat.stone.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 stonePosition;varying vec3 stoneNormal;').replace('#include <begin_vertex>','#include <begin_vertex>\nstonePosition=(modelMatrix*vec4(position,1.)).xyz;stoneNormal=normalize(mat3(modelMatrix)*normal);');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 stonePosition;varying vec3 stoneNormal;').replace('#include <map_fragment>',`vec3 ns=abs(stoneNormal);vec2 coords=ns.x>ns.z?stonePosition.zy:stonePosition.xy;if(ns.y>.75)coords=stonePosition.xz;vec4 sampledDiffuseColor=texture2D(map,coords/vec2(4.,3.2));diffuseColor*=sampledDiffuseColor;`)
   .replace('#include <normal_fragment_maps>',`
       vec2 masonryUv=coords/vec2(4.,3.2);
       float stoneHeight=texture2D(bumpMap,masonryUv).r*bumpScale;
       normal=perturbNormalArb(-vViewPosition,normal,vec2(dFdx(stoneHeight),dFdy(stoneHeight)),faceDirection);
   `);
 };
 rainStone(mat.stone);
 // 世界空间岩层和苔藓保持跨网格连续，不依赖简单拉伸贴图。
 const watercourseMoisture=dampMap({DataTexture:T.DataTexture,LinearFilter:T.LinearFilter});
 mat.rock.onBeforeCompile=shader=>{
  shader.uniforms.watercourseMoisture={value:watercourseMoisture};
  shader.uniforms.rockSun={value:sunVector};
  shader.uniforms.jointMap={value:mat.rock.userData.joints};
  shader.uniforms.uCausticTime=causticsState.time;
  shader.uniforms.uCausticDay=causticsState.day;
  shader.uniforms.uCausticDusk=causticsState.dusk;
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 terrainPosition; varying vec3 terrainNormal;').replace('#include <begin_vertex>','#include <begin_vertex>\nterrainPosition=(modelMatrix*vec4(position,1.)).xyz;terrainNormal=normalize(mat3(modelMatrix)*normal);');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
  varying vec3 terrainPosition;varying vec3 terrainNormal;
  ${causticsGLSL}
  float thash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  float tn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(thash(i),thash(i+vec3(1,0,0)),f.x),mix(thash(i+vec3(0,1,0)),thash(i+vec3(1,1,0)),f.x),f.y),mix(mix(thash(i+vec3(0,0,1)),thash(i+vec3(1,0,1)),f.x),mix(thash(i+vec3(0,1,1)),thash(i+vec3(1,1,1)),f.x),f.y),f.z);}
  uniform sampler2D jointMap,watercourseMoisture;uniform vec3 rockSun;
  vec4 jointsAt(vec3 p){
      vec2 uv=vec2(.79*p.x+.54*p.z+.18*p.y,p.y-.22*p.x+.16*p.z)*.032;
      uv+=vec2(tn(p*.075),tn(p*.063+8.2))*.055;
      return texture2D(jointMap,uv);
  }

  `).replace('#include <map_fragment>',`
      vec3 weights=pow(abs(normalize(terrainNormal)),vec3(4.));weights/=max(.001,dot(weights,vec3(1.)));
      vec3 p=terrainPosition*.105;
      vec3 base=texture2D(map,p.zy).rgb*weights.x+texture2D(map,p.xz).rgb*weights.y+texture2D(map,p.xy).rgb*weights.z;
      vec3 chip=texture2D(map,p.zy*6.37+.32).rgb*weights.x+texture2D(map,p.xz*6.37+.32).rgb*weights.y+texture2D(map,p.xy*6.37+.32).rgb*weights.z;
      diffuseColor.rgb*=base*(.80+.80*chip);
  `).replace('#include <normal_fragment_maps>',`
      vec3 wn=normalize(terrainNormal);
      vec3 w=pow(abs(wn),vec3(4.));w/=max(.001,dot(w,vec3(1.)));
      vec3 rp=terrainPosition*.105;
      vec3 nx=texture2D(normalMap,rp.zy).xyz*2.-1.,ny=texture2D(normalMap,rp.xz).xyz*2.-1.,nz=texture2D(normalMap,rp.xy).xyz*2.-1.;
      vec3 bump=vec3(nx.z*sign(wn.x),nx.y,nx.x)*w.x+vec3(ny.x,ny.z*sign(wn.y),ny.y)*w.y+vec3(nz.x,nz.y,nz.z*sign(wn.z))*w.z;
      vec3 gritX=texture2D(normalMap,rp.zy*5.73+.21).rgb*2.-1.;
      vec3 gritY=texture2D(normalMap,rp.xz*5.73+.21).rgb*2.-1.;
      vec3 gritZ=texture2D(normalMap,rp.xy*5.73+.21).rgb*2.-1.;
      bump+=.23*(w.x*vec3(0.,gritX.y,gritX.x)+w.y*vec3(gritY.x,0.,gritY.y)+w.z*vec3(gritZ.xy,0.));
      vec4 joint=jointsAt(terrainPosition);
      vec2 slo=(joint.gb-.5)*2.;
      vec3 grad=vec3(.79*slo.x-.22*slo.y,.18*slo.x+slo.y,.54*slo.x+.16*slo.y);
      vec3 rockNormal=normalize(mix(wn,bump,.54)+(grad-wn*dot(grad,wn))*(.53*(1.-smoothstep(.3,.88,wn.y))));
      normal=normalize(mat3(viewMatrix)*rockNormal);
      // 在视空间由连续的高度场恢复细节法线。远处衰减，防止亮面随相机移动闪动。
      vec3 dxStone=dFdx(-vViewPosition),dyStone=dFdy(-vViewPosition);
      vec3 txStone=cross(dyStone,normal),tyStone=cross(normal,dxStone);
      float determinantStone=dot(dxStone,txStone);
      vec3 slopeStone=(dFdx(rockHeight)*txStone+dFdy(rockHeight)*tyStone)*
          sign(determinantStone)/max(.000001,abs(determinantStone));
      normal=normalize(normal-(.32+.68*closeRock)*slopeStone/(1.+.49*length(slopeStone)));
  `).replace('#include <color_fragment>',`#include <color_fragment>
  vec3 q=terrainPosition;float broad=tn(q*.19),grain=tn(q*3.2),fine=tn(q*11.);float stratum=sin(q.y*2.4+tn(q*.24)*5.);float crevice=smoothstep(.72,.93,tn(vec3(q.x*1.1,q.y*.19,q.z*1.1)));
  diffuseColor.rgb*=.66+broad*.65+grain*.18;
  float tilt=q.y*.79+q.x*.075+q.z*.19+tn(q*.17)*1.7;
  float fault=1.-smoothstep(.02,.155,abs(sin(q.x*.74+q.z*.43+tn(q*.17)*4.+tn(q*.71)*.67)));
  float mineral=smoothstep(.36,.76,tn(q*.145+vec3(14.,2.,6.)));
  diffuseColor.rgb*=mix(vec3(.92,.97,1.01),vec3(1.07,1.01,.92),mineral);
  diffuseColor.rgb*=1.-crevice*.27-fault*(.13+.24*grain);
  diffuseColor.rgb*=1.-.23*jointsAt(q).r*(1.-smoothstep(.3,.85,terrainNormal.y));
  diffuseColor.rgb+=vec3(.075,.064,.052)*mineral*(1.-smoothstep(.016,.12,abs(sin(tilt))));
  diffuseColor.rgb*=.88+.12*smoothstep(-.8,-.55,stratum);
  float bedding=q.y*.41+q.z*.093-q.x*.12+tn(q*.072)*2.8;
  float shale=smoothstep(-.35,.7,sin(bedding))*smoothstep(.26,.68,tn(q*.09+26.));
  diffuseColor.rgb*=mix(vec3(1.),vec3(.65,.74,.77),shale*.68);
  // 岩棚背阴处留苔，雨水沿层理渗下；迎光断口保留暖灰色的裸岩。
  vec3 cliffN=normalize(terrainNormal);
  float shelter=1.-smoothstep(.04,.78,dot(cliffN,rockSun));
  float ledgeSoil=smoothstep(.08,.70,cliffN.y);
  float striation=tn(vec3(q.x*.65,q.y*.066,q.z*.61)+broad*1.8);
  float runoff=smoothstep(.54,.74,striation+.15*(grain-.5));
  float seams=jointsAt(q).r;
  // 以同一组岩缝决定渗水、苔斑和微观起伏，避开浪花直接拍打的潮线。
  vec3 eroded=q+vec3(.066*grain+.31*broad,.076*grain+.22*striation,.053*grain-.16*broad);
  vec3 weightStone=pow(abs(cliffN),vec3(3.));
  weightStone/=max(.0001,dot(weightStone,vec3(1.)));
  vec2 uvWest=vec2(eroded.z-.13*eroded.y,eroded.y+.18*eroded.z);
  vec2 uvEast=vec2(eroded.x+.18*eroded.y,eroded.y-.23*eroded.x);
  vec4 scaleStone=texture2D(jointMap,uvWest*vec2(.081,.119))*weightStone.x
      +texture2D(jointMap,eroded.xz*.097)*weightStone.y
      +texture2D(jointMap,uvEast*vec2(.084,.127))*weightStone.z;
  vec4 gritStone=texture2D(jointMap,uvWest*.26)*weightStone.x
      +texture2D(jointMap,eroded.xz*.33)*weightStone.y
      +texture2D(jointMap,uvEast*.31)*weightStone.z;
  float closeRock=1.-smoothstep(35.,141.,length(vViewPosition));
  float reliefLine=(scaleStone.r*(.31+.54*runoff)+gritStone.r*.31*closeRock)*smoothstep(.19,.63,broad+.22*(grain-.5));
  float flake=tn(q*vec3(2.62,5.3,3.52)+striation*1.54);
  float dots=texture2D(map,q.zy*1.47).r*weightStone.x+texture2D(map,q.xz*1.47).r*weightStone.y
      +texture2D(map,q.xy*1.47).r*weightStone.z;
  float granules=clamp(3.6*(dots-.30),-.52,.52)*closeRock;
  float skin=.45*grain+.32*fine+.23*flake+.46*granules;
  float wetSeam=max(seams,.84*scaleStone.r);
  float overhang=smoothstep(-.57,.05,cliffN.y);
  float moisture=.34*ledgeSoil+.19*shelter+.26*runoff+.28*wetSeam+.21*crevice;
  float mossBed=moisture+.31*(broad-.46)+.32*(skin-.46)+.14*(flake-.52);
  float fringe=.04+.32*fwidth(mossBed);
  float growth=smoothstep(.484-fringe,.52+fringe,mossBed);
  growth*=smoothstep(.84,3.25,q.y)*overhang;
  vec3 lichen=mix(vec3(.012,.037,.015),vec3(.087,.164,.048),
      smoothstep(.25,.76,skin+.11*ledgeSoil+.055*(1.-shelter)));
  float flakeHeight=(.48*flake+.24*scaleStone.a+.28*grain-.58*reliefLine);
  float rimGrowth=4.*growth*(1.-growth);
  float rockHeight=.057*flakeHeight+.029*growth*(.64+.72*skin)+.016*granules-.056*seams;
  diffuseColor.rgb*=clamp(.87+.28*flakeHeight+.124*(scaleStone.a-.5)+.32*granules-.31*reliefLine,.44,1.26);
  diffuseColor.rgb=mix(diffuseColor.rgb,lichen*(.48+.86*fine+.21*flake+.54*granules),growth*.87);
  diffuseColor.rgb*=1.-.19*rimGrowth;
  diffuseColor.rgb*=mix(vec3(1.),vec3(.74,.80,.77),runoff*(1.-ledgeSoil)*(.36+.64*shelter));
  diffuseColor.rgb*=.94+fine*.12;
  float tideLine=1.-smoothstep(.45,2.05,q.y+.52*(broad-.5));
  float seep=crevice*smoothstep(.62,.90,mineral)*(1.-smoothstep(3.,10.,q.y));
  float sprayWet=texture2D(watercourseMoisture,clamp((q.xz-vec2(28.,-33.))/vec2(22.,26.),0.,1.)).r;
  float ledge=smoothstep(.28,.80,terrainNormal.y)*smoothstep(.46,.64,broad+.10*(grain-.5));
  float wetness=clamp(.89*tideLine+.46*seep+sprayWet+.44*ledge+.36*runoff*(1.-ledgeSoil),0.,1.);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.63,.81,.82),sprayWet);
  float bluff=(1.-smoothstep(-58.,-49.,q.x))*smoothstep(-50.,-35.,q.z)*smoothstep(8.,29.,q.y);
  float sunFace=smoothstep(.17,.84,dot(normalize(terrainNormal),rockSun));
  float pocket=smoothstep(.55,.76,tn(q*.17+11.)+.12*tn(q*.64))*smoothstep(.22,.63,terrainNormal.y);
  diffuseColor.rgb*=mix(vec3(1.),vec3(1.18,1.12,1.04),sunFace*bluff);
  diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.47,.61,.41),bluff*pocket);
  // 3A 扫描级垂直雨蚀深沟与岩壁沧桑微暗化，强化近景悬崖雕塑厚重感
  float rainGroove=smoothstep(.58,.86,tn(vec3(q.x*.92,q.y*.12,q.z*.92)+broad*1.4))*(1.-smoothstep(.35,.82,terrainNormal.y));
  diffuseColor.rgb*=1.-.18*rainGroove;
  diffuseColor.rgb*=mix(1.,.50,wetness);
  `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(mix(.77+.17*grain,.27+.13*grain,clamp(wetness+.25*wetSeam,0.,1.)),.96,growth*.91);
      // 裸岩迎光面极轻微石英颗粒微反光
      roughnessFactor=clamp(roughnessFactor-.05*smoothstep(.70,.95,grain)*(1.-growth),0.14,0.98);
  `).replace('#include <opaque_fragment>',`outgoingLight+=waterCausticBounce(terrainPosition,normalize(terrainNormal),7.2,.44)*diffuseColor.rgb;
      #include <opaque_fragment>`);
 };
 // 小片树丛只种在实际岩面，街巷交由建筑场地排布。
 for(const [x,z,size] of [[-28,12,.52],[-26,15,.7],[23,1,.53],[18,11,.62],[17,13,.55]]){
     if(!cityOccupied(x,z,1.4))plants.tree(x,ground(x,z)-.12,z,size,1);
 }

}

export function enrichCity(world,mat,a){
 // 主立面的成组细柱、尖塔和雕刻壁龛。
 for(const x of [-10.05,-8.8,-1.2,.05]){
  world.cyl(.14,.18,12.8,mat.trim,V(x,36.7,-8.35),10);
  for(const y of [30.6,36.3,43.1])world.cyl(.24,.25,.24,mat.trim,V(x,y,-8.35),10);
  world.cyl(.02,.24,1.7,mat.trim,V(x,44,-8.35),8);
  world.add(new T.OctahedronGeometry(.18),mat.bronze,V(x,45,-8.35),V(),V(.6,1.6,.6));
 }
 for(const x of [-9.5,-.5]){
  world.box(.9,.22,.6,mat.trim,V(x,35.2,-8.5));
  world.cyl(.12,.24,1,mat.trim,V(x,35.82,-8.5),10);
  world.add(new T.SphereGeometry(.16,12,8),mat.trim,V(x,36.5,-8.5));
  world.add(new T.ConeGeometry(.7,.8,4),mat.trim,V(x,37.3,-8.42),V(0,Math.PI/4,0),V(1,.65,.6));
 }
 // 玫瑰窗：有彩绘玻璃、铅条与嵌套花瓣的实体轮廓。
 const c=document.createElement('canvas');c.width=c.height=512;const ctx=c.getContext('2d');ctx.fillStyle='#123345';ctx.fillRect(0,0,512,512);ctx.translate(256,256);
 for(let ring=0;ring<3;ring++)for(let i=0;i<12;i++){ctx.save();ctx.rotate(i/12*Math.PI*2+ring*.13);ctx.translate(70+ring*56,0);ctx.fillStyle=['#36a8bd','#4579ab','#dc9d5f','#9f5676','#7ab7a2'][((i+ring)%5)];ctx.strokeStyle='#243e45';ctx.lineWidth=7;ctx.beginPath();ctx.ellipse(0,0,34,ring===0?17:24,0,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.restore();}
 for(const r of [46,105,167,229]){ctx.strokeStyle='#c4a766';ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();}
 const tx=new T.CanvasTexture(c);tx.colorSpace=T.SRGBColorSpace;const glass=new T.MeshStandardMaterial({map:tx,emissiveMap:tx,emissive:'#ffffff',emissiveIntensity:.32,roughness:.35,metalness:.2});world.add(new T.CircleGeometry(1.47,64),glass,V(-5,40.5,-8.11));
 for(let i=0;i<12;i++){const angle=i/12*Math.PI*2;world.add(new T.TorusGeometry(.28,.035,6,20),mat.bronze,V(-5+Math.cos(angle)*1.08,40.5+Math.sin(angle)*1.08,-8.06));}
 // 青铜路灯、街头棚架、木箱和陶罐体现人的尺度。
 for(const [x,oldY,z] of [[-11,13,22],[-3,13,22],[-16,14,12],[9,13,15],[-11,24,3],[1,24,3]]){
  const y=z<24?ground(x,z):oldY;
  world.cyl(.04,.1,2.3,mat.bronze,V(x,y+1.15,z),10);world.cyl(.14,.25,.18,mat.bronze,V(x,y+.1,z),10);
  world.box(.28,.5,.28,mat.light,V(x,y+2.35,z));world.add(new T.ConeGeometry(.35,.28,4),mat.bronze,V(x,y+2.75,z),V(0,Math.PI/4,0));for(const dx of [-.16,.16])for(const dz of [-.16,.16])world.beam(V(x+dx,y+2.1,z+dz),V(x+dx,y+2.63,z+dz),.025,mat.bronze);
 }
 const awning=new T.MeshStandardMaterial({color:'#b15a41',side:T.DoubleSide,roughness:.8});
 for(const p of marketSites.slice(4)){
  const {x,y,z,angle}=p,at=(u,v,d)=>V(x+p.c*u+p.s*d,y+v,z-p.s*u+p.c*d);
  const g=new T.PlaneGeometry(2.4,1.8,12,8),points=g.attributes.position;
  for(let i=0;i<points.count;i++)points.setZ(i,-Math.sin(points.getX(i)*1.2)*.12);
  g.rotateX(-1.2);world.add(g,awning,at(0,2,0),V(0,angle,0));
  for(const xx of [-1.1,1.1])world.beam(at(xx,0,.8),at(xx,2,.8),.04,mat.wood);
  world.box(2.1,.9,.9,mat.wood,at(0,.45,0),angle);
  for(let i=0;i<5;i++)world.add(new T.SphereGeometry(.14,8,6),mat.bronze,at(-.8+i*.35,1,0),V(),V(1,.75,1));
 }
}

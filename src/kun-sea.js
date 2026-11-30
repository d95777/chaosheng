import * as T from 'three';
import {voyagePose,sampleVoyage,seaLevel,bodyPoint} from './kun-voyage.js';
import {sprayPool,splashCrowns} from './kun-spray.js';
import {randomSource} from './strata-noise.js';
import {swimShape} from './kun-spine.js';
import {sharedSea} from './sea-optics.js';
import {coatMotion} from './kun-coat.js';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const probes=[[22,.75,0,2.7],[14,-1.8,3.8,2.9],[14,-1.8,-3.8,2.9],
    [3,-3.8,0,4.0],[-9,-2.3,0,2.8],[-21,.65,0,2.1],[-30,.85,9,2.9],[-30,.85,-9,2.9],[-38.6,3.15,19.6,1.1],[-38.6,3.15,-19.6,1.1],[2.8,12.2,5.46,.85],[2.8,12.2,-5.46,.85],
    [0,-6.1,14,2.25],[0,-6.1,-14,2.25]].map(([x,y,z,size])=>({local:V(x,y,z),size}));
const sides=[V(9,0,5.26),V(9,0,-5.26)];
const dripSites=[V(14,-2.5,3.7),V(14,-2.5,-3.7),V(7,-4.15,0),V(-2,-6.4,15),V(-2,-6.4,-15),
    V(-8,-1.9,1.3),V(-28,.8,-9),V(-28,.8,9)];

function underwaterPass(kun,water,swell){
    const stage=new T.Scene(),copy=kun.group.clone(true);
    const uniforms={time:water.material.uniforms.time,tideDepth:water.material.uniforms.tideDepth,kunTime:{value:0},kunWet:{value:0},coatMap:{value:kun.coatMap},
        kunCenters:{value:kun.pose.spine.centers},kunRotations:{value:kun.pose.spine.rotations},longSea:{value:swell.long.texture},longRange:{value:swell.long.heightRange}};
    const material=new T.ShaderMaterial({side:T.DoubleSide,blending:T.NoBlending,uniforms,
        vertexShader:`uniform float kunTime;varying float depth,lightness;${swimShape}
        ${sharedSea}
        void main(){vec4 wp=modelMatrix*vec4(swim(position),1.);vec2 p=wp.xz;vec4 coast=coastAt(p);
            depth=.12+level(p)*mix(.4,1.,coast.g)+swellAt(p,coast).x-wp.y;
            lightness=.5+.5*dot(normalize(mat3(modelMatrix)*swimNormal(position,normal)),normalize(vec3(-.5,.73,.34)));
            gl_Position=projectionMatrix*viewMatrix*wp;}`,
        fragmentShader:`varying float depth,lightness;
        void main(){if(depth<0.)discard;
            float alpha=.94*exp(-.054*depth);
            vec3 hue=mix(vec3(.005,.031,.049),vec3(.09,.245,.225),pow(lightness,2.1)*exp(-depth*.045));
            gl_FragColor=vec4(hue,alpha);}`});
    const submergedCoat=new T.ShaderMaterial({side:T.DoubleSide,blending:T.NoBlending,uniforms,
        vertexShader:material.vertexShader.replace('void main(){',coatMotion+'\nuniform float kunWet; varying vec2 strandUV;\nvoid main(){strandUV=uv;')
            .replace('swim(position)','swim(groom(position,kunTime,kunWet))'),
        fragmentShader:material.fragmentShader.replace('void main(){','uniform sampler2D coatMap; varying vec2 strandUV;\nvoid main(){if(texture2D(coatMap,strandUV).a<.27)discard;')});
    const submergedFibers=new T.ShaderMaterial({side:T.DoubleSide,blending:T.NoBlending,uniforms,
        vertexShader:material.vertexShader.replace('void main(){',coatMotion+'\nuniform float kunWet;\nvoid main(){')
            .replace('swim(position)','swim(groom(position,kunTime,kunWet))'),fragmentShader:material.fragmentShader});
    copy.traverse(o=>{if(o.isMesh){o.material=o.userData.kunCoat?submergedCoat:o.geometry.userData.strandSteps?submergedFibers:material;o.castShadow=false;o.frustumCulled=false;}});stage.add(copy);
    const target=new T.WebGLRenderTarget(1,1,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true});
    const savedColor=new T.Color();
    Object.assign(water.material.uniforms,{submergedMap:{value:target.texture},submergedActive:{value:0}});
    return (renderer,camera,width,height)=>{
        const active=kun.pose.p.y<45;
        water.material.uniforms.submergedActive.value=active?1:0;if(!active)return;
        const scale=Math.min(.7,1100/width);
        const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
        if(w!==target.width||h!==target.height)target.setSize(w,h);
        copy.position.copy(kun.group.position);copy.quaternion.copy(kun.group.quaternion);uniforms.kunTime.value=kun.pose.beat;uniforms.kunWet.value=kun.pose.wet;
        const prev=renderer.getRenderTarget(),alpha=renderer.getClearAlpha();renderer.getClearColor(savedColor);
        renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.clear();renderer.render(stage,camera);
        renderer.setRenderTarget(prev);renderer.setClearColor(savedColor,alpha);
    };
}

function waveField(waves,water){
    const target=new T.WebGLRenderTarget(448,576,{type:T.HalfFloatType,depthBuffer:false,
        minFilter:T.LinearFilter,magFilter:T.LinearFilter});
    const camera=new T.Camera(),stage=new T.Scene();
    const m=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{impactWaves:{value:waves}},
        vertexShader:`varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}`,
        fragmentShader:`uniform vec4 impactWaves[24];varying vec2 at;
        void main(){vec2 p=vec2(25.,-90.)+at*vec2(210.,287.),slope=vec2(0.);float churn=0.,elevation=0.;
                for(int i=0;i<24;i++){
                    vec4 w=impactWaves[i];float age=w.z;
                    if(age<0.||age>8.)continue;
                    vec2 delta=p-w.xy;
                    float angle=atan(delta.y,delta.x+.00001);
                    float d=length(delta),warp=sin(3.*angle+w.x*.17)+.46*sin(7.*angle+w.y*.51);
                    float r=d-(1.45+age*(4.+.32*w.w))*(1.+.075*warp)-.48*sin(.67*p.y+.3*age);
                    float life=exp(-.48*age)*smoothstep(0.,.13,age);
                    float envelope=exp(-abs(r)*.52);
                    elevation+=.14*w.w*life*envelope*sin(r*2.52)/2.52;
                    slope+=delta/max(d,.25)*w.w*.14*life*envelope*cos(r*2.52);
                    float broken=.54+.46*sin(p.x*1.12+1.5*sin(p.y*.88)+age)*sin(p.y*1.43+p.x*.40-age);
                    float fan=.24+.76*pow(abs(sin(angle+.21*w.x)),1.3);
                    churn+=life*w.w*fan*(exp(-abs(r)*.95)*(.03+.32*broken)+.22*exp(-d/(2.9+age*1.4))*broken);
                }
            gl_FragColor=vec4(.5+.5*slope,min(1.,churn),.5+.5*clamp(elevation,-1.,1.));
        }`});
    stage.add(new T.Mesh(new T.PlaneGeometry(2,2),m));water.material.uniforms.impactMap={value:target.texture};
    let stamp=-1000;
    return (renderer,t)=>{
        if(!water.material.uniforms.impactActive.value||t>=stamp&&t-stamp<1/30)return;
        stamp=t;const prev=renderer.getRenderTarget();renderer.setRenderTarget(target);
        renderer.render(stage,camera);renderer.setRenderTarget(prev);
    };
}
export function kunSea(scene,water,kun,swell){
    const droplets=sprayPool(scene),crowns=splashCrowns(scene),renderBelow=underwaterPass(kun,water,swell);
    let rand=randomSource(73891),lastTime=null,waveIndex=0,nextWake=0;
    const waves=Array.from({length:24},()=>new T.Vector4(0,0,100,0)),birth=new Float64Array(waves.length).fill(-1000);
    water.material.uniforms.impactActive={value:0};
    const updateWaves=waveField(waves,water);
    const pose=voyagePose(),prev=voyagePose(),p=V(),old=V(),v=V(),src=V(),wind=V();
    const hz=30,step=1/hz;
    function wave(t,point,strength){
        const k=waveIndex++%waves.length;birth[k]=t;waves[k].set(point.x,point.z,0,strength);
    }
    function splash(t,pt,size,upward,speed){
        const power=Math.min(4.6,size*(.22+Math.min(speed,9)*.112));
        wave(t,pt,power);if(power>1.35&&speed>1.8)crowns.add(t,pt,power,pose.yaw,rand());
        const count=Math.round(power*(upward?24:35));
        for(let j=0;j<count;j++){
            const angle=rand()*Math.PI*2,r=.4+rand()*power*.58,dx=Math.cos(angle),dz=Math.sin(angle);
            src.set(pt.x+r*dx,pt.y+.12+rand()*.45,pt.z+r*dz);
            const speedR=(3.4+power*1.12)*(.55+rand());
            v.set(dx*speedR+pose.v.x*.33,3.4+rand()**.65*(6+power*1.35),dz*speedR+pose.v.z*.33);
            droplets.emit(t,src,v,1.1+rand()*1.3,.08+.30*rand(),0,rand());
            if(j%4===0)droplets.emit(t,src,v.multiplyScalar(.66),1.4+rand()*1.25,1.1+1.6*rand(),1,rand());
        }
    }
    function sample(t){
        sampleVoyage(t,pose);if(pose.phase<26||pose.phase>85)return;
        sampleVoyage(t-step,prev);
        for(const probe of probes){
            bodyPoint(probe.local,prev,old);bodyPoint(probe.local,pose,p);
            const d0=old.y-seaLevel-swell.height(old.x,old.z),d1=p.y-seaLevel-swell.height(p.x,p.z);
            if(d0*d1<0&&Math.abs(d1-d0)>.013){
                const speed=Math.abs(d1-d0)/step;
                old.lerp(p,d0/(d0-d1));old.y=seaLevel+swell.height(old.x,old.z);
                splash(t,old,probe.size,d1>0,speed);
            }
        }
        if(t>=nextWake){
            for(const local of sides){
                bodyPoint(local,pose,p);
                if(Math.abs(p.y-seaLevel)<4.7)wave(t,p,1.35*(1-Math.abs(p.y-seaLevel)/6));
            }
            nextWake=t+.58;
        }
        if(pose.phase>54&&pose.phase<80){
            for(const point of dripSites){
                bodyPoint(point,pose,p);
                if(p.y<seaLevel+.22||p.y>19||rand()<.29)continue;
                // 鳍后缘和腹沟起初拖着连续的水丝，随后断成重滴。
                for(let j=0;j<3;j++){
                    src.copy(p);src.x+=(rand()-.5)*1.2;src.z+=(rand()-.5)*.85;
                    v.set(.77*pose.v.x+rand()-.5,-.5-3*rand(),.77*pose.v.z+rand()-.5);
                    droplets.emit(t,src,v,1.7+rand()*.45,.10+.17*rand(),0,rand());
                }
            }
        }
        if(pose.breath>0){
            for(const port of kun.breathPorts){
                bodyPoint(port,pose,p);if(p.y<=seaLevel+swell.height(p.x,p.z)+.22)continue;
                const side=Math.sign(port.z);
                const rate=pose.breath*(7+4*rand());
                for(let j=0;j<rate;j++){
                    const a=rand()*Math.PI*2,r=Math.sqrt(rand()),jet=12+9*pose.breath+rand()*3;
                    src.copy(p).add(V(.16*r*Math.cos(a),.08,.16*r*Math.sin(a)));
                    wind.set(-1.35,0,4.35*side).applyQuaternion(pose.q);
                    v.set(wind.x+pose.v.x*.80+Math.cos(a)*r*3.2,jet*(.82+.20*rand()),wind.z+pose.v.z*.8+Math.sin(a)*r*3.2);
                    if(j%3===0)droplets.emit(t,src,v.multiplyScalar(.80),2.7+.8*rand(),.11+.21*rand(),0,rand());
                    else droplets.emit(t,src,v,1.85+1.7*rand(),.42+.94*rand(),2,rand());
                }
            }
        }
    }
    function reset(){
        lastTime=null;nextWake=-Infinity;waveIndex=0;birth.fill(-1000);droplets.reset();crowns.reset();rand=randomSource(73891);
    }
    function update(t){
        if(lastTime===null||t<lastTime||t-lastTime>1){
            reset();lastTime=(Math.floor((t-Math.min(t,8))*hz)-1)*step;
        }
        const end=Math.floor(t*hz+1e-7),start=Math.round(lastTime*hz)+1;
        for(let i=start;i<=end;i++)sample(i*step);
        lastTime=end*step;crowns.update(t);
        droplets.update(t,kun.pose.phase>25&&kun.pose.phase<88);
        let live=false;for(let i=0;i<waves.length;i++){waves[i].z=t-birth[i];if(waves[i].z<8)live=true;}
        water.material.uniforms.impactActive.value=live?1:0;
    }
    return {update,reset,renderBelow,updateWaves};
}

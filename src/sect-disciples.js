import * as T from 'three';
import {stairPoint,treadHeight} from './mountain-ascent.js';
import {bridgeLevel} from './tide-bridge.js';
import {lanes,station} from './hillside-lanes.js';
import {discipleFigure} from './disciple-costume.js';

const sat=x=>Math.min(1,Math.max(0,x)),ease=x=>{x=sat(x);return x*x*(3-2*x);};
const mix=T.MathUtils.lerp,cycleAngle=Math.PI*2;
const downAxis=new T.Vector3(0,-1,0);
const thighLength=.436,shinLength=.425;
function route(t,lane,speed){
    const min=4,max=23,turn=1.54,run=(max-min)/speed,half=turn+run;
    const u=T.MathUtils.euclideanModulo(t,2*half),descending=u>=half,l=u%half;
    const d=descending?max-speed*Math.min(l,run):min+speed*Math.min(l,run);
    const p=stairPoint(d,lane),behind=stairPoint(d-.38,lane),ahead=stairPoint(d+.38,lane);
    const yaw=Math.atan2(ahead.x-behind.x,ahead.z-behind.z)+(descending?Math.PI:0)+Math.PI*ease((l-run)/turn);
    return {p,d,yaw,dir:descending?-1:1,turning:l>=run};
}
// 整个支撑相位复用同一个世界坐标。试探前后几厘米，尽量把整只鞋留在同一块踏面上。
function footprint(time,sign,lane,speed){
    const {p,yaw}=route(time,lane,speed),c=Math.cos(yaw),s=Math.sin(yaw);
    const dx=sign*.098*c,dz=-sign*.098*s;
    let best=null,lowest=Infinity;
    for(const adjust of [0,-.04,.04,-.08,.08,-.12,.12]){
        const x=p.x+dx+s*adjust,z=p.z+dz+c*adjust,y=treadHeight(x,z,p.floor);
        const heights=[-.082,-.072,-.046,.047,.103,.122,.135,.147].map(k=>treadHeight(x+s*k,z+c*k,y));
        for(const side of [-.034,.034])for(const k of [-.045,.071,.110]){
            heights.push(treadHeight(x+s*k+c*side,z+c*k-s*side,y));
        }
        const high=Math.max(y,...heights),low=Math.min(y,...heights);
        const cost=4*(high-y)+.28*(high-low)+.19*Math.abs(adjust);
        if(cost<lowest){lowest=cost;best={x,z,y:high,yaw};}
        if(cost===0)break;
    }
    return best;
}
function step(actor,index,t,lane,speed,period){
    const sign=index?1:-1,phase=t/period+.5*index,n=Math.floor(phase),u=phase-n,stance=.59;
    let slot=actor.steps[index];
    if(!slot||slot.n!==n){
        const when=(n-.5*index+stance*.50)*period;
        const a=footprint(when,sign,lane,speed),b=footprint(when+period,sign,lane,speed);
        // 每一步沿鞋底的实际扫掠轨迹求净空。高台阶只影响经过那一级的区间。
        const samples=32,heights=[];
        for(let j=0;j<=samples;j++){
            const q=j/samples,w=ease(q),x=mix(a.x,b.x,w),z=mix(a.z,b.z,w);
            const angle=a.yaw+w*Math.atan2(Math.sin(b.yaw-a.yaw),Math.cos(b.yaw-a.yaw));
            const base=mix(a.y,b.y,w),sn=Math.sin(angle),cs=Math.cos(angle),arc=Math.sin(q*Math.PI);
            const high=Math.max(...[-.082,-.072,0,.12,.135,.147].map(k=>treadHeight(x+k*sn,z+k*cs,base)));
            heights.push(Math.max(base+(b.y>=a.y?.089:.068)*arc,high+.022*arc));
        }
        // 提前抬脚、缓慢收脚，使越过阶沿时的高度变化分散到连续数帧。
        for(let j=samples-1;j>0;j--)heights[j]=Math.max(heights[j],heights[j+1]-.018);
        for(let j=1;j<samples;j++)heights[j]=Math.max(heights[j],heights[j-1]-.018);
        heights[0]=a.y;heights[samples]=b.y;
        slot=actor.steps[index]={n,a,b,heights};
    }
    const {a,b,heights}=slot,q=sat((u-stance)/(1-stance)),w=ease(q),arc=Math.sin(Math.PI*q);
    const angle=a.yaw+w*Math.atan2(Math.sin(b.yaw-a.yaw),Math.cos(b.yaw-a.yaw));
    const x=mix(a.x,b.x,w),z=mix(a.z,b.z,w),roll=arc*(-.15+.33*q);
    const offset=q*(heights.length-1),row=Math.min(heights.length-2,Math.floor(offset));
    let y=mix(heights[row],heights[row+1],offset-row);
    if(q>0&&q<1){
        for(const toe of [-.082,-.072,0,.12,.135,.147]){
            const reach=toe*Math.cos(roll),ground=treadHeight(x+Math.sin(angle)*reach,z+Math.cos(angle)*reach,y-.06);
            y=Math.max(y,ground+toe*Math.sin(roll)+.002);
        }
    }
    return {x,z,y,yaw:angle,roll,support:u<stance?Math.sin(Math.PI*u/stance):0,
        swing:q,phase:u};
}
function align(mesh,a,b,length){
    const delta=b.clone().sub(a);mesh.position.copy(a);mesh.scale.y=delta.length()/length;
    mesh.quaternion.setFromUnitVectors(downAxis,delta.normalize());
}
function legs(actor,i,hip,ankle){
    const limb=actor.legs[i],reach=ankle.clone().sub(hip),d=Math.max(.001,reach.length());
    reach.multiplyScalar(1/d);
    const forward=new T.Vector3(0,0,1);forward.addScaledVector(reach,-reach.z).normalize();
    const along=Math.min(thighLength,(thighLength**2-shinLength**2+d*d)/(2*d));
    const bend=Math.sqrt(Math.max(0,thighLength**2-along**2));
    const knee=hip.clone().addScaledVector(reach,along).addScaledVector(forward,bend);
    align(limb.thigh,hip,knee,thighLength);align(limb.shin,knee,ankle,shinLength);
    return knee;
}
function animateWalker(actor,t,lane,speed,period,seed){
    const path=route(t,lane,speed),feet=[step(actor,0,t,lane,speed,period),step(actor,1,t,lane,speed,period)];
    const {p,yaw}=path,c=Math.cos(yaw),s=Math.sin(yaw),weight=feet[1].support-feet[0].support;
    const shift=.037*weight;
    actor.root.position.set(p.x+c*shift,0,p.z-s*shift);actor.root.rotation.y=yaw;
    let pelvisHeight=p.y+.902+.014*Math.cos(2*cycleAngle*t/period-.66);
    const ankles=feet.map((f,i)=>{
        const dx=f.x-actor.root.position.x,dz=f.z-actor.root.position.z,limb=actor.legs[i];
        limb.shoe.position.set(c*dx-s*dz,f.y,s*dx+c*dz);
        limb.shoe.rotation.set(f.roll,f.yaw-yaw,0,'YXZ');
        const a=new T.Vector3(0,.087,-.012).applyQuaternion(limb.shoe.quaternion).add(limb.shoe.position);
        const radius=thighLength+shinLength-.008,horizontal=(a.x-(i?1:-1)*.092)**2+a.z*a.z;
        pelvisHeight=Math.min(pelvisHeight,a.y+Math.sqrt(Math.max(0,radius*radius-horizontal)));
        return a;
    });
    actor.pelvis.position.y=pelvisHeight;
    actor.pelvis.rotation.set(.014,.047*Math.sin(cycleAngle*t/period),-.029*weight);
    const phase=t/period,down=path.dir<0?1:0;
    actor.chest.rotation.set(.071-.059*down+.018*Math.sin(2*cycleAngle*phase),-.082*Math.sin(cycleAngle*phase),.019*weight);
    actor.head.rotation.set(.045+.075*down+.026*Math.sin(2*cycleAngle*phase-.65),
        .091*Math.sin(t*.83+seed)-.18*path.dir*Math.exp(-((p.z-14)**2)/7),-.021*weight);
    const gazeTime=T.MathUtils.euclideanModulo(t+.41*seed,3.82+seed*.11);
    actor.face.morphTargetInfluences[0]=.16+.84*(gazeTime<.16?Math.sin(Math.PI*gazeTime/.16):0);
    for(const eye of actor.gaze){
        eye.rotation.set(.062+.067*down+.031*Math.sin(t*2.34),.074*Math.tanh(3*Math.sin(t*.91+seed)),0);
    }
    const joints=[];
    for(let i=0;i<2;i++){
        const sign=i?1:-1,f=feet[i],hip=new T.Vector3(sign*.092,pelvisHeight,.005);
        const knee=legs(actor,i,hip,ankles[i]),arm=actor.arms[i],wave=Math.sin(cycleAngle*(f.phase-.02));
        arm.shoulder.rotation.set(-.11-.255*wave,sign*.025,sign*(.119+.022*wave));
        arm.elbow.rotation.set(-.216-.145*(.5+.5*wave)-.07*down,sign*.025,sign*.032);
        joints.push([hip,knee,ankles[i]]);
    }
    actor.drape(joints,actor.pelvis,t);
}
export function sectDisciples(scene){
    const actors=[0,1,2].map(discipleFigure);
    for(const [i,a] of actors.entries()){a.root.name=['青衫行山弟子','灰蓝下山弟子','殿廊值守弟子'][i];a.steps=[];scene.add(a.root);}
    function initStanding(actor,x,y,z,yaw,armPose){
        actor.root.position.set(x,y,z);actor.root.rotation.y=yaw;
        actor.pelvis.position.y=.915;
        const joints=[];
        for(let i=0;i<2;i++){
            const px=(i?1:-1)*.10,pz=i?.045:-.065,shoe=actor.legs[i].shoe;
            shoe.position.set(px,0,pz);
            const hip=new T.Vector3(px,.915,0),ankle=new T.Vector3(px,.087,pz-.012);
            joints.push([hip,legs(actor,i,hip,ankle),ankle]);
            actor.arms[i].shoulder.rotation.z=(i?1:-1)*(.10+(armPose==='rail'?.04:0));
            actor.arms[i].shoulder.rotation.x=armPose==='rail'?-.34:(armPose==='talk'?(i?-.22:-.18):-.14);
            actor.arms[i].elbow.rotation.x=armPose==='rail'?-.68:(i?-.57:-.82);
        }
        return joints;
    }
    const keeper=actors[2];
    const resting=initStanding(keeper,-1.90,30.51,-10.49,-.51,'guard');

    // 手持青冥宗门长剑（供问道殿前演武弟子挥剑练势）
    const swordBladeMat=new T.MeshStandardMaterial({color:'#cfe4e2',metalness:.72,roughness:.20,emissive:'#4e8c88',emissiveIntensity:.38});
    const swordGoldMat=new T.MeshStandardMaterial({color:'#c8a258',metalness:.76,roughness:.30});
    const swordGripMat=new T.MeshStandardMaterial({color:'#2c3d3f',roughness:.80});
    const swordTasselMat=new T.MeshStandardMaterial({color:'#9e3226',roughness:.75});
    function handSword(){
        const g=new T.Group();
        const grip=new T.Mesh(new T.CylinderGeometry(.014,.016,.18,7),swordGripMat);
        grip.rotation.x=Math.PI/2;grip.position.z=-.02;
        const guard=new T.Mesh(new T.BoxGeometry(.13,.026,.032),swordGoldMat);
        guard.position.z=.08;
        const blade=new T.Mesh(new T.ConeGeometry(.024,.92,4),swordBladeMat);
        blade.rotation.x=Math.PI/2;blade.scale.set(1,.32,1);blade.position.z=.54;
        const pommel=new T.Mesh(new T.SphereGeometry(.022,7,6),swordGoldMat);
        pommel.position.z=-.12;
        const tassel=new T.Mesh(new T.ConeGeometry(.016,.16,5),swordTasselMat);
        tassel.rotation.x=-Math.PI/2;tassel.position.z=-.21;
        g.add(grip,guard,blade,pommel,tassel);
        g.position.set(0,-.215,.025);
        return g;
    }

    // 听潮桥 4 位观潮/论剑弟子 + 洗剑台观阵执事 + 云舟渡码头验货弟子 + 望海台赏瀑弟子 + 问道殿演武双弟子（全城共 12 位精致活态弟子）
    const quayEnd=station(lanes[2],lanes[2].length);
    const standingSpecs=[
        {variant:0,x:-8.85,y:bridgeLevel(30.2)+.01,z:30.2,yaw:.52,pose:'talk',name:'听潮桥论剑弟子甲',seed:1.3},
        {variant:1,x:-7.62,y:bridgeLevel(31.1)+.01,z:31.1,yaw:-2.48,pose:'talk',name:'听潮桥论剑弟子乙',seed:2.7},
        {variant:2,x:-9.58,y:bridgeLevel(41.5)+.01,z:41.5,yaw:-1.42,pose:'rail',name:'听潮桥观潮弟子',seed:4.1},
        {variant:0,x:-6.62,y:bridgeLevel(47.2)+.01,z:47.2,yaw:1.58,pose:'rail',name:'听潮桥望舟弟子',seed:5.6},
        {variant:2,x:-19.05,y:10.88,z:59.80,yaw:-.72,pose:'guard',name:'洗剑台观阵弟子',seed:6.8},
        {variant:1,x:quayEnd.x+3.65,y:quayEnd.y+.01,z:quayEnd.z-1.55,yaw:1.45,pose:'talk',name:'云舟渡执事弟子',seed:8.2},
        {variant:0,x:.42,y:19.62,z:7.12,yaw:2.28,pose:'rail',name:'望海台观瀑弟子',seed:9.4},
        {variant:0,x:-8.75,y:30.02,z:-8.92,yaw:.32,pose:'sword',name:'问道殿演武弟子甲',seed:1.8},
        {variant:2,x:-1.25,y:30.02,z:-8.92,yaw:-.32,pose:'sword',name:'问道殿演武弟子乙',seed:3.4}
    ];
    const bridgeActors=standingSpecs.map(sp=>{
        const a=discipleFigure(sp.variant);
        a.root.name=sp.name;
        scene.add(a.root);
        const joints=initStanding(a,sp.x,sp.y,sp.z,sp.yaw,sp.pose);
        if(sp.pose==='sword')a.arms[1].elbow.add(handSword());
        return {actor:a,joints,seed:sp.seed,pose:sp.pose};
    });

    const animate=t=>{
        animateWalker(actors[0],t+5,-.80,.78,1.045,1);
        animateWalker(actors[1],t+27,.79,.75,1.025,3);
        keeper.chest.rotation.set(.021+.009*Math.sin(t*1.4),.041*Math.sin(t*.53),.014);
        keeper.head.rotation.set(.045+.019*Math.sin(t*.95),.16*Math.sin(t*.44),-.019);
        keeper.arms[0].shoulder.rotation.x=-.14+.023*Math.cos(t*.81);
        keeper.drape(resting,keeper.pelvis,t*.54);
        const blink=t%4.65;keeper.face.morphTargetInfluences[0]=.21+.79*(blink<.16?Math.sin(blink*Math.PI/.16):0);
        for(const eye of keeper.gaze)eye.rotation.set(.045+.035*Math.sin(t*.92),.112*Math.tanh(3*Math.sin(t*.57)),0);
        for(const b of bridgeActors){
            const s=b.seed,a=b.actor;
            if(b.pose==='sword'){
                // 问道殿前「听澜剑诀」舒缓行云演武（右臂持剑画弧、左臂剑指平衡、身形随势轻转）
                const p=t*.68+s;
                const turn=Math.sin(p)*.28;
                a.pelvis.position.y=.905+.018*Math.cos(p*2.);
                a.chest.rotation.set(.04+.03*Math.sin(p*1.5),turn,.04*Math.cos(p));
                a.head.rotation.set(.02+.03*Math.cos(p*1.2),-turn*.45+.12*Math.sin(p*.8),0);
                a.arms[1].shoulder.rotation.set(-.96+.42*Math.sin(p),.18*Math.cos(p),.24+.32*Math.cos(p));
                a.arms[1].elbow.rotation.set(-.34+.20*Math.sin(p*1.5),0,.08);
                a.arms[0].shoulder.rotation.set(-.58-.26*Math.sin(p),-.16*Math.cos(p),-.34-.24*Math.cos(p));
                a.arms[0].elbow.rotation.set(-.52-.18*Math.cos(p*1.4),0,-.10);
            }else{
                a.chest.rotation.set((b.pose==='rail'?.075:.022)+.01*Math.sin(t*1.3+s),.038*Math.sin(t*.48+s),.012*Math.cos(t*.6+s));
                a.head.rotation.set((b.pose==='rail'?.11:.035)+.02*Math.sin(t*.85+s),.19*Math.sin(t*.38+s),-.016);
                if(b.pose==='talk')a.arms[1].shoulder.rotation.x=-.22+.055*Math.sin(t*1.1+s);
            }
            a.drape(b.joints,a.pelvis,t*(b.pose==='sword'?.88:.62)+s);
            const bl=(t+s)%4.2;a.face.morphTargetInfluences[0]=.18+.82*(bl<.15?Math.sin(bl*Math.PI/.15):0);
            for(const eye of a.gaze)eye.rotation.set(.05+.03*Math.sin(t*.8+s),.10*Math.tanh(2.5*Math.sin(t*.5+s)),0);
        }
    };
    animate(0);return animate;
}

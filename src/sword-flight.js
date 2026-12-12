import * as T from 'three';
import {V} from './world.js';
import {ground} from './mountain-city.js';

// 第六阶段 3A「御剑巡天」系统：
// - 精雕「青冥御风灵剑」悬浮于镜头前下方，自带鎏金剑格、青玉剑脊与双道动态青金剑气拖尾
// - 默认自动沿史诗级 3D 穿行航道巡游（穿海门双阙铁索 -> 穿听潮桥主石拱 -> 绕西峰剑碑 -> 掠问道殿 -> 飞跃云海悬桥 -> 环七星阁浑仪 -> 俯冲双涧飞瀑虹霓）
// - 任意时刻按 W/A/S/D/Q/E 即可无缝接管为自由御剑飞行（带空气动力学压弯滚转、Shift 御风疾驰 FOV 拉伸与地形防穿底保护）

function buildHeroSword(){
    const group=new T.Group();
    group.name='青冥御风灵剑';

    const bladeMat=new T.MeshStandardMaterial({
        color:'#d8efed',metalness:.78,roughness:.18,emissive:'#469692',emissiveIntensity:.55
    });
    const jadeMat=new T.MeshStandardMaterial({
        color:'#74e8d8',emissive:'#38d8c4',emissiveIntensity:1.45,roughness:.22,metalness:.2
    });
    const goldMat=new T.MeshStandardMaterial({
        color:'#d4ae62',metalness:.84,roughness:.26,emissive:'#7a541a',emissiveIntensity:.22
    });
    const gripMat=new T.MeshStandardMaterial({color:'#1d3638',roughness:.72});
    const tasselMat=new T.MeshStandardMaterial({color:'#b43025',roughness:.68,emissive:'#4a100c',emissiveIntensity:.25});

    // 菱形双刃宽剑身（朝向 -Z 飞行前方，长约 2.35m）
    const sections=[
        [0,.18,.045],[.22,.21,.052],[.95,.16,.042],[1.78,.11,.030],[2.32,.008,.006]
    ];
    const pos=[],idx=[];
    for(let face=0;face<4;face++){
        const k=pos.length/3;
        for(const [len,w,h] of sections){
            const ring=[[w,0],[0,h],[-w,0],[0,-h]];
            for(const n of [face,(face+1)%4]){
                pos.push(ring[n][0],ring[n][1],-len);
            }
        }
        for(let j=0;j<sections.length-1;j++){
            const a=k+2*j;
            idx.push(a,a+2,a+1,a+1,a+2,a+3);
        }
    }
    const bGeo=new T.BufferGeometry();
    bGeo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    bGeo.setIndex(idx);bGeo.computeVertexNormals();
    const bladeMesh=new T.Mesh(bGeo,bladeMat);
    group.add(bladeMesh);

    // 剑脊发光青玉灵脉与中锋宝石
    const spine=new T.Mesh(new T.BoxGeometry(.032,.092,1.65),jadeMat);
    spine.position.set(0,0,-.95);
    const coreGem=new T.Mesh(new T.OctahedronGeometry(.085,0),jadeMat);
    coreGem.scale.set(1.2,.65,1.5);
    coreGem.position.set(0,.02,-.06);
    group.add(spine,coreGem);

    // 鎏金卷云宽剑格
    const guardCurve=new T.CatmullRomCurve3([
        V(-.42,.04,-.12),V(-.22,.02,.02),V(0,.01,.05),V(.22,.02,.02),V(.42,.04,-.12)
    ]);
    const guard=new T.Mesh(new T.TubeGeometry(guardCurve,16,.038,8,false),goldMat);
    group.add(guard);

    // 剑柄、鎏金剑首与迎风红绸剑穗
    const grip=new T.Mesh(new T.CylinderGeometry(.034,.040,.46,10),gripMat);
    grip.rotation.x=Math.PI/2;grip.position.z=.28;
    const pommel=new T.Mesh(new T.OctahedronGeometry(.075,0),goldMat);
    pommel.position.z=.54;
    const tassel=new T.Mesh(new T.ConeGeometry(.045,.42,7),tasselMat);
    tassel.rotation.x=-Math.PI/2;tassel.position.z=.78;
    group.add(grip,pommel,tassel);

    // 剑身环绕微弱灵气光晕底环
    const auraGeo=new T.RingGeometry(.16,.44,24);
    const auraMat=new T.MeshBasicMaterial({
        color:'#6ef2e0',transparent:true,opacity:.24,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending
    });
    const aura=new T.Mesh(auraGeo,auraMat);
    aura.rotation.x=Math.PI/2;aura.position.set(0,-.04,-.45);aura.scale.set(1.1,2.6,1);
    group.add(aura);

    // 随剑点光源：夜间/穿桥洞时微照青石与水波
    const light=new T.PointLight('#6ceee0',8,18,1.7);
    light.position.set(0,.2,-.5);
    group.add(light);

    return {group,tassel,aura,light,bladeMat};
}

function buildRibbonTrail(scene,segments=28){
    const pos=new Float32Array((segments+1)*2*3);
    const uv=new Float32Array((segments+1)*2*2);
    const idx=[];
    for(let i=0;i<=segments;i++){
        const u=i/segments;
        uv[i*4]=u;uv[i*4+1]=0;
        uv[i*4+2]=u;uv[i*4+3]=1;
        if(i<segments){
            const a=i*2;
            idx.push(a,a+1,a+2,a+1,a+3,a+2);
        }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(pos,3));
    geo.setAttribute('uv',new T.BufferAttribute(uv,2));
    geo.setIndex(idx);

    const mat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
        uniforms:{uBoost:{value:0}},
        vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`
            uniform float uBoost;
            varying vec2 vUv;
            void main(){
                float edge=sin(vUv.y*3.14159265);
                float tail=pow(1.-vUv.x,1.65)*smoothstep(0.,.06,vUv.x);
                float alpha=edge*tail*(.44+.26*uBoost);
                if(alpha<.004)discard;
                vec3 headCol=mix(vec3(.42,.98,.92),vec3(1.0,.92,.62),uBoost*.45);
                vec3 tailCol=vec3(.12,.52,.68);
                vec3 col=mix(headCol,tailCol,vUv.x);
                gl_FragColor=vec4(col,alpha);
            }`
    });
    const mesh=new T.Mesh(geo,mat);
    mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=7;
    scene.add(mesh);

    const historyL=Array.from({length:segments+1},()=>new T.Vector3());
    const historyR=Array.from({length:segments+1},()=>new T.Vector3());
    let initialized=false;

    return {
        mesh,mat,
        reset(l,r){
            for(let i=0;i<=segments;i++){historyL[i].copy(l);historyR[i].copy(r);}
            initialized=true;
        },
        push(l,r){
            if(!initialized){this.reset(l,r);return;}
            for(let i=segments;i>0;i--){
                historyL[i].copy(historyL[i-1]);
                historyR[i].copy(historyR[i-1]);
            }
            historyL[0].copy(l);historyR[0].copy(r);
            const arr=geo.attributes.position.array;
            for(let i=0;i<=segments;i++){
                arr[i*6]=historyL[i].x;arr[i*6+1]=historyL[i].y;arr[i*6+2]=historyL[i].z;
                arr[i*6+3]=historyR[i].x;arr[i*6+4]=historyR[i].y;arr[i*6+5]=historyR[i].z;
            }
            geo.attributes.position.needsUpdate=true;
        }
    };
}

export function createSwordFlight(scene){
    const sword=buildHeroSword();
    sword.group.visible=false;
    scene.add(sword.group);
    const trail=buildRibbonTrail(scene,28);

    // 史诗穿行自动御剑航道：穿海门铁索 -> 穿听潮桥主拱 -> 跃西峰剑碑 -> 掠问道殿 -> 飞跃云海悬桥 -> 环七星阁浑仪 -> 俯冲东峰双涧飞瀑虹霓
    const routeCurve=new T.CatmullRomCurve3([
        V(46,16,86),
        V(34,7.2,58),     // 穿行海门双石阙与铁索正下方
        V(12,6.8,40),
        V(-8,6.2,37.9),   // 贴水穿过听潮桥主石拱洞
        V(-28,13.5,35),
        V(-44,34,4),
        V(-30,55,-23),    // 环绕西峰镇海剑碑与听涛亭
        V(-4,45,-2),      // 掠过问道殿前广场
        V(19,39.5,-22),   // 飞跃云海铁索悬桥与赤金宫灯
        V(43,62,-28),     // 环绕东峰七星阁三重浑仪与星象光轮
        V(61,60,-50),     // 掠过东天太虚浮空灵岛与天瀑悬流
        V(54,25,-4),      // 俯冲东峰双涧飞瀑与雨霁虹霓
        V(53,16,38)       // 掠过云舟渡港湾回归东海
    ],true,'centripetal',.5);

    const routeZones=[
        [0.00,'东海海门','穿行海门双阙铁索'],
        [0.18,'听潮桥','贴水掠过主拱，惊起桥下锦鲤'],
        [0.36,'西峰剑碑','扶摇直上，遥望镇海古剑'],
        [0.54,'问道殿','御风凌霄，俯瞰仙宗主殿'],
        [0.64,'云海悬桥','飞跃铁索飞虹，万丈云纱在足下'],
        [0.72,'七星阁','环绕青铜浑仪与星象光轮'],
        [0.80,'太虚浮岛','掠过凌空仙岛与悬天灵瀑'],
        [0.89,'双涧飞瀑','穿雾俯冲，掠过东峰雨霁虹霓']
    ];

    let active=false,manual=false;
    let routeU=0,speed=14,targetSpeed=14;
    let yaw=0,pitch=0,roll=0;
    let boostMix=0,lastZone='';
    const pos=new T.Vector3();
    const forward=new T.Vector3();
    const right=new T.Vector3();
    const up=new T.Vector3(0,1,0);
    const camPos=new T.Vector3(),camLook=new T.Vector3();
    const leftTip=new T.Vector3(),rightTip=new T.Vector3();
    const prevTangent=new T.Vector3();
    const savedCam=new T.Vector3(),savedTarget=new T.Vector3();
    let savedFov=42;

    function start(camera,controls){
        savedCam.copy(camera.position);
        savedTarget.copy(controls.target);
        savedFov=camera.fov;
        active=true;manual=false;routeU=0;speed=15;targetSpeed=15;roll=0;boostMix=0;lastZone='';
        routeCurve.getPointAt(0,pos);
        routeCurve.getTangentAt(0,forward).normalize();
        prevTangent.copy(forward);
        yaw=Math.atan2(-forward.x,-forward.z);
        pitch=Math.asin(T.MathUtils.clamp(forward.y,-.65,.65));
        sword.group.visible=true;
        trail.mesh.visible=true;
        syncSwordMesh(0);
        trail.reset(leftTip,rightTip);
    }

    function stop(camera){
        if(!active)return null;
        active=false;manual=false;
        sword.group.visible=false;
        trail.mesh.visible=false;
        camera.fov=savedFov;
        camera.updateProjectionMatrix();
        return {pos:savedCam.clone(),target:savedTarget.clone()};
    }

    function syncSwordMesh(t){
        const bob=Math.sin(t*3.2)*.055;
        sword.group.position.copy(pos).addScaledVector(up,bob);
        sword.group.rotation.order='YXZ';
        sword.group.rotation.set(pitch,yaw,roll);
        sword.tassel.rotation.z=Math.sin(t*14.)*.18-roll*.5;
        sword.aura.rotation.z=t*2.4;
        sword.group.updateMatrixWorld(true);
        leftTip.set(-.36,0,-.12).applyMatrix4(sword.group.matrixWorld);
        rightTip.set(.36,0,-.12).applyMatrix4(sword.group.matrixWorld);
    }

    function update(t,dt,camera,controls,moveKeys,onZoneChange){
        if(!active)return 0;
        const steerKeys=moveKeys.has('w')||moveKeys.has('s')||moveKeys.has('a')||moveKeys.has('d')
            ||moveKeys.has('q')||moveKeys.has('e')||moveKeys.has('arrowup')||moveKeys.has('arrowdown')
            ||moveKeys.has('arrowleft')||moveKeys.has('arrowright');
        const boosting=moveKeys.has('shift');

        if(steerKeys&&!manual){
            manual=true;
            onZoneChange?.('自由御剑','A/D 转向压弯 · Q/E 升降 · Shift 御风疾驰');
        }

        if(!manual){
            // 自动御剑巡山：沿闭环 3D 航线平滑飞行并自动计算转弯压弯角度
            const autoSpeed=boosting?28:15.5;
            speed+=(autoSpeed-speed)*Math.min(1,dt*3.5);
            const totalLen=routeCurve.getLength();
            routeU=(routeU+(speed*dt)/totalLen)%1;
            routeCurve.getPointAt(routeU,pos);
            routeCurve.getTangentAt(routeU,forward).normalize();
            const targetYaw=Math.atan2(-forward.x,-forward.z);
            const targetPitch=Math.asin(T.MathUtils.clamp(forward.y,-.55,.55));
            // 计算航向角变化率作为逼真的空气动力学压弯（roll）
            let dYaw=targetYaw-yaw;
            while(dYaw>Math.PI)dYaw-=Math.PI*2;
            while(dYaw<-Math.PI)dYaw+=Math.PI*2;
            const bankTarget=T.MathUtils.clamp(dYaw*14.,-.52,.52);
            yaw=targetYaw;
            pitch+=(targetPitch-pitch)*Math.min(1,dt*6.);
            roll+=(bankTarget-roll)*Math.min(1,dt*4.5);

            // 区域诗意标题联动
            let zName=routeZones[0][1],zCap=routeZones[0][2];
            for(const [u0,nm,cp] of routeZones)if(routeU>=u0){zName=nm;zCap=cp;}
            if(zName!==lastZone){lastZone=zName;onZoneChange?.(zName,zCap);}
        }else{
            // 自由御剑操控：WASD + QE + Shift
            const turnInput=(moveKeys.has('a')||moveKeys.has('arrowleft')?1:0)-(moveKeys.has('d')||moveKeys.has('arrowright')?1:0);
            const thrustInput=(moveKeys.has('w')||moveKeys.has('arrowup')?1:0)-(moveKeys.has('s')||moveKeys.has('arrowdown')?1:0);
            const climbInput=(moveKeys.has('e')?1:0)-(moveKeys.has('q')?1:0);

            yaw+=turnInput*1.45*dt;
            const targetPitch=T.MathUtils.clamp(climbInput*.52,-.55,.55);
            pitch+=(targetPitch-pitch)*Math.min(1,dt*4.5);
            const bankTarget=turnInput*.55;
            roll+=(bankTarget-roll)*Math.min(1,dt*5.5);

            targetSpeed=boosting?36:(thrustInput>0?24:(thrustInput<0?7:15));
            speed+=(targetSpeed-speed)*Math.min(1,dt*3.2);

            forward.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)).normalize();
            pos.addScaledVector(forward,speed*dt);

            // 地形、水面与边界安全保护
            const floorY=Math.max(2.6,ground(pos.x,pos.z)+2.8);
            if(pos.y<floorY)pos.y+=(floorY-pos.y)*Math.min(1,dt*8);
            if(pos.y>96)pos.y=96;
            const horiz=Math.hypot(pos.x,pos.z);
            if(horiz>190){
                pos.x*=190/horiz;pos.z*=190/horiz;
                yaw+=dt*1.2;
            }
        }

        // FOV 随疾驰速度微张，增强 3A 御风速度感
        const bTarget=boosting?1:T.MathUtils.clamp((speed-15)/20,0,.6);
        boostMix+=(bTarget-boostMix)*Math.min(1,dt*4.2);
        trail.mat.uniforms.uBoost.value=boostMix;
        const desiredFov=45+boostMix*10;
        if(Math.abs(camera.fov-desiredFov)>.05){
            camera.fov+=(desiredFov-camera.fov)*Math.min(1,dt*5);
            camera.updateProjectionMatrix();
        }

        syncSwordMesh(t);
        trail.push(leftTip,rightTip);

        // 第三人称紧随灵剑机位（镜头位于剑柄后上方，青冥灵剑稳稳悬浮在画面中下方）
        forward.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)).normalize();
        right.crossVectors(forward,up).normalize();
        camPos.copy(pos)
            .addScaledVector(forward,-3.85-boostMix*.65)
            .addScaledVector(up,1.28)
            .addScaledVector(right,-roll*.45);
        camLook.copy(pos).addScaledVector(forward,14.0).addScaledVector(up,-.35);

        camera.position.lerp(camPos,Math.min(1,dt*9.5));
        controls.target.lerp(camLook,Math.min(1,dt*10.5));
        camera.lookAt(controls.target);

        return T.MathUtils.clamp(speed/36,0,1);
    }

    return {
        omissions:[sword.group,trail.mesh],
        isActive:()=>active,
        isManual:()=>manual,
        start,stop,update
    };
}

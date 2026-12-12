import * as T from 'three';
import {pineSpray} from './ridge-forest.js';
import {V,createWorld} from './world.js';
import {noise,randomSource} from './strata-noise.js';
import {sunVector} from './painted-sky.js';
import {localFrame,tiledRoof} from './sect-roofs.js';

// 第七阶段 3A「太虚仙气 · 灵脉浮岛与护山剑阵」模块：
// 1. 东西「太虚浮空灵岛」：倒锥斧劈青玉灵脉浮石 + 浮岛古松 + 白玉仙亭 + 中空消散的「天瀑悬流」+ 环绕浮空碎石
// 2. 「青霄巡天剑群」：18 柄宗门巡山灵剑结阵在高空双环巡游，每柄自带流光水墨青金剑气尾羽
// 3. 「七星天穹星象阵」：七星阁青铜浑仪上方悬空缓转的古金色二十八宿星轨光轮
// 4. 西峰镇海剑碑「冲霄剑意气流」：贴碑盘旋直入云霄的青玉剑意气脉
// 5. 全宗「太虚灵气上升流光」：220 粒青玉与淡金灵气微尘自仙阵、主殿与浮岛袅袅升腾

function buildFloatingRockGeo(rx,ry,rz,seed){
    // 上平承亭松、下削如悬锥的经典东方仙侠浮空石几何，带斧劈棱面与青玉灵脉顶点色
    const g=new T.IcosahedronGeometry(1,6);
    const p=g.attributes.position;
    const colors=new Float32Array(p.count*3);
    const rockDark=new T.Color('#425359');
    const rockLit=new T.Color('#7f9191');
    const moss=new T.Color('#3b5a49');
    const jadeVein=new T.Color('#6fe6d6');
    const c=new T.Color();

    for(let i=0;i<p.count;i++){
        let x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        const r1=1-Math.abs(2*noise(x*2.1+seed,y*1.9,z*2.1+seed)-1);
        const r2=noise(x*5.2+seed,y*4.5,z*5.2);
        const facet=.80+.34*r1+.12*r2;
        if(y>.18){
            // 顶部收平为可立亭栽松的仙家石坪
            const flat=.22+(y-.18)*.26;
            x*=rx*facet*.96;
            z*=rz*facet*.96;
            y=flat*ry;
        }else{
            const depth=Math.min(1,(.18-y)/1.18),shear=x*.44+z*.26;
            const terrace=Math.tanh(Math.sin(depth*17+shear*2.5+r2)*4.);
            const taper=1-.34*depth+.065*terrace;
            const spur=Math.pow(Math.max(0,Math.cos(7*shear+seed)),3);
            x=rx*(x*taper*facet+depth*.24);
            z=rz*(z*taper*facet-depth*.10);
            y=(.18-Math.pow(depth,1.15)*(1.03+spur*.34+.17*r1))*ry;
        }
        p.setXYZ(i,x,y,z);

        // 顶部覆青苔、岩壁斧劈灰青、缝隙隐现青玉灵脉微色
        const topMask=T.MathUtils.smoothstep(y/ry,.06,.24);
        const vein=T.MathUtils.smoothstep(r1,.78,.96)*(1-topMask);
        c.copy(rockDark).lerp(rockLit,r1*.58).lerp(moss,topMask*.78).lerp(jadeVein,vein*.55);
        colors[i*3]=c.r;colors[i*3+1]=c.g;colors[i*3+2]=c.b;
    }
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    g.computeVertexNormals();
    return g;
}

function addImmortalPine(group,x,y,z,scale,yaw,barkMat,needleMat){
    const pine=new T.Group();
    pine.position.set(x,y,z);
    pine.rotation.y=yaw;
    pine.scale.setScalar(scale);
    // 苍劲曲干
    const curve=new T.CatmullRomCurve3([
        V(0,0,0),V(.35,1.1,.18),V(-.25,2.2,-.15),V(.45,3.2,.10),V(.15,3.9,-.08)
    ]);
    pine.add(new T.Mesh(new T.TubeGeometry(curve,14,.16,7,false),barkMat));
    // 迎客横枝与三层层云松针盘
    const branches=[
        {p:V(.35,2.0,.15),to:V(1.65,2.35,.55),r:1.25},
        {p:V(-.15,2.7,-.12),to:V(-1.45,3.05,-.45),r:1.15},
        {p:V(.25,3.5,.05),to:V(.35,4.15,.12),r:1.45},
        {p:V(.40,3.1,.08),to:V(1.35,3.45,-.65),r:.98}
    ];
    for(const b of branches){
        const bc=new T.CatmullRomCurve3([b.p,b.p.clone().lerp(b.to,.55).add(V(0,.18,0)),b.to]);
        pine.add(new T.Mesh(new T.TubeGeometry(bc,8,.07,6,false),barkMat));
        const cluster=new T.InstancedMesh(pineSpray(385+Math.floor(b.r*50)),needleMat,7),twig=new T.Object3D();
        for(let k=0;k<7;k++){
            const a=k*2.4+b.r*3,r=Math.sqrt(k/7)*b.r;
            twig.position.copy(b.to).add(V(r*Math.cos(a),.29-.32*r,r*Math.sin(a)*.82));
            twig.rotation.set(.09,a,.13*Math.cos(a));
            twig.scale.setScalar(b.r*(.71-.052*k));twig.updateMatrix();cluster.setMatrixAt(k,twig.matrix);
        }
        pine.add(cluster);
    }
    group.add(pine);
}

export function createXianAura(scene,mat,sect){
    const group=new T.Group();
    group.name='太虚仙气';
    scene.add(group);

    const rand=randomSource(77319);
    const clock={value:0},daylight={value:1},duskMix={value:0};
    const omissions=[];

    // =========================================================================
    // 1. 东西「太虚浮空灵岛」+ 白玉仙亭 + 迎客古松 + 凌空「天瀑悬流」+ 伴飞灵石
    // =========================================================================
    const isleRockMat=new T.MeshStandardMaterial({
        vertexColors:true,
        color:'#e2d5ba',
        normalMap:mat.rock.normalMap,
        normalScale:new T.Vector2(1.15,1.15),
        roughness:.86,metalness:.06,
        emissive:'#365752',emissiveIntensity:.032
    });
    const barkMat=new T.MeshStandardMaterial({color:'#4c3c32',roughness:.92});
    const needleMat=new T.MeshStandardMaterial({color:'#365d43',roughness:.84,side:T.DoubleSide,vertexColors:true});
    const runeDiskMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
        uniforms:{uTime:clock,uDay:daylight},
        vertexShader:`varying vec2 vP;void main(){vP=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`
            uniform float uTime,uDay;varying vec2 vP;
            void main(){
                float r=length(vP);if(r>1.)discard;
                float a=atan(vP.y,vP.x);
                float ring1=exp(-pow((r-.84)*34.,2.))*(.55+.45*sin(a*12.+uTime*.6));
                float ring2=exp(-pow((r-.56)*28.,2.))*(.50+.50*sin(a*6.-uTime*.9));
                float core=exp(-r*r*4.5)*.42;
                float glow=(ring1*.92+ring2*.70+core)*mix(.96,.62,uDay);
                vec3 col=mix(vec3(.36,.96,.88),vec3(.98,.88,.58),ring1*.5);
                gl_FragColor=vec4(col,clamp(glow,0.,.90));
            }`
    });

    // 凌空天瀑着色器（自浮岛峭壁直泻而下，半空自然化作青白仙雾消散）
    const skyFallMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,
        uniforms:{uTime:clock,uDay:daylight,uDusk:duskMix},
        vertexShader:`
            uniform float uTime;
            varying vec2 vUv;
            void main(){
                vUv=uv;
                vec3 p=position;
                // 随高空仙风轻柔飘摆
                float drop=1.-uv.y;
                p.x+=sin(uTime*1.3+drop*4.2)*drop*1.35+drop*drop*1.8;
                p.z+=cos(uTime*1.1+drop*3.6)*drop*.75;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
            }`,
        fragmentShader:`
            uniform float uTime,uDay,uDusk;
            varying vec2 vUv;
            float h2(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
            float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
            void main(){
                float x=abs(vUv.x*2.-1.);
                float drop=1.-vUv.y;
                // 上端出瀑柔和，下端在半空化作轻纱水雾完全消散
                float vFade=smoothstep(0.,.08,drop)*smoothstep(1.,.18,drop);
                float spread=.45+.52*drop;
                float edge=smoothstep(spread,spread*.15,x);
                float strand=n2(vec2(vUv.x*14.,vUv.y*5.5+uTime*2.1))*.62+n2(vec2(vUv.x*28.,vUv.y*12.+uTime*3.6))*.38;
                float silk=smoothstep(.24,.80,strand);
                float alpha=vFade*edge*(.26+.62*silk)*mix(.38,.78,uDay);
                if(alpha<.008)discard;
                vec3 dayCol=mix(vec3(.68,.92,.92),vec3(1.02,1.03,1.00),silk);
                vec3 duskCol=mix(vec3(.64,.56,.60),vec3(1.08,.82,.60),silk);
                vec3 nightCol=mix(vec3(.22,.56,.68),vec3(.55,.88,.96),silk);
                vec3 col=mix(nightCol,mix(dayCol,duskCol,uDusk),uDay);
                gl_FragColor=vec4(col,alpha);
            }`
    });

    const floatingIsles=[];
    const isleSpecs=[
        // 东天主浮空灵岛（稳居全景右上方黄金空域、彻底避开顶部工具栏，配白玉仙亭、迎客古松与天瀑悬流）
        {pos:V(55,55.5,-48),rx:6.6,ry:7.2,rz:6.0,seed:13,pavilion:true,skyFall:true,sats:3},
        // 西天伴星灵岛（全景左上方天际，遥相呼应西峰剑碑，配苍松与青玉法阵）
        {pos:V(-56,55,-44),rx:4.8,ry:5.8,rz:4.6,seed:31,pavilion:false,skyFall:false,sats:2}
    ];

    for(const [idx,sp] of isleSpecs.entries()){
        const root=new T.Group();
        root.position.copy(sp.pos);
        const rock=new T.Mesh(buildFloatingRockGeo(sp.rx,sp.ry,sp.rz,sp.seed),isleRockMat);
        rock.castShadow=true;
        root.add(rock);

        const topY=sp.ry*.38;
        // 浮岛顶部白玉仙亭（仅主浮岛）
        if(sp.pavilion){
            const pw=createWorld(root);
            const f=localFrame(pw,0,topY-.12,0,.35);
            f.post(2.35,2.65,.42,mat.trim,0,.18,0,8);
            for(let k=0;k<6;k++){
                const a=k*Math.PI/3,px=Math.cos(a)*1.75,pz=Math.sin(a)*1.75;
                f.post(.11,.13,2.55,sect.lacquer,px,1.58,pz,8);
            }
            tiledRoof(f,sect,4.9,4.9,1.85,2.92,{turn:.38,ridge:.26});
            f.post(.06,.16,.95,sect.gold,0,5.2,0,8);
            pw.flush();
            // 仙亭中央悬空长明玉灯
            const lantern=new T.Mesh(new T.OctahedronGeometry(.28,1),new T.MeshStandardMaterial({
                color:'#fff2cc',emissive:'#ffaa48',emissiveIntensity:1.8,roughness:.3
            }));
            lantern.position.set(0,topY+2.05,0);
            root.add(lantern);
            addImmortalPine(root,3.2,topY-.25,1.2,.95,-.8,barkMat,needleMat);
            addImmortalPine(root,-3.1,topY-.22,-1.1,.78,1.9,barkMat,needleMat);
        }else{
            addImmortalPine(root,.6,topY-.22,.4,1.15,.6,barkMat,needleMat);
            // 西浮岛立一柄微小古石剑标
            const stele=new T.Mesh(new T.ConeGeometry(.45,3.8,4),sect.ridge);
            stele.position.set(-1.6,topY+1.6,-.8);stele.rotation.z=.08;
            root.add(stele);
        }

        // 浮岛底尖悬空托浮法阵光轮（精致紧凑，晴夜皆清晰雅致）
        const runeDisk=new T.Mesh(new T.PlaneGeometry(sp.rx*1.75,sp.rx*1.75),runeDiskMat);
        runeDisk.rotation.x=-Math.PI/2;
        runeDisk.position.y=-sp.ry*1.04;
        runeDisk.renderOrder=6;
        root.add(runeDisk);
        omissions.push(runeDisk);

        // 东天主浮岛侧壁「天瀑悬流」（自悬崖垂落 26m 后在云中羽化消散）
        if(sp.skyFall){
            const fallGeo=new T.PlaneGeometry(2.8,26,6,20);
            fallGeo.translate(0,-13,0);
            const skyFall=new T.Mesh(fallGeo,skyFallMat);
            skyFall.position.set(-sp.rx*.68,topY-.45,sp.rz*.42);
            skyFall.rotation.y=.52;
            skyFall.renderOrder=6;
            root.add(skyFall);
            omissions.push(skyFall);
        }

        // 伴飞环绕小灵石
        const satellites=[];
        for(let s=0;s<sp.sats;s++){
            const sr=.85+rand()*.75;
            const satMesh=new T.Mesh(buildFloatingRockGeo(sr,sr*1.35,sr*.9,sp.seed+s*17+5),isleRockMat);
            root.add(satMesh);
            satellites.push({
                mesh:satMesh,
                rad:sp.rx+2.8+s*2.2,
                y:(rand()-.5)*4.5-1.2,
                speed:(.18+rand()*.12)*(s%2?1:-1),
                phase:rand()*6.283
            });
        }

        group.add(root);
        floatingIsles.push({root,baseY:sp.pos.y,phase:idx*2.4,runeDisk,satellites});
    }

    // =========================================================================
    // 2. 「青霄巡天剑群」：18 柄宗门巡山灵剑高空双环巡游 + 水墨青金剑气尾羽
    // =========================================================================
    const swordCount=18;
    const patrolSwords=[];
    const pBladeMat=new T.MeshStandardMaterial({
        color:'#e2f7f4',metalness:.82,roughness:.18,emissive:'#5ce2d2',emissiveIntensity:.85
    });
    const pGoldMat=new T.MeshStandardMaterial({color:'#dab464',metalness:.84,roughness:.28});
    const pTrailMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
        uniforms:{uDay:daylight,uDusk:duskMix},
        vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`
            uniform float uDay,uDusk;varying vec2 vUv;
            void main(){
                // rotateX(+PI/2) 后 vUv.y=0 紧贴剑柄起点，vUv.y=1 为尾端渐消
                float along=1.-vUv.y;
                float across=sin(vUv.x*3.14159265);
                float alpha=pow(along,1.8)*smoothstep(1.,.86,along)*across*mix(.68,.40,uDay);
                if(alpha<.005)discard;
                vec3 dayCol=mix(vec3(.24,.88,.84),vec3(.96,.92,.70),along*.45);
                vec3 duskCol=mix(vec3(.92,.64,.38),vec3(1.0,.90,.66),along*.5);
                vec3 nightCol=mix(vec3(.20,.84,.96),vec3(.78,.98,.96),along*.55);
                vec3 col=mix(nightCol,mix(dayCol,duskCol,uDusk),uDay);
                gl_FragColor=vec4(col,alpha);
            }`
    });

    const pBladeGeo=new T.ConeGeometry(.09,2.1,4);
    pBladeGeo.rotateX(-Math.PI/2); // 剑尖指向 -Z 前方
    pBladeGeo.scale(1,.30,1);
    const pGuardGeo=new T.BoxGeometry(.42,.06,.10);
    const pTrailGeo=new T.PlaneGeometry(.48,7.2);
    pTrailGeo.rotateX(Math.PI/2);
    pTrailGeo.translate(0,0,4.4);
    const pTrailGeoV=new T.PlaneGeometry(.42,7.2);
    pTrailGeoV.rotateX(Math.PI/2);
    pTrailGeoV.rotateZ(Math.PI/2);
    pTrailGeoV.translate(0,0,4.4);

    for(let i=0;i<swordCount;i++){
        const sw=new T.Group();
        const b=new T.Mesh(pBladeGeo,pBladeMat);
        const gd=new T.Mesh(pGuardGeo,pGoldMat);
        gd.position.z=.92;
        const tr=new T.Mesh(pTrailGeo,pTrailMat);
        const trV=new T.Mesh(pTrailGeoV,pTrailMat);
        tr.renderOrder=6;trV.renderOrder=6;
        sw.add(b,gd,tr,trV);
        group.add(sw);
        omissions.push(tr,trV);
        const flock=i<10?0:1;
        patrolSwords.push({
            obj:sw,
            flock,
            cx:flock===0?4:24,
            cz:flock===0?-18:-34,
            rx:flock===0?42+(i%3)*5:26+(i%3)*4,
            rz:flock===0?28+(i%2)*6:22+(i%2)*5,
            baseY:flock===0?48+(i%4)*3.2:58+(i%3)*3.8,
            speed:(flock===0?.11:-.14)*(1+(i%3)*.06),
            phase:(i/(flock===0?10:8))*Math.PI*2+flock*1.3,
            ampY:3.2+rand()*2.6
        });
    }

    // =========================================================================
    // 3. 「七星天穹星象阵」：七星阁青铜浑仪上方悬空缓转的古金色二十八宿星轨光轮
    // =========================================================================
    const astrolabeMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
        uniforms:{uTime:clock,uDay:daylight,uDusk:duskMix},
        vertexShader:`varying vec2 vP;void main(){vP=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`
            uniform float uTime,uDay,uDusk;varying vec2 vP;
            void main(){
                float r=length(vP);if(r>1.)discard;
                float a=atan(vP.y,vP.x);
                // 外圈二十八宿刻度环 + 中圈七星连珠轨道 + 内圈星芒
                float outer=exp(-pow((r-.92)*48.,2.))*(.55+.45*sin(a*28.+uTime*.45));
                float mid=exp(-pow((r-.66)*42.,2.))*(.45+.55*sin(a*7.-uTime*.7));
                float inner=exp(-pow((r-.34)*34.,2.))*(.50+.50*sin(a*14.+uTime*1.1));
                // 7 颗游动星宿亮点
                float stars=0.;
                for(int k=0;k<7;k++){
                    float ang=float(k)*.8976+uTime*.22;
                    vec2 sp=vec2(cos(ang),sin(ang))*(.66+.14*sin(float(k)*2.1));
                    stars+=exp(-dot(vP-sp,vP-sp)*280.);
                }
                float alpha=(outer*.75+mid*.65+inner*.55+stars*1.1)*mix(.86,.32,uDay);
                if(alpha<.005)discard;
                vec3 gold=vec3(1.0,.86,.52);
                vec3 cyan=vec3(.45,.94,.92);
                vec3 col=mix(gold,cyan,inner*.55+stars*.35);
                gl_FragColor=vec4(col,clamp(alpha,0.,.92));
            }`
    });
    const astrolabe=new T.Mesh(new T.PlaneGeometry(12.2,12.2),astrolabeMat);
    astrolabe.position.set(33,66.2,-34);
    astrolabe.rotation.set(-Math.PI/2+.16,0,.12);
    astrolabe.renderOrder=6;
    group.add(astrolabe);
    omissions.push(astrolabe);

    // =========================================================================
    // 4. 西峰镇海剑碑「冲霄剑意气流」：贴碑盘旋直入云霄的青玉灵气柱
    // =========================================================================
    const qiGeo=new T.CylinderGeometry(2.6,1.4,24,24,16,true);
    qiGeo.translate(0,12,0);
    const qiMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
        uniforms:{uTime:clock,uDay:daylight},
        vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`
            uniform float uTime,uDay;varying vec2 vUv;
            void main(){
                float y=vUv.y;
                float env=smoothstep(0.,.18,y)*smoothstep(1.,.15,y);
                // 双螺旋上升青玉剑意气丝
                float spiral1=pow(max(0.,sin(vUv.x*18.8495-y*10.+uTime*1.4)),4.);
                float spiral2=pow(max(0.,sin(vUv.x*12.566+y*8.-uTime*1.1)),4.);
                float core=.22+spiral1*.75+spiral2*.55;
                float alpha=env*core*mix(.34,.16,uDay);
                if(alpha<.004)discard;
                vec3 col=mix(vec3(.28,.88,.84),vec3(.92,.96,.82),spiral1*.55);
                gl_FragColor=vec4(col,alpha);
            }`
    });
    const steleQi=new T.Mesh(qiGeo,qiMat);
    steleQi.position.set(-37,43.5,-29);
    steleQi.renderOrder=6;
    group.add(steleQi);
    omissions.push(steleQi);

    // =========================================================================
    // 5. 全宗「太虚灵气上升流光」：220 粒青玉与淡金灵尘自仙阵、主殿、浮岛袅袅升腾
    // =========================================================================
    const moteCount=220;
    const mGeo=new T.BufferGeometry();
    const mPos=new Float32Array(moteCount*3);
    const mMeta=new Float32Array(moteCount*4);
    const moteZones=[
        // [cx, cy, cz, rad, riseH, count]
        [-5,31,-15.5,14,24,55],   // 问道殿主峰灵脉
        [-22,11.5,63,9,18,45],    // 洗剑台青莲剑阵
        [33,52,-34,11,22,40],     // 七星阁星象台
        [55,49,-48,11,22,40],     // 东天主浮空灵岛
        [-56,49,-44,9,18,20],     // 西天伴星灵岛
        [-37,44,-29,7,20,20]      // 西峰镇海剑碑
    ];
    let mi=0;
    for(const [cx,cy,cz,rad,riseH,cnt] of moteZones){
        for(let k=0;k<cnt&&mi<moteCount;k++){
            const a=rand()*6.283,rr=Math.sqrt(rand())*rad;
            mPos[mi*3]=cx+Math.cos(a)*rr;
            mPos[mi*3+1]=cy;
            mPos[mi*3+2]=cz+Math.sin(a)*rr;
            mMeta[mi*4]=rand();               // 初始循环进度
            mMeta[mi*4+1]=.045+rand()*.045;   // 上升速度
            mMeta[mi*4+2]=riseH;              // 升腾高度
            mMeta[mi*4+3]=rand();             // 色相（青玉/淡金）
            mi++;
        }
    }
    mGeo.setAttribute('position',new T.BufferAttribute(mPos,3));
    mGeo.setAttribute('aMeta',new T.BufferAttribute(mMeta,4));
    const moteMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,blending:T.AdditiveBlending,
        uniforms:{uTime:clock,uDay:daylight},
        vertexShader:`
            attribute vec4 aMeta;
            uniform float uTime;
            varying float vLife,vHue;
            void main(){
                float life=fract(aMeta.x+uTime*aMeta.y);
                vLife=life;vHue=aMeta.w;
                vec3 p=position;
                p.y+=life*aMeta.z;
                p.x+=sin(uTime*.9+aMeta.x*18.+life*5.)*1.2;
                p.z+=cos(uTime*.8+aMeta.w*18.+life*4.5)*1.2;
                vec4 mv=modelViewMatrix*vec4(p,1.);
                gl_PointSize=clamp((120./max(6.,-mv.z))*(.7+.6*sin(life*3.14159)),2.2,9.5);
                gl_Position=projectionMatrix*mv;
            }`,
        fragmentShader:`
            uniform float uDay;
            varying float vLife,vHue;
            void main(){
                float d=length(gl_PointCoord-.5)*2.;
                if(d>1.)discard;
                float glow=pow(1.-d,2.2);
                float fade=sin(vLife*3.14159265);
                vec3 jade=vec3(.42,.98,.90);
                vec3 gold=vec3(1.0,.90,.60);
                vec3 col=mix(jade,gold,step(.62,vHue));
                gl_FragColor=vec4(col,glow*fade*mix(.88,.48,uDay));
            }`
    });
    const spiritMotes=new T.Points(mGeo,moteMat);
    spiritMotes.frustumCulled=false;spiritMotes.renderOrder=6;
    group.add(spiritMotes);
    omissions.push(spiritMotes);

    return {
        omissions,
        setPreset(preset){
            daylight.value=preset.id==='night'?.24:(preset.id==='dusk'?.76:1.0);
            duskMix.value=preset.id==='dusk'?1.0:0.0;
            isleRockMat.emissiveIntensity=preset.id==='night'?.34:(preset.id==='dusk'?.22:.12);
            pBladeMat.emissiveIntensity=preset.id==='night'?1.45:(preset.id==='dusk'?1.1:.78);
        },
        update(t){
            clock.value=t;
            // 浮空灵岛轻柔悬停呼吸起伏 + 伴飞碎石公转
            for(const isle of floatingIsles){
                isle.root.position.y=isle.baseY+Math.sin(t*.48+isle.phase)*.72;
                isle.runeDisk.rotation.z=t*.22;
                for(const s of isle.satellites){
                    const a=t*s.speed+s.phase;
                    s.mesh.position.set(Math.cos(a)*s.rad,s.y+Math.sin(t*.85+s.phase)*.55,Math.sin(a)*s.rad);
                    s.mesh.rotation.y=t*.25+s.phase;
                }
            }
            // 青霄巡天剑群结阵滑翔（实时沿切线方向压弯飞行）
            for(const sw of patrolSwords){
                const a=t*sw.speed+sw.phase;
                const x=sw.cx+Math.cos(a)*sw.rx;
                const z=sw.cz+Math.sin(a)*sw.rz;
                const y=sw.baseY+Math.sin(a*2.+sw.phase)*sw.ampY;
                const dx=-Math.sin(a)*sw.rx*sw.speed;
                const dz=Math.cos(a)*sw.rz*sw.speed;
                const dy=Math.cos(a*2.+sw.phase)*sw.ampY*2.*sw.speed;
                sw.obj.position.set(x,y,z);
                const yaw=Math.atan2(-dx,-dz);
                const horiz=Math.hypot(dx,dz)||1;
                const pitch=Math.atan2(dy,horiz);
                sw.obj.rotation.order='YXZ';
                sw.obj.rotation.set(pitch,yaw,sw.flock===0?-.28:.28);
            }
            // 七星天穹星象阵慢旋
            astrolabe.rotation.z=t*.12;
        }
    };
}

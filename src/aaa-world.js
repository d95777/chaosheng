import * as T from 'three';
import {V} from './world.js';
import {ground} from './mountain-city.js';
import {ascentSample} from './mountain-ascent.js';
import {lanes,station} from './hillside-lanes.js';
import {windPine} from './coastal-plants.js';
import {localFrame,tiledRoof} from './sect-roofs.js';
import {noise,smooth,randomSource} from './strata-noise.js';
import {distantMassif} from './ridge-relief.js';
import {sunVector} from './painted-sky.js';

function fireHaloTexture(){
    const c=document.createElement('canvas');c.width=c.height=128;
    const ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,2,64,64,60);
    g.addColorStop(0,'rgba(255,244,196,1)');
    g.addColorStop(.28,'rgba(255,164,64,.72)');
    g.addColorStop(.68,'rgba(255,102,32,.22)');
    g.addColorStop(1,'rgba(255,80,20,0)');
    ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;
}

// 1. 远景「东海仙洲外山奇峰群 & 绝壁古塔」：斧劈险峰折棱 + 精准高度确保峰巅古塔在宗门全景完整入画
function outerPeaks(scene,world,mat,sect){
    const specs=[
        // [x, z, radius, height, seed, hasPagoda]
        [-118,-122,34,70,11,true],
        [102,-126,38,71,23,true],
        [-155,-41,33,64,37,false],
        [158,-48,36,80,53,false],
        [30,-198,62,71,71,false],
        [-66,-260,76,74,102,false],[135,-285,84,94,152,false]
    ];
    const peakMat=new T.ShaderMaterial({
        side:T.DoubleSide,
        uniforms:{
            uSun:{value:sunVector},
            uTint:{value:new T.Color('#f0f4f2')},
            uMist:{value:new T.Color('#95b3c4')},
            uRim:{value:new T.Color('#ffdfb4')}
        },
        vertexShader:`
            attribute vec3 color;
            varying vec3 vColor,vWorld,vNormal;
            void main(){
                vColor=color;
                vec4 wp=modelMatrix*vec4(position,1.);
                vWorld=wp.xyz;
                vNormal=normalize(mat3(modelMatrix)*normal);
                gl_Position=projectionMatrix*viewMatrix*wp;
            }`,
        fragmentShader:`
            uniform vec3 uSun,uTint,uMist,uRim;
            varying vec3 vColor,vWorld,vNormal;
            float rockRand(vec2 p){
                vec3 v=fract(p.xyx*vec3(.1043,.1091,.0973));
                v+=dot(v,v.yzx+23.31);
                return fract((v.x+v.y)*v.z);
            }
            float rockN(vec2 p){
                vec2 b=floor(p),d=fract(p);
                d=d*d*(3.-2.*d);
                return mix(mix(rockRand(b),rockRand(b+vec2(1.,0.)),d.x),
                           mix(rockRand(b+vec2(0.,1.)),rockRand(b+1.),d.x),d.y);
            }
            void main(){
                vec3 v=normalize(vWorld-cameraPosition);
                vec3 flatN=normalize(cross(dFdx(vWorld),dFdy(vWorld))+vec3(1.e-7));
                vec3 n=normalize(mix(normalize(vNormal+vec3(1.e-7)),flatN,.46));
                vec3 p=vWorld;
                float dist=length(p-cameraPosition);
                float face=p.x+.68*p.z-.105*p.y;
                vec2 plane=vec2(face,.78*p.y-.18*p.x-.12*p.z);
                float fold=rockN(vec2(face*.14,plane.y*.066));
                float grain=rockN(plane*.75+1.7*fold);
                float patina=rockN(p.xz*.17+vec2(.12,.046)*p.y);
                float vein=rockN(plane*vec2(.22,.062)+vec2(fold*.55,grain*.16));
                float strata=rockN(plane*vec2(.052,.35)+.51*fold);
                float cleft=1.-smoothstep(.019,.065+fwidth(vein)*.58,abs(vein-.48));
                float bed=1.-smoothstep(.012,.059+fwidth(strata)*.39,abs(strata-.51));
                float detail=1.-smoothstep(270.,425.,dist);
                float relief=vein*.66+.22*strata+.13*grain-.11*cleft-.079*bed;
                vec3 right=normalize(dFdx(p)+vec3(1.e-6)),vert=normalize(dFdy(p)+vec3(1.e-6));
                n=normalize(n-detail*1.31*(dFdx(relief)*right+dFdy(relief)*vert));
                float ndl=clamp(dot(n,uSun),0.,1.);
                float light=.22+.19*clamp(n.y+.42,0.,1.)+1.18*ndl;
                vec3 stone=mix(vec3(.62,.85,1.0),vec3(1.48,1.18,.79),smoothstep(.19,.89,fold+.25*(grain-.5)));
                float moss=smoothstep(.47,.89,.36*n.y+.55*patina+.33*grain);
                stone=mix(stone,vec3(.36,.60,.39),moss*.84);
                float erosion=rockN(plane*vec2(.44,.105)+vec2(.58*vein,.46*fold));
                float fiss=1.-smoothstep(.012,.07+fwidth(erosion)*.45,abs(erosion-.445));
                float ao=(1.-detail*(.49*cleft+.29*bed))*(1.-.54*fiss);
                float umber=smoothstep(.26,.65,grain*.51+patina*.49);
                stone*=mix(vec3(.56,.68,.72),vec3(1.12,1.08,1.),umber);
                vec3 col=vColor*stone*ao*uTint*light*(.66+.73*strata+.32*grain);
                float aerial=.048+.55*smoothstep(252.,452.,dist);
                float baseFog=1.-smoothstep(2.,49.,vWorld.y+12.*(patina-.5)+6.*fold);
                col=mix(col,uMist,clamp(aerial+baseFog*.33,0.,.79));
                float rim=pow(max(0.,dot(v,uSun)),4.5)*smoothstep(24.,78.,vWorld.y)*(1.-abs(n.y)*.48);
                col+=uRim*rim*.13*ndl;
                gl_FragColor=vec4(max(col,vec3(.0001)),1.);
            }`
    });
    peakMat.userData.distantRange=true;

    const pinePos=[],pineRgb=[],pineFaces=[];
    function ridgePines(geo,seed,centerX,centerZ,tower){
        const points=geo.attributes.position,normals=geo.attributes.normal;
        let state=seed*5721+39;
        const rand=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
        const point=(x,y,z,k)=>{
            pineRgb.push(.039*k,.115*k,.062*k);
            return pinePos.push(x,y,z)/3-1;
        };
        for(let i=0;i<points.count;i++){
            const x=points.getX(i),y=points.getY(i),z=points.getZ(i),ny=normals.getY(i);
            if(y<13||ny<.26||z<centerZ-17||(tower&&Math.hypot(x-centerX,z-centerZ)<6))continue;
            const band=.5+.31*Math.sin(.18*x+.13*y+.04*z)+.19*Math.sin(.32*z-.23*x);
            if(rand()>band*band*(.32+.57*ny))continue;
            const size=(.6+rand()*1.48)*(.73+band*.38),lean=(rand()-.52)*.75;
            const h=1.36*size;
            const foot=point(x,y-.11,z,.16),shoulder=point(x+lean*size,y+h,z,.36);
            const flank=point(x+.18*size,y-.11,z+.12*size,.26);
            pineFaces.push(foot,shoulder,flank);
            for(let j=0;j<3;j++){
                const a=rand()*6.28,u=.51+j*.22,bx=x+(u*lean+.38*Math.cos(a))*size;
                const by=y+u*h,bz=z+Math.sin(a)*.33*size,r=(.77+.51*rand()-.15*j)*size;
                const tip=point(bx,by+.19*size,bz,.82+j*.15);
                const base=point(bx,by-.29*size,bz,.13);
                const start=pinePos.length/3;
                for(let k=0;k<7;k++){
                    const w=a+k*.898,arm=r*(.63+.54*rand());
                    const l=point(bx+arm*Math.cos(w),by-.19*size*rand(),bz+arm*Math.sin(w),.62+.38*rand());
                    const next=k===6?start:l+1;
                    pineFaces.push(tip,next,l,base,l,next);
                }
            }
        }
    }
    const pagodaBeacons=[];
    const pagodaHaloMap=fireHaloTexture();
    const pagodaLampMat=new T.MeshStandardMaterial({color:'#ffe8b4',emissive:'#ff9638',emissiveIntensity:2.2,roughness:.3});
    for(const [cx,cz,rad,H,seed,hasPagoda] of specs){
        const peak=new T.Mesh(distantMassif(cx,cz,rad,H,seed,hasPagoda),peakMat);
        peak.userData.windRidge=true;
        if(seed<80)ridgePines(peak.geometry,seed,cx,cz,hasPagoda);
        scene.add(peak);

        if(hasPagoda){
            const py=H-2.6;
            const tf=localFrame(world,cx,py,cz,seed*.4);
            tf.box(7.2,3.8,7.2,mat.stone,0,.4,0);
            tf.box(8.1,.45,8.1,mat.stone,0,2.2,0);
            let h=2.3;
            for(let fl=0;fl<4;fl++){
                const w=5.8-fl*.88,fh=3.0-fl*.18;
                tf.box(w*.82,fh,w*.82,mat.wood,0,h+fh*.5,0);
                tf.box(w+.62,.24,w+.62,sect.lacquer,0,h,0);
                for(const side of [-1,1])for(const s of [-1,0,1]){
                    tf.post(.14,.17,fh,sect.lacquer,w*.46*side,h+fh*.5,s*.46*w);
                    if(s===0)tf.post(.14,.17,fh,sect.lacquer,0,h+fh*.5,w*.46*side);
                    tf.box(.52,fh*.48,.17,mat.stone,s*w*.28,h+fh*.51,w*.42*side);
                    tf.box(.17,fh*.48,.52,mat.stone,w*.42*side,h+fh*.51,s*w*.28);
                }
                tiledRoof(tf,sect,w+3.8,w+3.8,1.7-fl*.14,h+fh,{turn:.34,ridge:.18});
                h+=fh+1.25;
            }
            tf.post(.08,.26,3.2,sect.gold,0,h+1.4,0);
            // 远峰绝壁古塔顶层暖金明灯（暮色与月夜在云海远山间亮起万家星火层次）
            const topPos=tf.at(0,h-.6,0);
            const core=new T.Mesh(new T.SphereGeometry(.75,10,8),pagodaLampMat);
            core.position.copy(topPos);
            const halo=new T.Sprite(new T.SpriteMaterial({map:pagodaHaloMap,color:'#ffaa4c',transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending}));
            halo.position.copy(topPos);
            halo.scale.set(16,16,1);
            scene.add(core,halo);
            pagodaBeacons.push({core,halo,phase:seed});
        }
    }
    const forest=new T.BufferGeometry();
    forest.setAttribute('position',new T.Float32BufferAttribute(pinePos,3));
    forest.setAttribute('color',new T.Float32BufferAttribute(pineRgb,3));
    forest.setIndex(pineFaces);forest.computeVertexNormals();
    const trees=new T.Mesh(forest,peakMat);
    trees.name='外山林线';scene.add(trees);
    return {peakMat,pagodaBeacons,pagodaLampMat};
}

// 2. 宏伟「海门双石阙」：坐落在东海湾开阔外海口（全景与礁岸观潮均优雅入画），宽厚平顶礁台零悬空 + 跨海纯净铁索 + 醒目长明烽火
function buildSeaGates(scene,world,mat,sect){
    const gateSites=[
        {x:16,z:67,yaw:.42},  // 东海门西阙（外湾航道左侧）
        {x:54,z:49,yaw:-.18}  // 东海门东阙（外湾航道右侧）
    ];
    const beaconFlames=[];
    const fireMat=new T.MeshStandardMaterial({color:'#fff0b8',emissive:'#ff7a1f',emissiveIntensity:3.4,roughness:.25});
    const haloMap=fireHaloTexture();
    const topAnchor=[];

    for(const [idx,s] of gateSites.entries()){
        const f=localFrame(world,s.x,0,s.z,s.yaw);
        // 宽厚平顶斧劈海蚀巨礁基台（半径 10.6 × 9.6，远大于上方 7.6 × 6.4 石阙台座，100% 消除悬空外挑）
        const rock=new T.IcosahedronGeometry(1,2),rp=rock.attributes.position;
        for(let i=0;i<rp.count;i++){
            const vx=rp.getX(i),vy=rp.getY(i),vz=rp.getZ(i);
            const r1=1-Math.abs(2*noise(vx*2.0+idx*19,vy*1.7,vz*2.0+7)-1);
            const k=.84+.26*r1;
            // 顶部在 y=3.6 处削平为承重岩台，裙部向海底宽阔外展
            const flatY=vy>.35?3.65+(vy-.35)*1.2:vy*5.8;
            const spread=vy<.2?1.18:1.0;
            rp.setXYZ(i,vx*k*9.8*spread,flatY,vz*k*8.8*spread);
        }
        rock.computeVertexNormals();
        world.add(rock,mat.rock,V(s.x,.4,s.z),V(0,s.yaw,0));rock.dispose();

        // 稳重嵌入式石台与汉唐双层母子石阙（基座嵌入岩台 y=2.6 以下杜绝任何缝隙）
        f.box(7.8,3.6,6.4,mat.stone,0,4.2,0);
        f.box(8.3,.38,6.9,mat.trim,0,6.1,0);
        // 母阙主塔身
        f.box(4.2,8.4,4.0,mat.stone,0,10.3,0);
        for(const h of [8.2,11.4,14.2])f.box(4.7,.32,4.5,mat.trim,0,h,0);
        for(const sx of [-1,1])for(const sz of [-1,1]){
            f.box(.52,8.5,.52,sect.lacquer,sx*1.9,10.3,sz*1.8);
        }
        f.box(5.1,.62,4.9,sect.blue,0,14.8,0);
        tiledRoof(f,sect,7.8,7.2,2.65,15.15,{detail:true,turn:.34,ridge:.44});
        // 子阙辅墩（朝向航道内侧）
        const side=idx===0?1:-1;
        f.box(2.5,5.2,2.8,mat.stone,side*3.2,8.7,0);
        f.box(2.9,.28,3.2,mat.trim,side*3.2,11.4,0);
        tiledRoof(f,sect,4.3,4.3,1.55,11.6,{turn:.28,ridge:.36});

        // 航道侧高台青铜长明烽火鼎（抬高并配大范围暖焰光晕，晴暮夜均醒目）
        const bx=side*3.2,by=6.3,bz=-2.25;
        f.post(.82,1.02,.75,mat.stone,bx,by+.38,bz,8);
        f.post(1.12,.76,1.22,sect.ridge,bx,by+1.32,bz,12);
        f.post(1.26,1.12,.22,sect.gold,bx,by+1.94,bz,12);
        const flamePos=f.at(bx,by+2.45,bz);
        const flame=new T.Mesh(new T.OctahedronGeometry(.62,1),fireMat);
        flame.scale.set(1,1.8,1);
        flame.position.copy(flamePos);
        scene.add(flame);
        const halo=new T.Sprite(new T.SpriteMaterial({map:haloMap,color:'#ffaa4c',transparent:true,opacity:.78,depthWrite:false,blending:T.AdditiveBlending}));
        halo.position.copy(flamePos).add(V(0,.25,0));
        halo.scale.set(5.6,5.6,1);
        scene.add(halo);
        const pt=new T.PointLight('#ff9438',24,36,1.65);
        pt.position.copy(flamePos).add(V(0,.8,0));
        scene.add(pt);
        beaconFlames.push({flame,halo,pt,baseY:flamePos.y,phase:idx*2.3});

        topAnchor.push(f.at(side*1.95,13.9,0));
    }

    // 两座石阙之间跨过纯净海面 42m 的镇海双铁索与鎏金铜铃（零穿岩）
    const [a,b]=topAnchor;
    const chainPts=[];
    for(let i=0;i<=28;i++){
        const u=i/28;
        const p=a.clone().lerp(b,u);
        p.y-=3.1*4*u*(1-u);
        chainPts.push(p);
        if(i>2&&i<26&&i%4===0){
            world.beam(p,p.clone().add(V(0,-.62,0)),.028,sect.gold);
            world.cyl(.085,.19,.36,sect.gold,p.clone().add(V(0,-.80,0)),6);
        }
    }
    world.tube(chainPts,.105,sect.ink);
    world.tube(chainPts.map(p=>p.clone().add(V(0,-.46,0))),.065,sect.ink);
    return beaconFlames;
}

// 3. 「云海飞虹铁索悬桥」：凌空飞跨主峰问道殿东肩至东峰七星阁下岩台（锚柱采用沧桑青石与深木梁）
function buildSkyBridge(world,mat,sect){
    const start=V(9.2,30.2,-18.8),end=V(27.6,44.4,-30.8);
    for(const [pt,yaw] of [[start,Math.atan2(end.x-start.x,end.z-start.z)],[end,Math.atan2(start.x-end.x,start.z-end.z)]]){
        const f=localFrame(world,pt.x,pt.y,pt.z,yaw);
        const drop=Math.max(2.6,pt.y-ground(pt.x,pt.z)+1.8);
        // 锚墩底座略收窄并下嵌入岩体，避免斜坡边缘露出多余三角石角
        f.box(2.9,drop,2.3,mat.stone,0,-drop*.5-.18,0);
        for(const s of [-1,1]){
            f.box(.54,3.3,.54,mat.stone,s*1.28,1.65,0);
            f.box(.64,.18,.64,sect.beam,s*1.28,3.34,0);
            f.post(.20,.26,.32,sect.gold,s*1.28,3.58,0,8);
        }
        f.box(3.35,.28,.44,sect.beam,0,3.12,0);
        f.box(3.1,.16,.48,sect.lacquer,0,3.12,0);
    }

    const dir=end.clone().sub(start),len=dir.length();
    const angle=Math.atan2(dir.x,dir.z),side=V(Math.cos(angle),0,-Math.sin(angle));
    const deckAt=u=>{
        const p=start.clone().lerp(end,u);
        p.y-=2.45*4*u*(1-u);
        return p;
    };
    const planks=Math.ceil(len/.46);
    for(let i=0;i<=planks;i++){
        const u=i/planks,p=deckAt(u);
        world.box(1.92,.14,.36,mat.wood,p,angle);
        if(i%6===0){
            for(const s of [-1,1]){
                const base=p.clone().addScaledVector(side,s*.96);
                world.beam(base,base.clone().add(V(0,1.25,0)),.045,sect.lacquer);
            }
        }
    }
    for(const s of [-1,1]){
        const low=[],mid=[],hi=[];
        for(let i=0;i<=24;i++){
            const u=i/24,p=deckAt(u).addScaledVector(side,s*.98);
            low.push(p.clone().add(V(0,-.14,0)));
            mid.push(p.clone().add(V(0,.62,0)));
            hi.push(p.clone().add(V(0,1.24+.45*(1-4*u*(1-u)),0)));
        }
        world.tube(low,.075,sect.ink);
        world.tube(mid,.042,sect.ink);
        world.tube(hi,.062,sect.ink);
    }
}

// 4. 3A「千年迎客苍松」+ 严格贴合石砌码头水平甲板的繁华港埠道具 + 登山古石灯
function buildHeroProps(world,mat,sect,groom){
    const heroPines=[
        [-22.5,ground(-22.5,51.2),51.2,2.15,2.45],
        [16.2,ground(16.2,22.8),22.8,1.85,-1.15],
        [-19.8,ground(-19.8,-2.5),-2.5,1.95,.65],
        [24.5,ground(24.5,-14.8),-14.8,2.05,-2.2],
        [-31.2,ground(-31.2,-17.5),-17.5,1.88,.95],
        [36.5,ground(36.5,28.8),28.8,1.65,-1.85]
    ];
    for(const [x,y,z,sc,yaw] of heroPines){
        if(y>2)windPine(world,groom,x,y-.28,z,sc,yaw);
    }

    // 严格复用 stone-landing.js 同一码头水平面锚点（x ∈ [end.x-0.76, end.x+5.5], z ∈ [end.z-5.2, end.z+4.3], y = end.y）
    const road=lanes[2],end=station(road,road.length);
    const qf=localFrame(world,end.x,end.y,end.z,0);
    // 码头东侧装卸区古木悬臂吊货架（稳立水平甲板上，悬臂探向靠港货船）
    qf.box(.48,.16,.48,mat.trim,4.35,.08,.65);
    qf.box(.24,4.0,.24,mat.wood,4.35,2.08,.65);
    qf.bar([4.35,3.75,.65],[6.35,4.18,.65],.11,mat.wood,.08);
    qf.bar([4.35,2.25,.65],[5.55,3.92,.65],.075,mat.wood);
    qf.bar([6.18,4.12,.65],[6.18,1.88,.65],.024,sect.gold);
    qf.box(.78,.68,.78,mat.wood,6.18,1.52,.65);
    // 码头南半平坦甲板成堆货箱与封泥酒坛（100% 坐落在水平石板面上，零悬空）
    for(const [x,y,z,w,h,d] of [[2.25,.35,1.55,.94,.70,.78],[2.42,1.01,1.48,.68,.62,.62],[3.18,.32,1.82,.76,.64,.72]]){
        qf.box(w,h,d,mat.wood,x,y,z);
    }
    const jarMat=new T.MeshStandardMaterial({color:'#6e4938',roughness:.58});
    for(const [x,z] of [[1.48,1.28],[1.65,1.88],[1.15,1.72],[3.62,1.35],[3.98,1.62]]){
        qf.post(.22,.16,.54,jarMat,x,.27,z,10);
        qf.post(.13,.15,.09,sect.lacquer,x,.56,z,8);
    }
    // 码头西侧平坦甲板晾晒渔网木架（云舟渡默认视角中清晰入画）
    qf.box(.12,2.25,.12,mat.wood,.65,1.12,1.35);
    qf.box(.12,2.25,.12,mat.wood,.95,1.12,3.55);
    qf.bar([.65,2.16,1.25],[.95,2.16,3.65],.06,mat.wood);
    const netMat=new T.MeshStandardMaterial({color:'#8b7e66',roughness:.92,side:T.DoubleSide});
    const netGeo=new T.PlaneGeometry(2.25,1.68,8,8),np=netGeo.attributes.position;
    for(let i=0;i<np.count;i++)np.setZ(i,.16*Math.sin((np.getX(i)+1.1)*2.8)*Math.cos(np.getY(i)*2));
    netGeo.computeVertexNormals();
    world.add(netGeo,netMat,qf.at(.82,1.28,2.45),V(0,Math.PI/2-.14,.10));netGeo.dispose();

    // 登山仪道外缘古石灯柱（避开石阶主体）
    for(const [x,z] of [[1.55,8.2],[-12.4,13.6],[-14.2,59.5]]){
        const y=ground(x,z);
        if(y<6||ascentSample(x,z).d<2.1)continue;
        world.box(.52,.18,.52,mat.stone,V(x,y+.09,z));
        world.cyl(.11,.16,1.35,mat.trim,V(x,y+.84,z),6);
        world.cyl(.28,.17,.15,mat.stone,V(x,y+1.58,z),6);
        world.cyl(.19,.19,.34,mat.light,V(x,y+1.82,z),6);
        world.cyl(.08,.42,.20,mat.stone,V(x,y+2.08,z),6);
    }
}

// 5. 垂崖绿藤（严格仅生于陡崖与挡土墙边，彻底避开问道殿主阶）+ 翼展醒目的高空白羽仙鹤
function buildLivingEcology(scene){
    const clock={value:0},daylight={value:1};
    const rand=randomSource(66109);

    const vineCount=84;
    const vSegs=new T.PlaneGeometry(.44,1,2,8);
    vSegs.translate(0,-.5,0);
    const vGeo=new T.InstancedBufferGeometry();
    vGeo.index=vSegs.index;
    vGeo.setAttribute('position',vSegs.attributes.position);
    vGeo.setAttribute('uv',vSegs.attributes.uv);

    const vPos=new Float32Array(vineCount*3),vMeta=new Float32Array(vineCount*4);
    const zones=[
        [-22,-13,-12,18,.1,2.4,5.2,24],   // 西侧高崖岩壁（远离问道殿主阶）
        [6,22,-12,18,.1,2.2,4.8,18],      // 东侧山腰陡崖
        [30,42,-31,-14,.25,3.0,6.6,22],   // 东峰双涧瀑壁与岩棚
        [-84,-68,6,22,.0,4.5,9.5,12],     // 西侧海蚀拱门岩檐
        [-16,-12,26,48,.05,2.0,4.2,8]     // 听潮桥西岸悬崖
    ];
    let idx=0;
    for(const [x0,x1,z0,z1,yb,l0,l1,cnt] of zones){
        let placed=0;
        for(let tries=0;tries<cnt*6&&placed<cnt&&idx<vineCount;tries++){
            const x=x0+rand()*(x1-x0),z=z0+rand()*(z1-z0);
            // 严格避开登山主阶与问道殿仪阶，避免任何异常面穿插
            if(ascentSample(x,z).d<4.2)continue;
            let y=ground(x,z)+yb;
            if(x>=-65){
                const slope=Math.hypot(ground(x+.6,z)-ground(x-.6,z),ground(x,z+.6)-ground(x,z-.6))/1.2;
                if(slope<.95||y<5)continue;
            }else{
                y=25.5+rand()*4.5;
            }
            vPos[idx*3]=x;vPos[idx*3+1]=y;vPos[idx*3+2]=z;
            vMeta[idx*4]=l0+rand()*(l1-l0);
            vMeta[idx*4+1]=rand()*6.283;
            vMeta[idx*4+2]=rand()*6.283;
            vMeta[idx*4+3]=.75+.48*rand();
            idx++;placed++;
        }
    }
    vGeo.setAttribute('aAnchor',new T.InstancedBufferAttribute(vPos,3));
    vGeo.setAttribute('aMeta',new T.InstancedBufferAttribute(vMeta,4));
    vGeo.instanceCount=idx;

    const vineMat=new T.ShaderMaterial({
        transparent:true,side:T.DoubleSide,
        uniforms:{uTime:clock,uDay:daylight},
        vertexShader:`
            attribute vec3 aAnchor;
            attribute vec4 aMeta;
            uniform float uTime;
            varying vec2 vUv;
            varying float vSeed;
            void main(){
                vUv=uv;vSeed=aMeta.z;
                float drop=1.-uv.y;
                vec3 p=position;
                p.x*=aMeta.w*(1.-drop*.38);
                p.y*=aMeta.x;
                float sway=sin(uTime*1.35+aMeta.z+drop*2.6)*.28*drop*drop;
                float sway2=cos(uTime*2.2+aMeta.z*1.7+drop*4.5)*.09*drop*drop;
                float ca=cos(aMeta.y),sa=sin(aMeta.y);
                p.xz=mat2(ca,-sa,sa,ca)*p.xz;
                p.x+=sway;p.z+=sway2;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(aAnchor+p,1.);
            }`,
        fragmentShader:`
            uniform float uDay;
            varying vec2 vUv;
            varying float vSeed;
            void main(){
                float x=vUv.x*2.-1.;
                float stem=smoothstep(.24,.06,abs(x+sin(vUv.y*14.+vSeed)*.16));
                float leafRow=sin(vUv.y*26.+vSeed*3.);
                float leafSide=sin(vUv.y*13.+vSeed)>.0?1.:-1.;
                float leaf=smoothstep(.62,.15,length(vec2((x-leafSide*.42)*1.5,fract(vUv.y*11.)-.5)*2.))*smoothstep(-.2,.4,leafRow);
                float mask=max(stem,leaf)*smoothstep(0.,.14,vUv.y);
                if(mask<.28)discard;
                vec3 col=mix(vec3(.16,.28,.17),vec3(.32,.47,.27),vUv.y*.65+leaf*.35)*mix(.28,1.,uDay);
                gl_FragColor=vec4(col,1.);
            }`
    });
    const vineMesh=new T.Mesh(vGeo,vineMat);
    vineMesh.frustumCulled=false;
    scene.add(vineMesh);

    // 5B. 高空白羽仙鹤（翼展放大 1.4x，全景优雅醒目）
    const craneCount=8;
    const cGeo=new T.BufferGeometry();
    cGeo.setAttribute('position',new T.Float32BufferAttribute([
        -2.15,0,.16, 0,.06,.48, 0,.08,-.38,
        0,.06,.48, 2.15,0,.16, 0,.08,-.38,
        -.16,.06,.48, .16,.06,.48, 0,.11,1.55,
        -.24,.06,-.34, .24,.06,-.34, 0,.03,-1.25
    ],3));
    cGeo.computeVertexNormals();
    const cParams=new Float32Array(craneCount*4);
    for(let i=0;i<craneCount;i++){
        cParams[i*4]=24+rand()*30;
        cParams[i*4+1]=36+rand()*22;
        cParams[i*4+2]=rand()*6.283;
        cParams[i*4+3]=.052+rand()*.028;
    }
    cGeo.setAttribute('aCrane',new T.InstancedBufferAttribute(cParams,4));
    const craneMat=new T.ShaderMaterial({
        side:T.DoubleSide,
        uniforms:{uTime:clock,uDay:daylight},
        vertexShader:`
            attribute vec4 aCrane;
            uniform float uTime;
            varying float vWingTip;
            void main(){
                float r=aCrane.x,h=aCrane.y,off=aCrane.z,spd=aCrane.w;
                float a=uTime*spd+off;
                vec3 p=position;
                float wing=step(.8,abs(p.x));
                vWingTip=wing;
                p.y+=wing*sin(uTime*2.3+off)*.62;
                float roll=sin(uTime*1.1+off)*.14;
                float cr=cos(roll),sr=sin(roll);
                p.xy=mat2(cr,-sr,sr,cr)*p.xy;
                float yaw=-a;
                float cy=cos(yaw),sy=sin(yaw);
                p.xz=mat2(cy,sy,-sy,cy)*p.xz;
                vec3 center=vec3(cos(a)*r+4.,h+sin(uTime*.35+off)*2.2,sin(a)*r-6.);
                gl_Position=projectionMatrix*modelViewMatrix*vec4(center+p,1.);
            }`,
        fragmentShader:`
            uniform float uDay;
            varying float vWingTip;
            void main(){
                vec3 col=mix(vec3(.96,.97,.95),vec3(.14,.18,.20),vWingTip*.82)*mix(.44,1.0,uDay);
                gl_FragColor=vec4(col,1.);
            }`
    });
    const craneMesh=new T.InstancedMesh(cGeo,craneMat,craneCount);
    craneMesh.frustumCulled=false;
    scene.add(craneMesh);

    return {
        meshes:[vineMesh,craneMesh],
        setPreset(preset){
            daylight.value=preset.id==='night'?.24:(preset.id==='dusk'?.78:1.0);
        },
        update(t){clock.value=t;}
    };
}

export function buildAAAWorld(scene,world,mat,sect,groom){
    const {peakMat,pagodaBeacons,pagodaLampMat}=outerPeaks(scene,world,mat,sect);
    const beacons=buildSeaGates(scene,world,mat,sect);
    buildSkyBridge(world,mat,sect);
    buildHeroProps(world,mat,sect,groom);
    const ecology=buildLivingEcology(scene);

    let beaconBoost=1,pagodaGlow=0;
    return {
        peakMat,
        omissions:[...ecology.meshes,...pagodaBeacons.map(b=>b.halo)],
        setPreset(preset){
            ecology.setPreset(preset);
            beaconBoost=preset.id==='night'?2.3:(preset.id==='dusk'?1.6:.9);
            pagodaGlow=preset.id==='night'?1.0:(preset.id==='dusk'?.65:0.0);
            pagodaLampMat.emissiveIntensity=.35+pagodaGlow*2.8;
            peakMat.uniforms.uTint.value.set(preset.rangeTint);
            peakMat.uniforms.uMist.value.set(preset.rangeMist);
            peakMat.uniforms.uRim.value.set(preset.rangeRim);
        },
        update(t){
            ecology.update(t);
            for(const b of beacons){
                const f=.86+.14*Math.sin(t*6.4+b.phase)+.08*Math.sin(t*13.1+b.phase);
                b.flame.position.y=b.baseY+.08*Math.sin(t*4.5+b.phase);
                b.flame.rotation.y=t*1.8+b.phase;
                b.flame.scale.set(.92+.12*f,1.65+.35*f,.92+.12*f);
                b.halo.material.opacity=Math.min(1,(.48+.36*beaconBoost)*f);
                b.halo.scale.setScalar((4.8+1.8*beaconBoost)*(.94+.08*f));
                b.pt.intensity=24*beaconBoost*f;
            }
            for(const p of pagodaBeacons){
                const pulse=.88+.12*Math.sin(t*3.1+p.phase);
                p.halo.material.opacity=pagodaGlow*.78*pulse;
                p.halo.scale.setScalar(14+3.5*pulse);
            }
        }
    };
}

import * as T from 'three';
import {V,createWorld} from './world.js';
import {ground} from './mountain-city.js';

// 菱形剖面和脊线让法剑在不同角度各自接住天光。尺寸为场景中的陈设比例。
function blade(){
    const sections=[[0,.32,.11],[.34,.38,.145],[1.34,.24,.12],[2.75,.18,.08],[3.43,.009,.008]];
    const pos=[],uv=[],idx=[];
    for(let face=0;face<4;face++){
        const k=pos.length/3;
        for(const [y,w,d] of sections){
            const ring=[[w,0],[0,d],[-w,0],[0,-d]];
            for(const [n,i] of [[face,0],[(face+1)%4,1]]){pos.push(ring[n][0],y,ring[n][1]);uv.push(i,y/3.43);}
        }
        for(let j=0;j<sections.length-1;j++){const a=k+2*j;idx.push(a,a+2,a+1,a+1,a+2,a+3);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
// 宽厚沧桑的西峰「镇海剑碑」专用几何：八角厚重古剑轮廓 + 中央双面血槽凹刻 + 古拙斜断锋
function monumentBlade(){
    // [高度y, 刃半宽w, 脊厚d, 血槽内凹g]
    const sections=[
        [0,1.18,.44,.11],[1.4,1.26,.48,.14],[5.2,1.12,.43,.14],
        [9.8,.94,.36,.12],[12.6,.72,.28,.09],[14.2,.38,.18,.04],[15.1,.05,.04,0]
    ];
    const pos=[],uv=[],idx=[];
    // 每层 8 个轮廓点，刻出左右刃锋、棱肩与中央凹陷血槽
    const ringOf=([y,w,d,g])=>[
        [w,y,0],[w*.44,y,d],[0,y,d-g],[-w*.44,y,d],
        [-w,y,0],[-w*.44,y,-d],[0,y,-(d-g)],[w*.44,y,-d]
    ];
    const rings=sections.map(ringOf);
    for(let j=0;j<rings.length-1;j++){
        for(let i=0;i<8;i++){
            const ni=(i+1)%8,k=pos.length/3;
            const a=rings[j][i],b=rings[j][ni],c=rings[j+1][i],d=rings[j+1][ni];
            pos.push(...a,...b,...c,...d);
            uv.push(i/8,j/6,ni/8,j/6,i/8,(j+1)/6,ni/8,(j+1)/6);
            idx.push(k,k+2,k+1,k+1,k+2,k+3);
        }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(idx);g.computeVertexNormals();return g;
}
function inlay(w,m,x,y,z,r,thickness=.021){
    w.add(new T.TorusGeometry(r,thickness,5,90),m,V(x,y,z),V(Math.PI/2,0,0));
}
export function swordCourt(scene,w,m,p){
    const cx=-22,cz=63,floor=11.16,geo=blade();
    for(let j=0;j<4;j++)w.cyl(4.9-j*.24,5.02-j*.24,.28,j%2?m.trim:m.stone,V(cx,10.18+j*.28,cz),72);
    w.cyl(4.16,4.18,.12,p.ink,V(cx,floor-.047,cz),72);
    for(const r of [1.05,2.45,3.64,3.83])inlay(w,p.gold,cx,floor+.036,cz,r);
    for(let i=0;i<8;i++){
        const a=i*Math.PI/4;
        for(let row=0;row<3;row++){
            const r=2.81+row*.21;
            const point=t=>V(cx+Math.cos(a)*r-Math.sin(a)*t,floor+.035,cz+Math.sin(a)*r+Math.cos(a)*t);
            if((i>>row)&1)w.beam(point(-.37),point(.37),.027,p.gold);
            else{w.beam(point(-.37),point(-.075),.027,p.gold);w.beam(point(.075),point(.37),.027,p.gold);}
        }
    }
    w.cyl(.80,1.04,.41,m.stone,V(cx,floor+.23,cz),8);w.cyl(.65,.82,.17,p.gold,V(cx,floor+.49,cz),8);
    // 西峰「镇海剑碑」：重塑为厚重沧桑的宗门镇海巨剑石碑（三层八角石阶祭坛 + 宽厚双面血槽巨石剑 + 鎏金云纹宽剑格 + 护碑剑桩）
    const bx=-37,bz=-29,by=ground(bx,bz),monYaw=-.28;
    w.cyl(2.65,3.25,1.15,m.rock,V(bx,by+.36,bz),8);
    w.cyl(2.15,2.48,.62,m.stone,V(bx,by+1.18,bz),8);
    w.cyl(1.62,1.92,.44,m.trim,V(bx,by+1.66,bz),8);
    w.cyl(1.38,1.52,.22,p.gold,V(bx,by+1.96,bz),8);
    const monoGeo=monumentBlade();
    w.add(monoGeo,p.ridge,V(bx,by+1.82,bz),V(.02,monYaw,-.04));
    monoGeo.dispose();
    // 巨剑鎏金卷云宽剑格与双垂镇海金链
    const rotMon=v=>v.applyAxisAngle(V(0,1,0),monYaw).add(V(bx,by+1.82,bz));
    w.tube([V(-2.25,2.55,0),V(-1.15,1.85,.12),V(0,1.72,.16),V(1.15,1.85,.12),V(2.25,2.55,0)].map(rotMon),.24,p.gold);
    w.tube([V(-1.95,2.10,0),V(-.90,1.42,-.12),V(0,1.32,-.15),V(.90,1.42,-.12),V(1.95,2.10,0)].map(rotMon),.16,p.gold);
    for(const s of [-1,1]){
        w.add(new T.OctahedronGeometry(.26),p.jade,rotMon(V(0,1.68,s*.34)));
        // 镇海石剑桩与垂挂铜链
        const px=bx+Math.cos(monYaw+s*1.15)*2.95,pz=bz+Math.sin(monYaw+s*1.15)*2.95,py=ground(px,pz);
        w.beam(V(px,py-.2,pz),V(px-s*.35,py+2.65,pz-.18),.18,m.stone,.09);
        w.tube([rotMon(V(s*1.92,2.22,0)),rotMon(V(s*2.35,1.15,.22)),V(px-s*.32,py+2.35,pz-.16)],.048,p.gold);
    }
    const relic=new T.Group(),batch=createWorld(relic);
    const moonsteel=new T.MeshStandardMaterial({color:'#c2dbd9',metalness:.46,roughness:.24,emissive:'#518b87',emissiveIntensity:.36});
    batch.add(geo,moonsteel);
    for(const sign of [-1,1]){
        batch.tube([V(0,.37,.148*sign),V(-.072,.65,.119*sign),V(0,1.03,.139*sign),V(.045,1.42,.121*sign),V(0,2.73,.084*sign)],.019,p.jade);
    }
    batch.add(new T.OctahedronGeometry(.16),p.jade,V(0,.16,.13));
    batch.add(new T.OctahedronGeometry(.16),p.jade,V(0,.16,-.13));
    batch.tube([V(-.72,.35,0),V(-.40,.12,.03),V(0,.02,.04),V(.40,.12,.03),V(.72,.35,0)],.078,p.gold);
    batch.cyl(.11,.13,.14,p.gold,V(0,.02,0),10);
    batch.cyl(.072,.092,.64,p.blue,V(0,-.32,0),10);
    batch.add(new T.OctahedronGeometry(.155),p.gold,V(0,-.70,0));
    // 剑首垂坠古玉流苏剑穗
    batch.tube([V(0,-.76,0),V(.04,-1.04,.03),V(-.02,-1.36,.06)],.028,p.gold);
    batch.cyl(.055,.018,.26,p.lacquer,V(-.02,-1.48,.06),8);
    batch.flush();
    const orbit=new T.Group();orbit.position.set(cx,floor,cz);scene.add(orbit);
    const blades=Array.from({length:7},(_,i)=>{const obj=relic.clone();obj.scale.setScalar(i===0?.87:.51);orbit.add(obj);return obj;});

    // 模块 A：洗剑台「青莲剑阵」法阵光环与 6 柄飞剑水墨青玉剑气拖尾
    const courtClock={value:0},courtGlow={value:1};
    const runeMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
        uniforms:{uTime:courtClock,uGlow:courtGlow},
        vertexShader:`varying vec2 vP;void main(){vP=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`
            uniform float uTime,uGlow;varying vec2 vP;
            void main(){
                float r=length(vP);
                if(r>1.)discard;
                float a=atan(vP.y,vP.x);
                // 外圈八卦星轨慢旋淡金环
                float ring1=exp(-pow((r-.88)*42.,2.))*(.55+.45*sin(a*8.-uTime*.55));
                float ring2=exp(-pow((r-.62)*38.,2.))*(.50+.50*sin(a*6.+uTime*.85));
                // 中央主剑回旋青莲剑气涟漪
                float lotus=exp(-pow((r-.27)*28.,2.))*(.55+.45*sin(a*12.-uTime*1.6));
                float wave=smoothstep(.45,.0,r)*(.5+.5*sin(r*26.-uTime*2.6))*.35;
                float ticks=exp(-pow((r-.75)*20.,2.))*smoothstep(.72,.96,sin(a*24.+uTime*.22))*.45;
                vec3 gold=vec3(.96,.82,.48)*(ring1+ticks);
                vec3 jade=vec3(.38,.88,.80)*(ring2*.9+lotus*1.25+wave);
                float alpha=(ring1*.45+ring2*.38+lotus*.52+wave*.25+ticks*.28)*uGlow;
                if(alpha<.004)discard;
                gl_FragColor=vec4((gold+jade)*uGlow*.72,min(.85,alpha));
            }`
    });
    const runePlane=new T.Mesh(new T.PlaneGeometry(8.2,8.2),runeMat);
    runePlane.rotation.x=-Math.PI/2;runePlane.position.y=.052;
    orbit.add(runePlane);

    // 外围 6 柄飞剑圆弧水墨青玉剑气拖尾（紧跟剑锋公转）
    const trailArc=.64,trailSegs=24,trailRadius=2.28;
    const tPos=[],tUv=[],tIdx=[];
    for(let s=0;s<=trailSegs;s++){
        const u=s/trailSegs,ang=-u*trailArc;
        const x=Math.cos(ang)*trailRadius,z=Math.sin(ang)*trailRadius;
        const halfH=.19*(1-u*.72);
        tPos.push(x,-halfH,z,x,halfH,z);
        tUv.push(u,0,u,1);
        if(s<trailSegs){const k=s*2;tIdx.push(k,k+2,k+1,k+1,k+2,k+3);}
    }
    const trailGeo=new T.BufferGeometry();
    trailGeo.setAttribute('position',new T.Float32BufferAttribute(tPos,3));
    trailGeo.setAttribute('uv',new T.Float32BufferAttribute(tUv,2));
    trailGeo.setIndex(tIdx);
    const trailMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
        uniforms:{uTime:courtClock,uGlow:courtGlow},
        vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`
            uniform float uTime,uGlow;varying vec2 vUv;
            void main(){
                float along=pow(1.-vUv.x,1.65)*smoothstep(0.,.06,vUv.x);
                float across=exp(-pow((vUv.y-.5)*3.4,2.));
                float shimmer=.78+.22*sin(vUv.x*18.-uTime*6.5);
                vec3 col=mix(vec3(.36,.88,.82),vec3(.96,.90,.66),smoothstep(.45,0.,vUv.x)*across);
                float a=along*across*shimmer*.46*uGlow;
                if(a<.004)discard;
                gl_FragColor=vec4(col*uGlow*.85,min(.78,a));
            }`
    });
    const trails=Array.from({length:6},()=>{const tm=new T.Mesh(trailGeo,trailMat);orbit.add(tm);return tm;});

    // 西峰镇海剑碑护碑薄云剑岚
    const steleMistCount=24;
    const sGeo=new T.InstancedBufferGeometry(),q=new T.PlaneGeometry(1,1);
    sGeo.index=q.index;sGeo.setAttribute('position',q.attributes.position);sGeo.setAttribute('uv',q.attributes.uv);
    const sAttr=new Float32Array(steleMistCount*4);
    for(let i=0;i<steleMistCount;i++){
        sAttr[i*4]=i/steleMistCount*Math.PI*2;
        sAttr[i*4+1]=2.6+(i%5)*.7;
        sAttr[i*4+2]=3.5+(i%7)*1.8;
        sAttr[i*4+3]=1.9+(i%4)*.55;
    }
    sGeo.setAttribute('aOrbit',new T.InstancedBufferAttribute(sAttr,4));
    sGeo.instanceCount=steleMistCount;
    const steleMistMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,
        uniforms:{uTime:courtClock,uGlow:courtGlow},
        vertexShader:`
            attribute vec4 aOrbit;uniform float uTime;varying vec2 vUv;varying float vFade;
            void main(){
                vUv=uv;
                float ang=aOrbit.x+uTime*.14;
                vec3 p=vec3(${bx.toFixed(1)}+cos(ang)*aOrbit.y,${(by+1.5).toFixed(2)}+aOrbit.z+sin(uTime*.5+aOrbit.x)*.6,${bz.toFixed(1)}+sin(ang)*aOrbit.y);
                vec4 mv=viewMatrix*vec4(p,1.);
                mv.xy+=position.xy*aOrbit.w;
                vFade=.13*(.65+.35*sin(uTime*.7+aOrbit.x));
                gl_Position=projectionMatrix*mv;
            }`,
        fragmentShader:`
            uniform float uGlow;varying vec2 vUv;varying float vFade;
            void main(){
                vec2 p=vUv*2.-1.;float r2=dot(p,p);if(r2>1.)discard;
                float a=pow(1.-r2,1.8)*vFade;
                vec3 col=mix(vec3(.76,.88,.88),vec3(.42,.66,.74),smoothstep(.9,2.1,uGlow));
                gl_FragColor=vec4(col,a);
            }`
    });
    const steleMist=new T.Mesh(sGeo,steleMistMat);
    steleMist.frustumCulled=false;steleMist.renderOrder=6;
    scene.add(steleMist);

    const update=t=>{
        courtClock.value=t;
        for(let i=0;i<blades.length;i++){
            const a=(i-1)*Math.PI/3+t*.132,obj=blades[i];
            if(i===0){obj.position.set(0,2.42+.21*Math.sin(t*.80),0);obj.rotation.set(.035,t*.32,.03);continue;}
            const y=1.26+.27*Math.sin(t*.93+i);
            obj.position.set(trailRadius*Math.cos(a),y,trailRadius*Math.sin(a));
            obj.rotation.order='YXZ';obj.rotation.set(.12+.05*Math.sin(t*.77+i),-a,.17);
            const tr=trails[i-1];
            tr.position.y=y+.72;
            tr.rotation.y=-a;
        }
    };
    update.setPreset=preset=>{
        courtGlow.value=preset.id==='night'?1.75:(preset.id==='dusk'?1.25:.72);
    };
    return update;
}

import * as T from 'three';
import {bodyPoint} from './kun-voyage.js';
import {randomSource} from './strata-noise.js';

// 模块 A：护山灵鲲巡天阶段「驾雾乘云」—— 双鳍与尾梢划过天际留下轻盈云纱与零星沧溟星屑
export function createKunCloudTrail(scene,kun){
    const capacity=420;
    const quad=new T.PlaneGeometry(1,1);
    const g=new T.InstancedBufferGeometry();
    g.index=quad.index;
    g.setAttribute('position',quad.attributes.position);
    g.setAttribute('uv',quad.attributes.uv);

    const attr=(name,n)=>{
        const a=new T.InstancedBufferAttribute(new Float32Array(n*capacity),n).setUsage(T.DynamicDrawUsage);
        g.setAttribute(name,a);return a;
    };
    const origin=attr('aOrigin',3),vel=attr('aVel',3),life=attr('aLife',4);
    for(let i=0;i<capacity;i++)life.setX(i,-10000);

    const clock={value:0},daylight={value:1};
    const mat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,
        uniforms:{uTime:clock,uDay:daylight},
        vertexShader:`
            attribute vec3 aOrigin,aVel;
            attribute vec4 aLife;
            uniform float uTime;
            varying vec2 vUv;
            varying float vAge,vSeed,vKind;
            void main(){
                vUv=uv;
                float age=(uTime-aLife.x)/max(.01,aLife.y);
                vAge=age;
                vSeed=aLife.w;
                vKind=aLife.z<0.?1.:0.; // 负数代表沧溟星屑，正数代表云气轻纱
                if(age<0.||age>=1.){gl_Position=vec4(3.,3.,3.,1.);return;}
                vec3 p=aOrigin+aVel*age;
                p.y+=sin(age*3.14+vSeed)*1.1*age;
                float baseSize=abs(aLife.z);
                float size=vKind>.5?baseSize*(1.-age*.55):baseSize*(.55+age*2.4);
                vec4 mv=viewMatrix*vec4(p,1.);
                float ang=vSeed+age*1.4;
                float ca=cos(ang),sa=sin(ang);
                mv.xy+=(mat2(ca,-sa,sa,ca)*position.xy)*size;
                gl_Position=projectionMatrix*mv;
            }`,
        fragmentShader:`
            uniform float uDay;
            varying vec2 vUv;
            varying float vAge,vSeed,vKind;
            float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.545);}
            float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
            void main(){
                vec2 p=vUv*2.-1.;
                float r2=dot(p,p);
                if(r2>1.||vAge<0.||vAge>=1.)discard;
                if(vKind>.5){
                    // 沧溟星屑微光
                    float core=exp(-r2*5.5);
                    float env=smoothstep(0.,.18,vAge)*(1.-smoothstep(.55,1.,vAge));
                    vec3 col=mix(vec3(.65,.95,.96),vec3(1.0,.92,.74),fract(vSeed*7.3));
                    gl_FragColor=vec4(col*mix(1.35,.85,uDay),core*env*mix(.72,.34,uDay));
                }else{
                    // 淡雅云絮轻纱
                    float curl=n2(p*2.6+vec2(vSeed,vAge*1.8))*.65+n2(p*5.2-vAge*2.3)*.35;
                    float radial=pow(1.-r2,1.65);
                    float env=smoothstep(0.,.14,vAge)*(1.-smoothstep(.35,1.,vAge));
                    float alpha=radial*smoothstep(.12,.82,curl)*env*mix(.09,.15,uDay);
                    if(alpha<.003)discard;
                    vec3 col=mix(vec3(.34,.48,.62),vec3(.92,.95,.94),uDay);
                    gl_FragColor=vec4(col,alpha);
                }
            }`
    });

    const mesh=new T.Mesh(g,mat);
    mesh.frustumCulled=false;mesh.renderOrder=6;
    scene.add(mesh);

    const emitters=[
        new T.Vector3(0,-4.5,14.5),   // 右胸鳍尖
        new T.Vector3(0,-4.5,-14.5),  // 左胸鳍尖
        new T.Vector3(-37.5,2.6,18.2),// 右尾翼梢
        new T.Vector3(-37.5,2.6,-18.2)// 左尾翼梢
    ];
    const rand=randomSource(51937);
    const pt=new T.Vector3();
    let cursor=0,count=0,lastEmit=-10;

    function emit(t,p,v,dur,size){
        const i=cursor;cursor=(i+1)%capacity;count=Math.min(capacity,count+1);
        origin.setXYZ(i,p.x,p.y,p.z);
        vel.setXYZ(i,v.x,v.y,v.z);
        life.setXYZW(i,t,dur,size,rand()*6.283);
    }

    return {
        mesh,
        setPreset(preset){
            daylight.value=preset.id==='night'?.2:(preset.id==='dusk'?.72:1.0);
        },
        update(t){
            clock.value=t;
            // 仅在灵鲲高空巡天（高度 > 18 且非深潜）时飘散云纱与星屑
            const pose=kun.pose;
            const aerial=pose.p.y>18&&(pose.phase<30||pose.phase>76);
            if(aerial&&t-lastEmit>=.095){
                lastEmit=t;
                for(const local of emitters){
                    bodyPoint(local,pose,pt);
                    emit(t,pt,{x:(rand()-.5)*1.4-pose.v.x*.12,y:.45+rand()*.8,z:(rand()-.5)*1.4-pose.v.z*.12},3.4+rand()*1.8,2.6+rand()*2.2);
                    if(rand()<.42){
                        emit(t,pt,{x:(rand()-.5)*2.4,y:.2+rand()*1.1,z:(rand()-.5)*2.4},2.4+rand()*1.6,-(.38+rand()*.36));
                    }
                }
                origin.needsUpdate=true;vel.needsUpdate=true;life.needsUpdate=true;
            }
            g.instanceCount=count;
        }
    };
}

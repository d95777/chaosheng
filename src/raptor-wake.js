import * as T from 'three';

const rate=30, samples=47, wingLanes=6, lanes=wingLanes+3, flakeSlots=36;
const tailTips=[-.5,0,.5].map(t=>new T.Vector3(t*.89,-.10,-3.38+1.43*Math.abs(t)));
const featherRows=33, columns=9;
// Indices on the animated vane: outer tip, inner tip and a socket near the wrist.
const sockets=[[7,32],[5,24],[3,5]].map(([feather,row])=>(feather*featherRows+row)*columns+4);
const pulse=t=>T.MathUtils.smoothstep(-Math.cos(t*4.35),-.40,.86);
const hash=n=>{const x=Math.sin(n*53.13+12.17)*41691.7;return x-Math.floor(x);};
function buffer(count,components){
    return new T.BufferAttribute(new Float32Array(count*components),components).setUsage(T.DynamicDrawUsage);
}
// Advected, warped noise drives both the silhouette and the temperature bands.
const combustion=`
    uniform float time;
    float grain(vec2 p){return fract(sin(mod(dot(p,vec2(127.1,311.7)),6.283185))*43758.5);}
    float noise2(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(grain(i),grain(i+vec2(1,0)),f.x),
                   mix(grain(i+vec2(0,1)),grain(i+1.),f.x),f.y);
    }
    float eddies(vec2 p){
        p.x+=1.05*noise2(p*.73);
        return .62*noise2(p)+.27*noise2(p*2.13+4.3)+.11*noise2(p*4.21+9.6);
    }
    vec3 flameColor(float heat){
        vec3 red=vec3(.79,.14,.035), orange=vec3(1.,.47,.055);
        vec3 gold=vec3(1.,.80,.23), ivory=vec3(1.,.98,.76);
        return mix(mix(red,orange,smoothstep(.04,.37,heat)),
                   mix(gold,ivory,smoothstep(.57,.93,heat)),smoothstep(.34,.65,heat));
    }`;
function makeTrails(){
    const g=new T.BufferGeometry(),count=samples*lanes*2;
    const pos=buffer(count,3),direction=buffer(count,3),shape=buffer(count,4),kind=[],idx=[];
    for(let lane=0;lane<lanes;lane++){
        for(let j=0;j<samples;j++){
            const a=(lane*samples+j)*2;
            kind.push(lane,lane);
            if(j)idx.push(a-2,a-1,a,a,a-1,a+1);
        }
    }
    g.setAttribute('position',pos);g.setAttribute('direction',direction);
    g.setAttribute('stroke',shape);g.setAttribute('kind',new T.Float32BufferAttribute(kind,1));g.setIndex(idx);
    const material=new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,uniforms:{time:{value:0}},
        vertexShader:`attribute vec3 direction;attribute vec4 stroke;attribute float kind;
        varying vec4 vStroke;varying float vKind;
        void main(){
            vec4 p=modelViewMatrix*vec4(position,1.);
            vec3 tangent=mat3(modelViewMatrix)*direction;
            vec3 side=cross(tangent,-p.xyz);
            p.xyz+=side*inversesqrt(max(dot(side,side),1e-8))*stroke.x*stroke.z;
            gl_Position=projectionMatrix*p;vStroke=stroke;vKind=kind;
        }`,
        fragmentShader:`${combustion}
        varying vec4 vStroke; varying float vKind;
        void main(){
            float u=vStroke.x,a=vStroke.y,seed=vKind*9.31;
            float n=eddies(vec2(u*2.0+seed,a*5.1-time*2.6));
            float sway=(noise2(vec2(a*4.-time*1.8,seed))-.5)*.65;
            float tongues=1.-abs(u-sway)+(n-.58)*1.95;
            float heat=tongues-.14-.30*a;
            float alpha=smoothstep(.025,.23,heat)*(1.-smoothstep(.86,1.,abs(u)))*vStroke.w;
            gl_FragColor=vec4(flameColor(heat),alpha);
        }`});
    const mesh=new T.Mesh(g,material);mesh.frustumCulled=false;mesh.renderOrder=3;
    return {mesh,pos,direction,shape};
}
// The wake between the two moving feather tips stretches into individual barbs.
// Its two edges follow the recorded flight in world space, even while banking.
function makeVeils(){
    const geometry=new T.BufferGeometry();
    const position=buffer(4*samples,3),flow=buffer(4*samples,3),indices=[];
    for(let wing=0;wing<2;wing++){
        for(let j=1;j<samples;j++){
            const i=(wing*samples+j)*2;
            indices.push(i-2,i-1,i,i,i-1,i+1);
        }
    }
    geometry.setAttribute('position',position);
    geometry.setAttribute('flow',flow);
    geometry.setIndex(indices);
    const material=new T.ShaderMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,uniforms:{time:{value:0}},
        vertexShader:`attribute vec3 flow;varying vec3 vFlow;
        void main(){vFlow=flow;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`${combustion}
        varying vec3 vFlow;
        void main(){
            float u=vFlow.x, age=vFlow.y;
            float span=sin(3.14159*u);
            float n=eddies(vec2(u*5.7+2.*age,age*3.7-time*2.2));
            float heat=.26+1.38*n-age*1.02-.43*(1.-span);
            float alpha=smoothstep(.12,.38,heat)*span*vFlow.z*smoothstep(.005,.10,age);
            gl_FragColor=vec4(flameColor(heat),alpha*.86);
        }`});
    const mesh=new T.Mesh(geometry,material);
    mesh.frustumCulled=false;mesh.renderOrder=2;
    return {mesh,position,flow};
}
function makeFlakes(){
    // Instanced, two-sided tapered slivers; a rotating facet briefly catches the sun.
    const g=new T.InstancedBufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute([0,1,0,-.42,-.16,0,0,-1,0,.30,.12,0],3));
    g.setIndex([0,1,3,1,2,3]);
    const centers=new T.InstancedBufferAttribute(new Float32Array(flakeSlots*2*3),3).setUsage(T.DynamicDrawUsage);
    const facets=new T.InstancedBufferAttribute(new Float32Array(flakeSlots*2*4),4).setUsage(T.DynamicDrawUsage);
    g.setAttribute('origin',centers);g.setAttribute('facet',facets);g.instanceCount=flakeSlots*2;
    const material=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
        vertexShader:`attribute vec3 origin;attribute vec4 facet;varying vec3 color;varying float alpha;
        void main(){vec4 p=modelViewMatrix*vec4(origin,1.);
            float c=cos(facet.y),s=sin(facet.y);
            p.xy+=mat2(c,s,-s,c)*vec2(position.x*(.35+.65*facet.w),position.y)*facet.x;
            gl_Position=projectionMatrix*p;
            color=mix(vec3(.85,.32,.045),vec3(3.,1.74,.45),facet.w);
            alpha=facet.z;
        }`,fragmentShader:`varying vec3 color;varying float alpha;
        void main(){gl_FragColor=vec4(color,alpha);}`});
    const mesh=new T.Mesh(g,material);mesh.frustumCulled=false;mesh.renderOrder=4;
    return {mesh,centers,facets};
}
export function raptorWake(scene,wings,tail,pose){
    const trails=makeTrails(),flakes=makeFlakes(),veils=makeVeils();
    const group=new T.Group();group.name='金翎 · 翎光与金屑';
    group.add(veils.mesh,trails.mesh,flakes.mesh);scene.add(group);
    const feathers=wings.map(wing=>wing.fan.children.find(o=>o.isMesh));
    const historySize=samples+3;
    const history=Array.from({length:historySize},()=>Array.from({length:lanes},()=>new T.Vector3()));
    const exhaust=new T.Vector3(0,0,-1);
    const wind=Array.from({length:historySize},()=>new T.Vector3());
    const head=Array.from({length:lanes},()=>new T.Vector3());
    const curve=Array.from({length:samples},()=>new T.Vector3());
    const tangent=new T.Vector3(),spark=new T.Vector3();
    const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    let previousTick=-1;
    function readSockets(dest){
        for(let side=0;side<2;side++){
            const mesh=feathers[side];mesh.updateWorldMatrix(true,false);
            for(let i=0;i<3;i++)
                mesh.getVertexPosition(sockets[i],dest[3*side+i]).applyMatrix4(mesh.matrixWorld);
        }
        tail.updateWorldMatrix(true,false);
        for(let i=0;i<tailTips.length;i++)
            dest[wingLanes+i].copy(tailTips[i]).applyMatrix4(tail.matrixWorld);
    }
    return {update(t){
        const tick=Math.floor(t*rate),first=Math.max(0,tick-historySize+1);
        const from=tick<previousTick?first:Math.max(first,previousTick+1);
        for(let n=from;n<=tick;n++){
            const index=n%historySize;
            pose(n/rate);readSockets(history[index]);
            wind[index].copy(exhaust).transformDirection(tail.matrixWorld);
        }
        previousTick=tick;pose(t);readSockets(head);
        const reduced=motion?.matches??false;
        trails.mesh.material.uniforms.time.value=veils.mesh.material.uniforms.time.value=t;
        for(let lane=0;lane<lanes;lane++){
            const k=lane%3,sign=lane<3?-1:1,isTail=lane>=wingLanes;
            for(let j=0;j<samples;j++){
                const n=Math.max(0,tick-j+1);
                const age=j===0?0:t-n/rate;
                const p=curve[j].copy(j===0?head[lane]:history[n%historySize][lane]);
                p.addScaledVector(wind[n%historySize],age*(isTail?6.2:3.3));
                p.y+=(isTail?1.85:1.12)*age*age;
                p.x+=sign*.54*age*Math.sin(3.3*t-6.1*age+lane);
            }
            for(let j=0;j<samples;j++){
                const n=Math.max(0,tick-j+1),age=j===0?0:t-n/rate;
                const length=(isTail?(k===1?1.42:.96):1.12-.19*k)*(reduced?.61:1);
                const fade=Math.max(0,1-age/length);
                const intensity=isTail?.93:.61+.39*pulse(t-age);
                const spread=.26+.96*Math.sin(Math.PI*Math.pow(fade,1.75));
                const width=(isTail?(k===1?1.26:.83):1.00-.15*k)*spread*intensity;
                const a=(lane*samples+j)*2,p=curve[j];
                if(!isTail && k<2){
                    const i=(Math.floor(lane/3)*samples+j)*2+k;
                    veils.position.setXYZ(i,p.x,p.y,p.z);
                    veils.flow.setXYZ(i,1-k,age,intensity*(reduced?.25:1));
                }
                tangent.subVectors(curve[Math.max(0,j-1)],curve[Math.min(samples-1,j+1)]);
                for(let e=0;e<2;e++){
                    trails.pos.setXYZ(a+e,p.x,p.y,p.z);
                    trails.direction.setXYZ(a+e,tangent.x,tangent.y,tangent.z);
                    trails.shape.setXYZW(a+e,e?1:-1,age,width,Math.sqrt(fade)*intensity*(reduced?.55:1));
                }
            }
        }
        trails.pos.needsUpdate=trails.direction.needsUpdate=trails.shape.needsUpdate=true;
        veils.position.needsUpdate=veils.flow.needsUpdate=true;
        for(let side=0;side<2;side++)for(let j=0;j<flakeSlots;j++){
            const n=tick-j,seed=side*971+n,age=t-n/rate;
            const a=side*flakeSlots+j,h=hash(seed),heat=pulse(n/rate);
            const life=.64+.49*h;
            const birth=history[Math.max(0,n)%historySize];
            spark.lerpVectors(birth[side*3+2],birth[side*3+1],h*.80);
            spark.x+=(side?1:-1)*age*(.6+3.8*h);
            spark.y+=age*(hash(seed+7)*3.7-.55)-2.3*age*age;
            spark.z+=age*(hash(seed+73)-.5)*4.6;
            const fade=n<0||age>=life?0:Math.sin(Math.PI*age/life)*(.95*heat+.05);
            const turn=h*7+age*(5+h*6),glint=.5+.5*Math.sin(turn*1.8);
            flakes.centers.setXYZ(a,spark.x,spark.y,spark.z);
            flakes.facets.setXYZW(a,(.13+.23*h)*(reduced?.55:1),turn,fade,glint);
        }
        flakes.centers.needsUpdate=flakes.facets.needsUpdate=true;
    },dispose(){
        scene.remove(group);
        for(const layer of group.children){layer.geometry.dispose();layer.material.dispose();}
    }};
}

import * as T from 'three';
import {mergeGeometries} from './vendor/examples/jsm/utils/BufferGeometryUtils.js';

// 在发射时记录世界坐标，鲲继续前游时，喷出的雾会留在原地随风散开。
export function sprayPool(scene,capacity=6800){
    const quad=new T.PlaneGeometry(1,1);
    const g=new T.InstancedBufferGeometry();
    g.index=quad.index;g.setAttribute('position',quad.attributes.position);g.setAttribute('uv',quad.attributes.uv);
    const attr=(name,n)=>{
        const a=new T.InstancedBufferAttribute(new Float32Array(n*capacity),n).setUsage(T.DynamicDrawUsage);
        g.setAttribute(name,a);return a;
    };
    const origin=attr('releasePoint',3),vel=attr('speed',3),life=attr('life',4),species=attr('species',1);
    for(let i=0;i<capacity;i++)life.setX(i,-10000);
    const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{clock:{value:0}},
        vertexShader:`uniform float clock;attribute vec3 releasePoint,speed;attribute vec4 life;attribute float species;
        varying vec2 coord;varying float fade,kind,seed,fraction;
        void main(){
            coord=uv;kind=species;seed=life.w;float age=clock-life.x;fraction=age/max(.01,life.y);
            if(age<0.||fraction>=1.){gl_Position=vec4(3.,3.,3.,1.);fade=0.;return;}
            vec3 p=releasePoint;float mass=life.z,wide,tall;vec2 axis=vec2(0.,1.);
            if(kind<.5){
                p+=speed*age+vec3(0.,-4.90*age*age,0.);
                vec3 v=(viewMatrix*vec4(speed+vec3(0.,-9.8*age,0.),0.)).xyz;
                axis=normalize(v.xy+vec2(.0001));wide=mass;tall=mass*(1.6+min(7.,length(v.xy)*.18));
                fade=.78*(1.-smoothstep(.77,1.,fraction));
            }else{
                float drag=kind>1.5?.78:.57;
                p+=speed*((1.-exp(-age*drag))/drag);
                p+=vec3(.64*age*age,.38*age,-.31*age*age);
                p.xz+=vec2(sin(seed*63.+age*2.1),cos(seed*35.+age*1.6))*age*.33;
                wide=mass*(.58+fraction*(kind>1.5?5.9:3.7));tall=wide*(1.02+.2*seed);
                fade=smoothstep(0.,.053,fraction)*(1.-smoothstep(.23,1.,fraction))*(kind>1.5?.19:.26);
            }
            if(p.y<.12)fade*=smoothstep(-.35,.12,p.y);
            vec4 mv=viewMatrix*vec4(p,1.);
            mv.xy+=vec2(axis.y,-axis.x)*position.x*wide+axis*position.y*tall;
            gl_Position=projectionMatrix*mv;
        }`,
        fragmentShader:`varying vec2 coord;varying float fade,kind,seed,fraction;
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.545);}
        float noise2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
        void main(){
            vec2 p=coord*2.-1.;float d=dot(p,p);if(d>1.||fade<.002)discard;
            float a;vec3 col;
            if(kind<.5){
                a=(1.-smoothstep(.16,1.,d))*fade;
                col=mix(vec3(.49,.75,.77),vec3(1.62,1.66,1.58),clamp(.48-.61*p.x+.28*p.y,0.,1.));
            }else{
                // 增强水雾卷曲层次与外缘柔羽化，告别扁平圆片感
                vec2 k=p*(3.2+seed)+seed*92.+vec2(.35,-.65)*fraction;
                float n1=noise2(k),n2=noise2(k*2.15+vec2(4.3,6.1)),n3=noise2(k*4.5-fraction*1.2);
                float curl=n1*.50+n2*.32+n3*.18;
                float radial=pow(max(0.,1.-d),1.55);
                a=smoothstep(.08,.78,radial+(curl-.52)*1.25)*radial*fade*(.42+.78*curl);
                col=mix(vec3(.44,.63,.69),vec3(1.26,1.33,1.29),.26+.50*curl+.16*p.y);
            }
            gl_FragColor=vec4(col,a);
        }`});
    const mesh=new T.Mesh(g,mat);mesh.frustumCulled=false;mesh.renderOrder=7;scene.add(mesh);
    let cursor=0,count=0,dirty=false;
    function emit(t,p,v,lifeTime,diameter,kind,seed){
        const i=cursor;cursor=(i+1)%capacity;count=Math.min(capacity,count+1);
        origin.setXYZ(i,p.x,p.y,p.z);vel.setXYZ(i,v.x,v.y,v.z);life.setXYZW(i,t,lifeTime,diameter,seed);species.setX(i,kind);dirty=true;
    }
    function update(t,visible){
        mat.uniforms.clock.value=t;mesh.visible=visible;g.instanceCount=count;
        if(dirty){for(const a of [origin,vel,life,species])a.needsUpdate=true;dirty=false;}
    }
    function reset(){cursor=0;count=0;g.instanceCount=0;}
    return {emit,update,reset};
}

// 浪冠是有缺口、受重力回落的薄水幕。上缘按不同初速度拉成水指。
export function splashCrowns(scene){
    const wings=[0,1].map(side=>{
        const piece=new T.PlaneGeometry(1,1,60,9),uv=piece.attributes.uv;
        for(let i=0;i<uv.count;i++)uv.setX(i,.5*side+.49999*uv.getX(i));
        return piece;
    });
    const g=mergeGeometries(wings),items=[];
    for(const wing of wings)wing.dispose();
    for(let i=0;i<12;i++){
        const uniforms={age:{value:0},power:{value:1},seed:{value:0},outward:{value:0}};
        const m=new T.ShaderMaterial({uniforms,transparent:true,side:T.DoubleSide,depthWrite:false,
            vertexShader:`uniform float age,power,seed,outward;varying vec2 coords;varying float lobe;
            void main(){float u=fract(uv.x*2.),v=uv.y;coords=uv;
                float wing=step(.5,uv.x),a=mix(-1.56,1.58,wing)+(u-.5)*(1.15+.30*outward)-.17+seed*.023;
                lobe=pow(max(0.,sin(u*3.14159)),.73);
                float spray=.82+.11*sin(7.*u+seed)+.065*sin(18.*u+seed);
                float flight=age*(4.2+power*.84)*spray-4.905*age*age;
                float h=max(0.,flight)*lobe;
                float r=.43+power*.22+age*(3.35+.52*power)+v*(1.27+2.7*age)*lobe;
                vec3 p=vec3(r*cos(a)+age*.75,.035+h*v,r*sin(a));
                gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
            }`,
            fragmentShader:`uniform float age,seed;varying vec2 coords;varying float lobe;
            void main(){float a=coords.x*6.2831853,v=coords.y;
                float lace=sin(a*41.+v*11.+sin(a*17.-v*13.))*sin(a*15.-v*22.);
                float mask=smoothstep(.16,.54,lobe)*(.62+.38*sin(lobe*5.+seed)*sin(a*13.-age*3.));
                mask*=1.-smoothstep(.28,.62,lace)*smoothstep(.20,.89,v);
                float rim=smoothstep(.78,1.,v)*(.38+.56*lobe)+.14*max(0.,lace);
                vec3 col=mix(vec3(.16,.43,.48),vec3(.85,1.05,1.03),clamp(rim,0.,1.));
                float opacity=mask*(.18+.44*rim)*smoothstep(0.,.16,age)*(1.-smoothstep(.49,1.48,age));
                if(opacity<.025)discard;gl_FragColor=vec4(col,opacity);
            }`});
        const mesh=new T.Mesh(g,m);mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=5;scene.add(mesh);
        items.push({mesh,uniforms,born:-10000});
    }
    let cursor=0;
    return {
        add(t,p,power,angle,rand){const item=items[cursor++%items.length];item.born=t;
            item.mesh.position.set(p.x,p.y,p.z);item.mesh.rotation.y=angle;item.uniforms.power.value=power;
            item.uniforms.seed.value=rand*20;item.uniforms.outward.value=rand;},
        update(t){for(const el of items){const age=t-el.born;el.mesh.visible=age>=0&&age<2.25;el.uniforms.age.value=age;}},
        reset(){for(const item of items){item.born=-10000;item.mesh.visible=false;}}
    };
}

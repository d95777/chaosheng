import * as T from 'three';
import {patrolAt} from './guardian-flight.js';
import {randomSource} from './strata-noise.js';

// 尾焰吹落的火星保留在世界坐标。根据绝对时间倒采样，切镜时不跨空连线。
export function createFeatherWake(scene){
    const count=1050, rand=randomSource(5193), data=new Float32Array(4*count);
    for(let i=0;i<count;i++){
        data[i*4]=rand();data[i*4+1]=rand()*2-1;
        data[i*4+2]=rand()*2-1;data[i*4+3]=rand();
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(3*count),3));
    g.setAttribute('seed',new T.Float32BufferAttribute(data,4));
    const history=Array.from({length:34},()=>new T.Vector3());
    const uniforms={path:{value:history},clock:{value:0},orbit:{value:0},blessing:{value:0}};
    const m=new T.ShaderMaterial({
        uniforms,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
        vertexShader:`
            attribute vec4 seed;
            uniform vec3 path[34];
            uniform float clock,orbit,blessing;
            varying vec3 tint;
            varying float opacity;
            void main(){
                float age=fract(seed.x+clock*(.58+.16*seed.w));
                float t=age*31.+.1;
                int k=int(t);
                vec3 p=mix(path[k],path[k+1],fract(t));
                vec3 d=normalize(path[k]-path[k+1]);
                vec3 side=normalize(cross(vec3(0.,1.,0.),d));
                float phase=clock*3.4-age*7.8+3.*seed.w;
                float flare=.26+.95*age;
                p+=side*((2.4*seed.y+.7*sin(phase))*flare);
                p.y+=flare*(seed.z*2.4+sin(phase+seed.z))-.28-age*1.85;
                vec4 mv=modelViewMatrix*vec4(p,1.);
                float gold=smoothstep(.70,.94,seed.w);
                float sparkle=pow(.5+.5*sin(7.*phase+seed.y*55.),6.);
                tint=mix(vec3(.018,1.8,1.21),vec3(3.4,1.55,.28),max(gold,blessing*.70));
                opacity=(.10+.49*orbit)*smoothstep(0.,.20,age)*pow(1.-age,1.45)*(.34+.9*sparkle);
                gl_PointSize=clamp((2.1+seed.w*1.3+sparkle*4.)*(75./max(15.,-mv.z))*(.37+.45*orbit),1.,14.);
                gl_Position=projectionMatrix*mv;
            }`,
        fragmentShader:`
            varying vec3 tint;
            varying float opacity;
            void main(){
                vec2 d=gl_PointCoord*2.-1.;
                float r=dot(d,d);
                if(r>=1.)discard;
                gl_FragColor=vec4(tint,opacity*(exp(-r*6.)+.12*(1.-r)));
            }`
    });
    const sparks=new T.Points(g,m);sparks.name='金翎 · 流萤';sparks.renderOrder=9;sparks.frustumCulled=false;
    scene.add(sparks);
    return function update(seconds,blessing){
        const phase=T.MathUtils.euclideanModulo(seconds,46);
        const orbit=T.MathUtils.smoothstep(phase,15,17.5)*(1-T.MathUtils.smoothstep(phase,29,31));
        uniforms.clock.value=seconds;uniforms.orbit.value=orbit;uniforms.blessing.value=blessing;
        for(let i=0;i<history.length;i++)patrolAt(seconds-(.41-.24*orbit)-i*(.043+.019*orbit),history[i]);
    };
}

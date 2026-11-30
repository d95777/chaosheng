import * as T from 'three';
import {outlets} from './fall-channel.js';
import {randomSource} from './strata-noise.js';

const shader=`
uniform sampler2D previous,tideDepth;uniform float time,dt,history;
uniform vec3 outlets[2];
varying vec2 at;
float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float noise2(vec2 p){vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);
    return mix(mix(hash(i),hash(i+vec2(1,0)),a.x),mix(hash(i+vec2(0,1)),hash(i+1.),a.x),a.y);}
void main(){
    vec2 p=at*224.-112.;
    vec4 coast=texture2D(tideDepth,at);
    float d=coast.g*12.;
    vec2 n=coast.ba*2.-1.;n/=max(.18,length(n));
    vec2 tangent=vec2(-n.y,n.x);
    float phase=d*.72+time*1.25+.142*p.x-.101*p.y+.82*sin(.12*p.x+.07*p.y);
    float set=.63+.37*sin(.36*time-.052*p.x+.026*p.y);
    float near=1.-smoothstep(4.,11.7,d);
    float face=clamp(.5+.5*dot(n,vec2(.47,.883)),0.,1.);
    float eddy=sin(dot(p,vec2(.065,.088))+.23*time)+.58*sin(dot(p,vec2(.19,-.12))-.31*time);
    // 水沿切线绕过岬角，波峰过后流向翻转，把前一帧的泡沫带离岩脚。
    vec2 flow=mix(vec2(-.37,-.55),tangent*(dot(tangent,vec2(-.78,-.47))*1.1+.92*eddy)
             +n*(-1.48*cos(phase)+.43),near);
    float impact=0.;
    for(int i=0;i<2;i++){
        vec2 rel=p-outlets[i].xy;
        float width=outlets[i].z,dist=length(rel/vec2(width*.65,width*.47));
        float center=exp(-dist*dist*1.3);
        float burst=.74+.26*sin(2.4*time+float(i)*.7);
        impact+=center*burst*(.67+.33*noise2(p*2.7-time*.52));
        flow+=(rel/max(.42,length(rel))*.98+vec2(.26,.63))*exp(-dist*.68)*burst;
    }
    vec2 back=at-flow*(dt/224.);
    vec2 old=texture2D(previous,clamp(back,.001,.999)).rg*history;
    float broken=noise2(p*.24+vec2(time*.06,-time*.11));
    float band=pow(max(0.,sin(phase+.82*(broken-.5))),5.);
    float shallow=1.-smoothstep(4.2,10.4,d);
    float gap=smoothstep(.29,.74,broken*.63+.37*noise2(p*.095+vec2(.082*time,0.)));
    float breaking=band*shallow*(.065+.935*face*face)*(.17+.83*gap)*smoothstep(.23,.82,set*.80+.46*broken);
    float young=max(old.r*exp(-1.35*dt),1.-exp(-dt*8.*breaking));
    young=1.-(1.-young)*(1.-clamp(old.r*.30*breaking,0.,.3));
    young=1.-(1.-young)*exp(-3.2*impact*dt);
    float remnant=old.g*exp(-dt*.46)+old.r*dt*.92;
    gl_FragColor=vec4(young,clamp(remnant,0.,1.),0.,1.);
}`;
export function coastalFoam(depth){
    const opt={type:T.HalfFloatType,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:false};
    let read=new T.WebGLRenderTarget(512,512,opt),write=read.clone(),last=-1;
    const uniforms={outlets:{value:outlets.map(s=>new T.Vector3(s.x,s.z,s.width))},previous:{value:read.texture},tideDepth:{value:depth},time:{value:0},dt:{value:0},history:{value:0}};
    const material=new T.ShaderMaterial({uniforms,depthWrite:false,depthTest:false,
        vertexShader:'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:shader});
    const stage=new T.Scene(),camera=new T.Camera();stage.add(new T.Mesh(new T.PlaneGeometry(2,2),material));
    const output={value:read.texture};
    return {output,update(renderer,t){
        if(last>=0&&t>=last&&t-last<1/20)return;
        const reset=last<0||t<last||t-last>.8;
        const elapsed=reset?.1:t-last,count=Math.min(3,Math.ceil(elapsed/.095)),dt=elapsed/count;
        const prev=renderer.getRenderTarget();uniforms.dt.value=dt;
        for(let i=0;i<count;i++){
            uniforms.history.value=reset&&i===0?0:1;uniforms.time.value=t-dt*(count-1-i);
            uniforms.previous.value=read.texture;renderer.setRenderTarget(write);renderer.render(stage,camera);
            [read,write]=[write,read];
        }
        renderer.setRenderTarget(prev);output.value=read.texture;last=t;
    }};
}

// 最近两个泡孔边界的距离生成泡膜。先生成可平铺的图，再由实际水流扭曲、裁开。
export function bubbleFilm(){
    const n=256,cells=12,rand=randomSource(53079),data=new Uint8Array(n*n*2);
    const sites=Array.from({length:cells*cells},()=>[.09+.82*rand(),.09+.82*rand(),rand()]);
    const wrap=i=>(i%cells+cells)%cells;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
        const u=i/n*2*Math.PI,v=j/n*2*Math.PI;
        const x=cells*i/n+.34*Math.sin(v*3+.7*Math.cos(u*2)),z=cells*j/n+.28*Math.cos(u*3+.6*Math.sin(v));
        let first=100,second=100,seed=0;
        for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){
            const xx=Math.floor(x)+a,zz=Math.floor(z)+b,site=sites[wrap(xx)+wrap(zz)*cells];
            const d=(xx+site[0]-x)**2+(zz+site[1]-z)**2;
            if(d<first){second=first;first=d;seed=site[2];}else second=Math.min(second,d);
        }
        const edge=Math.sqrt(second)-Math.sqrt(first),k=2*(i+j*n);
        data[k]=Math.round(255*Math.exp(-edge*(7+7*seed)));
        data[k+1]=Math.round(255*Math.min(1,.31+seed*.39+.32*Math.exp(-edge*3)));
    }
    const tex=new T.DataTexture(data,n,n,T.RGFormat);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
    tex.generateMipmaps=true;tex.needsUpdate=true;return tex;
}

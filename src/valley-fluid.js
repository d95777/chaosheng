import * as T from 'three';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';

// 交错网格：每个单元 RGB 存正方向三张面的速度，A 存中心雾滴浓度。
// 40 个水平截面放在 8×5 的图集中，横纵滤波在单个切片内部，竖直方向显式插值。
const nx=128,ny=40,nz=96,dx=2.25,hz=8,W=nx*8,H=nz*5;
const grid=`
const ivec3 dim=ivec3(128,40,96);
const vec3 low=vec3(-144.,0.,-162.);
const float H=2.25,dt=.125;
const ivec3 X=ivec3(1,0,0),Y=ivec3(0,1,0),Z=ivec3(0,0,1);
ivec2 tile(ivec3 a){
    return a.xz+ivec2((a.y%8)*128,(a.y/8)*96);
}
vec4 atCell(sampler2D tex,ivec3 a){
    return texelFetch(tex,tile(clamp(a,ivec3(0),dim-1)),0);
}
vec4 volume(sampler2D tex,vec3 a){
    a=clamp(a,vec3(0.),vec3(dim)-1.);
    int y=int(a.y);
    vec2 st=a.xz+.5;
    vec2 lower=st+vec2(tile(ivec3(0,y,0)));
    vec2 upper=st+vec2(tile(ivec3(0,min(39,y+1),0)));
    return mix(textureLod(tex,lower/vec2(1024.,480.),0.),textureLod(tex,upper/vec2(1024.,480.),0.),fract(a.y));
}
`;

// 原始岩面而非平滑坡高参与固体碰撞。相邻两个格心只要有一个在山内，共享面通量就是零。
export function cutCells(height){
    const bytes=new Uint8Array(W*H*4);
    const surface=new Uint8Array(nx*nz);
    for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){
        const u=(x+.5)*dx-144+192,v=(z+.5)*dx-162+272;
        let top=0;
        for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)
            top=Math.max(top,height[Math.round(u+a*.77)+384*Math.round(v+b*.77)]);
        surface[x+nx*z]=Math.min(ny,Math.round(top/dx));
    }
    for(let y=0;y<ny;y++)for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){
        const k=x+z*nx,idx=((y>>3)*nz*W+z*W+(y%8)*nx+x)*4;
        if(y<surface[k])continue;
        bytes[idx]=x===nx-1||y>=surface[k+1]?255:0;
        bytes[idx+1]=255;
        bytes[idx+2]=z===nz-1||y>=surface[k+nx]?255:0;
        bytes[idx+3]=255;
    }
    const texture=new T.DataTexture(bytes,W,H);
    texture.minFilter=texture.magFilter=T.NearestFilter;texture.needsUpdate=true;
    return texture;
}

const head=grid+`
uniform sampler2D walls,state,aux,press;
uniform highp sampler3D tEddy;
uniform float seconds;
uniform int parity;
ivec3 cell(){
    ivec2 f=ivec2(gl_FragCoord.xy);
    return ivec3(f.x%128,f.x/128+8*(f.y/96),f.y%96);
}
vec3 velocity(ivec3 a){
    vec3 v=atCell(state,a).xyz;
    vec3 neg=vec3(atCell(state,a-X).x,a.y==0?0.:atCell(state,a-Y).y,atCell(state,a-Z).z);
    return .5*(v+neg);
}
float sqr(float a){return a*a;}
vec3 drive(vec3 p){
    float w=.54*seconds+.026*p.z;
    return vec3(2.85+2.2*sin(w),.09,-6.15+1.95*cos(.49*seconds+.032*p.x));
}
float moisture(vec3 p,vec4 weather){
    // 海雾由浪涌区、谷外湿空气和瀑布飞沫补给。出谷后蒸发。
    float left=exp(-sqr((p.x+81.)/12.)-sqr((p.z-12.)/8.))+
               .76*exp(-sqr((p.x+56.)/8.5)-sqr((p.z-5.)/9.));
    float right=exp(-sqr((p.x-48.)/9.5)-sqr((p.z+4.)/9.))+
                .72*exp(-sqr((p.x-65.)/7.)-sqr((p.z+12.)/8.));
    float lee=exp(-sqr((p.x+113.)/23.)-sqr((p.z+53.)/38.));
    float bank=exp(-sqr((p.x-69.)/30.)-sqr((p.z+82.)/21.));
    float falls=exp(-sqr((p.x-39.)/5.5)-sqr((p.z+9.)/6.2)-sqr((p.y-4.)/4.));
    float surge=smoothstep(.30,.72,.55*weather.r+.34*weather.g+.11*weather.b);
    float cold=exp(-sqr((p.y-6.-8.*weather.b)/6.8));
    float spray=.25+.75*smoothstep(.18,.78,weather.g+.37*sin(1.38*seconds+.19*p.x+.11*p.z));
    return (.28+1.78*surge)*((left+.73*right)*cold*spray+.26*(lee+bank)*exp(-sqr((p.y-21.)/10.)))+.16*falls;
}
`;
const init=`
    ivec3 a=cell();
    vec3 p=low+H*(vec3(a)+.5);
    gl_FragColor=vec4(drive(p)*atCell(walls,a).xyz,0.);
`;
const zero='gl_FragColor=vec4(0.);';
const curl=`
    ivec3 a=cell();
    vec3 x=atCell(state,a+X).xyz-atCell(state,a-X).xyz;
    vec3 y=atCell(state,a+Y).xyz-atCell(state,a-Y).xyz;
    vec3 z=atCell(state,a+Z).xyz-atCell(state,a-Z).xyz;
    vec3 omega=vec3(y.z-z.y,z.x-x.z,x.y-y.x)/(2.*H);
    gl_FragColor=vec4(omega,length(omega))*atCell(walls,a).a;
`;
const predict=`
    ivec3 a=cell();vec4 mask=atCell(walls,a);
    if(mask.a<.5){gl_FragColor=vec4(0.);return;}
    vec3 p=low+H*(vec3(a)+.5);
    vec3 u=velocity(a);
    vec3 dep=vec3(a)-u*(dt/H);
    vec4 v=volume(state,dep);
    // 各正面取各自的迎风点，密度位于单元中心。
    v.r=volume(state,vec3(a)-.5*(u+velocity(a+X))*(dt/H)).r;
    v.g=volume(state,vec3(a)-.5*(u+velocity(a+Y))*(dt/H)).g;
    v.b=volume(state,vec3(a)-.5*(u+velocity(a+Z))*(dt/H)).b;
    vec3 grad=vec3(atCell(aux,a+X).a-atCell(aux,a-X).a,
                   atCell(aux,a+Y).a-atCell(aux,a-Y).a,atCell(aux,a+Z).a-atCell(aux,a-Z).a);
    vec3 vortex=cross(grad/max(.02,length(grad)),atCell(aux,a).xyz);
    vec3 edge=min(vec3(a),vec3(dim-1-a));
    float inflow=1.-smoothstep(0.,6.,min(edge.x,edge.z));
    vec4 gust=textureLod(tEddy,p*.0058-seconds*vec3(.015,.004,-.020),0.);
    vec3 f=(drive(p)-v.xyz)*(.155+inflow*4.)+H*.47*vortex+(gust.gba-.5)*vec3(3.4,6.2,3.4);
    // 湿空气受热上浮，高处回落，海面以下和岩石法向封闭。
    f.y+=8.6*v.a+1.4*moisture(p,gust)-.22*v.y-2.8*smoothstep(41.,72.,p.y);
    vec3 next=v.xyz+dt*f;
    next*=min(1.,13.25/max(.01,length(next)));
    gl_FragColor=vec4(mask.xyz*next,v.a);
`;
// 压力使用格距缩放后的单位，散度为六个有向面通量之和。外海定压，固壁使用零法向梯度。
const div=`
    ivec3 a=cell();vec4 m=atCell(walls,a);
    if(m.w<.5){gl_FragColor=vec4(0.);return;}
    vec3 u=atCell(aux,a).rgb;
    vec3 neg=vec3(atCell(aux,a-X).x,a.y==0?0.:atCell(aux,a-Y).y,atCell(aux,a-Z).z);
    float d=dot(u-neg,vec3(1.));
    float count=dot(m.rgb,vec3(1.))+atCell(walls,a-X).r+atCell(walls,a-Z).b+(a.y==0?0.:atCell(walls,a-Y).g);
    bool openFace=a.x==0||a.x==127||a.z==0||a.z==95||a.y==39;
    gl_FragColor=vec4(openFace?0.:atCell(press,a).r*.96,d,openFace?0.:1./max(1.,count),1.);
`;
// 红黑两组交替进行超松弛，最后用阻尼雅可比压掉奇偶格残差。
const relax=`
    ivec3 a=cell();vec4 old=atCell(press,a);
    if(old.b==0.||(parity<2&&((a.x+a.y+a.z)&1)!=parity)){gl_FragColor=old;return;}
    float sum=atCell(press,a-X).r+atCell(press,a+X).r+atCell(press,a+Z).r+atCell(press,a-Z).r+
        atCell(press,a+Y).r+(a.y==0?0.:atCell(press,a-Y).r);
    gl_FragColor=vec4(mix(old.r,(sum-old.g)*old.b,parity==2?.67:1.57),old.gba);
`;
const project=`
    ivec3 a=cell();vec4 m=atCell(walls,a);
    if(m.a<.5){gl_FragColor=vec4(0.);return;}
    vec4 v=atCell(aux,a);
    vec3 p=low+H*(vec3(a)+.5);
    vec3 dp=vec3(atCell(press,a+X).r,atCell(press,a+Y).r,atCell(press,a+Z).r)-atCell(press,a).r;
    vec3 corrected=(v.xyz-dp)*m.xyz;
    // 麦科马克反向误差修正。迎风邻域限幅，防止空中产生负浓度或过亮的边线。
    vec3 u=velocity(a);
    float before=atCell(state,a).a,reverse=volume(aux,vec3(a)+u*(dt/H)).a;
    vec3 upstream=vec3(a)-u*(dt/H);
    ivec3 b=ivec3(floor(upstream));
    float lo=1.,hi=0.;
    for(int j=0;j<8;j++){
        float s=atCell(state,b+ivec3(j%2,(j/2)%2,j/4)).a;
        lo=min(lo,s);hi=max(hi,s);
    }
    float density=clamp(v.a+.43*(before-reverse),lo,hi);
    vec4 weather=textureLod(tEddy,p*.0068-seconds*vec3(.012,.005,-.018),0.);
    float source=moisture(p,weather);
    float evaporation=.049+.48*smoothstep(34.,65.,p.y)+.17*(1.-smoothstep(.17,.58,weather.a));
    density=mix(density,1.,1.-exp(-dt*source))*exp(-dt*evaporation);
    gl_FragColor=vec4(corrected,density);
`;

// 同一时刻的物理状态独立于出图帧率，两个相邻解用于渲染插值。
export function seaBreeze(terrain,eddy){
    const mask=cutCells(terrain);
    const alloc=()=>new T.WebGLRenderTarget(W,H,{type:T.HalfFloatType,format:T.RGBAFormat,
        minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:false,stencilBuffer:false,generateMipmaps:false});
    let state=alloc(),old=alloc(),pressure=alloc(),spare=alloc();
    const omega=alloc(),predictor=alloc(),quad=new FullScreenQuad(null);
    const uniforms={walls:{value:mask},state:{value:null},aux:{value:null},press:{value:null},seconds:{value:0},parity:{value:0},tEddy:{value:eddy}};
    const pass=code=>new T.ShaderMaterial({uniforms,depthWrite:false,depthTest:false,blending:T.NoBlending,
        vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader:head+'\nvoid main(){\n'+code+'\n}'});
    const seed=pass(init),clear=pass(zero),curlPass=pass(curl),predictPass=pass(predict),
        divPass=pass(div),pressurePass=pass(relax),correctPass=pass(project);
    let tick=null;
    function run(renderer,material,target,aux=null){
        uniforms.state.value=state===target?null:state.texture;
        uniforms.aux.value=aux?.texture??null;
        uniforms.press.value=pressure===target?null:pressure.texture;
        material.uniformsNeedUpdate=true;
        quad.material=material;
        renderer.setRenderTarget(target);quad.render(renderer);
    }
    function swap(){const t=pressure;pressure=spare;spare=t;}
    function solve(renderer){
        uniforms.seconds.value=tick/hz;
        run(renderer,curlPass,omega);
        run(renderer,predictPass,predictor,omega);
        run(renderer,divPass,spare,predictor);swap();
        for(let it=0;it<28;it++){uniforms.parity.value=it<26?it%2:2;run(renderer,pressurePass,spare);swap();}
        run(renderer,correctPass,old,predictor);
        const t=state;state=old;old=t;
    }
    function advance(renderer,t,u){
        const target=Math.floor(t*hz)+1;
        const saved=renderer.getRenderTarget(),auto=renderer.autoClear;
        renderer.autoClear=false;
        try{
            if(tick===null||target<tick||target-tick>hz*35){
                tick=Math.min(target-1,Math.max(-64,target-80));
                uniforms.seconds.value=tick/hz;
                run(renderer,seed,state);run(renderer,clear,pressure);
            }
            while(tick<target){tick++;solve(renderer);}
            u.air0.value=old.texture;u.air1.value=state.texture;u.mixAir.value=t*hz-Math.floor(t*hz);
        }finally{renderer.setRenderTarget(saved);renderer.autoClear=auto;}
    }
    // 仅在录制调试入口显式调用。平常不在 GPU 和主机间同步风场。
    function audit(renderer){
        const bytes=new Uint16Array(W*H*4);
        renderer.readRenderTargetPixels(state,0,0,W,H,bytes);
        const read=T.DataUtils.fromHalfFloat,index=(x,y,z)=>4*((y>>3)*nz*W+z*W+(y%8)*nx+x);
        const walls=mask.image.data;
        let leaks=0,bad=0,maxSpeed=0,airborne=0,high=0,solid=0,after=0,pre=0,active=0;
        let left=0,right=0,up=0,reverse=0,spin=0,windward=0;
        const minX=3,maxX=nx-3,minZ=3,maxZ=nz-3;
        for(let y=0;y<ny;y++)for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){
            const k=index(x,y,z);
            for(let a=0;a<4;a++){
                if(!Number.isFinite(read(bytes[k+a])))bad++;
                if(!walls[k+a]&&read(bytes[k+a])!==0)leaks++;
            }
            if(!walls[k+3]){solid++;continue;}
            if(x<minX||x>=maxX||z<minZ||z>=maxZ||y>=ny-2)continue;
            const u=read(bytes[k]),v=read(bytes[k+1]),w=read(bytes[k+2]),rho=read(bytes[k+3]);
            maxSpeed=Math.max(maxSpeed,Math.hypot(u,v,w));
            if(rho>.10){airborne++;if(y>=9)high++;}
            const d=u+v+w-read(bytes[k-4])-(y?read(bytes[index(x,y-1,z)+1]):0)-read(bytes[k-W*4+2]);
            after+=d*d;active++;
            // 海风指向正 X、负 Z，统计紧邻迎风岩壁的切向分流及含雾区回流。
            if((!walls[k]||!walls[k-W*4+2])&&y>0){
                windward++;
                const split=.76*u+.65*w;
                if(split>1)right++;
                if(split< -1)left++;
                if(v>1)up++;
            }
            if(rho>.06&&u*.65-w*.76<-.25)reverse++;
            if(rho>.06){
                const rot=(read(bytes[k+4+2])-read(bytes[k-4+2])-read(bytes[k+4*W])+read(bytes[k-4*W]))/(2*dx);
                if(Math.abs(rot)>.32)spin++;
            }
        }
        renderer.readRenderTargetPixels(pressure,0,0,W,H,bytes);
        for(let y=0;y<ny-2;y++)for(let z=minZ;z<maxZ;z++)for(let x=minX;x<maxX;x++){
            const k=index(x,y,z);pre+=read(bytes[k+1])**2;
        }
        return {tick,solid,leaks,bad,windward,left,right,up,reverse,spin,airborne,high,
            maxSpeed:+maxSpeed.toFixed(2),divBefore:Math.sqrt(pre/active)/dx,divAfter:Math.sqrt(after/active)/dx};
    }
    return {advance,audit,dispose(){
        for(const item of [mask,old,state,pressure,spare,omega,predictor,seed,clear,curlPass,predictPass,divPass,pressurePass,correctPass])item.dispose();
    }};
}

export const flowSampling=grid;

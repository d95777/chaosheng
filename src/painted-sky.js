import * as T from 'three';
import {randomSource,noise as lattice} from './strata-noise.js';

export const sunVector=new T.Vector3(.57,.50,-.86).normalize();
// 云隙定义在垂直于太阳光线的截面，地面和雾层采样同一个开口。
export const cloudOpeningGLSL=`
float cloudOpening(vec3 world,vec3 sunDir,float time){
    vec2 across=normalize(vec2(-sunDir.z,sunDir.x));
    vec3 up=normalize(cross(vec3(across.x,0.,across.y),sunDir));
    vec2 q=vec2(dot(world.xz,across),dot(world,up));
    float edge=q.x+.38*q.y-30.+4.*sin(q.y*.074+time*.012);
    return 1.-smoothstep(14.,43.,abs(edge));
}
`;
export const skySampling=`
uniform sampler2D panorama;
vec3 skyRadiance(vec3 direction){
    vec3 d=normalize(direction);
    return texture2D(panorama,vec2(.5+atan(d.z,d.x)/6.2831853,
        clamp((asin(clamp(d.y,-1.,1.))+.2)/1.771,.001,.999))).rgb;
}`;

// 将远云的光照积分到环绕整座城的经纬纹理，海面与天空共用同一张结果。
export function bakeSky(renderer){
    const rand=randomSource(7935),n=64;
    const data=new Uint8Array(n*n*n*4);
    // 周期沃利噪声为积云提供团块边界，独立的晶格噪声刻蚀小尺度云缘。
    const cells=8, features=Float32Array.from({length:cells**3*3},rand);
    for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
        const px=x/8,py=y/8,pz=z/8,a=Math.floor(px),b=Math.floor(py),c=Math.floor(pz);
        let distance=3;
        for(let k=c-1;k<=c+1;k++)for(let j=b-1;j<=b+1;j++)for(let i=a-1;i<=a+1;i++){
            const f=((i&7)+8*(j&7)+64*(k&7))*3;
            distance=Math.min(distance,(px-i-features[f])**2+(py-j-features[f+1])**2+(pz-k-features[f+2])**2);
        }
        data.set([rand()*255,255*(1-Math.min(1,Math.sqrt(distance))),255*lattice(px,py,pz,8),255],4*(x+y*n+z*n*n));
    }
    const noise=new T.Data3DTexture(data,n,n,n);
    noise.format=T.RGBAFormat;noise.wrapS=noise.wrapT=noise.wrapR=T.RepeatWrapping;
    noise.minFilter=noise.magFilter=T.LinearFilter;noise.needsUpdate=true;
    const mat=new T.RawShaderMaterial({glslVersion:T.GLSL3,depthTest:false,depthWrite:false,
        uniforms:{field:{value:noise},sun:{value:sunVector}},
        vertexShader:`in vec3 position;in vec2 uv;out vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}`,
        fragmentShader:`precision highp float;precision highp sampler3D;
        uniform sampler3D field;uniform vec3 sun;in vec2 at;out vec4 result;
        float n(vec3 p){return texture(field,p/64.).r;}
        float turbulence(vec3 p){
            return n(p)*.50+n(p*2.03+9.)*.27+n(p*4.09-7.)*.14+n(p*8.23+2.)*.065+n(p*16.7)*.025;
        }
        float cloud(vec3 p){
            vec3 q=p*vec3(.69,.99,.77)+vec3(13.,9.,-3.);
            float cover=turbulence(vec3(q.x*.69,6.,q.z*.55));
            vec3 drift=vec3(n(q*.69),n(q*.64+23.),n(q*.52-19.))-.5;
            float cells=texture(field,(q+drift)*.165).g*.64
                       +texture(field,(q+drift)*.42).g*.25+texture(field,q*.96).g*.11;
            float top=2.35+smoothstep(.39,.66,cover)*1.76+1.32*cells;
            float cap=smoothstep(-.04,.38,top-p.y)*smoothstep(1.8,2.36,p.y);
            float mass=cover-.55+(cells-.42)*.65+.17*(turbulence(q*3.6)-.48);
            return smoothstep(-.026,.114,mass)*cap;
        }
        // 以千米为单位，在球形大气内积分观察方向的散射和太阳方向的消光。
        vec3 daylight(vec3 d){
            const float earth=6360., roof=6450.;
            const vec3 rayleigh=vec3(.0058,.0135,.0331);
            const vec3 mie=vec3(.0028);
            d.y=max(.002,d.y);d=normalize(d);
            vec3 eye=vec3(0.,earth+.18,0.);
            float b=dot(eye,d);
            float distanceToSpace=(roof*roof-dot(eye,eye))/(sqrt(b*b+roof*roof-dot(eye,eye))+b);
            float mu=dot(d,sun),g=.72;
            float phaseR=.05968*(1.+mu*mu);
            float phaseM=.07958*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5);
            vec2 optical=vec2(0.);vec3 sum=vec3(0.);
            for(int i=0;i<12;i++){
                float u=float(i)/12.,v=(float(i)+1.)/12.;
                float stepLength=(v*v-u*u)*distanceToSpace;
                vec3 at=eye+d*(u*u*distanceToSpace+.5*stepLength);
                float height=max(0.,length(at)-earth);
                vec2 rho=exp(-height/vec2(8.,1.25));
                float cosine=max(.015,dot(normalize(at),sun));
                vec2 toSun=rho*vec2(8.,1.25)/cosine;
                vec2 path=optical+rho*stepLength*.5+toSun;
                vec3 transmission=exp(-rayleigh*path.x-mie*path.y*1.1);
                sum+=transmission*(rayleigh*phaseR*rho.x+mie*phaseM*rho.y)*stepLength;
                optical+=rho*stepLength;
            }
            return sum*vec3(7.9,11.5,15.2)+vec3(.014,.023,.036);
        }
        void main(){
            float a=(at.x-.5)*6.2831853, elev=at.y*1.771-.2;
            vec3 d=vec3(cos(a)*cos(elev),sin(elev),sin(a)*cos(elev));
            float h=max(0.,d.y),mu=max(0.,dot(d,sun));
            vec3 c=daylight(d)*mix(vec3(.96,.99,1.04),vec3(.73,.97,1.20),smoothstep(.025,.38,h));
            float toward=smoothstep(-.48,.90,dot(d.xz,normalize(sun.xz)));
            float dusk=exp(-3.7*h)*(.24+.76*toward);
            c=c*mix(vec3(.86,.95,1.08),vec3(1.34,.97,.70),dusk)+vec3(.32,.12,.041)*dusk;
            vec3 horizon=c;
            // 雨后薄云中的日冕与日轮一起参与远云消光，海面也采样同一天空。
            c+=vec3(1.65,.91,.32)*exp(-240.*(1.-mu));
            c+=vec3(24.,17.,8.5)*smoothstep(.99995,.999989,mu);
            float rate=max(.085,h+.045);
            vec3 high=d*(9./rate);
            float plume=turbulence(high*vec3(.19,.33,.56)+15.);
            c=mix(c,mix(vec3(.73,.82,.94),vec3(1.55,1.47,1.34),pow(mu,4.)),
                smoothstep(.57,.78,plume)*.18*smoothstep(-.01,.15,h));
            vec3 light=vec3(0.);float trans=1.;
            float stride=3.55/(rate*42.);
            for(int i=0;i<42;i++){
                float dist=1.75/rate+(float(i)+.5)*stride;
                vec3 p=d*dist;p.y=dist*rate;
                // 海风吹开的云隙仅影响远云，视线穿过缺口时能看到清透的蓝天。
                float torn=.054*(turbulence(p*.18+3.)-.5);
                float gap=max(dot(d,sun),dot(d,normalize(vec3(-.37,.39,-.89))))+torn;
                float density=cloud(p)*mix(1.,.025,smoothstep(.84,.976,gap));
                if(density>.001){
                    float shade=cloud(p+sun*.24)*.54+cloud(p+sun*.69)*.82+cloud(p+sun*1.4)*.88+cloud(p+sun*2.9)*.65;
                    float direct=exp(-shade*2.3);
                    vec3 ambient=mix(vec3(.24,.33,.47),vec3(.52,.62,.75),smoothstep(1.9,4.6,p.y));
                    vec3 scattering=ambient+vec3(2.02,1.69,1.28)*direct*(.68+.85*pow(mu,7.));
                    float absorb=1.-exp(-density*stride*1.45);
                    light+=trans*absorb*scattering;trans*=1.-absorb;
                    if(trans<.015)break;
                }
            }
            float lowSun=exp(-2.4*h)*(.50+.50*toward);
            light*=mix(vec3(.94,.98,1.035),vec3(1.25,1.0,.81),lowSun);
            c=mix(c,light+trans*c,smoothstep(.005,.13,h));
            float haze=(1.-smoothstep(-.015,.14,h))*.31;
            c=mix(c,horizon,haze);
            result=vec4(c,mix(1.,trans,smoothstep(.005,.13,h)));
        }`});
    const output=new T.WebGLRenderTarget(2048,640,{type:T.HalfFloatType,depthBuffer:false,magFilter:T.LinearFilter,minFilter:T.LinearFilter});
    output.texture.wrapS=T.RepeatWrapping;
    const scene=new T.Scene(),quad=new T.Mesh(new T.PlaneGeometry(2,2),mat);
    scene.add(quad);
    const previous=renderer.getRenderTarget();renderer.setRenderTarget(output);
    renderer.render(scene,new T.Camera());renderer.setRenderTarget(previous);
    quad.geometry.dispose();mat.dispose();noise.dispose();
    return output.texture;
}

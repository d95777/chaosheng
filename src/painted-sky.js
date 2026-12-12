import * as T from 'three';
import {randomSource,noise as lattice} from './strata-noise.js';

export const sunVector=new T.Vector3(.86,.76,.52).normalize();
export const skySampling=`
uniform sampler2D panorama;
vec3 skyRadiance(vec3 direction){
    vec3 d=normalize(direction);
    return texture2D(panorama,vec2(.5+atan(d.z,d.x)/6.2831853,
        clamp((asin(clamp(d.y,-1.,1.))+.2)/1.771,.001,.999))).rgb;
}`;

// 三时辰天光配置：针对 Three.js AgX 电影级色调映射调校高动态光比（强化主光与阴影雕塑立体感）
export const skyPresets={
    day:{
        id:'day',label:'雨霁初晴',
        sun:new T.Vector3(.86,.76,.52).normalize(),
        duskBoost:0,nightMix:0,
        sunColor:'#ffe3b6',sunIntensity:5.9,
        hemiSky:'#bdd8f4',hemiGround:'#8f7c60',hemiIntensity:.3784,
        seaFillColor:'#b2d0e6',seaFillIntensity:.22,
        fogColor:'#95b3c4',envIntensity:.5208,exposure:1.05,
        mistAmbient:[.092,.195,.305],mistSun:[1.62,.99,.44],
        cloudAmbLow:[.15,.21,.31],cloudAmbHigh:[.46,.55,.67],cloudSun:[2.05,1.58,1.08],
        bloomStrength:.13,bloomThreshold:1.52,emissiveScale:1.0,
        rangeTint:'#f2f5f4',rangeMist:'#99b7c6',rangeRim:'#ffdfb4'
    },
    dusk:{
        id:'dusk',label:'暮色流金',
        sun:new T.Vector3(-.91,.36,.37).normalize(),
        duskBoost:1,nightMix:0,
        sunColor:'#ff9e4f',sunIntensity:7.2,
        hemiSky:'#b5cfef',hemiGround:'#6b4d3c',hemiIntensity:.4816,
        seaFillColor:'#9bc4db',seaFillIntensity:.31,
        fogColor:'#b08876',envIntensity:.4368,exposure:1.03,
        mistAmbient:[.15,.12,.18],mistSun:[1.95,.88,.36],
        cloudAmbLow:[.19,.13,.20],cloudAmbHigh:[.62,.39,.34],cloudSun:[2.35,1.12,.54],
        bloomStrength:.17,bloomThreshold:1.28,emissiveScale:2.3,
        rangeTint:'#c99584',rangeMist:'#b68b7a',rangeRim:'#ffaa64'
    },
    night:{
        id:'night',label:'月映沧溟',
        sun:new T.Vector3(-.73,.67,.27).normalize(),
        duskBoost:0,nightMix:1,
        sunColor:'#8ac9ff',sunIntensity:1.54,
        hemiSky:'#53769e',hemiGround:'#141f2b',hemiIntensity:.432,
        seaFillColor:'#6399c5',seaFillIntensity:.32,
        fogColor:'#152637',envIntensity:.391,exposure:1.00,
        mistAmbient:[.028,.062,.108],mistSun:[.38,.58,.86],
        cloudAmbLow:[.05,.082,.14],cloudAmbHigh:[.14,.20,.30],cloudSun:[.60,.82,1.10],
        bloomStrength:.25,bloomThreshold:1.00,emissiveScale:4.2,
        rangeTint:'#273b52',rangeMist:'#152738',rangeRim:'#72a0d8'
    }
};

let cachedSkyNoise=null;
function skyNoise3D(){
    if(cachedSkyNoise)return cachedSkyNoise;
    const rand=randomSource(7935),n=64,cells=8;
    const data=new Uint8Array(n*n*n*4);
    const features=Float32Array.from({length:cells**3*3},rand);
    // 消除每体素临时数组分配，加快首屏构建并供时辰切换即时复用
    for(let z=0;z<n;z++){
        const pz=z*.125,c=z>>3,zOff=z*n*n;
        for(let y=0;y<n;y++){
            const py=y*.125,b=y>>3,yzOff=zOff+y*n;
            for(let x=0;x<n;x++){
                const px=x*.125,a=x>>3;
                let dist2=3;
                for(let k=c-1;k<=c+1;k++){
                    const fk=64*(k&7);
                    for(let j=b-1;j<=b+1;j++){
                        const fjk=fk+8*(j&7);
                        for(let i=a-1;i<=a+1;i++){
                            const f=(fjk+(i&7))*3;
                            const dx=px-i-features[f],dy=py-j-features[f+1],dz=pz-k-features[f+2];
                            const d2=dx*dx+dy*dy+dz*dz;
                            if(d2<dist2)dist2=d2;
                        }
                    }
                }
                const o=(yzOff+x)<<2;
                data[o]=(rand()*255)|0;
                data[o+1]=(255*(1-(dist2>=1?1:Math.sqrt(dist2))))|0;
                data[o+2]=(255*lattice(px,py,pz,8))|0;
                data[o+3]=255;
            }
        }
    }
    const noise=new T.Data3DTexture(data,n,n,n);
    noise.format=T.RGBAFormat;noise.wrapS=noise.wrapT=noise.wrapR=T.RepeatWrapping;
    noise.minFilter=noise.magFilter=T.LinearFilter;noise.needsUpdate=true;
    cachedSkyNoise=noise;
    return noise;
}

// 将远云的光照积分到环绕整座城的经纬纹理，海面与天空共用同一张结果。
export function bakeSky(renderer,preset=skyPresets.day,reuseTarget=null){
    const noise=skyNoise3D();
    const mat=new T.RawShaderMaterial({glslVersion:T.GLSL3,depthTest:false,depthWrite:false,
        uniforms:{field:{value:noise},sun:{value:preset.sun.clone()},duskBoost:{value:preset.duskBoost},nightMix:{value:preset.nightMix}},
        vertexShader:`in vec3 position;in vec2 uv;out vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}`,
        fragmentShader:`precision highp float;precision highp sampler3D;
        uniform sampler3D field;uniform vec3 sun;uniform float duskBoost,nightMix;in vec2 at;out vec4 result;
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
        float starHash(vec3 p){p=fract(p*vec3(.1031,.11369,.13787));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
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
            if(duskBoost>.01){
                float warmBand=exp(-2.8*h)*(.32+.68*toward);
                c=mix(c,c*vec3(1.18,.78,.62)+vec3(.82,.26,.08)*warmBand,duskBoost*.85);
            }
            if(nightMix>.01){
                vec3 nightSky=mix(vec3(.024,.048,.088),vec3(.005,.012,.030),pow(h,.52));
                nightSky+=vec3(.09,.15,.25)*exp(-14.*(1.-mu));
                // 柔和圆形星点（按格内球心距离柔化，彻底消除方形像素块感）
                vec3 sc=d*210.;
                vec3 cell=floor(sc),local=fract(sc)-.5;
                float s=starHash(cell);
                float jittered=length(local-(vec3(starHash(cell+1.7),starHash(cell+5.3),starHash(cell+9.1))-.5)*.45);
                float star=smoothstep(.992,.9995,s)*smoothstep(.26,.04,jittered)*smoothstep(.05,.26,h);
                vec3 starHue=mix(vec3(.76,.86,1.0),vec3(1.0,.92,.78),starHash(cell+13.7));
                nightSky+=starHue*star*(1.4+1.6*starHash(cell+21.3));
                c=mix(c,nightSky,nightMix);
            }
            vec3 horizon=c;
            // 雨后薄云中的日冕/月华与日轮一起参与远云消光，海面也采样同一天空。
            vec3 coronaCol=mix(mix(vec3(1.65,.91,.32),vec3(2.35,.85,.25),duskBoost),vec3(.36,.52,.78),nightMix);
            vec3 discCol=mix(mix(vec3(24.,17.,8.5),vec3(26.,12.,4.5),duskBoost),vec3(7.5,8.6,10.5),nightMix);
            c+=coronaCol*exp(-240.*(1.-mu));
            c+=discCol*smoothstep(mix(.99995,.99982,nightMix),mix(.999989,.99992,nightMix),mu);
            float rate=max(.085,h+.045);
            vec3 high=d*(9./rate);
            float plume=turbulence(high*vec3(.19,.33,.56)+15.);
            vec3 cirrusCol=mix(mix(vec3(.73,.82,.94),vec3(1.55,1.47,1.34),pow(mu,4.)),vec3(.18,.26,.38),nightMix);
            c=mix(c,cirrusCol,smoothstep(.57,.78,plume)*.18*smoothstep(-.01,.15,h));
            vec3 light=vec3(0.);float trans=1.;
            float stride=3.55/(rate*42.);
            for(int i=0;i<42;i++){
                float dist=1.75/rate+(float(i)+.5)*stride;
                vec3 p=d*dist;p.y=dist*rate;
                // 海风吹开的云隙仅影响远云，视线穿过缺口时能看到清透的蓝天或星月。
                float torn=.054*(turbulence(p*.18+3.)-.5);
                float gap=max(dot(d,sun),dot(d,normalize(vec3(-.37,.39,-.89))))+torn;
                float density=cloud(p)*mix(1.,.025,smoothstep(.84,.976,gap));
                if(density>.001){
                    float shade=cloud(p+sun*.24)*.54+cloud(p+sun*.69)*.82+cloud(p+sun*1.4)*.88+cloud(p+sun*2.9)*.65;
                    float direct=exp(-shade*2.3);
                    vec3 ambDay=mix(vec3(.24,.33,.47),vec3(.52,.62,.75),smoothstep(1.9,4.6,p.y));
                    vec3 ambDusk=mix(vec3(.24,.18,.28),vec3(.65,.42,.36),smoothstep(1.9,4.6,p.y));
                    vec3 ambNight=mix(vec3(.028,.046,.082),vec3(.075,.11,.18),smoothstep(1.9,4.6,p.y));
                    vec3 ambient=mix(mix(ambDay,ambDusk,duskBoost),ambNight,nightMix);
                    vec3 sunScat=mix(mix(vec3(2.02,1.69,1.28),vec3(2.55,1.18,.56),duskBoost),vec3(.34,.48,.70),nightMix);
                    vec3 scattering=ambient+sunScat*direct*(.68+.85*pow(mu,7.));
                    float absorb=1.-exp(-density*stride*1.45);
                    light+=trans*absorb*scattering;trans*=1.-absorb;
                    if(trans<.015)break;
                }
            }
            float lowSun=exp(-2.4*h)*(.50+.50*toward);
            vec3 cloudTint=mix(mix(vec3(.94,.98,1.035),vec3(1.25,1.0,.81),lowSun),vec3(1.0),nightMix);
            light*=cloudTint;
            c=mix(c,light+trans*c,smoothstep(.005,.13,h));
            float haze=(1.-smoothstep(-.015,.14,h))*.31;
            c=mix(c,horizon,haze);
            vec3 silk=mix(vec3(.62,1.,1.28),vec3(1.36,.85,.64),duskBoost);
            c*=mix(vec3(1.),silk,(1.-nightMix)*(.48+.52*trans)*(.35+.65*smoothstep(.01,.20,h)));
            c+=vec3(.45,.155,.018)*duskBoost*exp(-10.*abs(h-.045))*trans;
            c*=mix(vec3(1.),vec3(.40,.56,.77),nightMix*.93);
            result=vec4(c,mix(1.,trans,smoothstep(.005,.13,h)));
        }`});
    const output=reuseTarget??new T.WebGLRenderTarget(2048,640,{type:T.HalfFloatType,depthBuffer:false,magFilter:T.LinearFilter,minFilter:T.LinearFilter});
    output.texture.wrapS=T.RepeatWrapping;
    const scene=new T.Scene(),quad=new T.Mesh(new T.PlaneGeometry(2,2),mat);
    scene.add(quad);
    const previous=renderer.getRenderTarget();renderer.setRenderTarget(output);
    renderer.render(scene,new T.Camera());renderer.setRenderTarget(previous);
    quad.geometry.dispose();mat.dispose();
    return reuseTarget?output.texture:Object.assign(output.texture,{_rt:output});
}

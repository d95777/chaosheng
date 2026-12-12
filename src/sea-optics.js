import {cloudOpeningGLSL} from './cloud-window.js';
import {tidalField} from './bay-swell.js';
import {skySampling} from './painted-sky.js';

export const sharedSea=tidalField+`
uniform sampler2D longSea;
uniform float longRange;
vec2 rotateSea(vec2 p){return vec2(.60*p.x-.80*p.y,.80*p.x+.60*p.y);}
float level(vec2 p){
    float h=texture2D(longSea,p/113.).r-.5;
    h+=.42*(texture2D(longSea,(rotateSea(p)+vec2(21.,-17.))/113.).r-.5);
    return 2.*longRange*h;
}`;
export const waterVertex=sharedSea+`
uniform mat4 textureMatrix;
uniform sampler2D impactMap;uniform float impactActive;
varying vec3 wp,rolling;varying vec4 screenClip,vUv;
void main(){
    vec3 local=position;
    wp=(modelMatrix*vec4(local,1.)).xyz;
    vec4 coast=coastAt(wp.xz);rolling=swellAt(wp.xz,coast);
    local.z+=rolling.x+level(wp.xz)*mix(.40,1.,coast.g);
    vec2 bay=(wp.xz-vec2(25.,-90.))/vec2(210.,287.);
    if(impactActive>.5&&all(greaterThan(bay,vec2(0.)))&&all(lessThan(bay,vec2(1.))))
        local.z+=2.*(texture2D(impactMap,bay).a-.5);
    wp=(modelMatrix*vec4(local,1.)).xyz;
    vUv=textureMatrix*vec4(local,1.);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(local,1.);screenClip=gl_Position;
}`;
export const waterFragment=cloudOpeningGLSL+skySampling+sharedSea+`
uniform sampler2D shortSea,tDiffuse,impactMap,submergedMap,foamHistory,foamFilm;
uniform float impactActive,submergedActive,seaDaylight,seaRain;uniform vec3 sunDirection;
varying vec3 wp,rolling;varying vec4 screenClip,vUv;
float hash(vec2 p){vec3 v=fract(vec3(p.xyx)*.1031);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
float noise2(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void main(){
    vec2 p=wp.xz;vec4 coast=coastAt(p);
    vec4 large=texture2D(longSea,p/113.),crossing=texture2D(longSea,(rotateSea(p)+vec2(21.,-17.))/113.);
    vec2 warp=3.5*vec2(crossing.r-.5,large.r-.5);
    vec2 wind=vec2(-.47,-.883),crosswind=vec2(.883,-.47);
    vec2 breeze=vec2(dot(p,wind)-time*2.55,dot(p,crosswind));
    float gust=noise2(breeze*vec2(.034,.13)+.46*noise2(p*.033));
    float windPatch=smoothstep(.30,.70,.73*gust+.27*noise2(breeze*.051));
    vec4 fine=texture2D(shortSea,(p+warp+wind*.28*time)/13.7);
    vec4 fine2=texture2D(shortSea,(rotateSea(p)*1.91-warp+vec2(8.3,5.2))/13.7);
    vec2 slope=large.gb-.5+.42*vec2(dot(crossing.gb-.5,vec2(.6,.8)),dot(crossing.gb-.5,vec2(-.8,.6)));
    float shelter=mix(.4,1.,coast.g);
    float dist=distance(wp,cameraPosition);
    float chopGain=(.13+1.18*windPatch)*mix(1.,.17,smoothstep(75.,370.,dist));
    // 一个像素覆盖许多细浪时，把未解析的斜率转为镜面粗糙度。
    vec2 footprint=fwidth(p);
    float fineWeight=1./(1.+1.8*dot(footprint,footprint));
    vec2 shortSlope=1.18*(fine.gb-.5)+.55*vec2(dot(fine2.gb-.5,vec2(.6,.8)),dot(fine2.gb-.5,vec2(-.8,.6)));
    slope=rolling.yz+shelter*(slope+chopGain*fineWeight*shortSlope);
    // 细雨模式：近海面泛起动态水滴环纹，微扰法线产生烟雨波光
    if(seaRain>.01&&dist<155.){
        float rFade=(1.-smoothstep(45.,155.,dist))*seaRain;
        vec2 rp=p*1.15;
        vec2 rc=floor(rp),rf=fract(rp)-.5;
        float rSeed=hash(rc);
        float rPhase=fract(time*1.35+rSeed);
        float rd=length(rf);
        float rWave=exp(-pow((rd-rPhase*.48)*24.,2.))*(1.-rPhase)*smoothstep(0.,.1,rPhase);
        slope+=normalize(rf+vec2(.0001))*rWave*cos((rd-rPhase*.48)*48.)*.11*rFade;
    }
    float churn=0.;
    if(impactActive>.5&&p.x>25.&&p.x<235.&&p.y>-90.&&p.y<197.){
        vec3 impulse=texture2D(impactMap,(p-vec2(25.,-90.))/vec2(210.,287.)).rgb;
        slope+=(impulse.rg-.5)*2.;churn=impulse.b;
    }
    vec3 N=normalize(vec3(-slope.x,1.,-slope.y)),V=normalize(cameraPosition-wp);
    vec3 R=reflect(-V,N);float nv=clamp(dot(N,V),.018,1.);
    // 镜面坐标的偏移采用相机坐标系，拖动镜头时波峰对倒影的扭曲有一致的方向。
    vec2 screenSlope=(viewMatrix*vec4(N-vec3(0,1,0),0.)).xy;
    vec2 uv=clamp(vUv.xy/vUv.w+screenSlope*(.064+.042*nv),.003,.997);
    float rough=.0014+.0042*windPatch+.0023*(1.-nv);
    vec3 mirror=texture2D(tDiffuse,uv).rgb*.28;
    mirror+=.18*(texture2D(tDiffuse,uv+vec2(rough,.57*rough)).rgb+texture2D(tDiffuse,uv-vec2(rough,.57*rough)).rgb
                 +texture2D(tDiffuse,uv+vec2(-.6*rough,rough)).rgb+texture2D(tDiffuse,uv-vec2(-.6*rough,rough)).rgb);
    vec3 sky=skyRadiance(vec3(R.x,max(.014,R.y),R.z));
    vec3 reflected=mix(mirror,sky,smoothstep(200.,720.,dist)*.8);
    float fresnel=.0204+.9796*pow(1.-nv,5.);
    float depth=max(.30,coast.r*15.+(large.r-.5)*.72);
    float path=depth/mix(.56,1.,nv);
    vec3 transmit=exp(-path*vec3(.48,.154,.101));
    float grain=noise2(p*.67+warp*.32);
    float caustic=pow(max(0.,1.-abs(fine.g+fine2.b-.996)*13.),4.);
    vec3 bottom=mix(vec3(.16,.18,.138),vec3(.30,.32,.223),grain)*(.72+.28*caustic);
    float bank=smoothstep(.39,.92,large.r+.27*(crossing.r-.5));
    float lit=clamp(.52+.48*dot(N,sunDirection)+.17*bank,.45,1.15);
    vec3 scattering=mix(vec3(.008,.095,.144),vec3(.015,.185,.168),bank*.67+(.22*(1.-coast.g)));
    float backlit=max(0.,dot(-V,sunDirection));
    float dayTone=clamp(seaDaylight,.25,1.);
    float sunHeight=smoothstep(.02,.35,sunDirection.y)*dayTone;
    // 强化迎光浪脊的翡翠琉璃次表面散射（SSS）：晴昼迎光透翠，月夜沉静如墨玉映月
    float crest=smoothstep(.16,.95,rolling.x+max(0.,large.r-.48)*.75);
    float lip=crest*(.34+.66*pow(backlit,1.8))*smoothstep(.06,.58,1.-N.y+max(0.,dot(N.xz,-sunDirection.xz)))*dayTone;
    float jadeSSS=crest*(.25+.75*pow(backlit,2.6))*(1.-nv*.55)*sunHeight;
    vec3 waterColor=((scattering*(1.-transmit)+bottom*transmit)*lit*mix(.28,1.,dayTone))
        +lip*vec3(.018,.185,.152)
        +jadeSSS*vec3(.024,.165,.125);
    if(submergedActive>.5){
        vec2 suv=screenClip.xy/screenClip.w*.5+.5+screenSlope*.017;
        vec4 creature=texture2D(submergedMap,clamp(suv,0.,1.));
        waterColor=mix(waterColor,creature.rgb,creature.a);
    }
    float breakLight=cloudOpening(wp,sunDirection);
    vec3 sea=mix(waterColor*mix(.66,1.24,breakLight),reflected,fresnel);
    // 天光在短波上的展宽与太阳碎光分开计算，限制接近地平线时的镜面能量。
    vec3 H=normalize(V+sunDirection);
    float nh=max(.0,dot(N,H)),alpha=.045+.045*windPatch+.012*(1.-shelter);
    vec3 dx=dFdx(N),dy=dFdy(N);
    float variance=min(.035,.42*(dot(dx,dx)+dot(dy,dy))+.012*(1.-fineWeight)*windPatch);
    float a2=alpha*alpha+variance;
    float d=1.+nh*nh*(a2-1.);
    float glitter=.00074*a2/max(.000016,d*d)*(.46+.54*max(dot(N,sunDirection),0.))/(.18+nv);
    sea+=mix(vec3(.62,.78,1.02),vec3(1.18,.89,.58),dayTone)*glitter*mix(.16,1.32,breakLight)*mix(.52,1.,dayTone);
    float chop=large.a+.55*(fine.a-.5)+.29*(crossing.a-.5);
    float breakers=smoothstep(.58,.67,chop)*smoothstep(.52,.74,large.r+.13*rolling.x)*windPatch*.25;
    vec2 trail=texture2D(foamHistory,clamp((p+112.)/224.,0.,1.)).rg;
    trail*=1.-smoothstep(107.,111.8,max(abs(p.x),abs(p.y)));
    vec2 drift=p+warp*.55+vec2(.32,.49)*time;
    vec2 salt=texture2D(foamFilm,drift/5.8+vec2(.11*large.g,.12*crossing.b)).rg;
    vec2 pores=texture2D(foamFilm,rotateSea(drift)/2.45+.17*salt).rg;
    // 提升岸边泡沫蕾丝网状锐度与层次，避免近看发糊
    float webLace=smoothstep(.36,.78,salt.r*.72+pores.r*.46);
    float microBubble=smoothstep(.42,.86,pores.g+.25*salt.g);
    float freshFoam=trail.r*(.24+.76*smoothstep(.20,.72,salt.g*.65+pores.r*.52));
    float gaps=noise2(drift*.44+salt.g);
    float wake=trail.g*webLace*(.22+.78*microBubble)*smoothstep(.24,.66,gaps+.22*salt.r);
    float foam=clamp(1.36*freshFoam+.96*wake+churn*(.42+.68*pores.g)+breakers*(.38+.62*webLace),0.,.93);
    vec3 foamLit=mix(vec3(.38,.60,.63),vec3(.96,1.01,.97),.28+.54*salt.g+.18*freshFoam)*mix(.26,1.,dayTone)*(.68+.32*sunHeight+.20*backlit*dayTone);
    sea=mix(sea,foamLit*mix(.74,1.15,breakLight),foam);
    // 月映沧溟专属「东海蓝眼泪」：夜间拍岸浪沫、礁岩碎浪与灵鲲尾迹泛起幽蓝荧光（晴昼与暮色完全隐匿）
    float nightBio=smoothstep(.58,.24,dayTone);
    if(nightBio>.01){
        float bioSpark=smoothstep(.22,.80,microBubble*.62+freshFoam*.58+wake*.65+churn*.82);
        float bioPulse=.74+.26*sin(time*2.1+p.x*.16-p.y*.14+salt.g*4.5);
        vec3 bioCol=mix(vec3(.04,.56,1.18),vec3(.18,.96,1.28),microBubble);
        sea+=bioCol*foam*bioSpark*bioPulse*nightBio*1.18;
    }
    sea=mix(sea,skyRadiance(vec3(-V.x,.003,-V.z)),smoothstep(200.,1370.,dist)*.93);
    gl_FragColor=vec4(sea,1.);
}`;

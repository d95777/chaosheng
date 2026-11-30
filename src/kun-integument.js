// 用静止体坐标取样，皮纹与鳍纹随骨骼运动。水滴和角膜使用各自的光照。
const noiseCode=`
float tissueHash(vec3 p){
    p=fract(p*.1031); p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
}
float tissueNoise(vec3 p){
    vec3 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);
    return mix(mix(mix(tissueHash(i),tissueHash(i+vec3(1,0,0)),a.x),
                   mix(tissueHash(i+vec3(0,1,0)),tissueHash(i+vec3(1,1,0)),a.x),a.y),
               mix(mix(tissueHash(i+vec3(0,0,1)),tissueHash(i+vec3(1,0,1)),a.x),
                   mix(tissueHash(i+vec3(0,1,1)),tissueHash(i+vec3(1,1,1)),a.x),a.y),a.z);
}
float tissueRib(float a){
    float fine=1.-smoothstep(.28,.9,fwidth(a));
    float d=abs(fract(a+.5)-.5);
    return (1.-smoothstep(.035,.21,d))*fine;
}
`;
const hide=`
vec3 p=kunSurface;
float bed=tissueNoise(p*vec3(.48,.71,.67));
float grain=tissueNoise(p*vec3(2.2,3.2,3.2)+2.*bed);
float pores=tissueNoise(p*vec3(7.2,9.1,8.7)+2.*grain);
float wrinkle=tissueRib(.34*p.x+1.47*p.y+.67*abs(p.z)+1.48*bed+.32*grain);
float damp=smoothstep(.56,.85,.67*bed+.33*grain)*kunWet;
float matHeight=.034*grain+.010*pores-.022*wrinkle;
roughnessFactor=mix(.93,.72,damp)+.034*(grain-.5);
diffuseColor.rgb*=mix(vec3(.73,.74,.72),vec3(1.16,1.13,1.06),smoothstep(.18,.84,bed))*(.90+.18*grain-.10*wrinkle)*(1.-.15*damp);
`;
const fin=`
vec3 p=kunSurface;float span=abs(p.z);
float cloud=tissueNoise(p*vec3(.71,.94,.26));
float grain=tissueNoise(p*vec3(2.8,3.1,1.32)+cloud);
float phase=p.x*1.13+span*(.23+.012*span)+.23*p.y+.83*cloud;
float ray=tissueRib(phase);
float fiber=tissueRib(phase*4.2+.73*grain+.22*sin(span));
float damp=smoothstep(.59,.87,.53*cloud+.47*grain)*kunWet;
float matHeight=.025*cloud+.014*grain+.024*ray+.007*fiber;
roughnessFactor=mix(.91,.72,damp);
diffuseColor.rgb*=vec3(.93,.94,.91)*(.75+.34*cloud+.16*grain-.15*ray-.064*fiber);
`;
const horn=`
vec3 p=kunSurface;
float age=tissueNoise(p*vec3(1.6,1.7,2.3));
float lamina=tissueRib(p.x*1.9-p.y*2.5+.54*abs(p.z)+.65*age);
float matHeight=.021*age-.013*lamina;
roughnessFactor=mix(.82,.67,kunWet*smoothstep(.39,.83,age));
diffuseColor.rgb*=.81+.25*age-.09*lamina;
`;
const coat=`
float fiberBed=tissueNoise(kunSurface*vec3(.48,.72,.62));
roughnessFactor=mix(.92,.84,kunWet*fiberBed);
diffuseColor.rgb*=mix(1.,(.79+.13*fiberBed),kunWet);
`;
const perturb=`
vec3 skinDx=dFdx(-vViewPosition),skinDy=dFdy(-vViewPosition);
vec3 skinU=cross(skinDy,normal),skinV=cross(normal,skinDx);
float skinDet=dot(skinDx,skinU);
vec3 skinGrad=dFdx(matHeight)*skinU+dFdy(matHeight)*skinV;
normal=normalize(max(abs(skinDet),1e-8)*normal-sign(skinDet)*skinGrad);
`;
const types={hide,fin,horn,coat};
export function tissueShader(shader,kind){
    const snippet=types[kind];if(!snippet)return;
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 kunSurface;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nkunSurface=position;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 kunSurface;\n'+noiseCode)
        .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+snippet);
    if(kind!=='coat')shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+perturb);
}

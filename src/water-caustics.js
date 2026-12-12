// 3A 水面波光折射焦散（Waterline Caustics Bounce Light）：
// 阳光经海面波纹折射反射后，投射在听潮桥主拱腹、海蚀拱门岩顶、云舟渡石砌码头与近海湿岩上，
// 形成随波律动的翡翠金（晴昼）/ 暖琥珀（暮色）/ 银青（月夜）水波光网。

export const causticsState={
    time:{value:0},
    day:{value:1},
    dusk:{value:0}
};

export const causticsGLSL=`
uniform float uCausticTime,uCausticDay,uCausticDusk;
float causticLayer(vec2 p,float t){
    vec2 i=floor(p),f=fract(p);
    float d=1.0;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
        vec2 g=vec2(float(x),float(y));
        vec2 n=i+g;
        vec2 h=fract(sin(vec2(dot(n,vec2(127.1,311.7)),dot(n,vec2(269.5,183.3))))*43758.5453);
        vec2 o=.5+.42*sin(t*1.15+6.2831*h);
        vec2 r=g+o-f;
        d=min(d,dot(r,r));
    }
    return pow(clamp(1.-sqrt(d),0.,1.),3.2);
}
vec3 waterCausticBounce(vec3 wp,vec3 wn,float maxH,float boost){
    if(wp.y<.08||wp.y>maxH+.2)return vec3(0.);
    // 随距水面高度自然衰减；朝下（桥拱腹、海蚀拱门顶）与侧立湿石壁受反射最明显
    float hFade=(1.-smoothstep(.35,maxH,wp.y))*smoothstep(.08,.35,wp.y);
    float orient=smoothstep(.72,-.32,wn.y);
    if(hFade*orient<.01)return vec3(0.);
    // 沿斜向投射世界坐标，避免垂直接缝拉伸
    vec2 uv=wp.xz*.46+vec2(wp.y*.22,-wp.y*.18);
    float c1=causticLayer(uv+vec2(uCausticTime*.18,-uCausticTime*.13),uCausticTime);
    float c2=causticLayer(uv*1.52+vec2(-uCausticTime*.14,uCausticTime*.19)+vec2(3.7,1.9),uCausticTime*1.28);
    float web=pow(clamp((c1*.62+c2*.58),0.,1.),1.55);
    vec3 dayCol=vec3(.34,.92,.82);
    vec3 duskCol=vec3(1.05,.68,.36);
    vec3 nightCol=vec3(.24,.48,.66);
    vec3 tint=mix(nightCol,mix(dayCol,duskCol,uCausticDusk),uCausticDay);
    float power=mix(.24,1.0,uCausticDay)*boost;
    return tint*web*hFade*orient*power;
}
`;

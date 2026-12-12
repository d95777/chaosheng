import * as T from 'three';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';

// 一个像素代表一条平行光线，纹理的两个坐标轴与光线正交。
// 让海面、反射相机、山体和雾各自在世界坐标采样同一份透光率。
export const cloudOpeningGLSL=`
uniform sampler2D coastAperture;
vec2 windowLight(vec3 world,vec3 sunDir){
    vec3 across=normalize(vec3(-sunDir.z,0.,sunDir.x));
    vec3 up=cross(across,sunDir);
    vec3 rel=world-vec3(-5.,26.,-8.);
    vec2 q=vec2(dot(rel,across),dot(rel,up));
    float edge=smoothstep(90.,127.,max(abs(q.x),abs(q.y)));
    return mix(texture2D(coastAperture,q/256.+.5).rg,vec2(.53,0.),edge);
}
float cloudOpening(vec3 world,vec3 sunDir){
    return windowLight(world,sunDir).x;
}
`;

export function cloudWindow(panorama,sun){
    const target=new T.WebGLRenderTarget(512,512,{depthBuffer:false});
    const material=new T.ShaderMaterial({
        depthTest:false,depthWrite:false,blending:T.NoBlending,
        uniforms:{mapSky:{value:panorama},sunDir:{value:sun},seconds:{value:0}},
        vertexShader:`varying vec2 coord;
        void main(){coord=(uv-.5)*256.;gl_Position=vec4(position.xy,0.,1.);}`,
        fragmentShader:`
        varying vec2 coord;
        uniform sampler2D mapSky;
        uniform vec3 sunDir;
        uniform float seconds;
        float hashAt(vec2 p){
            vec3 v=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
            v+=dot(v,v.yzx+19.19);return fract((v.x+v.y)*v.z);
        }
        float field(vec2 p){
            vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
            return mix(mix(hashAt(i),hashAt(i+vec2(1.,0.)),f.x),
                       mix(hashAt(i+vec2(0.,1.)),hashAt(i+1.),f.x),f.y);
        }
        float billow(vec2 p){
            mat2 r=mat2(1.62,1.21,-1.21,1.62);
            return .55*field(p)+.26*field(r*p+7.4)+.13*field(r*r*p)+.06*field(r*r*r*p);
        }
        void main(){
            vec3 across=normalize(vec3(-sunDir.z,0.,sunDir.x));
            vec3 up=cross(across,sunDir);
            vec3 p=vec3(-5.,26.,-8.)+coord.x*across+coord.y*up;
            vec2 cloudDeck=p.xz+(94.-p.y)*sunDir.xz/sunDir.y;
            vec2 drift=vec2(1.5,-2.85)*seconds;
            vec3 ray=normalize(vec3(cloudDeck.x-drift.x,94.,cloudDeck.y-drift.y));
            float passage=texture2D(mapSky,vec2(.5+atan(ray.z,ray.x)/6.2831853,
                (asin(clamp(ray.y,0.,1.))+.2)/1.771)).a;
            vec2 plane=coord-vec2(dot(drift,across.xz),dot(drift,up.xz));
            float bank=billow(plane/28.+vec2(18.3,-6.7));
            // 高层碎云受风切变拉长，在低云的缺口里留下不规则窄束。
            vec2 crossWind=sunDir.x>0.?vec2(.545,.838):vec2(.034,.999);
            vec2 streak=vec2(dot(plane,crossWind),dot(plane,vec2(-crossWind.y,crossWind.x)));
            float ripple=billow(streak/vec2(6.8,64.)+vec2(7.7-seconds*.12,1.3));
            float pass=.37*bank+.51*ripple+.12*passage;
            float mid=exp(-dot(coord*vec2(.029,.036),coord*vec2(.029,.036)));
            float gap=smoothstep(.405,.69,pass+.105*mid-.058);
            // 云壁破口里较通透的一段，随风切变开合；只规定云隙，不在画面上画光束。
            float shear=dot(coord,crossWind)-10.-8.5*sin(seconds*.204+.55);
            float split=shear+(bank-.5)*5.6+(ripple-.5)*2.4;
            float slit=exp(-split*split*.046)+.47*exp(-.36*(split+7.)*(split+7.));
            float hole=slit*(.46+.54*smoothstep(.22,.74,bank));
            gap=mix(gap,1.,.78*hole);
            float core=smoothstep(.525,.74,ripple+.13*bank-.085)*(.12+.88*gap);
            gl_FragColor=vec4(gap,max(.62*core,hole*(.18+.36*ripple)),gap,1.);
        }`
    });
    const quad=new FullScreenQuad(material);
    return {
        texture:target.texture,
        update(renderer,t){
            const prev=renderer.getRenderTarget();
            material.uniforms.seconds.value=t;
            renderer.setRenderTarget(target);
            quad.render(renderer);
            renderer.setRenderTarget(prev);
        },
        dispose(){quad.dispose();material.dispose();target.dispose();}
    };
}

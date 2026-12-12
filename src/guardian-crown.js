import * as T from 'three';
import {randomSource} from './strata-noise.js';

// 每一小簇在真实枝梢周围发芽，金色脉冲从树心向外传递。
// 使用带折面的双三角叶片，无精灵贴图，无逐帧 CPU 顶点重建。
export function makeCrown(centers,clock,grow,fade){
    const rand=randomSource(240712);
    const origins=[],traits=[];
    centers.forEach((p,i)=>{
        if(p.y<18 || i%7===1)return;
        const r=2.6+rand()*4.6, spin=rand()*6.283;
        for(let j=0;j<64;j++){
            const u=Math.sqrt(rand()),a=spin+j*2.39996;
            const f=r*u*(.78+.18*Math.sin(3*a+spin));
            const h=(rand()-.44)*r*.48+1.2-1.7*u*u;
            origins.push(p.x+Math.sin(a)*f,p.y+h,p.z+Math.cos(a)*f);
            traits.push(a,.19+rand()*.60,rand(),.15+.7*(1-u)+rand()*.17);
        }
    });
    const g=new T.InstancedBufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,-.08,.38,0,.20,0,.19,1,0,0,-.08,-.38,0],3));
    g.setIndex([0,1,2,1,3,2,0,2,4,4,2,3]);
    g.setAttribute('aOrigin',new T.InstancedBufferAttribute(new Float32Array(origins),3));
    g.setAttribute('aTraits',new T.InstancedBufferAttribute(new Float32Array(traits),4));
    g.instanceCount=origins.length/3;
    const m=new T.ShaderMaterial({
        side:T.DoubleSide,transparent:true,forceSinglePass:true,depthWrite:false,blending:T.NormalBlending,
        uniforms:{clock,grow,fade},
        vertexShader:`
            uniform float clock,grow,fade;
            attribute vec3 aOrigin;
            attribute vec4 aTraits;
            varying vec3 hue;
            varying float energy;
            void main(){
                vec3 p=aOrigin;
                float onset=.53+.32*clamp((p.y-12.)/48.,0.,1.)+.08*aTraits.z;
                float open=smoothstep(onset,onset+.105,grow);
                float k=clock*.87+aTraits.x, sw=.32*sin(k*2.5);
                float tilt=sw+.58*sin(k*.35);
                vec3 longAxis=vec3(cos(tilt)*cos(k),sin(tilt),cos(tilt)*sin(k));
                vec3 shortAxis=normalize(cross(longAxis,vec3(.12,.42,.90)));
                vec3 n=cross(longAxis,shortAxis);
                p.x+=sin(clock*.78+p.z*.08+p.y*.06)*1.15;
                p.z+=cos(clock*.68+p.x*.08+p.y*.05)*1.15;
                p.y+=.22*sin(k)+sw;
                float pulse=exp(-pow(abs((clock-22.55)*1.9-length(p)*.029),2.));
                float glint=pow(max(0.,cos(k*3.72)),9.);
                float warmth=smoothstep(.40,.76,aTraits.z+.23*pulse+.10*sin(p.x*.8));
                hue=mix(vec3(.006,.62,.34),vec3(1.95,.78,.06),warmth);
                hue+=vec3(1.,.76,.24)*glint*.5;
                energy=fade*open*(.36+.74*aTraits.w+.44*glint+.74*pulse)*(.75+1.8*position.z);
                p+=(longAxis*position.x+shortAxis*position.y+n*position.z)*aTraits.y*open*(1.+pulse*.34);
                gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
            }`,
        fragmentShader:`
            varying vec3 hue;
            varying float energy;
            void main(){gl_FragColor=vec4(hue*(energy+.24),min(energy*1.24,.92));}`
    });
    const crown=new T.Mesh(g,m);
    crown.name='天心灵树 · 青金簇叶';
    crown.frustumCulled=false;
    crown.renderOrder=8;
    return crown;
}

import * as T from 'three';

// 分水石顺着岩层探出，背面的宽肩接住上游，右侧的浅沟通向贴壁细流。
export function impactFan(scene,clock){
    const pos=[],color=[],idx=[],cols=40,rows=40;
    for(let j=0;j<=rows;j++){
        const t=j/rows;
        const z=-21.38+4.32*t,shoulder=Math.pow(Math.sin(t*Math.PI),.63);
        const cx=37.53+.91*t+.20*Math.sin(4.6*t);
        for(let i=0;i<=cols;i++){
            const a=2*Math.PI*i/cols,c=Math.cos(a),s=Math.sin(a);
            const grain=.08*Math.sin(5*a+7*t)+.043*Math.sin(8*a-15*t);
            const x=cx+c*(1.10+grain)*shoulder;
            const y=19.56-.81*t+.18*Math.sin(5.2*t)+shoulder*(s>0?1.52:.89)*s+.15*c+.036*Math.sin(11*x+2*z)*shoulder;
            pos.push(x,y,z);
            const stratum=.5+.5*Math.sin(8*y+1.7*x+1.5*z+.54*Math.sin(z*3.));
            const seam=.5+.5*Math.sin(20*y+3.1*z+2*x);
            const g=.044+.057*stratum+.014*seam;
            color.push(g*.86,g*1.08,g*1.07);
            if(i&&j){const k=j*(cols+1)+i;idx.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);}
        }
    }
    const rock=new T.BufferGeometry();
    rock.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    rock.setAttribute('color',new T.Float32BufferAttribute(color,3));rock.setIndex(idx);rock.computeVertexNormals();
    const spur=new T.Mesh(rock,new T.MeshStandardMaterial({vertexColors:true,roughness:.63,side:T.DoubleSide}));
    spur.material.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 stonePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nstonePoint=position;');
        shader.fragmentShader='varying vec3 stonePoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
            vec3 q=stonePoint;
            float kink=.6*sin(q.z*4.2+q.x*1.8)+.21*sin(q.x*11.+q.y*6.);
            float layer=.5+.5*sin(q.y*20.+q.z*4.+q.x*1.1+kink);
            float grain=.5+.5*sin(q.x*91.+q.y*57.+3.*sin(q.z*62.));
            diffuseColor.rgb*=.84+.30*layer+.15*grain;
            diffuseColor.rgb+=vec3(.043,.048,.043)*smoothstep(.85,1.,layer)*(.25+.75*grain);`);
    };
    spur.castShadow=spur.receiveShadow=true;scene.add(spur);

    const g=new T.PlaneGeometry(1,1,88,48);
    const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{clock},
        vertexShader:`uniform float clock;varying vec2 sheet;varying float packet;
        void main(){
            sheet=uv;float r=uv.y,a=-1.67+2.83*uv.x+.14*sin(8.*uv.x);
            float phase=mod(clock-48.18-.42*r+3.8,7.6)-3.8;
            packet=exp(-phase*phase/.075);
            float eddy=sin(39.*uv.x+clock*3.9)+.58*sin(65.*uv.x-5.*clock);
            float length=(1.45+.85*(1.-uv.x)+.23*eddy)*(1.+.46*packet);
            float d=.11+r*length;
            vec3 p=vec3(37.23+.38*(uv.x-.5)+d*sin(a)-.36*r,21.02,-20.52+d*cos(a)+.50*r);
            p.y+=r*(1.5+.85*packet+.21*eddy)-r*r*(1.84+.63*packet);
            gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,fragmentShader:`varying vec2 sheet;varying float packet;uniform float clock;
        float h(vec2 p){return fract(sin(dot(p,vec2(42.37,77.15)))*15381.34);}
        float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
        void main(){
            float r=sheet.y,u=sheet.x;
            float wash=noise(vec2(17.*u,7.*r-3.7*clock)),grain=noise(vec2(58.*u+2.*wash,22.*r-8.*clock));
            float net=.62*wash+.38*grain;
            float a=smoothstep(.16+.43*r,.47+.32*r,net)*(1.-smoothstep(.73,1.,r))*
              smoothstep(0.,.09,min(u,1.-u));
            vec3 col=mix(vec3(.27,.47,.49),vec3(1.06,1.08,.96),.26+.59*net+.15*packet);
            gl_FragColor=vec4(col,a*(.45+.21*packet));
        }`});
    const water=new T.Mesh(g,mat);water.frustumCulled=false;water.renderOrder=5;scene.add(water);
}

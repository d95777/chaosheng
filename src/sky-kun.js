import {tissueShader} from './kun-integument.js';
import {facePlane,buildEyes,eyeOpening} from './kun-anatomy.js';
import {swimShape} from './kun-spine.js';
import {growCoat,coatMotion} from './kun-coat.js';
import {sculptKun,raiseHornBed} from './kun-regalia.js';
import * as T from 'three';
import {sampleVoyage,voyagePose} from './kun-voyage.js';
import {flankPigment} from './kun-pigment.js';
import {V,createWorld} from './world.js';
import {noise,smooth,randomSource} from './strata-noise.js';

const tau=2*Math.PI;
const sections=[
    [-27,.09,.12,.7],[-25,1.12,.89,.88],[-22,1.04,1.15,.84],[-18,1.32,1.53,.62],
    [-13,2.31,2.16,.47],[-7,3.58,3.54,.42],[-1,5.05,4.91,.57],[4.2,5.82,5.66,.76],
    [7.5,5.93,5.38,.64],[10.7,5.66,4.78,.49],[13.6,5.45,4.55,.52],
    [16.5,5.07,4.48,.45],[18.25,4.75,4.00,.18],[20.25,4.28,3.02,-.22],
    [21.85,3.55,2.40,-.49],[22.78,2.71,1.99,-.52],[23.25,1.40,1.18,-.45],[23.4,.012,.012,-.42]
];
function section(x){
    let i=0;while(i<sections.length-2&&x>sections[i+1][0])i++;
    const a=sections[i],b=sections[i+1],p=sections[Math.max(0,i-1)],q=sections[Math.min(sections.length-1,i+2)];
    const dx=b[0]-a[0],u=T.MathUtils.clamp((x-a[0])/dx,0,1),u2=u*u,u3=u2*u;
    return [1,2,3].map(k=>(2*u3-3*u2+1)*a[k]+(u3-2*u2+u)*dx*(b[k]-p[k])/(b[0]-p[0])
        +(-2*u3+3*u2)*b[k]+(u3-u2)*dx*(q[k]-a[k])/(q[0]-a[0]));
}
function flank(x,a,plainSkull=false){
    const [width,height,center]=section(x),sy=Math.sin(a),sz=Math.cos(a);
    const throat=smooth(-.08,.67,-sy)*smooth(-10,4,x)*(1-smooth(17,23.3,x));
    const fan=a+.13*Math.sin(x*.11)*sz;
    const ridge=.066*throat*Math.pow(.5+.5*Math.cos(32*fan),2);
    const power=v=>Math.sign(v)*Math.pow(Math.abs(v),.91-.18*smooth(13,20,x));
    const p=facePlane(x,a,V(x,center+(height+ridge)*power(sy),(width+ridge)*power(sz)));
    return plainSkull?p:raiseHornBed(x,a,p);

}
function surface(rows,cols,sample,opening){
    const vertices=[],colors=[],uv=[],idx=[];
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
        const u=j/rows,v=i/cols,[p,c]=sample(u,v);
        vertices.push(p.x,p.y,p.z);colors.push(c.r,c.g,c.b);uv.push(u,v);
        if(i<cols&&j<rows&&!(opening&&opening(j,i))){
            const k=j*(cols+1)+i;
            idx.push(k,k+cols+1,k+1,k+1,k+cols+1,k+cols+2);
        }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
    const normals=g.attributes.normal;
    for(let j=0;j<=rows;j++){const a=j*(cols+1),b=a+cols;
        const v=V().fromBufferAttribute(normals,a).add(V().fromBufferAttribute(normals,b)).normalize();
        normals.setXYZ(a,v.x,v.y,v.z);normals.setXYZ(b,v.x,v.y,v.z);
    }
    return g;
}
function skinGrain(){
    const n=256,data=new Uint8Array(n*n);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
        const x=i/n,y=j/n;
        data[j*n+i]=255*(.45*noise(32*x,32*y,7,32)+.32*noise(64*x,64*y,3,64)+.23*noise(16*x,16*y,6,16));
    }
    const t=new T.DataTexture(data,n,n,T.RedFormat);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(7,3);
    t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.anisotropy=8;t.needsUpdate=true;
    return t;
}
export function createKun(scene){
    const group=new T.Group();group.name='巡天之鲲';scene.add(group);
    const clock={value:0},wet={value:0},pose=voyagePose();
    // 所有附着物都以同一身体坐标变形，尾柄传出的波和胸鳍拍动保持连续。
    function swimming(mat,pigment=null,coat=false,tissue=coat?'coat':''){
        mat.customProgramCacheKey=()=>tissue+(pigment?'侧纹':'基础');
        mat.onBeforeCompile=s=>{
            s.uniforms.kunTime=clock;s.uniforms.kunWet=wet;
            s.uniforms.kunCenters={value:pose.spine.centers};s.uniforms.kunRotations={value:pose.spine.rotations};
            s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform float kunWet;');
            tissueShader(s,tissue);
            if(pigment){
                s.uniforms.kunPigment={value:pigment};
                s.vertexShader=s.vertexShader.replace('#include <uv_pars_vertex>','#include <uv_pars_vertex>\nvarying vec2 kunUV;')
                    .replace('#include <uv_vertex>','#include <uv_vertex>\nkunUV=uv;');
                s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 kunUV;uniform sampler2D kunPigment;')
                    .replace('#include <color_fragment>',`#include <color_fragment>
                    vec3 ink=texture2D(kunPigment,kunUV).rgb;
                    diffuseColor.rgb*=1.-.40*ink.b;
                    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.23,.11),.51*ink.r);
                    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.41,.36),ink.g*.46);`);
            }
            s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
                uniform float kunTime,kunWet;
                ${swimShape}
                ${coat?coatMotion:''}`)
                .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal=swimNormal(position,objectNormal);')
                .replace('#include <begin_vertex>',coat?'vec3 transformed=swim(groom(position,kunTime,kunWet));':'vec3 transformed=swim(position);');
        };
        return mat;
    }
    const hide=new T.MeshPhysicalMaterial({vertexColors:true,side:T.DoubleSide,roughness:.93,
        specularIntensity:.19,ior:1.36,bumpMap:skinGrain(),bumpScale:.035});
    const finSkin=swimming(new T.MeshPhysicalMaterial({vertexColors:true,side:T.DoubleSide,
        roughness:.91,specularIntensity:.16,ior:1.36}),null,false,'fin');
    const deep=new T.Color('#263b42'),turquoise=new T.Color('#4d7273'),belly=new T.Color('#aaa997'),
        fleck=new T.Color('#7f928b'),pearl=new T.Color('#a6afa1'),slate=new T.Color('#384c51');
    const rand=randomSource(79337);
    function sponge(p){
        return .52*noise(p.x*.53,p.y*.79,p.z*.67)+.32*noise(p.x*1.4,p.y*1.7,p.z*1.47)+.16*noise(p.x*3.7,p.y*3.2,p.z*3.9);
    }
    const flankSkin=swimming(hide,flankPigment(),false,'hide');
    function addSurface(g,material=flankSkin){const mesh=new T.Mesh(g,material);mesh.frustumCulled=false;group.add(mesh);}
    function skinColor(x,a,p){
        const sy=Math.sin(a),n=sponge(p);
        const border=sy+.12+.16*Math.sin(x*.34)+.25*(n-.5);
        const color=deep.clone().lerp(turquoise,.22+.38*smooth(.31,.75,n));
        color.lerp(belly,1-smooth(-.62,.15,border));
        const filigree=Math.sin(x*.44+sy*11+1.85*noise(x*.22,p.z*.43,p.y*.51));
        const line=(1-smooth(.035,.17,Math.abs(filigree)))*smooth(.0,.31,sy)*(1-smooth(.69,.91,sy));
        color.lerp(pearl,.20*line).lerp(fleck,smooth(.68,.81,n)*.34);
        return color.multiplyScalar(.81+.36*n);
    }
    addSurface(surface(392,224,(u,v)=>{
        const x=-27+50.4*u,a=tau*v,p=flank(x,a);return [p,skinColor(x,a,p)];
    },eyeOpening),flankSkin);
    function fin(side,fluke){
        addSurface(surface(88,42,(u,v)=>{
            const a=tau*v,round=Math.cos(a),upper=Math.sin(a),tip=1-u;
            let reach,x,z,y,chord,thick;
            if(fluke){
                reach=14.2*u;z=side*(.10+reach);
                x=-24.7-5.8*u-2.2*u*u;
                y=.78+1.15*Math.sin(Math.PI*u)-.57*u;
                chord=.042+2.9*(.30+.95*Math.sin(Math.PI*u)**.62)*tip**.50;
                thick=(.61*tip+.03);
            }else{
                reach=17.3*u;z=side*(3.75+reach);
                x=6.7-4.8*u-8.1*u*u;
                y=-1.1-6.6*Math.sin(u*Math.PI*.74)+.95*u*u;
                chord=.045+3.6*(.73+.42*Math.sin(Math.PI*u))*tip**.74;
                const cuff=1-smooth(.0,.35,u);
                thick=.67*tip+.03+1.05*cuff;
                chord+=1.20*cuff;
                y+=.45*cuff;
            }
            const scallop=.26*Math.sin(u*(fluke?36:51))**2*Math.sin(Math.PI*u);
            const p=V(x+round*chord+(round>.15?scallop:0),y+upper*thick-.28*round*Math.sin(Math.PI*u),z);
            if(!fluke){
                const muscle=(.40+.26*tip)*Math.exp(-((round-.29-.28*u)**2)/.17)*(1-smooth(.05,.70,u));
                const ray=Math.cos(29*u+2.1*round);
                p.y+=Math.max(upper,0)*(muscle+.11*ray*smooth(.16,.60,u)*(1-u*.68));
                p.y-=Math.max(-upper,0)*muscle*.48;
            }
            const n=sponge(p),c=slate.clone().lerp(turquoise,.24+.63*n);
            c.lerp(belly,smooth(.1,.83,-upper)*(.33+.16*n));
            const rays=Math.abs(Math.sin(u*(fluke?33:43)+round*.86));
            c.lerp(pearl,smooth(.78,.99,rays)*smooth(.08,.77,-round)*(.12+.13*n));
            c.lerp(fleck,smooth(.67,.93,round)*(.12+.15*n));
            return [p,c];
        }),finSkin);
    }
    for(const s of [-1,1]){fin(s,false);fin(s,true);}
    // 胸鳍后缘的两缕鳍膜沿气流收尖，薄膜两侧都能看到细小的鳍条。
    const veil=swimming(new T.MeshPhysicalMaterial({vertexColors:true,roughness:.88,specularIntensity:.17,
        metalness:0,side:T.DoubleSide,transparent:true,opacity:.83,depthWrite:false}),null,false,'fin');
    for(const side of [-1,1])for(const [root,length,width] of [[.52,12.4,1.06],[.77,15.2,.69]]){
        const tail=1-root,chord=.045+3.6*(.73+.42*Math.sin(Math.PI*root))*tail**.74;
        const anchor=V(6.7-4.8*root-8.1*root*root-chord*.88,-1.1-6.6*Math.sin(root*Math.PI*.74)+.95*root*root,
            side*(3.75+17.3*root));
        addSurface(surface(64,20,(u,v)=>{
            const a=tau*v,spread=width*Math.pow(1-u,.74)*(.55+.52*Math.sin(u*Math.PI));
            const p=anchor.clone().add(V(-u*length,-1.95*Math.sin(Math.PI*u)+u*u*1.5,
                side*(u*1.95+Math.sin(u*5.7)*1.38)));
            p.y+=Math.cos(a)*spread*(.61+.24*Math.sin(6*u));
            p.z+=side*spread*(Math.cos(a)*Math.sin(4.7*u)+.083*Math.sin(a));
            const c=turquoise.clone().lerp(pearl,.31+.48*Math.abs(Math.cos(a))**7).lerp(fleck,.17*u);
            return [p,c];
        }),veil);
    }
    const w=createWorld(group);
    const physical=(color,roughness=.58,metalness=.0,wet=false)=>swimming(wet
        ?new T.MeshPhysicalMaterial({color,roughness,metalness,clearcoat:1,clearcoatRoughness:.065})
        :new T.MeshStandardMaterial({color,roughness,metalness}));
    const rim=physical('#686f62'),bone=physical('#b6bba0');
    const eye=physical('#071d20',.12);
    const light=swimming(new T.MeshStandardMaterial({color:'#bdded2',emissive:'#55b9b0',emissiveIntensity:.48,roughness:.31}));
    const bead=new T.SphereGeometry(1,18,12);
    for(const side of [-1,1]){
        const on=(x,a,offset=0)=>{const p=flank(x,side===1?a:Math.PI-a);p.z+=side*offset*Math.cos(a);p.y+=offset*Math.sin(a);return p;};
        buildEyes(w,physical,side,on,flankSkin,skinColor);
        for(let j=0;j<46;j++){
            const x=-19+28*rand(),a=.21+.26*Math.sin(x*.24)+.48*rand();
            const r=.029+.071*rand()**1.8;w.add(bead,j%5?bone:light,on(x,a,.024),V(),V(r*1.58,r*.65,r*.67));
        }

    }
    const breathPorts=[-1,1].map(side=>{const a=Math.PI/2-side*.078;return flank(10.5,a).add(V(0,.005,0));});
    for(const port of breathPorts){
        w.add(bead,rim,port,V(0,0,-.085),V(.64,.133,.249));
        w.add(bead,eye,port.clone().add(V(.03,.087,0)),V(0,0,-.085),V(.45,.076,.14));
    }
    sculptKun(w,swimming,flank);
    const coatMap=growCoat(group,flank,swimming);
    w.flush();group.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
    group.scale.setScalar(1.48);
    function update(t){
        sampleVoyage(t,pose);clock.value=pose.beat;wet.value=pose.wet;
        group.position.copy(pose.p);group.quaternion.copy(pose.q);
    }
    update(0);return {group,update,pose,breathPorts,coatMap};
}

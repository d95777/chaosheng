import {tissueShader} from './kun-integument.js';
import {swimShape} from './kun-spine.js';
import {growCoat,coatMotion} from './kun-coat.js';
import {sculptKun} from './kun-regalia.js';
import * as T from 'three';
import {sampleVoyage,voyagePose} from './kun-voyage.js';
import {flankPigment} from './kun-pigment.js';
import {V,createWorld} from './world.js';
import {noise,smooth,randomSource} from './strata-noise.js';

const tau=2*Math.PI;
const sections=[
    [-27,.09,.12,.7],[-25,1.12,.89,.88],[-22,1.04,1.15,.84],[-18,1.32,1.53,.62],
    [-13,2.12,2.09,.48],[-7,3.48,3.19,.38],[-1,4.63,4.13,.28],[5,5.32,4.64,.26],
    [10,5.45,4.52,.32],[14,5.17,4.02,.45],[18,4.12,3.08,.65],[21,2.79,1.82,.85],
    [22.8,1.39,.83,.96],[23.4,.035,.035,1.01]
];
function section(x){
    let i=0;while(i<sections.length-2&&x>sections[i+1][0])i++;
    const a=sections[i],b=sections[i+1],p=sections[Math.max(0,i-1)],q=sections[Math.min(sections.length-1,i+2)];
    const dx=b[0]-a[0],u=T.MathUtils.clamp((x-a[0])/dx,0,1),u2=u*u,u3=u2*u;
    return [1,2,3].map(k=>(2*u3-3*u2+1)*a[k]+(u3-2*u2+u)*dx*(b[k]-p[k])/(b[0]-p[0])
        +(-2*u3+3*u2)*b[k]+(u3-u2)*dx*(q[k]-a[k])/(q[0]-a[0]));
}
function flank(x,a,grooves=true){
    const [width,height,center]=section(x),sy=Math.sin(a),sz=Math.cos(a);
    const throat=smooth(-.08,.67,-sy)*smooth(-10,4,x)*(1-smooth(17,23.3,x));
    const fan=a+.14*Math.sin(x*.11)*sz;
    const ridge=(grooves?.13:0)*throat*Math.pow(.5+.5*Math.cos(48*fan),2);
    const power=v=>Math.sign(v)*Math.pow(Math.abs(v),.92);
    return V(x,center+(height+ridge)*power(sy),(width+ridge)*power(sz));
}
function surface(rows,cols,sample){
    const vertices=[],colors=[],uv=[],idx=[];
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
        const u=j/rows,v=i/cols,[p,c]=sample(u,v);
        vertices.push(p.x,p.y,p.z);colors.push(c.r,c.g,c.b);uv.push(u,v);
        if(i<cols&&j<rows){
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
            // 毛束的两面共用皮层朝外的法线，掠过轮廓时不突然翻黑。
            if(coat)s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',
                T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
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
    const deep=new T.Color('#173d50'),turquoise=new T.Color('#508989'),belly=new T.Color('#bbc8b7'),
        fleck=new T.Color('#a3c6bb'),pearl=new T.Color('#d2bb89'),slate=new T.Color('#284951');
    const rand=randomSource(79337);
    function sponge(p){
        return .52*noise(p.x*.53,p.y*.79,p.z*.67)+.32*noise(p.x*1.4,p.y*1.7,p.z*1.47)+.16*noise(p.x*3.7,p.y*3.2,p.z*3.9);
    }
    const flankSkin=swimming(hide,flankPigment(),false,'hide');
    function addSurface(g,material=finSkin){const mesh=new T.Mesh(g,material);mesh.frustumCulled=false;group.add(mesh);}
    addSurface(surface(280,168,(u,v)=>{
        const x=-27+50.4*u,a=tau*v,p=flank(x,a),sy=Math.sin(a),n=sponge(p);
        const border=sy+.12+.16*Math.sin(x*.34)+.25*(n-.5);
        const color=deep.clone().lerp(turquoise,.22+.38*smooth(.31,.75,n));
        color.lerp(belly,1-smooth(-.5,.08,border));
        const filigree=Math.sin(x*.44+sy*11+1.85*noise(x*.22,p.z*.43,p.y*.51));
        const line=(1-smooth(.035,.17,Math.abs(filigree)))*smooth(.0,.31,sy)*(1-smooth(.69,.91,sy));
        color.lerp(pearl,.20*line).lerp(fleck,smooth(.68,.81,n)*.34);
        color.multiplyScalar(.81+.36*n);return [p,color];
    }),flankSkin);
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
                thick=.67*tip+.03;
            }
            const scallop=.26*Math.sin(u*(fluke?36:51))**2*Math.sin(Math.PI*u);
            const p=V(x+round*chord+(round>.15?scallop:0),y+upper*thick-.28*round*Math.sin(Math.PI*u),z);
            const n=sponge(p),c=slate.clone().lerp(turquoise,.24+.63*n);
            c.lerp(belly,smooth(.1,.83,-upper)*.67);
            const rays=Math.abs(Math.sin(u*(fluke?33:43)+round*.86));
            c.lerp(pearl,smooth(.78,.99,rays)*smooth(.08,.77,-round)*.68);
            c.lerp(fleck,smooth(.67,.93,round)*(.37+.34*n));
            return [p,c];
        }));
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
    const physical=(color,roughness=.58,metalness=.0)=>swimming(new T.MeshStandardMaterial({color,roughness,metalness}));
    const rim=physical('#686f62'),lip=physical('#233f43'),bone=physical('#b6bba0'),gold=physical('#cc9a4a',.56,.23);
    const socket=physical('#122c32',.82),eye=physical('#08151b',.24);
    const iris=swimming(new T.MeshStandardMaterial({color:'#efb454',emissive:'#eb8624',emissiveIntensity:.23,roughness:.42}));
    const fleckMesh=new T.SphereGeometry(1,8,5);
    const light=swimming(new T.MeshStandardMaterial({color:'#bdded2',emissive:'#55b9b0',emissiveIntensity:.48,roughness:.31}));
    const bead=new T.SphereGeometry(1,18,12);
    function tendril(points,baseRadius,material){
        const curve=new T.CatmullRomCurve3(points),segments=44,rings=8,frames=curve.computeFrenetFrames(segments,false);
        const pos=[],idx=[];
        for(let j=0;j<=segments;j++){
            const t=j/segments,center=curve.getPointAt(t),rad=.009+baseRadius*(1-t)**.8;
            for(let i=0;i<=rings;i++){
                const a=tau*i/rings,p=center.clone().addScaledVector(frames.normals[j],rad*Math.cos(a)).addScaledVector(frames.binormals[j],rad*Math.sin(a));
                pos.push(...p.toArray());if(i<rings&&j<segments){const k=j*(rings+1)+i;idx.push(k,k+1,k+rings+1,k+1,k+rings+2,k+rings+1);}
            }
        }
        const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();w.add(g,material);
    }
    for(const side of [-1,1]){
        const on=(x,a,offset=0)=>{const p=flank(x,side===1?a:Math.PI-a);p.z+=side*offset*Math.cos(a);p.y+=offset*Math.sin(a);return p;};
        const jaw=Array.from({length:33},(_,i)=>{const t=i/32;return on(9.2+14.1*t,-.26+.33*t-.085*Math.sin(Math.PI*t),.055);});
        w.tube(jaw,.093,lip);
        // 眼眶随颊面收拢，眉弓从后向前压住虹膜上缘。
        const eyeAt=on(10.9,.084,.11);
        w.add(bead,socket,eyeAt,V(0,0,-.13),V(.84,.407,.28));
        eyeAt.z+=side*.185;
        w.add(bead,iris,eyeAt,V(0,0,-.13),V(.44,.283,.179));
        eyeAt.z+=side*.112;eyeAt.x+=.053;
        w.add(bead,eye,eyeAt,V(),V(.301,.216,.109));
        w.add(bead,light,eyeAt.clone().add(V(.112,.078,.096*side)),V(),V(.074,.061,.032));
        const lid=Array.from({length:17},(_,i)=>{
            const u=i/16,bow=Math.sin(Math.PI*u);
            return on(9.83+2.07*u,.135-.071*u+.021*bow,.058+.421*bow);
        });
        w.tube(lid,.083,socket);
        const lower=Array.from({length:17},(_,i)=>{
            const u=i/16,bow=Math.sin(Math.PI*u);
            return on(10.02+1.78*u,.102-.039*u-.056*bow,.065+.304*bow);
        });
        w.tube(lower,.057,lip);
        const brow=Array.from({length:11},(_,i)=>on(9.8+i*.205,.164-.006*i+.036*Math.sin(i*Math.PI/10),.09+.24*Math.sin(i*Math.PI/10)));
        w.tube(brow,.105,rim);
        for(let j=0;j<46;j++){
            const x=-19+42*rand(),a=.21+.26*Math.sin(x*.24)+.48*rand();
            const r=.029+.071*rand()**1.8;w.add(fleckMesh,j%5?bone:light,on(x,a,.024),V(),V(r*1.58,r*.65,r*.67));
        }
        for(let j=0;j<10;j++){
            const x=12.5+j*.99,a=.34+.49*j/10;
            w.add(fleckMesh,rim,on(x,a,.025),V(),V(.17+.075*rand(),.098,.115));
        }
        const feeler=on(14,-.43);
        tendril([feeler,feeler.clone().add(V(-2,-1.2,.95*side)),feeler.clone().add(V(-6,-2.2,2.15*side)),feeler.clone().add(V(-11,-2.10,3.7*side))],.12,gold);
    }
    const breathPorts=[V(10.5,4.89,-.47),V(10.5,4.89,.47)];
    for(const port of breathPorts){
        w.add(bead,rim,port,V(0,0,-.085),V(.64,.133,.249));
        w.add(bead,eye,port.clone().add(V(.03,.087,0)),V(0,0,-.085),V(.45,.076,.14));
    }
    sculptKun(w,swimming,flank);
    const coatMap=growCoat(group,(x,a)=>flank(x,a,false),swimming);
    w.flush();group.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
    group.scale.setScalar(1.48);
    function update(t){
        sampleVoyage(t,pose);clock.value=pose.beat;wet.value=pose.wet;
        group.position.copy(pose.p);group.quaternion.copy(pose.q);
    }
    update(0);return {group,update,pose,breathPorts,coatMap};
}

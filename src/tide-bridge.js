import {rainStone} from './rain-stone.js';
import {causticsState,causticsGLSL} from './water-caustics.js';
import * as T from 'three';
import {V} from './world.js';

// 岸路、桥面铺石和步行镜头共用的纵断面。第三列是顺桥方向的切线坡率。
const levels=[[25.4,11.62,.05],[27,11.75,.055],[33,12.27,.068],[37.9,12.45,0],
    [43,12.21,-.086],[49.6,11.43,-.145],[55.8,10.34,-.12],[58,10.14,-.047]];
export function bridgeLevel(z){
    if(z<=levels[0][0])return levels[0][1];
    const i=levels.findIndex(p=>p[0]>=z);
    if(i<0)return levels.at(-1)[1];
    const [a,h,s]=levels[i-1],[b,k,t]=levels[i],len=b-a,u=(z-a)/len;
    return (1+2*u)*(1-u)**2*h+u*(1-u)**2*len*s+u*u*(3-2*u)*k+u*u*(u-1)*len*t;
}
const smooth=T.MathUtils.smoothstep;
const center=-8,start=26.8,end=49.55,half=2.55;
function width(z){
    return z<start?half+1.36*(1-smooth(z,25.4,start)):
        half+.82*smooth(z,end,54.9)-1.66*smooth(z,55,58);
}
const shoreBend=new T.CatmullRomCurve3([V(-8,10.14,58),V(-8.45,10.09,60.1),V(-10.86,10.075,62.18),
    V(-14.28,10.07,62.85),V(-17.15,10.09,63)]);
const garden=shoreBend.getSpacedPoints(32);
export function onBridgeApproach(x,z,margin=0){
    if(z<47||z>66+margin)return false;
    if(z<=58&&Math.abs(x-center)<width(z)+margin)return true;
    return garden.some(p=>Math.hypot(x-p.x,z-p.z)<1.76+margin);
}

// 侧立面在局部平面以纵距和标高绘制，拉伸后形成整座穿透的券洞。
function extrude(w,shape,material,x0,x1,scaleUV=1){
    const g=new T.ExtrudeGeometry(shape,{depth:x1-x0,bevelEnabled:false,curveSegments:32});
    const uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*scaleUV,uv.getY(i)*scaleUV);
    g.rotateY(-Math.PI/2);w.add(g,material,V(x1,0,0));g.dispose();
}
function polygon(points){
    const s=new T.Shape();s.moveTo(...points[0]);for(const p of points.slice(1))s.lineTo(...p);s.closePath();return s;
}
const mainSpan={z:37.9,half:8.4,base:5.25,rise:5.98},eyes=[29.22,46.64];
function arc(span,u,offset=0){
    const r=(span.half**2+span.rise**2)/(2*span.rise),theta=(2*u-1)*2*Math.atan(span.rise/span.half);
    return [span.z+(r+offset)*Math.sin(theta),span.base+span.rise-r+(r+offset)*Math.cos(theta)];
}
function eye(z,u,offset=0){
    const a=Math.PI*(1-u);return [z+(1.36+offset)*Math.cos(a),9.20+(1.38+offset)*Math.sin(a)];
}
function palette(m){
    const ash=m.stone.clone();ash.color.set('#99a7a5');ash.bumpScale=.08;
    // 砌体近水逐渐吸湿、拱脚与两岸交界处长出自然青苔与风化暗渍，并在主拱腹投射水面波光焦散。
    ash.onBeforeCompile=shader=>{
        shader.uniforms.uCausticTime=causticsState.time;
        shader.uniforms.uCausticDay=causticsState.day;
        shader.uniforms.uCausticDusk=causticsState.dusk;
        shader.vertexShader='varying vec3 bridgePoint; varying vec3 bridgeNorm;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbridgePoint=(modelMatrix*vec4(position,1.)).xyz;\nbridgeNorm=normalize(mat3(modelMatrix)*normal);');
        shader.fragmentShader=`varying vec3 bridgePoint; varying vec3 bridgeNorm;
        ${causticsGLSL}
        float ashHash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
        float ashNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ashHash(i),ashHash(i+vec2(1,0)),f.x),mix(ashHash(i+vec2(0,1)),ashHash(i+1.),f.x),f.y);}
        `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
          float nMacro=ashNoise(bridgePoint.zy*.42+bridgePoint.x*.17);
          float nFine=ashNoise(bridgePoint.zy*2.3+nMacro*1.8);
          // 破除条石均匀排布感：加入宏观岁月斑驳与雨痕
          diffuseColor.rgb*=.86+.22*nMacro+.09*(nFine-.5);
          float stain=sin(bridgePoint.z*3.8+sin(bridgePoint.x*1.9))*.16+sin(bridgePoint.z*.87)*.20;
          float seam=.5+.5*sin(bridgePoint.z*1.81+sin(bridgePoint.z*2.7)*.7);
          float streak=smoothstep(.54,.94,seam)*(1.-smoothstep(7.5,12.2,bridgePoint.y+stain));
          float wet=max(1.-smoothstep(.48,3.1,bridgePoint.y+stain+nMacro*.8),.40*streak);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.42,.52,.47),wet);
          // 桥台接岸两端（z<30 或 z>46）及近水拱脚自然生出苍苔与接触暗化
          float abutment=max(1.-smoothstep(26.5,32.5,bridgePoint.z),smoothstep(43.5,49.8,bridgePoint.z));
          float mossBand=smoothstep(.44,.76,nMacro*.65+nFine*.35)*(abutment*(1.-smoothstep(4.,10.8,bridgePoint.y))+.75*(1.-smoothstep(1.2,5.6,bridgePoint.y)));
          vec3 mossCol=mix(vec3(.13,.21,.12),vec3(.23,.30,.17),nFine);
          diffuseColor.rgb=mix(diffuseColor.rgb,mossCol,clamp(mossBand*.68,0.,.68));
          // 拱顶檐下与桥基接触微暗化，增强石桥厚重感
          float rootAO=1.-.22*abutment*(1.-smoothstep(2.,9.,bridgePoint.y));
          diffuseColor.rgb*=rootAO;`)
        .replace('#include <opaque_fragment>',`outgoingLight+=waterCausticBounce(bridgePoint,normalize(bridgeNorm),11.4,.54)*diffuseColor.rgb;
          #include <opaque_fragment>`);
    };
    const hewn=['#8a9694','#aeb5ad','#899895','#a3aba7','#98a49e'].map(color=>{
        const stone=new T.MeshStandardMaterial({color,roughness:.86});
        // 世界坐标中的细云斑与浅凿痕保持米制比例，跨铺石、券石和栏板共用。
        stone.onBeforeCompile=shader=>{
            shader.vertexShader='varying vec3 hewnPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nhewnPoint=position;');
            shader.fragmentShader=`varying vec3 hewnPoint;
                float bridgeHash(vec3 a){a=fract(a*vec3(.1031,.11369,.13787));a+=dot(a,a.yxz+19.19);return fract((a.x+a.y)*a.z);}
                float bridgeNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
                    return mix(mix(mix(bridgeHash(i),bridgeHash(i+vec3(1,0,0)),f.x),mix(bridgeHash(i+vec3(0,1,0)),bridgeHash(i+vec3(1,1,0)),f.x),f.y),
                        mix(mix(bridgeHash(i+vec3(0,0,1)),bridgeHash(i+vec3(1,0,1)),f.x),mix(bridgeHash(i+vec3(0,1,1)),bridgeHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
                `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
                    vec3 q=hewnPoint;float cloudy=bridgeNoise(q*2.3),grit=bridgeNoise(q*37.);
                    float drag=dot(q,vec3(34.,21.,13.))+bridgeNoise(q*4.)*3.;
                    float cut=smoothstep(.69,.98,sin(drag))*(1.-smoothstep(.15,1.6,fwidth(drag)));
                    float bed=bridgeNoise(vec3(q.x*.78+q.z*.31,q.y*3.1+cloudy*.65,q.z*.44));
                    diffuseColor.rgb*=.71+.23*cloudy+.16*grit+.17*bed-.079*cut;
                    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.86,.96,.90),smoothstep(.42,.82,cloudy)*.55);`);
        };
        return stone;
    });
    const paving=hewn.map(stone=>{
        const flag=stone.clone();flag.onBeforeCompile=stone.onBeforeCompile;
        return rainStone(flag,true);
    });
    return {ash,hewn,paving,edge:hewn[1],dark:hewn[2]};
}
function arches(w,p){
    const points=[[start,-6.3],[mainSpan.z-mainSpan.half,-6.3]];
    for(let i=0;i<=72;i++)points.push(arc(mainSpan,i/72));
    points.push([mainSpan.z+mainSpan.half,-6.3],[end,-6.3]);
    for(let i=0;i<=64;i++){const z=end+(start-end)*i/64;points.push([z,bridgeLevel(z)-.15]);}
    const body=polygon(points);
    for(const z of eyes){
        const hole=new T.Path();hole.moveTo(z-1.36,8.55);hole.lineTo(z+1.36,8.55);
        for(let i=32;i>=0;i--)hole.lineTo(...eye(z,i/32));hole.closePath();body.holes.push(hole);
    }
    extrude(w,body,p.ash,center-half,center+half,.21);
    function ring(point,count,thick){
        for(let i=0;i<count;i++){
            const u=(i+.022)/count,v=(i+.978)/count,key=i===(count-1)/2;
            const outer=thick+(key?.095:0),mid=(u+v)/2;
            const shape=polygon([point(u,0),point(mid,0),point(v,0),point(v,outer),point(mid,outer),point(u,outer)]);
            for(const sign of [-1,1]){
                const x=center+sign*half,lip=.092+(key?.082:0);
                extrude(w,shape,p.hewn[(i*7+Math.floor(i/3))%5],Math.min(x-sign*.01,x+sign*lip),Math.max(x-sign*.01,x+sign*lip));
            }
        }
    }
    ring((u,d)=>arc(mainSpan,u,d),43,.49);
    for(const z of eyes){
        ring((u,d)=>eye(z,u,d),15,.22);
        for(const s of [-1,1]){
            const x=center+s*(half+.044);
            w.box(.12,.14,3.18,p.edge,V(x,8.49,z));
            for(const k of [-1,1])w.box(.13,.66,.21,p.dark,V(x,8.87,z+k*1.46));
        }
    }
    // 主券的拱脚略向海侧外撇，两道收进的条石压住基础。
    for(const k of [-1,1]){
        const z=mainSpan.z+k*(mainSpan.half+.56);
        for(const s of [-1,1]){
            const x=center+s*half;
            const buttress=polygon([[z-.77,.20],[z+.77,.20],[z+.54,5.21],[z-.54,5.21]]);
            extrude(w,buttress,p.ash,Math.min(x,x+s*.42),Math.max(x,x+s*.42),.22);
            w.box(.54,.20,1.42,p.dark,V(x+s*.16,5.23,z));
        }
    }
}
// 匾额嵌在主券拱顶与桥面之间，横排从右向左读。
function nameStone(w,p){
    const canvas=document.createElement('canvas');canvas.width=768;canvas.height=160;
    const c=canvas.getContext('2d');c.fillStyle='#657772';c.fillRect(0,0,768,160);
    c.strokeStyle='#b2b6a2';c.lineWidth=3;c.strokeRect(13,11,742,138);
    c.textAlign='center';c.textBaseline='middle';c.font='bold 110px "KaiTi","SimSun",serif';
    ['橋','潮','聽'].forEach((ch,i)=>{c.fillStyle='#384941';c.fillText(ch,194+i*190,83);
        c.fillStyle='#e1d9bb';c.fillText(ch,193+i*190,79);});
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    const inscription=new T.MeshStandardMaterial({map,roughness:.87,polygonOffset:true,polygonOffsetFactor:-1});
    for(const s of [-1,1]){
        const z=mainSpan.z,y=bridgeLevel(z)-.45,x=center+s*(half+.07);
        w.box(.19,.43,2.38,p.edge,V(x,y,z));
        const face=new T.PlaneGeometry(2.30,.39);w.add(face,inscription,V(x+s*.099,y,z),V(0,s*Math.PI/2,0));face.dispose();
    }
}
// 六面铺石沿横坡逐块放样，弯道沿中心线切线转弯，两端共享断面。
function block(w,mat,top,bottom,isFlag=false){
    const g=new T.BufferGeometry(),coords=[],uv=[],idx=[];
    const face=(a,b,c,d)=>{
        const k=coords.length/3;
        for(const p of [a,b,c,d])coords.push(p.x,p.y,p.z);
        uv.push(0,0,0,a.distanceTo(b)*.2,b.distanceTo(c)*.2,a.distanceTo(b)*.2,b.distanceTo(c)*.2,0);
        idx.push(k,k+1,k+2,k,k+2,k+3);
    };
    face(...top);
    if(isFlag)uv.splice(0,8,0,0,0,1,1,1,1,0);
    face(bottom[3],bottom[2],bottom[1],bottom[0]);
    for(let i=0;i<4;i++){const j=(i+1)%4;face(top[j],top[i],bottom[i],bottom[j]);}
    g.setAttribute('position',new T.Float32BufferAttribute(coords,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();w.add(g,mat);g.dispose();
}
const straight=z=>({x:center,y:bridgeLevel(z),z,nx:1,nz:0,w:width(z)});
function gardenSection(t){
    const v=shoreBend.getPointAt(t),dir=shoreBend.getTangentAt(t),len=Math.hypot(dir.x,dir.z);
    const angle=Math.atan2(-dir.x,dir.z)*smooth(t,0,.2);
    return {x:v.x,y:v.y,z:v.z,nx:Math.cos(angle),nz:Math.sin(angle),w:1.71-.33*t};
}
function at(s,u,dy){return V(s.x+s.nx*u,s.y+dy,s.z+s.nz*u);}
function slab(w,mat,a,b,left,right,top,bottom){
    const corners=[at(a,a.w*left,top),at(b,b.w*left,top),at(b,b.w*right,top),at(a,a.w*right,top)];
    block(w,mat,corners,corners.map((p,i)=>V(p.x,bottom(p,i<2?[a,b][i]:[b,a][i-2]),p.z)));
}
function pave(w,p,sections,land,isApproach){
    for(let i=1;i<sections.length;i++){
        const a=sections[i-1],b=sections[i],cross=[-1,-.85,i%2?-.43:-.15,i%2?.13:.42,.85,1];
        slab(w,p.ash,a,b,-1,1,-.018,(pt,s)=>isApproach?Math.min(s.y-.28,land(pt.x,pt.z)-.20):s.y-.23);
        for(let j=1;j<cross.length;j++){
            const l=cross[j-1]+.0016,r=cross[j]-.0016,mat=p.paving[(j===1||j===5)?1:(i*13+j*7+Math.floor(i/4))%5];
            // 一厘米的降缝露出衬石，海雾远景里保持完整轮廓。
            const upper=[at(a,a.w*l,0),at(b,b.w*l,0),at(b,b.w*r,0),at(a,a.w*r,0)];
            for(const k of [1,2])upper[k].lerp(upper[k===1?0:3],.019);
            block(w,mat,upper,upper.map(q=>q.clone().add(V(0,-.086,0))),true);
        }
    }
}
function parapets(w,p){
    const nodes=Array.from({length:12},(_,i)=>27.8+i*2.03);
    for(const sign of [-1,1]){
        const x=center+sign*(half-.17);
        for(const [i,z] of nodes.entries()){
            if(i>0&&i<nodes.length-1){
                const y=bridgeLevel(z);
                w.box(.45,.16,.46,p.dark,V(x,y+.08,z));
                w.box(.31,.88,.31,p.edge,V(x,y+.57,z));
                w.box(.39,.13,.39,p.dark,V(x,y+1.015,z));
                const bud=new T.LatheGeometry([[.143,0],[.17,.07],[.145,.18],[.102,.24],[.055,.28],[0,.34]].map(q=>new T.Vector2(...q)),36);
                const vertices=bud.attributes.position;
                for(let j=0;j<vertices.count;j++){
                    const u=vertices.getX(j),h=vertices.getY(j),v=vertices.getZ(j);
                    const petal=1+.095*Math.cos(6*Math.atan2(u,v))*Math.sin(Math.PI*h/.34);
                    vertices.setXYZ(j,u*petal,h,v*petal);
                }
                bud.computeVertexNormals();
                w.add(bud,p.edge,V(x,y+1.08,z));bud.dispose();
            }
            if(!i)continue;
            const a=nodes[i-1]+.16,b=z-.16,ya=bridgeLevel(a),yb=bridgeLevel(b);
            const profile=(v,h)=>[a+(b-a)*v,ya+(yb-ya)*v+h];
            const rail=polygon([profile(0,.16),profile(1,.16),profile(1,.88),profile(0,.88)]);
            // 壶门形透空栏板，孔缘在逆光下投影到铺石上。
            const cut=new T.Path();cut.moveTo(...profile(.11,.34));cut.lineTo(...profile(.89,.34));cut.lineTo(...profile(.89,.51));
            cut.bezierCurveTo(...profile(.72,.51),...profile(.80,.67),...profile(.62,.65));
            cut.quadraticCurveTo(...profile(.53,.66),...profile(.50,.73));
            cut.quadraticCurveTo(...profile(.47,.66),...profile(.38,.65));
            cut.bezierCurveTo(...profile(.20,.67),...profile(.28,.51),...profile(.11,.51));cut.closePath();rail.holes.push(cut);
            extrude(w,rail,p.dark,x-.10,x+.10);
            extrude(w,polygon([profile(0,.84),profile(1,.84),profile(1,.96),profile(0,.96)]),p.edge,x-.145,x+.145);
        }
    }
}
function entranceLights(w,m,p){
    for(const z of [27.8,50.13])for(const s of [-1,1]){
        const x=center+s*(width(z)-.15),y=bridgeLevel(z);
        w.box(.54,.14,.55,p.dark,V(x,y+.07,z));
        w.cyl(.13,.24,1.48,p.edge,V(x,y+.88,z),8);
        w.cyl(.32,.17,.14,m.bronze,V(x,y+1.68,z),6);
        w.cyl(.249,.225,.48,m.light,V(x,y+1.98,z),6);
        for(let i=0;i<6;i++){
            const a=i*Math.PI/3,dx=Math.sin(a),dz=Math.cos(a);
            w.beam(V(x+.225*dx,y+1.73,z+.225*dz),V(x+.249*dx,y+2.23,z+.249*dz),.021,m.bronze);
        }
        w.cyl(.14,.39,.19,m.dark,V(x,y+2.30,z),6);
        w.cyl(.022,.10,.17,m.bronze,V(x,y+2.48,z),8);
    }
}
export function buildTideBridge(w,m,ground,island){
    const p=palette(m),ray=new T.Raycaster(),down=V(0,-1,0);
    const shore=new T.Mesh(island.geometry,new T.MeshBasicMaterial({side:T.DoubleSide}));
    shore.position.set(island.x,island.y,island.z);shore.scale.set(island.r*island.wide,island.h,island.r);shore.updateMatrixWorld();
    function land(x,z){
        if(z<40)return ground(x,z);
        ray.set(V(x,24,z),down);return ray.intersectObject(shore)[0]?.point.y??-6;
    }
    arches(w,p);nameStone(w,p);
    for(const [a,b,approach] of [[25.4,start,true],[start,end,false],[end,58,true]]){
        const rows=Math.ceil((b-a)/.87);
        pave(w,p,Array.from({length:rows+1},(_,i)=>straight(a+(b-a)*i/rows)),land,approach);
    }
    pave(w,p,Array.from({length:18},(_,i)=>gardenSection(i/17)),land,true);
    // 护岸的翼墙随引道张开，压顶逐段降低，末端隐入草坡。
    for(const [a,b,reverse] of [[25.48,start,true],[end,55.9,false]]){
        const count=Math.ceil((b-a)/.66);
        for(let i=0;i<count;i++){
            const pa=straight(a+(b-a)*i/count),pb=straight(a+(b-a)*(i+1)/count);
            for(const sign of [-1,1]){
                const crown=(s,f)=>s.y+.10+.51*(reverse?f:1-f);
                const edge=(s,f,outer)=>{const v=at(s,sign*(s.w+(outer?.29:-.055)),0);v.y=crown(s,f);return v;};
                const top=[edge(pa,i/count,false),edge(pb,(i+1)/count,false),edge(pb,(i+1)/count,true),edge(pa,i/count,true)];
                if(sign<0)top.reverse();
                block(w,p.ash,top,top.map(v=>V(v.x,Math.min(v.y-.66,land(v.x,v.z)-.25),v.z)));
                const cap=top.map(v=>v.clone().add(V(0,.065,0)));
                block(w,p.edge,cap,top);
            }
        }
    }
    parapets(w,p);entranceLights(w,m,p);shore.material.dispose();
}

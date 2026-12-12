import * as T from 'three';
import {noise,smooth} from './strata-noise.js';
import {ascentSample} from './mountain-ascent.js';

// 每座殿的外缘分别沿岩肩取点。殿前正中的两点对齐仪阶尽头。
const rims=[
    [[-8.9,-7.15],[-3.2,-7.65],[3.8,-7.35],[8.55,-6.85],[9.37,-3.2],[9.10,1.7],[9.46,4.55],[8.30,6.56],[5.0,7.13],[2.20,7.80],[-2.20,7.80],[-5.2,7.46],[-8.12,7.15],[-9.31,5.52],[-9.17,2.02],[-9.48,-2.02]],
    [[-2.65,-5.08],[.33,-5.51],[2.69,-4.76],[2.80,-1.86],[2.66,1.50],[2.88,3.75],[1.86,4.94],[-.64,5.20],[-2.52,4.49],[-2.74,2.11],[-2.89,-1.13]],
    [[-2.55,-4.82],[.52,-5.27],[2.34,-4.64],[2.87,-3.15],[2.80,.48],[2.68,2.57],[2.20,4.66],[.35,5.49],[-1.97,5.03],[-2.82,3.64],[-2.60,1.32],[-2.77,-2.13]]
];
const mix=T.MathUtils.lerp;
const facing=new T.MeshStandardMaterial({vertexColors:true,roughness:.92});
facing.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 blockPos;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nblockPos=position;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
        varying vec3 blockPos;
        float fleck(vec3 p){p=fract(p*.1031);p+=dot(p,p.zxy+33.33);return fract((p.x+p.z)*p.y);}
        float weather(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          vec4 a=vec4(fleck(i),fleck(i+vec3(1,0,0)),fleck(i+vec3(0,1,0)),fleck(i+vec3(1,1,0)));
          vec3 j=i+vec3(0,0,1);vec4 b=vec4(fleck(j),fleck(j+vec3(1,0,0)),fleck(j+vec3(0,1,0)),fleck(j+vec3(1,1,0)));
          vec4 v=mix(a,b,f.z);return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
          float strata=weather(blockPos*vec3(4.1,13.,4.1)),wash=weather(blockPos*vec3(1.1,.39,1.1));
          float grain=weather(blockPos*48.)-.5;
          diffuseColor.rgb*=.75+.28*wash+.22*strata+.15*grain*(1.-smoothstep(.007,.032,length(fwidth(blockPos))));
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.66,.76,.61),.48*smoothstep(.48,.77,wash));`);
};
const mortar=new T.MeshStandardMaterial({color:'#716e5f',roughness:1});
// 露出岩面的每段墙单独放样；石块下缘跨入岩面，让落脚处保留错槎。
function ashlar(world,ring,starts,top){
    const pos=[],colors=[],indices=[],shades=['#aaa38f','#969587','#908e80','#a39b88','#989b92'].map(c=>new T.Color(c));
    function stone(a,b,low,high,seed){
        const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
        const tx=dx/length,tz=dz/length,grit=noise(a.x*2.4,a.z*1.7,seed);
        const color=shades[Math.min(4,Math.floor(grit*5))],base=pos.length/3;
        const face=[[.022,low+.048],[.012,high-.053],[.058,high-.006],[length-.067,high],[length-.018,high-.038],[length-.022,low+.04],[length-.074,low],[.086,low+.006]];
        for(const [inset,depth,light] of [[.026,.051+.031*grit,1],[0,.031,.93],[0,-.071,.76]]){
            for(const [u,y] of face){
                const k=mix(u,length*.5,inset),v=mix(y,(low+high)*.5,inset);
                pos.push(a.x+tx*k+tz*depth,v,a.z+tz*k-tx*depth);
                colors.push(color.r*light,color.g*light,color.b*light);
            }
        }
        for(let i=1;i<7;i++)indices.push(base,base+i,base+i+1);
        for(let i=0;i<8;i++)for(let j=0;j<2;j++){
            const n=base+j*8+i,q=base+j*8+(i+1)%8;
            indices.push(q,n,n+8,q,n+8,q+8);
        }
    }
    for(let side=0;side<starts.length;side++){
        const first=starts[side],end=starts[side+1]??ring.length,n=end-first;
        for(let row=0;row<7;row++){
            const high=top-.12-row*.31,low=high-.292;
            let j=0;
            while(j<n){
                const a=ring[first+j],variation=noise(a.x*.8,a.z*.8,3.7*row);
                const take=(j===0&&row%2)?1:2+Number(variation>.60);
                const k=Math.min(n,j+take),b=ring[(first+k)%ring.length];
                if(high>.025+Math.min(a.crown,b.crown)&&Math.hypot(a.x-b.x,a.z-b.z)>.16){
                    stone(a,b,low,high,row+5);
                }
                j=k;
            }
        }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);
    const flat=g.toNonIndexed();flat.computeVertexNormals();world.add(flat,facing);flat.dispose();g.dispose();
}
function emit(world,material,pos,uv,index,faceted=false){
    let g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);
    if(faceted){const flat=g.toNonIndexed();g.dispose();g=flat;}
    g.computeVertexNormals();world.add(g,material);g.dispose();
}
// 岩趾在下坡面伸出，在上山石阶与庭院门口内收。
export function buildHallTerrace(world,m,ground,site,id){
    const rim=rims[id].map(([x,z])=>[site.x+x*(id===0?1+.36*smooth(2.3,7.85,Math.abs(x)):1),site.z+z]);
    const top=site.y+.015,ring=[],rock=[],rockUV=[],rockIdx=[],wall=[],wallUV=[],wallIdx=[];
    let run=0;const starts=[];
    for(let i=0;i<rim.length;i++){
        starts.push(ring.length);
        const a=rim[i],b=rim[(i+1)%rim.length],span=Math.hypot(b[0]-a[0],b[1]-a[1]),count=Math.ceil(span/.43);
        for(let j=0;j<count;j++){
            const x=mix(a[0],b[0],j/count),z=mix(a[1],b[1],j/count);
            const dx=x-site.x,dz=z-site.z,len=Math.hypot(dx,dz),ox=dx/len,oz=dz/len;
            const bank=ground(x+ox*.25,z+oz*.25);
            const joint=noise(x*.43,z*.36,19+id),stratum=noise(x*.23,z*.20,35);
            const drop=Math.max(.24,top-bank);
            const crown=top-Math.min(drop+.08,.20+2.25*smooth(.28,.76,stratum)+.19*joint);
            const breadth=Math.min(2.85,.45+.41*drop)*(.65+.68*stratum);
            const path=ascentSample(x+ox*breadth,z+oz*breadth);
            const open=smooth(-.3,1.30,path.d-path.w);
            const reach=breadth*(.11+.89*open);
            const ridge=(f,y)=>{
                const xx=x+ox*reach*f,zz=z+oz*reach*f;
                const slope=ascentSample(xx,zz);
                if(f>.2&&slope.d<slope.w+.12)y=Math.min(y,slope.y-.31);
                return [xx,y,zz];
            };
            const toe=ridge(1.12,0);toe[1]=Math.min(crown-.24,ground(toe[0],toe[2])-.29);
            const depth=Math.max(.16,crown-toe[1]);
            const levels=[ridge(-.08,crown+.025),ridge(.20+.14*joint,crown-.08-.10*joint),
                ridge(.53+.15*stratum,crown-depth*(.31+.11*joint)),ridge(.45+.18*joint,crown-depth*.57),
                ridge(.82+.16*joint,crown-depth*.66-.05),toe];
            ring.push({x,z,crown});const along=run+span*j/count;
            wall.push(x,top,z,x-ox*reach*.06,crown-.09,z-oz*reach*.06);wallUV.push(along,drop,along,.12);
            for(const [xx,yy,zz] of levels){rock.push(xx,yy,zz);rockUV.push(along,yy);}
        }
        run+=span;
    }
    // 最后一段复用首断面的实际位置，同时延续墙石的纹理坐标。
    wall.push(...wall.slice(0,6));wallUV.push(run,wallUV[1],run,.12);
    for(let i=0;i<ring.length;i++){
        const w=i*2,r=i*6,q=(i+1)%ring.length*6;
        wallIdx.push(w,w+2,w+1,w+2,w+3,w+1);
        for(let j=0;j<5;j++)rockIdx.push(r+j,q+j,r+j+1,q+j,q+j+1,r+j+1);
    }
    emit(world,mortar,wall,wallUV,wallIdx);ashlar(world,ring,starts,top);emit(world,m.rock,rock,rockUV,rockIdx,true);
    const cap=[site.x,top,site.z],uv=[0,0],idx=[];
    for(const [x,z] of rim){cap.push(x,top,z);uv.push(x*.35,z*.35);}
    for(let i=0;i<rim.length;i++)idx.push(0,1+(i+1)%rim.length,i+1);
    emit(world,m.trim,cap,uv,idx);
    // 开口两旁与侧面凹槽的承重压石，留出自然岩冠显露的区段。
    for(let i=0;i<ring.length;i+=2){
        const a=ring[i],b=ring[(i+2)%ring.length],midX=(a.x+b.x)/2,midZ=(a.z+b.z)/2;
        const gap=top-wall[i*6+4];
        if(gap<.73||noise(midX*.40,midZ*.42,30)<.44)continue;
        const angle=Math.atan2(b.x-a.x,b.z-a.z),length=Math.hypot(b.x-a.x,b.z-a.z);
        world.box(.32,.13,length*.976,m.trim,new T.Vector3(midX,top-.06,midZ),angle);
    }
}

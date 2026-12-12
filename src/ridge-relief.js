import * as T from 'three';
import {noise,randomSource,smooth} from './strata-noise.js';

// 山脉由分水岭、偏置侧脊和冲沟共同定高。只在有塔的几米基座处找平。
export function distantMassif(cx,cz,R,H,seed,tower){
    const rng=randomSource(56377+seed*9721),pos=[],colors=[],idx=[];
    const yaw=seed===37?-.56:seed===53?.57:(rng()-.5)*.86,cs=Math.cos(yaw),sn=Math.sin(yaw);
    const N=seed<80?202:148,M=seed<80?138:96,rock=new T.Color(),shade=new T.Color('#253d4b'),sunlit=new T.Color('#a6a18a'),pine=new T.Color('#224438');
    const crests=[[0,0,1,.50,.34,0]];
    for(let i=-4;i<=4;i++){
        if(!i)continue;
        const x=i*.42+(rng()-.5)*.32,z=.39*Math.sin(3*x+seed)+.28*(rng()-.5);
        const strength=(.52+.49*rng())*(1-.08*Math.abs(i));
        crests.push([x,z,strength,.26+.48*rng(),.23+.27*rng(),rng()-.5]);
        crests.push([x+.21,z+.38+rng()*.2,strength*(.52+.34*rng()),.22+.18*rng(),.28+rng()*.27,rng()-.5]);
    }
    function peakHeight(x,z){
        const warp=noise(x*2.1,z*2.4,seed)-.5, warp2=noise(x*5+31,z*4.2,seed+8)-.5;
        const u=x+.29*warp+.097*warp2,v=z+.32*(noise(x*1.84,z*2.7,seed+14)-.5);
        let y=0;
        for(const [a,b,h,rx,rz,k] of crests){
            const dx=(u-a+(v-b)*k)/rx,dz=(v-b-.17*Math.sin(u*4+seed))/rz;
            const d=Math.max(Math.abs(dx),Math.abs(dz),.74*Math.abs(dx+.9*dz),.67*Math.abs(dx-1.28*dz));
            const ridge=h/(1+.70*Math.pow(d,1.32))+.06*h*Math.max(0,1-3.5*Math.abs(dx+.22*dz));
            y=Math.max(y,ridge);
        }
        const fold=1-Math.abs(2*noise(u*6.2+v*2.5,v*1.76,seed+83)-1);
        const erosion=noise(u*12+v*4.8,v*3.14,seed+3);
        const teeth=noise(u*26,v*22,seed+59);
        y+=.21*warp2+.115*(erosion-.5)+.056*(teeth-.5)-.105*fold*fold;
        y+=.024*Math.tanh(3*Math.sin(y*23+u*4.1+v*1.7));
        const edge=(1-smooth(1.41,2.14,Math.abs(x)))*(1-smooth(.85,1.49,Math.abs(z)));
        return -6+(H+6)*edge*y;
    }
    for(let j=0;j<=M;j++)for(let i=0;i<=N;i++){
        const u=(i/N-.5)*4.32,v=(j/M-.5)*3.02;
        const dx=R*(cs*u-sn*v),dz=R*(sn*u+cs*v),r=Math.hypot(dx,dz);
        let y=peakHeight(u,v);
        if(tower){
            const rough=noise(u*5+v*.8,v*4,seed+3)-.5;
            const crown=H-.5-1.98*Math.max(0,r-4.3)+12*rough*smooth(3.,10.,r);
            y=T.MathUtils.lerp(H-.45,Math.max(y,crown-24*smooth(6,18,r)),smooth(4.4,7.2,r));
        }
        // 两片错断的倾斜山肩顺走向消退，避开塔基。脊槽延伸至下部碎石坡。
        const cut=tower?smooth(4.8,9.,r):1;
        const strike=dx*.87+dz*.43+(noise(u*4.1,v*3.9,seed+9)-.5)*3.2;
        const spine=noise(strike*.195,dz*.047,seed+5);
        if(tower&&r<34){
            const sign=seed===23?1:-1;
            const rib=(x,z,w,l,drop)=>{
                const a=(strike*sign-x)/w,b=(dz-z+dx*.28*sign)/l;
                const t=Math.hypot(a,b);
                const sky=H-drop+.27*dx*sign-.53*dz+4.9*(spine-.5);
                return sky-4.3*t-19*smooth(.56,1.11,t)-49*smooth(.8,1.78,t);
            };
            const crag=Math.max(rib(-5.8,8.,6.,11.,9.),rib(9.6,6.3,5.8,13.,13.),
                rib(-14,3.,6.,10.,19.),rib(4.,14.,5.6,8.6,24.));
            y+=Math.max(0,crag-y)*cut*(1-smooth(23,33,r));
        }
        const talus=smooth(2,23,y)*cut;
        const shear=(y-.29*dx+.14*dz+4.3*spine)/7.6;
        const slab=shear-Math.floor(shear);
        const rift=1-smooth(.01,.11,Math.abs(spine-.46));
        y+=talus*(4.6*(smooth(.26,.73,slab)-slab)+6.2*(spine-.53)-3.8*rift);
        // 对望的远崖切出纵向劈面，塔座仍保持平整。
        const seam=(strike+.26*dz)/9.4+.043*spine;
        const chisel=seam-Math.round(seam);
        const chip=Math.max(0,1-Math.abs(chisel)*(chisel<0?3.2:7.4));
        y+=talus*((.18-chip)*(4.6+4*noise(u*5,v*3,seed+47)) + 2.8*(smooth(.45,.62,slab)-slab));
        const flake=noise(dx*.39,dz*.29,seed+15);
        const eroded=noise(dx*.64+.12*dz,dz*.68,seed+23);
        y+=talus*(2.75*(flake-.5)+1.65*(eroded-.5));
        const lift=smooth(6,36,y)*(tower?smooth(4.8,12,r):1);
        const blade=(noise(u*3.2,v*4.5,seed+8)-.5)*.17;
        const slant=(noise(u*.9,v*1.8,seed+61)-.5)*.27;
        pos.push(cx+dx+R*(slant+blade)*lift+(flake-.5)*talus*1.7,y,cz+dz+(R*blade*.6+1.3*(eroded-.5))*lift);
        const k=j*(N+1)+i;
        if(i<N&&j<M)idx.push(k,k+N+1,k+1,k+1,k+N+1,k+N+2);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
    for(let i=0;i<pos.length/3;i++){
        const x=pos[3*i],y=pos[3*i+1],z=pos[3*i+2],up=g.attributes.normal.getY(i);
        const fissure=noise(x*.168+y*.023,z*.124,seed);
        const weather=noise(x*.083,z*.11,seed+19);
        const growth=smooth(.18,.92,up+.54*(weather-.5))*(1-smooth(48,88,y));
        rock.copy(shade).lerp(sunlit,.24+.37*weather+.21*fissure).lerp(pine,.83*growth);
        const xx=i%(N+1),zz=Math.floor(i/(N+1));
        let hollow=0;
        if(xx>3&&zz>3&&xx<N-3&&zz<M-3){
            for(const step of [3,3*N+3])hollow+=pos[3*(i+step)+1]+pos[3*(i-step)+1]-2*y;
        }
        rock.multiplyScalar((.68+.54*smooth(.17,.78,fissure))*(1-.52*smooth(.4,15,hollow)));
        colors.push(rock.r,rock.g,rock.b);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    return g;
}

// 叠加世界空间的裂隙、背阴色与潮线。使用三维坐标连续跨越山体分块。
export function dressRock(mat,soil){
    const enrich=mat.onBeforeCompile;
    mat.onBeforeCompile=function(shader,renderer){
        enrich.call(this,shader,renderer);
        shader.uniforms.rootBeds={value:soil};
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
            uniform sampler2D rootBeds;
            float bedHash(vec2 p){
                vec3 a=fract(p.xyx*vec3(.1031,.11369,.13787));
                a+=dot(a,a.yzx+19.19);return fract((a.x+a.y)*a.z);
            }
            float bedNoise(vec2 p){
                vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
                return mix(mix(bedHash(i),bedHash(i+vec2(1.,0.)),u.x),
                    mix(bedHash(i+vec2(0.,1.)),bedHash(i+1.),u.x),u.y);
            }`)
            .replace('#include <color_fragment>',`#include <color_fragment>
            {vec3 q=terrainPosition;
            vec2 face=vec2(q.x+.63*q.z-.19*q.y,q.y*.31+.1*q.z);
            float fault=bedNoise(face*.21);
            float cuts=bedNoise(.85*face+fault*.91);
            float strata=bedNoise(vec2(face.x*.16,q.y*.61+fault-.081*q.x));
            float split=abs(cuts-.48);
            float fiss=1.-smoothstep(.012,.049+fwidth(cuts),split);
            float wet=1.-smoothstep(.5,2.6+fault,q.y);
            float patina=smoothstep(.38,.78,bedNoise(q.xz*.23+.12*q.y)+.28*(cuts-.5)+.34*terrainNormal.y);
            vec3 mineral=mix(vec3(.52,.78,.87),vec3(1.12,1.04,.93),smoothstep(.15,.84,fault+.28*strata));
            mineral=mix(mineral,vec3(.44,.66,.45),patina*.78*smoothstep(1.,4.,q.y));
            vec2 root=texture2D(rootBeds,(q.xz+vec2(110.25,90.25))/192.).rg;
            float grove=root.r*(1.-smoothstep(1.,4.5,abs(q.y-root.g*100.)));
            float damp=smoothstep(.34,.81,.31*patina+.45*strata+.26*cuts+.24*terrainNormal.y);
            mineral*=mix(vec3(1.),vec3(.33,.56,.31),min(1.,grove*.85+damp*.29));
            diffuseColor.rgb*=mineral*(.77+.45*strata)*(1.-.38*fiss)*(1.-.46*wet);}`);
    };
    mat.customProgramCacheKey=()=> 'coastal-cliff-05';
}

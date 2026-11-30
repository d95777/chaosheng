import * as T from 'three';
import {V} from './world.js';

const tau=2*Math.PI;
const teal=new T.Color('#174f58'),jade=new T.Color('#489d99'),night=new T.Color('#203e56'),
    pearl=new T.Color('#c5c5a0'),horn=new T.Color('#b99662'),ivory=new T.Color('#ead7a0'),ochre=new T.Color('#856140');
function grid(world,material,rows,cols,sample){
    const pos=[],colors=[],uv=[],idx=[];
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
        const [p,c]=sample(j/rows,i/cols);pos.push(p.x,p.y,p.z);colors.push(c.r,c.g,c.b);uv.push(j/rows,i/cols);
        if(j<rows&&i<cols){const k=j*(cols+1)+i;idx.push(k,k+cols+1,k+1,k+1,k+cols+1,k+cols+2);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(idx);g.computeVertexNormals();world.add(g,material);g.dispose();
}
// 同一段角床属于头部网格；角鞘从额脊抬起后的截面继续生长。
export function raiseHornBed(x,a,p){
    if(x<10.8||x>17.1)return p;
    const side=Math.cos(a)>0?1:-1,latitude=side>0?Math.atan2(Math.sin(a),Math.cos(a)):Math.atan2(Math.sin(a),-Math.cos(a));
    const dx=x-13.52,sy=(latitude-.83+.025*dx)/.343;
    const wx=dx-.37*sy,sx=wx/(wx>0?3.18:2.28),r=Math.hypot(sx,sy);
    if(r>=1)return p;
    const t=(1-r)/.42;
    const rise=t<=1?.38*t*t:.38+.45*(1-Math.exp(-1.8*(t-1)));
    p.y+=Math.sin(latitude)*rise;p.z+=side*Math.cos(latitude)*rise;
    return p;
}
export function sculptKun(w,swimming,flank){
    const make=(roughness,specularIntensity,tissue)=>swimming(new T.MeshPhysicalMaterial({
        vertexColors:true,side:T.DoubleSide,roughness,specularIntensity,ior:1.39}),null,false,tissue);
    const ivoryMat=make(.79,.32,'horn'),membrane=make(.89,.16,'fin'),scaleMat=make(.94,.18,'hide');
    const crown=make(.78,.36,'horn');crown.name='额骨金角';
    function spine(points,radius,flatten=1,pale=true,isHorn=false){
        const curve=new T.CatmullRomCurve3(points),n=56,frames=curve.computeFrenetFrames(n,false);
        grid(w,isHorn?crown:ivoryMat,n,26,(t,v)=>{
            const j=Math.round(t*n),a=tau*v,r=(.014+radius*(1-t)**.77)*(1+.072*Math.sin(t*82-.8*Math.cos(a))*(1-t));
            const p=curve.getPointAt(t).addScaledVector(frames.normals[j],r*flatten*Math.cos(a)).addScaledVector(frames.binormals[j],r*Math.sin(a));
            const c=(pale?horn:teal).clone().lerp(pale?ivory:pearl,.12+.75*t);
            c.multiplyScalar(.87+.13*Math.sin(a*7+.58*t)+.10*Math.sin(t*82)*(1-t));
            return [p,c];
        });
    }
    // 每条经线由头皮上的额脊出发，沿同一曲面转入角鞘。足部没有封口或套环。
    function foreheadHorn(side){
        const skull=(x,a)=>flank(x,side>0?a:Math.PI-a,true);
        const at=(x,y,z)=>V(x,y,side*z);
        const path=new T.CatmullRomCurve3([at(11.65,5.92,4.92),at(9.5,6.82,5.27),at(7,8.08,5.57),at(5.3,9.94,5.56)]);
        const axis=path.getTangentAt(0),center=skull(13.52,.83);
        const turn=new T.Quaternion(),base=.86;
        const foot=(a,r)=>{
            const c=Math.cos(a),s=Math.sin(a);
            const dx=r*(c*(c>0?3.18:2.28)+.37*s);
            return skull(13.52+dx,.83+r*.343*s-.025*dx);
        };
        function bed(a,t){
            const r=1-.42*t;
            const p=foot(a,r),latitude=.83+r*.343*Math.sin(a)-.025*(p.x-13.52);
            const height=.38*t*t-.019;
            p.y+=Math.sin(latitude)*height;p.z+=side*Math.cos(latitude)*height;
            return p;
        }
        grid(w,crown,96,80,(along,v)=>{
            const t=.17+.83*along;
            const a=tau*v,outer=foot(a,1),radial=outer.clone().sub(center);
            radial.addScaledVector(axis,-radial.dot(axis)).normalize();
            const groove=Math.cos(9*a+.60*Math.sin(3*a))+.42*Math.cos(17*a-1.4);
            const ring=(u)=>{
                const tangent=path.getTangentAt(u);
                const n=radial.clone().applyQuaternion(turn.setFromUnitVectors(axis,tangent));
                const radius=(.004+base*(1-u)**.79)*(1+.042*groove*(1-u));
                return path.getPointAt(u).addScaledVector(n,radius);
            };
            let p;
            if(t<.47){
                const u=(t-.17)/.30,A=1-u,end=ring(0),endTangent=ring(.012).sub(end).normalize();
                const first=bed(a,1),inward=first.clone().sub(bed(a,.99)).multiplyScalar(45);
                const c1=first.clone().add(inward),c2=end.clone().addScaledVector(endTangent,-1.02);
                p=first.multiplyScalar(A**3).addScaledVector(c1,3*A*A*u)
                    .addScaledVector(c2,3*A*u*u).addScaledVector(end,u**3);
            }else p=ring((t-.47)/.53);
            const pigment=teal.clone().lerp(ochre,T.MathUtils.smoothstep(t+.055*Math.sin(a*3),.17,.56))
                .lerp(ivory,.62*T.MathUtils.smoothstep(t,.42,1)).multiplyScalar(.96+.035*groove);
            return [p,pigment];
        });
    }
    // 鳍条和两侧的鳍膜共用相同的弧线，扇面在每两根骨条之间内收。
    function fan(rays,scallop,tint){
        const curves=rays.map(points=>new T.CatmullRomCurve3(points));
        for(let k=0;k<curves.length-1;k++){
            grid(w,membrane,32,18,(t,u)=>{
                const valley=Math.sin(u*Math.PI),along=t*(1-scallop*valley*t*t);
                const a=curves[k].getPointAt(along),b=curves[k+1].getPointAt(along);
                const p=a.lerp(b,u);p.y+=.28*valley*Math.sin(t*Math.PI)+.13*Math.sin(u*18+t*4)*valley*t;
                const r=Math.min(u,1-u),ribs=Math.exp(-r*25)+.22*Math.pow(.5+.5*Math.cos(24*Math.PI*u+.4*Math.sin(t*8)),6);
                const c=night.clone().lerp(tint,.30+.48*t).lerp(jade,.19*Math.sin(Math.PI*t));
                c.lerp(pearl,Math.min(.72,ribs*.31+.17*Math.max(0,(t-.91)/.09)));
                return [p,c];
            });
        }
        rays.forEach((ray,i)=>spine(ray,i===0?.19:.105,.82,false));
    }
    const gillShade=new T.Color('#3c504f'),gillLight=new T.Color('#70817a');
    for(const s of [-1,1]){
        const curve=coords=>coords.map(([x,y,z])=>V(x,y,z*s));
        foreheadHorn(s);
        spine(curve([[11.61,5.89,4.88],[11.40,6.83,4.98],[11.68,7.90,4.77],[11.20,8.75,4.59]]),.39,.84,true,true);
        spine(curve([[9.59,6.81,5.25],[8.16,6.99,5.93],[6.03,7.28,7.02],[4.94,8.27,7.32]]),.40,.82,true,true);
        // 三层鳃盖以实际体表为底，后缘向外翻起。色带沿每片鳃盖的唇缘走向。
        for(let j=0;j<3;j++){
            grid(w,scaleMat,30,30,(v,u)=>{
                const bulge=Math.sin(Math.PI*v)**.63;
                const x=9.58-j*1.44+1.05*(v-.5)-u*(1.08+2.45*bulge);
                const a=-.17+v*(1.25-.08*j);
                const p=flank(x,s>0?a:Math.PI-a),lift=.07+.17*bulge+.53*u*u*bulge-.28*(1-u)**2;
                p.z+=s*lift*Math.cos(a);p.y+=lift*Math.sin(a);
                const c=gillShade.clone().lerp(gillLight,.13+.48*v).lerp(ochre,(.35+.11*bulge)*T.MathUtils.smoothstep(u,.78,1.));
                return [p,c];
            });
        }
        // 鳞列沿肩部向尾柄收束，每片鳞的前缘埋入体表，后缘抬起。
        for(let row=0;row<3;row++)for(let j=0;j<11-row;j++){
            const root=6.9-j*1.92-row*.92,latitude=.31+row*.29+.046*Math.sin(j*.55+row);
            const length=2.15+.42*Math.cos(j*.44-row),width=.16+.033*Math.sin(j*.84);
            grid(w,scaleMat,13,10,(v,u)=>{
                const arch=Math.sin(Math.PI*v)**.64,w=2*u-1;
                const a=latitude+w*width*(.035+.965*arch);
                const p=flank(root-length*v,s>0?a:Math.PI-a);
                const lift=-.07+.12*v+.18*arch*(1-w*w);
                p.z+=s*lift*Math.cos(a);p.y+=lift*Math.sin(a);
                const edge=T.MathUtils.smoothstep(v+.20*Math.abs(w),.89,1.03);
                const col=teal.clone().lerp(jade,.09+.20*arch*(1-w*w)).lerp(ochre,.29*edge);
                return [p,col];
            });
        }
        // 面颊的外轮廓由鬃束构成，胸鳍从其后的肩部伸出。
        // 尾柄展开成多叶长尾，在原有承重尾鳍后方形成第二层扇面。
        fan([
            curve([[-24,.85,1.1],[-26.4,1.55,5.8],[-30.4,1.85,11.4],[-34.2,1.90,16.3],[-38.6,3.15,19.6]]),
            curve([[-24.5,.83,1.0],[-27.5,1.43,5.4],[-31.9,1.18,10.1],[-37.7,.62,13.6],[-41.5,1.1,14.8]]),
            curve([[-25,.81,.87],[-27.8,1.15,4.3],[-32.7,.69,7.6],[-37.2,-.45,9.0],[-39.2,-.45,9.6]]),
            curve([[-25.4,.84,.7],[-28.3,1.02,3.4],[-31.5,.5,4.75],[-34.7,-.34,4.65]])
        ],.27,jade);
    }
    // 背帆的三道高峰依次降低，形成一条连续的脊线。
    for(const [x,height,length] of [[.3,3.38,8.6],[-6.8,2.58,6.8],[-12.5,1.58,4.7]]){
        const rays=[];
        for(let j=0;j<5;j++){
            const u=j/4,bx=x-length*u,base=flank(bx,Math.PI*.5),h=height*(1-.82*u);
            rays.push([base.clone().add(V(0,-.18,0)),base.clone().add(V(-.30*length,.44*h,.09)),
                base.clone().add(V(-.64*length,.85*h,.23)),base.clone().add(V(-.92*length,h,.42-.38*u))]);
        }
        fan(rays,.17,new T.Color('#437e83'));
    }
}

import * as T from 'three';
import {V} from './world.js';

const tau=2*Math.PI;
const teal=new T.Color('#174f58'),jade=new T.Color('#489d99'),night=new T.Color('#203e56'),
    pearl=new T.Color('#c5c5a0'),horn=new T.Color('#d09a43'),ivory=new T.Color('#ffe4a6'),ochre=new T.Color('#856140');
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
export function sculptKun(w,swimming,flank){
    const make=(roughness,metalness,iridescence)=>swimming(new T.MeshPhysicalMaterial({vertexColors:true,side:T.DoubleSide,
        roughness,metalness,iridescence,specularIntensity:.27,ior:1.37}),null,false,iridescence>.1?'fin':'horn');
    const ivoryMat=make(.75,.2,.03),membrane=make(.85,.06,.14),scaleMat=make(.78,.14,.12);
    function spine(points,radius,flatten=1,pale=true){
        const curve=new T.CatmullRomCurve3(points),n=56,frames=curve.computeFrenetFrames(n,false);
        grid(w,ivoryMat,n,18,(t,v)=>{
            const j=Math.round(t*n),a=tau*v,r=(.014+radius*(1-t)**.77)*(1+.072*Math.sin(t*82-.8*Math.cos(a))*(1-t));
            const p=curve.getPointAt(t).addScaledVector(frames.normals[j],r*flatten*Math.cos(a)).addScaledVector(frames.binormals[j],r*Math.sin(a));
            const c=(pale?horn:teal).clone().lerp(pale?ivory:pearl,.12+.75*t);
            c.multiplyScalar(.87+.13*Math.sin(a*7+.58*t)+.10*Math.sin(t*82)*(1-t));
            return [p,c];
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
                c.lerp(pearl,Math.min(.72,ribs*.65+.36*Math.max(0,(t-.91)/.09)));
                return [p,c];
            });
        }
        rays.forEach((ray,i)=>spine(ray,i===0?.19:.105,.82,false));
    }
    for(const s of [-1,1]){
        const curve=coords=>coords.map(([x,y,z])=>V(x,y,z*s));
        // 从眼眶上缘向后生长的分叉骨冠。根部在鳃盖内，中央保留呼吸孔。
        spine(curve([[15.7,2.38,3.36],[13.6,4.45,3.84],[11.1,6.73,4.61],[7.3,8.48,5.42],[4.0,10.36,5.88],[2.8,12.20,5.46]]),1.04,.83);
        spine(curve([[11.5,6.38,4.55],[10.8,7.96,4.95],[10.87,9.75,4.52],[9.82,11.29,4.50]]),.49,.84);
        spine(curve([[7.8,8.22,5.34],[5.86,8.41,6.83],[3.26,9.09,8.04],[1.87,10.35,8.13]]),.45,.78);
        spine(curve([[13.5,4.38,3.8],[13.6,5.59,4.44],[14.39,6.62,4.47],[14.26,7.64,4.12]]),.39,.82);
        // 三层鳃盖以实际体表为底，后缘向外翻起。色带沿每片鳃盖的唇缘走向。
        for(let j=0;j<3;j++){
            grid(w,scaleMat,30,30,(v,u)=>{
                const bulge=Math.sin(Math.PI*v)**.63;
                const x=9.58-j*1.44+1.05*(v-.5)-u*(1.08+2.45*bulge);
                const a=-.17+v*(1.25-.08*j);
                const p=flank(x,s>0?a:Math.PI-a),lift=.07+.17*bulge+.53*u*u*bulge-.28*(1-u)**2;
                p.z+=s*lift*Math.cos(a);p.y+=lift*Math.sin(a);
                const c=teal.clone().lerp(jade,.2+.43*v).lerp(horn,.86*T.MathUtils.smoothstep(u,.90,.985));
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
        const beard=curve([[18.3,.0,3.52],[16.3,-1.12,5.15],[13.6,-1.78,7.25],[8.3,-1.65,8.3],[3.2,-.74,9.75],[-2.5,1.4,10.35]]);
        spine(beard,.28,.76);
        fan([
            curve([[10.4,.25,5.11],[7.8,1.1,6.35],[3.6,2.6,7.11],[.3,4.55,7.65]]),
            curve([[10.8,-.15,5.14],[8.1,-.35,6.25],[3.3,.66,7.48],[-1.6,1.85,8.15]]),
            curve([[11.3,-.63,5.02],[9.38,-1.02,6.11],[5.6,-1.24,7.18],[1.4,-1.36,7.9]])
        ],.22,jade);
        // 尾柄展开成多叶长尾，在原有承重尾鳍后方形成第二层扇面。
        fan([
            curve([[-24,.85,1.1],[-26.4,1.55,5.8],[-30.4,1.85,11.4],[-34.2,1.90,16.3],[-38.6,3.15,19.6]]),
            curve([[-24.5,.83,1.0],[-27.5,1.43,5.4],[-31.9,1.18,10.1],[-37.7,.62,13.6],[-41.5,1.1,14.8]]),
            curve([[-25,.81,.87],[-27.8,1.15,4.3],[-32.7,.69,7.6],[-37.2,-.45,9.0],[-39.2,-.45,9.6]]),
            curve([[-25.4,.84,.7],[-28.3,1.02,3.4],[-31.5,.5,4.75],[-34.7,-.34,4.65]])
        ],.27,jade);
    }
    // 背帆的三道高峰依次降低，形成一条连续的脊线。
    for(const [x,height,length] of [[6.6,5.7,7.2],[-1.1,4.35,6.9],[-8.4,3.05,5.7]]){
        const rays=[];
        for(let j=0;j<5;j++){
            const u=j/4,bx=x-length*u,base=flank(bx,Math.PI*.5),h=height*(1-.82*u);
            rays.push([base.clone().add(V(0,-.18,0)),base.clone().add(V(-.30*length,.44*h,.09)),
                base.clone().add(V(-.64*length,.85*h,.23)),base.clone().add(V(-.92*length,h,.42-.38*u))]);
        }
        fan(rays,.17,new T.Color('#437e83'));
    }
}

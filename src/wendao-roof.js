import * as T from 'three';
import {V} from './world.js';

// 戗脊在半坡收进山花。山花上方是悬出的两坡，下方的撒头独立铺瓦。
export function lectureRoof(f,p){
    const half=11.88,deep=7.2,gable=8.89,stop=.44,eave=6.78,rise=5.86,pitch=.305;
    const extent=v=>gable+(half-gable)*Math.max(0,1-v/stop);
    function height(v,end){
        return eave+rise*(.40*v+.60*v*v)+1.39*Math.pow(end,5.4)*Math.pow(1-v,2.6);
    }
    function point(face,u,v){
        const s=u*2-1,h=extent(v),z=deep*(1-v),y=height(v,Math.abs(s));
        if(face<2)return [s*h,y,(face? -1:1)*z];
        return [(face===2?1:-1)*h,y,s*z];
    }
    const ceramic=new T.MeshPhysicalMaterial({vertexColors:true,side:T.DoubleSide,roughness:.62,
        metalness:0,specularIntensity:.48,clearcoat:.10,clearcoatRoughness:.39});
    const clay=new T.Color('#435453'),lit=new T.Color('#596864'),shade=new T.Color('#2b393b'),umber=new T.Color('#776f5b');
    const dark=new T.MeshStandardMaterial({color:'#3d4843',roughness:.68,side:T.DoubleSide});
    const underside=new T.MeshStandardMaterial({color:'#4f3a2d',roughness:.86,side:T.DoubleSide});
    const fract=x=>x-Math.floor(x);
    for(let face=0;face<4;face++){
        const span=face<2?2*half:2*deep,max=face<2?1:stop;
        const nx=Math.ceil(span/pitch)*9,ny=face<2?174:80,pos=[],uv=[],colors=[],idx=[];
        for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
            const u=i/nx,v=j/ny*max,q=point(face,u,v),cross=(face<2?q[0]:q[2])/pitch;
            const ridge=Math.pow(.5+.5*Math.cos(2*Math.PI*cross),2.2);
            const course=v*(face<2?25:24)+.12*ridge;
            const lap=fract(course),row=Math.floor(course),col=Math.floor(cross+.5);
            const fired=fract(Math.sin(col*83.1+row*27.4+face*21.6)*43758.54);
            const lip=Math.exp(-Math.min(lap,1-lap)*21);
            q[1]+=(.064+.043*(1-lap))*ridge+.058*(1-lap)-.021*lip;
            const t=f.at(...q);pos.push(t.x,t.y,t.z);uv.push(cross,course);
            const c=clay.clone().lerp(lit,.26*ridge+.32*fired).lerp(umber,.20*Math.max(0,(fired-.60)/.40)).lerp(shade,.45*lip+.14*(1-fired));colors.push(c.r,c.g,c.b);
            const k=j*(nx+1)+i;
            if(i<nx&&j<ny){
                if(face===0||face===3)idx.push(k,k+1,k+nx+1,k+1,k+nx+2,k+nx+1);
                else idx.push(k,k+nx+1,k+1,k+1,k+nx+1,k+nx+2);
            }
        }
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
        g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();f.w.add(g,ceramic);g.dispose();
        // 从挑檐下面仰望时可见完整望板、飞椽和一排带圈纹的瓦当。
        const rim=[],soff=[],tri=[];
        for(let i=0;i<=48;i++){
            const u=i/48,edge=point(face,u,0);rim.push(f.at(edge[0],edge[1]-.11,edge[2]));
            for(const v of [0,.37]){
                const q=point(face,u,v);soff.push(...f.at(q[0],q[1]-.15,q[2]).toArray());
            }
            if(i<48){const k=i*2;tri.push(k,k+1,k+2,k+1,k+3,k+2);}
        }
        const under=new T.BufferGeometry();under.setAttribute('position',new T.Float32BufferAttribute(soff,3));
        under.setIndex(tri);under.computeVertexNormals();f.w.add(under,underside);under.dispose();
        f.w.tube(rim,.087,p.wood);
        const count=Math.floor(span/(2*pitch)),disc=new T.CylinderGeometry(.122,.119,.115,12);
        for(let col=-count;col<=count;col++){
            const u=.5+col*pitch/span,end=point(face,u,0),heel=point(face,u,.35);
            const rot=face<2?V(Math.PI/2,0,0):V(0,0,Math.PI/2);
            f.w.add(disc,dark,f.at(end[0],end[1]+.012,end[2]),rot);
            if(col%2===0){
                end[1]-=.23;heel[1]-=.22;f.bar(end,heel,.095,p.wood,.132);
            }
        }
        disc.dispose();
    }
    function trace(points,r,mat){f.w.tube(points.map(q=>f.at(...q)),r,mat);}
    for(const u of [0,1])for(const face of [0,1]){
        const path=Array.from({length:21},(_,i)=>{const q=point(face,u,stop*i/20);q[1]+=.15;return q;});
        trace(path,.138,p.ridge);
        // 问道殿四条垂脊精雕「仙人走兽」列队（骑凤仙人 + 5 只逐级递减脊兽）与翼角青铜风铎
        const sx=u?1:-1,sz=face?-1:1;
        for(let n=0;n<6;n++){
            const q=point(face,u,.022+n*.048),sc=(1-n*.075)*(n===0?1.16:.95);
            const pos=f.at(q[0],q[1]+.26,q[2]);
            f.w.box(.15*sc,.14*sc,.21*sc,p.ridge,pos,Math.atan2(sx,sz));
            f.w.cyl(.048*sc,.075*sc,.20*sc,n===0?p.gold:p.ridge,pos.clone().add(V(0,.14*sc,0)),7);
            if(n===0)f.w.add(new T.OctahedronGeometry(.072),p.gold,pos.clone().add(V(0,.28,0)));
        }
        const tip=point(face,u,0);
        const bellTop=f.at(tip[0]+sx*.14,tip[1]-.06,tip[2]+sz*.14);
        f.w.beam(bellTop,bellTop.clone().add(V(0,-.34,0)),.016,p.gold);
        f.w.cyl(.065,.135,.22,p.gold,bellTop.clone().add(V(0,-.45,0)),6);
        f.w.beam(bellTop.clone().add(V(0,-.52,0)),bellTop.clone().add(V(0,-.76,0)),.012,p.gold);
        f.w.box(.095,.14,.018,p.gold,bellTop.clone().add(V(0,-.83,0)),Math.atan2(sx,sz));

        const rim=Array.from({length:19},(_,i)=>{const q=point(face,u,stop+(1-stop)*i/18);q[1]+=.13;return q;});
        trace(rim,.123,p.ridge);
        trace(rim.map(q=>[q[0],q[1]-.25,q[2]]),.113,p.wood);
    }
    for(const sign of [-1,1]){
        const x=sign*(gable-.20),width=deep*(1-stop),low=height(stop,1)-.14;
        const panel=new T.Shape();
        panel.moveTo(-width,low);
        for(let n=0;n<=48;n++){
            const z=width*(n/24-1),v=1-Math.abs(z)/deep;
            panel.lineTo(z,height(v,1)-.10);
        }
        panel.lineTo(width,low);panel.closePath();
        const g=new T.ExtrudeGeometry(panel,{depth:.12,bevelEnabled:false});f.w.add(g,p.wood,f.at(x,0,0),V(0,-Math.PI/2,0));g.dispose();
        for(let j=-5;j<=5;j++){
            const z=j*.56,top=height(1-Math.abs(z)/deep,1)-.29;
            if(top>low)f.box(.105,top-low,.075,p.beam,x+sign*.14,(top+low)/2,z);
        }
        f.box(.23,.24,width*2+.16,p.blue,x+sign*.12,low,0);
        f.bar([x+sign*.23,low+.18,-width*.82],[x+sign*.23,low+1.56,0],.09,p.beam);
        f.bar([x+sign*.23,low+1.56,0],[x+sign*.23,low+.18,width*.82],.09,p.beam);
    }
    const top=eave+rise;
    f.box(2*gable+.18,.34,.41,dark,0,top+.18,0);f.box(2*gable+.12,.10,.49,p.ridge,0,top+.37,0);
    // 正脊两端的鸱尾用有厚度的陶件收束，背鳍刻出分瓣。
    for(const sign of [-1,1]){
        const X=sign*(gable-.48),y=top+.31,h=new T.Shape();
        h.moveTo(-.67,0);h.quadraticCurveTo(-.63,.27,-.43,.34);h.bezierCurveTo(.23,.46,.40,.91,.27,1.45);
        h.bezierCurveTo(.81,1.28,1.02,.87,.93,.48);h.lineTo(.72,.09);h.lineTo(.68,-.05);h.closePath();
        const g=new T.ExtrudeGeometry(h,{depth:.31,bevelEnabled:true,bevelSize:.052,bevelThickness:.048,bevelSegments:2});
        f.w.add(g,p.gold,f.at(X,y,-sign*.155),V(0,sign<0?Math.PI:0,0));g.dispose();
        for(let k=0;k<4;k++)for(const z of [-.205,.205])
            trace([[X+sign*(.10+.15*k),y+.14,z],[X+sign*(.32+.12*k),y+.46,z],[X+sign*(.42+.049*k),y+.72+.095*k,z]],.027,p.ridge);
    }
}

import * as T from 'three';
import {randomSource} from './strata-noise.js';

const tau=2*Math.PI,steps=17,sides=4;
const root=new T.Color('#344849'),middle=new T.Color('#798781'),silver=new T.Color('#a2a99a');

export function carvedMane(group,flank,swimming){
    const rand=randomSource(376589),positions=[],normals=[],colors=[],indices=[],wet=[],lift=[],bend=[];
    function grow(side,x,lat,beard){
        const angle=a=>side>0?a:Math.PI-a;
        const phase=rand()*tau,crest=Math.sin(lat),scatter=rand();
        const length=(beard?4.1+2.9*rand():4.8+3.4*rand()+1.8*crest)*(1+.14*Math.sin(.53*x+lat));
        const height=(beard?.83:1.11+.91*Math.max(0,crest))*(.66+.45*rand());
        const drop=beard?2.4+2.8*rand():1.0+1.8*rand()+1.50*(1-Math.max(0,crest));
        const slope=beard?-.21:-.27-.22*Math.cos(.35*x+1.32*lat)-.21*Math.exp(-((x-7)**2/14+(lat-.21)**2/.28));
        const wave=.16+.31*rand(),guide=[];
        for(let j=0;j<=steps+1;j++){
            const t=j/steps,arch=Math.sin(t*Math.PI);
            const a=lat+slope*t+.075*arch*Math.sin(4*t+phase);
            const n=new T.Vector3(0,Math.sin(a),side*Math.cos(a));
            const sweep=beard?1:.86+.14*Math.max(0,crest);
            const p=flank(x-length*t*(1-(1-sweep)*t),angle(a));
            const rise=-.48*(1-t)**5+height*(.52*t+.86*arch)+wave*t*Math.sin(5*t+phase);
            p.addScaledVector(n,rise);p.y-=drop*t**1.86;
            guide.push({p,n,rise});
        }
        for(let j=0;j<=steps;j++){
            const knot=guide[j],ahead=guide[j+1].p.clone().sub(guide[Math.max(0,j-1)].p).normalize();
            knot.across=new T.Vector3().crossVectors(ahead,knot.n).normalize();
            knot.out=new T.Vector3().crossVectors(knot.across,ahead).normalize();
        }
        const count=12+Math.floor(6*rand()),baseSpread=.33+.30*rand();
        for(let k=0;k<count;k++){
            const drift=rand()*tau,rx=(rand()-.5)*2,ry=(rand()-.5)*2,split=k%3-1;
            const tipX=(rand()-.47)*1.8,tipY=(rand()-.48)*.83,fly=(rand()<.13?1.2:.35);
            const radius=(beard?.027:.032)*(.51+1.35*rand()),shade=.70+.37*rand();
            const start=positions.length/3,twist=rand()*tau;
            for(let j=0;j<=steps;j++){
                const t=j/steps,{p,n,out,across,rise}=guide[j],end=t*t;
                // 根区散开，中段三五股绞合；末端由重量拉开，留出透光的空隙。
                const gather=baseSpread*(.30+.69*(1-t)**2+.57*end);
                const u=rx*gather+split*(.065+.23*end)+fly*end*Math.sin(4.8*t+drift)
                    +.11*Math.sin(5.2*t+phase+rx)*Math.sin(Math.PI*t);
                const v=ry*gather*(.12+.59*t)+.17*Math.sin(5.3*t+drift)*t+split*.08*end;
                const q=p.clone().addScaledVector(across,u).addScaledVector(out,v);
                q.x+=tipX*end;q.y+=tipY*end;
                const r=.0012+radius*(.14+.86*Math.min(1,t*6))*(1-t)**.68*(.90+.10*Math.sin(Math.PI*t));
                const col=root.clone().lerp(middle,.30+.54*t).lerp(silver,(.08+.32*scatter)*t).multiplyScalar(shade*(.84+.15*ry+.14*t));
                for(let h=0;h<sides;h++){
                    const phi=tau*h/sides+twist+.35*t;
                    const radial=across.clone().multiplyScalar(Math.cos(phi)).addScaledVector(out,Math.sin(phi));
                    positions.push(q.x+r*radial.x,q.y+r*radial.y,q.z+r*radial.z);
                    const fiberNormal=radial.clone().addScaledVector(out,.59).normalize();
                    normals.push(fiberNormal.x,fiberNormal.y,fiberNormal.z);colors.push(col.r,col.g,col.b);
                    // 浸水后细股向同一束心靠拢，根区保持分生位置。
                    const cling=.78*t*(.68+.32*t);
                    wet.push(-.19*end-(q.x-p.x)*cling,
                        -n.y*.56*Math.max(0,rise)-(q.y-p.y)*cling,
                        -n.z*.66*Math.max(0,rise)-(q.z-p.z)*cling);
                    lift.push(n.x*.07*length,n.y*.06*length+.08,n.z*.08*length);
                    bend.push(t,end,phase+.18*rx);
                    if(j<steps){
                        const a=start+j*sides+h,b=start+j*sides+(h+1)%sides;
                        indices.push(a,a+sides,b,b,a+sides,b+sides);
                    }
                }
            }
        }
    }
    for(const side of [-1,1]){
        for(let i=0;i<172;i++){
            const x=-2+14.8*rand(),lat=-.38+1.84*rand();
            if(x>10.8&&lat<.50 || x>9.5&&lat>1.18)continue;
            grow(side,x,lat,false);
        }
        for(let i=0;i<39;i++)grow(side,6.7+7.5*rand(),-1.37+.65*rand(),true);
    }
    const g=new T.BufferGeometry();
    for(const [name,data] of [['position',positions],['normal',normals],['color',colors],
        ['wetShift',wet],['coatLift',lift],['coatBend',bend]])g.setAttribute(name,new T.Float32BufferAttribute(data,3));
    g.userData.strandSteps=steps;g.userData.strandSides=sides;
    g.setIndex(indices);g.computeBoundingSphere();
    const mat=swimming(new T.MeshPhysicalMaterial({specularIntensity:.10,ior:1.32,vertexColors:true,roughness:.73,side:T.DoubleSide}),null,true);
    const mesh=new T.Mesh(g,mat);mesh.name='肩颈长鬃与颌须';mesh.frustumCulled=false;group.add(mesh);
}

import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { armorSections, primarySections } from './raptor-flight-sections.js';

const profile = [[1,0],[.94,.26],[.64,.53],[.12,1],[-.08,.9],[-.72,.39],[-.97,.18],[-1,-.06],[-.89,-.30],[-.15,-.47],[.65,-.32],[.94,-.18]];
const restPitch = new T.Matrix4().makeRotationX(1.02);
const featherOffsets = [-1,-.83,-.42,-.045,0,.045,.42,.83,1];
const vec = (row,at) => new T.Vector3().fromArray(row,at);
function finish(positions, colors, faces) {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setIndex(faces);g.computeVertexNormals();return g;
}
function plate(name,rows,wing) {
    const pos=[],rgb=[],faces=[],indices=[],weights=[],plateCoords=[];
    const phase=Array.from(name).reduce((hash,c)=>(hash*31+c.charCodeAt(0))%997,0)/997;
    const middle=name.includes('中层');
    const color=new T.Color(!wing?'#ad9067':middle?'#729b91':name.includes('覆羽')?'#a08b66':'#846e4e');
    const rim=new T.Color(middle?'#bddbd0':'#dabf88');
    const n=profile.length;
    for(const [i,row] of rows.entries()){
        const center=vec(row,0),width=vec(row,3),depth=vec(row,6);
        for(const [j,[a,b]] of profile.entries()){
            const p=center.clone().addScaledVector(width,a).addScaledVector(depth,b);
            if(wing){
                const t=i/(rows.length-1);
                plateCoords.push(t,a,b,phase);
                // A raised, uneven midrib with a thinner return bevel catches grazing light.
                p.addScaledVector(depth,Math.max(0,b)*Math.sin(Math.PI*t)*(.55+.16*Math.sin(phase*19+t*7)));
                const f=T.MathUtils.smoothstep(Math.abs(p.x)+.18*p.y,.85,1.93);
                indices.push(0,1,0,0);weights.push(1-f,f,0,0);
            }
            p.applyMatrix4(restPitch).toArray(pos,pos.length);
            color.clone().lerp(rim,.27*Math.abs(a)**5+.12*Math.max(0,b))
                .multiplyScalar(.90+.08*Math.sin(i*.37)).toArray(rgb,rgb.length);
            if(i){const k=(i-1)*n+j,h=(i-1)*n+(j+1)%n;faces.push(k,k+n,h+n,k,h+n,h);}
        }
    }
    const last=(rows.length-1)*n;
    for(let k=1;k<n-1;k++)faces.push(0,k,k+1,last,last+k+1,last+k);
    const g=finish(pos,rgb,faces);
    if(wing){
        g.setAttribute('plateCoord',new T.Float32BufferAttribute(plateCoords,4));
        g.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));
        g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
    }
    return g;
}
function primaries(rows,fan) {
    const inverse=fan.matrixWorld.clone().invert(),parts=[];
    for(const [i,stations] of rows.entries()){
        const pos=[],rgb=[],faces=[],coords=[];
        const tint=new T.Color(['#77cbc9','#9bdbd5','#65b6bb','#92ced0'][i%4]);
        const splines=[0,3,6].map(k=>new T.CatmullRomCurve3(stations.map(row=>vec(row,k)),false,'catmullrom',.5));
        for(let ring=0;ring<=32;ring++){
            const t=ring/32;
            const [left,spine,right]=splines.map(curve=>curve.getPoint(t));
            for(const [j,across] of featherOffsets.entries()){
                const factor=Math.abs(across)*(Math.abs(across)>.9 && ring%5===2?.84:1);
                const p=spine.clone().lerp(across<0?left:right,factor);
                p.applyMatrix4(restPitch).applyMatrix4(inverse).toArray(pos,pos.length);
                coords.push(t,across);
                tint.clone().lerp(new T.Color('#ddf5ec'),across===0?.71:.10+.25*t*t)
                    .multiplyScalar(.79+.21*t).toArray(rgb,rgb.length);
                if(ring&&j){const a=ring*9+j;faces.push(a-10,a-1,a,a-10,a,a-9);}
            }
        }
        const g=finish(pos,rgb,faces);g.setAttribute('featherCoord',new T.Float32BufferAttribute(coords,2));parts.push(g);
    }
    return mergeGeometries(parts);
}
// Register the approved inspection pose as the skin bind pose. Patrol motion is
// supplied by the same shoulder, wrist and feather fan used by the flight rig.
export function fitFlightArmor(body,wings,{bone,metal,crystal}) {
    const torso=armorSections.filter(([name])=>!/翼|覆羽|中层飞羽|腕峰/.test(name));
    const breast=new T.Mesh(mergeGeometries(torso.map(([name,rows])=>plate(name,rows,false))),bone);
    breast.castShadow=true;body.add(breast);
    for(const [i,{shoulder,wrist,fan,sign}] of wings.entries()){
        const bodyQ=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),1.02);
        function pose(tilt,flare,sweep){
            return bodyQ.clone().multiply(new T.Quaternion().setFromEuler(new T.Euler(tilt,sign*sweep,sign*flare,'ZXY')));
        }
        shoulder.quaternion.copy(pose(-.78,.79,.02));
        wrist.quaternion.copy(shoulder.quaternion.clone().invert().multiply(pose(-.80,-.99,.12)));
        fan.rotation.set(.07,sign*.045,0);
        body.updateWorldMatrix(true,true);
        fan.add(new T.Mesh(primaries(primarySections[i],fan),crystal));
        const prefix=sign>0?'左':'右';
        const panels=armorSections.filter(([name])=>name.startsWith(prefix)&&/翼|覆羽|中层飞羽|腕峰/.test(name));
        const mesh=new T.SkinnedMesh(mergeGeometries(panels.map(([name,rows])=>plate(name,rows,true))),metal);
        body.add(mesh);body.updateWorldMatrix(true,true);
        mesh.bind(new T.Skeleton([shoulder,wrist]));mesh.castShadow=true;mesh.frustumCulled=false;
        shoulder.rotation.set(0,0,0);wrist.rotation.set(0,0,0);fan.rotation.set(0,0,0);
    }
}

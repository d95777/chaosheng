import * as T from 'three';
import {spineState,poseSpine} from './kun-spine.js';
export {bodyPoint} from './kun-spine.js';

export const seaLevel=.12, period=146, replayFrom=30;
const knots=[
    [0,-62,82,-68],[12,9,85,-88],[22,61,70,-67],[28,84,49,-50],
    [34,106,21,-22],[38,121,1,-4],[43,142,-21,20],[48,154,-28,45],
    [52,157,-24,64],[57,148,-10,83],[61,135,-3.6,94],[64,124,-3.4,99],
    [67,112,-2.7,104],[70,99,5,111],[76,83,27,123],[83,55,57,134],
    [91,16,78,141],[110,-86,88,100],[123,-129,91,43],[136,-123,84,-15]
];
const positions=knots.map(k=>new T.Vector3(...k.slice(1)));
const velocities=positions.map((p,i)=>{
    const prev=(i+knots.length-1)%knots.length,next=(i+1)%knots.length;
    const dt=(knots[next][0]-knots[prev][0]+period)%period;
    return positions[next].clone().sub(positions[prev]).divideScalar(dt);
});
const up=new T.Vector3(0,1,0),side=new T.Vector3(),normal=new T.Vector3(),dir=new T.Vector3(),basis=new T.Matrix4();
const rollQuat=new T.Quaternion(),axis=new T.Vector3(1,0,0),size=new T.Vector3(1.48,1.48,1.48);
const smooth=T.MathUtils.smoothstep;

export function voyagePose(){
    return {spine:spineState(),p:new T.Vector3(),q:new T.Quaternion(),v:new T.Vector3(),matrix:new T.Matrix4(),yaw:0,beat:0,wet:0,breath:0,phase:0};
}
function velocitySegment(i,j,u,u2,dt,out){
    return out.copy(positions[i]).multiplyScalar((6*u2-6*u)/dt).addScaledVector(positions[j],(6*u-6*u2)/dt)
        .addScaledVector(velocities[i],3*u2-4*u+1).addScaledVector(velocities[j],3*u2-2*u);
}
function velocityAt(time,out){
    const t=T.MathUtils.euclideanModulo(time,period);
    let i=0;while(i+1<knots.length&&t>=knots[i+1][0])i++;
    const j=(i+1)%knots.length,dt=(j?knots[j][0]:period)-knots[i][0],u=(t-knots[i][0])/dt;
    return velocitySegment(i,j,u,u*u,dt,out);
}
// 非等时节点插值，位置与速度在入海、换气和闭环处连续。
export function sampleVoyage(time,out){
    const t=T.MathUtils.euclideanModulo(time,period);
    let i=0;while(i+1<knots.length&&t>=knots[i+1][0])i++;
    const j=(i+1)%knots.length,dt=(j?knots[j][0]:period)-knots[i][0],u=(t-knots[i][0])/dt,u2=u*u,u3=u2*u;
    out.p.copy(positions[i]).multiplyScalar(2*u3-3*u2+1).addScaledVector(positions[j],3*u2-2*u3)
        .addScaledVector(velocities[i],dt*(u3-2*u2+u)).addScaledVector(velocities[j],dt*(u3-u2));
    velocitySegment(i,j,u,u2,dt,out.v);
    out.beat=time+.90*Math.sin(t*2*Math.PI/period);
    out.phase=t;out.wet=smooth(t,32,40)*(1-smooth(t,73,92));
    out.breath=smooth(t,61.4,61.95)*(1-smooth(t,63.45,64.65));
    out.yaw=-Math.atan2(out.v.z,out.v.x);
    dir.copy(out.v).normalize();side.crossVectors(dir,up).normalize();normal.crossVectors(side,dir);
    basis.makeBasis(dir,normal,side);
    const aerial=1-smooth(t,28,42)+smooth(t,72,85);
    out.q.setFromRotationMatrix(basis).multiply(rollQuat.setFromAxisAngle(axis,(-.17+.073*Math.sin(time*.24))*aerial));
    out.matrix.compose(out.p,out.q,size);poseSpine(time,out,velocityAt);return out;
}
export function voyagePhase(t){
    return t<29||t>=83?'巡天':t<43?'俯冲入水':t<56?'潜游':t<61.4?'浮上海面':t<65?'呼吸喷水':t<76?'破水腾空':'振鳍升空';
}

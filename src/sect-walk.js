import * as T from 'three';
import {ascentLength,overlookStation,stairPoint} from './mountain-ascent.js';

const clamp=T.MathUtils.clamp;
const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const start=-32.2,speed=1.73;
const arrival=(overlookStation-start)/speed,pause=7.6;
const atCourt=arrival+pause+(ascentLength-overlookStation)/speed+.425;
export const walkDuration=atCourt+5.0;
function eye(d){
    const p=stairPoint(d);
    return new T.Vector3(p.x,p.y+1.63,p.z);
}
export function walkPose(seconds){
    const t=clamp(seconds,0,walkDuration);
    // 在平台前减速，离开时再起步。两段速度积分的端点与台阶里程对齐。
    const ramp=.85;
    const advance=u=>u<ramp?u*u/(2*ramp):u-ramp/2;
    const halfRamp=ramp/2;
    const inbound=t<arrival;
    let distance=inbound?overlookStation-speed*advance(arrival-t)*(arrival/(arrival-halfRamp)):
        overlookStation+speed*advance(Math.max(0,t-arrival-pause));
    distance=clamp(distance,start,ascentLength);
    const timeAtLedge=t-arrival,terrace=ease((t-atCourt)/3.8);
    const shore=ease(timeAtLedge/2.3)*(1-ease((timeAtLedge-5.0)/2.6));
    const pos=eye(distance),p=stairPoint(distance);
    pos.x=T.MathUtils.lerp(pos.x,3.18,shore);pos.z=T.MathUtils.lerp(pos.z,7.48,shore);
    const moving=clamp(Math.abs(timeAtLedge<0?timeAtLedge:Math.max(0,timeAtLedge-pause))/.85,0,1)
        *clamp((ascentLength-distance)/1.2,0,1);
    pos.x-=terrace*4.1;pos.z-=terrace*.71;
    pos.y+=Math.sin(distance*10.8)*.018*moving;
    const ahead=eye(Math.min(ascentLength,distance+3.4)),back=eye(distance-.48);
    // 用视线方向插值，观瀑之后顺折返方向继续上山。
    const heading=ahead.clone().sub(back);
    if(heading.lengthSq()<.001)heading.set(p.nz,.3,-p.nx);
    heading.y=heading.y*.69+.25;
    heading.normalize();
    const coast=new T.Vector3(36.3,35.8,-26.5).sub(pos).normalize();
    const hall=new T.Vector3(-4.7+terrace*1.8,35.9-terrace*1.6,-10.9).sub(pos).normalize();
    const yaw=Math.atan2(heading.x,heading.z),toCoast=Math.atan2(coast.x,coast.z)-yaw;
    const facing=yaw+Math.atan2(Math.sin(toCoast),Math.cos(toCoast))*shore;
    const pitch=T.MathUtils.lerp(Math.asin(heading.y),Math.asin(coast.y),shore);
    heading.set(Math.sin(facing)*Math.cos(pitch),Math.sin(pitch),Math.cos(facing)*Math.cos(pitch));
    heading.lerp(hall,ease((distance-ascentLength+8)/8)).normalize();
    return {position:pos,target:pos.clone().addScaledVector(heading,7),distance,
        part:t<arrival?'登山':timeAtLedge<pause?'望海台':distance<ascentLength-2?'殿前石阶':'问道殿'};
}

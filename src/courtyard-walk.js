import * as T from 'three';
import {lanes,station} from './hillside-lanes.js';

const names={study:'听雨书舍',herbs:'晒药院',forge:'砺剑院',tea:'临崖茶寮'};
const captions={study:'月窗、深木廊与竹影',herbs:'敞檐下的竹筛与药圃',forge:'朝街山墙、磨石与水槽',tea:'转角茶廊与临崖茶席'};
const smooth=x=>{x=T.MathUtils.clamp(x,0,1);return x*x*(3-2*x);};
export function courtyardWalk(homes){
    const road=lanes[0],seen=new Set();
    const sights=homes.filter(h=>h.road===road&&h.side>0).sort((a,b)=>a.roadD-b.roadD)
        .filter(h=>{if(seen.has(h.use))return false;seen.add(h.use);return true;});
    // 顺坡在每个院口前约四米驻足，此处能同时看见屋脊、门廊与门前石坪。
    sights.reverse();
    const legs=[];let from=Math.min(road.length,sights[0].roadD+10.2),time=0;
    for(const h of sights){
        const to=h.roadD+4.4,duration=Math.abs(to-from)/1.62+1.05;
        legs.push({from,to,h,start:time,duration});time+=duration+1.80;from=to;
    }
    function sample(t){
        const leg=legs.find(s=>t<s.start+s.duration+1.8)||legs.at(-1);
        const u=T.MathUtils.clamp(t-leg.start,0,leg.duration),ramp=Math.min(.95,leg.duration/3);
        const s=u<ramp?u*u/(2*ramp):u>leg.duration-ramp?leg.duration-ramp-(leg.duration-u)**2/(2*ramp):u-ramp/2;
        const d=T.MathUtils.lerp(leg.from,leg.to,s/(leg.duration-ramp));
        const p=station(road,d),a=station(road,Math.max(0,d-2.7)),h=leg.h;
        const before=station(road,d-.48),after=station(road,d+.48);
        const dx=after.x-before.x,dz=after.z-before.z,span=Math.hypot(dx,dz);
        const position=new T.Vector3(p.x+.36*dz/span,p.y+1.62,p.z-.36*dx/span);
        const ahead=new T.Vector3(a.x-position.x,a.y+1.69-position.y,a.z-position.z).normalize();
        function towards(home){
            const v=home.bd*.435+.04;
            return new T.Vector3(home.x+home.s*v,home.y+(home.use==='study'?1.99:1.62),home.z+home.c*v).sub(position).normalize();
        }
        const prior=legs[legs.indexOf(leg)-1];
        if(prior)ahead.lerp(towards(prior.h),1-smooth(u/2.70)).normalize();
        const focus=smooth((5.1-d+leg.to)/5.1);
        ahead.lerp(towards(h),focus).normalize();
        const looking=prior&&u<1.45?prior.h:focus>.42?h:null;
        return {position,target:position.clone().addScaledVector(ahead,6),part:looking?names[looking.use]:'弟子坡巷',
            caption:looking?captions[looking.use]:'沿石巷下行'};
    }
    return {sample,duration:time};
}

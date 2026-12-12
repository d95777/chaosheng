import * as T from 'three';

// 使用仪式秒数求解航线。轨迹与帧率、相机、回看顺序无关。
// 桥上减速掠过，山门前提翅，越过东峰后绕入灵树外缘。
const V=(...args)=>new T.Vector3(...args);
const smooth=T.MathUtils.smoothstep;
const loop=46;
export const flybyDuration=6, guardianDuration=16.5;
const keys=[
    [0,-9,23,74],[1.3,-8.6,19.8,61],[2.8,-8,18.1,47],
    [4.4,-7,19.2,33],[5.5,-3.2,23.2,24],[6.7,6,30,17],
    [9,41,50,12],[11.5,65,73,-32],[14,16,82,-84],[15.4,-27,75,-73]
];
// 使灵树新长出的枝梢与翼尖之间留出空间。
const tracking=keys.slice();
for(let i=-2;i<=23;i++){
    const u=i*.5, a=(u-1.9)*.60+.315+1.40*smooth(u,1.7,8.5);
    const radius=43+10*smooth(u,2.4,5.5)+2.4*Math.sin(.82*u);
    // 镜头的匀速旋转与鸟的快慢分开。先加速背飞，结婴发光时恰从左侧绕回前景。
    tracking.push([17.5+u,-5+radius*Math.sin(a),67+24*smooth(u,1,7)-9*smooth(u,7.4,10.6)+2.2*Math.sin(u*1.05),-15.5+radius*Math.cos(a)]);
    const az=(u-1.9)*.60+.315+3.08*smooth(u,1.4,6.15)-.39*smooth(u,6.15,10.6);
    const reach=43+13*smooth(u,3.9,6.3)+2.4*Math.sin(.82*u);
    const altitude=67+15*smooth(u,1,4.2)-10*smooth(u,4.2,6.9)+18*smooth(u,7.15,10.6)+2.2*Math.sin(u*1.05);
    keys.push([17.5+u,-5+reach*Math.sin(az),altitude,-15.5+reach*Math.cos(az)]);
}
keys.push([31,-11,98,-94],[33.8,-63,89,-92],[36.8,-88,81,-69],
    [39.5,-78,66,-28],[42,-67,48,49],[44,-32,35,83],[45,-14,28,83]);
tracking.push(...keys.slice(-7));
function spline(keys){
    const points=keys.map(([at,x,y,z])=>({at,p:V(x,y,z),slope:V()}));
    for(let i=0;i<points.length;i++){
        const a=points[(i+points.length-1)%points.length], b=points[(i+1)%points.length];
        points[i].slope.subVectors(b.p,a.p).multiplyScalar(1/((b.at-a.at+loop)%loop));
    }
    return points;
}
const route=spline(keys),aim=spline(tracking);
export function patrolAt(seconds,out,points=route){
    const s=T.MathUtils.euclideanModulo(seconds,loop);
    let i=0;
    while(i+1<points.length && points[i+1].at<=s)i++;
    const a=points[i],b=points[(i+1)%points.length],d=(b.at||loop)-a.at;
    const u=(s-a.at)/d,v=1-u;
    out.copy(a.p).multiplyScalar(v*v*(1+2*u)).addScaledVector(a.slope,d*u*v*v)
        .addScaledVector(b.p,u*u*(3-2*u)).addScaledVector(b.slope,-d*u*u*v);
    // 越过新岩冠时提前爬升，西峰折向风口；入宗低飞与灵树巡游段保持原轨。
    const east=smooth(s,9.25,11.38)*(1-smooth(s,11.8,13.67));
    const west=smooth(s,37.26,39.48)*(1-smooth(s,40.08,41.98));
    out.y+=east*10.8+west*18.5;
    out.x+=west*8.7;
    return out;
}
export function createGuardianShots(){
    const shot={position:V(),target:V(),followKun:false}, center=V(-5,66,-15.5);
    return function sample(seconds,aspect=16/9){
        const t=T.MathUtils.clamp(seconds,0,guardianDuration);
        const isBridge=t<flybyDuration;
        shot.shotIdx=isBridge?0:1;
        shot.stageTime=isBridge ? .68+.889*t:17.5+t-flybyDuration;
        shot.preset=isBridge?1:2;
        shot.title=isBridge?'掠过听潮桥':'金翎护法';
        shot.caption=isBridge?'暮潮初起，金翎低飞入山':'五气归元，灵树破云';
        shot.curtain=1-smooth(Math.abs(t-flybyDuration),0,.21)+smooth(t,guardianDuration-.55,guardianDuration);
        const p=shot.position, q=shot.target;
        patrolAt(shot.stageTime,q,aim);
        if(isBridge){
            const u=t/flybyDuration;
            const rise=smooth(t,3.5,6);
            p.set(11+2*Math.sin(u*Math.PI)+7*rise,26.8-7.1*Math.sin(u*2.85)+4.2*rise,53-20*u);
            q.x-=.5+1.0*rise;
            q.y+=-1.8+.68*smooth(t,0,2.7)+1.5*rise;
            q.z+=-2.0+2.2*smooth(t,0,3.5)+1.2*rise;
            shot.fov=42-6.5*Math.sin(u*2.9)+3*rise+5.4*(1-smooth(t,0,1.5));
        }else{
            const u=t-flybyDuration,back=smooth(u,1.15,6.45);
            const a=.16+.028*u,r=84+55*back-17*smooth(u,7,10.5);
            p.set(-5+Math.sin(a)*r,74-18*back,-15.5+Math.cos(a)*r);
            q.lerp(center,.30+.69*smooth(u,1.1,4.6));
            q.y+=9*smooth(u,2,6);
            shot.fov=41-5*Math.sin(Math.min(1,u/4)*Math.PI)+3*back;
        }
        if(aspect<1.5)p.sub(q).multiplyScalar(Math.min(2.25,1.5/aspect)).add(q);
        return shot;
    };
}

import * as T from 'three';

const V=(x,y,z)=>new T.Vector3(x,y,z);

// 方案 E：3A 实机演示级「电影巡礼」—— 7 幕推轨/仰拍/环绕自动分镜，配宽银幕黑边与柔和淡入淡出字幕
const shots=[
    {
        duration:12,
        title:'第一幕 · 烟波沧溟',
        caption:'雨霁东海，云开见日，沧溟主城巍然临渊。',
        p0:V(66,52,126),p1:V(48,43,102),
        t0:V(-4,22,-2),t1:V(-4,25,-4)
    },
    {
        duration:12,
        title:'第二幕 · 渡桥听潮',
        caption:'青石长虹跨涌浪，听潮桥畔弟子论剑观涛。',
        p0:V(20.5,16.8,45.5),p1:V(6.5,15.8,36.2),
        t0:V(-8,11.6,37.2),t1:V(-8,14.8,26.5)
    },
    {
        duration:12,
        title:'第三幕 · 问道青云',
        caption:'丹陛云龙接天阶，双炉青烟绕重檐走兽。',
        p0:V(14.5,37.5,8.5),p1:V(17.5,45.5,17.5),
        t0:V(-5,33.5,-11.5),t1:V(-5,38.5,-14.5)
    },
    {
        duration:11,
        title:'第四幕 · 青莲剑阵',
        caption:'八卦石盘流金辉，七柄法剑御风成阵。',
        p0:V(-13.2,17.4,70.2),p1:V(-26.8,19.2,71.8),
        t0:V(-22,12.8,63),t1:V(-22,13.4,63)
    },
    {
        duration:11,
        title:'第五幕 · 七星观潮',
        caption:'东峰重楼悬飞铎，三重青铜浑仪定星潮。',
        p0:V(47.5,63.2,-15.5),p1:V(44.2,67.5,-24.5),
        t0:V(33,58.6,-34),t1:V(33,61.2,-34)
    },
    {
        duration:12,
        title:'第六幕 · 双涧飞瀑',
        caption:'上涧破岩分双流，翡翠深潭激雪浪。',
        p0:V(56.5,18.5,36.5),p1:V(54.5,33.5,52.5),
        t0:V(37.2,14.5,-16.5),t1:V(37.2,23.5,-21.5)
    },
    {
        duration:14,
        title:'第七幕 · 鲲鹏御海',
        caption:'护山灵鲲穿云破浪，巡游沧溟万顷碧波。',
        followKun:true
    },
    {
        duration:12,
        title:'第八幕 · 五行凝珠',
        caption:'太虚星河凌空旋转，金木水火土五气凝珠疾旋。',
        p0:V(34,70,24),p1:V(-26,68,20),
        t0:V(-5,58.5,-15.5),t1:V(-5,58.5,-15.5)
    },
    {
        duration:12,
        title:'第九幕 · 结婴大成',
        caption:'通天灵树破云绽放，七彩仙晕映照沧溟诸峰。',
        p0:V(34,42,88),p1:V(50,37,124),
        t0:V(-5,57,-15.5),t1:V(-5,58,-15.5)
    }
];

export const totalCinemaDuration=shots.reduce((a,s)=>a+s.duration,0);

export function createCinematicTour(){
    const pos=new T.Vector3(),target=new T.Vector3();
    return {
        sample(elapsed){
            const loopT=((elapsed%totalCinemaDuration)+totalCinemaDuration)%totalCinemaDuration;
            let acc=0,shotIdx=0;
            for(let i=0;i<shots.length;i++){
                if(loopT<acc+shots[i].duration){shotIdx=i;break;}
                acc+=shots[i].duration;
            }
            const s=shots[shotIdx];
            const localT=loopT-acc;
            const u=Math.max(0,Math.min(1,localT/s.duration));
            // 柔和电影推轨缓动（极轻加减速，保持稳定电影滑轨感）
            const e=u*u*(3-2*u)*.35+u*.65;
            if(!s.followKun){
                pos.lerpVectors(s.p0,s.p1,e);
                target.lerpVectors(s.t0,s.t1,e);
            }
            // 每幕首尾 0.85 秒极柔和暗场淡入淡出
            const fadeIn=Math.min(1,localT/.85);
            const fadeOut=Math.min(1,(s.duration-localT)/.85);
            const curtain=1-Math.min(fadeIn,fadeOut);
            return {
                shotIdx,
                title:s.title,
                caption:s.caption,
                followKun:!!s.followKun,
                justEntered:localT<.25,
                curtain:curtain*curtain,
                position:pos,
                target
            };
        }
    };
}

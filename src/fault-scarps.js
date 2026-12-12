import {noise,smooth} from './strata-noise.js';

// 每一片地层由露头边界、顶面倾向和坡脚宽度定义。相邻层块在断裂两侧有各自的标高。
function plate(points,zTop,dipX,dipZ,foot,depth,seed){
    const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
    const minX=Math.min(...xs)-foot-5,maxX=Math.max(...xs)+foot+5;
    const minZ=Math.min(...zs)-foot-5,maxZ=Math.max(...zs)+foot+5;
    const cx=xs.reduce((a,b)=>a+b)/xs.length,cz=zs.reduce((a,b)=>a+b)/zs.length;
    const edges=points.map(([x,z],i)=>{
        const [bx,bz]=points[(i+1)%points.length],dx=bx-x,dz=bz-z;
        return {x,z,bz,dx,dz,inv:1/(dx*dx+dz*dz)};
    });
    return {edges,cx,cz,minX,maxX,minZ,maxZ,zTop,dipX,dipZ,foot,depth,seed};
}
const beds=[
    plate([[-102,-24],[-97,-34],[-90,-32],[-86,-26],[-88,-19],[-94,-17]],70,-.74,-.53,9,12,12),
    plate([[-82,-15],[-76,-19],[-72,-16],[-74,-9],[-81,-5],[-88,-8]],49,-.36,-.94,7.6,16,13),
    plate([[47,-48],[55,-46],[59,-40],[53,-35],[50,-32],[46,-38]],46,-.78,-.43,8,15,14),
    plate([[55,-28],[66,-32],[72,-28],[70,-24],[67,-21],[60,-22]],29,-.74,-.54,7,13,15),
    // 西部抬升岩盘的倾斜长顶、跌落的前盘与断开的副壁。
    plate([[-102,-35],[-85,-43],[-70,-38],[-66,-32],[-55,-29],[-49,-20],[-59,-16],[-63,-11],[-74,-12],[-83,-17],[-96,-18]],53,-.57,-.43,19,21,1),
    plate([[-86,-25],[-74,-29],[-67,-24],[-61,-24],[-57,-19],[-62,-18],[-68,-14],[-77,-17],[-85,-17]],64,-.69,-.42,8,26,2),
    plate([[-87,-10],[-73,-12],[-68,-8],[-62,-7],[-57,-2],[-69,0],[-77,4],[-86,0]],32,-.40,-.46,10,13,3),
    // 古亭落在下降盘的尽端，背后是一道被冲开的垭口。
    plate([[-59,-48],[-49,-53],[-42,-46],[-44,-37],[-39,-32],[-37,-24],[-34,-22],[-36,-17],[-43,-21],[-48,-27],[-54,-29]],40,.28,.19,13,14,4),
    plate([[-47,-36],[-43,-35],[-41,-28],[-35,-24],[-34,-20],[-38,-18],[-42,-22],[-45,-28]],43,.12,.21,6,15,5),
    // 东面是向海下降的长岩阶，观星塔位于最高一级的端头。
    plate([[18,-66],[31,-72],[44,-64],[48,-59],[55,-55],[62,-44],[64,-32],[59,-27],[48,-30],[44,-25],[36,-24],[30,-31],[24,-41]],38,-.38,-.26,16,14,6),
    plate([[24,-54],[31,-59],[39,-52],[43,-48],[51,-45],[54,-39],[48,-35],[42,-38],[36,-32],[30,-32],[26,-40]],49,-.52,-.16,6.8,21,7),
    plate([[42,-28],[53,-35],[63,-32],[71,-23],[67,-20],[59,-22],[53,-18],[46,-19]],25,-.53,-.27,9.5,11,8),
    // 远侧山系降低，给主殿的穹顶留下天际线。
    plate([[-112,-107],[-97,-114],[-82,-106],[-70,-101],[-57,-85],[-61,-76],[-77,-82],[-91,-86],[-103,-87]],52,-.55,-.19,21,21,9),
    plate([[38,-120],[54,-126],[68,-120],[82,-99],[79,-90],[68,-88],[61,-96],[51,-97],[43,-106]],46,.23,-.42,16,12,10),
    // 城区坐落在两片连续的倾斜泥灰岩上。坡脚越过最后一排房屋再入海。
    plate([[-2,20],[1,11],[8,-2],[11,-20],[11,-31],[19,-32],[26,-23],[30,-15],[30,-6],
        [24,-3],[23,5],[18,8],[15,12],[10,14],[5,18],[3,23],[-1,24]],17.8,-.074,-.35,7.1,5,13),
    plate([[-33,-12],[-28,-20],[-22,-25],[-17,-24],[-18,-15],[-20,-6],[-18,6],[-15,11],[-12,17],
        [-14,21],[-19,20],[-24,12],[-29,8],[-31,3],[-34,-4]],16.6,.065,-.28,6.7,5.3,14),
    plate([[12.7,23],[16,19],[21,17],[25,16],[26.3,20.8],[21,25],[19.5,28],[15.6,27.6]],5.1,-.19,-.09,4,2.4,20),
    // 临海的裸岩肋穿过挡墙走向，使砌体只在两片天然岩障之间出现。
    plate([[-18.7,23.1],[-16.9,22.7],[-14.3,24.6],[-13.8,26.2],[-15.2,27.3],[-17.7,25.2]],10.7,-.31,-.59,3.2,4.1,17),
    plate([[.2,22.5],[2,22.4],[4.9,26.1],[4.3,27.8],[2.8,27.5],[1.1,25.8]],11.3,-.31,-.64,3.7,4.8,18),
    plate([[10.3,16.6],[11.9,14.6],[14.4,15.7],[15.4,18.5],[14.2,20.2],[12.8,19.4]],12.5,-.53,-.43,4.3,4.9,19)
];
function signedDistance(edges,x,z){
    let best=Infinity,inside=false;
    for(const e of edges){
        const u=x-e.x,v=z-e.z,t=Math.max(0,Math.min(1,(u*e.dx+v*e.dz)*e.inv));
        best=Math.min(best,(u-t*e.dx)**2+(v-t*e.dz)**2);
        if((e.z>z)!==(e.bz>z)&&u<e.dx*v/e.dz)inside=!inside;
    }
    return (inside?-1:1)*Math.sqrt(best);
}
export function faultHeight(x,z){
    let result=-5;
    const warp=(noise(x*.087,z*.093,13)-.5)*4.3+(noise(x*.31,z*.24,7)-.5)*1.25;
    const shear=(noise(x*.10,z*.07,21)-.5)*3.4;
    for(const b of beds){
        if(x<b.minX||x>b.maxX||z<b.minZ||z>b.maxZ)continue;
        const scale=b.seed>15?.28:1;
        const d=signedDistance(b.edges,x+scale*warp,z+scale*shear);
        if(d>b.foot)continue;
        const top=b.zTop+(x-b.cx)*b.dipX+(z-b.cz)*b.dipZ;
        const relief=scale*((noise(x*.26,z*.23,b.seed)-.5)*2.2+(noise(x*.085,z*.12,b.seed)-.5)*4.2);
        const joint=x*.39+z*.21+1.54*noise(x*.09,z*.08,21);
        const split=1-smooth(.025,.17,Math.abs(Math.sin(joint)));
        const scarp=smooth(-.9*scale,b.foot*.25,d);
        const talus=smooth(b.foot*.16,b.foot,d);
        let h=top-b.depth*scarp-(top-b.depth+5)*talus;
        h+=relief*(1-talus)-split*scale*(1.0+2.8*scarp)*(1-talus);
        // 高程沿倾斜岩层分级，临空面有硬层卷边和页岩退台。
        const dip=.18*x-.11*z+1.3*noise(x*.072,z*.062,3),interval=3.1*scale;
        const phase=(h-dip)/interval,frac=phase-Math.floor(phase);
        h+=interval*(smooth(.31,.80,frac)-frac)*.89*scarp*(1-talus);
        result=Math.max(result,h);
    }
    if(x < -51 && x > -107 && z > -46 && z < 7 && result > 4){
        // 同一条断裂在上盘拉开深槽，在下盘埋入崩积坡。
        const envelope=smooth(3,31,result)*smooth(-107,-91,x)*(1-smooth(-60,-51,x));
        const strike=x+.29*(z+23)+1.3*noise(x*.14,z*.17,9);
        const breakAt=(center,width)=>1-smooth(.32,width,Math.abs(strike-center));
        const notch=9.6*breakAt(-79.7,3.20)+6.7*breakAt(-68.8,2.50)+4.4*breakAt(-89.4,2.25);
        const shoulder=smooth(-82.3,-81.1,strike)*(1-smooth(-77.4,-73.7,strike));
        const uprift=4.8*shoulder+3.5*smooth(-75.8,-75.0,strike)*(1-smooth(-72.1,-70.0,strike));
        result+=envelope*(uprift-notch+1.55*(noise(x*.30,z*.18,46)-.5));
    }
    // 崖背的抬升在山道和观星台之前衰减为零，潮沟底部保持原标高。
    if(result>8 && (x<-51 || x>42)){
        const west=x<0, a=west?x+.29*z:x-.18*z;
        const mask=smooth(8,40,result)*(west?smooth(-106,-87,x)*(1-smooth(-63,-51,x))*smooth(-48,-26,z)*(1-smooth(-7,6,z)):
            smooth(42,51,x)*(1-smooth(60,72,x))*smooth(-67,-54,z)*(1-smooth(-42,-32,z)));
        const tooth=(c,w)=>Math.exp(-(((a-c)/w)**2));
        const relief=west?10*tooth(-88,5.8)-7*tooth(-80,1.9)+5*tooth(-71,3.6)-4*tooth(-67,1.6):
            10*tooth(63,5)-4*tooth(58,1.9)+4*tooth(53,2);
        result+=mask*(relief+3.8*(noise(a*.45,z*.21,18)-.5));
    }
    // 在旧地层的迎海面做长短不一的冲刷沟和斜向岩槛。避开观星塔与主涧。
    if(result>1&&(x<-51||x>45)){
        const w=x<0,slope=smooth(1,11,result)*(w?smooth(-111,-93,x)*(1-smooth(-62,-51,x))*smooth(-49,-33,z)*(1-smooth(2,14,z)):
            smooth(45,53,x)*(1-smooth(66,77,x))*smooth(-62,-44,z)*(1-smooth(-18,-7,z)));
        if(slope>0){
            const u=x+(w?.29:-.37)*z+4.1*(noise(x*.084,z*.106,50)-.5);
            const k=noise(u*.182,z*.049,38),f=noise(u*.57,z*.12,18);
            const chasm=1-smooth(.012,.125,Math.abs(k-.48));
            const level=result+.21*u+3.8*noise(x*.11,z*.104,6);
            const ledge=level/8.4-Math.floor(level/8.4);
            const lip=4.8*(smooth(.17,.81,ledge)-ledge);
            result+=slope*(lip+4.7*(k-.49)+2.5*(f-.5)-chasm*(2.+4.*f));
        }
    }
    // 西脊的风口切穿旧顶，左右两块上盘在风口之前分岔。
    if(x< -54 && result>24){
        const cleft=x+.31*(z+16)+80+1.25*noise(x*.13,z*.21,13);
        const deep=smooth(-47,-32,z)*(1-smooth(-9,3,z));
        result-=deep*smooth(24,53,result)*(13+19*(1-smooth(1.4,6.7,Math.abs(cleft))));
    }
    if(x>44&&z>-32&&z<-7){
        const bay=1-smooth(.62,1.18,Math.hypot((x-57)/9.4,(z+14)/9.6));
        result+=(Math.min(-2.1,result)-result)*bay;
    }
    return result;
}

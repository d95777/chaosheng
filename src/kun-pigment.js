import * as T from 'three';
import {randomSource} from './strata-noise.js';

// 红、绿、蓝分别记录金色侧线、珍珠色斑和深色皮纹；两侧共享纹样的生长方向。
export function flankPigment(){
    const width=3072,height=1024,canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;const c=canvas.getContext('2d');
    c.fillStyle='#000';c.fillRect(0,0,width,height);
    for(const side of [-1,1])for(const wrap of [-1,0,1]){
        const rand=randomSource(202312+side*561);
        const pos=(u,a)=>[u*width,height*(1-(side>0?a/(2*Math.PI):.5-a/(2*Math.PI))+wrap)];
        const dot=(u,a,rx,ry,color)=>{
            const [x,y]=pos(u,a);c.beginPath();c.fillStyle=color;c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();
        };
        function stroke(points,width,color){
            c.beginPath();c.moveTo(...pos(...points[0]));
            for(let i=1;i+2<points.length;i+=3)c.bezierCurveTo(...pos(...points[i]),...pos(...points[i+1]),...pos(...points[i+2]));
            c.lineWidth=width;c.lineCap='round';c.strokeStyle=color;c.stroke();
        }
        // 横向侧线在肩部回卷，金边与深色外缘间留一层薄薄的浅色表皮。
        const tendrils=[
            [[.12,.20],[.22,.44],[.27,.08],[.37,.30],[.45,.51],[.48,.66],[.55,.52],[.58,.43],[.56,.30],[.535,.34],[.513,.39],[.536,.47],[.548,.424]],
            [[.33,.26],[.43,.17],[.49,.55],[.60,.57],[.67,.62],[.73,.34],[.80,.34],[.84,.32],[.86,.41],[.91,.32]],
            [[.53,.57],[.58,.78],[.66,.77],[.71,.64],[.75,.52],[.72,.44],[.696,.48],[.679,.52],[.694,.58],[.706,.55]],
            [[.58,.12],[.64,.10],[.67,.29],[.74,.30],[.80,.33],[.82,.20],[.89,.14]],
            [[.20,.46],[.30,.65],[.35,.42],[.41,.49],[.46,.55],[.45,.63],[.43,.60]]
        ];
        for(const path of tendrils){
            stroke(path,5.8,'rgb(0,0,110)');stroke(path,2.55,'rgb(201,37,0)');
        }
        for(let j=0;j<3400;j++){
            const u=.04+.93*rand(),a=-.30+1.53*rand(),patch=Math.sin(u*34+4*Math.sin(a*7))*Math.cos(a*9-u*17);
            if(patch<-.15&&rand()<.8)continue;
            const scale=.30+2.0*rand()**2;
            dot(u,a,scale*(1.25+rand()*1.4),scale*.62,'rgb(0,'+Math.round(28+rand()*150)+',0)');
        }
        for(let j=0;j<62;j++){
            const u=.20+.67*rand(),a=-.18+rand()*.95,du=.002+rand()*.013,da=.016+rand()*.045;
            stroke([[u,a],[u+du*.38,a+da*.2],[u+du*.8,a+da*.62],[u+du,a+da]],.65+1.2*rand(),'rgb(0,70,22)');
        }
        for(let i=0;i<92;i++){
            const u=.10+i*.009+.002*rand(),a=.04+.14*Math.sin(9.8*u)+.035*Math.sin(45*u);
            dot(u,a,1.4+rand()*1.5,.75+rand(),'rgb(100,155,0)');
        }
    }
    const map=new T.CanvasTexture(canvas);map.wrapT=T.RepeatWrapping;map.anisotropy=8;return map;
}

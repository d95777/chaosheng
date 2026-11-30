import * as T from 'three';
import {V} from './world.js';
import {vessel,bench} from './court-carpentry.js';

export function yardPlan(h){
    const w=h.bw*.89,front=h.bd*.435,door=-.15*w;
    const left=door+.86+h.porch*.13,right=w*.5+.21,out=.49+h.porch*.48;
    const outlines={
        study:[[0,-.35],[.91,-.35],[1,.18],[1,.91],[.84,1],[.18,1],[0,.78]],
        herbs:[[0,-.26],[.78,-.29],[1,-.08],[.97,.79],[.70,1.12],[.13,.98],[0,.64]],
        tea:[[0,-.39],[1,-.39],[1,.89],[.89,1],[0,1]],
        forge:[[0,-.42],[.78,-.42],[1,-.04],[.95,.64],[.68,.94],[.24,1.04],[0,.72]]
    };
    const polygon=outlines[h.use].map(([u,v])=>[left+(right-left)*u,front+out*v]);
    return {x:(left+right)*.5,z:front+out*.49,width:right-left,out,polygon};
}
function leaf(f,p,x,y,z,dx,dy,dz,width){
    const pos=[],ix=[],angle=Math.atan2(dx,dz),cx=Math.cos(angle)*width,cz=-Math.sin(angle)*width;
    const add=(u,v,arch)=>{const at=f.at(x+dx*u+cx*v,y+dy*u+arch,z+dz*u+cz*v);pos.push(at.x,at.y,at.z);};
    add(0,0,0);add(.40,-1,.040);add(.48,0,.074);add(.40,1,.040);add(1,0,0);
    ix.push(0,2,1,0,3,2,1,2,4,2,3,4);
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(ix);g.computeVertexNormals();f.w.add(g,p);g.dispose();
}
function sprig(f,p,x,y,z,h,seed,dry=false){
    const dx=.11*Math.sin(seed*1.4),dz=.10*Math.cos(seed*3.1);
    f.bar([x,y,z],[x+dx,y+h,z+dz],dry?.008:.013,dry?p.wicker:p.stem,.005);
    for(let i=1;i<=7;i++){
        const u=i/8,a=seed+i*2.4,reach=(dry?.08:.14)*(1.2-.57*u);
        leaf(f,dry?p.dryLeaf:p.leaf,x+dx*u,y+h*u,z+dz*u,Math.cos(a)*reach,(dry?-.08:.06)+.035*Math.sin(a),Math.sin(a)*reach,dry?.021:.031);
    }
}
function tray(f,p,x,y,z,r){
    vessel(f,p.wicker,x,y,z,[[.01,0],[r*.87,0],[r,.047],[r,.066],[r-.022,.068],[r-.037,.044]],28);
    for(let i=-3;i<=3;i++){
        const a=r*i*.229,b=Math.sqrt(r*r*.86-a*a);
        f.bar([x+a,y+.028,z-b],[x+a,y+.028,z+b],.009,p.straw);
        f.bar([x-b,y+.030,z+a],[x+b,y+.030,z+a],.009,p.straw);
    }
    for(let i=0;i<13;i++){
        const a=i*2.4,d=r*.70*Math.sqrt(i/13);
        leaf(f,i%3?p.dryLeaf:p.straw,x+Math.cos(a)*d,y+.041,z+Math.sin(a)*d,.069*Math.cos(a),.021,.069*Math.sin(a),.018);
    }
}
export function dressYard(f,p,m,h){
    const {x,z,width,out}=yardPlan(h),floor=.09;
    if(h.use==='study'){
        const r=Math.min(.25,width*.24);
        vessel(f,p.ceramic,x,floor,z,[[.08,0],[r*.75,.025],[r,.24],[r*.94,.29],[r*.82,.30],[r*.70,.25]],24);
        for(let i=0;i<6;i++){
            const a=i*2.4,px=x+.07*Math.cos(a),pz=z+.07*Math.sin(a);
            const tall=.68+.53*(.5+.5*Math.cos(i*4.1+h.x));
            f.bar([px,.31,pz],[px+.12*Math.sin(a),tall+.33,pz+.08*Math.cos(a)],.017,p.stem,.010);
            for(let j=1;j<6;j++){
                const b=a+j*2.32,t=j/6;
                leaf(f,p.leaf,px+.12*t*Math.sin(a),.31+t*tall,pz+.08*t*Math.cos(a),.19*Math.cos(b),.05-.11*t,.19*Math.sin(b),.024);
            }
        }
        const deskZ=h.bd*.435-.26;
        bench(f,p,x,deskZ,width*.95,.61);
        for(let j=0;j<3;j++){
            f.box(.235,.031,.163,p.paper,x-.056+j*.009,.680+.041*j,deskZ);
            f.box(.251,.012,.178,p.blue,x-.056+j*.009,.703+.041*j,deskZ);
        }
        vessel(f,p.ink,x+.14,.66,deskZ,[[.032,0],[.041,.083],[.035,.091]],16);
        f.bar([x+.14,.73,deskZ],[x+.15,.88,deskZ+.026],.007,p.wicker);
        f.bar([x+.14,.73,deskZ],[x+.10,.86,deskZ+.015],.007,p.beam);
        const edge=x+width*.43;
        f.box(.11,.47,out*.69,p.plaster,edge,.30,z);
        f.box(.17,.077,out*.74,p.ridge,edge,.57,z);
    }else if(h.use==='herbs'){
        const r=Math.min(width*.36,.37),ht=.68;
        for(const side of [-1,1]){
            const xx=x+side*r*.83;
            f.bar([xx,floor,z-r*.80],[xx,ht+.04,z-r*.60],.030,p.wicker);
            f.bar([xx,floor,z+r*.80],[xx,ht+.04,z+r*.60],.030,p.wicker);
            f.bar([xx,ht,z-r*.77],[xx,ht,z+r*.77],.031,p.wood);
        }
        tray(f,p,x,ht,z,r);
        // 立筛朝向坡巷，圆形竹圈从侧视也能和茶席或磨轮区别开。
        const ring=Math.min(.43,width*.43),cy=1.13,cz=z-out*.28;
        const point=(a,b)=>[x+a,cy+b*.94,cz-.34*b];
        const hoop=new T.TorusGeometry(ring,.022,8,40);hoop.rotateX(-.33);
        f.w.add(hoop,p.wicker,f.at(x,cy,cz),V(0,f.yaw,0));hoop.dispose();
        for(let k=-5;k<=5;k++){
            const a=k*ring*.165,b=Math.sqrt(ring*ring-a*a);
            f.bar(point(a,-b),point(a,b),.012,p.wicker);
            f.bar(point(-b,a),point(b,a),.012,p.straw);
        }
        f.box(width*.83,.135,.225,p.ochre,x,.157,z-out*.30);
        for(let i=0;i<5;i++)sprig(f,p,x+width*(i/5-.38)*.80,.225,z-out*.30,.17+(i%2)*.092,1.21*i);
        const front=h.bd*.435;
        const w=h.bw*.89;f.bar([w*.02,2.15,front+.20],[w*.43,2.15,front+.20],.024,p.wicker);
        for(let i=0;i<4;i++)for(let j=0;j<4;j++){
            const xx=w*(.06+i*.11)+.022*Math.sin(j*2);
            sprig(f,p,xx,2.12,front+.20+.022*Math.cos(j*2),-.22-.11*Math.cos(i+j)**2,j*1.8+i,true);
        }
    }else if(h.use==='forge'){
        const wheel=Math.min(.34,width*.34),y=floor+.26+wheel;
        for(const sign of [-1,1]){
            const px=x+sign*.15;
            f.bar([px,floor,z-.22],[px,y,z],.065,p.beam);
            f.bar([px,floor,z+.25],[px,y,z],.065,p.beam);
        }
        const g=new T.CylinderGeometry(wheel,wheel,.17,36);g.rotateZ(Math.PI/2);
        f.w.add(g,p.grit,f.at(x,y,z),V(0,f.yaw,0));g.dispose();
        f.bar([x-.24,y,z],[x+.24,y,z],.034,m.bronze);f.bar([x+.23,y,z],[x+.23,y+.13,z+.05],.025,p.beam);
        f.box(width*.72,.15,.27,m.stone,x,floor+.075,z-out*.26);
        f.box(width*.57,.015,.18,p.pool,x,floor+.153,z-out*.26);
    }else{
        for(let j=0;j<6;j++)f.box(width*.96,.055,out*.94/6-.009,p.wood,x,.062,z+out*.94*((j+.5)/6-.5));
        const rad=Math.min(.27,width*.28);
        vessel(f,p.wood,x,floor,z,[[rad*.58,0],[rad*.39,.09],[rad*.35,.33],[rad*.92,.34],[rad,.39]],28);
        vessel(f,p.ceramic,x-.035,floor+.39,z,[[.035,0],[.075,.035],[.077,.076],[.053,.109],[.044,.115],[.025,.127]],24);
        f.bar([x+.045,floor+.445,z],[x+.100,floor+.49,z],.026,p.ceramic,.014);
        for(const sign of [-1,1])vessel(f,p.paper,x+sign*.13,floor+.39,z+.045,[[.020,0],[.034,.035],[.032,.044],[.027,.041]],18);
        vessel(f,p.wood,x,floor,z+out*.32,[[.10,0],[.084,.15],[.15,.17],[.15,.205]],20);
    }
}

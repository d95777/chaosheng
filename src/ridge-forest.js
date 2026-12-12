import * as T from 'three';
import {randomSource,noise,smooth} from './strata-noise.js';
import {ground,cityOccupied,marketSites} from './mountain-city.js';
import {nearWatercourse} from './fall-channel.js';
import {windPine} from './coastal-plants.js';

// 一条侧枝上聚生不同仰角的短枝，每条短枝按针叶束分出有暗面的折扇。
// 所有小枝都是不透明三角面，视线掠过枝梢能看穿间隙，阴影沿用相同轮廓。
export function pineSpray(seed=3741){
    const rnd=randomSource(seed),p=[],rgb=[],ids=[];
    function pt(x,y,z,v){
        p.push(x,y,z);rgb.push(.89*v,v,.95*v);
        return p.length/3-1;
    }
    for(let j=0;j<10;j++){
        const a=j*2.4+rnd()*.8,cs=Math.cos(a),sn=Math.sin(a),
              len=.44+rnd()*.64,cy=.09+rnd()*.22-.23*len;
        const base=pt(0,-.11,0,.27);
        const tip=pt(cs*len,cy+.16,sn*len,1.2);
        let prev=base;
        for(let k=0;k<=8;k++){
            const b=k*Math.PI/4, f=.51+Math.cos(b)*(.49+.25*rnd()),w=Math.sin(b)*(.14+.19*rnd());
            const h=cy*f+.16*rnd()+.04;
            const idx=pt(cs*f*len-sn*w,h,sn*f*len+cs*w,.50+.63*rnd());
            if(k) ids.push(base,prev,idx, idx,prev,tip);
            prev=idx;
            if(k%2===0){
                const m=f*len+.09+rnd()*.15, l=w*1.32;
                const lead=pt(cs*m-sn*l,h+.12+rnd()*.17,sn*m+cs*l,1.35);
                const side=pt(cs*f*len-sn*(w+.13),h-.06,sn*f*len+cs*(w+.13),.68);
                ids.push(idx,side,lead,base,side,idx);
            }
        }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setIndex(ids);g.computeVertexNormals();
    return g;
}

export function plantRidgeForests(scene,world,groom,cliffStands=[]){
    const r=randomSource(710129),sprays=[],wood=[],sites=[],up=new T.Vector3(0,1,0);
    const V=(...p)=>new T.Vector3(...p),d=new T.Object3D();
    // 地表覆被与根际遮蔽使用同一批落点。红色为密度，绿色为对应标高。
    const n=384, soil=new Uint8Array(n*n*4);
    function stain(x,y,z,size){
        const u=2*(x+110),v=2*(z+90),rad=size*2;
        for(let j=Math.max(0,Math.floor(v-rad));j<=Math.min(n-1,v+rad);j++){
            for(let i=Math.max(0,Math.floor(u-rad));i<=Math.min(n-1,u+rad);i++){
                const k=(j*n+i)*4,w=255*(1-smooth(.09,1,Math.hypot(u-i,v-j)/rad));
                if(w>soil[k]){soil[k]=w;soil[k+1]=Math.min(255,Math.max(0,Math.round(y*2.55)));}
            }
        }
    }
    function branch(a,b,w){
        d.position.lerpVectors(a,b,.5);d.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize());
        d.scale.set(w,a.distanceTo(b)*1.09,w);d.updateMatrix();
        wood.push([d.matrix.clone(),new T.Color('#503c2b')]);
    }
    function needles(p,s,yaw,c,tilt){
        d.position.copy(p);d.rotation.set((r()-.5)*.32,yaw,tilt,'YXZ');
        d.scale.set(s,s*(.8+.40*r()),s*(.55+.44*r()));d.updateMatrix();
        sprays.push([d.matrix.clone(),c]);
    }
    const needlesDark=new T.Color('#143631'),needlesLight=new T.Color('#779044');
    function plant(x,y,z,s,angle,low,grade){
        const foot=V(x,y-.19*s,z),wind=V(Math.cos(angle),0,Math.sin(angle));
        const reach=(.41+grade*.52+r()*.73)*s;
        const elbow=foot.clone().addScaledVector(wind,reach);elbow.y+=s*(.67+r()*.32);
        const knee=elbow.clone().addScaledVector(wind,(-.79+r()*.71)*s);knee.y+=1.05*s;
        const cross=.44*s*Math.sin(x*5.28+z*.37);
        knee.x+=cross*wind.z;knee.z-=cross*wind.x;
        const top=knee.clone().addScaledVector(wind,(.3+r()*.82)*s);top.y+=s*(.89+.98*r());
        const tone=needlesDark.clone().lerp(needlesLight,.11+.77*noise(x*.12,z*.12,8)*r());
        if(y<30&&noise(x*.075,z*.072,12)>.69)tone.set('#9e5622');
        stain(x,y,z,(low?2.45:3.6)*s);
        if(low){
            for(let j=0;j<4;j++){
                const a=j*2.4+r(),dx=.81*s*Math.cos(a),dz=.81*s*Math.sin(a);
                const h=ground(x+dx,z+dz);if(Math.abs(y-h)>s*.84)continue;
                needles(V(x+dx,h+.05*s,z+dz),s*(.66+r()*.57),a,tone.clone().multiplyScalar(1.12),.22);
            }
            return;
        }
        const rootTurn=foot.clone().lerp(elbow,.29).addScaledVector(wind,-.23*s);
        const crook=knee.clone().lerp(top,.59).addScaledVector(wind,.29*s);
        branch(foot,rootTurn,.20*s);branch(rootTurn,elbow,.161*s);branch(elbow,knee,.117*s);
        branch(knee,crook,.091*s);branch(crook,top,.051*s);
        for(let j=0;j<3;j++){
            const a=angle+2.1*j,dx=.47*s*Math.cos(a),dz=.47*s*Math.sin(a),h=ground(x+dx,z+dz);
            if(Math.abs(h-y)<s*.83)branch(foot.clone().lerp(elbow,.37),V(x+dx,h-.12,z+dz),s*.07);
        }
        for(let j=0;j<7;j++){
            const u=(j+r()*.36)/7,a=angle+j*2.4+.4*r();
            const base=u<.48?elbow.clone().lerp(knee,u/.48):u<.79?
                knee.clone().lerp(crook,(u-.48)/.31):crook.clone().lerp(top,(u-.79)/.21);
            const span=(.77+r()*.96)*(1-.42*u)*s*(j===0?1.53:1.0);
            const end=base.clone().add(V(span*Math.cos(a),s*(.06+.36*r()),span*Math.sin(a)));
            const joint=base.clone().lerp(end,.53);joint.y-=s*(j===0?.38:.15);
            branch(base,joint,s*.059);branch(joint,end,s*.037);
            const size=s*(.71+r()*.58)*(1-.3*u);
            needles(end,size,a,tone.clone().multiplyScalar(.80+.58*u),-.13+r()*.21);
            if(j%2===0){
                const side=joint.clone().add(V(-.42*s*Math.sin(a),s*.25,.42*s*Math.cos(a)));
                branch(joint,side,s*.029);needles(side,size*.64,a+1.2,tone.clone(),.16);
            }
        }
        needles(top,.93*s,angle,tone.clone().multiplyScalar(1.54),-.15);
    }
    // 先选连续岩棚，再落主干与林下幼株。陡壁不再逐点铺满亮色树冠。
    for(let trial=0;trial<11800&&sites.length<520;trial++){
        const west=trial%5<2,east=!west&&trial%5<4;
        const x=west?-99+55*r():east?16+54*r():-42+67*r();
        const z=west?-42+54*r():east?-61+49*r():-29+49*r(),y=ground(x,z);
        if(y<3.6 || nearWatercourse(x,z,2.6)||cityOccupied(x,z,2.1)||
          marketSites.some(p=>Math.hypot(p.x-x,p.z-z)<3.9)||
          (x>26&&x<43&&z<-23&&z>-43)|| (x>-39&&x<-13&&z<-18&&z>-32)||
          (!west&&!east&&Math.abs(x+4)<10) || (z>0&&Math.abs(x+8)<17))continue;
        const E=ground(x+.76,z),W=ground(x-.76,z),N=ground(x,z-.76),S=ground(x,z+.76);
        const grade=Math.hypot(E-W,S-N)/1.52;
        if(grade>1.62||Math.max(E,W,N,S)-y>1.45)continue;
        const grove=noise(x*.072+y*.024,z*.085,9)*.69+noise(x*.18,z*.14,27)*.31;
        if(grove<.41+r()*.135)continue;
        const low=grade>1.18||r()<.23;
        const size=(west||east?1.25:.74)*(.58+r()*.71)*(low?.59:1)*(1-.21*smooth(.55,1.4,grade));
        if(sites.some(p=>(p.x-x)**2+(p.z-z)**2<(1.1*(p.size+size))**2))continue;
        sites.push({x,y,z,size});
        const heading=Math.atan2(N-S,W-E)+.68*(r()-.5);
        if(size>1.02&&sites.length%6===0&&grade<.85){
            windPine(world,groom,x,y-.1,z,size,heading);stain(x,y,z,3.65*size);
        }else plant(x,y,z,size,heading,low,grade);
    }
    // 岩壁的迎风裂隙只挑有后靠的台阶；共生的小松沿裂隙延伸，不在整面崖壁作等距散点。
    for(let i=0;i<2300;i++){
        const west=i%2===0,x=west?-93+r()*42:46+r()*23,z=west?-23+27*r():-32+22*r(),y=ground(x,z);
        if(y<5||y>66||cityOccupied(x,z,2)||nearWatercourse(x,z,2.8))continue;
        const fall=y-ground(x,z+.83),rear=ground(x,z-.6)-y;
        if(fall<1.1||fall>4.6||rear<-.2||rear>1.7||noise(x*.12,z*.10+.036*y,19)<.55)continue;
        if(sites.some(p=>(p.x-x)**2+(p.z-z)**2+.16*(p.y-y)**2<11))continue;
        const size=.54+.56*r(),angle=.55+r()*1.78;
        sites.push({x,y,z,size});plant(x,y,z,size,angle,false,1.3);
        for(let j=0;j<6;j++){
            const a=x+(r()-.5)*5,b=z+(r()-.5)*1.5,h=ground(a,b);
            if(h>3&&Math.abs(y-h)<2.85&&!cityOccupied(a,b,1.3)&&!nearWatercourse(a,b,2))
                plant(a,h,b,.24+r()*.41,angle,true,.4);
        }
    }
    for(const {x,y,z,up,angle,size,old,grove} of cliffStands){
        if(!old&&size>.64)plant(x,y,z,size,angle,false,1.5*(1-up));
        stain(x,y,z,2.85*size);
        const moss=new T.Color('#304d28').lerp(new T.Color('#9fba52'),.19+.53*grove);
        // 匍匐枝从岩面根点向外伸展，迎风面更短，枝基沉进岩层。
        for(let i=0;i<5;i++){
            const a=angle+(r()-.5)*3.4,span=(.14+.56*r())*size;
            const pos=V(x+Math.cos(a)*span,y+size*(.08+.17*r())-span*(1-up),z+Math.sin(a)*span);
            needles(pos,size*(.62+.54*r()),-a,moss.clone().multiplyScalar(.53+.53*r()),-.16-.47*(1-up));
        }
    }
    for(const [items,geo] of [[sprays,pineSpray()],[wood,new T.CylinderGeometry(.39,1,1,5)]]){
        const leaf=items===sprays;
        const mesh=new T.InstancedMesh(geo,new T.MeshStandardMaterial({roughness:.96,vertexColors:leaf,side:leaf?T.DoubleSide:T.FrontSide}),items.length);
        items.forEach(([a,c],i)=>{mesh.setMatrixAt(i,a);mesh.setColorAt(i,c);});
        mesh.castShadow=mesh.receiveShadow=true;mesh.name=leaf?'迎风松冠':'斜生松干';scene.add(mesh);
    }
    const tex=new T.DataTexture(soil,n,n);
    tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;return tex;
}

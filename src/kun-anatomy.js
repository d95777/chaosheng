import * as T from 'three';

const gauss=(x,r)=>Math.exp(-x*x/(r*r));
const smooth=(a,b,x)=>T.MathUtils.smoothstep(x,a,b);
const eyeX=13.94,eyeLat=.215;
const follicles=[[15.8,-.10],[16.8,-.143],[17.6,-.077],[18.35,-.14],[19.34,-.04],[20.08,-.119],[20.8,-.012],[21.36,-.084],[21.93,.020],[22.35,-.076],[17.15,-.55],[18.6,-.53],[20.1,-.47],[21.35,-.50]];
function mouth(x){
    return -.395+.23*smooth(10.7,21.2,x)-.10*gauss(x-19.8,3.1);
}
// 平面与沟槽均刻在主体截面上。两侧的颌线在吻端随截面闭合。
export function facePlane(x,a,p){
    const side=Math.cos(a)<0?-1:1;
    const lat=Math.atan2(Math.sin(a),Math.abs(Math.cos(a)));
    const taper=1-smooth(22.77,23.4,x);
    if(x<-7||!taper)return p;
    const dx=x-eyeX,dy=lat-eyeLat;
    const arch=.235-.026*dx+.037*gauss(dx,1.1);
    const orbit=-.46*gauss(dx,1.47)*gauss(dy,.148)
        +.37*gauss(dx+.10,1.96)*gauss(dy-arch,.128)
        +.18*gauss(dx+.30,1.48)*gauss(dy+.154,.079);
    const cheek=.68*gauss(x-11.08,2.35)*gauss(lat+.08,.27)
        -.22*gauss(x-12.49,1.58)*gauss(lat+.08,.087);
    const lip=mouth(x),m=lat-lip;
    const jawBand=smooth(9.3,12.15,x)*(1-.68*smooth(21.35,23.39,x));
    const mandible=jawBand*(-.32*gauss(m,.043)+.113*gauss(m-.068,.058)
        +.31*gauss(m+.144,.098)+.27*gauss(m+.36,.19));
    const hinge=.30*gauss(x-11.0,1.48)*gauss(lat+.38,.24);
    const shoulder=.59*gauss(x-5.45,3.4)*gauss(lat+.09,.40)
        +.69*gauss(x-5.9,2.63)*gauss(lat+.31,.19)
        -.13*gauss(x-3.35,2.62)*gauss(lat+.44,.078);
    // 角床前薄后厚，额骨向眉后延伸，鳍根的后方保留肩胛沟。
    const hornRoot=.77*gauss(x-14.02,2.18)*gauss(lat-.79,.231)
        +.24*gauss(x-15.53,1.86)*gauss(lat-.64,.103);
    const chinDrop=.74*jawBand*gauss(x-17.9,4.40)*smooth(.23,.99,-Math.sin(lat));
    // 颌底褶皱顺着嘴角向后收束；额侧的软组织从鼻梁转进眼角。
    let folds=0;
    const pleatWeight=smooth(6,12,x)*(1-smooth(20.8,23.2,x));
    for(let i=0;i<5;i++){
        const line=-.64-i*.153+.085*Math.sin((x-13.2)*.27+i*.61)+.015*(x-13.);
        folds+=pleatWeight*(.123*gauss(lat-line,.061)-.063*gauss(lat-line+.065,.045));
    }
    folds+=.32*gauss(x-17.23,2.55)*gauss(lat-(.41+.043*(17.-x)),.115)
          -.105*gauss(x-16.72,2.12)*gauss(lat-(.31+.043*(17.-x)),.056);
    folds+=.29*gauss(x-14.5,2.1)*gauss(lat-.87,.26)*Math.cos((lat-.79)*12.+.74*(x-14.5));
    if(x>15.3)for(const [cx,cy] of follicles){
        if(Math.abs(x-cx)>.68)continue;
        const k=((x-cx)/.156)**2+((lat-cy)/.030)**2;
        folds+=.115*Math.exp(-k*.45)-.151*Math.exp(-k*3.2);
    }
    const rostrum=gauss(x-18.2,3.84);
    folds+=rostrum*(.27*gauss(lat-(1.17+.043*(x-18.)),.110)
         -.14*gauss(lat-(1.02+.048*(x-18.)),.093))
         -.20*gauss(x-15.95,3.1)*gauss(lat-1.57,.091);
    folds+=.22*gauss(x-12.7,2.12)*gauss(lat-.018,.095)
          -.085*gauss(x-12.1,1.88)*gauss(lat+.128,.050);
    const sculpt=(orbit+cheek+mandible+hinge+shoulder+hornRoot+folds)*taper;
    p.y+=sculpt*Math.sin(lat)-taper*chinDrop;
    p.z+=side*sculpt*Math.cos(lat);
    return p;
}
// 眼窝边界取自主身网格的经纬线，边界顶点在两块网格上逐点重合。
const firstRow=298,lastRow=340,bottomRing=-7,topRing=21;
const bodyRows=392,bodyRings=224;
const sectionX=i=>-27+50.4*i/bodyRows,sectionLat=j=>2*Math.PI*j/bodyRings;
export function eyeOpening(row,ring){
    const lat=ring<bodyRings/4?ring:ring<3*bodyRings/4?bodyRings/2-1-ring:ring-bodyRings;
    return row>=firstRow&&row<lastRow&&lat>=bottomRing&&lat<topRing;
}
function socketBoundary(){
    const ring=[];
    function edge(x0,a0,x1,a1,n){
        for(let i=0;i<n;i++){
            const u=i/n;ring.push([sectionX(x0+(x1-x0)*u),sectionLat(a0+(a1-a0)*u)]);
        }
    }
    edge(lastRow,bottomRing,lastRow,topRing,topRing-bottomRing);
    edge(lastRow,topRing,firstRow,topRing,lastRow-firstRow);
    edge(firstRow,topRing,firstRow,bottomRing,topRing-bottomRing);
    edge(firstRow,bottomRing,lastRow,bottomRing,lastRow-firstRow);
    ring.push(ring[0]);return ring;
}
export function buildEyes(w,physical,side,on,faceMaterial,skinColor){
    const cornea=physical('#ffffff',.095,0,true);
    cornea.name='角膜';cornea.side=T.DoubleSide;
    cornea.vertexColors=true;
    const width=1.33;
    const skin=(x,h)=>on(eyeX+x,eyeLat+h);
    // 眼裂两端回到眶骨。吻侧收尖，颞侧的上睑缓缓弯向眼尾。
    function edges(u){
        const bell=Math.sin(Math.PI*u),axis=.024*(2*u-1)-.013*Math.sin(2*Math.PI*u);
        return [axis-.097*bell**.86*(.80+.30*u),axis+.084*bell**.80*(1.19-.44*u)];
    }
    function envelope(x,h){
        const p=skin(x,h),u=T.MathUtils.clamp(.5+.5*x/width,0,1);
        const bell=Math.sin(Math.PI*u);
        const level=skin(x,0).z*side;
        const dome=.33+.105*x-.46*((h+.014)/.114)**2+.38*gauss(x-.26,.68)*gauss(h+.010,.088);
        p.z=side*(T.MathUtils.lerp(p.z*side,level+dome,bell)+.012);
        return p;
    }
    const xyz=[],rgb=[],indices=[],cols=112,rows=56;
    const sclera=new T.Color('#425550'),amber=new T.Color('#b49c70'),deep=new T.Color('#0c1a19'),limbus=new T.Color('#293c39');
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
        const u=i/cols,v=j/rows,x=(2*u-1)*width,[bottom,top]=edges(u),h=T.MathUtils.lerp(bottom,top,v);
        const p=envelope(x,h);
        const dx=(x-.45)/.535,dy=(h-.039)/.096,r=Math.hypot(dx,dy),theta=Math.atan2(dy,dx);
        const fibers=.5+.5*Math.sin(39*theta+1.7*Math.sin(theta*9)+r*7.4);
        const col=sclera.clone().lerp(limbus,1-smooth(.94,1.08,r));
        const iris=amber.clone().multiplyScalar(.65+.43*fibers+.24*Math.max(0,-dy));
        col.lerp(iris,1-smooth(.82,.97,r)).lerp(deep,1-smooth(.49,.57,r));
        col.multiplyScalar(.80+.20*(1-v));
        xyz.push(p.x,p.y,p.z);rgb.push(col.r,col.g,col.b);
        if(i<cols&&j<rows){const k=j*(cols+1)+i;indices.push(k,k+1,k+cols+1,k+1,k+cols+2,k+cols+1);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.setIndex(indices);g.computeVertexNormals();w.add(g,cornea);g.dispose();
    const boundary=socketBoundary(),radialSteps=32,vertices=[],tex=[],tonal=[],triangles=[];
    for(let j=0;j<=radialSteps;j++)for(let i=0;i<boundary.length;i++){
        const v=j/radialSteps,[bx,ba]=boundary[i];
        const phi=Math.atan2((ba-eyeLat)/.38,(bx-eyeX)/2.7);
        const u=(1+Math.cos(phi))*.5,edge=edges(u)[Math.sin(phi)>0?1:0];
        const ex=(2*u-1)*width,eh=eyeLat+edge;
        const x=T.MathUtils.lerp(eyeX+ex,bx,v),lat=T.MathUtils.lerp(eh,ba,v);
        const p=on(x,lat),baseEdge=skin(ex,edge),lip=envelope(ex,edge);
        const bell=Math.sin(Math.PI*u),upper=Math.sin(phi)>0;
        const distance=Math.hypot((x-eyeX-ex)*.80,(lat-eh)*6.6);
        const cover=gauss(distance,upper?.60:.46)*(1-smooth(.72,.98,v));
        const rim=(upper?.092:.044)*bell*gauss(distance-.035,.073);
        const crease=(upper?.064:.019)*bell*gauss(distance-.61,.19);
        p.z+=(lip.z-baseEdge.z)*cover+side*(rim-crease);
        vertices.push(p.x,p.y,p.z);
        const a=side>0?lat:Math.PI-lat,bodyColor=skinColor(x,a,p);
        tonal.push(bodyColor.r,bodyColor.g,bodyColor.b);tex.push((x+27)/50.4,T.MathUtils.euclideanModulo(a,2*Math.PI)/(2*Math.PI));
        if(i+1<boundary.length&&j<radialSteps){
            const k=j*boundary.length+i;
            if(side>0)triangles.push(k,k+boundary.length,k+1,k+1,k+boundary.length,k+boundary.length+1);
            else triangles.push(k,k+1,k+boundary.length,k+1,k+boundary.length+1,k+boundary.length);
        }
    }
    const socket=new T.BufferGeometry();
    socket.setAttribute('position',new T.Float32BufferAttribute(vertices,3));socket.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
    socket.setAttribute('color',new T.Float32BufferAttribute(tonal,3));socket.setIndex(triangles);socket.computeVertexNormals();
    // 外圈采用原头皮的切向法线，使颊部一直连续到睑缘。
    const normal=socket.getAttribute('normal'),last=radialSteps*boundary.length;
    for(let i=0;i<boundary.length;i++){
        const [x,a]=boundary[i],n=on(x+.015,a).sub(on(x-.015,a)).cross(on(x,a+.004).sub(on(x,a-.004))).normalize().multiplyScalar(side);
        normal.setXYZ(last+i,n.x,n.y,n.z);
    }
    w.add(socket,faceMaterial);socket.dispose();
}

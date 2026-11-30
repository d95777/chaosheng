import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {headShape,handShape} from './disciple-anatomy.js';

const vec=(x,y,z)=>new T.Vector3(x,y,z);
const tau=Math.PI*2;
const mix=T.MathUtils.lerp;
const sat=x=>Math.min(1,Math.max(0,x));
const skinMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.69});
const silk=new T.MeshStandardMaterial({vertexColors:true,roughness:.84,side:T.DoubleSide});
silk.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 textile;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\ntextile=position;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 textile;')
        .replace('#include <color_fragment>',`#include <color_fragment>
            float warp=sin(textile.y*1800.+sin(textile.x*300.))*sin((textile.x+textile.z)*1450.);
            float visibility=1.-smoothstep(.35,2.3,length(fwidth(textile))*1400.);
            diffuseColor.rgb*=1.+.13*warp*visibility+.019*sin(textile.y*46.+textile.x*19.);`);
};
const eyes=new T.MeshStandardMaterial({vertexColors:true,roughness:.33});
function mesh(g,mat){
    const o=new T.Mesh(g,mat);o.castShadow=true;o.receiveShadow=true;return o;
}
function dye(g,color){
    if(g.attributes.color)return g;
    const a=new Float32Array(g.attributes.position.count*3),c=new T.Color(color);
    for(let i=0;i<a.length;i+=3)c.toArray(a,i);
    g.setAttribute('color',new T.BufferAttribute(a,3));return g;
}
function bundle(list,mat=silk){
    const g=mergeGeometries(list.map(v=>{v.deleteAttribute('uv');return v;}));
    list.forEach(v=>v.dispose());return mesh(g,mat);
}
function oval(color,x,y,z,rx,ry,rz){
    const g=new T.SphereGeometry(1,24,15);g.scale(rx,ry,rz);g.translate(x,y,z);return dye(g,color);
}
function cord(color,points,r){
    const c=new T.CatmullRomCurve3(points.map(p=>vec(...p)));
    return dye(new T.TubeGeometry(c,Math.max(8,points.length*3),r,7,false),color);
}
function band(path,width,color){
    const c=new T.CatmullRomCurve3(path.map(p=>vec(...p))),p=[],ix=[];
    for(let i=0;i<=24;i++){
        const at=c.getPoint(i/24),t=c.getTangent(i/24),len=Math.hypot(t.x,t.y)||1;
        for(const sign of [-1,1])p.push(at.x+sign*width*t.y/len,at.y-sign*width*t.x/len,at.z);
        if(i){const j=2*i;ix.push(j-2,j-1,j,j-1,j+1,j);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();
    return dye(g,color);
}
// 经纬线沿裁片走向排列。纵褶在束腰处收拢，镶边和暗纹随布面一同弯曲。
function fabric(rows,color,{arc=[-Math.PI,Math.PI],fold=.008,trim=color,pattern=false,hem=false,seed=0}={}){
    const p=[],rgb=[],idx=[],n=Math.max(20,Math.ceil(88*(arc[1]-arc[0])/tau)),m=40;
    const base=new T.Color(color),edge=new T.Color(trim),tint=new T.Color();
    for(let j=0;j<=m;j++){
        const v=j/m,s=v*(rows.length-1),k=Math.min(rows.length-2,Math.floor(s)),f=s-k;
        const row=rows[k].map((a,h)=>mix(a,rows[k+1][h],f));
        for(let i=0;i<=n;i++){
            const u=i/n,a=mix(arc[0],arc[1],u);
            const pleat=Math.sin(11*a+.59*Math.sin(3*a+v*3+seed)+v*.94)
                +.38*Math.sin(19*a-v*2.3+seed);
            const wrinkle=fold*pleat*(.19+.81*(1-v));
            const x=(row[1]+wrinkle)*Math.sin(a),z=(row[2]+wrinkle)*Math.cos(a)+(row[3]||0);
            const y=row[0]+(hem?.014*(1-v)**3*Math.cos(5*a+.7*seed):0);
            p.push(x,y,z);
            const border=hem&&j<=2,selvedge=arc[1]-arc[0]<6.27&&(i<2||i>n-2);
            tint.copy(border||selvedge?edge:base);
            const diamond=pattern&&Math.abs(Math.cos(16*a+seed)*Math.cos(18*v))>.87;
            const value=.98+.046*pleat+.019*Math.sin(a*47+v*23)+(diamond?.075:0);
            tint.multiplyScalar(value);rgb.push(tint.r,tint.g,tint.b);
            if(j&&i){const h=j*(n+1)+i;idx.push(h-n-2,h-n-1,h,h-n-2,h,h-1);}
        }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
function faceGeometry(style){
    const p=[],rgb=[],blink=[],raw=headShape.points,col=new T.Color();
    const skin=new T.Color(style.skin),blush=new T.Color('#b67c67'),lip=new T.Color('#aa6860');
    const gauss=(d,r)=>Math.exp(-((d/r)**2)); // 留在面部网格上的血色和发际线
    for(let i=0;i<raw.length;i+=3){
        const x=raw[i]/3000,y=raw[i+1]/3000,z=raw[i+2]/3000,ax=Math.abs(x);
        const front=sat((z-.86)/.43),mouth=gauss(y-6.645,.105)*gauss(x,.275)*sat((z-1.32)/.13);
        col.copy(skin).lerp(blush,.29*front*gauss(ax-.43,.24)*gauss(y-7.01,.23)).lerp(lip,.85*mouth);
        const frontScalp=sat((z-.28)/1.05);
        const line=6.67+1.20*frontScalp+.13*Math.cos(x*4.4)-.14*ax+.045*Math.sin(x*8+style.seed);
        const ear=ax>.69&&y<7.38&&y>6.78;
        const cap=ear?0:sat((y-line)*11);
        // 发际的精细过渡在像素着色阶段完成。
        const width=style.width*(1+style.jaw*gauss(y-6.64,.34));
        const collar=.76+.24*sat((y-5.57)/.55);
        const xx=x*.110*width*(1+.038*cap)*collar,yy=(y-5.57)*.110+cap*.008,zz=(z-.39)*.108*(1+.034*cap);
        p.push(xx,yy,zz);rgb.push(col.r,col.g,col.b);
        const eyelid=gauss(ax-.317,.13)*gauss(y-7.37,.09)*sat((z-1.22)/.13);
        blink.push(0,-.018*eyelid,.0012*eyelid);
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.setIndex(new T.BufferAttribute(headShape.faces,1));g.computeVertexNormals();
    g.morphAttributes.position=[new T.Float32BufferAttribute(blink,3)];g.morphTargetsRelative=true;
    return g;
}
function complexion(style){
    const mat=skinMat.clone();
    mat.onBeforeCompile=shader=>{
        shader.uniforms.hairPigment={value:new T.Color(style.hair)};
        shader.uniforms.featureSeed={value:style.seed};shader.uniforms.faceWidth={value:style.width};
        shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 scalpCoord;')
            .replace('#include <begin_vertex>','#include <begin_vertex>\nscalpCoord=position;');
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
            varying vec3 scalpCoord;uniform vec3 hairPigment;uniform float featureSeed,faceWidth;`)
            .replace('#include <color_fragment>',`#include <color_fragment>
                vec3 pt=vec3(scalpCoord.x/(.11*faceWidth),scalpCoord.y/.11+5.57,scalpCoord.z/.108+.39);
                float ax=abs(pt.x),front=smoothstep(.28,1.33,pt.z);
                float line=6.73+1.15*front+.105*cos(pt.x*4.4)-.12*ax+.024*sin(pt.x*8.+featureSeed);
                float angle=atan(pt.x,pt.z-.47);
                float locks=sin(angle*133.+pt.y*7.+2.*sin(angle*13.+pt.y));
                float ear=smoothstep(.65,.76,ax)*(1.-smoothstep(7.28,7.48,pt.y))*smoothstep(6.77,6.90,pt.y);
                float scalp=smoothstep(-.040,.082,pt.y-line+.009*locks+.004*sin(angle*317.+pt.y*9.))*(1.-ear);
                vec3 strands=hairPigment*(1.0+.26*locks+.21*sin(219.*angle+pt.y*6.));
                diffuseColor.rgb=mix(diffuseColor.rgb,strands,scalp);
                float browX=(ax-.135)/.49;
                float browLine=7.465+.074*sin(clamp(browX,0.,1.)*3.)-.012*browX;
                float taper=pow(max(0.,sin(clamp(browX,0.,1.)*3.14159)),.53);
                float brow=1.-smoothstep(taper*.016,taper*.034+.006,abs(pt.y-browLine));
                float fibres=.77+.20*sin(pt.x*470.-pt.y*140.);
                diffuseColor.rgb=mix(diffuseColor.rgb,hairPigment,brow*taper*fibres*smoothstep(1.14,1.40,pt.z));
            `);
    };
    return mat;
}
function head(style){
    const root=new T.Group(),face=mesh(faceGeometry(style),complexion(style)),adorn=[];
    root.add(face);
    const gaze=[];
    for(const sign of [-1,1]){
        const cx=sign*.30775*.110*style.width,cy=(7.28415-5.57)*.110,cz=(1.24535-.39)*.108;
        const eye=bundle([oval('#c8baab',0,0,0,.0157,.0152,.0157),
            oval('#503a2f',0,0,.0141,.0069,.0069,.0024),oval('#201b19',0,0,.0159,.0032,.0033,.0011),
            oval('#c4bfae',-.0020,.0029,.0161,.00115,.00095,.0007)],eyes);
        eye.position.set(cx,cy,cz);gaze.push(eye);root.add(eye);
    }
    const hair=style.hair,y=.330+style.bun;
    adorn.push(oval(hair,0,y,-.018,.039,.036,.043),oval(hair,0,y+.018,-.027,.036,.028,.037));
    for(let j=0;j<6;j++){
        const pts=[];
        for(let k=0;k<=14;k++){const a=tau*k/14+j*.28;pts.push([.039*Math.cos(a),y+.005+j*.004+.006*Math.sin(a*2+j*.4),-.022+.039*Math.sin(a)]);}
        adorn.push(cord(j===2?style.sash:'#382f2d',pts,.0024));
    }
    adorn.push(cord(style.metal,[[-.061,y+.007,-.026],[0,y+.013,-.024],[.065,y+.023,-.020]],.0022));
    for(const sign of [-1,1]){
        const strand=[[sign*.062,.237,.095],[sign*.077,.217,.064],[sign*.078,.189,.048],[sign*.072,.164,.049]];
        adorn.push(cord(hair,strand,.003));
    }
    root.add(bundle(adorn));return {root,face,gaze};
}
function hand(sign,style){
    const g=new T.BufferGeometry(),pos=[],raw=handShape.points;
    const axis=vec(.60,-.46,.65).normalize(),right=vec(0,1,0).cross(axis).normalize(),front=axis.clone().cross(right).normalize();
    for(let i=0;i<raw.length;i+=3){
        const d=vec(raw[i]/3000-4.02,raw[i+1]/3000-2.75,raw[i+2]/3000-1.26);
        pos.push(sign*d.dot(right)*.089,-d.dot(axis)*.090,d.dot(front)*.088);
    }
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));const ix=Array.from(handShape.faces);
    // 由原手腕坐标转换到角色左右两侧时保留向外的面。
    if(sign<0)for(let k=0;k<ix.length;k+=3)[ix[k+1],ix[k+2]]=[ix[k+2],ix[k+1]];
    g.setIndex(ix);g.computeVertexNormals();return mesh(dye(g,style.skin),skinMat);
}
// 衣摆横截面包住大腿、小腿和膝部。竖向插值让受力处的褶线延续到相邻裁片。
function movingHem(o){
    const g=o.geometry,p=g.attributes.position,rest=p.array.slice(),n=p.count,angles=64,levels=35;
    const envelope=new Float32Array(angles*levels),bins=new Uint16Array(n),radius=new Float32Array(n);
    const backing=new Float32Array(n),inner=[[-.54,.236,.185],[-.39,.210,.164],[-.22,.182,.149],[-.10,.157,.131],[.07,.137,.107]];
    const sine=Array.from({length:angles},(_,i)=>Math.sin(i*tau/angles)),cosine=Array.from({length:angles},(_,i)=>Math.cos(i*tau/angles));
    const y0=-.57,dy=.66/(levels-1),angleMix=new Float32Array(n),levelMix=new Float32Array(n);
    for(let i=0;i<n;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i),u=T.MathUtils.euclideanModulo(Math.atan2(x,z)/tau,1)*angles;
        const v=T.MathUtils.clamp((y-y0)/dy,0,levels-1.001);
        bins[i]=Math.floor(u)+angles*Math.floor(v);angleMix[i]=u%1;levelMix[i]=v%1;
        radius[i]=Math.hypot(x,z);
        let row=0;while(row<inner.length-2&&y>inner[row+1][0])row++;
        const lo=inner[row],hi=inner[row+1],w=sat((y-lo[0])/(hi[0]-lo[0]));
        const cs=z/radius[i],sn=x/radius[i];
        backing[i]=1/Math.hypot(sn/mix(lo[1],hi[1],w),cs/mix(lo[2],hi[2],w))-.022;
    }
    p.setUsage(T.DynamicDrawUsage);let lastNormals=-Infinity;
    return (joints,pelvis,clock)=>{
        envelope.fill(0);const inv=pelvis.quaternion.clone().invert();
        for(const limb of joints){
            const [hip,knee,ankle]=limb.map(v=>v.clone().sub(pelvis.position).applyQuaternion(inv));
            for(let j=0;j<=18;j++){
                const thigh=j<=9,t=thigh?j/9:(j-9)/9;
                const center=thigh?hip.clone().lerp(knee,t):knee.clone().lerp(ankle,t);
                const r=thigh?mix(.108,.093,t):mix(.093,.062,t);
                const lo=Math.max(0,Math.ceil((center.y-r-y0)/dy)),hi=Math.min(levels-1,Math.floor((center.y+r-y0)/dy));
                for(let l=lo;l<=hi;l++){
                    const dist=y0+l*dy-center.y,cross=Math.sqrt(Math.max(0,r*r-dist*dist))+.011;
                    for(let k=0;k<angles;k++){
                        const a=l*angles+k;
                        envelope[a]=Math.max(envelope[a],center.x*sine[k]+center.z*cosine[k]+cross);
                    }
                }
            }
        }
        // 被膝部撑开的布料向下垂落，避免在小腿上方立即收缩成鼓包。
        for(let l=levels-2;l>=0;l--)for(let k=0;k<angles;k++){
            const b=l*angles+k;
            envelope[b]=Math.max(envelope[b],envelope[b+angles]-.52*dy);
        }
        for(let i=0;i<n;i++){
            const b=bins[i],next=b%angles===angles-1?b-angles+1:b+1,f=angleMix[i];
            const limit=mix(mix(envelope[b],envelope[next],f),mix(envelope[b+angles],envelope[next+angles],f),levelMix[i]);
            const j=3*i,x=rest[j],y=rest[j+1],z=rest[j+2],r=radius[i],free=sat((.07-y)/.59);
            const gap=limit-backing[i];
            const excess=.5*(gap+Math.sqrt(gap*gap+.00036));
            const stretch=1+excess/r;
            const sway=.010*Math.sin(clock*5.0+y*3.5)+.008*Math.sin(clock*2.9-y*4);
            p.array[j]=x*stretch+sway*free*free;p.array[j+1]=y+.09*excess*free;
            p.array[j+2]=z*stretch-.008*Math.sin(clock*4.4+y*3)*free*free;
        }
        p.needsUpdate=true;
        if(Math.abs(clock-lastNormals)>.045){g.computeVertexNormals();lastNormals=clock;}
    };
}
function skirt(style){
    const base=[[-.54,.236,.185,-.014],[-.39,.210,.164,-.012],[-.22,.182,.149,-.008],[-.10,.157,.131,0],[.07,.137,.107,0]];
    const over=[[-.48,.252,.203,-.009],[-.35,.226,.182,-.006],[-.18,.191,.157,-.002],[-.06,.163,.145,0],[.067,.145,.121,0]];
    const panels=[fabric(base,style.under,{fold:.007,trim:style.edge,hem:true}),
        fabric(over,style.coat,{arc:[.30,3.37],fold:.013,trim:style.edge,pattern:true,hem:true,seed:1}),
        fabric(over,style.coat,{arc:[-3.04,.20],fold:.012,trim:style.edge,hem:true,seed:3})];
    return bundle(panels);
}
const styles=[
 {coat:'#577b78',under:'#dad2b8',edge:'#35575a',sash:'#8f7452',metal:'#c0a171',skin:'#cfa38a',hair:'#2b2523',width:.96,jaw:-.045,seed:1,bun:.004},
 {coat:'#82909c',under:'#c2bbb1',edge:'#45475c',sash:'#826b53',metal:'#a9adaa',skin:'#c59c83',hair:'#27262a',width:1.035,jaw:.075,seed:3,bun:-.007},
 {coat:'#bebda8',under:'#495f59',edge:'#536e66',sash:'#887253',metal:'#ad9970',skin:'#bd927a',hair:'#393330',width:1.02,jaw:.10,seed:5,bun:.001}
];
export function discipleFigure(index){
    const style=styles[index],root=new T.Group(),pelvis=new T.Group(),chest=new T.Group(),h=head(style);
    root.add(pelvis);pelvis.add(chest);const panels=skirt(style);pelvis.add(panels);
    const bodice=[[-.07,.15,.113],[.055,.138,.105],[.18,.153,.114],[.31,.185,.126],[.385,.182,.099],[.424,.116,.075],[.44,.064,.06]];
    const torso=[fabric(bodice,style.coat,{fold:.004,pattern:true})];
    const surface=(x,y)=>{
        let j=0;while(j<bodice.length-2&&y>bodice[j+1][0])j++;
        const a=bodice[j],b=bodice[j+1],v=sat((y-a[0])/(b[0]-a[0]));
        return mix(a[2],b[2],v)*Math.sqrt(Math.max(.04,1-(x/mix(a[1],b[1],v))**2));
    };
    for(const [path,w,color] of [
        [[[-.052,.441,.043],[-.061,.411,.082],[-.035,.342,.125],[.054,.238,.12],[.083,.194,.108]],.018,style.under],
        [[[.047,.441,.047],[.060,.410,.084],[.033,.331,.130],[-.041,.236,.122],[-.093,.136,.094],[-.119,.06,.060]],.024,style.edge]]){
        const strip=band(path,w,color),pos=strip.attributes.position,hem=[];
        for(let i=0;i<pos.count;i++){
            const x=pos.getX(i),y=pos.getY(i),z=surface(x,y)+(color===style.edge?.018:.009);
            pos.setZ(i,z);
            if(i%2===0)hem.push([x,y,z+.001]);
        }
        strip.computeVertexNormals();torso.push(strip,cord(style.sash,hem,.0015));
    }
    const neckWrap=fabric([[.389,.091,.067],[.411,.080,.064],[.444,.063,.053]],style.edge,{arc:[.66,5.66],fold:.0015});
    torso.push(neckWrap);
    torso.push(fabric([[.032,.149,.124],[.048,.151,.124],[.082,.149,.12],[.092,.146,.116]],style.sash,{fold:.002}));
    torso.push(cord(style.metal,[[-.12,.064,.069],[-.13,.04,.069],[-.135,.02,.073]],.009));
    const scabbard=[[-.215,-.29,-.15],[0,.11,-.152],[.17,.39,-.132]];
    torso.push(cord('#403731',scabbard,.023),cord(style.sash,[[.16,.37,-.132],[.245,.52,-.123]],.017),
        cord(style.metal,[[.123,.403,-.13],[.20,.36,-.13]],.012));
    chest.add(bundle(torso));h.root.position.set(0,.406,-.006);chest.add(h.root);
    const arms=[],legs=[];
    for(const sign of [-1,1]){
        const shoulder=new T.Group(),elbow=new T.Group();
        shoulder.position.set(sign*.167,.356,0);chest.add(shoulder);shoulder.add(elbow);elbow.position.y=-.258;
        shoulder.add(mesh(oval(style.coat,0,-.020,0,.078,.058,.076),silk));
        shoulder.add(mesh(fabric([[-.27,.063,.068],[-.18,.070,.075],[-.08,.080,.085],[.013,.067,.071],[.030,.034,.046]],style.coat,{fold:.005}),silk));
        elbow.add(mesh(fabric([[-.24,.085,.09,.012],[-.19,.09,.091,.006],[-.10,.081,.083],[.016,.068,.068],[.038,.054,.055]],style.coat,{fold:.006,trim:style.edge,hem:true}),silk));
        const palm=hand(sign,style);palm.position.set(0,-.21,.009);elbow.add(palm);arms.push({shoulder,elbow});
        const thigh=mesh(fabric([[-.43,.067,.074],[-.28,.079,.09],[-.11,.099,.102],[0,.084,.085]],style.under,{fold:.005}),silk);
        const shin=mesh(fabric([[-.42,.045,.046],[-.29,.049,.052],[-.17,.057,.064],[-.060,.066,.072],[.018,.065,.069]],style.edge,{fold:.004}),silk);
        const shoe=bundle([oval('#3b3634',0,.048,.030,.052,.049,.114),oval('#665d4e',0,.014,.030,.055,.014,.116),
            oval(style.edge,0,.092,-.010,.048,.073,.058)]);
        root.add(thigh,shin,shoe);legs.push({thigh,shin,shoe});
    }
    return {root,pelvis,chest,head:h.root,face:h.face,gaze:h.gaze,drape:movingHem(panels),arms,legs};
}

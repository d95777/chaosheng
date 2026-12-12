import {createFeatherWake} from './guardian-embers.js';
import { patrolAt } from './guardian-flight.js';
import { spiritFeatherMaterial, spiritCoreMaterial, addSpiritCore, shapeSpiritFeathers, firelitArmor } from './raptor-spirit-feathers.js';
import * as T from 'three';
import { fitFlightArmor } from './raptor-flight-armor.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const v = (x,y,z) => new T.Vector3(x,y,z);
const metal = new T.MeshStandardMaterial({vertexColors:true, roughness:.59, metalness:.42, side:T.DoubleSide});
const bone = new T.MeshStandardMaterial({vertexColors:true, roughness:.72, metalness:.26, side:T.DoubleSide});
const horn = new T.MeshStandardMaterial({vertexColors:true, roughness:.33, metalness:.18, side:T.DoubleSide});
const plumage = new T.MeshStandardMaterial({vertexColors:true, roughness:.78, side:T.DoubleSide});
const crystal = new T.MeshPhysicalMaterial({vertexColors:true, roughness:.26, metalness:.25, clearcoat:.52,
    iridescence:.19, emissive:0x295356, emissiveIntensity:.34, side:T.DoubleSide});
function makeEagleEyes() {
    const gaze={value:0}, membrane={value:0};
    const material=new T.MeshStandardMaterial({roughness:.31,metalness:0});
    material.onBeforeCompile=shader=>{
        shader.uniforms.eyeTurn=gaze;shader.uniforms.eyeBlink=membrane;
        shader.vertexShader=shader.vertexShader.replace('#include <common>',
            '#include <common>\nattribute vec3 eyeCoord; varying vec3 eyeUV;')
            .replace('#include <begin_vertex>','#include <begin_vertex>\neyeUV=eyeCoord;');
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>',
            '#include <common>\nvarying vec3 eyeUV; uniform float eyeTurn; uniform float eyeBlink;')
            .replace('#include <color_fragment>',`
                vec2 iris=eyeUV.xy-vec2(.10+eyeTurn*eyeUV.z,.005);
                float radius=length(iris), aa=clamp(fwidth(radius),.007,.14);
                float angle=atan(iris.y,iris.x+1e-6);
                float fiber=.5+.25*sin(26.*angle+3.*sin(5.*angle)+6.*radius)
                    +.25*sin(43.*angle-9.*radius);
                fiber=mix(fiber,.5,smoothstep(.10,.26,aa));
                float limbus=1.-smoothstep(.90-aa,1.04+aa,radius);
                float pupil=1.-smoothstep(.43-aa,.43+aa,radius);
                float lidShade=1.-.38*smoothstep(.02,.79,eyeUV.y+.45*eyeUV.x);
                vec3 honey=mix(vec3(.33,.117,.014),vec3(.83,.43,.063),fiber)*lidShade;
                vec3 amber=mix(vec3(.029,.016,.007),honey,limbus);
                amber=mix(amber,vec3(.006,.009,.008),pupil);
                float glint=1.-smoothstep(.040,.095+aa,length(iris-vec2(.19,.27)));
                float sweep=smoothstep(1.48-3.04*eyeBlink-aa,1.54-3.04*eyeBlink+aa,eyeUV.x)*eyeBlink;
                diffuseColor.rgb=mix(amber+glint*vec3(.77,.84,.70),vec3(.24,.26,.19),sweep*.82);`)
            .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
                totalEmissiveRadiance+=vec3(1.65,.73,.055)*limbus*(1.-pupil)*(1.-sweep)*lidShade;`);
    };
    return {material,gaze,membrane};
}

// The iris lives on a convex almond-shaped cornea. Both lids follow the
// edge of that same surface, including the wrap toward the beak.
function setEyeInSocket(head,side,eyes) {
    function point(u,h,depth){
        const d=depth-.062*u*u;
        return [side*(.333-.60*.173*u+.80*d),.224-.041*u+h,
            .358+.80*.173*u+.60*d];
    }
    // Keep the outer canthus high while the upper lid shades the nasal
    // quadrant. Its rim and the cornea terminate on the same curve.
    const browDrop=u=>.047*T.MathUtils.smoothstep(u,-.45,.80);
    const pos=[],uv=[],tri=[],steps=32,rows=10;
    for(let i=0;i<=steps;i++){
        const u=2*i/steps-1, arc=Math.max(.001,1-u*u)**.67;
        for(let j=0;j<=rows;j++){
            const f=j/rows, height=arc*(-.082+(.146-browDrop(u))*f);
            const d=.037*arc*(.42+2.32*f*(1-f));
            pos.push(...point(u,height,d));uv.push(.173*u/.080,(height-.041*u)/.080,side);
            if(i&&j){
                const k=i*(rows+1)+j,a=k-rows-2,b=k-1,c=k-rows-1;
                if(side===1)tri.push(a,k,b,a,c,k);else tri.push(a,b,k,a,k,c);
            }
        }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('eyeCoord',new T.Float32BufferAttribute(uv,3));
    geo.setIndex(tri);geo.computeVertexNormals();surface(head,geo,eyes.material,'#ffffff');
    const stations=[-1,-.73,-.28,.26,.72,1];
    for(const upper of [false,true]){
        const rim=stations.map(u=>point(u,(upper?.076-browDrop(u):-.088)*Math.max(0,1-u*u)**.67,.023));
        quill(head,rim,upper?[.005,.023,.026,.023,.016,.005]:[.003,.010,.013,.011,.008,.003],
            upper?'#3b3326':'#725b3e',horn,.77);
    }
    const brow=stations.map(u=>point(u,.032+(.078-browDrop(u))*Math.max(0,1-u*u)**.67,.016));
    vane(head,brow,.048,[side*.57,.79,.22],'#957345',plumage,2);
}
// Surface marks are evaluated directly on each moving bone in model space.
function markSurface(material, crystalVane=false) {
    material.onBeforeCompile = shader => {
        shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 raptorPos;')
            .replace('#include <begin_vertex>','#include <begin_vertex>\nraptorPos=position;');
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>', `#include <common>
            varying vec3 raptorPos;
            float rHash(vec3 p){p=fract(p*vec3(.1031,.11369,.13787));p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);}
            float rNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
                return mix(mix(mix(rHash(i),rHash(i+vec3(1,0,0)),f.x),mix(rHash(i+vec3(0,1,0)),rHash(i+vec3(1,1,0)),f.x),f.y),
                           mix(mix(rHash(i+vec3(0,0,1)),rHash(i+vec3(1,0,1)),f.x),mix(rHash(i+vec3(0,1,1)),rHash(i+1.),f.x),f.y),f.z);}
        `).replace('#include <color_fragment>', `#include <color_fragment>
            float patina=rNoise(raptorPos*12.)*.6+rNoise(raptorPos*36.)*.28+rNoise(raptorPos*99.)*.12;
            diffuseColor.rgb*=.69+.51*patina;
            ${crystalVane ? 'float vein=abs(rNoise(raptorPos*vec3(13.,4.,8.))-.51); diffuseColor.rgb+=vec3(.22,.31,.27)*(1.-smoothstep(.006,.034,vein));' :
                'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.17,.14),.25*smoothstep(.52,.76,patina));'}
        `);
        if(!crystalVane){
            shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
                float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.1);
                float skySide=smoothstep(-.68,.70,normal.y+.32*normal.x);
                float facet=.09+.91*skySide;
                float dark=1.-smoothstep(.07,.48,dot(outgoingLight,vec3(.2,.7,.1)));
                vec3 gilded=mix(vec3(.02,.24,.19),vec3(1.2,.59,.12),skySide);
                outgoingLight*=.73+.15*patina;
                outgoingLight+=diffuseColor.rgb*vec3(.76,.62,.42)*facet*dark;
                outgoingLight+=gilded*edge*(.22+.43*dark)*(.52+.66*patina);
                #include <opaque_fragment>`);
        }
        if(crystalVane){
            shader.vertexShader=shader.vertexShader.replace('#include <common>',
                '#include <common>\nattribute vec2 featherCoord; varying vec2 fCoord;')
                .replace('#include <begin_vertex>','#include <begin_vertex>\nfCoord=featherCoord;');
            shader.fragmentShader=shader.fragmentShader.replace('#include <common>',
                '#include <common>\nvarying vec2 fCoord;')
                .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
                    float along=fCoord.x, side=abs(fCoord.y);
                    float stripe=along*46.-side*(1.5+1.8*along)+.12*sin(along*41.);
                    float phase=abs(fract(stripe)-.5);
                    float barb=(1.-smoothstep(.018,.1+min(.25,fwidth(stripe)),phase))
                        *(1.-smoothstep(.18,.72,fwidth(stripe)));
                    float shaft=1.-smoothstep(.012,.057,side);
                    float rim=smoothstep(.80,1.,side);
                    totalEmissiveRadiance+=mix(vec3(.050,.24,.25),vec3(.31,.53,.50),along*along)
                        *(.55+.48*barb+.55*shaft+.22*rim);
                `);
        }
    };
    material.customProgramCacheKey=()=>crystalVane?'raptor-ice':'raptor-patina';
}
markSurface(metal);markSurface(bone);markSurface(plumage);markSurface(crystal,true);
const color = hex => new T.Color(hex);
const brass = '#a8894f', edge = '#eacb86', bronze = '#685039', ice = '#9edcdb';
const featherPath = points => new T.CatmullRomCurve3(points.map(p=>v(...p)));

// Batch geometry by material on each animated bone.
function part(parent, position=[0,0,0]) {
    const group=new T.Group();
    group.position.set(...position); parent.add(group);
    return group;
}
function surface(group,geometry,material,tint) {
    if (!geometry.attributes.color) {
        const c=color(tint), rgb=[];
        for(let i=0;i<geometry.attributes.position.count;i++) rgb.push(c.r,c.g,c.b);
        geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    }
    const mesh=new T.Mesh(geometry,material); group.add(mesh);
    return mesh;
}
function ellipsoid(group,center,scale,tint,material=plumage,rotation=0) {
    const g=Math.max(...scale)<.1?new T.SphereGeometry(1,8,6):new T.SphereGeometry(1,14,10);
    g.scale(...scale).rotateX(rotation).translate(...center);
    surface(group,g,material,tint);
}
// Tapered anatomical curves for the keel, ribs, talons, feather shafts and beak.
function quill(group,points,radii,tint,material=metal,flat=1) {
    const path=featherPath(points), fine=Math.max(...radii)<.055;
    const n=(points.length-1)*(fine?3:4), sides=fine?6:8;
    const frame=path.computeFrenetFrames(n,false), pos=[], idx=[];
    for(let i=0;i<=n;i++){
        const u=i/n, center=path.getPointAt(u), k=u*(radii.length-1), a=Math.floor(k);
        const radius=T.MathUtils.lerp(radii[a],radii[Math.min(a+1,radii.length-1)],k-a);
        for(let j=0;j<=sides;j++){
            const angle=j/sides*Math.PI*2;
            const p=center.clone().addScaledVector(frame.normals[i],Math.cos(angle)*radius)
                .addScaledVector(frame.binormals[i],Math.sin(angle)*radius*flat);
            pos.push(p.x,p.y,p.z);
            if(i&&j){const h=i*(sides+1)+j;idx.push(h,h-1,h-sides-2,h,h-sides-2,h-sides-1);}
        }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
    surface(group,g,material,tint);
}
// Arched vane with paired ridges, a brighter rachis and split, slanted barbs.
function vane(group,points,width,cross,tint,material,seed=0) {
    const path=featherPath(points), pos=[],rgb=[],idx=[],coords=[], base=color(tint);
    // 青焰尾羽按原网格变形；覆羽按尺度细分，保留突起的羽轴。
    const flame=!!material.userData.clock;
    const sections=flame?32:material===crystal?16:width>.19?13:width<.09?7:10;
    const offsets=flame?[-1,-.83,-.42,-.045,0,.045,.42,.83,1]:[-1,-.79,-.06,0,.06,.79,1];
    const dir=v(...cross).normalize();
    for(let i=0;i<=sections;i++){
        const t=i/sections, p=path.getPoint(t), tangent=path.getTangent(t);
        const lateral=dir.clone().addScaledVector(tangent,-dir.dot(tangent)).normalize();
        const lift=new T.Vector3().crossVectors(tangent,lateral).normalize();
        if(lift.y<0)lift.negate();
        const breadth=width*Math.pow(Math.sin(Math.PI*Math.pow(t,.83)),.67)*(1-.28*t);
        for(let j=0;j<offsets.length;j++){
            const d=offsets[j], ad=Math.abs(d), notch=ad>.9&&i%5===2?.84:1;
            const q=p.clone().addScaledVector(lateral,d*breadth*notch*(d<0?.84:1))
                .addScaledVector(lift,breadth*(1-ad)*(.19+.16*(ad<.05)))
                .addScaledVector(tangent,ad*breadth*.52);
            pos.push(q.x,q.y,q.z);
            if(material===crystal || material.userData.clock)coords.push(t,d);
            const c=base.clone().multiplyScalar(.76+.24*t+.047*Math.sin(i*1.5-ad*4+seed)+.06*d);
            if(ad===0)c.lerp(color(material===crystal?'#f0ffef':edge),.77);
            if(material===crystal){c.lerp(color('#e5f9ef'),.35*t*t+.20*ad*t);}
            if(material===metal && ad>.95)c.lerp(color(edge),.52);
            rgb.push(c.r,c.g,c.b);
            if(i&&j){const h=i*offsets.length+j;idx.push(h-offsets.length-1,h-1,h,h-offsets.length-1,h,h-offsets.length);}
        }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    if(coords.length)g.setAttribute('featherCoord',new T.Float32BufferAttribute(coords,2));
    g.setIndex(idx);g.computeVertexNormals();
    surface(group,g,material,tint);
}
function batch(group) {
    for(const child of [...group.children]) if(child.isGroup) batch(child);
    const byMaterial=new Map();
    for(const child of [...group.children]) if(child.isMesh) {
        const g=child.geometry; g.deleteAttribute('uv');
        const list=byMaterial.get(child.material)??[];
        list.push(g); byMaterial.set(child.material,list); group.remove(child);
    }
    for(const [material,geometries] of byMaterial) {
        const mesh=new T.Mesh(mergeGeometries(geometries),material);
        mesh.castShadow=mesh.receiveShadow=material!==crystal;group.add(mesh);
        for(const g of geometries)g.dispose();
    }
}
// Each station sets depth, width, underside and crown. The narrow planes at the
// cheek, cere and hook read in both front and profile views.
function loft(group, stations, tint, material) {
    const pos=[], idx=[], sides=24;
    for(let i=0;i<stations.length;i++){
        const [z,width,floor,roof]=stations[i];
        for(let j=0;j<sides;j++){
            const angle=j/sides*Math.PI*2, x=Math.cos(angle), y=Math.sin(angle);
            pos.push(width*Math.sign(x)*Math.pow(Math.abs(x),.84),
                (floor+roof)/2+(roof-floor)*.5*Math.sign(y)*Math.pow(Math.abs(y),.83),z);
            const a=i*sides+j,b=i*sides+(j+1)%sides;
            if(i)idx.push(a-sides,b-sides,a,b-sides,b,a);
        }
    }
    for(let j=1;j<sides-1;j++){
        const end=pos.length/3-sides;
        idx.push(0,j+1,j,end,end+j,end+j+1);
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geometry.setIndex(idx);geometry.computeVertexNormals();
    surface(group,geometry,material,tint);
}

// Horizontal sections describe the soft throat between the rigid skull and
// wishbone. Sample that same surface for the roots of the overlapping hackles.
function addGorget(body) {
    const neck=part(body);
    function point(h,angle,clearance=0) {
        const bend=T.MathUtils.smoothstep(h,.04,.90);
        const width=.45-.18*h+.050*Math.sin(Math.PI*h);
        // Carry the throat over the existing breast hackle roots: their blunt
        // upper edges must remain under the new plumage at the overlap.
        const bib=Math.exp(-((h-.39)**2)/.049)*Math.max(0,Math.cos(angle));
        const depth=.57-.27*h+.23*bib;
        const center=1.29+1.04*bend;
        return [Math.sin(angle)*(width+clearance),.42+1.49*h,
            center+Math.cos(angle)*(depth+clearance)];
    }
    const paths=[],faces=[],sides=24;
    for(let row=0;row<=14;row++)for(let j=0;j<sides;j++){
        paths.push(...point(row/14,2*Math.PI*j/sides));
        if(row){
            const i=row*sides+j,k=row*sides+(j+1)%sides;
            faces.push(i-sides,k-sides,i,k-sides,k,i);
        }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(paths,3));
    g.setIndex(faces);g.computeVertexNormals();
    surface(neck,g,plumage,'#785239');
    const colors=['#b5854d','#d2a05d','#c09253','#a87c46','#bb8f56'];
    for(let row=0;row<6;row++)for(let j=0;j<14;j++){
        const angle=(j+.43*(row%2)+.16*Math.sin(.93*j+row))*Math.PI/7;
        const cheek=Math.sin(angle), nape=(1-Math.cos(angle))*.5;
        const h=.285+row*.144+.057*Math.cos(2*angle+.86*row)+.032*Math.sin(5*angle-row);
        const length=.17+.12*(1-h)+.072*nape+.040*Math.cos(2.2*angle+1.7*row);
        const swept=angle+(.19+.10*nape)*cheek;
        const tip=point(h-length,swept,.058);
        tip[2]-=(.06+.16*nape)*Math.sin(Math.PI*Math.min(1,h));
        vane(neck,[point(h,angle,.023),point(h-.28*length,angle,.060),
            point(h-.63*length,swept,.083),tip],
            .107+.067*(1-h)+.018*Math.cos(3*angle+.45*row),[Math.cos(angle),0,-cheek],
            colors[(3*j+row)%colors.length],plumage,j+.83*row);
    }
}
// Each closed pattern becomes its own solid, including a back face and a bevel
// on the free edge. The lower pieces slide under the shoulder and clasp.
// Bending is local to the distal vane. Each primary has its own signed morph,
// with the attachment and proximal shaft locked to the wrist.
function preparePrimaries(fan,sign,lengths) {
    const mesh=fan.children.find(o=>o.isMesh),g=mesh.geometry;
    const position=g.attributes.position, coord=g.attributes.featherCoord, normal=g.attributes.normal;
    const ranges=[];
    for(let j=0;j<position.count;j++){
        if(j===0 || coord.getX(j)<coord.getX(j-1))ranges.push(j);
    }
    ranges.push(position.count);
    const shapes=[], normals=[], base=v(), point=v(), tip=v(), axis=v();
    for(let i=0;i<lengths.length;i++){
        const start=ranges[i],end=ranges[i+1];
        base.fromBufferAttribute(position,start);tip.fromBufferAttribute(position,end-1).sub(base);
        axis.set(-tip.z,0,tip.x).normalize();
        const delta=new Float32Array(position.count*3), nDelta=new Float32Array(delta.length);
        const posed=g.clone();
        for(let j=start;j<end;j++){
            const t=coord.getX(j);
            const blend=T.MathUtils.smoothstep(t,.23,1);
            const theta=(.27+.13*lengths[i])*blend*blend;
            point.fromBufferAttribute(position,j).sub(base).applyAxisAngle(axis,-theta).add(base);
            point.x+=sign*.075*coord.getY(j)*blend*blend;
            posed.attributes.position.setXYZ(j,point.x,point.y,point.z);
            delta.set([point.x-position.getX(j),point.y-position.getY(j),point.z-position.getZ(j)],j*3);
        }
        posed.computeVertexNormals();
        for(let j=start;j<end;j++){
            point.fromBufferAttribute(posed.attributes.normal,j).sub(tip.fromBufferAttribute(normal,j));
            nDelta.set([point.x,point.y,point.z],j*3);
        }
        shapes.push(new T.Float32BufferAttribute(delta,3));normals.push(new T.Float32BufferAttribute(nDelta,3));posed.dispose();
    }
    g.morphTargetsRelative=true;
    g.morphAttributes.position=shapes;g.morphAttributes.normal=normals;
    mesh.updateMorphTargets();
    return mesh.morphTargetInfluences;
}

// A stroke reversal excites the flexible shaft. Sum the recent alternating,
// damped impulses analytically so playback, scrubbing and low FPS agree.
function tipRebound(seconds,i,length,sign) {
    const halfBeat=Math.PI/4.35;
    const time=seconds-halfBeat*.50-.045-.052*length-.017*Math.sin(i*1.9+sign*.43);
    const crossing=Math.floor(time/halfBeat);
    const elapsed=time-crossing*halfBeat;
    let response=0;
    for(let age=0;age<4;age++){
        const dt=elapsed+age*halfBeat;
        const polarity=(crossing-age)%2===0?1:-1;
        response+=polarity*Math.exp(-dt*(4.6-.55*length))*Math.sin(dt*(13.9-2.2*length));
    }
    return response;
}

function wing(body,sign) {
    const shoulder=part(body,[sign*.60,.48,.24]);
    const wrist=part(shoulder,[sign*1.73,.48,.30]);
    return {shoulder,wrist,fan:part(wrist),sign,lengths:[.74,1.06,.87,1.22,1.09,1.36,1.15,1.28,.94]};
}
function strokeStrength(seconds){
    return .13+.80*(.5+.5*Math.cos(seconds*.76))**2;
}
function setWingStroke({shoulder,wrist,fan,sign},beat,strength){
    shoulder.rotation.z=sign*(.24+strength*.57*Math.sin(beat));
    wrist.rotation.set(0,sign*(.10+.15*strength*(1+Math.cos(beat-.48))),
        sign*(-.26+strength*.47*Math.sin(beat-.83)));
    fan.rotation.set(.09+.10*strength*Math.sin(beat-1.24),sign*(.04+.11*strength*Math.cos(beat-.93)),0);
}
function wingFrame({shoulder,wrist,fan},out){
    shoulder.updateMatrix();wrist.updateMatrix();fan.updateMatrix();
    return out.multiplyMatrices(shoulder.matrix,wrist.matrix).multiply(fan.matrix);
}
export function goldenRaptor(scene) {
    const spiritPreview='pair';
    const updateEmbers=createFeatherWake(scene);
    const eyes=makeEagleEyes();
    const lagFrames=spiritPreview?Array.from({length:4},()=>new T.Matrix4()):null;
    const spirit=spiritPreview?spiritFeatherMaterial(lagFrames):null;
    const flameCore=spirit?spiritCoreMaterial(spirit):null;
    const wingArmor=spirit?firelitArmor(metal,spirit.userData.clock):null;
    const root=part(scene),body=part(root),head=part(body,[0,.94,1.02]),tail=part(body,[0,.06,-.83]);
    root.name='巡崖金翎';
    loft(body,[[-1.28,.07,.02,.25],[-.96,.34,-.12,.48],[-.40,.53,-.12,.65],
        [.17,.56,.01,.79],[.62,.43,.22,.94],[.94,.32,.55,1.13],[1.17,.24,.75,1.09]],
        '#554838',plumage);
    // Recessed pectoral mass behind the cage, with visible space at the flanks.
    loft(body,[[-.94,.045,-.16,.15],[-.65,.19,-.23,.33],[-.21,.30,-.32,.40],
        [.26,.31,-.28,.46],[.62,.27,-.18,.58],[.88,.19,.04,.65]],'#403d31',plumage);
    for(const sign of [-1,1])for(let row=0;row<2;row++)for(let i=0;i<6;i++){
        const t=i/5,z=.65-1.29*t, x=.23+.054*Math.sin(Math.PI*t)-.015*row;
        vane(body,[[sign*x,.25-.22*row,z],[sign*(x+.037),.16-.21*row,z-.10],
            [sign*(x+.035),.035-.18*row,z-.26],[sign*x,-.08-.15*row,z-.34]],
            .114,[0,1,0],i%2?'#57503d':'#464637',plumage,i);
    }
    // The waist joins the breast to a feather-bearing rump well behind the hip.
    loft(body,[[-2.12,.072,-.015,.16],[-1.92,.20,-.095,.245],[-1.62,.285,-.215,.32],
        [-1.27,.34,-.37,.40],[-.98,.39,-.47,.42],[-.62,.40,-.48,.36],[-.33,.27,-.34,.25]],
        '#595347',plumage);
    for(const side of [-1,1])for(let row=0;row<3;row++)for(let i=0;i<5;i++){
        const t=i/4,z=-.52-1.14*t, x=(.32-.12*t)*(1-.09*row);
        const y=.25-.195*row+.06*t;
        vane(body,[[side*x,y,z],[side*(x+.045),y+.025,z-.17],
            [side*(x+.045),y-.019,z-.39],[side*(x-.015),y-.12+.12*t,z-.65-.10*(i%2)]],
            .125+.016*row,[0,1,0],['#706c53','#928363','#7a765b'][(i+row)%3],plumage,i);
    }
    for(const sign of [-1,1]){
        for(let i=0;i<5;i++){
            const t=i/4;
            vane(body,[[sign*(.13+.17*t),.98-.30*t,.88],[sign*(.22+.19*t),.95-.35*t,.57],
                [sign*(.33+.23*t),.80-.37*t,.24],[sign*(.34+.27*t),.72-.50*t,-.13]],
                .17,[sign,.4,0],i%2?'#786249':'#957a4e',plumage,i);
        }
    }
    // Throat hackles follow the taper from the nape to the breast like shingles.
    // The soft pointed ends hang over the wishbone.
    for(let row=0;row<4;row++){
        const h=row/3,zBase=1.29-.34*h,yBase=1.09-.58*h;
        const radius=.28+.14*h;
        for(let i=-5;i<=5;i++){
            const a=(i+.28*(row%2))*.29, x=radius*Math.sin(a), z=zBase+.12*Math.cos(a);
            vane(body,[[x,yBase,z],[x*1.10,yBase-.08,z+.04],
                [x*1.18,yBase-.21,z+.02],[x*1.22,yBase-.33-.055*Math.cos(a),z-.055]],
                .113,[Math.cos(a),0,-Math.sin(a)],['#997449','#ab8c5a','#705c46','#9c815b'][(i+12+row)%4],plumage,i);
        }
    }
    for(const sign of [-1,1]){
        for(let i=0;i<7;i++){
            const t=i/6,x=.27+.19*t;
            vane(body,[[sign*x,.54-.17*t,.49],[sign*(x+.08),.42-.19*t,.19],
                [sign*(x+.15),.23-.21*t,-.24],[sign*(x+.12),.08-.25*t,-.60-.15*t]],
                .16,[0,1,0],i%2?'#77694f':'#978a64',plumage,i);
        }
    }
    // Skull: low crown, backward nape, planar cheeks narrowing toward the cere.
    loft(head,[[-.76,.05,.13,.27],[-.52,.27,-.02,.39],[-.26,.37,-.11,.49],
        [.02,.35,-.14,.44],[.29,.29,-.12,.35],[.53,.22,-.075,.27],[.67,.14,-.05,.19]],
        '#806c4e',plumage);
    for(const side of [-1,1]){
        const mir=points=>points.map(([x,y,z])=>[x*side,y,z]);
        for(let i=0;i<9;i++){
            const t=i/8;
            vane(head,mir([[.24,.35-.40*t,.36-.14*t],[.35,.39-.45*t,.02],
                [.41,.44-.48*t,-.33],[.38+.08*t,.52-.60*t,-.72-.27*t]]),
                .086,[0,1,0],['#b5a98c','#998666','#806c52'][i%3],plumage,i);
        }
        setEyeInSocket(head,side,eyes);
        vane(head,mir([[.115,.274,.60],[.252,.290,.43],[.347,.345,.20],[.390,.46,-.23]]),
            .099,[0,1,0],'#9c8966',plumage);
        quill(head,mir([[.16,.257,.57],[.285,.257,.42],[.342,.295,.26],[.365,.35,.09]]),
            [.014,.032,.029,.008],'#504537',horn);
        // The plume comb grows from the brow along the skull before it opens into the wind.
        for(let i=0;i<6;i++){
            const t=i/5, tipZ=-1.40-.37*Math.cos(i*1.86)-.23*(1-t);
            const height=.99-.55*t+.10*Math.sin(2.1*i);
            const path=mir([[.05+.21*t,.32-.12*t,.49-.12*t],
                [.14+.15*t,.45-.14*t,.04],[.19+.20*t,.49-.20*t,-.37],
                [.21+.31*t,height-.16,tipZ*.74],[.15+.51*t,height,tipZ]]);
            vane(head,path,.081-.024*t,[side*.55,.84,0],i%2?'#c1c3a4':'#a79063',metal,i);
            const spray=mir([[.18+.21*t,.48-.20*t,-.37],[.21+.30*t,height-.15,tipZ*.74],
                [.15+.50*t,height,tipZ],[.19+.52*t,height+.06+.14*Math.cos(i),tipZ-.32-.15*t]]);
            vane(head,spray,.042-.012*t,[side*.45,.88,0],i%2?'#9cd6d8':'#d1edda',crystal,i);
            if(i%2===0)quill(head,spray,[.022,.036,.022,.001],'#c2ded9',horn,.48);
        }
        for(let i=0;i<7;i++){
            const t=i/6;
            vane(body,mir([[.16+.19*t,1.12-.21*t,1.15],[.28+.13*t,.97-.22*t,1.02],
                [.33+.15*t,.72-.23*t,.99],[.34+.19*t,.49-.24*t,.82]]),
                .125,[1,0,0],i%2?'#97794d':'#ad9364',plumage,i);
        }
    }
    // A deep maxilla meets a short lower mandible; the hook tip hangs clear.
    loft(head,[[.44,.175,-.05,.24],[.58,.205,-.085,.262],[.76,.18,-.105,.23],
        [.93,.125,-.12,.155],[1.035,.074,-.185,.051],[1.058,.043,-.255,-.074],
        [1.032,.019,-.285,-.177],[1.008,.005,-.292,-.259]],'#303838',horn);
    loft(head,[[.39,.135,-.139,-.038],[.60,.165,-.171,-.072],[.82,.11,-.160,-.088],
        [.949,.031,-.131,-.109]],'#59584c',horn);
    for(const s of [-1,1]) {
        ellipsoid(head,[s*.18,.14,.663],[.018,.022,.057],'#39382d',horn);
        // The thigh disappears into the flank. Scales turn with the ankle, with
        // a short rear hallux balancing the three curved front claws.
        const leg=part(body);
        leg.scale.set(1.30,1.82,1.55);leg.rotation.x=.32;leg.position.set(s*.018,.15,.035);
        ellipsoid(leg,[s*.31,-.32,-.54],[.19,.24,.27],'#695c45',plumage,-.44);
        quill(leg,[[s*.30,-.31,-.45],[s*.37,-.49,-.49],[s*.40,-.63,-.72],
            [s*.36,-.80,-.72],[s*.33,-.94,-.61]], [.145,.12,.082,.061,.057],'#77684e',horn);
        for(let band=0;band<5;band++){
            const t=band/4, x=.395-.064*t,y=-.64-.25*t,z=-.73+.093*t;
            vane(leg,[[s*x,y+.038,z+.052],[s*x,y,z+.069],[s*x,y-.050,z+.058]],
                .068-.014*t,[1,0,0],'#ac9873',horn,band);
        }
        for(let i=-1;i<=1;i++){
            const x=s*.33,tip=x+i*.104,reach=.043*Math.abs(i);
            quill(leg,[[x+i*.036,-.94,-.61],[x+i*.073,-1.017,-.51],
                [tip,-1.035,-.40-reach]],[.044,.040,.027],'#988261',horn);
            quill(leg,[[tip,-1.033,-.41-reach],[tip+i*.013,-1.065,-.365-reach],
                [tip+i*.008,-1.129,-.39-reach],[tip,-1.143,-.434-reach]],
                [.030,.024,.013,.002],'#3c3a31',horn);
        }
        quill(leg,[[s*.33,-.92,-.62],[s*.31,-.97,-.75],[s*.30,-1.045,-.78],[s*.31,-1.087,-.73]],
            [.043,.032,.020,.002],'#605a48',horn);
    }
    for(const sign of [-1,1]) {
        for(let i=0;i<5;i++){
            const x=sign*(.085+i*.037);
            quill(tail,[[x,.13,0],[x*1.9,.09,-.91],[x*2.8,-.20-i*.06,-2.0-i*.06],
                [x*3.5,-.16-i*.09,-2.6-i*.13]], [.032,.028,.015,.001],i%2?ice:edge,horn);
        }
    }
    for(let i=-4;i<=4;i++){
        const t=i/4,l=3.38-1.43*Math.abs(t)-.28*(Math.abs(i)%2);
        vane(tail,[[t*.16,.17,0],[t*.29,.12,-.62],[t*.55,.04,-1.63],[t*.89,-.10,l*-1]],
            .23,[1,0,0],i%2?'#607c79':'#c6c4a4',spirit && Math.abs(i)<=1?spirit:plumage,i);
    }
    for(const s of [-1,1]){
        for(let row=0;row<3;row++)for(let i=0;i<7;i++){
            const t=i/6,z=.65-1.55*t;
            const shape=.72+.28*Math.sin(Math.PI*t);
            const x=(.12+.13*row)*shape,y=.62-.11*row-.30*t;
            vane(body,[[s*x,y,z],[s*(x+.045),y+.036,z-.17],[s*(x+.067),y-.019,z-.41],
                [s*(x+.046),y-.072-.018*row,z-.61-.13*t]],.124,[1,.27,0],
                ['#958462','#807357','#a1916e'][(i+2*row)%3],plumage,i+row);
        }
    }
    // In flight the long scapulars cross the shoulder seam on different diagonals.
    for(const s of [-1,1]){
        const scapulars=[
            [.24,.60,.76,.25,-.77,.13,.235],[.34,.51,.48,.25,-1.13,.01,.184],
            [.41,.39,.21,.21,-.91,-.14,.158],[.37,.61,.12,.13,-1.04,.24,.186],
            [.43,.39,-.37,.02,-1.41,-.13,.137]
        ];
        for(const [i,[x,y,z,fan,tipZ,tipY,width]] of scapulars.entries()){
            vane(body,[[s*x,y,z],[s*(x+fan*.53),y+.035,z+(tipZ-z)*.26],
                [s*(x+fan*.94),y+(tipY-y)*.61,z+(tipZ-z)*.65],[s*(x+fan),tipY,tipZ]],
                width,[s*.56,.87,0],['#94815c','#796c52','#ab9870'][i%3],plumage,i);
        }
    }
    addGorget(body);
    const wings=[wing(body,-1),wing(body,1)];
    batch(root);
    // Elongate the thorax itself. The head and wings retain their own proportions.
    for(const mesh of body.children.filter(child=>child.isMesh))mesh.geometry.scale(.98,.98,1.57);
    head.position.set(0,1.72,2.36);head.scale.setScalar(.96);
    tail.position.set(0,.07,-3.00);tail.scale.set(1.03,1,1.38);
    fitFlightArmor(body,wings,{bone,metal,crystal});
    root.scale.setScalar(1.06);
    for(const wing of wings){
        wing.weights=preparePrimaries(wing.fan,wing.sign,wing.lengths);
        if(spirit && (wing.sign===1 || spiritPreview==='pair')){
            wing.lagIndex=wing.sign<0?0:2;
            const fan=wing.fan.children.find(child=>child.isMesh);
            shapeSpiritFeathers(fan.geometry,false,wing.sign);
            fan.material=spirit;
            fan.castShadow=false;
            addSpiritCore(fan,flameCore);
            const plates=body.children.find(mesh=>mesh.isSkinnedMesh && mesh.skeleton.bones.includes(wing.wrist));
            plates.material=wingArmor;
        }
    }
    if(spirit){
        const tailFlames=tail.children.find(child=>child.material===spirit);
        shapeSpiritFeathers(tailFlames.geometry,true);
        tailFlames.castShadow=false;
        addSpiritCore(tailFlames,flameCore);
    }

    const dir=v(0,0,1),later=v(0,0,1),prev=v(),next=v();
    const inverseFan=new T.Matrix4();
    function pose(seconds){
        patrolAt(seconds,root.position);
        dir.subVectors(patrolAt(seconds+.045,next),patrolAt(seconds-.045,prev)).normalize();
        later.subVectors(patrolAt(seconds+.39,next),root.position).normalize();
        // 先倾翼再转弯，借颈部反向转动稳住视线。
        const bank=T.MathUtils.clamp((later.z*dir.x-later.x*dir.z)*3.62,-.56,.56);
        const beat=seconds*4.35, strength=strokeStrength(seconds);
        root.rotation.order='YXZ';
        root.rotation.set(-Math.asin(dir.y)+.023*Math.sin(beat)*strength,Math.atan2(dir.x,dir.z),bank,'YXZ');
        root.position.y+=.19*Math.sin(beat-.55)*strength;
        for(const wing of wings){
            const {sign,weights,lengths,lagIndex}=wing;
            for(let i=0;i<weights.length;i++)weights[i]=(strength+.10)*1.55*tipRebound(seconds,i,lengths[i],sign);
            if(lagIndex!==undefined){
                // Sample the rig in body space so glide, banking and seeking do
                // not introduce a camera-dependent trail or a frame-rate dependency.
                for(let i=0;i<2;i++){
                    const time=seconds-(i===0?.084:.198);
                    setWingStroke(wing,time*4.35,strokeStrength(time));
                    wingFrame(wing,lagFrames[lagIndex+i]);
                }
            }
            setWingStroke(wing,beat,strength);
            if(lagIndex!==undefined){
                wingFrame(wing,inverseFan).invert();
                lagFrames[lagIndex].premultiply(inverseFan);
                lagFrames[lagIndex+1].premultiply(inverseFan);
            }
        }
        tail.rotation.x=.12+.09*Math.sin(beat-.8)*strength;
        tail.rotation.y=-bank*.38;head.rotation.z=-bank*.67;
        eyes.gaze.value=-.34*bank;
        const blinkTime=T.MathUtils.euclideanModulo(seconds-2.12,5.71);
        eyes.membrane.value=T.MathUtils.smoothstep(blinkTime,0,.061)
            *(1-T.MathUtils.smoothstep(blinkTime,.074,.182));
        head.rotation.y=.095*Math.sin(seconds*1.13);head.rotation.x=.045*Math.cos(beat)*strength;
    }
    // 暮色中的翼下反光跟随胸骨移动，保持青焰与金甲的色温差。
    const bounce=new T.PointLight('#43ffcf',0,13,1.8);
    bounce.position.set(0,-1.45,-2.4);
    root.add(bounce);
    const gold=new T.Color('#ffcc65'), jade=new T.Color('#51ffdd');
    return {
        root,
        update(seconds,blessing=0){
            pose(seconds);updateEmbers(seconds,blessing);
            spirit.userData.clock.value=seconds;
            spirit.userData.clock.blessing.value=blessing;
            bounce.color.copy(jade).lerp(gold,blessing);
            bounce.intensity=7.8+1.15*Math.cos(seconds*4.35)+blessing*22;
        },
        dispose(){spirit.dispose();flameCore.dispose();wingArmor.dispose();eyes.material.dispose();}
    };
}

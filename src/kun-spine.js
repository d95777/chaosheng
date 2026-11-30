import * as T from 'three';

const count=35,start=-44,step=2,anchor=28;
const V=()=>new T.Vector3(),smooth=T.MathUtils.smoothstep;
const recent=Array.from({length:6},V),heading=V(),inverse=new T.Quaternion();
const axis=V(),up=V(),side=V(),temp=V(),orientation=new T.Quaternion(),basis=new T.Matrix4();

export function spineState(){
    return {centers:new Float32Array(count*4),rotations:new Float32Array(count*4)};
}
// 记录不同时间的航向，在肩、腰、尾间插值；沿切线逐段积分，转弯时保持脊柱长度。
export function poseSpine(time,pose,velocityAt){
    inverse.copy(pose.q).invert();
    for(let i=0;i<recent.length;i++)velocityAt(time-i*1.12,recent[i]).normalize().applyQuaternion(inverse);
    const {centers,rotations}=pose.spine;
    for(let i=0;i<count;i++){
        const x=start+i*step,lag=smooth(13-x,0,53)*4.98,k=Math.floor(lag);
        heading.copy(recent[k]).lerp(recent[k+1],lag-k);
        const flex=smooth(14-x,0,47),tail=smooth(-x,4,33);
        const phase=pose.beat*.97+x*.117,effort=.86+.25*pose.wet;
        const pitch=T.MathUtils.clamp(Math.atan2(heading.y,heading.x),-.64,.64)
            +effort*(.10*flex+.39*tail)*Math.sin(phase);
        const yaw=T.MathUtils.clamp(Math.atan2(heading.z,heading.x),-.71,.71)
            +(.18*flex+.12*tail)*Math.sin(.79*pose.beat+x*.092+.75);
        const bank=(.11*flex+.16*tail)*Math.sin(.79*pose.beat+x*.092-.2);
        axis.set(Math.cos(pitch)*Math.cos(yaw),Math.sin(pitch),Math.cos(pitch)*Math.sin(yaw));
        side.set(-Math.sin(yaw),0,Math.cos(yaw));up.crossVectors(side,axis);
        temp.copy(up);up.multiplyScalar(Math.cos(bank)).addScaledVector(side,Math.sin(bank));
        side.multiplyScalar(Math.cos(bank)).addScaledVector(temp,-Math.sin(bank));
        orientation.setFromRotationMatrix(basis.makeBasis(axis,up,side)).toArray(rotations,i*4);
        // 此时暂存各节的切线；随后用相邻切线中点从肩胛向前后积分。
        axis.toArray(centers,i*4);
        centers[4*i+3]=1+(.025*Math.sin(pose.beat*.87+.065*x)+pose.breath*.043)
            *smooth(x,-13,4)*(1-smooth(x,11,18));
    }
    for(const direction of [-1,1]){
        let cx=start+anchor*step,cy=0,cz=0;
        axis.fromArray(centers,4*anchor);
        for(let i=anchor+direction;i>=0&&i<count;i+=direction){
            temp.fromArray(centers,4*i);const d=direction*step*.5;
            cx+=d*(temp.x+axis.x);cy+=d*(temp.y+axis.y);cz+=d*(temp.z+axis.z);
            centers[4*i]=cx;centers[4*i+1]=cy;centers[4*i+2]=cz;axis.copy(temp);
        }
    }
    centers[4*anchor]=start+anchor*step;centers[4*anchor+1]=centers[4*anchor+2]=0;
}
const joint=new T.Quaternion(),next=new T.Quaternion(),center=V();
export function bodyPoint(p,pose,out){
    const f=T.MathUtils.clamp((p.x-start)/step,0,count-1),i=Math.min(count-2,Math.floor(f)),u=f-i;
    const {centers,rotations}=pose.spine;
    joint.fromArray(rotations,4*i);next.fromArray(rotations,4*i+4);
    joint.set(T.MathUtils.lerp(joint.x,next.x,u),T.MathUtils.lerp(joint.y,next.y,u),
        T.MathUtils.lerp(joint.z,next.z,u),T.MathUtils.lerp(joint.w,next.w,u)).normalize();
    center.fromArray(centers,4*i).lerp(temp.fromArray(centers,4*i+4),u);
    const scale=T.MathUtils.lerp(centers[4*i+3],centers[4*i+7],u);
    const wing=smooth(p.x,-19,-4)*smooth(Math.abs(p.z),4.4,17);
    const tilt=wing*Math.sign(p.z)*(.32*Math.sin(.72*pose.beat-.082*Math.abs(p.z))+.055);
    const root=Math.sign(p.z)*4.4,dz=p.z-root;
    out.set(p.x-(start+f*step),(p.y*Math.cos(tilt)+dz*Math.sin(tilt))*scale,
        (root+dz*Math.cos(tilt)-p.y*Math.sin(tilt))*scale);
    return out.applyQuaternion(joint).add(center).applyMatrix4(pose.matrix);
}
export const swimShape=`
uniform vec4 kunCenters[${count}],kunRotations[${count}];
vec3 kunRotate(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void jointAt(float x,out vec4 center,out vec4 q,out float rest){
    float f=clamp((x+${-start}.)/${step}.,0.,${count-1}.);
    int i=min(int(f),${count-2});float u=f-float(i);
    center=mix(kunCenters[i],kunCenters[i+1],u);
    q=normalize(mix(kunRotations[i],kunRotations[i+1],u));
    rest=${start}.+${step}.*f;
}
float finAngle(vec3 p){
    float wing=smoothstep(-19.,-4.,p.x)*smoothstep(4.4,17.,abs(p.z));
    return wing*sign(p.z)*(.32*sin(.72*kunTime-.082*abs(p.z))+.055);
}
vec2 foldFin(vec2 yz,float tilt){float c=cos(tilt),s=sin(tilt);return vec2(c*yz.x+s*yz.y,c*yz.y-s*yz.x);}
vec3 swim(vec3 p){
    vec4 center,q;float rest;jointAt(p.x,center,q,rest);
    float root=sign(p.z)*4.4;
    vec2 yz=foldFin(p.yz-vec2(0.,root),finAngle(p))+vec2(0.,root);
    return center.xyz+kunRotate(q,vec3(p.x-rest,yz*center.w));
}
vec3 swimNormal(vec3 p,vec3 n){
    vec4 center,q;float rest;jointAt(p.x,center,q,rest);
    return normalize(kunRotate(q,vec3(n.x,foldFin(n.yz,finAngle(p))/center.w)));
}`;

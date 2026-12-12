import * as T from 'three';
import {channels,section,outlets} from './fall-channel.js';
import {randomSource} from './strata-noise.js';
import {skySampling,sunVector} from './painted-sky.js';
import {impactFan} from './fall-impact.js';
import {sprayPool} from './kun-spray.js';

const vertex=`
    attribute float travel,clearance,passage,impact;
    varying vec2 surface;varying float head,air;varying vec3 location;
    varying float flow,collision;
    uniform float clock,epoch; varying float swell;
    void main(){
        surface=uv;head=travel;air=smoothstep(.20,2.7,clearance);
        vec3 p=position;
        flow=passage-clock;collision=impact;
        float phase=mod(clock-passage-epoch+3.8,7.6)-3.8;
        swell=exp(-phase*phase/.075);
        p.x+=(uv.x-.5)*swell*(.38+.62*air);
        p.z+=swell*(.10+.24*air)*uv.y;
        float adv=flow*5.4;
        float pulse=sin(6.4*uv.x+.85*adv)+.52*sin(14.2*uv.x-.61*adv)+.25*cos(11.*uv.x+1.77*adv);
        p.x+=(.018+.13*air)*(.34+.80*pow(abs(uv.x*2.-1.),2.))*pulse;
        float rim=pow(abs(uv.x*2.-1.),2.0);
        p.x+=air*rim*(.14*sin(flow*3.3+uv.x*8.)+.065*sin(flow*7.2+uv.x*19.));
        p.z+=air*(.08*sin(adv*.61)+.095*pulse+.12*sin(uv.x*15.+flow*3.2));
        location=p;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`;
const fragment=`
    varying vec2 surface;varying float head,air;varying vec3 location;
    varying float flow,collision;
    uniform vec3 sunlight;
    uniform float seed,attached,fallDaylight; varying float swell;
    ${skySampling}
    float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
    float field(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
    void main(){
        float u=surface.x,stream=flow*5.4;
        float wav=field(vec2(u*3.6+seed,stream*.23));
        float fold=field(vec2(u*6.7+seed*.86,stream*.86+head*.12));
        float coord=u+.095*(wav-.5)+.064*(fold-.5)+.028*(field(vec2(u*9.2,stream*.68))-.5);
        float rope=field(vec2(coord*21.+seed,stream*.29));
        float fibre=field(vec2(coord*62.+seed,stream*.51));
        float edge=min(u,1.-u);
        float silhouette=smoothstep(.003,.045+.072*wav,edge);
        float pockets=field(vec2(coord*8.+seed,stream*.78));
        float fleck=field(vec2(coord*41.+wav*2.7,stream*2.9));
        pockets=.68*pockets+.32*fleck;
        // 水束之间的空隙随水流下行。离开岩棚后，水膜才逐渐拉开。
        float bundle=.53*field(vec2(coord*6.+seed,stream*.18))+.32*rope+.15*pockets;
        float holes=mix(1.,smoothstep(.28,.56,bundle),air*.84);
        float fray=1.-smoothstep(.05,.27,edge);
        float aeration=smoothstep(.44,.80,.55*rope+.30*fibre+.15*fleck);
        float surges=smoothstep(.42,.74,field(vec2(coord*4.3+seed+9.,stream*.42)));
        float bubbles=clamp(.23*swell*(.38+surges)+collision*(.51+.49*pockets)+air*(.22+.45*aeration+.25*surges)+.17*fray*fleck,0.,1.);
        vec3 n=normalize(cross(dFdx(location),dFdy(location)));
        vec3 eye=normalize(cameraPosition-location);
        if(dot(n,eye)<0.)n=-n;
        vec3 rippleN=normalize(n+vec3(.19*(rope-.5),.10*(fleck-.5),.22*(wav-.5)));
        float grazing=pow(1.-clamp(dot(rippleN,eye),0.,1.),4.);
        vec3 reflection=skyRadiance(reflect(-eye,rippleN));
        float sidelight=.5+.5*dot(rippleN,sunlight);
        vec3 film=mix(vec3(.070,.195,.194),min(reflection,vec3(1.8)),.16+.44*grazing);
        float forwardScatter=pow(max(dot(-eye,sunlight),0.),6.);
        float sprayRim=air*fray*(.3+.7*aeration)*forwardScatter;
        vec3 spindrift=mix(vec3(.44,.62,.71),vec3(1.20,1.06,.83),sidelight*.76);
        spindrift+=vec3(.82,.48,.17)*sprayRim;
        float crosswave=field(vec2(coord*13.+fold*2.,stream*2.6+head*.82));
        float filaments=field(vec2(coord*68.+fold*4.,stream*1.5+head*.33));
        float fineSilk=field(vec2(coord*115.+wav*3.5,stream*2.1+head*.6));
        float lace=smoothstep(.49,.70,.46*rope+.32*pockets+.22*fleck);
        bubbles=clamp(bubbles+.14*air*lace+.10*float(seed>3.&&seed<8.)-attached*.11+(.25*crosswave+.16*filaments-.18)*air,0.,1.);
        vec3 water=mix(film,spindrift,smoothstep(.10,.84,bubbles));
        // 强化飞瀑高光水丝与日光掠射银辉，月夜同步沉静为银练质感
        float dayScale=mix(.28,1.,fallDaylight);
        water+=vec3(.24,.28,.28)*smoothstep(.54,.82,.45*filaments+.35*crosswave+.20*fineSilk)*(.60+air);
        water+=vec3(.95,.72,.42)*pow(max(dot(-eye,sunlight),0.),4.5)*air*fray*(.26+.55*fineSilk)*fallDaylight;
        water+=attached*(.08+.45*grazing)*smoothstep(.51,.78,fibre)*min(reflection,vec3(1.));
        water*=dayScale;
        // 瀑口（head 接近 0）与入水底端自然羽化过渡，消除直切石壁的硬边界
        float mouthFade=smoothstep(0.,1.35,head);
        float plungeFade=smoothstep(-.25,.75,location.y);
        float opacity=silhouette*holes*mouthFade*plungeFade*(.27+.58*bubbles+.15*grazing+.12*rope+.15*swell);
        gl_FragColor=vec4(water,opacity);
    }`;
function buildStream(scene,channel,seed,clock,panorama,fallDaylight){
    const perimeter=32,pos=[],uv=[],travel=[],clearance=[],passage=[],impact=[],index=[];
    let arrival=0,row=0,distance=0,elapsed=0,speed=2.0,foam=0,previous;
    // 椭圆横断面由宽水舌逐渐变成有厚度的水束；环绕镜头能看见侧缘。
    for(let k=1;k<channel.length;k++){
        const a=channel[k-1],b=channel[k],steps=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])/.19);
        for(let j=(k===1?0:1);j<=steps;j++,row++){
            const fraction=j/steps,z=a[0]+(b[0]-a[0])*fraction,p=section(channel,z);
            const prev=channel[Math.max(0,k-2)],next=channel[Math.min(k+1,channel.length-1)];
            const span=b[0]-a[0];
            // 在控制断面之间平滑转弯。贴岩段限制偏移，以保留槽底净空。
            for(const [name,component] of [['x',1],['y',2]]){
                const delta=b[component]-a[component];
                const left=span*(b[component]-prev[component])/(b[0]-prev[0]);
                const right=span*(next[component]-a[component])/(next[0]-a[0]);
                const round=fraction*(1-fraction)*((1-fraction)*(left-delta)+fraction*(delta-right));
                const limit=.16+.16*Math.min(1,p.gap);
                p[name]+=T.MathUtils.clamp(round,-limit,limit);
            }
            if(previous){
                const length=Math.hypot(z-previous.z,p.x-previous.x,p.y-previous.y);
                const drop=Math.max(0,previous.y-p.y),free=T.MathUtils.smoothstep(p.gap,.18,1.8);
                const accelerated=Math.min(16,Math.sqrt(speed*speed+19.6*drop));
                const nextSpeed=T.MathUtils.lerp(accelerated,2.1+1.8*drop/length,(1-free)*(1-Math.exp(-length*.95)));
                elapsed+=2*length/(speed+nextSpeed);distance+=length;speed=nextSpeed;
                // 撞击位置由净空收窄确定，夹带的白沫再顺水消散。
                const strike=Math.max(0,previous.gap-p.gap)*(1-T.MathUtils.smoothstep(p.gap,.14,1.85));
                foam=Math.min(1,foam*Math.exp(-length*.43)+strike*.94);
            }
            if(channel===channels[0] && z<=-20.57+.00001)arrival=elapsed;
            previous={...p,z};
            const thick=.11+.47*Math.min(1,p.gap/2.6),bend=(b[1]-a[1])/(b[0]-a[0])*0.12*Math.sin(Math.PI*fraction);
            for(let n=0;n<=perimeter;n++){
                const angle=n/perimeter*2*Math.PI,u=.5+.5*Math.cos(angle);
                const arch=4*u*(1-u);
                pos.push(p.x+(u-.5)*p.w,p.y+.14+arch*.055+thick*.29*Math.sin(angle),
                    z+thick*Math.sin(angle)+bend*(u-.5)+.09*Math.sin(u*8+distance*.19)*arch);
                uv.push(u,Math.sin(angle));travel.push(distance);clearance.push(p.gap);passage.push(elapsed);impact.push(Math.max(foam,1-T.MathUtils.smoothstep(p.y,.3,2.8)));
                if(row&&n<perimeter){const v=row*(perimeter+1)+n;index.push(v-perimeter-1,v+1,v,v-perimeter-1,v-perimeter,v+1);}
            }
        }
    }
    const g=new T.BufferGeometry();
    for(const [name,data,size] of [['position',pos,3],['uv',uv,2],['travel',travel,1],['clearance',clearance,1],['passage',passage,1],['impact',impact,1]])g.setAttribute(name,new T.Float32BufferAttribute(data,size));
    g.setIndex(index);g.computeBoundingSphere();
    const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:{clock,epoch:{value:48.18-arrival},attached:{value:channel===channels[2]?1:0},seed:{value:seed},sunlight:{value:sunVector},panorama:{value:panorama},fallDaylight},transparent:true,depthWrite:false,side:T.FrontSide});
    const mesh=new T.Mesh(g,material);mesh.renderOrder=3;scene.add(mesh);
}
// 外缘碎水随下落加速。每条侧流保有独立相位，在临近落点时展开。
function fallingDrops(scene,channel,clock,seed){
    const random=randomSource(seed),count=channel===channels[1]?840:560;
    const g=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry(1,1);
    g.index=quad.index;g.setAttribute('position',quad.attributes.position);g.setAttribute('uv',quad.attributes.uv);
    const seeds=new Float32Array(count*4);
    for(let i=0;i<seeds.length;i++)seeds[i]=random();
    g.setAttribute('drop',new T.InstancedBufferAttribute(seeds,4));g.instanceCount=count;
    const start=channel.find(p=>p[4]>1.6)[0],finish=channel.at(-1)[0];
    const path=Array.from({length:24},(_,i)=>{
        const z=T.MathUtils.lerp(start,finish,i/23),p=section(channel,z);
        return new T.Vector4(p.x,p.y,z,p.w);
    });
    const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{clock,dropPath:{value:path}},
        vertexShader:`attribute vec4 drop;uniform float clock;uniform vec4 dropPath[24];varying vec2 st;varying float opacity;
        void main(){
            float age=fract(drop.x+clock*(.54+.18*drop.z));
            float t=.20*age+.80*age*age,side=drop.y<.5?-1.:1.;
            float along=t*23.;int j=min(22,int(along));
            vec4 station=mix(dropPath[j],dropPath[j+1],fract(along));
            vec3 center=station.xyz;
            center.x+=side*station.w*(.24+.25*drop.z+age*(.10+.27*drop.w))+.14*sin(8.*age+drop.y*70.);
            center.z+=.20+age*(.11+1.1*drop.y);
            center.y+=sin(age*3.14)*(.21+.62*drop.z);
            vec4 mv=viewMatrix*vec4(center,1.);
            float r=.017+.057*drop.w*drop.w;
            mv.xy+=position.xy*vec2(r,r*(1.5+3.6*age));
            opacity=(.25+.53*drop.z)*smoothstep(.01,.19,age)*(1.-smoothstep(.84,1.,age));st=uv;
            gl_Position=projectionMatrix*mv;
        }`,fragmentShader:`varying vec2 st;varying float opacity;void main(){
            vec2 p=st*2.-1.;float d=dot(p,p);if(d>1.)discard;
            gl_FragColor=vec4(.81,.95,.96,(1.-d)*opacity);
        }`});
    const mesh=new T.Mesh(g,mat);mesh.frustumCulled=false;mesh.renderOrder=4;scene.add(mesh);
}
export function eastFalls(scene,swell,panorama){
    const clock={value:0},fallDaylight={value:1};channels.forEach((c,i)=>{
        buildStream(scene,c,i*5.13,clock,panorama,fallDaylight);if(i<2)fallingDrops(scene,c,clock,813+i*79);
    });
    impactFan(scene,clock);
    const jets=sprayPool(scene,2200),rand=randomSource(64090),p=new T.Vector3(),v=new T.Vector3();
    const sites=[{x:37.23,z:-20.50,y:20.95,width:1.04,rate:164},
        ...outlets.map((s,i)=>({...s,rate:i===0?126:64}))];
    const carry=sites.map(()=>0);let last=-1;
    function release(time,dt){
        for(const [i,s] of sites.entries()){
            const base=s.y??(.12+swell.height(s.x,s.z));
            const phase=T.MathUtils.euclideanModulo(time-48.18+3.8,7.6)-3.8;
            const crest=i===0?Math.exp(-phase*phase/.080):0;
            carry[i]+=dt*s.rate*(1+3*crest)*(.90+.10*Math.sin(time*2.4+i*.7));
            while(carry[i]>=1){
                carry[i]--;
                const off=(rand()-.5)*s.width,angle=rand()*6.283,mist=rand()<(i===0?.09:.19);
                p.set(s.x+off,base+.11+rand()*.27,s.z+.34*Math.sin(angle));
                const speed=(i===1?2.4:1.55)*(.55+rand());
                v.set(Math.cos(angle)*speed+off*.64+(mist?.75:0),mist?.6+rand()*1.1:1.65+rand()*2.5,.51+Math.sin(angle)*speed);
                if(i===0){
                    v.x-=1.04+1.75*crest;v.z+=.80+1.15*crest;
                    v.y*=mist?.55:1.08+.52*crest;
                }
                jets.emit(time,p,v,mist?1.50+rand()*1.20:.69+rand()*.37,mist?(i===0?.23+rand()*.42:.72+rand()*.92):(i===0?.013+Math.pow(rand(),2)*.051:.024+rand()*.068),mist?2:0,rand());
            }
        }
    }
    const updater=time=>{
        clock.value=time;
        if(last<0||time<last||time-last>2.8){jets.reset();carry.fill(0);last=time-2.8;}
        while(last+.048<=time){last+=.048;release(last,.048);}
        jets.update(time,true);
    };
    updater.setDaylight=v=>{fallDaylight.value=v;};
    return updater;
}

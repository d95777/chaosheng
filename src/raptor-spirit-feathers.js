import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Each tongue sheds on its own clock. The feather's larger rolling motion
// keeps running underneath even while a particular tip is extinguished.
const tailCombustion = `
    float burnAge(float seed, float branch){
        float key=seed*.617+branch*2.37;
        float tempo=.74+.15*sin(key);
        return fract(spiritTime*tempo+.047*sin(spiritTime*1.7+key)+key);
    }`;

// Work in feather coordinates so the flame stays rooted while the wrist banks.
export function spiritFeatherMaterial(lagFrames) {
    const clock={value:0,blessing:{value:0}};
    const material=new T.MeshBasicMaterial({
        side:T.DoubleSide, transparent:true, depthWrite:false, forceSinglePass:true
    });
    material.name='巡崖金翎 · 青焰灵羽';
    material.userData.clock=clock;
    material.onBeforeCompile=shader=>{
        shader.uniforms.spiritTime=clock;
        shader.uniforms.treeBlessing=clock.blessing;
        shader.uniforms.lagFrames={value:lagFrames};
        shader.vertexShader=shader.vertexShader
            .replace('#include <common>',`#include <common>
                attribute vec2 featherCoord;
                attribute vec2 featherSeed;
                attribute vec3 flameAcross;
                attribute vec3 flameLift;
                attribute vec2 forkCoord;
                varying vec4 plume;
                varying float tailTurn;
                varying vec2 splitTip;
                uniform float spiritTime,treeBlessing;
                uniform mat4 lagFrames[4];
                ${tailCombustion}
                vec3 tailWake(float u,float strand){
                    float lag=strand<.5?.38:(strand<1.5?2.32:4.44);
                    float phase=(5.6+.35*strand)*u-(2.05+.17*strand)*spiritTime+lag;
                    float free=smoothstep(.095,.89,u);
                    float end=smoothstep(.55,.98,u);
                    float curl=phase+.69*end*sin(phase-.8);
                    float lift=sin(curl-.9)+.22*end*sin(2.*curl+.37);
                    float swell=.88+.12*cos(4.35*spiritTime-2.8*u-lag);
                    float hook=smoothstep(.60,.99,u);
                    return free*swell*vec3(.89*sin(phase)+.29*end*sin(2.*phase+.3)+.55*hook*sin(curl+.65),
                        (1.14+.19*strand)*lift+.69*hook*cos(curl-.4),
                        .60*end*cos(curl)+hook*(.65+.61*cos(curl)));
                }`)
            .replace('#include <morphtarget_vertex>',`#include <morphtarget_vertex>
                plume=vec4(featherCoord,featherSeed.x,clamp(featherSeed.y,0.,1.));
                tailTurn=0.;
                splitTip=forkCoord;
                float bend=pow(max(0.,plume.x),1.8);
                float wave=8.6*plume.x-(2.8+.38*sin(plume.z))*spiritTime+plume.z;
                float fork=smoothstep(.39,.92,plume.x);
                float lobe=smoothstep(-.30,.30,plume.y);
                float turn=wave+2.45*lobe;
                vec3 flutter=bend*(flameAcross*.32*sin(wave)+flameLift*.19*cos(wave))
                    +fork*(flameLift*(.27*sin(turn)+.20*plume.y*cos(turn))
                    +flameAcross*.24*cos(turn));
                if(featherSeed.y>.5){
                    int frame=featherSeed.y>1.5?2:0;
                    vec4 now=vec4(transformed,1.);
                    vec3 middle=(lagFrames[frame]*now).xyz;
                    vec3 tip=(lagFrames[frame+1]*now).xyz;
                    float midWeight=smoothstep(.13,.60,plume.x);
                    float tipWeight=smoothstep(.45+.047*sin(plume.z),.97,plume.x);
                    // The two branches can round the turn on different frames.
                    tipWeight*=.86+.12*lobe;
                    float drag=clamp(dot(tip-transformed,flameLift),-1.6,1.6);
                    vec3 carried=mix(mix(transformed,middle,midWeight),tip,tipWeight);
                    // Keep forward flight momentum through a hard reversal.
                    // Full rigid-pose lag would lift the entire fan like a sail.
                    transformed=mix(transformed,carried,.59+.09*tipWeight);
                    transformed+=flameLift*(.21*drag*plume.y*fork);
                    flutter*=.58+.25*min(1.,abs(drag));
                    transformed+=flutter;
                }else{
                    float strand=-featherSeed.y-1.,u=plume.x;
                    vec3 wake=tailWake(u,strand);
                    // flameLift stores the rest centerline derivative on a tail.
                    // Twist the cross section around the moving spine, keeping
                    // the root fixed and the width of each ribbon intact.
                    vec3 tangent=normalize(flameLift+(tailWake(u+.012,strand)-tailWake(u-.012,strand))/.024+vec3(.00001));
                    float rollPhase=(5.9+.43*strand)*u-(2.05+.17*strand)*spiritTime+strand*2.04;
                    float angle=smoothstep(.14,.87,u)*(.89*sin(rollPhase)+.27*sin(2.*rollPhase-.6));
                    float c=cos(angle),s=sin(angle);
                    vec3 rolled=c*flameAcross+s*cross(tangent,flameAcross)
                        +(1.-c)*tangent*dot(tangent,flameAcross);
                    transformed+=wake+rolled-flameAcross;
                    // Open the dying tip in depth as well as across its vane.
                    // The push returns to zero in the dark part of the cycle.
                    float life=burnAge(plume.z,forkCoord.y);
                    float scatter=smoothstep(.40,.76,life)*(1.-smoothstep(.84,.99,life));
                    float distal=abs(forkCoord.y)>.5?smoothstep(.20,.94,forkCoord.x):smoothstep(.56,.95,u);
                    vec3 across=normalize(cross(tangent,vec3(0.,1.,.03))+vec3(.00001));
                    vec3 up=cross(across,tangent);
                    float hand=abs(forkCoord.y)>.5?sign(forkCoord.y):sin(plume.z);
                    transformed+=distal*scatter*(across*(.72*hand+.47*plume.y)
                        +up*(.32+.32*cos(plume.z+forkCoord.y))+.62*tangent);
                    if(abs(forkCoord.y)>.5){
                        float age=forkCoord.x;
                        float phase=age*8.5-spiritTime*(3.2+.13*abs(forkCoord.y))+plume.z+forkCoord.y;
                        vec3 outward=rolled*inversesqrt(max(dot(rolled,rolled),.0001));
                        transformed+=smoothstep(.18,.94,age)*(.30*sin(phase)*cross(tangent,outward)
                            +.15*cos(phase+age)*outward);
                    }
                    tailTurn=s;
                }`);
        shader.fragmentShader=shader.fragmentShader
            .replace('#include <common>',`#include <common>
                varying vec4 plume;
                varying float tailTurn;
                varying vec2 splitTip;
                uniform float spiritTime,treeBlessing;
                ${tailCombustion}
                float fieldHash(vec2 p){
                    vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
                    q+=dot(q,q.yzx+33.33);
                    return fract((q.x+q.y)*q.z);
                }
                float field(vec2 p){
                    vec2 k=floor(p),f=fract(p);f=f*f*(3.-2.*f);
                    return mix(mix(fieldHash(k),fieldHash(k+vec2(1,0)),f.x),
                               mix(fieldHash(k+vec2(0,1)),fieldHash(k+1.),f.x),f.y);
                }`)
            .replace('#include <color_fragment>',`
                float t=plume.x,x=plume.y,seed=plume.z;
                float wing=plume.w;
                float slip=spiritTime*(1.18+.10*sin(seed));
                float large=field(vec2(seed+t*3.-slip*.67,x*.97+t*.38));
                float swirl=field(vec2(t*5.-slip+.88*large,x*2.4+seed+.8*large));
                float grain=field(vec2(t*12.-slip*2.2,x*4.1+seed+swirl*1.8));
                float fork=smoothstep(.42+.07*sin(seed),.80,t);
                float root=sin(t*8.+seed)*.12;
                float sweep=sin(t*7.-slip+seed);
                float axis=mix(root,-.34+.17*sweep,fork);
                float branch=mix(root,.42+.11*sin(t*9.-slip+seed+1.6),fork);
                // Both tips advect with the same current. Moving their axes apart
                // from one junction keeps the split open as the vane rebounds.
                float junction=.31+.11*(.5+.5*sin(seed*1.19));
                float opening=smoothstep(junction,.78,t);
                float current=.15*sin(t*8.-slip+seed)+.10*sin(14.*t-1.7*slip+seed*.7);
                float trunk=root+opening*(current+.12*(large-.5));
                axis=mix(axis,trunk-.35*opening,wing);
                branch=mix(branch,trunk+(.48+.09*sin(seed))*opening,wing);
                float end=.82+.09*sin(seed*1.6);
                float taper=1.-smoothstep(.59,.99,t);
                float width=(.40+.36*sin(3.14159*t))*(1.-.38*fork)*taper;
                float forkWidth=(.16+.28*sin(3.14159*t))*(1.-smoothstep(end-.27,end,t));
                width*=1.-wing*opening*(.21+.08*sin(seed));
                forkWidth*=1.-.37*wing*opening;
                float fray=(swirl-.5)*.43+(grain-.5)*.25;
                float mainEdge=width*(.91+fray)-abs(x-axis);
                float branchEdge=forkWidth*(.9+fray)-abs(x-branch)-max(0.,t-end)*3.;
                float streamer=smoothstep(.39,.7,t);
                float fringeAxis=mix(axis,-.76+.13*sweep,streamer);
                float fringeEnd=.85+.04*sin(seed);
                float fringeWidth=.23*(1.-smoothstep(.58,fringeEnd,t))-max(0.,t-fringeEnd)*3.;
                float edge=max(max(mainEdge,branchEdge),fringeWidth-abs(x-fringeAxis));
                float tongueCore=0.;
                if(wing>.5){
                    float flareAt=.26+.17*(.5+.5*cos(2.6*seed));
                    float flareLength=.25+.07*sin(seed+.9);
                    float travel=clamp((t-flareAt)/flareLength,0.,1.);
                    float barbAxis=axis-(.04+.66*travel)+.09*travel*sin(t*13.-slip+seed);
                    float barbWidth=.22*(1.-travel)*(1.-.30*travel);
                    float barbEdge=barbWidth-abs(x-barbAxis)-3.*max(0.,t-flareAt-flareLength);
                    edge=max(max(mainEdge,branchEdge),barbEdge);
                    // Erode from each tongue's own margin. Measuring against the
                    // main shaft alone can sever the narrow side flame halfway.
                    tongueCore=smoothstep(.12,.65,max(mainEdge/max(.018,width),
                        max(branchEdge/max(.018,forkWidth),barbEdge/max(.018,barbWidth))));
                }else{
                    float start=.30+.06*sin(seed),finish=.86+.047*cos(seed);
                    float run=clamp((t-start)/(finish-start),0.,1.);
                    float sweepOut=smoothstep(0.,.79,run);
                    float tongue=axis-(.59+.13*sin(11.*t-slip+seed))*sweepOut;
                    float breadth=.21*(1.-run)*(.87+.32*swirl);
                    float tongueEdge=breadth-abs(x-tongue)-3.*max(0.,t-finish);
                    edge=max(max(mainEdge,branchEdge),tongueEdge);
                    tongueCore=smoothstep(.15,.61,max(mainEdge/max(.018,width),
                        max(branchEdge/max(.018,forkWidth),tongueEdge/max(.018,breadth))));
                }
                // Barbs split from the open margin in the direction of the flow.
                // There are no periodic cuts or closed rings inside the feather.
                float barbs=t*6.2-abs(x-axis)*1.35+seed+large*.48-slip*.24;
                float notch=1.-smoothstep(.025,.19,abs(fract(barbs)-.50));
                float outer=smoothstep(.22,.82,abs(x-axis)/max(.035,width));
                outer*=1.-tongueCore;
                edge-=notch*mix(.14,.065,wing)*outer*smoothstep(.23,.70,t)*(1.-smoothstep(.84,1.,t));
                vec2 eddyUV=vec2(3.8*x+seed,7.5*t-1.65*slip);
                eddyUV.x+=1.87*large+1.39*swirl+.42*sin(eddyUV.y);
                float eddy=.72*field(eddyUV)+.28*field(eddyUV*2.04+1.9);
                edge-=(1.-smoothstep(.19,.47,eddy))*.26*outer*smoothstep(.24,.66,t);
                float shredded=0.;
                float burnAlpha=1., ignition=0.;
                if(wing<.5){
                    // Two sizes of moving cuts, sloped downstream. Protect the
                    // spine so fragments remain connected while the parent rolls.
                    float phase=t*13.7-slip*.78+seed*.41-abs(x)*1.62;
                    float bite=field(vec2(phase+1.30*swirl,seed+2.7*sign(x)));
                    float fine=field(vec2(phase*2.83+grain,seed+1.1*x));
                    shredded=smoothstep(.38,.74,bite)*(.23+.32*fine);
                    if(abs(splitTip.y)>.5){
                        float s=splitTip.x;
                        float jet=.24*sin(6.*s+splitTip.y+seed+.35*sin(slip))*s;
                        float acrossJet=abs(x-jet);
                        edge=.78+.10*swirl-acrossJet;
                        tongueCore=1.-smoothstep(.10,.39,acrossJet);
                    }
                    float local=abs(splitTip.y)>.5?splitTip.x:t;
                    float tooth=local*(8.4+.75*sin(seed+splitTip.y))-.63*slip
                        -1.36*abs(x)+.47*sin(9.*local+seed)+.34*swirl;
                    float gap=abs(fract(tooth)-.5);
                    float tear=(1.-smoothstep(.035,.27,gap))*(.52+.48*grain);
                    float outerLip=abs(splitTip.y)>.5?smoothstep(.12,.64,abs(x)):1.-tongueCore;
                    edge-=(shredded+.88*tear)*outerLip*smoothstep(.24,.52,t);
                    shredded=max(shredded,tear);
                    if(abs(splitTip.y)>.5 && abs(splitTip.y)<2.5){
                        float s=splitTip.x;
                        float start=.42+.10*sin(seed+splitTip.y);
                        float cleft=.07+.16*sin(s*9.-slip*1.04+seed);
                        float open=smoothstep(start,start+.23,s);
                        // This notch reaches the free end and splits it into a
                        // longer point and a shorter hook; it cannot form a hole.
                        float cut=abs(x-cleft)-.29*open+max(0.,start-s)*8.;
                        edge=min(edge,cut);
                        float shortSide=smoothstep(-.12,.12,(x-cleft)*sign(splitTip.y));
                        edge-=shortSide*max(0.,s-(.76+.07*cos(seed)))*8.;
                    }
                    // An ignition front travels out of the persistent body.
                    // Later the neck burns through behind it, leaving detached
                    // pieces to cool before the next front can reach them.
                    bool offshoot=abs(splitTip.y)>.5;
                    float progress=offshoot?splitTip.x:(t-.51)/.49;
                    float life=burnAge(seed,splitTip.y);
                    float head=-.16+1.48*smoothstep(.03,.53,life);
                    float heel=-.23+1.58*smoothstep(.46,.93,life);
                    float turbulence=.11*(swirl-.5)+.08*(grain-.5);
                    float lane=offshoot?x:(x-axis)/max(.09,width);
                    float along=progress+.105*clamp(abs(lane),0.,1.)+turbulence;
                    float lit=smoothstep(-.055,.075,head-along);
                    float consumed=smoothstep(-.07,.07,heel-along);
                    float cinder=field(vec2(6.7*progress-2.3*slip+seed,x*2.8+swirl));
                    float cooling=smoothstep(.44,.81,life)*smoothstep(.03,.62,progress);
                    float remaining=1.-smoothstep(cinder-.17,cinder+.20,cooling*.92);
                    float stableRoot=1.-smoothstep(-.09,.19,progress+.045*(grain-.5));
                    burnAlpha=max(stableRoot,lit*(1.-consumed)*mix(1.,remaining,cooling));
                    ignition=lit*(1.-smoothstep(.02,.24,head-along))*(1.-consumed)
                        *smoothstep(-.12,.20,progress);
                }
                float aa=clamp(.66*fwidth(edge),.008,.078);
                float coverage=smoothstep(-aa,aa,edge)*(1.-smoothstep(.965,1.,t));
                coverage*=burnAlpha;
                if(coverage<.025)discard;
                float heat=smoothstep(.19,.82,.7*swirl+.30*grain);
                vec3 pigment=mix(vec3(.001,.028,.036),vec3(.003,.235,.112),heat);
                float spine=axis+.065*sin(10.*t+seed+2.5*large);
                float lineDist=abs(x-spine);
                float splitVein=mix(spine,branch,fork);
                lineDist=min(lineDist,abs(x-splitVein)+.095*(1.-fork));
                float widthAA=min(.055,.58*fwidth(x));
                float vein=1.-smoothstep(.009,.035+widthAA,lineDist);
                float halo=1.-smoothstep(.015,.13,lineDist);
                float margin=1.-smoothstep(.007,.035+aa,abs(edge-.047));
                // Only the windward lip carries intermittent rim light.
                margin*=mix(1.,smoothstep(-.14,.20,x-axis)*smoothstep(.43,.72,grain),wing);
                float flare=smoothstep(.34,.72,swirl+.16*sin(t*8.+seed-slip));
                float diagonal=(1.-smoothstep(.012,.059+min(.06,fwidth(barbs)),abs(fract(barbs)-.54)))
                    *smoothstep(.14,.37,t)*(1.-smoothstep(.62,.91,t));
                pigment+=vec3(.012,.21,.09)*(halo+diagonal*.75)*heat;
                pigment+=vec3(.19,.74,.41)*(vein*(.27+.73*heat)+margin*.82*flare)
                    *smoothstep(.06,.49,t);
                float plumeFlow=abs(eddy-.51-.10*sin(seed+5.*t));
                float smoke=1.-smoothstep(.008,.052+min(.045,fwidth(eddy)),plumeFlow);
                float litStream=smoke*smoothstep(.2,.65,t)*smoothstep(.055,.17,edge);
                if(wing>.5){
                    // Longitudinal coordinates give each streak one open end.
                    // An isoline of a 2D noise field would enclose bright islands.
                    float u=smoothstep(junction,.83,t);
                    float waver=.055*sin(t*16.-slip*1.8+seed);
                    float ridge=axis+.48*width+waver*u;
                    float tributary=branch+.36*forkWidth-.047*sin(11.*t-slip+seed);
                    float d=min(abs(x-ridge),abs(x-tributary)+.09*(1.-u));
                    float taperLight=smoothstep(.12,.44,t)*(1.-smoothstep(.82,1.,t));
                    litStream=(1.-smoothstep(.014,.054+widthAA,d))*taperLight
                        *smoothstep(.20,.65,swirl+.14*sin(12.*t-slip));
                    // Short oblique flame sheets peel off opposite sides of the
                    // shaft at staggered stations. Each stroke ends out in the flow.
                    float filaments=0., sheetLight=0.;
                    for(int j=0;j<4;j++){
                        float k=float(j), side=mod(k,2.)*2.-1.;
                        float start=.18+.104*k+.041*sin(seed+2.4*k);
                        float reach=.31+.15*(.5+.5*cos(k*1.8+seed));
                        float age=clamp((t-start)/reach,0.,1.);
                        float window=smoothstep(0.,.19,age)*(1.-smoothstep(.63,1.,age));
                        float tip=axis+side*(.075+(.47+.11*sin(seed+k))*age)
                            +age*(.11*sin(t*17.-slip*2.+k)+.24*(swirl-.5));
                        float dist=abs(x-tip);
                        float wisps=1.-smoothstep(.008,.038+widthAA,dist);
                        filaments=max(filaments,window*wisps);
                        sheetLight=max(sheetLight,window*(1.-smoothstep(.025,.20,dist)));
                    }
                    pigment+=vec3(.009,.19,.105)*sheetLight+vec3(.14,.64,.39)
                        *filaments*(.37+.63*heat);
                }else{
                    // A fold lights one side first; keep the opposite edge
                    // quiet so separate plumes stay legible against the sea.
                    float ridge=axis+width*(.40*tailTurn+.18*sin(10.*t-slip+seed));
                    float ray=abs(x-ridge);
                    litStream=(1.-smoothstep(.019,.084+widthAA,ray))*smoothstep(.18,.55,t);
                    pigment*=.79+.23*swirl+.12*x*tailTurn;
                    pigment+=vec3(.022,.19,.105)*litStream*(.55+.45*heat);
                    // Short jets shear off at different stations on the folded
                    // surface. Each has its own taper and an open end.
                    for(int j=0;j<3;j++){
                        float k=float(j),start=.21+.15*k+.035*cos(seed+k);
                        float age=clamp((t-start)/(.37+.05*sin(seed+k)),0.,1.);
                        float gate=smoothstep(0.,.22,age)*(1.-smoothstep(.67,1.,age));
                        float signSide=mod(k,2.)*2.-1.;
                        float jet=axis+signSide*(.06+.50*age)+age*(.19*sin(13.*t-slip+seed+k)+.27*(swirl-.5));
                        float dist=abs(x-jet);
                        float line=1.-smoothstep(.012,.046+widthAA,dist);
                        pigment+=gate*(vec3(.085,.53,.28)*line+vec3(.008,.09,.048)*(1.-smoothstep(.02,.17,dist)));
                    }
                }
                pigment+=vec3(.075,.50,.31)*litStream*(.28+.72*heat);
                pigment=mix(pigment,vec3(.006,.14,.125),.20*(1.-heat));
                float stem=1.-smoothstep(.015,.092+widthAA,abs(x-root));
                pigment=mix(vec3(.003,.047,.035)+vec3(.085,.35,.18)*stem,pigment,smoothstep(.04,.43,t));
                if(wing<.5){
                    float lip=(1.-smoothstep(.02,.15+aa,edge))*smoothstep(.15,.37,shredded);
                    pigment+=vec3(.11,.54,.26)*lip;
                    if(abs(splitTip.y)>.5){
                        float s=splitTip.x;
                        float wick=abs(x-.16*sin(6.*s+seed+splitTip.y)-.16*(swirl-.5));
                        float ember=1.-smoothstep(.055,.25+widthAA,wick);
                        vec3 tipColor=mix(vec3(.003,.097,.080),vec3(.040,.46,.22),heat);
                        tipColor+=vec3(.25,.78,.39)*ember*(.38+.62*heat)+vec3(.12,.48,.27)*lip;
                        pigment=mix(pigment,tipColor,smoothstep(.08,.38,s));
                    }
                    // Trail wisps cross the break in the edge at an oblique
                    // angle. Keep the hot part narrow enough to see the void.
                    float u=abs(splitTip.y)>.5?splitTip.x:t;
                    float fillet=u*7.1-1.7*abs(x)-.52*slip+.52*sin(u*9.+seed)+.51*grain;
                    float fleck=1.-smoothstep(.018,.115+min(.06,fwidth(fillet)),abs(fract(fillet)-.56));
                    pigment*=.77+.25*heat;
                    pigment+=vec3(.115,.62,.34)*fleck*smoothstep(.23,.49,t)*smoothstep(.18,.83,abs(x));
                }
                float pocket=(1.-smoothstep(.25,.48,eddy))*smoothstep(.25,.72,t);
                float bodyAlpha=clamp(.77+.16*heat-.25*smoothstep(.54,.94,t)-.26*pocket+.32*vein+.16*flare*margin,0.,1.);
                if(wing<.5){
                    float u=abs(splitTip.y)>.5?splitTip.x:t;
                    float flow=field(vec2(seed+x*2.4+swirl*1.7,u*6.8-1.68*slip));
                    float thinning=smoothstep(.35,.76,u)*smoothstep(.39,.75,flow);
                    bodyAlpha*=1.-.56*thinning;
                    pigment+=vec3(.022,.24,.12)*(1.-smoothstep(.03,.12,abs(flow-.48)))
                        *smoothstep(.28,.66,u)*smoothstep(.04,.24,edge);
                    pigment+=vec3(.075,.42,.24)*ignition*(.45+.55*heat);
                }
                float response=treeBlessing*smoothstep(.12,.95,t);
                pigment*=1.16+.45*response;
                pigment+=vec3(.78,.42,.045)*response*(.21+.82*heat);
                #ifdef PLUME_CORE_PASS
                    if(coverage<.91 || bodyAlpha<.78 || edge<.082)discard;
                    diffuseColor=vec4(pigment,1.);
                #else
                    diffuseColor=vec4(pigment,coverage*bodyAlpha);
                #endif`);
    };
    return material;
}

// The sea mist reconstructs distance from scene depth. Give the dense flame
// its own depth while the softer boundary still blends with the water and sky.
export function spiritCoreMaterial(surface){
    const core=surface.clone();
    core.name='巡崖金翎 · 焰心深度';
    core.onBeforeCompile=surface.onBeforeCompile;
    core.defines={...surface.defines,PLUME_CORE_PASS:1};
    core.transparent=false;
    core.depthWrite=true;
    return core;
}
export function addSpiritCore(surface,material){
    const core=new T.Mesh(surface.geometry,material);
    core.morphTargetInfluences=surface.morphTargetInfluences;
    surface.add(core);
}

// Only the plate facets facing the outer primaries catch their local cyan light.
export function firelitArmor(bronze,clock){
    const armor=bronze.clone();
    const baseShader=bronze.onBeforeCompile,baseKey=bronze.customProgramCacheKey();
    armor.onBeforeCompile=(shader,renderer)=>{
        baseShader.call(armor,shader,renderer);
        shader.uniforms.featherClock=clock;
        shader.vertexShader=shader.vertexShader.replace('#include <common>',
            '#include <common>\nattribute vec4 plateCoord;varying vec4 plateUV;varying float wingBounce;')
            .replace('#include <begin_vertex>',`#include <begin_vertex>
                plateUV=plateCoord;
                vec3 fromFire=normalize(vec3(sign(position.x)*.48,-.33,-.81));
                wingBounce=smoothstep(.85,2.7,abs(position.x))*(.09+.91*max(0.,dot(normal,fromFire)));`);
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>',
            '#include <common>\nvarying vec4 plateUV;varying float wingBounce;uniform float featherClock;')
            .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
                float along=plateUV.x, across=plateUV.y, seed=plateUV.w;
                float pits=rNoise(raptorPos*18.+seed*11.)*.66+rNoise(raptorPos*49.)*.34;
                float wide=rNoise(raptorPos*3.3+seed*21.);
                float bevel=smoothstep(.72,.98,abs(across));
                float chipped=smoothstep(.41,.62,pits+.17*wide);
                float lines=3.4*along-abs(across)*(.87+.36*along)+.15*wide+seed;
                float grooves=(1.-smoothstep(.025,.073+fwidth(lines),abs(fract(lines)-.50)))
                    *(1.-smoothstep(.14,.38,fwidth(lines)))*smoothstep(.12,.34,abs(across));
                float spine=1.-smoothstep(.025,.13+fwidth(across),abs(across-.055));
                float gold=clamp(bevel*(.21+.49*chipped)+spine*.26+.19*grooves*chipped,0.,1.);
                diffuseColor.rgb*=.67+.41*wide;
                diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.53,.32,.135),.42*gold);
                // Reflected warm sky still reads on facets turned away from the sun.
                totalEmissiveRadiance+=vec3(.135,.090,.046)*(gold+.22*pits);
                float breath=.87+.13*sin(featherClock*3.-abs(raptorPos.x)*1.8);
                totalEmissiveRadiance+=vec3(.004,.11,.071)*wingBounce*breath;`);
    };
    armor.customProgramCacheKey=()=>baseKey+'-firelit';
    return armor;
}

// A fork samples its parent's centerline, derivative and clock at each row.
// Its off-axis section therefore follows the original curl even edge-on.
function addTailForks(main){
    const a=main.attributes,xyz=[],offsets=[],derivatives=[],coords=[],ids=[],forks=[],colors=[],index=[];
    const center=new T.Vector3(),tangent=new T.Vector3(),lateral=new T.Vector3(),normal=new T.Vector3();
    const offset=new T.Vector3(),sample=new T.Vector3();
    const profiles=[
        {start:.44,end:.92,side:1,reach:1.43,lift:.65,width:.43},
        {start:.55,end:.80,side:-1,reach:1.18,lift:-.64,width:.34},
        {start:.33,end:.60,side:-1,reach:.79,lift:.43,width:.26}
    ];
    for(let strand=0;strand<3;strand++){
        const base=strand*33*9,seed=a.featherSeed.getX(base);
        for(const [j,p] of profiles.entries()){
            const first=xyz.length/3;
            const handed=p.side*(strand===0?-1:1);
            const start=p.start+.029*Math.sin(seed+j*2.1),end=p.end+.036*Math.cos(seed+1.7*j);
            for(let row=0;row<=24;row++){
                const s=row/24,t=T.MathUtils.lerp(start,end,s),r=t*32;
                const lo=base+Math.floor(r)*9,hi=lo+9,blend=r-Math.floor(r);
                center.fromBufferAttribute(a.position,lo+4).lerp(sample.fromBufferAttribute(a.position,hi+4),blend);
                tangent.fromBufferAttribute(a.flameLift,lo+4).lerp(sample.fromBufferAttribute(a.flameLift,hi+4),blend);
                lateral.fromBufferAttribute(a.flameAcross,lo+8).lerp(sample.fromBufferAttribute(a.flameAcross,hi+8),blend);
                normal.crossVectors(tangent,lateral).normalize();lateral.crossVectors(normal,tangent).normalize();
                const open=T.MathUtils.smoothstep(s,0,.87);
                const hook=T.MathUtils.smoothstep(s,.57,1);
                const excursion=handed*(p.reach*open+.20*Math.sin(5.4*s)*s);
                const height=p.lift*(open+.68*hook)+.19*s*Math.sin(6.*s+seed);
                const width=p.width*(.33+.95*Math.sin(Math.PI*s**1.12))*(1.-s**3.4);
                for(let col=0;col<5;col++){
                    const x=(col-2)/2;
                    offset.copy(lateral).multiplyScalar(excursion+x*width)
                        .addScaledVector(normal,height+width*(.22*(1.-x*x)+.45*x*hook));
                    sample.copy(center).add(offset).toArray(xyz,xyz.length);
                    offset.toArray(offsets,offsets.length);tangent.toArray(derivatives,derivatives.length);
                    coords.push(t,x);ids.push(seed,-(strand+1));forks.push(s,handed*(j+1));colors.push(1,1,1);
                    if(row&&col){const k=first+row*5+col;index.push(k-6,k-1,k,k-6,k,k-5);}
                }
            }
        }
    }
    const tips=new T.BufferGeometry();
    for(const [name,values,size] of [
        ['position',xyz,3],['color',colors,3],['flameAcross',offsets,3],['flameLift',derivatives,3],
        ['featherCoord',coords,2],['featherSeed',ids,2],['forkCoord',forks,2]
    ])tips.setAttribute(name,new T.Float32BufferAttribute(values,size));
    tips.setIndex(index);tips.computeVertexNormals();
    return mergeGeometries([main,tips]);
}

// The shader cuts tongues out of this envelope. Extra space beyond the rigid
// feather tip lets them unfurl without exposing straight mesh boundaries.
export function shapeSpiritFeathers(geometry, tail=false, wingSign=1) {
    const pos=geometry.attributes.position,uv=geometry.attributes.featherCoord;
    const seeds=new Float32Array(pos.count*2);
    const across=new Float32Array(pos.count*3),lift=new Float32Array(pos.count*3);
    const ringWidth=9, featherSize=33*ringWidth;
    const spine=new T.Vector3(), tip=new T.Vector3(),axis=new T.Vector3(),point=new T.Vector3();
    const side=new T.Vector3(),up=new T.Vector3(),other=new T.Vector3();
    for(let base=0;base<pos.count;base+=featherSize){
        const feather=base/featherSize;
        const fanPosition=tail?(feather-1):(feather-4)/4;
        const tier=feather%2===0?-1:1;
        spine.fromBufferAttribute(pos,base+4);
        axis.subVectors(tip.fromBufferAttribute(pos,base+featherSize-5),spine);
        // Mid-vane cross section stays well defined even where tip vertices coincide.
        side.fromBufferAttribute(pos,base+16*ringWidth+8).sub(other.fromBufferAttribute(pos,base+16*ringWidth)).normalize();
        // The mirrored wing reverses the handedness of the local feather frame.
        up.crossVectors(side,axis).normalize().multiplyScalar(wingSign);
        for(let row=0;row<33;row++){
            const start=base+row*ringWidth;
            spine.fromBufferAttribute(pos,start+4);
            const t=uv.getX(start), sweep=t*t;
            const shoulder=tail?0:T.MathUtils.smoothstep(t,.06,.32)*(1-T.MathUtils.smoothstep(t,.46,.74));
            const rootWidth=1-shoulder*(.36+.12*Math.sin(feather*1.63));
            for(let i=start;i<start+ringWidth;i++){
                const x=uv.getY(i);
                const flare=T.MathUtils.smoothstep(t,.22,.71)*(1-.65*T.MathUtils.smoothstep(t,.87,1));
                const roll=.36*Math.sin(t*5.8+.65*feather);
                const spread=T.MathUtils.smoothstep(t,.21,.96);
                point.fromBufferAttribute(pos,i).sub(spine)
                    .multiplyScalar(rootWidth*(1+(tail?2.1:1.5)*Math.sin(Math.PI*t*.88)))
                    .add(spine).addScaledVector(axis,sweep*((tail?.45:.16)+tier*(tail?.055:.09)))
                    .addScaledVector(side,rootWidth*flare*x*(tail?.73:.76))
                    .addScaledVector(up,flare*(roll*x+.29*(1.-x*x))+spread*(tier*.36+.14*fanPosition)
                        +shoulder*(tier*.19-.08));
                // Open the fan from its fixed roots in the local wing or tail plane.
                if(tail){
                    const diverge=T.MathUtils.smoothstep(t,.05,.78);
                    point.x+=fanPosition*(1.36*diverge+1.72*sweep)+.58*Math.sin(5.1*t+feather)*spread;
                    point.z-=(feather===1?4.12:feather===0?1.38:2.24)*sweep;
                    const arc=feather===0?1.68:feather===1?-2.20:-.52;
                    point.y+=arc*Math.sin(Math.PI*t*.77)*diverge+(feather===1?-.67:.42*fanPosition)*sweep;
                    const hook=T.MathUtils.smoothstep(t,.63,.98);
                    point.y+=hook*(feather===0?1.25:feather===1?.73:-.48);
                    point.x+=hook*(feather===1?-.88:.36*fanPosition);
                    point.addScaledVector(side,x*.38*flare);
                }else{
                    const middle=1.-Math.abs(fanPosition);
                    point.addScaledVector(side,-middle*x*flare*.24);
                    point.addScaledVector(up,tier*.16*middle*spread);
                    point.z+=fanPosition*(2.48*spread+.78*shoulder)-1.16*spread;
                }
                pos.setXYZ(i,point.x,point.y,point.z);
                seeds[2*i]=feather*4.17+(tail?23:0)+(wingSign<0?.72+.21*Math.sin(feather):0);
                seeds[2*i+1]=tail?-(feather+1):(wingSign<0?1:2);
                side.toArray(across,i*3);up.toArray(lift,i*3);
            }
        }
        if(tail){
            // Both sides of the vane share one animated centerline. Measure
            // the actual authored section rather than inferring it from UV.
            for(let row=0;row<33;row++){
                const first=base+row*ringWidth;
                spine.fromBufferAttribute(pos,first+4);
                const lo=Math.max(0,row-1),hi=Math.min(32,row+1);
                axis.fromBufferAttribute(pos,base+hi*ringWidth+4)
                    .sub(other.fromBufferAttribute(pos,base+lo*ringWidth+4)).multiplyScalar(32/(hi-lo));
                for(let i=first;i<first+ringWidth;i++){
                    point.fromBufferAttribute(pos,i).sub(spine).toArray(across,i*3);
                    axis.toArray(lift,i*3);
                }
            }
        }
    }
    geometry.setAttribute('featherSeed',new T.BufferAttribute(seeds,2));
    geometry.setAttribute('flameAcross',new T.BufferAttribute(across,3));
    geometry.setAttribute('flameLift',new T.BufferAttribute(lift,3));
    geometry.setAttribute('forkCoord',new T.BufferAttribute(new Float32Array(pos.count*2),2));
    pos.needsUpdate=true;
    geometry.computeVertexNormals();
    if(tail)geometry.copy(addTailForks(geometry));
    geometry.computeBoundingSphere();
    if(tail){
        let widest=0;
        const sections=geometry.attributes.flameAcross.array;
        for(let i=0;i<sections.length;i+=3)widest=Math.max(widest,Math.hypot(sections[i],sections[i+1],sections[i+2]));
        // Include the wake displacement and the full chord of a twisting vane.
        geometry.boundingSphere.radius+=4.5+2*widest;
    }
}

// 纯 Web Audio 程序化自然声景：零外部音频文件，按相机位置与海拔实时混音海潮、松风、双涧飞瀑与清幽玉磬泛音。
export function createSoundscape(){
    let ctx=null,master=null,seaGain=null,windGain=null,fallsGain=null,rainGain=null,seaFilter=null,windFilter=null;
    let enabled=false,built=false,rainAmount=0,flightSpeed=0;
    const pentatonic=[293.66,329.63,392.0,440.0,523.25,587.33,659.25];

    function makePinkNoise(ac,seconds=4){
        const len=ac.sampleRate*seconds,buf=ac.createBuffer(2,len,ac.sampleRate);
        for(let ch=0;ch<2;ch++){
            const data=buf.getChannelData(ch);
            let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0;
            for(let i=0;i<len;i++){
                const white=Math.random()*2-1;
                b0=.99886*b0+white*.0555179;
                b1=.99332*b1+white*.0750759;
                b2=.96900*b2+white*.1538520;
                b3=.86650*b3+white*.3104856;
                b4=.55000*b4+white*.5329522;
                b5=-.7616*b5-white*.0168980;
                data[i]=(b0+b1+b2+b3+b4+b5+b6+white*.5362)*.052;
                b6=white*.115926;
            }
        }
        return buf;
    }

    function init(){
        if(built)return;
        const AC=window.AudioContext||window.webkitAudioContext;
        if(!AC)return;
        ctx=new AC();
        master=ctx.createGain();
        master.gain.value=0;
        master.connect(ctx.destination);

        const noiseBuf=makePinkNoise(ctx,5);

        // 1. 东海潮声：低频粉噪声 + 慢周期浪涌包络
        const seaSrc=ctx.createBufferSource();
        seaSrc.buffer=noiseBuf;seaSrc.loop=true;
        seaFilter=ctx.createBiquadFilter();
        seaFilter.type='lowpass';seaFilter.frequency.value=320;seaFilter.Q.value=.7;
        seaGain=ctx.createGain();seaGain.gain.value=.55;
        seaSrc.connect(seaFilter).connect(seaGain).connect(master);
        seaSrc.start();

        // 2. 山谷松风：高海拔呼吸带通噪声
        const windSrc=ctx.createBufferSource();
        windSrc.buffer=noiseBuf;windSrc.loop=true;
        windFilter=ctx.createBiquadFilter();
        windFilter.type='bandpass';windFilter.frequency.value=520;windFilter.Q.value=2.4;
        windGain=ctx.createGain();windGain.gain.value=.14;
        windSrc.connect(windFilter).connect(windGain).connect(master);
        windSrc.start();

        // 3. 东峰双涧飞瀑：清冽中高频水声，靠近东峰瀑布自动增强
        const fallsSrc=ctx.createBufferSource();
        fallsSrc.buffer=noiseBuf;fallsSrc.loop=true;
        const fallsFilter=ctx.createBiquadFilter();
        fallsFilter.type='bandpass';fallsFilter.frequency.value=1350;fallsFilter.Q.value=.9;
        fallsGain=ctx.createGain();fallsGain.gain.value=.04;
        fallsSrc.connect(fallsFilter).connect(fallsGain).connect(master);
        fallsSrc.start();

        // 4. 烟雨敲瓦与细雨沙沙声轨（开启「细雨」天气时自动混入）
        const rainSrc=ctx.createBufferSource();
        rainSrc.buffer=noiseBuf;rainSrc.loop=true;
        const rainFilter=ctx.createBiquadFilter();
        rainFilter.type='bandpass';rainFilter.frequency.value=2600;rainFilter.Q.value=.65;
        rainGain=ctx.createGain();rainGain.gain.value=0;
        rainSrc.connect(rainFilter).connect(rainGain).connect(master);
        rainSrc.start();

        built=true;
    }

    function chime(index=0){
        if(!enabled||!ctx||ctx.state!=='running')return;
        const now=ctx.currentTime;
        const freq=pentatonic[((index%pentatonic.length)+pentatonic.length)%pentatonic.length];
        const osc=ctx.createOscillator(),over=ctx.createOscillator(),g=ctx.createGain();
        osc.type='sine';osc.frequency.setValueAtTime(freq,now);
        over.type='triangle';over.frequency.setValueAtTime(freq*2.002,now);
        const og=ctx.createGain();og.gain.value=.16;
        g.gain.setValueAtTime(.0001,now);
        g.gain.exponentialRampToValueAtTime(.065,now+.03);
        g.gain.exponentialRampToValueAtTime(.0001,now+2.6);
        osc.connect(g);over.connect(og).connect(g);
        g.connect(master);
        osc.start(now);over.start(now);
        osc.stop(now+2.7);over.stop(now+2.7);
    }

    // 沧溟古钟（问道殿点击共鸣）：青铜非谐泛音叠加与悠长余韵
    function playBell(){
        if(!enabled||!ctx||ctx.state!=='running')return;
        const now=ctx.currentTime;
        const partials=[[110,.095,4.8],[221.6,.055,3.6],[318.4,.032,2.8],[443.2,.018,2.0]];
        for(const [f,amp,dur] of partials){
            const o=ctx.createOscillator(),g=ctx.createGain();
            o.type='sine';o.frequency.setValueAtTime(f,now);
            g.gain.setValueAtTime(.0001,now);
            g.gain.exponentialRampToValueAtTime(amp,now+.025);
            g.gain.exponentialRampToValueAtTime(.0001,now+dur);
            o.connect(g).connect(master);
            o.start(now);o.stop(now+dur+.05);
        }
    }

    // 万剑清鸣（洗剑台点击共鸣与御剑出鞘）：清越五度/八度金属泛音滑鸣
    function playSwordHum(){
        if(!enabled||!ctx||ctx.state!=='running')return;
        const now=ctx.currentTime;
        for(const [f0,f1,amp,dur] of [[587.3,602,.042,2.4],[880,896,.032,2.1],[1174.7,1192,.022,1.8],[1762,1780,.012,1.3]]){
            const o=ctx.createOscillator(),g=ctx.createGain();
            o.type='triangle';
            o.frequency.setValueAtTime(f0,now);
            o.frequency.exponentialRampToValueAtTime(f1,now+.35);
            o.frequency.exponentialRampToValueAtTime(f0,now+dur);
            g.gain.setValueAtTime(.0001,now);
            g.gain.exponentialRampToValueAtTime(amp,now+.06);
            g.gain.exponentialRampToValueAtTime(.0001,now+dur);
            o.connect(g).connect(master);
            o.start(now);o.stop(now+dur+.05);
        }
    }

    // 沧溟鲲鸣（护山灵鲲点击共鸣）：深海低频共振长吟
    function playKunSong(){
        if(!enabled||!ctx||ctx.state!=='running')return;
        const now=ctx.currentTime;
        const o=ctx.createOscillator(),o2=ctx.createOscillator(),flt=ctx.createBiquadFilter(),g=ctx.createGain();
        o.type='sawtooth';o2.type='sine';
        o.frequency.setValueAtTime(142,now);
        o.frequency.exponentialRampToValueAtTime(88,now+1.4);
        o.frequency.exponentialRampToValueAtTime(118,now+3.2);
        o2.frequency.setValueAtTime(71,now);
        o2.frequency.exponentialRampToValueAtTime(52,now+3.2);
        flt.type='lowpass';flt.frequency.setValueAtTime(340,now);flt.Q.value=3.2;
        g.gain.setValueAtTime(.0001,now);
        g.gain.exponentialRampToValueAtTime(.09,now+.45);
        g.gain.exponentialRampToValueAtTime(.0001,now+3.6);
        o.connect(flt);o2.connect(flt);flt.connect(g).connect(master);
        o.start(now);o2.start(now);o.stop(now+3.7);o2.stop(now+3.7);
    }

    // 太虚天象结婴共鸣（深沉天穹低音 + 五行五声天籁泛音和弦）
    function playCelestialChord(){
        if(!enabled||!ctx||ctx.state!=='running')return;
        const now=ctx.currentTime;
        const notes=[[73.42,.085,4.6],[146.83,.058,4.2],[220.0,.042,3.8],[293.66,.034,3.5],[440.0,.028,3.2],[659.25,.020,2.8],[880.0,.014,2.4]];
        for(const [f,amp,dur] of notes){
            const o=ctx.createOscillator(),g=ctx.createGain();
            o.type=f<160?'sine':'triangle';
            o.frequency.setValueAtTime(f*.985,now);
            o.frequency.exponentialRampToValueAtTime(f,now+.45);
            g.gain.setValueAtTime(.0001,now);
            g.gain.exponentialRampToValueAtTime(amp,now+.22);
            g.gain.exponentialRampToValueAtTime(.0001,now+dur);
            o.connect(g).connect(master);
            o.start(now);o.stop(now+dur+.08);
        }
    }

    let lastWing=-1,lastCry=-1,wingNoise;
    function updateGuardian(seconds,position,camera){
        if(!enabled||!ctx||ctx.state!=='running')return;
        const phase=seconds%46;
        const beat=Math.floor((seconds*4.35-Math.PI+.35)/(2*Math.PI));
        const cry=phase>18.8?2:(phase>3.6?1:0);
        const d=camera.position.distanceTo(position);
        const near=1/(1+.00092*d*d);
        const now=ctx.currentTime;
        if(near>.026 && beat!==lastWing){
            const stroke=.13+.80*(.5+.5*Math.cos(seconds*.76))**2;
            const src=ctx.createBufferSource(), bp=ctx.createBiquadFilter(), gain=ctx.createGain();
            const pan=ctx.createStereoPanner(), cam=camera.matrixWorld.elements;
            pan.pan.value=Math.max(-.8,Math.min(.8,((position.x-cam[12])*cam[0]+(position.z-cam[14])*cam[2])/Math.max(2,d)));
            src.buffer=wingNoise??=makePinkNoise(ctx,1);
            bp.type='bandpass';bp.Q.value=.66;
            bp.frequency.setValueAtTime(690,now);
            bp.frequency.exponentialRampToValueAtTime(102,now+.48);
            gain.gain.setValueAtTime(.0001,now);
            gain.gain.linearRampToValueAtTime(near*(.48+stroke),now+.105);
            gain.gain.exponentialRampToValueAtTime(.0001,now+.62);
            src.connect(bp).connect(gain).connect(pan).connect(master);
            src.start(now,.14);src.stop(now+.68);
        }
        if(cry!==lastCry&&cry>0&&near>.08&&(cry===1?phase<4.1:phase<19.3)){
            for(const [multiple,volume] of [[1,.049],[2,.014],[3,.004]]){
                const o=ctx.createOscillator(),g=ctx.createGain();
                for(const [t,f] of [[0,810],[.12,1480],[.24,1390],[.40,1435],[.67,1040],[.94,740]]){
                    o.frequency.exponentialRampToValueAtTime(multiple*f,now+t);
                }
                g.gain.setValueAtTime(.0001,now);
                g.gain.exponentialRampToValueAtTime(volume*Math.sqrt(near),now+.14);
                g.gain.exponentialRampToValueAtTime(.0001,now+.99);
                o.connect(g).connect(master);o.start();o.stop(now+1.02);
            }
        }
        lastWing=beat;lastCry=cry;
    }

    function toggle(){
        if(!built)init();
        if(!ctx)return false;
        enabled=!enabled;
        if(enabled&&ctx.state==='suspended')ctx.resume();
        const now=ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(master.gain.value,now);
        master.gain.linearRampToValueAtTime(enabled?.62:0,now+.65);
        if(enabled)chime(0);
        return enabled;
    }

    function setPaused(paused){
        if(!ctx||!enabled)return;
        if(paused&&ctx.state==='running')ctx.suspend();
        else if(!paused&&ctx.state==='suspended')ctx.resume();
    }

    function update(t,camPos){
        if(!enabled||!ctx||ctx.state!=='running')return;
        const now=ctx.currentTime;
        const alt=Math.max(0,Math.min(1,camPos.y/70));
        // 潮浪双波节律
        const surge=.5+.32*Math.sin(t*.46)+.18*Math.sin(t*.79+1.3);
        const seaProx=1-.52*alt;
        seaFilter.frequency.setTargetAtTime(210+260*surge*seaProx,now,.15);
        seaGain.gain.setTargetAtTime((.28+.44*surge)*seaProx,now,.15);

        // 山风随海拔升高与御剑疾驰而增强
        const gust=.5+.5*Math.sin(t*.27+.8);
        windFilter.frequency.setTargetAtTime(380+360*gust+180*alt+620*flightSpeed,now,.15);
        windGain.gain.setTargetAtTime(.06+.22*alt*(.6+.4*gust)+.28*flightSpeed,now,.15);

        // 东峰双涧飞瀑空间距离衰减（坐标约 37, 16, -15）
        const dFalls=Math.hypot(camPos.x-37,camPos.y-16,camPos.z+15);
        const fallsProx=Math.max(0,1-dFalls/88);
        fallsGain.gain.setTargetAtTime(.015+.36*fallsProx*fallsProx,now,.15);
        if(rainGain)rainGain.gain.setTargetAtTime(.28*rainAmount,now,.22);
    }

    function setRain(v){rainAmount=Math.max(0,Math.min(1,v));}
    function setFlightSpeed(v){flightSpeed=Math.max(0,Math.min(1,v));}

    return {toggle,update,updateGuardian,chime,playBell,playSwordHum,playKunSong,playCelestialChord,setPaused,setRain,setFlightSpeed,isEnabled:()=>enabled};
}

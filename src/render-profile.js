// 查询结果延迟读取，避免仪表本身迫使 CPU 等待 GPU。
export function renderProfile(renderer){
    if(!new URLSearchParams(location.search).has('profile'))return null;
    const gl=renderer.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const values={},pending=[];
    let active=null;
    function record(name,key,value){
        const stream=(values[name]??={cpu:[],gpu:[]})[key];
        stream.push(value);
        if(stream.length>80)stream.shift();
    }
    return {
        begin(name){
            if(active)return;
            const q=ext&&pending.length<24?gl.createQuery():null;
            if(q)gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
            active={name,q,start:performance.now()};
        },
        end(name){
            if(active?.name!==name)return;
            record(name,'cpu',performance.now()-active.start);
            if(active.q){gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push(active);}
            active=null;
        },
        result(){
            const disjoint=ext&&gl.getParameter(ext.GPU_DISJOINT_EXT);
            for(let i=pending.length-1;i>=0;i--){
                const {q,name}=pending[i];
                if(!disjoint&&!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))continue;
                if(!disjoint)record(name,'gpu',gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);
                gl.deleteQuery(q);pending.splice(i,1);
            }
            const median=a=>a.length?+a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)].toFixed(2):null;
            return Object.fromEntries(Object.entries(values).map(([name,v])=>[name,{cpu:median(v.cpu),gpu:median(v.gpu),samples:v.cpu.length}]));
        }
    };
}

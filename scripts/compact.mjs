import { strict as assert } from 'node:assert';
import { gzipSync, brotliCompressSync, gunzipSync, brotliDecompressSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

// 原始坐标仍在 src，生产构建只保存相邻采样差值，解码在创建网格前完成。
function encode(values, stride) {
    const prev=Array(stride).fill(0), bytes=[];
    for(let i=0;i<values.length;i++){
        const d=values[i]-prev[i%stride];
        assert.equal(d,d|0);
        prev[i%stride]=values[i];
        let u=((d<<1)^(d>>31))>>>0;
        while(u>=128){bytes.push(128|(u&127));u>>>=7;}
        bytes.push(u);
    }
    return Buffer.from(bytes).toString('base64');
}
function unpack(text,stride){
    const s=atob(text), out=[], last=Array(stride).fill(0);
    let n=0,shift=0;
    for(let i=0;i<s.length;i++){
        const byte=s.charCodeAt(i);
        n|=(byte&127)<<shift;
        if(byte&128){ shift+=7; continue; }
        const j=out.length%stride;
        out.push(last[j]+=(n>>>1)^-(n&1));
        n=shift=0;
    }
    return out;
}
function sections(text){
    const values=unpack(text,9);
    // 逆向还原各列的二阶差分。
    for(let i=9;i<values.length;i++)values[i]+=values[i-9];
    let pos=0;
    return count=>Array.from({length:count},()=>Array.from({length:9},()=>{
        const n=values[pos++];
        return n===999999?-0:n/10000;
    }));
}
function bird(name, source){
    const numbers=[];
    const describe=part=>{
        if(typeof part==='string')return JSON.stringify(part);
        if(typeof part[0]?.[0]!=='number')return '['+part.map(describe).join(',')+']';
        for(const row of part){
            assert.equal(row.length,9);
            for(const v of row) numbers.push(Object.is(v,-0)?999999:Math.round(v*10000));
        }
        return 'read('+part.length+')';
    };
    const layout=describe(source), text=encode(numbers.map((v,i)=>i<9?v:v-numbers[i-9]),9);
    return 'export const '+name+'=(read=>'+layout+')(sections('+JSON.stringify(text)+'));';
}
function disciple(name,shape){
    function pack(data,type,stride){
        const text=encode(data,stride);
        return 'new '+type+'(unpack('+JSON.stringify(text)+','+stride+'))';
    }
    return 'export const '+name+'={points:'+pack(shape.points,'Int16Array',3)+',faces:'+pack(shape.faces,'Uint16Array',1)+'};';
}
async function packModel(code,id,isBird){
    const hash=createHash('sha256').update(code).digest('hex');
    const input=await import(pathToFileURL(id).href+'?hash='+hash);
    const output=[unpack.toString(),isBird?sections.toString():'',...Object.entries(input).map(
        ([name,data])=>(isBird?bird:disciple)(name,data)
    )].join('\n');
    // 在构建期重新执行输出模块，连同负零、索引类型、顺序逐项校验。
    const decoded=await import('data:text/javascript;base64,'+Buffer.from(output).toString('base64'));
    assert.deepStrictEqual({...decoded},{...input},'压缩还原失败 '+id);
    return output;
}
export default function compact(){
    return {
        name:'chaosheng-lossless',apply:'build',enforce:'pre',
        async transform(code,id){
            if(id.endsWith('/src/raptor-flight-sections.js'))return packModel(code,id,true);
            if(id.endsWith('/src/disciple-anatomy.js'))return packModel(code,id,false);
        },
        generateBundle:{order:'post',handler(_,bundle){
            for(const [name,entry] of Object.entries(bundle)){
                if(!/\.(js|html|css)$/.test(name))continue;
                const bytes=Buffer.from(entry.type==='chunk'?entry.code:entry.source);
                const br=brotliCompressSync(bytes), gz=gzipSync(bytes,{level:9});
                assert.ok(brotliDecompressSync(br).equals(bytes)&&gunzipSync(gz).equals(bytes));
                this.emitFile({type:'asset',fileName:name+'.br',source:br});
                this.emitFile({type:'asset',fileName:name+'.gz',source:gz});
            }
        }}
    };
}

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const distDir=path.join(root,'dist');
const outHtmlPath=path.join(root,'offline','chaosheng.html');

const distHtml=fs.readFileSync(path.join(distDir,'index.html'),'utf8');
const cssMatch=distHtml.match(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/);
const jsMatch=distHtml.match(/<script[^>]+type="module"[^>]+src="([^"]+)"[^>]*><\/script>/);
if(!cssMatch||!jsMatch){
    throw new Error('未能从 dist/index.html 定位构建后的 CSS 或 JS 资产');
}

const cssFile=path.join(distDir,cssMatch[1].replace(/^\.\//,''));
const jsFile=path.join(distDir,jsMatch[1].replace(/^\.\//,''));
const cssText=fs.readFileSync(cssFile,'utf8').trim();
const jsBuf=fs.readFileSync(jsFile);

// 长 Base64 段（含模型、SMAA 查表）按原字节打包，运行时还原原始模块。
// 用长度分段，避免占位符碰撞。任何不能原样往返的文本都不做转换。
function separate(js) {
    const blocks=[], offsets=[];
    const source=js.toString('utf8').replace(/[A-Za-z0-9+/=]{4096,}/g,text=>{
        const bytes=Buffer.from(text,'base64');
        if(bytes.toString('base64')!==text)return text;
        offsets.push(bytes.length);
        blocks.push(bytes);
        return '\0';
    });
    const body=Buffer.from(source);
    return {bytes:Buffer.concat([body,...blocks]),sizes:[body.length,...offsets]};
}
function restore(bytes,sizes){
    let start=sizes[0];
    const code=new TextDecoder().decode(bytes.subarray(0,start)).split('\0');
    if(code.length!==sizes.length)throw Error('脚本分段错误');
    for(let i=1;i<sizes.length;i++){
        const end=start+sizes[i];
        let raw='';
        for(let j=start;j<end;j+=8192){
            raw+=String.fromCharCode(...bytes.subarray(j,Math.min(end,j+8192)));
        }
        code[i]=btoa(raw)+code[i];
        start=end;
    }
    if(start!==bytes.length)throw Error('数据不完整');
    return code.join('');
}

// 用两个可打印 ASCII 字符存 13 位。排除尖括号起始符，避免提前闭合 script。
function printable(bytes){
    const table=Array.from({length:91},(_,i)=>String.fromCharCode(i+33+(i>=27?1:0)));
    let acc=0,bits=0,out='';
    function pair(v){return table[v%91]+table[Math.floor(v/91)];}
    for(const b of bytes){
        acc|=b<<bits;
        bits+=8;
        if(bits>=13){out+=pair(acc&8191);acc>>>=13;bits-=13;}
    }
    return bits?out+pair(acc):out;
}
function decode(text,length){
    function digit(c){return c-33-(c>60?1:0);}
    const out=new Uint8Array(length);
    let acc=0,bits=0,n=0;
    for(let i=0;i<text.length;i+=2){
        acc|=(digit(text.charCodeAt(i))+91*digit(text.charCodeAt(i+1)))<<bits;
        bits+=13;
        while(bits>=8&&n<length){out[n++]=acc&255;acc>>>=8;bits-=8;}
    }
    if(n!==length)throw Error('数据不完整');
    return out;
}
const {bytes,sizes}=separate(jsBuf);
const gzBuf=zlib.gzipSync(bytes,{level:9});
const payload=printable(gzBuf);
const check=restore(zlib.gunzipSync(decode(payload,gzBuf.length)),sizes);
if(!Buffer.from(check).equals(jsBuf))throw Error('离线脚本还原失败');

const licenseComment=`<!--
The MIT License

Copyright © 2010-2024 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

弟子头部与手部的基础网格来自 MakeHuman hm08（CC0）：https://github.com/makehumancommunity/makehuman/blob/master/makehuman/data/3dobjs/base.obj
-->`;

const bootstrap=`<script type="application/octet-stream" id="scene-code">${payload}</script><script type="module">
${decode.toString()}
${restore.toString()}
try {
    const container=document.getElementById('scene-code');
    const compressed=decode(container.textContent,${gzBuf.length});
    container.remove();
    const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
    const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
    const js=restore(bytes,${JSON.stringify(sizes)});
    const scriptUrl=URL.createObjectURL(new Blob([js],{type:'text/javascript'}));
    try { await import(scriptUrl); }
    finally { URL.revokeObjectURL(scriptUrl); }
} catch(error) {
    console.error(error);
    const el=document.getElementById('loading');
    if(el)el.textContent='场景加载失败：'+error.message;
}
</script>`;

const finalHtml=distHtml
    .replace(cssMatch[0],()=>`<style>${cssText}</style>${licenseComment}`)
    .replace(jsMatch[0],()=>bootstrap);
fs.mkdirSync(path.dirname(outHtmlPath),{recursive:true});
fs.writeFileSync(outHtmlPath,finalHtml,'utf8');
console.log('离线 HTML 字节数',Buffer.byteLength(finalHtml));

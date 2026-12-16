import {spawn,execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const port=Number(process.env.MOAGEUL_PORT||7810);
const url=`http://127.0.0.1:${port}`;
function openBrowser(){execFile('open',[url],error=>{if(error)console.log(`브라우저에서 ${url} 을 여세요.`);});}
let existing=false;
try {const response=await fetch(url,{signal:AbortSignal.timeout(1000)});existing=response.ok&&(await response.text()).includes('id="moa-bar"');}catch{}
if(existing){openBrowser();console.log(`실행 중인 모아글을 열었습니다: ${url}`);}else{
 const child=spawn(process.execPath,[fileURLToPath(new URL('./serve.mjs',import.meta.url))],{stdio:['inherit','pipe','inherit']});
 let opened=false;
 child.stdout.on('data',data=>{process.stdout.write(data);if(!opened&&String(data).includes('모아글:')){opened=true;openBrowser();}});
 process.on('SIGINT',()=>child.kill('SIGINT'));
 process.on('SIGTERM',()=>child.kill('SIGTERM'));
 child.on('exit',code=>{process.exitCode=code||0;});
}

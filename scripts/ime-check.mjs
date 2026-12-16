// Diagnostic server only. The production build remains unchanged.
import {createServer} from '../rhwp-studio/node_modules/vite/dist/node/index.js';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../rhwp-studio/',import.meta.url));
const recorder=await readFile(new URL('../tests/manual-ime-recorder.js',import.meta.url),'utf8');
const server=await createServer({root,configFile:root+'vite.config.ts',server:{port:7815,host:'127.0.0.1',strictPort:true},plugins:[{
 name:'moageul-manual-ime-check',
 configureServer(server){server.middlewares.use((req,res,next)=>{if(req.url!=='/__moa-ime-check.js')return next();res.setHeader('Content-Type','text/javascript; charset=utf-8');res.end(recorder);});},
 transformIndexHtml(){return [{tag:'script',attrs:{type:'module',src:'/__moa-ime-check.js'},injectTo:'body'}];}
}]});
await server.listen();console.log('실제 키보드 IME 점검: http://127.0.0.1:7815/');

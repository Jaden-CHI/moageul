import {checkFonts, hwpNotice} from './license-notices.mjs';
import {spawnSync} from 'node:child_process';
import {cp,rm,readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const target=resolve(root,'output/web');
const build=spawnSync('npm',['run','build','--','--base=/tools/moageul/','--outDir=../output/web','--emptyOutDir'],{cwd:resolve(root,'rhwp-studio'),stdio:'inherit'});
if(build.status!==0)process.exit(build.status||1);
// Publish only application assets, never local documents, diagnostics or samples.
await rm(resolve(target,'samples'),{recursive:true,force:true});
await mkdir(resolve(target,'notices'),{recursive:true});
await cp(resolve(root,'pkg/notices'),resolve(target,'notices'),{recursive:true});
let html=await readFile(resolve(target,'index.html'),'utf8');
html=html.replace('<title>모아글 · 로컬 한글 편집기</title>',`<title>모아글 · HWP·HWPX 웹 편집기</title>\n<meta name="description" content="설치 없이 HWP·HWPX 파일을 열고 수정·저장하세요. 문서는 브라우저에서 처리됩니다." />\n<link rel="canonical" href="https://moonyth.app/tools/moageul" />`)
 .replace('<!-- moa-web-back -->','<a class="moa-back" href="/tools" aria-label="AI 도구로 돌아가기"><span aria-hidden="true">←</span> AI 도구</a>');
checkFonts(resolve(target,'fonts'));
if (!html.includes(hwpNotice) || !html.includes('href="/tools/moageul/notices.html"')) {
  throw new Error('배포본의 HWP 출처 문구 또는 라이선스 링크를 확인하세요.');
}
await writeFile(resolve(target,'index.html'),html);
console.log('Web package:',target);

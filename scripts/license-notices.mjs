import {readFileSync, readdirSync} from 'node:fs';
import {resolve, basename} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = file => readFileSync(file, 'utf8');
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export const hwpNotice = '본 제품은 한컴의 HWP 문서 파일(.hwp) 공개 문서를 참고하여 개발하였습니다.';
const manifest = 'MANIFEST-RHWP-LMM-VariableOutline.txt';

export function checkFonts(dir) {
  const licenses = resolve(dir, 'licenses');
  const {fonts, repositoryOnlyFonts, notices} = JSON.parse(read(resolve(licenses, 'font-notices.json')));
  // The variable-outline derivative ships separately from the main JSON inventory.
  const extra = read(resolve(dir, manifest));
  const derivative = repositoryOnlyFonts.find(f => f.repositoryPath === 'assets/fonts/LatinModernMath-VariableOutline-subset.otf');
  assert.ok(derivative && extra.includes('파생 SHA-256: ' + derivative.sha256));
  fonts.push({...derivative, file:basename(derivative.repositoryPath), derivative:true,
    licenseFiles:derivative.licenseFiles.map(name => basename(name))});
  for (const notice of notices) {
    assert.equal(basename(notice.file),notice.file);
    assert.equal(createHash('sha256').update(readFileSync(resolve(licenses,notice.file))).digest('hex'),notice.sha256,notice.file);
  }
  const files = readdirSync(dir).filter(f => /\.(?:[ot]tf|[ot]tc|woff2?)$/i.test(f));
  assert.deepEqual(files.sort(), fonts.map(f => f.file).sort(), '배포 글꼴과 고지 목록이 다릅니다.');
  for (const f of fonts) {
    assert.equal(createHash('sha256').update(readFileSync(resolve(dir,f.file))).digest('hex'), f.sha256, f.file);
    assert.ok(f.copyrightNotices?.length && f.license && f.licenseFiles?.length, f.file);
    for (const name of f.licenseFiles) {
      assert.equal(basename(name),name);
      assert.ok(readFileSync(resolve(licenses,name)).length, name);
    }
  }
  return fonts;
}

export function makeNotices() {
  const dir = resolve(root, 'assets/fonts');
  const fonts = checkFonts(dir);
  const section = (title, text) =>
    '<details><summary>'+escape(title)+'</summary><pre>'+escape(text)+'</pre></details>';
  const packages = ['canvaskit-wasm', '@noble/hashes', 'pixelmatch', 'pngjs', '@mlc-ai/web-llm', 'loglevel'].map(name => {
    const folder = resolve(root,'rhwp-studio/node_modules',name);
    const {version,license} = JSON.parse(read(resolve(folder,'package.json')));
    return section(name+' '+version+' · '+license, read(resolve(folder,name==='loglevel'?'LICENSE-MIT':'LICENSE')));
  });
  const mit = read(resolve(root,'LICENSE'));
  const thirdParty = read(resolve(root,'THIRD_PARTY_LICENSES.md'));
  const fontRows = fonts.map(f => {
    const links = f.licenseFiles.map(name => '<a href="fonts/licenses/'+encodeURIComponent(name)+'">'+escape(name)+'</a>');
    if (f.derivative) links.push('<a href="fonts/'+manifest+'">파생 글꼴 변경 내역</a>');
    return '<details class="font"><summary>'+escape(f.file)+'</summary><p>'+escape(f.license)+'</p><pre>'+
      escape(f.copyrightNotices.join('\n'))+'</pre><p>'+links.join(' · ')+'</p><code>SHA-256 '+f.sha256+'</code></details>';
  });
  const page = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>모아글 · 출처 및 라이선스</title>
<style>
body{max-width:740px;margin:0 auto;padding:32px 20px 64px;color:#292723;background:#fcfbf8;font:15px/1.7 system-ui,sans-serif;overflow-wrap:anywhere}
h1,h2{font-family:AppleMyungjo,Batang,serif;letter-spacing:-.04em}h1{margin:0}h1 span,a{color:#ab2a1a}h2{margin:28px 0 6px}
details{border-bottom:1px solid #dedbd3;padding:10px 0}summary{font-weight:550;cursor:pointer}
pre,code{white-space:pre-wrap;font-size:13px}code{color:#645f57}a{text-underline-offset:3px}
</style></head><body><main>
<h1>모아글<span>.</span> 출처 및 라이선스</h1>
<p>${hwpNotice} <a href="https://www.hancom.com/support/downloadCenter/hwpOwpml" rel="noreferrer">한컴의 문서 형식 공개 안내</a></p>
<p>모아글은 <a href="https://github.com/edwardkim/rhwp" rel="noreferrer">rhwp</a> 기반의 독립 편집기입니다. 한컴 공식 제품이 아닙니다.</p>
<h2>프로그램과 개발 도구</h2>
${section('rhwp · MIT',mit)}${packages.join('')}${section('rhwp 제공 제3자 고지 및 참조 자료',thirdParty)}
<h2>AI 초안 작성</h2>
<p>WebLLM, Apache TVM Web Runtime, MLC Tokenizers, XGrammar 및 Qwen3-1.7B WebGPU 실행 파일을 사용합니다. Apache License 2.0 전문은 위 WebLLM 항목에 있습니다. <a href="https://github.com/mlc-ai/binary-mlc-llm-libs" rel="noreferrer">실행 파일 출처</a></p>
<p><a href="https://huggingface.co/mlc-ai/Qwen3-1.7B-q4f16_1-MLC" rel="noreferrer">Qwen3-1.7B MLC 모델</a>은 초안 생성을 요청할 때 Hugging Face에서 브라우저로 내려받습니다. <a href="https://huggingface.co/Qwen/Qwen3-1.7B" rel="noreferrer">Qwen 원본 모델 및 라이선스</a></p>
<h2>배포 글꼴 ${fonts.length}개</h2>
<p>파일을 선택하면 저작권자와 라이선스 원문을 확인할 수 있습니다. <a href="fonts/licenses/font-notices.json">원본 목록</a>과 <a href="fonts/${manifest}">수식용 파생 글꼴 명세</a>를 함께 사용합니다.</p>
${fontRows.join('')}
</main></body></html>`;
  return {'notices.html':page,'LICENSE.txt':mit,'THIRD_PARTY_LICENSES.txt':thirdParty};
}

// The local build, web package and Vite dev server use the same license texts.
export function noticesPlugin() {
  return {
    name:'moageul-notices',
    generateBundle() {
      for (const [fileName,source] of Object.entries(makeNotices())) {
        this.emitFile({type:'asset',fileName,source});
      }
    },
    configureServer(server) {
      const files = makeNotices();
      server.middlewares.use((req,res,next) => {
        const name = req.url?.split('?')[0].slice(1);
        if (!Object.hasOwn(files,name)) return next();
        res.setHeader('Content-Type', (name.endsWith('.html')?'text/html':'text/plain')+'; charset=utf-8');
        res.end(files[name]);
      });
    },
  };
}

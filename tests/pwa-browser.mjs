// PWA check on the built app: manifest, installability, service worker, offline start.
// npm run build, then: npm run test:pwa  (starts its own server and stops it for the offline step)
import puppeteer from '../rhwp-studio/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const port = Number(process.env.MOAGEUL_PWA_PORT || 7817);
const baseUrl = `http://127.0.0.1:${port}/`;
const server = spawn(process.execPath, [fileURLToPath(new URL('../scripts/serve.mjs', import.meta.url))], {
  env: { ...process.env, MOAGEUL_PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'],
});
await new Promise((resolve, reject) => {
  server.stdout.on('data', chunk => { if (String(chunk).includes(String(port))) resolve(); });
  server.on('exit', code => reject(new Error(`server exited (${code}); run npm run build first`)));
});
const stopServer = () => new Promise(resolve => {
  if (server.exitCode !== null || server.signalCode !== null) return resolve();
  server.removeAllListeners('exit');
  server.on('exit', resolve);
  server.kill();
});
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
try {
  const page = await browser.newPage();
  const external = [];
  const errors = [];
  page.on('request', request => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(baseUrl)) external.push(request.url());
  });
  page.on('pageerror', error => errors.push(error.message));
  const ready = () => page.waitForFunction(() => document.documentElement.dataset.moaReady === 'true', { timeout: 60000 });

  await page.goto(baseUrl, { waitUntil: 'load' });
  await ready();
  const cdp = await page.createCDPSession();

  const manifest = await cdp.send('Page.getAppManifest');
  assert.deepEqual(manifest.errors, [], 'manifest parse errors');
  const parsed = JSON.parse(manifest.data);
  assert.equal(parsed.short_name, '모아글');
  assert.equal(parsed.display, 'standalone');
  const accepted = Object.values(parsed.file_handlers[0].accept).flat().sort();
  assert.deepEqual(accepted, ['.hml', '.hwp', '.hwpx']);
  for (const icon of parsed.icons) {
    const response = await page.evaluate(async src => (await fetch(src, { cache: 'no-store' })).status, icon.src);
    assert.equal(response, 200, icon.src);
  }
  console.log('PASS manifest (name, display, file handlers .hwp/.hwpx/.hml, icons)');

  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 60000 });
  const caches = await page.evaluate(async () => {
    const out = {};
    for (const key of await self.caches.keys()) out[key] = (await (await self.caches.open(key)).keys()).map(r => new URL(r.url).pathname);
    return out;
  });
  const shell = Object.entries(caches).find(([key]) => key.startsWith('moageul-shell-'));
  assert.ok(shell, 'shell cache exists');
  const paths = shell[1];
  assert.ok(paths.some(path => /\/assets\/rhwp_bg-[\w-]+\.wasm$/.test(path)), 'engine precached');
  assert.ok(paths.some(path => /\/assets\/index-[\w-]+\.js$/.test(path)), 'app script precached');
  assert.ok(!paths.some(path => /draft-worker|qwen3|\/fonts\/|\/samples\//.test(path)), 'large optional files are not precached');
  console.log(`PASS service worker controls the page, ${paths.length} shell files precached`);

  const { installabilityErrors: installErrors } = await cdp.send('Page.getInstallabilityErrors');
  assert.deepEqual(installErrors.map(e => e.errorId), [], 'installability');
  console.log('PASS installable (no installability errors)');

  await stopServer();
  await page.reload({ waitUntil: 'load' });
  await ready();
  await page.waitForSelector('textarea[aria-label="문서 편집 입력"]', { timeout: 60000 });
  assert.equal(await page.evaluate(() => document.getElementById('moa-document-name').textContent), '새 문서.hwp');
  assert.equal(await page.evaluate(() => fetch('LICENSE.txt?offline-probe=' + Date.now()).then(() => 'online', () => 'offline')), 'offline');
  console.log('PASS opens a new document with the server stopped');

  assert.deepEqual(external, [], 'no requests to other origins');
  assert.deepEqual(errors, [], 'no page errors');
  console.log('PASS no external requests, no page errors');
} finally {
  await browser.close();
  await stopServer();
}

// Vite build plugin: writes dist/sw.js from scripts/pwa/sw.js with the list of files to
// precache and a version derived from their contents.
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const template = fileURLToPath(new URL('./pwa/sw.js', import.meta.url));

// Large files only some people need are cached on first use instead of on install.
const onDemand = [
  /^fonts\//, /^samples\//, /^notices\//,
  /^assets\/draft-worker-[\w-]+\.js$/, /^assets\/qwen3-[\w.-]+\.wasm$/, /^assets\/canvaskit-[\w-]+\.wasm$/,
  /\.d\.ts$/, /^sw\.js$/, /^index\.html$/,
];

async function walk(dir) {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await walk(path));
    else files.push(path);
  }
  return files;
}

export async function precacheList(outDir) {
  const files = (await walk(outDir)).map(file => relative(outDir, file).split(sep).join('/'));
  return ['./', ...files.filter(file => !onDemand.some(rule => rule.test(file))).sort()];
}

export async function writeServiceWorker(outDir) {
  const list = await precacheList(outDir);
  const hash = createHash('sha256');
  for (const path of list) {
    hash.update(path + '\0');
    hash.update(await readFile(join(outDir, path === './' ? 'index.html' : path)));
  }
  const version = hash.digest('hex').slice(0, 16);
  const source = (await readFile(template, 'utf8'))
    .replace("'__MOAGEUL_VERSION__'", JSON.stringify(version))
    .replace('__MOAGEUL_PRECACHE__', JSON.stringify(list));
  await writeFile(join(outDir, 'sw.js'), source);
  return { version, list };
}

export function pwaPlugin() {
  let outDir;
  return {
    name: 'moageul-pwa',
    apply: 'build',
    configResolved(config) { outDir = resolve(config.root, config.build.outDir); },
    async closeBundle() {
      const { version, list } = await writeServiceWorker(outDir);
      console.log(`[moageul-pwa] sw.js ${version}: ${list.length} files precached`);
    },
  };
}

// Download the prebuilt moageul engine (rhwp v0.9.2 + engine/rhwp-0.9.2.patch)
// from GitHub Releases, check its SHA-256 and unpack it into pkg/.
// Use --file <archive> to install from a local copy instead of downloading.
import {createHash} from 'node:crypto';
import {readFile, writeFile, rm, mkdir, mkdtemp} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {resolve, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const info = JSON.parse(await readFile(resolve(root, 'engine/engine.json'), 'utf8'));
const args = process.argv.slice(2);
const local = args.includes('--file') ? resolve(args[args.indexOf('--file') + 1]) : null;
const force = args.includes('--force');
const pkg = resolve(root, 'pkg');
const stamp = resolve(pkg, '.engine-version');

if (!force && existsSync(stamp) && (await readFile(stamp, 'utf8')).trim() === info.sha256) {
  console.log(`Engine ${info.version} is already installed in pkg/.`);
  process.exit(0);
}

let bytes;
if (local) {
  bytes = await readFile(local);
} else {
  console.log(`Downloading ${info.url}`);
  const res = await fetch(info.url);
  if (!res.ok) throw new Error(`Download failed: HTTP ${res.status}. Build it yourself with scripts/build-engine.sh.`);
  bytes = Buffer.from(await res.arrayBuffer());
}
const sum = createHash('sha256').update(bytes).digest('hex');
if (sum !== info.sha256) throw new Error(`SHA-256 mismatch: expected ${info.sha256}, got ${sum}`);

const work = await mkdtemp(join(tmpdir(), 'moageul-engine-'));
const archive = join(work, info.asset);
await writeFile(archive, bytes);
await rm(pkg, {recursive: true, force: true});
await mkdir(pkg, {recursive: true});
const out = spawnSync('tar', ['-xzf', archive, '-C', root], {stdio: 'inherit'});
await rm(work, {recursive: true, force: true});
if (out.status !== 0) throw new Error('tar failed to unpack the engine archive.');
if (!existsSync(resolve(pkg, 'rhwp_bg.wasm'))) throw new Error('pkg/rhwp_bg.wasm is missing after unpacking.');
await writeFile(stamp, info.sha256 + '\n');
console.log(`Engine ${info.version} installed in pkg/ (sha256 ${sum.slice(0, 12)}…).`);

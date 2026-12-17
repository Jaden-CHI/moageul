// Renders the app icons used by the web app manifest from rhwp-studio/public/moageul.svg.
// Run after changing the SVG: node scripts/make-icons.mjs  (needs Chrome; CHROME_PATH to override)
import puppeteer from '../rhwp-studio/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const path = name => fileURLToPath(new URL(name, import.meta.url));
const svg = await readFile(path('../rhwp-studio/public/moageul.svg'), 'utf8');
const glyphs = svg.replace(/^[\s\S]*?<rect[^>]*\/>/, '').replace(/<\/svg>\s*$/, '');
const out = path('../rhwp-studio/public/icons/');
await mkdir(out, { recursive: true });

// any: the SVG as drawn (rounded paper tile). maskable/apple: full-bleed paper, glyphs kept
// inside the central safe zone so launchers can crop to a circle or squircle.
const fullBleed = scale => {
  const offset = (32 - 32 * scale) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#fcfbf8"/>`
    + `<g transform="translate(${offset} ${offset}) scale(${scale})">${glyphs}</g></svg>`;
};
const icons = [
  ['moageul-192.png', 192, svg],
  ['moageul-512.png', 512, svg],
  ['moageul-maskable-512.png', 512, fullBleed(0.72)],
  ['apple-touch-icon-180.png', 180, fullBleed(0.84)],
];

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
try {
  const page = await browser.newPage();
  for (const [name, size, source] of icons) {
    await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
    const sized = source.replace('<svg ', `<svg width="${size}" height="${size}" `);
    await page.setContent(`<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block}</style>${sized}`);
    const png = await page.screenshot({ type: 'png', omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
    await writeFile(out + name, png);
    console.log('icon', name, size);
  }
} finally {
  await browser.close();
}

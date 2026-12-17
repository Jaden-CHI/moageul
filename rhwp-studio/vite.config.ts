import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { noticesPlugin } from '../scripts/license-notices.mjs';
import { pwaPlugin } from '../scripts/pwa-plugin.mjs';
const root = import.meta.dirname;
export default defineConfig({
  plugins: [noticesPlugin(), pwaPlugin()],
  define: {
    __APP_VERSION__: JSON.stringify('0.9.2 / 모아글 0.2.0'),
    __RHWP_DISABLE_EXTERNAL_WEBFONTS__: true,
    __RHWP_HWPCTRL__: false,
    __RHWP_AI__: false,
  },
  resolve: { alias: {
    '@': resolve(root, 'src'),
    '@wasm': resolve(root, '../pkg'),
    '@rhwp/hwpctrl/studio-plugin': resolve(root, '../npm/hwpctrl-ocx/src/studio-plugin.mjs'),
  } },
  server: { host: '127.0.0.1', port: 7810, strictPort: true, fs: { allow: [root, ...['pkg', 'rhwp-shared', 'npm', 'assets', 'src/renderer'].map(dir => resolve(root, '..', dir))] } },
  build: { chunkSizeWarningLimit: 3000 },
});

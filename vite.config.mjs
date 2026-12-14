import { defineConfig } from 'vite';
import { copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export default defineConfig({
  base: './',
  build: {
    rollupOptions: { input: { images: resolve('index.html'), video: resolve('video.html') } },
  },
  plugins: [{
    name: 'copy-image-tool',
    async closeBundle() {
      await Promise.all(['compress.js', 'ui.js', 'LICENSE'].map(file => copyFile(file, resolve('dist', file))));
      await copyFile('node_modules/mediabunny/LICENSE', resolve('dist', 'MEDIABUNNY-LICENSE'));
    },
  }],
});

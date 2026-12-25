import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** One plain script instead of a module, so the finished page also runs when it is opened by double-click. It goes last: deferred scripts run in order, and it needs the data files. */
const plainScript = { name: 'plain-script', transformIndexHtml: { order: 'post' as const, handler: (html: string) => html.replace(/\s*<script type="module"[^>]*><\/script>/, '').replace('</body>', '<script defer src="./app.js"></script>\n</body>') } };

export default defineConfig(({ command }) => ({
  base: './',
  plugins: command === 'build' ? [react(), plainScript] : [react()],
  build: { outDir: 'docs', license: { fileName: 'licenses.md' }, modulePreload: false, chunkSizeWarningLimit: 2000, rolldownOptions: { output: { format: 'iife', codeSplitting: false, entryFileNames: 'app.js', assetFileNames: '[name][extname]' } } },
  server: { port: 8137, strictPort: true, host: '127.0.0.1' }
}));

import { defineConfig } from 'vite'

export default defineConfig({
  // 公式ドキュメント推奨: パッケージ後のアセットを index.html からの
  // 相対パスで解決できるようにする。
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // main.ts の top-level await 用。EvenアプリのWebViewは新しいChrome系前提。
    target: 'es2022',
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
  },
})

import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
  build: {
    lib: {
      entry: path.resolve(__dirname, 'src/index.js'),
      name: 'BackgroundRemoval',
      fileName: 'index',
      formats: ['es']
    },
    minify: false, // 关掉混淆，确保 removeBackground 原名导出
    assetsInlineLimit: 0 
  }
});
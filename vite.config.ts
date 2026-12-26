import { defineConfig } from 'vitest/config';

// base を相対パスにして GitHub Pages のサブディレクトリでも動くようにする
export default defineConfig({
  base: './',
  assetsInclude: ['**/*.bin'],
  build: { target: 'es2021', chunkSizeWarningLimit: 9000 },
  test: { include: ['tests/unit/**/*.test.ts'] },
});

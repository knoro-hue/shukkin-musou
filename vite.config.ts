import { defineConfig } from 'vitest/config';
import { listVoices } from './tools/voice/list.ts';

// base を相対パスにして GitHub Pages のサブディレクトリでも動くようにする
export default defineConfig({
  base: './',
  assetsInclude: ['**/*.bin'],
  build: { target: 'es2021', chunkSizeWarningLimit: 9000 },
  // 置いてある声の一覧。public/voice に音源を足したら、ビルドし直すだけで鳴る
  plugins: [
    {
      name: 'voices',
      resolveId: (id) => (id === 'virtual:voices' ? '\0voices' : undefined),
      load: (id) => (id === '\0voices' ? `export default ${JSON.stringify(listVoices('public/voice'))}` : undefined),
    },
  ],
  test: { css: true, include: ['tests/unit/**/*.test.ts'] },
});

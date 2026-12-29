import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import { packVoices } from './tools/voice/pack.ts';

/** 感想に添える、いまの版 */
const build = () => {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'dev';
  }
};
let voices: ReturnType<typeof packVoices> | null = null;
const packs = () => (voices ??= packVoices('voice'));

// base を相対パスにして GitHub Pages のサブディレクトリでも動くようにする
export default defineConfig({
  base: './',
  define: {
    __BUILD__: JSON.stringify(build()),
    // public/model.vrm を置いてビルドすると、最初からその姿で始まる
    __MODEL__: JSON.stringify(existsSync('public/model.vrm')),
  },
  assetsInclude: ['**/*.bin'],
  build: { target: 'es2021', chunkSizeWarningLimit: 9000 },
  // 声の束と、その一覧。voice に音源を足したら、ビルドし直すだけで鳴る
  plugins: [
    {
      name: 'voices',
      resolveId: (id) => (id === 'virtual:voices' ? '\0voices' : undefined),
      load: (id) => (id === '\0voices' ? `export default ${JSON.stringify(packs().index)}` : undefined),
      generateBundle() {
        for (const [name, source] of packs().files) this.emitFile({ type: 'asset', fileName: `voice/${name}`, source });
      },
      configureServer(server) {
        server.middlewares.use((q, r, next) => {
          const b = packs().files.get(/\/voice\/([^/?]+)/.exec(q.url ?? '')?.[1] ?? '');
          if (b) r.end(b);
          else next();
        });
      },
    },
  ],
  test: { css: true, include: ['tests/unit/**/*.test.ts'] },
});

import { execSync } from 'node:child_process';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { packKit } from './tools/kit/pack.ts';
import { packOffline } from './tools/offline/pack.ts';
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
let kit: ReturnType<typeof packKit> | null = null;
const kits = () => (kit ??= packKit());

/** 一覧を virtual:<name> として渡し、中身を <dir>/ に書き出す */
const bundle = (name: string, dir: string, get: () => { index: unknown; files: Map<string, Buffer> }): Plugin => ({
  name,
  resolveId: (id) => (id === `virtual:${name}` ? `\0${name}` : undefined),
  load: (id) => (id === `\0${name}` ? `export default ${JSON.stringify(get().index)}` : undefined),
  generateBundle() {
    for (const [file, source] of get().files) this.emitFile({ type: 'asset', fileName: `${dir}/${file}`, source });
  },
  configureServer(server) {
    server.middlewares.use((q, r, next) => {
      const b = get().files.get(new RegExp(`/${dir}/([^/?]+)`).exec(q.url ?? '')?.[1] ?? '');
      if (b) r.end(b);
      else next();
    });
  },
});

// base を相対パスにして GitHub Pages のサブディレクトリでも動くようにする
export default defineConfig({
  base: './',
  define: {
    __BUILD__: JSON.stringify(build()),
    // public/model.vrm を置いてビルドすると、最初からその姿で始まる
  },
  build: { target: 'es2021', chunkSizeWarningLimit: 3000 },
  // 声の束と、その一覧。voice に音源を足したら、ビルドし直すだけで鳴る
  plugins: [
    {
      // 全部を書き出した後に、オフラインの係を作る
      name: 'offline',
      apply: 'build',
      writeBundle: { order: 'post', sequential: true, handler: (o) => packOffline(o.dir!) },
    },
    bundle('voices', 'voice', packs),
    // 人物・動き・街・写真・書体。プログラムには埋め込まない
    bundle('kit', 'kit', kits),
    {
      // 本体は素材がそろうまで動かせないが、取り寄せだけは同時に始めておく
      name: 'early',
      transformIndexHtml: {
        order: 'post',
        handler: (_, { bundle: out }) =>
          Object.values(out ?? {})
            .filter((c) => c.type === 'chunk' && (c.name === 'boot' || c.name.startsWith('three')))
            .map((c) => ({
              tag: 'link',
              attrs: { rel: 'modulepreload', crossorigin: true, href: `./${c.fileName}` },
              injectTo: 'head' as const,
            })),
      },
    },
  ],
  test: { css: true, setupFiles: ['tests/unit/setup.ts'], include: ['tests/unit/**/*.test.ts'] },
});

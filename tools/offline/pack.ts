import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
    f.isDirectory() ? walk(join(dir, f.name)) : [join(dir, f.name)],
  );
/** 出来上がったページの中身を数え上げ、オフラインの係（sw.js）を書き出す */
export function packOffline(out: string) {
  const files = walk(out)
      .map((f) => relative(out, f).replaceAll('\\', '/'))
      .filter((f) => f !== 'sw.js')
      .sort(),
    mark = (f: string) =>
      createHash('sha256')
        .update(readFileSync(join(out, f)))
        .digest('hex')
        .slice(0, 12),
    shell = files.filter((f) => !f.includes('/') || /^(assets|title)\//.test(f)),
    media = Object.fromEntries(
      files.filter((f) => /^(bgm|sfx|voice)\//.test(f)).map((f) => [f, [mark(f), readFileSync(join(out, f)).length]]),
    ),
    version = createHash('sha256')
      .update(shell.map((f) => f + mark(f)).join() + JSON.stringify(media))
      .digest('hex')
      .slice(0, 12);
  writeFileSync(
    join(out, 'sw.js'),
    readFileSync(new URL('./sw.js', import.meta.url), 'utf8')
      .replace('__VERSION__', () => version)
      .replace('__SHELL__', () => JSON.stringify(shell))
      .replace('__MEDIA__', () => JSON.stringify(media)),
  );
}

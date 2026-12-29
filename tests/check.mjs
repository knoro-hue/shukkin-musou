/**
 * 変えた所に関係する検査だけを選んで走らせる。npm run check
 *   npm run check                 公開済み（origin/main）から変えた所
 *   npm run check -- --dry        何を走らせるかだけを見る
 * 技の姿勢・台本 → 単体検査と、その技だけ。画面の部品 → 単体検査と、画面1サイズ。ほかは単体検査だけ
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim(),
  base = git('merge-base', 'HEAD', 'origin/main'),
  files = [
    ...new Set([
      ...git('diff', '--name-only', base).split('\n'),
      ...git('ls-files', '-o', '--exclude-standard').split('\n'),
    ]),
  ].filter(Boolean),
  KEYS = { fistkeys: 'fists', bladekeys: 'rulers', greatkeys: 'harisen', gunkeys: 'stapler' },
  picks = new Set();
/** 変えた行が、どの技の中にあるか。技の外を変えていたら null */
const inside = (file) => {
  const L = readFileSync(file, 'utf8').split('\n'),
    out = new Set();
  for (const m of git('diff', '-U0', base, '--', file).matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)) {
    const from = +m[1],
      to = from + Math.max(1, +(m[2] ?? 1)) - 1;
    for (let i = from; i <= to; i++) {
      if (!L[i - 1]?.trim() || /^\s*(\/\/|\/?\*)/.test(L[i - 1])) continue;
      let k = i - 1;
      while (k >= 0 && !/^ {0,2}\S/.test(L[k])) k--;
      // 閉じかっこの行は、その技の終わり
      if (/^ {2}[)\]}]/.test(L[k] ?? '')) while (k > 0 && !/^ {2}\w+: /.test(L[k])) k--;
      const name = /^ {2}(\w+): (?:chain|haste|brisk|\{)/.exec(L[k] ?? '')?.[1];
      if (!name) return null;
      out.add(name);
    }
  }
  return out;
};
let all = false;
for (const f of files) {
  const key = /^src\/config\/(\w+)\.ts$/.exec(f)?.[1];
  if (key in KEYS || key === 'acts') {
    const S = inside(f);
    if (S) for (const q of S) picks.add(q);
    else if (KEYS[key]) picks.add(KEYS[key]);
    else all = true;
  } else if (
    /^src\/(battle|render|player|combat)\//.test(f) ||
    /^(keys|key|moves|specials|artes|units|finish|crafts|swings)$/.test(key ?? '')
  )
    all = true;
}
const screen = files.some((f) => /^(src\/ui\/|src\/style\.css|src\/font\/|index\.html)/.test(f)),
  jobs = [['npx', 'vitest', 'run', '--reporter=dot']];
if (all || picks.size || screen) jobs.push(['npm', 'run', '--silent', 'build']);
// 共通の部品（光・カメラなど）を変えたら全技。技の中だけなら、その技だけ
if (all) jobs.push(['node', 'tests/e2e/moves.mjs']);
else if (picks.size) jobs.push(['node', 'tests/e2e/moves.mjs', ...picks]);
if (screen) jobs.push(['node', 'tests/e2e/checks.mjs', '表示 390x664']);

for (const j of jobs) {
  console.log(`\n■ ${j.join(' ')}`);
  if (process.argv.includes('--dry')) continue;
  const t = Date.now(),
    r = spawnSync(j[0], j.slice(1), { stdio: 'inherit' });
  console.log(`  ${Math.round((Date.now() - t) / 1000)}秒`);
  if (r.status) process.exit(r.status);
}

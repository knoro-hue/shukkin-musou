// 木人道場で書いた感想から、その瞬間の画面を撮る
// 使い方: npm run build のあと node tools/look/notes.mjs <貼り付けた文章のファイル> <出力フォルダ>
// 1件ごとに <番号>.jpg と、前後のコマを並べた index.json を書き出す
import fs from 'node:fs';
import path from 'node:path';
import { freshSave, phone, serve } from '../../tests/e2e/lib.mjs';
const [src, out = 'notes-out'] = process.argv.slice(2),
  text = fs.readFileSync(src, 'utf8'),
  /** 前後に撮る、秒のずれ */ AROUND = [-0.1, 0, 0.1],
  notes = text.split('\n').flatMap((l) => {
    if (!l.trimStart().startsWith('{')) return [];
    try {
      const n = JSON.parse(l);
      return n.gear && n.key ? [n] : [];
    } catch {
      return [];
    }
  });
if (!notes.length) throw new Error('感想が見つからない。---data より下の行まで貼り付ける');
fs.mkdirSync(out, { recursive: true });
const s = await serve(),
  d = await phone(s.url, { ratio: 1, save: freshSave() });
await d.button('[data-a=dojo]');
await d.page.waitForFunction(() => __game.dojo.on && __game.mode === 'play', null, { timeout: 90000 });
const done = [];
for (const [i, n] of notes.entries()) {
  const shots = [];
  for (const [k, off] of AROUND.entries()) {
    const at = await d.page.evaluate(
      ([n, t]) => {
        const g = __game,
          D = g.dojo;
        for (let i = 0; i < 9 && g.player.hero !== n.hero; i++) D.hero();
        D.gear(n.gear);
        D.crowd(n.foes);
        D.play(n.key);
        // 画面の更新では進めず、ここで1コマずつ進める
        D.frozen = true;
        for (let i = 0; i < 3000 && (!D.going || D.t < t - 1e-4); i++) {
          g.tick(1 / 60);
          if (i > 5 && !D.playing) break;
        }
        return D.scene();
      },
      [n, Math.max(0, n.t + off)],
    );
    await d.page.waitForTimeout(250);
    const file = `${String(i + 1).padStart(2, '0')}${['a', '', 'c'][k]}.jpg`;
    await d.page.screenshot({ path: path.join(out, file), type: 'jpeg', quality: 90 });
    shots.push({ file, t: at?.t, pose: at?.pose, phase: at?.phase });
  }
  done.push({ ...n, shots });
  console.log(`${i + 1}/${notes.length} ${n.move} ${n.t}秒`);
}
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(done, null, 1));
if (d.errors.length) console.log(d.errors.slice(0, 3));
await d.browser.close();
s.stop();

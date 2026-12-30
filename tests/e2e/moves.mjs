/**
 * 技の確認。1つの画面で続けて打ち、写真は撮らない。
 *   node tests/e2e/moves.mjs                全武器
 *   node tests/e2e/moves.mjs fists rulers   武器で絞る
 *   node tests/e2e/moves.mjs zero koori     直した技だけ（acts.ts の名前）
 * 見るのは、最後まで進む・当たる・見せるべき人や物が画面に入っている・元の所へ戻る・描画の重さ、の5つ
 */
import { freshSave, phone, serve } from './lib.mjs';

const only = process.argv.slice(2),
  GEARS = ['fists', 'rulers', 'harisen', 'stapler', 'psy'],
  s = await serve();
let bad = 0,
  n = 0;
const enter = async () => {
  const d = await phone(s.url, { w: 390, h: 844, ratio: 0.2, save: freshSave() });
  await d.page.waitForFunction(
    () => {
      if (__game.dojo.on && __game.mode === 'play') return true;
      (document.querySelector('[data-a=dojo]') ?? document.querySelector('[data-a=test]'))?.click();
      return false;
    },
    null,
    { timeout: 120000, polling: 700 },
  );
  await d.page.evaluate(() => {
    __game.frame = () => {};
    __game.dojo.show = () => {};
    __game.dojo.loop = false;
  });
  return d;
};
const d = await enter();
const list = await d.page.evaluate(
  ([gears, only]) => {
    const g = __game,
      D = g.dojo,
      out = [];
    for (const gear of gears) {
      D.gear(gear);
      const p = g.world.player;
      for (const m of D.moves()) {
        const tech = g.world.fight.techs[+m.key.slice(1)],
          id = /^t\d/.test(m.key) ? tech?.stage : m.key === 'attack' ? null : p.finisher(m.key)?.stage;
        if (!only.length || only.includes(gear) || only.includes(id) || only.includes(m.name))
          out.push({ gear, key: m.key, name: m.name });
      }
    }
    return out;
  },
  [GEARS, only],
);
if (!list.length) {
  bad++;
  console.log(`NG   当てはまる技が無い：${only.join(' ')}`);
}
// 武器ごとに分け、2つの画面で手分けする（これ以上増やすと、メモリの少ない機械で落ちる）
const jobs = GEARS.map((g) => list.filter((q) => q.gear === g)).filter((L) => L.length);
const work = async (d) => {
  for (let L; (L = jobs.shift());) for (const q of L) await check(d, q);
  await d.browser.close();
};
const check = async (d, q) => {
  const r = await d.page.evaluate(({ gear, key }) => {
    const g = __game,
      D = g.dojo,
      w = g.world,
      I = g.display.renderer.info,
      why = [];
    if (w.player.own !== gear) D.gear(gear);
    let f = w.living[0],
      frames = 0,
      foe = 0,
      hits = 0,
      blind = 0,
      calls = 0,
      tris = 0,
      done = false;
    D.play(key);
    const watch = (o) => {
      if (!o || o.counted) return;
      o.counted = true;
      const take = o.takeHit;
      o.takeHit = function (h) {
        if (h.dmg > 0) window.HITS++;
        return take.call(this, h);
      };
    };
    window.HITS = 0;
    const seen = (o) =>
      [0.1, 0.5, 1].filter((k) => {
        const v = w.cam.project(o.x, o.y + o.model.height * k, o.z);
        return !v.behind && v.x > 0.02 && v.x < 0.98 && v.y > 0.03 && v.y < 0.95;
      }).length >= 2;
    for (let i = 0; i < 1500; i++) {
      const film = g.cinema.on;
      g.tick(1 / 60);
      if (i > 30 && !D.playing) {
        done = true;
        break;
      }
      if (film) continue;
      if (!f?.alive) f = w.living[0];
      watch(f);
      frames++;
      // その場面で見せるもの（主人公・相手・火の玉など）が入っているか。当たりの瞬間は、必ず相手が入っているか
      const X = w.fight.director;
      foe += +(w.player.special && !w.player.special.staged
        ? true
        : X.subjects().every((o) => seen({ ...o, model: { height: o.h } })));
      if (window.HITS > hits) {
        hits = window.HITS;
        if (f && !seen(f)) blind++;
      }
      if (i % 16) continue;
      I.autoReset = false;
      I.reset();
      g.draw();
      [calls, tris] = [Math.max(calls, I.render.calls), Math.max(tris, I.render.triangles)];
      I.autoReset = true;
    }
    const p = w.player;
    if (!done) why.push('終わらない');
    if (!window.HITS) why.push('当たらない');
    if (foe / frames < 0.85) why.push(`見せるものが画面に入る割合 ${(foe / frames).toFixed(2)}`);
    if (blind) why.push(`当たりの瞬間に相手が見えない ${blind}回`);
    if (![p.x, p.z, p.dir].every(Number.isFinite) || p.special) why.push('元へ戻らない');
    if (calls > 240 || tris > 270000) why.push(`重い 描画${calls}回 ${tris}三角形`);
    return why;
  }, q);
  r.push(...d.errors.splice(0));
  n++;
  if (r.length) bad++;
  if (r.length) console.log(`NG   ${q.gear} ${q.key} ${q.name}：${r.join(' / ')}`);
};
await Promise.all([work(d), ...(jobs.length > 1 ? [enter().then(work)] : [])]);
s.stop();
console.log(bad ? `技 ${n} 個のうち、失敗 ${bad} 件` : `OK   技 ${n} 個`);
process.exit(bad ? 1 : 0);

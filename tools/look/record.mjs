// 遊んでいる様子を、1コマずつ時計を進めながら撮る（README の動画用、動きの確認用）
// 使い方: npm run build のあと node tools/look/record.mjs <出力フォルダ> <場面...>。場面は下の CUTS
import fs from 'node:fs';
import path from 'node:path';
import { freshSave, phone, runAt, serve, sleep } from '../../tests/e2e/lib.mjs';
const [out, ...only] = process.argv.slice(2),
  FPS = 60,
  KEEP = +(process.env.KEEP ?? 4),
  W = +(process.env.W ?? 844),
  H = +(process.env.H ?? 390);
// keys は [押し始め秒, 離す秒, キー]。j=弱 k=強 i=技 l=回避 u=必殺
const foe = () => {
  const g = window.__game,
    a = g.story.actors.find((x) => x.def.foe === 'jerk'),
    far = g.player.style.range > 6 || ['matoba', 'fumizuki'].includes(g.life.hero) ? 4.2 : 1.5;
  window.duel(a, false);
  g.player.x = -far * 0.4;
  g.player.z = far;
  g.world.cam.snap(0.4);
  for (const f of g.world.living) {
    f.maxHp *= 3;
    f.hp = f.maxHp;
  }
};
/** 押す順を文字で書く。KEEP 秒おきに押す。大文字は長押し */
const press = (text, gap, t = 0.5) =>
  [...text].flatMap((c) => {
    if (c === ' ') {
      t += 0.55;
      return [];
    }
    const hold = c !== c.toLowerCase(),
      q = [[t, t + (hold ? 0.8 : 0.05), c.toLowerCase()]];
    t += hold ? 1.5 : gap;
    return q;
  });
const duel = (hero, gear, text, gap, sec) => ({
  run: runAt(0, [-6, -40, 0], { hero, gear, owned: ['fists', gear] }),
  sec,
  prep: foe,
  keys: press(text, gap),
});
const CUTS = {
  walk: {
    run: runAt(0, [-6, -8, 0]),
    sec: 4,
    keys: [
      [0.2, 3.3, 'w'],
      [1.2, 2.0, 'd'],
      [2.0, 2.8, 'a'],
    ],
  },
  umbrella: duel('taira', 'umbrella', 'jjk k jjjk', 0.3, 5),
  rulers: duel('hayase', 'rulers', 'jjjjj jjkk', 0.24, 5),
  hammer: duel('iwakura', 'hammer', 'jjj jkkk', 0.5, 6),
  stapler: duel('matoba', 'stapler', 'jjj jkk i', 0.32, 5),
  cards: duel('fumizuki', 'cards', 'jjj jkkk i', 0.33, 5.5),
  legs: duel('taira', 'legs', 'jjk k jjjk i', 0.3, 5),
  psy: duel('fumizuki', 'psy', 'jjj kk i jjk', 0.34, 5.5),
  // 輪が重なる瞬間に自動で押し、追撃をつなぐ
  chase: { ...duel('hayase', 'rulers', 'j', 0.3, 5.2), chase: true },
  boss: {
    run: runAt(2, [0, -12, 0], { phase: 'desk' }, { gauge: 100 }),
    sec: 6,
    prep: () => {
      const g = window.__game;
      window.duel(g.story.actor('C'));
    },
    wait: 3.9,
    keys: [[0.2, 1.0, 'w'], ...press('jjjk', 0.3, 1.1), [2.6, 2.65, 'l'], [3.4, 3.44, 'u'], [5.2, 5.24, 'j']],
  },
};
const s = await serve(4900 + Math.floor(Math.random() * 90)),
  seen = [];
for (const [name, c] of Object.entries(CUTS)) {
  if (only.length && !only.includes(name)) continue;
  const dir = path.join(out, name);
  fs.mkdirSync(dir, { recursive: true });
  const d = await phone(s.url, { w: W, h: H, ratio: 1, save: freshSave(c.run) });
  await sleep(400);
  await d.button('[data-a=cont]');
  await d.page.waitForFunction(() => window.__game.mode === 'play', null, { timeout: 30000 });
  await sleep(1500);
  await d.page.evaluate(() => {
    let now = performance.now();
    const q = [];
    window.requestAnimationFrame = (f) => q.push(f);
    performance.now = () => now;
    window.__step = (ms) => {
      now += ms;
      for (const f of q.splice(0)) f(now);
    };
  });
  await sleep(300);
  const step = (n) =>
    d.page.evaluate(
      ([n, ms]) => {
        for (let i = 0; i < n; i++) window.__step(ms);
      },
      [n, 1000 / FPS],
    );
  if (c.prep) {
    await d.page.evaluate(c.prep);
    await step(Math.round((c.wait ?? 0.3) * FPS));
  }
  for (let f = 0, shot = 0; f < c.sec * FPS; f++) {
    const t = f / FPS;
    for (const [a, b, k] of c.keys)
      for (const [at, type] of [
        [a, 'keydown'],
        [b, 'keyup'],
      ])
        if (Math.round(at * FPS) === f)
          await d.page.evaluate(
            ([type, k]) =>
              window.dispatchEvent(new KeyboardEvent(type, { key: k, code: 'Key' + k.toUpperCase(), bubbles: true })),
            [type, k],
          );
    if (c.chase)
      await d.page.evaluate(() => {
        const p = window.__game.player;
        if (p.just && p.just.left <= 0.02) p.act({ type: 'light' });
        else if (p.state === 'free' && !p.just) p.act({ type: 'light' });
      });
    // 主人公の全関節が、1コマで何度動いたかも測る
    const jump = await d.page.evaluate((ms) => {
      const b = window.__game.player.model.bones,
        old = b.map((x) => x.quaternion.clone());
      window.__step(ms);
      let m = 0,
        n = '';
      b.forEach((x, i) => {
        const a = (x.quaternion.angleTo(old[i]) * 180) / Math.PI;
        if (a > m) {
          m = a;
          n = x.name;
        }
      });
      return [Math.round(m), n, window.__game.player.state];
    }, 1000 / FPS);
    seen.push([name, t.toFixed(2), ...jump]);
    if (f % KEEP === 0)
      await d.page.screenshot({
        path: path.join(dir, String(shot++).padStart(3, '0') + '.jpg'),
        type: 'jpeg',
        quality: 92,
      });
  }
  if (d.errors.length) console.log(name, d.errors.slice(0, 2));
  await d.browser.close();
}
s.stop();
seen.sort((a, b) => b[2] - a[2]);
console.log(
  '1コマで最も大きく動いた関節',
  seen
    .slice(0, 8)
    .map((x) => x.join(' '))
    .join(' / '),
);

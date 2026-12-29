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
// keys は [押し始め秒, 離す秒, キー]。plan は自分の番が来るたびに選ぶ命令で。受け流しは、必ず出るようにして撮る
const foe = () => {
  const g = window.__game;
  window.duel(
    g.story.actors.find((x) => x.def.foe === 'jerk'),
    false,
  );
  g.player.gauge = 100;
  g.player.mine = { ...g.player.mine, rank: 30 };
  g.world.cat.away = true;
  g.player.maxHp = g.player.hp = 1e5;
  for (const f of g.world.living) f.maxHp = f.hp = 1e5;
  window.AUTO = { react: 'parry' };
  window.until('command');
  window.run(0.5);
};
const duel = (hero, gear, plan, sec) => ({
  run: runAt(0, [-6, -40, 0], { hero, gear, owned: ['fists', gear] }),
  sec,
  prep: foe,
  keys: [],
  plan,
});
const HIT = { kind: 'attack' },
  tech = (n) => ({ kind: 'tech', n });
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
  rulers: duel('fumiriya', 'rulers', [tech(5), HIT], 7),
  harisen: duel('shibu', 'harisen', [tech(4), HIT], 7),
  fists: duel('shino', 'fists', [tech(4), HIT], 7),
  stapler: duel('fumiriya', 'stapler', [HIT, tech(1)], 6),
  psy: duel('shibu', 'psy', [tech(2), HIT], 6),
  // 相手の番：受け流して切り返す
  parry: { ...duel('fumiriya', 'rulers', [{ kind: 'guard' }], 6), wait: 0 },
  // 必殺技
  special: { ...duel('fumiriya', 'rulers', [{ kind: 'special' }], 7), gauge: 100 },
};
const s = await serve(),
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
    if (c.plan)
      await d.page.evaluate(
        ([plan, gauge]) => {
          const F = window.__game.world.fight;
          if (F?.phase !== 'command') return (window.READY = 0);
          // 命令の画面を少し見せてから選ぶ
          window.READY = (window.READY ?? 0) + 1;
          if (window.READY < 24) return;
          window.TURN = (window.TURN ?? -1) + 1;
          if (gauge) F.p.gauge = gauge;
          const m = plan[window.TURN % plan.length];
          F.choose(m.kind === 'tech' ? { kind: 'tech', m: F.techs[m.n] } : m);
        },
        [c.plan, c.gauge ?? 0],
      );
    // 主人公の全関節が、1コマで何度動いたかも測る
    const jump = await d.page.evaluate(
      ([ms, keep]) => {
        // 保存しないコマは、時計だけを進めて描かない
        const G = window.__game;
        window.DRAW ??= G.draw.bind(G);
        G.draw = keep ? window.DRAW : () => {};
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
      },
      [1000 / FPS, f % KEEP === 0],
    );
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

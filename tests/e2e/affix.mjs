/** 武器の特殊効果が、戦いで働くかを確かめる：node tests/e2e/affix.mjs */
import { freshSave, phone, runAt, serve } from './lib.mjs';

const s = await serve(),
  d = await phone(s.url, { w: 390, h: 844, ratio: 0.2, save: freshSave(runAt(0, [-12.5, -34.4, -1.57], { lv: 10 })) });
await d.page.waitForFunction(
  () => {
    if (window.__game?.mode === 'play') return true;
    document.querySelector('[data-a=cont]')?.click();
    return false;
  },
  null,
  { timeout: 60000, polling: 400 },
);
const o = await d.page.evaluate(() => {
  const g = __game,
    p = g.player,
    out = {};
  g.frame = () => {};
  g.resume?.();
  duel(
    g.story.actors.find((q) => q.def.foe),
    false,
  );
  const F = g.world.fight;
  g.world.cat.away = true;
  Math.random = () => 0.5;
  AUTO = { react: 'hurt' };
  until('command');
  const one = (fx, hp = 5000, turns = 1) => {
    for (const f of g.world.living) {
      f.maxHp = f.hp = 1e5;
      f.recover();
      f.steady(1e9);
      f.choose = () => ({ name: '試し', kind: 'swing', dmg: 20, beats: [0.8], poses: ['straight'], heavy: false });
    }
    p.maxHp = 1e4;
    p.hp = hp;
    p.fury = 0;
    p.mine.fx = fx;
    p.lives = fx.revive ? 1 : 0;
    const f = F.target,
      was = f.hp,
      take = f.takeHit;
    let hits = 0,
      foe = 0;
    f.takeHit = function (h) {
      if (h.dmg > 0) hits++;
      return take.call(this, h);
    };
    // 相手の番が来るまで、turns 回まで続ける
    for (let i = 0; i < turns && (hp > 1 || p.lives); i++) {
      const n = F.rounds;
      F.choose({ kind: 'attack' });
      run(40, () => {
        if (F.actor) foe++;
        return F.rounds > n && F.phase === 'command';
      });
    }
    f.takeHit = take;
    return {
      hp: p.hp,
      dealt: was - f.hp,
      hits,
      fury: p.fury,
      foe,
      lives: p.lives,
      down: p.isDown,
      live: g.world.living.length,
    };
  };
  out.plain = one({});
  out.four = one({}, 5000, 4);
  out.fury = one({ fury: 2 });
  out.twin = one({ twin: 1 });
  out.leech = one({ leech: 0.3 });
  out.steal = one({ steal: 0.02 });
  out.thorns = one({ thorns: 20 }, 5000, 4);
  out.rage = one({ rage: 1 });
  out.again = one({ again: 1 }, 5000, 4);
  out.revive = one({ revive: 0.5 }, 1, 6);
  out.exec = one({ exec: 1 });
  return out;
});
const { plain: q } = o,
  bad = Object.entries({
    闘気倍増: o.fury.fury > q.fury * 2.5,
    二連撃: o.twin.hits === q.hits + 1 && o.twin.dealt > q.dealt * 1.5,
    体力吸収: o.leech.hp > q.hp + 5,
    体力強奪: o.steal.dealt > q.dealt + 300 && o.steal.hp > q.hp + 300,
    反射: o.thorns.dealt > o.four.dealt + 50,
    逆境: o.rage.dealt > q.dealt * 1.7,
    連続行動: o.again.foe === 0 && o.four.foe > 0,
    不死鳥: o.revive.hp > 3000 && o.revive.lives === 0 && !o.revive.down,
    一撃必殺: o.exec.live < q.live || o.exec.dealt > 9e4,
    エラーなし: !d.errors.length,
  }).filter(([, ok]) => !ok);
console.log(
  bad.length ? `NG ${bad.map(([k]) => k).join('・')}\n${JSON.stringify(o)}\n${d.errors.join()}` : 'OK 特殊効果',
);
await d.browser.close();
s.stop();
process.exit(bad.length ? 1 : 0);

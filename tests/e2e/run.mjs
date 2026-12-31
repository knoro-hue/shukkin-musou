/**
 * 実タッチによる通し確認。
 *   npm run build && npm run test:e2e            場面ごとに並列で確認
 *   npm run test:e2e -- full                     初日の朝から翌週の朝まで通し（働く／殴る の2通り）
 */
import { freshSave, phone, runAt, serve, sleep, SHOTS } from './lib.mjs';
import { play } from './bot.mjs';

const args = process.argv.slice(2),
  full = args.includes('full'),
  only = args.filter((a) => a !== 'full');
const s = await serve();
let bad = 0;
const report = (name, ok, info = '') => {
  if (!ok) bad++;
  console.log(`${ok ? 'OK  ' : 'NG  '} ${name} ${info}`);
};
const brief = (r) =>
  JSON.stringify({
    sec: r.sec && +r.sec.toFixed(0),
    deaths: r.deaths,
    minHp: r.minHp,
    oob: r.oob,
    foes: r.maxFoes,
    talks: r.talks,
    why: r.why,
  });
const pass = (r) => r.ok && !r.oob && r.maxFoes <= 5;
const sum = (d) =>
  d.page.evaluate(() =>
    JSON.stringify({ day: __game.life.day, pay: __game.life.pay, rating: __game.life.rating, sum: __game.life.sum }),
  );

// GPU の無い検査機では後処理が重く、自動操縦の反応が遅れて負ける。実機でコマ落ちしたときに切り替わる「軽い画質」で遊ぶ（最高画質は checks.mjs で確認）
const light = (d) => d.page.evaluate(() => __game.display.setParts({ human: 1, art: 1, field: 1, town: 1 }));
if (full) {
  const go = async (name, how) => {
    const d = await phone(s.url, { save: null });
    await light(d);
    await sleep(400);
    await d.button('[data-a=new]');
    await sleep(500);
    await d.button('[data-a=go]');
    const r = await play(d, {
      until: () => __game.life.day === 8 && __game.mode === 'play',
      maxSec: 560,
      how,
      log: (t) => console.log('  ', name, t),
    });
    await d.page.screenshot({ path: `${SHOTS}full-${how}.png` });
    report(name, pass(r) && !d.errors.length, brief(r) + (await sum(d)) + d.errors.join());
    await d.browser.close();
  };
  await Promise.all([go('初日の通し・働く', 'work'), go('初日の通し・殴る', 'punch')]);
} else {
  const desk = { phase: 'desk' },
    as = (hero, l = desk) => ({ ...l, hero }),
    trained = { ...desk, skill: { work: 0, talk: 0, power: 0, tough: 3 } },
    B = { hp: 130 },
    eve = { evening: true, clock: 1085 },
    leave = { phase: 'leave', slot: 3 },
    anger = (id) => `__game.enrage(__game.story.actor('${id}'))`,
    D = [-3.6, -6.5, 0];
  const calm = () => __game.mode === 'play' && !__game.fighting;
  // [名前, 保存, 終わりの条件, 選び方, 最初にすること]
  const seg = [
    ['通勤・駅から会社まで', runAt(0, [0, 6.5, 0]), () => __game.def.id === 'office' && __game.mode === 'play'],
    ['2階から自席へ', runAt(0, [-178, -132.7, 1.57]), () => __game.life.phase === 'job'],
    [
      '一日の仕事・引き受ける',
      runAt(2, D, desk),
      () => __game.life.phase === 'leave' && __game.mode === 'play' && __game.life.sum.jobs + __game.life.sum.fail >= 1,
    ],
    [
      '一日の仕事・断る',
      runAt(2, D, { ...desk, seed: 8 }),
      () => __game.life.sum.refuse === 1 && __game.life.phase === 'leave',
      'refuse',
    ],
    [
      '依頼に来た上司を殴る',
      runAt(2, D, { ...desk, seed: 12, absent: ['M', 'C', 'G'] }),
      () => __game.life.sum.punch >= 1 && __game.life.slot >= 1 && __game.mode === 'play',
      'punch',
    ],
    [
      '同僚を殴る',
      runAt(2, D, desk),
      () => __game.life.sum.mate >= 1 && __game.mode === 'play' && !__game.fighting,
      'work',
      anger('tamura'),
    ],
    [
      'エグゼクティブ・オフィサー 松浦戦・情野',
      runAt(2, D, as('fumiriya', trained), B),
      () => __game.life.absent.includes('M') && __game.mode === 'play',
      'work',
      anger('M'),
    ],
    [
      'エグゼクティブ・オフィサー 尾崎戦・野呂',
      runAt(2, D, as('fumiriya', trained), B),
      () => __game.life.absent.includes('C') && __game.mode === 'play',
      'work',
      anger('C'),
    ],
    [
      'エグゼクティブ・オフィサー 佐久間戦・藤原',
      runAt(2, D, as('shibu', trained), B),
      () => __game.life.absent.includes('G') && __game.mode === 'play',
      'work',
      anger('G'),
    ],
    [
      '街の困った人を殴る・上間',
      runAt(0, [-6, -40, 0], { hero: 'shibu' }),
      () => __game.life.sum.street >= 1 && __game.mode === 'play',
      'work',
      "(()=>{const a=__game.story.actors.find((q)=>q.def.foe==='jerk');__game.enrage(a);})()",
    ],
    [
      '取り立て屋を追い払う',
      runAt(0, [0, 6, 0], { debt: 90000, dueDay: 2, repelled: 2 }),
      () => __game.life.repelled === 3 && __game.mode === 'play' && !__game.fighting,
      'punch',
    ],
    [
      '取り立て屋に返済',
      runAt(0, [0, 6, 0], { debt: 30000, dueDay: 2 }),
      () => __game.life.debt === 0 && __game.life.money === 20000 && __game.mode === 'play',
      'pay',
    ],
    [
      '社長室へ届ける',
      runAt(2, D, desk),
      () => __game.life.sum.jobs + __game.life.sum.fail >= 1 && __game.mode === 'play',
      'work',
      "(()=>{const g=__game;g.life.phase='job';g.job={id:'approve',by:'morishita',to:'president',kind:'errand',title:'決裁書',great:'a',ok:'b',fail:'c'}})()",
    ],
    [
      '名前の無い社員を殴る',
      runAt(2, [9.1, -9, 0], desk),
      () => __game.life.sum.mate >= 1 && !__game.fighting && __game.mode === 'play',
      'punch',
      '(()=>{const g=__game;g.punchWalker(g.world.stage.takeWalker(9.1,-9,2.4))})()',
    ],
    [
      '残業を頼む上司を殴り倒して帰る',
      runAt(2, [0, -4, 3.14], leave, eve),
      () =>
        __game.life.day === 8 &&
        __game.mode === 'play' &&
        __game.life.sum.punch === 1 &&
        __game.life.sum.overtime === 0,
      'punch',
      "(()=>{const g=__game;g.life.ask='kawabe';g.askOvertime('kawabe')})()",
    ],
    [
      '残業を頼む幹部Mを殴り倒す',
      runAt(2, [0, -4, 3.14], { ...leave, skill: trained.skill }, { ...eve, ...B }),
      () =>
        __game.life.absent.includes('M') && __game.life.ask === null && __game.mode === 'play' && __game.door !== null,
      'punch',
      "(()=>{const g=__game;g.life.ask='M';g.askOvertime('M')})()",
    ],
    [
      '退勤から週末をはさんで翌週の月曜へ',
      runAt(2, [0, -4, 3.14], { ...leave, day: 5 }, eve),
      () =>
        __game.life.day === 8 && __game.mode === 'play' && __game.def.id === 'akiba' && __game.life.skill.tough === 1,
    ],
    [
      '自宅を歩いてベッドへ、週末から翌週へ',
      runAt(0, [0, 6, 0], { phase: 'home', day: 15 }, eve),
      () => __game.life.day === 22 && __game.mode === 'play' && __game.def.id === 'akiba',
    ],
    [
      '退勤・会社から駅、翌朝へ',
      runAt(2, [0, -4, 3.14], leave, eve),
      () => __game.life.day === 8 && __game.mode === 'play',
    ],
    [
      '365日目・幹部H戦から総決算',
      runAt(2, [0, -3, 3.14], { ...leave, day: 365 }, eve),
      () => __game.mode === 'result',
    ],
  ].filter(([n]) => !only.length || only.some((o) => n.includes(o)));
  void calm;
  const work = async () => {
    for (let q; (q = seg.shift());) {
      const [name, save, until, how, first] = q,
        d = await phone(s.url, { save: freshSave(save) });
      try {
        await light(d);
        await sleep(400);
        await d.button('[data-a=cont]');
        await d.page.waitForFunction(() => __game.mode === 'play');
        if (first) {
          await sleep(500);
          await d.page.evaluate(first);
        }
        const r = await play(d, { until, how, maxSec: 320 });
        report(name, pass(r) && !d.errors.length, brief(r) + d.errors.slice(0, 3).join());
        if (!r.ok) await d.page.screenshot({ path: `${SHOTS}seg-${name}.png` });
      } catch (e) {
        report(name, false, e.message.split('\n')[0]);
      }
      await d.browser.close();
    }
  };
  await Promise.all((process.env.ONE ? [1] : [1, 2, 3, 4]).map(work));
}
s.stop();
process.exit(bad ? 1 : 0);

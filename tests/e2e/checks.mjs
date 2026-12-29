/** 表示・タッチ・保存・終盤の確認。npm run build && npm run test:checks */
import { chromium } from 'playwright';
import { AsyncLocalStorage } from 'node:async_hooks';
import { freshSave, life, phone as launch, runAt, serve, sleep, SHOTS } from './lib.mjs';

const s = await serve();
/** 実行中の組が開いた端末。途中で失敗しても閉じて、残りの組を遅くしない */
const mine = new AsyncLocalStorage();
const phone = async (...a) => {
  const d = await launch(...a);
  mine.getStore()?.push(d);
  return d;
};
let bad = 0;
const ok = (name, v, info = '') => {
  if (!v) bad++;
  console.log(`${v ? 'OK  ' : 'NG  '} ${name} ${v ? '' : info}`);
};
const open = async (run, o = {}) => {
  const d = await phone(s.url, { save: freshSave(run, o.tut ?? true), ...o });
  if (run) {
    // 描画チップの無い検査機では、起動に10秒以上かかることがある
    await d.page.waitForSelector('[data-a=cont]', { timeout: 40000 });
    await sleep(350);
    await d.button('[data-a=cont]');
    await d.page.waitForFunction(() => __game.mode !== 'title');
    await sleep(250);
  }
  return d;
};
const mode = (d, m, t = 8000) => d.page.waitForFunction((m) => __game.mode === m, m, { timeout: t });
/** 会話を送る。選択肢では n 番を選ぶ */
const chat = async (d, n = 0, until = () => __game.mode !== 'talk') => {
  for (let i = 0; i < 40 && !(await d.page.evaluate(until)); i++) {
    if ((await d.page.evaluate(() => __game.mode)) !== 'talk') {
      await sleep(100);
      continue;
    }
    const ask = await d.page.evaluate(() => __game.story.step?.k === 'ask');
    if (ask) await d.button(`#talk [data-c="${n}"]`).catch(() => {});
    else await d.touch.tap(d.w / 2, d.h * 0.4);
    await sleep(130);
  }
};
const LAYOUT = () => {
  const S = __game.screen,
    root = { width: S.w, height: S.h },
    box = (e) => {
      const r = e.getBoundingClientRect(),
        o = document.getElementById('app').getBoundingClientRect();
      return S.turned
        ? {
            left: innerHeight - r.bottom,
            right: innerHeight - r.top,
            top: r.left,
            bottom: r.right,
            width: r.height,
            height: r.width,
          }
        : {
            left: r.left - o.left,
            right: r.right - o.left,
            top: r.top - o.top,
            bottom: r.bottom - o.top,
            width: r.width,
            height: r.height,
          };
    },
    scroll = (e) => {
      const m = e.closest('.scroller') ?? e.closest('.sheet > .main, #cmd .rows');
      return !!m && m.scrollHeight > m.clientHeight + 1;
    },
    out = [],
    vis = (e) => {
      const c = getComputedStyle(e);
      return e.offsetParent !== null && c.visibility !== 'hidden' && +c.opacity > 0.05;
    };
  const btns = [...document.querySelectorAll('#app button')].filter(vis),
    sheet = document.querySelector('.sheet');
  const use = btns
    .filter((b) => !sheet || sheet.contains(b))
    .map((b) => {
      const r = box(b),
        m = b.closest('.rows, .scroller, .sheet > .main');
      // 送れる一覧では、見えている分だけを比べる
      if (m) {
        const q = box(m);
        r.top = Math.max(r.top, q.top);
        r.bottom = Math.max(r.top, Math.min(r.bottom, q.bottom));
      }
      return { b, r, seen: r.bottom - r.top > 1 };
    })
    .filter((q) => q.seen || !q.b.closest('.rows, .scroller, .sheet > .main'));
  for (const { b, r } of use) {
    const n = b.textContent.trim() || b.id;
    if (r.left < -0.5 || r.right > root.width + 0.5 || (!scroll(b) && (r.top < -0.5 || r.bottom > root.height + 0.5)))
      out.push(`はみ出し:${n}`);
    // 見た目より広く押せるボタンは、広げた分（::after）を足して測る
    const more = parseFloat(getComputedStyle(b, '::after').top) || 0;
    if (r.height + Math.max(0, -more) + (more < 0 ? 2 : 0) < 43) out.push(`小さい:${n}`);
    if (b.matches('.btn') && b.textContent.trim() && b.scrollWidth > b.clientWidth + 1) out.push(`文字あふれ:${n}`);
  }
  const near = (a, c) =>
    a.b.matches('.act') && c.b.matches('.act')
      ? Math.hypot(
          (a.r.left + a.r.right - c.r.left - c.r.right) / 2,
          (a.r.top + a.r.bottom - c.r.top - c.r.bottom) / 2,
        ) <
        (a.r.width + c.r.width) / 2
      : true; // 丸いボタンは中心の間隔で見る
  use.forEach((a, i) =>
    use.slice(i + 1).forEach((c) => {
      if (
        near(a, c) &&
        a.r.left < c.r.right - 4 &&
        c.r.left < a.r.right - 4 &&
        a.r.top < c.r.bottom - 2 &&
        c.r.top < a.r.bottom - 2
      )
        out.push(`重なり:${a.b.textContent.trim()}/${c.b.textContent.trim()}`);
    }),
  );
  const w = document.createTreeWalker(document.getElementById('app'), NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const e = w.currentNode.parentElement,
      t = w.currentNode.textContent.trim();
    if (!t || !vis(e)) continue;
    const f = parseFloat(getComputedStyle(e).fontSize),
      r = box(e);
    if (f < 13.99) out.push(`文字${f}px:${t}`);
    if (
      r.width &&
      !e.closest('#cut,.pop,#logo') &&
      !scroll(e) &&
      (r.left < -2 || r.right > root.width + 2 || r.top < -2 || r.bottom > root.height + 2)
    )
      out.push(`文字切れ:${t}`);
  }
  if (document.documentElement.scrollHeight > innerHeight + 1 || document.documentElement.scrollWidth > innerWidth + 1)
    out.push('スクロール発生');
  return out;
};

const groups = {
  ...Object.fromEntries(
    [
      [390, 664],
      [430, 932],
      [375, 667],
      [360, 780],
    ].map(([w, h]) => [
      `表示 ${w}x${h}`,
      async (n) => {
        const d = await open(null, { w, h, ratio: 0.5, tut: false }),
          look = async (k) => {
            await sleep(350);
            const r = await d.page.evaluate(LAYOUT);
            // 人物が縦や横につぶれていないか：カメラの縦横比と画面の比をくらべる
            const off = await d.page.evaluate(
              () => Math.abs(__game.world.cam.cam.aspect / (__game.screen.w / __game.screen.h) - 1) > 0.01,
            );
            if (off) r.push('縦横比がずれている');
            ok(`${n} ${k}`, !r.length, r.join(' / '));
            await d.page.screenshot({ path: `${SHOTS}ui-${w}x${h}-${k}.png` });
          };
        await look('title');
        await d.button('[data-a=set]');
        await look('settings');
        await d.button('[data-a=leftHand]');
        await sleep(300);
        await d.button('[data-a=leftHand]');
        await sleep(300);
        await d.button('[data-a=back]');
        await sleep(300);
        await d.button('[data-a=roster]');
        await look('roster');
        await d.button('[data-a=back]');
        await sleep(300);
        await d.button('[data-a=new]');
        await sleep(500);
        await look('hero');
        const wearing = (id) => d.page.waitForFunction((id) => __game.player.model.body?.id === id, id);
        for (const h of ['fumiriya', 'shibu', 'shino']) {
          await d.button(`[data-a=vrm-${h}]`);
          await wearing(h);
          if (h !== 'shino') await look(`hero-${h}`);
        }
        // 続けて選んでも、最後に選んだ1体だけになる
        for (const h of ['shino', 'fumiriya', 'shibu', 'shino']) {
          await d.page.waitForSelector(`[data-a=vrm-${h}]`);
          await sleep(80);
          await d.page.evaluate((h) => document.querySelector(`[data-a=vrm-${h}]`).click(), h);
        }
        await wearing('shino');
        ok(
          `${n} 主人公を選べる`,
          await d.page.evaluate(() => __game.life.hero === 'shino' && __game.player.hero === 'shino'),
        );
        await d.button('[data-a=harisen]');
        await sleep(300);
        await look('hero-mix-arms');
        await d.button('[data-a=tab-wear]');
        await sleep(200);
        await d.button('[data-a=tweed]');
        await d.page.waitForFunction(() => __game.player.outfit === 'tweed');
        await look('hero-mix');
        await d.button('[data-a=tab-color]');
        await sleep(200);
        // パレットの右上（いちばん濃く明るい色）と、色みの帯のまん中（水色）
        const press = (at, x, y) =>
          d.page.evaluate(
            ([at, x, y]) => {
              const m = document.querySelector(at),
                o = { bubbles: true, pointerId: 1 };
              for (const n of ['pointerdown', 'pointerup']) {
                const e = new PointerEvent(n, o);
                Object.defineProperties(e, {
                  offsetX: { value: m.clientWidth * x },
                  offsetY: { value: m.clientHeight * y },
                });
                m.dispatchEvent(e);
              }
            },
            [at, x, y],
          );
        await d.button('.palette [data-p=coat]');
        await press('.palette .hue', 0.5, 0.5);
        await press('.palette .pad', 1, 0);
        ok(
          `${n} パレットで選んだ色が服に付く`,
          await d.page.evaluate(
            () => __game.style.colors.coat === '#00ffff' && __game.player.model.toon.userData.coat.w > 0,
          ),
        );
        await look('hero-mix-color');
        await d.button('[data-a=tab-cat]');
        await sleep(200);
        await look('hero-mix-cat');
        await d.button('[data-a=go]');
        await mode(d, 'talk');
        ok(
          `${n} 主人公・武器・服装を別々に選べ、属性は武器で決まる`,
          await d.page.evaluate(() => {
            const l = __game.life;
            return [l.hero, l.gear, l.element, l.outfit, l.owned.length].join() === 'shino,harisen,water,tweed,2';
          }),
        );
        await sleep(300);
        await d.page.waitForFunction(() => document.getElementById('talk').classList.contains('full'));
        await look('talk');
        await chat(d, 0, () => __game.story.step?.k === 'ask');
        await d.page.waitForFunction(() => document.getElementById('talk').classList.contains('full'));
        await look('choice');
        await d.button('#talk [data-c="1"]');
        await chat(d);
        await sleep(200);
        await d.page.waitForFunction(() => __game.tutorial.active, null, { timeout: 15000 });
        await sleep(600);
        ok(`${n} 会話から練習へ進む`, await d.page.evaluate(() => __game.mode === 'play' && __game.tutorial.active));
        await look('tutorial');
        await d.button('#skip');
        await d.page.waitForFunction(() => __game.mode === 'play' && !__game.battle);
        await sleep(700);
        await look('walk');
        await d.page.evaluate(() => {
          const g = __game;
          freeze(true);
          duel(
            g.story.actors.find((q) => q.def.foe === 'jerk'),
            false,
          );
          g.player.gauge = 100;
          until('command');
          run(0.6);
          g.world.stats.maxCombo = 32;
          for (let i = 0; i < 12; i++) g.world.addCombo();
        });
        await look('battle');
        const b = await d.page.evaluate(() =>
          [...document.querySelectorAll('#cmd .grid2 button')].map((e) => [e.offsetWidth, e.offsetHeight]),
        );
        ok(`${n} 命令のボタン寸法`, b.length === 6 && b.every(([w, h]) => w >= 100 && h >= 44 && h <= 48), JSON.stringify(b));
        for (const k of ['tech', 'item']) {
          if (k === 'tech') await d.page.evaluate(() => (__game.player.mine = { ...__game.player.mine, rank: 30 }));
          await d.page.evaluate(() => (run(0.1), __game.ui.update(0.1)));
          await d.button(`#cmd [data-k=${k}]`);
          await look(`battle-${k}`);
          if (k === 'tech') {
            // 覚えた技は、なぞらなくても全部見えて選べる
            const L = await d.page.evaluate(() => {
              const at = (e) => e.getBoundingClientRect(),
                a = document.getElementById('app').getBoundingClientRect(),
                p = document.querySelector('#pause')?.getBoundingClientRect();
              return [...document.querySelectorAll('#cmd .row')].map((e) => {
                const r = at(e),
                  hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
                return [
                  r.top >= a.top && r.bottom <= a.bottom && r.left >= a.left && r.right <= a.right,
                  e.contains(hit),
                  Math.min(e.offsetHeight, e.offsetWidth) >= 43,
                  !p || r.top >= p.bottom || r.left >= p.right || r.right <= p.left || r.bottom <= p.top,
                ].every(Boolean);
              });
            });
            ok(`${n} 技が一画面に並び、どれも押せる`, L.length >= 5 && L.every(Boolean), L.join());
          }
          await d.button('#cmd [data-k=back]');
          await sleep(150);
        }
        // 最初の一手で倒しきると、相手の番が来ない
        await d.page.evaluate(() => {
          for (const f of __game.world.living) f.maxHp = f.hp = 1e5;
        });
        await d.button('#cmd [data-k=attack]');
        ok(
          `${n} 攻撃を選ぶと、命令が消えて技が出る`,
          await d.page.evaluate(
            () =>
              run(3, () => __game.world.fight.phase === 'attack') &&
              document.getElementById('cmd').classList.contains('hide'),
          ),
        );
        await d.page.evaluate(() => run(0.6));
        await look('battle-attack');
        ok(`${n} 敵の番が来る`, await d.page.evaluate(() => until('defend')));
        await look('battle-defend');
        await d.page.evaluate(() => {
          freeze(false);
          kill();
        });
        await d.page.waitForSelector('.spoils');
        await sleep(2000);
        await look('spoils');
        await d.button('[data-a=ok]');
        await d.page.waitForFunction(() => __game.mode === 'play' && !__game.battle);
        await sleep(400);
        await d.button('#pause');
        await look('pause');
        await d.button('[data-a=mv]');
        await look('moves');
        await d.button('[data-a=back]');
        await sleep(300);
        await d.button('[data-a=wear]');
        await look('wear');
        await d.button('[data-a=three]');
        await d.page.waitForFunction(() => __game.player.outfit === 'three');
        await sleep(300);
        await d.button('[data-a=back]');
        await sleep(300);
        await d.button('[data-a=mark]');
        await look('mark');
        ok(
          `${n} 属性の説明が6つ出る`,
          await d.page.evaluate(() => document.querySelectorAll('.grid.one .item .mark').length === 6),
        );
        await d.button('[data-a=back]');
        await sleep(300);
        await d.button('[data-a=arm]');
        await look('carry');
        await d.button('[data-a=back]');
        await sleep(300);
        await d.button('[data-a=hair]');
        await look('hair');
        await d.button('[data-a=back]');
        await sleep(300);
        await d.button('[data-a=q]');
        await look('status');
        await d.button('[data-a=back]');
        await sleep(300);
        await d.button('[data-a=help]');
        await look('help');
        await d.button('[data-a=back]');
        await sleep(300);
        await d.button('[data-a=res]');
        await sleep(200);
        await d.page.evaluate(() => {
          const g = __game;
          g.life.phase = 'desk';
          g.loadStage('office');
          g.enter([-3.6, -6, 0], 100, 40);
          g.job = { id: 'x', by: 'kawabe', kind: 'desk', title: '一円合わない予算表' };
          g.startFocus('job');
        });
        await sleep(500);
        await look('focus');
        await d.page.evaluate(() => {
          const g = __game;
          g.focus = null;
          g.ui.focus(null);
          g.stand();
          g.job = null;
          g.begin();
          g.outcome('punch');
        });
        await look('report');
        await d.page.evaluate(() => {
          __game.player.state = 'fight';
          __game.player.receive(999, 0, 0, false);
        });
        await d.page.waitForFunction(() => __game.ui.menuOpen);
        await look('gameover');
        await d.page.evaluate(() => {
          const g = __game;
          for (const k of ['great', 'refuse', 'punch', 'late', 'mate', 'overtime']) g.outcome(k);
          g.life.day = 212;
          Object.assign(g.life, { money: 34567, debt: 98700 });
          g.goHome();
          g.life.bill = { label: '壊した備品の弁償', text: '総務から請求書が届いた。心当たりはある。', cost: 99000 };
          g.night();
        });
        await sleep(3200);
        await look('bill');
        await d.button('[data-a=p]');
        await sleep(3300);
        ok(
          `${n} 帰宅すると部屋を歩ける`,
          await d.page.evaluate(() => __game.mode === 'play' && __game.def.id === 'home' && !__game.ui.menuOpen),
        );
        await look('home');
        await d.page.evaluate(() => __game.use('bed'));
        await look('bed');
        await d.button('[data-a=back]');
        await d.page.evaluate(() => __game.use('sofa'));
        await sleep(300);
        await look('day');
        await d.page.evaluate(() => {
          __game.life.money = 70000;
        });
        await d.button('[data-a=study]');
        await look('study');
        await d.button('[data-a=power]');
        await sleep(300);
        const g1 = await d.page.evaluate(() =>
          [__game.life.skill.power, __game.player.power.toFixed(3), __game.life.money].join(),
        );
        // 鍛えた 1.08 倍に、途中で着替えた三つ揃いの 1.15 倍、はじめからはめてある剛力の魔晶石の 1.15 倍と、レベルの分が掛かる
        const up = await d.page.evaluate(() => 1 + 0.025 * (__game.life.lv - 1));
        ok(`${n} 腕力を鍛えられる`, g1 === `1,${(1.08 * 1.15 * 1.15 * up).toFixed(3)},64000`, g1);
        await d.button('[data-a=back]');
        await sleep(300);
        await d.button('[data-a=shop]');
        await look('shop');
        await d.button('[data-a=rulers]');
        await sleep(400);
        await d.button('[data-a=repay]');
        await sleep(400);
        const g2 = await d.page.evaluate(() => [__game.life.gear, __game.life.money, __game.life.debt].join());
        ok(`${n} 武器の購入と返済`, g2.startsWith('rulers,0,'), g2);
        await sleep(2600);
        await d.button('[data-a=back]');
        await sleep(300);
        await d.page.evaluate(() => {
          const g = __game;
          Object.assign(g.world.stats, {
            kills: 128,
            maxCombo: 47,
            damageCost: 13456800,
            time: 9412,
            bossTimes: { M: 45.2, C: 71, G: 50, H: 130 },
          });
          g.life.day = 6;
          g.life.rest = null;
          g.life.money = 3000;
          g.goHome();
        });
        await sleep(500);
        await look('holiday');
        await d.button('[data-a=outing]');
        await sleep(300);
        ok(
          `${n} お金が足りない遊びは選べない`,
          await d.page.evaluate(() => __game.life.rest === null && __game.life.money === 3000),
        );
        await d.button('[data-a=sport]');
        await sleep(2200);
        await look('holiday-night');
        ok(
          `${n} 休日に能力が上がる`,
          await d.page.evaluate(
            () => __game.life.rest === 'sport' && __game.life.skill.power === 2 && __game.mode === 'play',
          ),
        );
        await d.page.evaluate(() => {
          const g = __game;
          Object.assign(g.life, { day: 365, pay: 1234567, money: 12345678 });
          g.yearEnd();
        });
        await sleep(500);
        await look('result');
        ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
        await d.browser.close();
      },
    ]),
  ),

  ...Object.fromEntries(
    [
      ['タッチ', {}],
      ['タッチ・横倒し', { w: 844, h: 390 }],
    ].map(([title, size]) => [
      title,
      async (n) => {
        const d = await open(runAt(0, [0, -8, 0]), size);
        const T = d.touch,
          W = d.w,
          H = d.h,
          get = (f, a) => d.page.evaluate(f, a),
          at = () => get(() => [__game.player.x, __game.player.z, __game.world.cam.yaw, __game.input.move.mag]);
        await get(() => {
          __game.story.near = () => null;
          __game.story.inReach = () => null;
          __game.world.stage.takeWalker = () => null;
        });
        // 左：移動
        const a = await at();
        await d.stick.to(0, -1);
        await sleep(400);
        const b = await at();
        await sleep(200);
        const c = await at();
        ok(`${n} 左を倒すと歩き、止めても進み続ける`, b[1] < a[1] - 0.8 && c[1] < b[1] - 0.5, [a, b, c].join());
        // 右：歩きながら別の指で見回す
        const eye = async () => {
          const e0 = await at();
          await T.down(W * 0.5, H * 0.45, 2);
          for (const x of [40, 80, 120, 150]) await T.move(W * 0.5 + x, H * 0.45, 2);
          await T.up(2);
          await sleep(150);
          return [e0, await at()];
        };
        const [w0, w1] = await eye();
        ok(`${n} 歩きながら、別の指で見回せる`, w0[2] - w1[2] > 0.8 && w1[3] > 0.9, JSON.stringify([w0, w1]));
        await d.stick.off();
        await sleep(300);
        ok(`${n} 離したら止まる`, (await at())[3] === 0);
        const [e0, e1] = await eye();
        ok(
          `${n} 右側をなぞると、動かずに見回せる`,
          e0[2] - e1[2] > 0.8 && Math.hypot(e0[0] - e1[0], e0[1] - e1[1]) < 0.05,
          JSON.stringify([e0, e1]),
        );
        // 指が残らない
        await d.stick.to(1, 0);
        await T.move(W * 0.95, H * 0.5);
        await T.up();
        d.stick.held = false;
        await sleep(60);
        ok(`${n} 右へはみ出して離しても残らない`, (await at())[3] === 0);
        await d.stick.to(0, -1);
        await T.cancel();
        d.stick.held = false;
        await sleep(60);
        ok(`${n} 指の取り上げで残らない`, await get(() => !__game.input.stick.active));

        // 戦い：命令を選ぶ
        await get(() => {
          const g = __game,
            f = duel(
              g.story.actors.find((q) => q.def.foe === 'jerk'),
              false,
            )[0];
          for (const q of g.world.living) q.hp = q.maxHp = 1e6;
          g.player.maxHp = g.player.hp = 1e6;
          g.world.cat.away = true;
        });
        const phase = (p) => d.page.waitForFunction((p) => __game.world.fight.phase === p, p, { timeout: 30000 });
        await phase('command');
        const t0 = await get(
          () => __game.world.fight.target.name + __game.world.foes.indexOf(__game.world.fight.target),
        );
        await d.button('#cmd [data-k=aim]');
        await sleep(120);
        const t1 = await get(
          () => __game.world.fight.target.name + __game.world.foes.indexOf(__game.world.fight.target),
        );
        ok(`${n} 狙う相手を替えられる`, t0 !== t1, t0 + t1);
        await d.button('#cmd [data-k=attack]');
        // 選んだ後は、画面を連打しても威力も流れも変わらない
        await phase('attack');
        const before = await get(() => __game.world.fight.rounds);
        for (let i = 0; i < 6; i++) await T.tap(W * 0.5, H * 0.4);
        await phase('defend');
        ok(`${n} 命令の後は、押さなくても手番が進む`, (await get(() => __game.world.fight.rounds)) === before);
        // 技の一覧はなぞって送れ、離した所で選ぶ
        await phase('command');
        await get(() => (__game.player.gauge = 100));
        await d.button('#cmd [data-k=tech]');
        await sleep(150);
        const [x, y] = await get(() => {
          const s = __game.screen,
            r = document.querySelector('#cmd [data-k=t1]').getBoundingClientRect(),
            [x, y] = s.at(r.left + r.width / 2, r.top + r.height / 2);
          return [x, y];
        });
        await T.down(x, y, 4);
        await T.move(x, y - 30, 4);
        await T.up(4);
        await sleep(80);
        const still = await get(() => __game.world.fight.phase);
        await d.button('#cmd [data-k=t1]');
        await d.page.waitForFunction(() => __game.world.fight.phase !== 'command', null, { timeout: 5000 });
        ok(`${n} 技の一覧は、なぞっても選ばれず、押すと出る`, still === 'command', still);
        ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
        await d.browser.close();
      },
    ]),
  ),

  武器の技: async (n) => {
    const d = await open(runAt(0, [-6, -40, 0]));
    const r = await d.page.evaluate(() => {
      const g = __game,
        w = g.world,
        p = g.player,
        out = [],
        slow = {};
      g.frame = () => {};
      Math.random = () => 0.5; // 会心が混ざると威力をくらべられない
      duel(
        g.story.actors.find((q) => q.def.foe === 'jerk'),
        false,
      );
      const F = w.fight;
      for (const f of w.living) f.maxHp = f.hp = 1e9;
      for (const f of w.living) {
        f.steady(1e9);
        f.bounce = () => {}; // 壁に当たった痛手を混ぜない
      }
      w.cat.away = true;
      p.maxHp = p.hp = 1e9;
      const has = p.has;
      for (const id of ['fists', 'rulers', 'harisen', 'stapler', 'psy']) {
        p.dropWeapon();
        p.own = id;
        p.draw(true);
        p.has = () => true;
        p.mine = { ...p.mine, rank: 30 };
        p.element = { ...p.element, kind: 'earth' }; // 炎の燃え残りや風の後押しを混ぜない
        const count = (c) => {
          AUTO = { react: 'dodge' };
          until('command');
          p.gauge = 100;
          const f = F.target,
            h0 = f.hp;
          let far = 0,
            moves = [];
          const mv = w.events.move,
            pop = w.events.popup,
            nums = [];
          w.events.popup = (t, x, y, z, k) => (/^dmg/.test(k ?? '') && nums.push(+t), pop(t, x, y, z, k));
          w.events.move = (m, q) => (moves.push(m), mv(m, q));
          const no = act(c);
          w.events.move = mv;
          w.events.popup = pop;
          far = Math.hypot(p.x - 0, p.z - 3.4);
          // 数字は1人に1回だけ。技の締めの爆発（派生能力）は別に出る
          const one = nums.filter((v) => !/^\+/.test(v)).length <= w.living.length;
          return { no, dmg: h0 - f.hp, far, moves, one, nums };
        };
        const S = p.style,
          blow = count({ kind: 'attack' });
        if (blow.no || !(blow.dmg > S.attack.dmg * 0.8)) out.push(`${id} 攻撃 ${JSON.stringify(blow)}`);
        if (!blow.one) out.push(`${id} 攻撃の数字が${blow.nums.length}回`);
        if (blow.far > 0.3) out.push(`${id} 戻らない ${blow.far}`);
        if (F.techs.length !== (id === 'psy' ? 7 : 5)) out.push(`${id} 技が${F.techs.length}種類`);
        for (const [i, m] of S.techs.entries()) {
          const t = count({ kind: 'tech', m });
          if (t.no || t.dmg < m.dmg * m.hits.length * 0.8 || t.far > 0.3)
            out.push(`${id}.${i} ${m.name} ${JSON.stringify(t)}`);
          if (!t.one) out.push(`${id} ${m.name} 数字が${t.nums.length}回`);
        }
      }
      p.has = has;
      return { out, slow };
    });
    ok(`${n} 全武器の攻撃と全ての技が当たり、元の位置へ戻る`, !r.out.length, r.out.join(' / '));
    ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  },

  打撃の姿勢: async (n) => {
    const d = await open(runAt(0, [-6, -40, 0], { hero: 'fumiriya', gear: 'fists', owned: ['fists'] }), {});
    const o = await d.page.evaluate(() => {
      const g = __game;
      g.frame = () => {};
      duel(
        g.story.actors.find((q) => q.def.foe === 'jerk'),
        false,
      );
      const F = g.world.fight,
        p = g.player,
        m = p.model,
        at = (b) => m.bone[b].getWorldPosition(m.group.position.clone());
      for (const f of g.world.living) f.maxHp = f.hp = 1e6;
      p.maxHp = p.hp = 1e4;
      Math.random = () => 0.99;
      until('command');
      for (let i = 0; i < 60; i++) g.tick(1 / 60);
      m.group.updateMatrixWorld(true);
      const feet = [at('footL'), at('footR')],
        leg = at('legL1').distanceTo(at('legL2')) + at('legL2').distanceTo(feet[0]),
        // 腰の高さ（脚の長さに対する割合）と、足首の床からの高さ
        tall = (at('legL1').y - Math.min(feet[0].y, feet[1].y)) / leg,
        float = Math.min(feet[0].y, feet[1].y) - m.sole[0] * m.scale;
      // 突きを4つつなぐ技
      p.gauge = 100;
      F.choose({ kind: 'tech', m: p.style.techs[1] });
      let slip = 0,
        last = null,
        struck = 0;
      // 数字は最後にまとめて出るので、途中の打撃は手応え（graze）で数える
      const reach = [],
        graze = p.graze.bind(p);
      p.graze = (...a) => {
        struck++;
        graze(...a);
      };
      let seen = 0,
        combo = g.world.combo;
      for (let i = 0; i < 400 && (i < 20 || F.phase === 'attack'); i++) {
        g.tick(1 / 60);
        m.group.updateMatrixWorld(true);
        const now = { pose: m.poseName, L: at('footL'), R: at('footR') },
          s = now.L.y < now.R.y ? 'L' : 'R';
        if (last && now.pose === last.pose && /^swing:(lead|straight|body)$/.test(now.pose))
          // 低いままの足だけを見る。踏みかえで持ち上げた足は数えない
          if (Math.max(now[s].y, last[s].y) < m.sole[0] * m.scale + 0.03)
            slip = Math.max(slip, Math.hypot(now[s].x - last[s].x, now[s].z - last[s].z) * 60);
        last = now;
        if (struck !== seen || g.world.combo !== combo) {
          seen = struck;
          combo = g.world.combo;
          const f = F.target;
          reach.push(
            Math.min(
              ...['handL', 'handR', 'footL', 'footR', 'legL2', 'legR2'].map((b) => {
                const v = at(b);
                return (f.x - v.x) * Math.sin(p.dir) + (f.z - v.z) * Math.cos(p.dir);
              }),
            ),
          );
        }
      }
      return { style: p.styleId, tall, float, slip, reach };
    });
    ok(`${n} 構えで腰が落ちない`, o.tall > 0.88, o.tall);
    ok(`${n} 構えで足が浮かない`, Math.abs(o.float) < 0.06, o.float);
    ok(`${n} 突きで足が滑らない`, o.slip < 0.6, o.slip);
    ok(`${n} 当たる瞬間に手足が届く`, o.reach.length > 1 && o.reach.every((v) => v < 0.45), JSON.stringify(o));
    ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  },
  手番の戦い: async (n) => {
    const d = await open(runAt(0, [-6, -40, 0]), {}),
      get = (f, a) => d.page.evaluate(f, a);
    await get(() => {
      const g = __game;
      g.frame = () => {};
      duel(
        g.story.actors.find((q) => q.def.foe === 'jerk'),
        false,
      );
      const F = (window.F = g.world.fight);
      for (const f of g.world.living) f.maxHp = f.hp = 1e6;
      g.world.cat.away = true;
      g.player.maxHp = g.player.hp = 1e4;
      Math.random = () => 0.5;
      void F;
    });
    const o = await get(() => {
      const w = __game.world,
        out = [];
      AUTO = { react: 'dodge' };
      until('command');
      // 予告した順番どおりに番が回る
      const want = F.order(6).map((f) => (f ? w.foes.indexOf(f) : -1)),
        got = [-1];
      F.choose({ kind: 'attack' });
      let was = null,
        n = F.rounds;
      run(60, () => {
        if (F.actor !== was) {
          was = F.actor;
          if (was) got.push(w.foes.indexOf(was));
        }
        if (F.phase === 'command') {
          if (F.rounds > n) {
            n = F.rounds;
            got.push(-1);
          }
          F.choose({ kind: 'attack' });
        }
        return got.length >= 6;
      });
      out.push(want.join(), got.slice(0, 6).join());
      return out;
    });
    ok(`${n} 左の行動順どおりに番が回る`, o[0] === o[1] && o[0].includes('1'), o.join(' | '));
    const g = await get(() => {
      const p = __game.player,
        one = (react, heavy = false, command = 'attack') => {
          AUTO = { react };
          until('command');
          for (const f of __game.world.living)
            (f.recover(),
              f.steady(1e9),
              (f.choose = () => ({ name: '試し', kind: 'swing', dmg: 20, beats: [0.8], poses: ['straight'], heavy })));
          F.choose({ kind: command });
          run(0.05);
          p.hp = 5000;
          p.gauge = 0;
          let foe = null,
            hp = 0;
          run(30, () => {
            if (F.actor && !foe) {
              foe = F.actor;
              hp = foe.hp;
              p.hp = 5000;
              p.gauge = 0;
            }
            if (!foe && F.phase === 'command') F.choose({ kind: command });
            return !!foe && F.actor !== foe;
          });
          const r = { lost: 5000 - p.hp, back: hp - foe.hp, zeal: p.gauge };
          until('command');
          return r;
        };
      return {
        none: one('hurt'),
        dodge: one('dodge'),
        parry: one('parry'),
        guard: one('hurt', false, 'guard'),
      };
    });
    ok(
      `${n} かわせば無傷、受け流せば反撃、何もしなければ痛手`,
      g.none.lost > 10 && g.dodge.lost === 0 && g.parry.lost <= 0 && g.parry.back > 10,
      JSON.stringify(g),
    );
    ok(`${n} 防御で半減`, g.guard.lost > 0 && g.guard.lost < g.none.lost * 0.6, JSON.stringify(g));
    const odds = await get(() => {
      // 防御・構え・大技で、反応の割合が変わる
      AUTO = null;
      const count = (heavy) => {
        const n = { parry: 0, dodge: 0, hurt: 0 };
        for (let i = 0; i < 4000; i++) {
          Math.random = () => (i + 0.5) / 4000;
          n[F.react({ heavy })]++;
        }
        return n;
      };
      F.guarding = false;
      const a = count(false),
        b = count(true);
      F.guarding = true;
      const c = count(false);
      F.guarding = false;
      Math.random = () => 0.5;
      return { a, b, c };
    });
    ok(
      `${n} 防御すると、かわす・受け流すが出やすい。大技は受け流せない`,
      odds.b.parry === 0 && odds.c.hurt < odds.a.hurt * 0.4 && odds.a.hurt > 2000,
      JSON.stringify(odds),
    );
    const b = await get(() => {
      const w = __game.world,
        out = [];
      AUTO = { react: 'dodge' };
      until('command');
      const f = F.target;
      f.steady(1);
      F.choose({ kind: 'attack' });
      run(20, () => f.broken);
      out.push(f.broken);
      // 崩れた相手は、次の番を立て直しに使う
      let struck = false,
        up = false;
      run(40, () => {
        if (F.actor === f && F.phase === 'defend') struck = true;
        if (F.phase === 'command') F.choose({ kind: 'guard' });
        return (up = !f.broken);
      });
      out.push(up && !struck, f.guard === f.maxGuard);
      until('command');
      const g = __game;
      F.canFlee = false;
      out.push(F.blocked({ kind: 'flee' }) !== '');
      g.player.gauge = 0;
      out.push(F.choose({ kind: 'special' }) !== '', F.choose({ kind: 'tech', m: F.techs[0] }) !== '');
      out.push(F.phase === 'command');
      void w;
      return out;
    });
    ok(`${n} 体勢が崩れると1回休む。できない命令は理由が出る`, b.every(Boolean), b.join());
    const e = await get(async () => {
      F.canFlee = true;
      until('command');
      F.choose({ kind: 'flee' });
      run(0.5);
      await new Promise((q) => setTimeout(q, 1200));
      run(0.5);
      return [__game.mode, !!__game.battle, !!__game.world.fight].join();
    });
    ok(`${n} 逃げると街へ戻る`, e === 'play,false,false', e);
    ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  },

  滑らかさとカメラ: async (n) => {
    const d = await open(runAt(0, [-6, -40, 0]));
    const r = await d.page.evaluate(() => {
      const g = __game,
        w = g.world,
        p = g.player,
        bad = [],
        cams = {},
        Q = [];
      g.frame = () => {};
      duel(
        g.story.actors.find((q) => q.def.foe === 'jerk'),
        false,
      );
      const F = w.fight;
      for (const f of w.living) f.maxHp = f.hp = 1e6;
      p.maxHp = p.hp = 1e6;
      w.cat.away = true;
      AUTO = { react: 'dodge' };
      const bones = () => Object.entries(p.model.bone).filter(([, b]) => b.isObject3D && b.quaternion);
      for (const id of ['fists', 'rulers', 'harisen', 'stapler', 'psy']) {
        p.dropWeapon();
        p.own = id;
        p.draw(true);
        until('command');
        F.choose({ kind: 'attack' });
        let was = null,
          px = p.x,
          pz = p.z,
          max = 0,
          sum = 0,
          k = 0,
          cuts = 0,
          out = 0,
          n = 0,
          name = '',
          leap = 0;
        const cam = w.cam.cam;
        const log = [];
        run(30, () => {
          const B = bones();
          if (was && F.dt > 0)
            for (const [i, [q, b]] of B.entries()) {
              const v = (b.quaternion.angleTo(was[i]) * 180) / Math.PI;
              if (v > max) [max, name] = [v, q];
              sum += v;
              k++;
            }
          was = B.map(([, b]) => b.quaternion.clone());
          const go = Math.hypot(p.x - px, p.z - pz);
          if (go > 0.6 || max > 55) log.push([F.phase, p.blade?.s.clip, go.toFixed(2), max.toFixed(0), name]);
          leap = Math.max(leap, go);
          [px, pz] = [p.x, p.z];
          if (F.director.fresh) cuts++;
          // 主人公か相手のどちらかは、いつも画面の中にいる
          const s = [p, F.target].map((o) => w.cam.project(o.x, 1.1, o.z));
          n++;
          if (!s.some((q) => !q.behind && q.x > 0 && q.x < 1 && q.y > 0 && q.y < 1)) out++;
          return F.actor !== null || (F.phase === 'command' && F.dt > 0);
        });
        cams[id] = [cuts, out / n];
        if (max > 50) bad.push(`${id} ${name} 1コマで${max.toFixed(0)}度`);
        if (leap > 0.75) bad.push(`${id} 1コマで${leap.toFixed(2)}m`);
        if (out / n > 0.04) bad.push(`${id} 画面の外 ${(out / n).toFixed(2)}`);
        if (window.DEBUG) console.log(id, JSON.stringify(log.slice(0, 40)));
        Q.push([id, max.toFixed(0), leap.toFixed(2), n]);
        void cam;
      }
      return { bad, Q };
    });
    console.log('      1コマの最大角度・移動', JSON.stringify(r.Q));
    ok(`${n} 攻撃の間、体も位置も1コマで飛ばず、必ずどちらかが映る`, !r.bad.length, r.bad.join(' / '));
    ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  },

  練習: async (n) => {
    const d = await open(null, { tut: false });
    await d.button('[data-a=new]');
    await sleep(500);
    await d.button('[data-a=go]');
    await mode(d, 'talk');
    await chat(d, 1);
    await d.page.waitForFunction(() => __game.tutorial.active, null, { timeout: 15000 });
    const r = await d.page.evaluate(() => {
      const g = __game,
        seen = [];
      g.frame = () => {};
      const hp = g.player.hp;
      run(150, () => {
        const F = g.world.fight,
          s = g.tutorial.step;
        if (s && seen.at(-1) !== s) seen.push(s);
        if (s && F?.phase === 'command')
          F.choose(s === 'skill' ? { kind: 'tech', m: F.techs[0] } : { kind: s === 'guard' ? 'guard' : 'attack' });
        return !g.tutorial.active;
      });
      return [seen.join(), g.tutorial.active, g.player.hp === hp].join('|');
    });
    ok(`${n} 攻撃→技→防御の順に進み、終わる`, r === 'command,skill,guard|false|true', r);
    ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  },

  必殺技: async (n) => {
    const d = await open(runAt(0, [-6, -40, 0]));
    const r = await d.page.evaluate(() => {
      const g = __game,
        w = g.world,
        p = g.player,
        out = [];
      const f = duel(g.story.actors.find((q) => q.def.foe === 'jerk'))[0],
        F = w.fight;
      g.frame = () => {};
      w.cat.away = true;
      AUTO = { react: 'dodge' };
      const I = g.renderer.info.render;
      let calls = 0,
        tri = 0;
      const go = (each, want = 'solo') => {
        f.maxHp = f.hp = 1e6;
        f.steady(1e9);
        p.hp = p.maxHp;
        until('command');
        p.gauge = 100;
        if (want === 'arte') p.gauge = 200;
        const no = F.choose({ kind: 'special', want });
        run(5, () => !!p.special);
        const name = p.special?.d.name;
        let i = 0,
          hits = 0,
          last = f.hp;
        // 吹き飛んで壁に当たった分（激突）は、技の命中に数えない
        const crash = w.crash;
        w.crash = (...a) => {
          last -= a[2];
          crash.apply(w, a);
        };
        const end = run(17, () => {
          if (!p.special) return true;
          if (i++ % 24 === 0) {
            g.draw();
            calls = Math.max(calls, I.calls);
            tri = Math.max(tri, I.triangles);
          }
          if (f.hp < last) hits++;
          last = f.hp;
          each?.(i);
        });
        w.crash = crash;
        const left = p.gauge;
        run(20, () => F.actor !== null || F.phase === 'command');
        return { no, name, hits, dmg: 1e6 - f.hp, end, left };
      };
      for (const id of ['fists', 'rulers', 'harisen', 'stapler', 'psy']) {
        const L = [];
        for (let k = 0; k < 2; k++) {
          p.dropWeapon();
          p.own = id;
          p.draw(true);
          p.mine = { ...p.mine, rank: 30, nodes: ['arte'] };
          const e = go(null, ['solo', 'arte'][k]);
          L.push(e.name);
          if (
            !e.name ||
            !e.end ||
            e.hits !== 1 ||
            e.dmg < [60, 200][k] ||
            w.realm ||
            p.state !== 'fight' ||
            !w.stage.group.visible
          )
            out.push(`${id} ${JSON.stringify(e)}`);
          if (e.left > 99) out.push(`${id} ゲージが減らない`);
        }
        if (L[0] === L[1]) out.push(`${id} 名前 ${L.join()}`);
      }
      p.own = 'stapler';
      p.dropWeapon();
      p.draw(true);
      let safe = true,
        seen = false;
      go((i) => {
        if (i === 40) {
          const hp = p.hp;
          p.receive(50, f.x, f.z, false);
          safe = p.hp === hp;
        }
        if (w.realm && !seen) {
          seen = true;
          g.setMode('title');
          g.mode = 'play';
        }
      }, 'arte');
      const clean = !w.realm && w.stage.group.visible && !p.special;
      return { out, safe, clean: clean && seen, calls, tri };
    });
    ok(`${n} 必殺と奥義の全10種が出て当たる`, !r.out.length, r.out.join(' / '));
    ok(`${n} 技の間は無敵`, r.safe);
    ok(`${n} 途中で場面が変わっても結界とカメラが残らない`, r.clean);
    ok(`${n} 必殺中の負荷 ${r.calls}回 ${r.tri}`, r.calls <= 200 && r.tri <= 200000);
    ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  },

  強敵の手番: async (n) => {
    // 幹部4人とジョーカーが、持っている技を全て使い、どの技もかわせるか
    const d = await open(runAt(2, [0, -5, 0], { phase: 'desk', day: 5 }, { hp: 100 }));
    const r = await d.page.evaluate(() => {
      const g = __game,
        w = g.world,
        p = g.player,
        out = {};
      g.frame = () => {};
      for (const id of ['M', 'C', 'G', 'H']) {
        g.dropBattle();
        g.loadStage(id === 'H' ? 'top' : 'office');
        g.enter([0, -5, 0], 100, 0);
        g.begin();
        const f = duel(() => (id === 'H' ? g.challenge() : g.enrage(g.story.actor(id))))[0],
          F = w.fight,
          used = new Set();
        w.cat.away = true;
        p.maxHp = p.hp = 1e6;
        f.steady(1e9);
        AUTO = { react: 'dodge' };
        const scene = (rounds) => {
          const end = F.rounds + rounds;
          return run(200, () => {
            if (F.move) used.add(F.move.name.split('　')[0]);
            for (const o of w.living) if (o !== f && f.alive) o.hp = Math.max(1, o.hp);
            if (F.phase === 'command') F.choose({ kind: 'guard' });
            return F.rounds >= end;
          });
        };
        let done = scene(12);
        f.hp = f.maxHp * (id === 'H' ? 0.495 : 0.37);
        done &&= scene(9);
        if (id === 'H') {
          f.hp = f.maxHp * 0.145;
          f.phase = 2;
          done &&= scene(9);
        }
        out[id] = { used: used.size, names: [...used].join(), lost: 1e6 - p.hp, done, foes: w.living.length };
      }
      return out;
    });
    const want = { M: 3, C: 3, G: 4, H: 6 };
    ok(
      `${n} 幹部が全ての技を使い、番が止まらない`,
      Object.entries(want).every(([k, v]) => r[k].used >= v && r[k].done && r[k].foes <= 5),
      JSON.stringify(r),
    );
    ok(
      `${n} かわせば、どの技でも無傷`,
      Object.values(r).every((q) => q.lost <= 0),
      JSON.stringify(r),
    );
    const s = await d.page.evaluate(() => {
      const g = __game,
        w = g.world,
        p = g.player,
        out = [];
      const on = (id) => {
        g.dropBattle();
        g.boss = null;
        g.loadStage('office');
        g.enter([0, -5, 0], 100, 0);
        g.begin();
        const f = duel(() => g.enrage(g.story.actor(id)))[0];
        w.cat.away = true;
        p.maxHp = p.hp = 1e6;
        f.maxHp = f.hp = 1e6;
        return f;
      };
      // 長田：突進をかわすと崩れる
      const M = on('M');
      AUTO = { react: 'dodge' };
      const pick = M.choose.bind(M);
      M.choose = () => {
        for (;;) {
          const a = pick();
          if (a.kind === 'rush') return a;
        }
      };
      run(30, () => {
        if (w.fight.phase === 'command') w.fight.choose({ kind: 'guard' });
        return M.broken;
      });
      out.push(M.broken);
      // 尾崎：盾の間は通りにくく、崩しの力を重ねると割れる
      const C = on('C');
      C.steady(1e9);
      AUTO = { react: 'dodge' };
      until('command');
      const h = C.hp;
      act({ kind: 'attack' });
      const weak = h - C.hp;
      for (let i = 0; i < 3 && !C.broken; i++) act({ kind: 'attack' });
      out.push(C.shield <= 0 || C.broken, weak > 0);
      // 西村：息を吸った後に崩すと、大声が止まる
      const G = on('G');
      AUTO = { react: 'dodge' };
      run(80, () => {
        if (w.fight.phase === 'command') w.fight.choose({ kind: 'guard' });
        return G.full;
      });
      G.crumble();
      out.push(!G.full && G.broken);
      return out;
    });
    ok(`${n} 突進をかわすと崩れる・盾が割れる・大声を止められる`, s.every(Boolean), s.join());
    ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  },

  ジョーカー: async (n) => {
    const d = await open(runAt(0, [-138, -122, -1.57], { day: 22, phase: 'leave' }));
    const r = await d.page.evaluate(async () => {
      const g = __game,
        w = g.world,
        p = g.player;
      g.life.day = 22;
      g.evening = true;
      g.loadStage('akiba');
      g.enter([-138, -122, -1.57], 100, 0);
      g.frame = () => {};
      const a = g.story.actors.find((q) => q.def.id === 'joker');
      if (!a) return null;
      const near = Math.hypot(a.x - p.x, a.z - p.z),
        f = duel(a)[0],
        F = w.fight,
        used = new Set(),
        money = g.life.money,
        I = g.renderer.info.render;
      p.maxHp = p.hp = 1e6;
      w.cat.away = true;
      f.steady(1e9);
      AUTO = { react: 'hurt' };
      let calls = 0,
        hurt = 0,
        last = p.hp;
      const step = (rounds) => {
        const end = F.rounds + rounds;
        run(200, (i) => {
          if (F.move) used.add(F.move.name);
          hurt += Math.max(0, last - p.hp);
          last = p.hp;
          if (F.phase === 'command') F.choose({ kind: 'guard' });
          if (i % 90 === 0) {
            g.draw();
            calls = Math.max(calls, I.calls);
          }
          return F.rounds >= end;
        });
      };
      step(12);
      f.takeHit({ dmg: f.maxHp * 0.6, sx: p.x, sz: p.z, knock: 0, crush: 0 });
      const half = f.second;
      step(12);
      for (let i = 0; i < 400 && f.alive; i++) f.takeHit({ dmg: 400, sx: p.x, sz: p.z, knock: 1, crush: 0 });
      run(4);
      g.leave();
      await new Promise((q) => setTimeout(q, 900));
      return {
        near,
        name: f.name,
        used: [...used],
        hurt,
        half,
        dead: !f.alive,
        prize: g.life.money - money,
        count: g.life.jokers,
        calls,
      };
    });
    ok(`${n} 4週目の帰り道にいる`, !!r && r.near < 24 && r.name === 'ジョーカー 西尾', JSON.stringify(r));
    ok(`${n} 5つの技を使う`, r.used.length === 5, r.used.join());
    ok(`${n} 何もしなければ攻撃が当たる`, r.hurt > 100, r.hurt);
    ok(`${n} 半分で切り札、倒すと賞金`, r.half && r.dead && r.prize === 300000 && r.count === 1, JSON.stringify(r));
    ok(`${n} 負荷 ${r.calls}回`, r.calls <= 200);
    ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  },

  中断と向き: async (n) => {
    const d = await open(runAt(2, [0, 1, 0], { phase: 'desk' }));
    await d.page.evaluate(() => (__game.checkSaga = () => {})); // 本筋の自動開始が割り込まないように
    await d.stick.to(0, -1);
    await d.page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    ok(
      `${n} 別アプリで一時停止・入力解除`,
      await d.page.evaluate(() => __game.paused && !__game.input.stick.active && __game.ui.menuOpen),
    );
    await d.stick.off();
    await d.page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: false, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await sleep(350);
    const t = await d.page.evaluate(() => __game.world.time);
    await sleep(300);
    ok(`${n} 停止中は時間が進まない`, (await d.page.evaluate(() => __game.world.time)) === t);
    await d.button('[data-a=res]');
    await sleep(100);
    ok(`${n} 再開`, await d.page.evaluate(() => !__game.paused && __game.input.enabled));
    await d.page.setViewportSize({ width: 844, height: 390 });
    await sleep(300);
    ok(
      `${n} 横へ倒しても縦画面のまま続く`,
      await d.page.evaluate(
        () => !__game.paused && __game.screen.turned && __game.screen.w === 390 && __game.world.cam.cam.aspect < 0.5,
      ),
    );
    await d.page.setViewportSize({ width: 390, height: 844 });
    await sleep(300);
    ok(`${n} 縦へ戻る`, await d.page.evaluate(() => !__game.screen.turned && !__game.paused));
    await d.button('#pause');
    await sleep(350);
    await d.button('[data-a=arm]');
    await sleep(300);
    await d.button('[data-a=fists]');
    await sleep(300);
    ok(
      `${n} 途中で武器を持ち替えられる`,
      await d.page.evaluate(() => __game.life.gear === 'fists' && __game.player.own === 'fists'),
    );
    await d.button('[data-a=back]');
    await sleep(300);
    await d.button('[data-a=set]');
    await sleep(300);
    await d.button('[data-a=leftHand]');
    await sleep(300);
    ok(
      `${n} 左右反転と保存`,
      await d.page.evaluate(
        () =>
          document.getElementById('app').classList.contains('left') &&
          JSON.parse(localStorage.getItem('shukkin-musou-save')).settings.leftHand,
      ),
    );
    await d.button('[data-a=back]');
    await sleep(300);
    await d.button('[data-a=help]');
    await sleep(300);
    await d.button('[data-a=pr]');
    await d.page.waitForFunction(() => __game.tutorial.active, null, { timeout: 15000 });
    const c0 = await d.page.evaluate(() => [__game.tutorial.active, __game.clock]);
    await sleep(300);
    ok(`${n} 練習の再表示・時計停止`, c0[0] && (await d.page.evaluate(() => __game.clock)) === c0[1]);
    await d.page.waitForSelector('#cmd:not(.hide)');
    const cmd = await d.page.evaluate(() => document.getElementById('cmd').getBoundingClientRect().left);
    await d.button('#skip');
    await d.page.waitForFunction(() => __game.mode === 'play' && !__game.battle);
    await sleep(500);
    d.stick.x = d.w * 0.8;
    await d.stick.to(0, -1);
    await sleep(80);
    const mv = await d.page.evaluate(() => __game.input.move.mag);
    await d.stick.off();
    ok(`${n} 反転時は右で移動、左に命令`, mv > 0.9 && cmd < 60, [mv, cmd].join());
    ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  },

  属性と服装: async (n) => {
    const d = await open(runAt(0, [-60, -83, 1.5]));
    await d.page.waitForFunction(() => __game.mode === 'play');
    await d.page.evaluate(() => (__game.frame = () => {}));
    // 敵を2人並べ、属性ごとに同じ一撃を当てて効き目をくらべる
    const r = await d.page.evaluate(() => {
      Math.random = () => 0.5; // 会心が混ざると倍率をくらべられない
      const g = __game,
        p = g.player,
        w = g.world,
        out = {};
      duel(g.story.actors.find((a) => a.def.foe === 'jerk'));
      p.x = p.z = 0;
      const F = w.fight;
      const pair = () => {
        for (const f of w.foes) f.dispose();
        w.foes = [];
        const model = () => g.story.actors.find((a) => a.def.foe !== 'joker').def.model();
        for (const dx of [1, 2.4]) {
          g.place({ id: 'tout', name: '敵', model }, 0, { practice: false, team: [{}] });
          Object.assign(w.foes.at(-1), { x: p.x + dx, z: p.z });
        }
        for (const f of w.foes) {
          f.hp = f.maxHp = 1000;
          f.weak = null;
          f.steady(100);
        }
        return w.foes;
      };
      for (const el of ['fire', 'water', 'bolt', 'wind', 'earth', 'light']) {
        g.grown();
        p.element = { ...p.element, kind: el };
        p.hp = 50;
        p.gauge = 0;
        p.vivid = true;
        const [a, b] = pair();
        p.addGauge(10);
        p.land(a, p, { dmg: 20, sx: p.x, sz: p.z, knock: 4, crush: 2 });
        const o = (out[el] = {
          hit: 1000 - a.hp,
          knock: Math.hypot(a.kx, a.kz),
          crush: 100 - a.guard,
          gauge: p.gauge,
          hp: p.hp,
        });
        F.refresh();
        o.pace = F.turns.find((t) => F.foeOf(t.key) === a).pace;
        for (let i = 0; i < 4; i++) a.smoulder();
        o.later = 1000 - a.hp;
        o.other = 1000 - b.hp;
      }
      const [a] = pair();
      a.weak = 'light';
      p.land(a, p, { dmg: 20, sx: p.x, sz: p.z, knock: 4, crush: 2 });
      out.weak = 1000 - a.hp;
      a.hp = 5;
      a.ignite(500);
      for (let i = 0; i < 9; i++) a.smoulder();
      out.burnt = a.hp;
      return out;
    });
    const say = (k) => `${k} ${JSON.stringify(r[k])}`;
    ok(
      `${n} 炎は当てた後も減り続け、倒しきらない`,
      r.fire.later > r.fire.hit * 1.2 && r.burnt >= 1,
      say('fire') + r.burnt,
    );
    ok(`${n} 水は相手の番が遅くなる`, r.water.pace < r.wind.pace * 0.8, say('water'));
    ok(`${n} 雷は隣にも走る`, r.bolt.other > 5 && r.fire.other === 0, say('bolt'));
    ok(
      `${n} 風は遠くへ飛ばし、やる気がたまる`,
      r.wind.knock > r.fire.knock * 1.5 && r.wind.gauge > r.fire.gauge * 1.2,
      say('wind'),
    );
    ok(
      `${n} 地は重く、体勢を崩しやすい`,
      r.earth.hit > r.fire.hit * 1.05 && r.earth.crush > r.fire.crush * 1.3,
      say('earth'),
    );
    ok(`${n} 光は体力が戻る`, r.light.hp > 50 && r.fire.hp === 50, say('light'));
    ok(`${n} 弱点は1.35倍`, Math.abs(r.weak / r.light.hit - 1.35) < 0.02, String(r.weak));
    const s = await d.page.evaluate(() => {
      const g = __game,
        p = g.player,
        w = g.world,
        out = {},
        B = g.battle;
      for (const id of ['suit', 'three', 'double', 'blazer', 'tweed', 'knit', 'vest', 'coat']) {
        for (const f of w.foes) f.dispose();
        w.foes = [];
        g.life.outfit = id;
        g.battle = null;
        g.grown();
        g.outfitTurn();
        p.gauge = 0;
        p.hp = 40;
        p.state = 'fight';
        const o = (out[id] = { max: p.maxHp, speed: p.speed, power: p.power, thrift: p.thrift });
        g.battle = B;
        g.outfitTurn();
        o.gauge = p.gauge;
        p.receive(10, p.x + 1, p.z, false);
        o.taken = 40 - p.hp;
        g.battle = null;
        const hp = p.hp;
        g.outfitTurn();
        o.rest = p.hp - hp;
      }
      return out;
    });
    const { suit: V, vest: H, tweed: P, three: B } = s;
    ok(
      `${n} 服装で体力・足・威力・守りが変わる`,
      P.max > V.max && B.max < V.max && H.speed > V.speed && B.power > V.power && P.taken < V.taken,
      JSON.stringify(s),
    );
    ok(
      `${n} 服装の能力が働く`,
      H.thrift < 1 && Math.round(P.rest) === 15 && B.gauge === 30 && V.gauge === 0 && V.rest === 0,
      JSON.stringify(s),
    );
    ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  },

  保存と再開: async (n) => {
    const d = await open(null),
      cases = [
        ['朝の街', runAt(0, [-60, -83, 1.5])],
        ['ビルの2階', runAt(0, [-180, -134, 0], { phase: 'arrive' })],
        ['仕事の合間', runAt(2, [0, -9, 0], { phase: 'desk', slot: 0 })],
        ['仕事の途中', runAt(2, [0, -9, 0], { phase: 'job', slot: 0, job: 'x' })],
        ['定時後', runAt(2, [0, -9, 0], { phase: 'leave', slot: 3 }, { evening: true })],
        ['夕方の街', runAt(0, [-60, -83, 1.5], { phase: 'leave', slot: 3 }, { evening: true })],
        ['最上階', runAt(3, [0, 1, 0], { phase: 'leave', day: 365 }, { evening: true })],
      ];
    for (const [name, run] of cases) {
      const r = await d.page.evaluate(async (run) => {
        const g = __game,
          wait = (ms) => new Promise((q) => setTimeout(q, ms)),
          data = (await 0, g);
        const put = () => {
          g.life = { ...g.life, ...run.life };
          g.stageI = run.stage;
          g.evening = run.evening;
          g.clock = run.clock;
          g.loadStage(['akiba', 'akiba', 'office', 'top'][run.stage]);
          g.enter(run.pos, 100, 0);
          g.setMode('play');
          g.save();
        };
        void data;
        put();
        g.toTitle();
        await wait(60);
        g.load();
        await wait(100);
        const p = g.player,
          a = [
            g.mode,
            g.stageI === run.stage,
            g.evening === run.evening,
            g.life.slot === run.life.slot,
            g.life.phase === (run.life.phase === 'job' ? 'desk' : run.life.phase),
            Math.hypot(p.x - run.pos[0], p.z - run.pos[1]) < 0.3,
            g.stageI === 3 || !!g.goal,
          ];
        p.state = 'fight';
        p.receive(999, 0, 0, false);
        await wait(80);
        const dead = g.mode;
        g.retry();
        await wait(100);
        return [...a, dead, g.mode, p.hp >= 80, g.world.stats.deaths > 0, g.input.enabled];
      }, run);
      ok(
        `${n} ${name} 再開→体調不良→復帰`,
        r.join() === 'play,true,true,true,true,true,true,dead,play,true,true,true',
        r.join(),
      );
    }
    await d.page.evaluate(
      (l) => {
        const g = __game;
        g.life = { ...g.life, ...l };
        g.stageI = 0;
        g.evening = true;
        g.loadStage('akiba');
        g.enter([0, 8, 0], 100, 0);
        g.setMode('play');
        g.goHome();
        g.toTitle();
      },
      life({ phase: 'leave', slot: 3, day: 22 }),
    );
    await sleep(300);
    await d.button('[data-a=cont]');
    await sleep(400);
    const pay = await d.page.evaluate(() => [__game.mode, __game.life.money, __game.life.pay]);
    ok(`${n} 自宅から再開しても給料は一度だけ`, ['home', 'play'].includes(pay[0]) && pay[1] === 109500, pay.join());
    await d.page.evaluate(() => {
      __game.life.bill = null;
      __game.morning(false);
    });
    await sleep(400);
    ok(`${n} 出勤の次は土曜`, await d.page.evaluate(() => __game.life.day === 27 && __game.mode === 'home'));
    await d.button('[data-a=relax]');
    await sleep(2200);
    await d.page.evaluate(() => __game.use('bed'));
    await sleep(300);
    await d.button('[data-a=near]');
    await sleep(500);
    const nx = await d.page.evaluate(() =>
      [__game.life.day, __game.life.slot, __game.life.absent.length, __game.evening, __game.player.x < -120].join(),
    );
    ok(`${n} 次の週は会社の近くから`, nx === '29,0,0,false,true', nx);
    const old = await phone(s.url, { save: { ...freshSave(), run: { cp: 'office', flags: {}, hp: 50 } } });
    ok(
      `${n} 旧版の途中保存があっても起動する`,
      (await old.page.evaluate(() => __game.mode === 'title' && !document.querySelector('[data-a=cont]'))) &&
        !old.errors.length,
      old.errors.join(),
    );
    await old.browser.close();
    ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  },

  時計と日付: async (n) => {
    const d = await open(runAt(2, [-3.6, -6.5, 0], { phase: 'desk' }, { clock: 700 }));
    const r = await d.page.evaluate(async () => {
      const g = __game,
        wait = (ms) => new Promise((q) => setTimeout(q, ms)),
        out = [];
      const c0 = g.clock;
      await wait(600);
      out.push(g.clock <= c0 + 1);
      g.clock = 560;
      g.sit();
      await wait(300);
      out.push(g.life.sum.late === 1, g.life.pay < 250000);
      await wait(900);
      out.push(g.life.phase === 'job', g.clock >= 600);
      return out;
    });
    ok(`${n} 遅刻は減給、着席で仕事が来る`, r.every(Boolean), r.join());
    await d.browser.close();
    const e = await open(runAt(0, [0, 6, 0], { day: 364, phase: 'leave', slot: 3 }, { evening: true }));
    const q = await e.page.evaluate(() => {
      const g = __game;
      g.goHome();
      g.morning(false);
      return [g.life.day, g.mode, g.evening].join();
    });
    ok(`${n} 364日目の次は365日目の朝`, q === '365,play,false', q);
    await e.browser.close();
  },

  残業: async (n) => {
    const d = await open(runAt(2, [0, -9, 0], { phase: 'job', slot: 2 }));
    const r = await d.page.evaluate(async () => {
      // 頼まれる日を探して定時にし、殴って負けたら同じ場面からやり直せるかを見る
      const g = __game,
        wait = (ms) => new Promise((q) => setTimeout(q, ms)),
        out = [];
      let asked = 0;
      g.askOvertime = ((f) =>
        function (id) {
          asked++;
          f.call(this, id);
        })(g.askOvertime);
      for (let day = 1; day < 60 && !asked; day++) {
        if ((day - 1) % 7 > 4) continue;
        g.life.day = day;
        g.life.phase = 'desk';
        g.quitting();
        await wait(720);
        if (!asked) {
          g.ui.fade(false);
          g.begin();
        }
      }
      const id = g.life.ask;
      out.push(asked === 1, !!id, g.mode === 'talk');
      while (g.story.step?.k === 'say') {
        g.advance(0);
        await wait(10);
      }
      out.push(g.story.step?.options.some((o) => o.startsWith('殴り倒')));
      await wait(500);
      g.toTitle();
      g.load();
      await wait(200);
      out.push(g.life.ask === id, g.mode === 'talk', g.life.phase === 'leave', g.evening, !g.ui.menuOpen);
      g.advance(0);
      while (g.story.step?.k === 'say') g.advance(0);
      g.advance(g.story.step.options.length - 1);
      while (g.mode === 'talk') g.advance(0);
      await wait(100);
      if (g.mode === 'intro') {
        g.toTitle();
        g.load();
        await wait(200);
        out.push(g.life.ask === id);
        return out;
      }
      g.player.state = 'fight';
      g.player.receive(999, 0, 0, false);
      await wait(100);
      out.push(g.mode === 'dead');
      g.retry();
      await wait(300);
      // 負けたら、同じ相手との戦いをやり直す
      out.push(['encounter', 'intro', 'play'].includes(g.mode) && !!g.battle, g.life.ask === id, !g.ui.menuOpen);
      return out;
    });
    ok(`${n} 頼まれる日があり、中断しても同じ場面から`, r.every(Boolean), r.join());
    ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  },

  最終局面: async (n) => {
    const d = await open(runAt(3, [0, 0, 0], { day: 365, phase: 'leave' }, { evening: true }));
    await d.page.evaluate(() => {
      __game.player.z = -7;
      __game.challenge();
    });
    await mode(d, 'intro');
    await sleep(400);
    await d.touch.tap();
    await d.page.waitForFunction(() => __game.mode === 'play' && __game.world.fight);
    const c = await d.page.evaluate(() => {
      const g = __game,
        b = g.boss,
        F = g.world.fight,
        p = g.player,
        out = [];
      freeze(true);
      g.world.cat.away = true;
      p.maxHp = p.hp = 1e6;
      p.heal = () => {};
      AUTO = { react: 'hurt' };
      b.phase = 2;
      b.hp = b.maxHp * 0.12;
      const wait = (k) =>
        run(90, () => {
          if (F.phase === 'command') F.choose({ kind: 'guard' });
          return k();
        });
      out.push(wait(() => b.count === 1));
      // 止めなければ、最終承認で大きな痛手を受ける
      const hp = p.hp;
      out.push(wait(() => F.move?.kind === 'final') && wait(() => F.phase === 'command') && hp - p.hp > 20);
      out.push(wait(() => b.count > 0 && b.count < 3));
      b.crumble();
      out.push(b.count === 3 && b.broken);
      b.hp = 5;
      p.gauge = 0;
      until('command');
      F.choose({ kind: 'attack' });
      freeze(false);
      return out;
    });
    ok(`${n} 数え上げを体勢崩しで止められ、止めないと最終承認が出る`, c.every(Boolean), c.join());
    await d.page.waitForFunction(() => __game.mode === 'finisher', null, { timeout: 20000 });
    await sleep(600);
    // 何もしないと押し切られ、やり直しになる
    await d.page.waitForFunction(() => __game.finRate < 1, null, { timeout: 6000 });
    ok(
      `${n} 押し切られても進行不能にならない`,
      await d.page.evaluate(() => __game.mode === 'finisher' && __game.player.hp >= 1),
    );
    await sleep(600);
    await d.page.evaluate(() => {
      window.__p = 0;
      const o = __game.pushStamp.bind(__game);
      __game.pushStamp = () => {
        window.__p++;
        o();
      };
      // 検査機では1打に0.5秒前後かかるので、ゲームの時間は1打ごとに0.12秒だけ進める
      window.__f = __game.frame;
      __game.frame = () => {};
    });
    let taps = 0;
    await d.page.screenshot({ path: `${SHOTS}finisher.png` });
    // 指がずれた雑な連打でも、触れた回数がそのまま数えられる
    while (taps < 120 && (await d.page.evaluate(() => __game.mode)) === 'finisher') {
      await d.touch.down(480 + (taps % 5) * 12, 150 + (taps % 3) * 20);
      if (taps % 2) await d.touch.move(480 + (taps % 5) * 12 + 18, 150);
      await d.touch.up();
      taps++;
      await d.page.evaluate(() => {
        for (let i = 0; i < 4; i++) __game.tick(0.03);
      });
    }
    const got = await d.page.evaluate(() => [__game.mode, window.__p]);
    ok(`${n} 雑な連打も全て数えて成功`, got[0] === 'reveal' && got[1] === taps, got + ' taps' + taps);
    await d.page.evaluate(() => {
      __game.frame = window.__f;
      __game.last = performance.now();
      __game.frame(__game.last);
    });
    await sleep(700);
    await d.page.screenshot({ path: `${SHOTS}reveal.png` });
    await sleep(400);
    await d.touch.tap();
    await d.button('[data-a=ok]');
    await mode(d, 'ending');
    await sleep(1000);
    await d.page.screenshot({ path: `${SHOTS}ending.png` });
    await sleep(500);
    await d.touch.tap();
    await d.page.waitForFunction(() => __game.mode === 'result', null, { timeout: 60000 });
    ok(
      `${n} 結果画面へ到達・保存は消える`,
      await d.page.evaluate(() => JSON.parse(localStorage.getItem('shukkin-musou-save')).run === null),
    );
    ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  },
};
Object.assign(groups, {
  音: async (n) => {
    const d = await phone(s.url, {
      save: { ...freshSave(), settings: { volume: 0.5, shake: true, vibrate: true, leftHand: false } },
    });
    await d.page.evaluate(() => {
      const A = AudioContext;
      window.__ctx = [];
      window.__bgm = [];
      window.__sfx = [];
      window.AudioContext = class extends A {
        constructor() {
          super();
          window.__ctx.push(this);
        }
        createBufferSource() {
          const q = super.createBufferSource(),
            start = q.start.bind(q);
          // 繰り返す曲と、録音の効果音を分けて数える
          q.start = (...a) => {
            if (q.loop && q.buffer.duration > 20) window.__bgm.push(Math.round(q.loopEnd - q.loopStart));
            else if (q.buffer.duration > 40) window.__sfx.push(+(a[1] ?? 0).toFixed(2));
            start(...a);
          };
          return q;
        }
      };
    });
    await sleep(400);
    const a = await d.page.evaluate(() => window.__ctx.length);
    await d.button('[data-a=new]');
    await sleep(500);
    await d.button('[data-a=go]');
    const music = (sec) =>
      d.page
        .waitForFunction((v) => window.__bgm.at(-1) === v, sec, { timeout: 15000 })
        .then(
          () => true,
          () => false,
        );
    const town = await music(88);
    const b = await d.page.evaluate(() => [window.__ctx.length, window.__ctx[0]?.state]);
    ok(`${n} 最初のタップまで無音`, a === 0, a);
    ok(`${n} タップ後に鳴り始める`, b[0] === 1 && b[1] === 'running' && town, b.join());
    await chat(d, 0);
    await d.page.evaluate(() => __game.enrage(__game.story.actors.find((a) => a.def.foe === 'jerk')));
    ok(`${n} 喧嘩で速い曲に変わる`, await music(89));
    await d.page.waitForFunction(() => __game.mode === 'play' && __game.battle);
    const hits = await d.page.evaluate(async () => {
      const g = __game,
        out = {},
        audio = window.__audio;
      for (const arm of ['fists', 'rulers', 'harisen', 'stapler', 'psy']) {
        const seen = new Set();
        for (const id of ['swing', 'swingHeavy', 'hit', 'heavy']) {
          const from = window.__sfx.length;
          await new Promise((q) => setTimeout(q, 60));
          audio.sfx(id, arm);
          for (const t of window.__sfx.slice(from)) seen.add(t);
        }
        out[arm] = [...seen];
      }
      return out;
    });
    const spots = Object.values(hits).flat();
    ok(
      `${n} 振り・当たりの音が武器ごとに違う録音`,
      Object.values(hits).every((v) => v.length >= 4) && new Set(spots).size === spots.length,
      JSON.stringify(hits),
    );
    await d.page.evaluate(() => kill());
    await d.button('[data-a=ok]');
    ok(`${n} 片づくと街の曲に戻る`, await music(88));
    await d.button('#pause');
    await sleep(200);
    ok(`${n} 一時停止で止まる`, (await d.page.evaluate(() => window.__ctx[0].state)) === 'suspended');
    ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  },
  起動の向き: async (n) => {
    // 本体の読み込みを止めて、起動中の画面だけを見る
    for (const [w, h, turned] of [
      [390, 844, false],
      [844, 390, false],
    ]) {
      const browser = await chromium.launch(),
        page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
      await page.route('**/*.js', () => {});
      await page.goto(s.url, { waitUntil: 'commit' });
      await page.waitForSelector('#boot b');
      const r = await page.evaluate(() => {
        const b = document.querySelector('#boot b').getBoundingClientRect(),
          a = document.getElementById('boot').getBoundingClientRect();
        return {
          tall: b.height > b.width,
          full: Math.abs(a.width - innerWidth) < 2 && Math.abs(a.height - innerHeight) < 2,
          left: a.left,
        };
      });
      ok(
        `${n} ${w}×${h} 読み込み中の画面が全面に出る`,
        r.tall === turned && r.full && Math.abs(r.left) < 1,
        JSON.stringify(r),
      );
      await browser.close();
    }
  },
  PCと負荷: async (n) => {
    const d = await phone(s.url, { w: 1280, h: 800, save: freshSave(), pc: true });
    ok(
      `${n} 横いっぱいに表示`,
      await d.page.evaluate(() => {
        const r = document.getElementById('app').getBoundingClientRect();
        return r.width === 1280 && r.height > 780;
      }),
    );
    await sleep(300);
    await d.page.click('[data-a=new]');
    await sleep(400);
    await d.page.click('[data-a=go]');
    await sleep(400);
    for (let i = 0; i < 40 && (await d.page.evaluate(() => __game.mode)) === 'talk'; i++) {
      await d.page.keyboard.press(
        (await d.page.evaluate(() => __game.story.step?.k === 'ask')) ? '2' : i % 2 ? 'Enter' : ' ',
      );
      await sleep(140);
    }
    ok(`${n} キーで会話を送れる`, await d.page.evaluate(() => __game.mode !== 'talk'));
    await d.page.waitForFunction(() => __game.tutorial.active, null, { timeout: 15000 });
    await d.page.click('#skip');
    await d.page.waitForFunction(() => __game.mode === 'play' && !__game.battle);
    await sleep(300);
    await d.page.evaluate(() => {
      __game.story.near = () => null;
      __game.story.inReach = () => null;
      __game.world.stage.takeWalker = () => null;
    });
    const at = () => d.page.evaluate(() => __game.player.z),
      z = await at();
    await d.page.keyboard.down('w');
    await sleep(400);
    for (let i = 0; i < 20 && (await at()) >= z - 1; i++) await sleep(100);
    await d.page.keyboard.up('w');
    ok(`${n} キー移動`, (await at()) < z - 1);
    await d.page.evaluate(() => {
      const g = __game;
      duel(() => g.punchWalker({ look: 'tamura', x: 0, z: 0 }), false);
      g.world.cat.away = true;
      for (const f of g.world.living) f.maxHp = f.hp = 1e6;
      g.player.maxHp = g.player.hp = 1e6;
    });
    // GPUの無い機械では、敵3人の番だけで30秒を超える
    const phase = (p) => d.page.waitForFunction((p) => __game.world.fight.phase === p, p, { timeout: 90000 });
    await phase('command');
    await d.page.keyboard.press('1');
    await phase('attack');
    ok(`${n} 数字で命令を選べる`, true);
    await phase('command');
    await d.page.click('#cmd [data-k=attack]');
    await phase('attack');
    ok(`${n} マウスで命令を選べる`, true);
    const load = await d.page.evaluate(async (base) => {
      const g = __game,
        wait = (ms) => new Promise((q) => setTimeout(q, ms)),
        out = {},
        I = g.renderer.info;
      g.ui.closeSheet();
      const go = (id, at, eve = false) => {
        g.life = { ...g.life, ...structuredClone(base) };
        g.endCinematic();
        g.evening = eve;
        g.loadStage(id);
        g.enter(at, 100, 0);
        g.begin();
        g.life.phase = id === 'office' ? 'desk' : 'commute';
      };
      const views = {
        駅前: ['akiba', [0, 6, 0]],
        広場: ['akiba', [-9, -40, 0.3]],
        裏通り: ['akiba', [-60, -83, 1.57]],
        中央通り: ['akiba', [-103, -84, 0.9]],
        会社前: ['akiba', [-132, -108, 0.75]],
        振り返り: ['akiba', [-9, -40, 3.1], true],
        '1F': ['akiba', [-147.5, -122, 1.4]],
        エスカレーター下り: ['akiba', [-168, -136.7, -1.57]],
        '2F': ['akiba', [-178, -132, 2.4]],
        '3F': ['akiba', [-179, -115.6, -1.4]],
        '18階': ['office', [0, 11, 0]],
        '18階・席の間': ['office', [9.1, 6, 0]],
        '18階・振り返り': ['office', [0, -20, 3.14]],
        社長室: ['office', [14.5, -30, 0]],
      };
      for (const [k, v] of Object.entries(views)) {
        go(...v);
        await wait(450);
        out[k] = [I.render.calls, I.render.triangles];
        // 歩く社員の並びで変わるので、しばらく動かして一番多いときを見る
        for (let i = 0; v[0] === 'office' && i < 15; i++) {
          for (let j = 0; j < 120; j++) g.tick(1 / 60);
          g.draw();
          out[k] = out[k].map((x, q) => Math.max(x, [I.render.calls, I.render.triangles][q]));
        }
      }
      for (const id of ['M', 'C', 'G', 'H']) {
        go(id === 'H' ? 'top' : 'office', [0, -5, 0]);
        duel(() => (id === 'H' ? g.challenge() : g.enrage(g.story.actor(id))));
        await wait(350);
        out['幹部' + id] = [I.render.calls, I.render.triangles];
      }
      for (const id of ['street', 'office']) {
        go(id === 'street' ? 'akiba' : 'office', [0, id === 'street' ? 6 : -2, 0]);
        duel(
          () =>
            g.meet(
              {
                arena: id,
                team: [0, 1, 2, 3, 4].map(() => ({ id: 'maid', name: '敵', model: g.story.actors[0].def.model })),
                lead: { foe: 'maid' },
              },
              null,
            ),
          false,
        );
        await wait(350);
        out['戦いの場 ' + id] = [I.render.calls, I.render.triangles];
      }
      const mem = [];
      for (let i = 0; i < 12; i++) {
        go(['akiba', 'home', 'office', 'top'][i % 4], [0, -2, 0]);
        await wait(160);
        if (i % 4 === 3) mem.push(I.memory.geometries, I.memory.textures);
      }
      return { out, mem: mem.slice(-4) };
    }, life());
    console.log('      描画回数・三角形', JSON.stringify(load.out), 'メモリ(形状,画像)', load.mem.join());
    ok(
      `${n} 描画200回以下・20万三角形以下`,
      Object.values(load.out).every(([c, t]) => c <= 200 && t <= 200000),
    );
    ok(`${n} ステージ往復で資源が増えない`, load.mem[2] <= load.mem[0] && load.mem[3] <= load.mem[1], load.mem.join());
    ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  },
});
for (const gear of ['fists', 'harisen', 'rulers', 'stapler', 'psy'])
  groups[`締めの光 ${gear}`] = async (n) => {
    const d = await phone(s.url, {
      ratio: 1,
      w: 296,
      h: 640,
      save: freshSave(runAt(0, [-6, -40, 0], { phase: 'commute', day: 3, gear, owned: [gear] })),
    });
    await d.page.evaluate(() => document.querySelector('[data-a=cont]').click());
    await d.page.waitForFunction(() => __game.mode === 'play', null, { timeout: 120000 });
    await d.page.evaluate(() => {
      const g = __game,
        w = g.world,
        p = g.player;
      g.frame = () => {};
      duel(
        g.story.actors.find((q) => q.def.foe === 'jerk'),
        false,
      );

      AUTO = { react: 'dodge' };
      p.maxHp = p.hp = 1e6;
      for (const f of w.living) f.maxHp = f.hp = 1e6;
      p.mine = { ...p.mine, rank: 30, nodes: ['arte'] };
    });
    const rows = [];
    for (const k of [...Array(gear === 'psy' ? 7 : 5).keys(), 'solo', 'arte', 'unit'])
      rows.push(
        await d.page.evaluate((k) => {
          const g = __game,
            w = g.world,
            p = g.player,
            V = w.fx.finish,
            R = g.display.renderer.info,
            count = () => {
              let q = 0;
              w.fx.group.traverse(() => q++);
              return q;
            };
          run(0.6);
          until('command');
          p.gauge = 200;
          const F = w.fight,
            m = count(),
            no = F.choose(typeof k === 'string' ? { kind: 'special', want: k } : { kind: 'tech', m: F.techs[k] }),
            seen = [],
            T = F.target;
          let hit = -1,
            burst = -1,
            back = 0,
            last = -1,
            calls = 0,
            tris = 0,
            duck = 0,
            fov = 0,
            drew = '',
            i = 0;
          // 締めは、いちばん大きい当たり
          let most = 0;
          const take = T.takeHit;
          T.takeHit = (o) => {
            if (o.dmg > most) [most, hit] = [o.dmg, i];
            return take.call(T, o);
          };
          for (; i < 1100; i++) {
            g.tick(1 / 60);
            if (V.on) {
              if (seen.at(-1) !== V.phase && V.phase) seen.push(V.phase);
              if (V.progress < last) back++;
              last = V.progress;
              if (V.hit && burst < 0) burst = i;
              duck = Math.max(duck, w.fx.duck);
              fov = Math.max(fov, w.fx.fov);
              // 重い描画は、放つ・当たる・消えるの3か所だけ
              const at =
                V.phase === 'STRIKE' && V.progress > 0.6
                  ? 'S'
                  : V.phase === 'IMPACT' && V.t > 0.12
                    ? 'I'
                    : V.progress > 0.93
                      ? 'R'
                      : '';
              if (at && !drew.includes(at)) {
                drew += at;
                R.autoReset = false;
                R.reset();
                g.draw();
                calls = Math.max(calls, R.render.calls);
                tris = Math.max(tris, R.render.triangles);
                R.autoReset = true;
              }
            } else if (burst >= 0 && F.phase === 'command') break;
          }
          T.takeHit = take;
          let rest = false;
          run(3, () => (rest ||= T.state === 'idle'));
          return {
            k,
            no,
            seen: seen.map((q) => q[0]).join(''),
            gap: hit - burst,
            back,
            calls,
            tris,
            duck,
            fov,
            made: count() - m,
            left: [V.on, w.fx.duck, w.fx.fov, V.active].join(),
            rest,
          };
        }, k),
      );
    const bad = (f) => JSON.stringify(rows.filter((r) => !f(r)));
    for (const [what, f] of [
      ['5つの段階を順に1度ずつ通り、進み具合は戻らない', (r) => r.seen === 'AHSIR' && !r.back && !r.no],
      ['数字の出るコマと、反転・止めのコマが同じ', (r) => Math.abs(r.gap) <= 1],
      [
        '背景が沈み、画角が6〜12度開いて、終わると必ず戻る',
        (r) => r.duck > 0.45 && r.fov > 5 && r.fov <= 12.1 && r.left === 'false,0,0,0',
      ],
      ['技の途中で、新しい形を作らない', (r) => r.made <= 0],
      ['描画200回・20万三角形に収まる', (r) => r.calls <= 200 && r.tris <= 200000],
      ['終わると、敵は待機に戻る', (r) => r.rest],
    ])
      ok(`${n}：${what}`, rows.every(f), bad(f));
    ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  };
groups['街の集団とダッシュ'] = async (n) => {
  const d = await open(runAt(0, [-6, -5, 0], { gear: 'fists', owned: ['fists'] })),
    get = (f, a) => d.page.evaluate(f, a);
  await d.page.waitForFunction(() => __game.mode === 'play');
  await get(() => {
    __game.frame = () => {};
    window.tilt = (m, dash = false) =>
      Object.defineProperty(__game.player, 'stick', {
        configurable: true,
        get: () => ({ x: 0, y: -1, mag: m, dash }),
        set() {},
      });
  });
  const v = await get(() => {
    const g = __game,
      p = g.player,
      sp = (m, deep) => {
        tilt(0);
        run(0.4);
        p.x = -6;
        p.z = -5;
        tilt(m, deep);
        run(1.2);
        const z = p.z;
        run(0.5);
        return (z - p.z) / 0.5;
      },
      cam = () => Math.hypot(g.world.cam.cam.position.x - p.x, g.world.cam.cam.position.z - p.z),
      walk = sp(0.5),
      near = cam(),
      full = sp(1),
      calm = p.rush,
      dash = sp(1, true);
    return { walk, full, calm, dash, rush: p.rush, lag: cam() - near };
  });
  ok(`${n} 普通に倒すと移動のまま`, v.calm === 0 && v.full > 5 && v.full < 8.5, JSON.stringify(v));
  ok(`${n} 大きく倒すとダッシュになる`, v.rush === 1 && v.dash > v.full * 1.4 && v.walk < 4, JSON.stringify(v));
  ok(`${n} ダッシュ中もカメラが離れない`, v.lag < 1.6, v.lag.toFixed(2));
  await get(() => tilt(0));
  for (const id of ['tour', 'pack']) {
    const r = await get(async (id) => {
      const g = __game,
        l = g.life;
      for (l.day = 2; l.day < 200; l.day++) {
        l.absent = [];
        g.story.load('akiba');
        if (g.story.actors.some((a) => a.def.party === id)) break;
      }
      const A = g.story.actors.filter((a) => a.def.party === id),
        p = g.player,
        was = l.money;
      duel(A[1], false);
      run(0.3);
      const n = g.world.living.length;
      kill();
      run(0.3);
      const seen = g.world.loot.group.children.some((m) => m.visible);
      run(4);
      g.leave();
      await new Promise((q) => setTimeout(q, 900));
      return {
        n,
        all: A.length === 4 && A.every((a) => a.out && l.absent.includes(a.def.id)),
        gain: l.money - was,
        seen,
        left: g.world.loot.group.children.some((m) => m.visible),
      };
    }, id);
    ok(
      `${n} ${id} 1人に手を出すと全員が来て、倒すとお金と素材を落とす`,
      r.n === 4 && r.all && r.gain >= 3600 && r.seen && !r.left,
      JSON.stringify(r),
    );
  }
  const way = await get(async () => {
    const g = __game,
      l = g.life;
    for (l.day = 2; l.day < 200; l.day++) {
      l.absent = [];
      g.story.load('akiba');
      if (g.story.actors.some((a) => a.def.party === 'tour')) break;
    }
    const a = g.story.actors.find((q) => q.def.party === 'tour');
    g.talkTo(a);
    for (let i = 0; i < 12 && g.mode === 'talk'; i++) g.advance(0);
    return [g.mode, g.story.actors.filter((q) => q.def.party === 'tour' && q.shown).length];
  });
  ok(`${n} 話して、道をあけてもらえる`, way[0] === 'play' && way[1] === 0, way.join());
  const drop = await get(() => {
    const g = __game,
      was = g.life.money;
    duel(() => g.punchWalker({ look: 'tamura', x: 0, z: 0 }), false);
    kill();
    run(6);
    return [g.life.money - was, document.querySelector('.spoils')?.textContent ?? ''];
  });
  ok(`${n} 通行人もお金を落とす`, drop[0] >= 300 && drop[1].includes('円'), drop.join());
  ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
  await d.browser.close();
};
groups['狙いと道具'] = async (n) => {
  const d = await open(runAt(1, [0, -5, 0], { phase: 'desk', day: 3, gear: 'stapler', owned: ['fists', 'stapler'] })),
    get = (f, a) => d.page.evaluate(f, a);
  await d.page.waitForFunction(() => __game.mode === 'play');
  const at = await get(() => {
    const g = __game,
      w = g.world,
      A = g.story.actors.filter((a) => !a.def.boss && a.shown).slice(0, 2);
    g.frame = () => {};
    duel(A[0]);
    g.place({ id: 'mate', name: '敵', model: A[1].def.model }, 1, { practice: false, team: [{}] });
    window.Z = [...w.living];
    for (const f of Z) {
      f.maxHp = f.hp = 1e6;
      f.steady(1e9);
    }
    w.cat.away = true;
    g.player.maxHp = 1000;
    until('command');
    run(1.2);
    const f = Z.find((q) => q !== w.fight.target),
      q = w.cam.project(f.x, f.model.height * 0.55, f.z);
    window.want = f;
    return [q.x, q.y, w.living.length];
  });
  await sleep(900); // 溜まった描画を先に済ませる
  await d.page.evaluate(() => {
    window.T = [];
    for (const k of ['pointerdown', 'pointerup']) addEventListener(k, (e) => T.push(Math.round(e.timeStamp)), true);
  });
  await d.touch.tap(at[0] * d.w, at[1] * d.h);
  await d.page.waitForFunction(() => __game.world.fight.target === want, null, { timeout: 3000 }).catch(() => {});
  const tap = await get(() => {
    const F = __game.world.fight;
    const a = F.target === want;
    F.aim(null);
    return [a, F.target !== want];
  });
  ok(
    `${n} 触れた相手へ狙いが替わり、次の相手へも送れる`,
    tap.every(Boolean),
    tap.join() + at.join() + ' 押した時間 ' + (await get(() => T.join())),
  );
  const M = await get(() => {
    // 道具は、体力ややる気を戻して1つ減る。無くなると選べない
    const g = __game,
      p = g.player,
      F = g.world.fight,
      out = {};
    g.battle.practice = false;
    g.life.plus = false;
    for (const id of ['bandage', 'coffee', 'meal']) {
      AUTO = { react: 'dodge' };
      until('command');
      g.life.bag = { [id]: 1 };
      p.hp = 200;
      p.gauge = 10;
      const no = F.choose({ kind: 'item', id });
      let hp = 0,
        zeal = 0;
      run(3, () => ((hp = Math.max(hp, p.hp)), (zeal = Math.max(zeal, p.gauge)), F.phase === 'command'));
      out[id] = [!no, hp > 230, id === 'bandage' || zeal > 20, !g.life.bag[id]];
    }
    until('command');
    g.ui.update(0.1);
    run(0.1);
    out.none = [document.querySelector('#cmd [data-k=item]').classList.contains('off')];
    out.magic = [!document.querySelector('#cmd [data-k=magic]')];
    return out;
  });
  ok(
    `${n} 道具が効いて減り、無ければ選べない。魔法の欄は無い`,
    Object.values(M).flat().every(Boolean),
    JSON.stringify(M),
  );
  ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
  await d.browser.close();
};
// 育成（武器・猫・部屋・福引）と物語の画面
for (const [w, h] of [
  [844, 390],
  [390, 664],
])
  groups[`育成 ${w}x${h}`] = async (n) => {
    const d = await open(
        runAt(3, [0, 0, 0], {
          phase: 'home',
          day: 5,
          money: 500000,
          gear: 'rulers',
          owned: ['fists', 'rulers'],
          cat: 'kinako',
          cats: { kinako: { lv: 5, xp: 3, bond: 40, paw: 'heal' } },
          shards: { post: 9, meet: 9, cost: 9, guts: 9, top: 9, trump: 9 },
          saga: { at: 8, day: 4 },
        }),
        { w, h, ratio: 0.5 },
      ),
      tap = async (a) => {
        await d.button(`[data-a=${a}]`);
        await sleep(380);
      },
      look = async (k) => {
        await sleep(200);
        const r = await d.page.evaluate(LAYOUT);
        ok(`${n} ${k}`, !r.length, r.join(' / '));
        await d.page.screenshot({ path: `${SHOTS}ui-${w}x${h}-${k}.png` });
      },
      get = (f) => d.page.evaluate(f);
    await get(() => __game.use('sofa'));
    await look('夜');
    await tap('forge');
    await look('鍛える');
    await tap('rank');
    ok(`${n} 武器のランクが上がる`, await get(() => __game.life.arms.rulers.rank === 2));
    for (const t of ['node', 'kind']) {
      await tap(`tab-${t}`);
      await look(`鍛える-${t}`);
    }
    await tap('tab-orb');
    await look('魔晶石');
    await tap('hole0');
    await tap('off');
    ok(
      `${n} 魔晶石を外すと、攻撃力が下がる`,
      await get(() => ((window.ATK = __game.player.power), __game.life.arms.rulers.slots[0] === 0)),
    );
    await tap('orb1');
    ok(`${n} 魔晶石をはめると、攻撃力が上がる`, await get(() => __game.player.power > ATK));
    await tap('shop');
    await look('魔晶石の店');
    await tap('keen');
    await tap('buy');
    ok(`${n} 魔晶石を買う`, await get(() => __game.life.orbs.at(-1).id === 'keen'));
    await tap('back');
    await tap('back');
    await tap('cat');
    await look('猫');
    await tap('soba');
    ok(`${n} 猫を迎える`, await get(() => __game.life.cat === 'soba' && __game.world.cat.id === 'soba'));
    for (const t of ['paw', 'care']) {
      await tap(`tab-${t}`);
      await look(`猫-${t}`);
    }
    await tap('food1');
    ok(`${n} ごはんで育つ`, await get(() => __game.life.fed === 5 && __game.life.cats.soba.bond > 0));
    await tap('back');
    await tap('room');
    await look('部屋');
    for (const t of ['bed', 'corner', 'wall']) {
      await tap(`slot-${t}`);
      await tap('item1');
      await tap('put');
    }
    await look('部屋-買った後');
    ok(
      `${n} 家具を買って置く`,
      await get(() => __game.life.room.bed === 1 && __game.life.room.corner === 1 && __game.player.maxHp > 110),
    );
    await tap('back');
    await tap('gacha');
    await look('福引');
    await tap('ten');
    await sleep(2600);
    await look('福引-結果');
    ok(
      `${n} 10回まわせる`,
      await get(() => __game.life.gems === 0 && document.querySelectorAll('.prizes span').length === 10),
    );
    await tap('back');
    await tap('rate');
    await look('福引-確率');
    await tap('back');
    await tap('buy');
    await look('福引-ジェム');
    await tap('p0');
    ok(`${n} 仮の売り場でジェムが増える`, await get(() => __game.life.gems === 500));
    await get(() => (__game.life.phase = 'desk') && __game.loadStage('office'));
    await get(() => {
      __game.enter([0, -3, 0], 100, 0);
      __game.begin();
    });
    await sleep(300);
    await look('本筋の案内');
    await get(() => __game.pause());
    await sleep(350);
    await look('一時停止');
    await tap('saga');
    await look('物語');
    ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  };
groups['物語'] = async (n) => {
  const d = await open(runAt(1, [0, 0, 0], { phase: 'desk', day: 3 })),
    at = (i) =>
      d.page.evaluate((i) => {
        const g = __game,
          l = g.life;
        l.saga = { at: i, day: 1 };
        l.absent = [];
        for (const [st, ev] of [
          ['office', false],
          ['akiba', true],
        ]) {
          g.evening = ev;
          l.phase = ev ? 'leave' : 'desk';
          g.loadStage(st);
          g.enter([0, -3, 0], 100, 0);
          g.begin();
          if (!g.saga) continue;
          const a = g.story.actor(g.saga.id);
          g.player.x = a.x + Math.sin(a.dir) * 1.5;
          g.player.z = a.z + Math.cos(a.dir) * 1.5;
          return true;
        }
        return false;
      }, i),
    talk = async (i) => {
      ok(`${n} ${i} 相手がいる`, await at(i));
      // 何も押さなくても、向こうから始まる
      await d.page.waitForFunction(() => __game.mode === 'talk', null, { timeout: 20000 });
    };
  await talk(0);
  await mode(d, 'talk');
  await chat(d, 0, () => __game.life.saga.at === 1 && __game.mode === 'play');
  await d.page.waitForFunction(() => __game.life.saga.at === 1 && __game.mode === 'play', null, { timeout: 15000 });
  ok(`${n} 第一章が進み、証拠が手に入る`, true);
  await at(11);
  await d.page.evaluate(() => {
    const g = __game;
    g.sagaFight = true;
    duel(g.story.actor('hiruma2'), false);
  });
  await sleep(300);
  ok(`${n} 蛭間と用心棒2人が相手になる`, await d.page.evaluate(() => __game.world.living.length === 3));
  await d.page.evaluate(() => {
    const f = __game.world.living.find((q) => q.civil?.who);
    f.takeHit({ dmg: 9999, sx: f.x, sz: f.z + 1, knock: 2, crush: 1 });
  });
  await d.button('[data-a=ok]');
  await mode(d, 'talk');
  ok(`${n} 倒すと用心棒も逃げ、続きが始まる`, await d.page.evaluate(() => !__game.world.living.length));
  await at(13);
  await d.page.evaluate(() => {
    const g = __game;
    g.sagaFight = true;
    duel(g.story.actor('mido'));
    kill();
  });
  await d.button('[data-a=ok]');
  await mode(d, 'talk');
  for (let i = 0; i < 90 && !(await d.page.evaluate(() => __game.life.saga.at === 14)); i++) {
    await d.page.evaluate(() => __game.story.step?.k !== 'shout' && __game.advance(0));
    await sleep(120);
  }
  ok(
    `${n} 専務に勝つと結末へ。ごほうびが出る`,
    await d.page.evaluate(() => __game.life.saga.at === 14 && __game.life.gems >= 3000 && !__game.saga),
  );
  ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
  await d.browser.close();
};
groups['選択画面と画質'] = async (n) => {
  const d = await open(null, { w: 390, h: 844, ratio: 1, tut: false });
  await d.page.waitForSelector('[data-a=new]', { timeout: 40000 });
  await d.button('[data-a=new]');
  await sleep(600);
  // どの武器でも、技の見本が最初から最後まで流れるか。右手の先が動いた範囲と、出た振りの数を見る
  const moved = await d.page.evaluate(() => {
    const g = __game,
      hold = g.frame,
      out = {};
    g.frame = () => {};
    const p = g.player;
    // 初期の武器の魔導書は、構えて唱えるだけであまり動かない。体を使う拳甲で見る
    g.life.gear = 'fists';
    g.grown();
    let refs = new Set();
    const pose = p.model.pose.bind(p.model);
    p.model.pose = (k, ...a) => (refs.add(k), pose(k, ...a));
    refs = new Set();
    g.demo.t = 0;
    let lo = Infinity,
      hi = -Infinity;
    for (let i = 0; i < 60 * 7; i++) {
      g.playDemo(1 / 60);
      const q = p.model.bone.handR.matrixWorld;
      p.model.group.updateMatrixWorld(true);
      lo = Math.min(lo, q.elements[12]);
      hi = Math.max(hi, q.elements[12]);
    }
    out.span = +(hi - lo).toFixed(2);
    out.swings = [...refs].filter((k) => k.startsWith('swing:')).length;
    delete p.model.pose;
    g.frame = hold;
    return out;
  });
  ok(`${n} 見本の技が最後まで流れる`, moved.span > 0.4 && moved.swings >= 4, JSON.stringify(moved));
  await d.browser.close();
  const e = await open(runAt(0, [-6, -40, 0]), { w: 390, h: 844, ratio: 1 });
  await e.page.waitForFunction(() => __game.mode === 'play');
  await e.page.evaluate(() => __game.pause());
  // 画面の外の行は、送ってから押す
  const press = async (sel) => {
    await e.page.waitForSelector(sel, { timeout: 30000 });
    await e.page.evaluate((q) => document.querySelector(q).scrollIntoView({ block: 'center' }), sel);
    await sleep(320);
    await e.button(sel);
    await sleep(120);
  };
  await press('[data-a=set]');
  await press('[data-a=fxaa]');
  const off = await e.page.evaluate(() => __game.post.smooth);
  await press('[data-a=fxaa]');
  const on = await e.page.evaluate(() => __game.post.smooth);
  ok(`${n} FXAAを切り替えられる`, off === false && on === true);
  for (const i of [0, 1, 2]) await press(`[data-a=g${i}]`);
  const gloss = await e.page.evaluate(() => JSON.parse(localStorage.getItem('shukkin-musou-save')).settings.gloss);
  ok(`${n} 肌・髪・服のツヤを変えて保存できる`, gloss.join() === '3,3,3', gloss.join());
  // 揺れもの：止まっていれば静まり、走って急に止まると毛先が前へ流れ、やがて戻る
  const sway = await e.page.evaluate(() => {
    const g = __game,
      hold = g.frame,
      m = g.player.model;
    g.frame = () => {};
    const tip = () => {
      const u = m.springs.s.hair.value.slice(8).map((v) => Math.hypot(v.x, v.y, v.z));
      return Math.max(...u);
    };
    const go = (sec, v) => {
      let top = 0;
      for (let i = 0; i < sec * 60; i++) {
        m.group.position.z -= v / 60;
        m.pose(v ? 'run' : 'idle', i / 60);
        m.update(1 / 60);
        m.group.updateMatrixWorld(true);
        top = Math.max(top, tip());
      }
      return top;
    };
    const z = m.group.position.z;
    go(3, 0);
    const calm = tip(),
      run = go(1.2, 6);
    go(0.05, 0);
    const stop = go(0.4, 0);
    go(3, 0);
    const rest = tip();
    m.group.position.z = z;
    g.frame = hold;
    return [calm, run, stop, rest].map((v) => +v.toFixed(3));
  });
  ok(
    `${n} 髪が動きに遅れて揺れ、止まると戻る`,
    sway[0] < 0.05 && sway[1] > 0.06 && sway[1] < 0.3 && sway[2] > 0.03 && sway[3] < 0.05,
    sway.join(),
  );
  for (const q of ['smooth', 'high', 'auto']) {
    await press('[data-a=quality]');
    await press('[data-a=again]');
    await sleep(500);
    const r = await e.page.evaluate(() => {
      __game.draw();
      const gl = __game.renderer.getContext(),
        px = new Uint8Array(4 * 64),
        seen = new Set();
      for (let i = 1; i < 8; i++) {
        gl.readPixels(
          (gl.drawingBufferWidth * i) >> 3,
          gl.drawingBufferHeight >> 1,
          8,
          8,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          px,
        );
        seen.add(px.slice(0, 3).join());
      }
      return { colors: seen.size, paused: __game.paused, err: gl.getError() };
    });
    ok(`${n} 画質を変えて読み込み直しても描ける ${q}`, r.colors > 2 && r.paused && !r.err, JSON.stringify(r));
  }
  // 画面の細かい端末では、戦いだけ画面そのままの細かさ・細かい人物・4096画素の影にし、重ければ元の段へ戻す
  const fine = await e.page.evaluate(() => {
    const g = __game,
      D = g.display,
      hold = g.frame,
      m = g.player.model,
      faces = () => m.group.children[0].geometry.index.count;
    g.frame = () => {};
    Object.defineProperty(window, 'devicePixelRatio', { value: 3, configurable: true });
    D.fixedRatio = null;
    D.enter('akiba');
    const out = { walk: D.ratio, few: faces() };
    D.enter('fight');
    m.closeup = true;
    m.update(0.016);
    g.draw();
    Object.assign(out, { fight: D.ratio, shade: D.shade.size, many: faces(), err: g.renderer.getContext().getError() });
    D.watch(40, 'fight');
    for (let i = 0; i < 400 && D.ratio > 2; i++) D.watch(D.probing ? 8 : 40, 'fight');
    m.closeup = false;
    m.update(0.016);
    Object.assign(out, { heavy: D.ratio, back: faces() });
    D.fixedRatio = 1;
    D.resize();
    g.frame = hold;
    return out;
  });
  ok(
    `${n} 戦いの最高段と、重いときの戻り`,
    fine.walk === 2 &&
      fine.fight === 3 &&
      fine.shade === 4096 &&
      fine.many === fine.few * 4 &&
      fine.heavy === 2 &&
      fine.back === fine.few &&
      !fine.err,
    JSON.stringify(fine),
  );
  ok(`${n} エラーなし`, !d.errors.length && !e.errors.length, [...d.errors, ...e.errors].join());
  await e.browser.close();
};
groups['殴るの念押しと強くて'] = async (n) => {
  const d = await open(runAt(2, [0, 0, 0], { phase: 'desk', hero: 'fumiriya', gear: 'rulers', owned: ['rulers'] }), {});
  await d.page.evaluate(() => (__game.checkSaga = () => {})); // 本筋の自動開始が割り込まないように
  const r = await d.page.evaluate(async () => {
    const g = __game,
      wait = (ms) => new Promise((f) => setTimeout(f, ms)),
      hit = document.querySelector('#punch'),
      tap = () => hit.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })),
      a = g.story.actors.find((q) => q.def.foe === 'chief' && q.shown);
    g.player.x = a.x;
    g.player.z = a.z + 1.2;
    g.player.dir = Math.PI;
    for (let i = 0; i < 40 && hit.classList.contains('hide'); i++) await wait(100);
    const p = hit.getBoundingClientRect(),
      q = document.querySelector('#grab').getBoundingClientRect(),
      out = { shown: !hit.classList.contains('hide'), gap: q.top - p.bottom, size: p.width };
    tap();
    tap();
    out.once = g.mode;
    out.label = hit.textContent;
    await wait(2900);
    out.back = hit.textContent;
    tap();
    await wait(500);
    tap();
    out.twice = g.mode;
    return out;
  });
  ok(`${n} 殴るボタンは話すから40px以上離れている`, r.shown && r.gap >= 40 && r.size >= 60, JSON.stringify(r));
  ok(
    `${n} 1回目と連打では殴らず、しばらくすると戻る`,
    r.once === 'play' && r.label === 'もう一度' && r.back === '殴る',
    JSON.stringify(r),
  );
  ok(`${n} 間を置いた2回目で殴る`, r.twice === 'encounter', JSON.stringify(r));
  await d.page.evaluate(() => __game.toTitle());
  await d.button('[data-a=plus]');
  await d.page.waitForSelector('[data-a=go]');
  const fit = await d.page.evaluate(() =>
    [...document.querySelectorAll('.sheet .btn')].every((b) => {
      const q = b.getBoundingClientRect();
      return q.top >= 0 && q.bottom <= innerHeight;
    }),
  );
  ok(`${n} 主人公選びのボタンが画面に収まる`, fit);
  await d.button('[data-a=go]');
  await d.page.waitForFunction(() => ['play', 'talk'].includes(__game.mode), null, { timeout: 40000 });
  const k = await d.page.evaluate(() => {
    const g = __game,
      l = g.life,
      full = l.money,
      no = g.actions.forge.rank(l.gear),
      max = g.actions.forge.perfect(l.gear),
      out = { plus: l.plus, no, max, same: l.money === full, rank: l.arms[l.gear].rank, owned: l.owned.length };
    g.toTitle();
    out.titles = [...document.querySelectorAll('.sheet [data-a]')].map((b) => b.dataset.a);
    g.actions.other();
    out.old = [g.life.plus ?? false, g.life.day];
    return out;
  });
  ok(
    `${n} 強くて：全武器を持ち、鍛えても減らず、最高まで上がる`,
    k.plus && !k.no && !k.max && k.same && k.rank === 50 && k.owned === 5,
    JSON.stringify(k),
  );
  ok(
    `${n} ふつうの続きが消えずに残る`,
    k.titles.includes('other') && k.old[0] === false && k.old[1] === 3,
    JSON.stringify(k),
  );
  ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
  await d.browser.close();
};
groups['魔導書の詠唱'] = async (n) => {
  const d = await open(runAt(0, [-6, -40, 0], { hero: 'shibu', gear: 'psy', owned: ['psy'] }), {});
  const r = await d.page.evaluate(() => {
    const g = __game,
      p = g.player,
      out = {};
    g.frame = () => {};
    duel(
      g.story.actors.find((q) => q.def.foe === 'jerk'),
      false,
    );
    const F = g.world.fight,
      cuts = [],
      cut = g.world.events.cutin;
    g.world.events.cutin = (...a) => {
      cuts.push(a[0]);
      cut?.(...a);
    };
    AUTO = { react: 'dodge' };
    p.mine = { ...p.mine, rank: 30 };
    for (const [k, i] of [
      ['one', 0],
      ['grand', -1],
    ]) {
      p.maxHp = p.hp = 1e5;
      for (const f of g.world.living) f.maxHp = f.hp = 1e6;
      until('command');
      p.gauge = 100;
      const m = i < 0 ? p.finisher('solo') : F.techs[i],
        L = [],
        far = [],
        cast = [],
        when = {},
        t0 = F.clock,
        foe = F.target;
      F.choose(i < 0 ? { kind: 'special', want: 'solo' } : { kind: 'tech', m });
      if (i < 0) run(20, () => !!p.special && !g.cinema.on);
      let two = 9,
        off = 0,
        jump = 0,
        was = null;
      for (let j = 0; j < 900 && (j < 20 || (i < 0 ? !!p.special : F.phase !== 'watch')); j++) {
        g.tick(1 / 60);
        const s = `${p.model.poseName}${p.weapon.held.stowed ? '（本なし）' : ''}`;
        // 腰・胸・顔の、相手の方角からのずれ（度）と、1コマの胸の回り
        p.model.group.updateMatrixWorld(true);
        const to = Math.atan2(foe.x - p.x, foe.z - p.z),
          turned = ['hips', 'torso', 'head'].map((q) => {
            const e = p.model.bone[q].matrixWorld.elements,
              a = Math.atan2(e[8], e[10]) - to;
            return Math.atan2(Math.sin(a), Math.cos(a)) * 57.3;
          });
        if (i >= 0 || p.special) {
          off = Math.max(off, ...turned.map(Math.abs));
          if (was !== null) jump = Math.max(jump, Math.abs(((turned[1] - was + 540) % 360) - 180));
          was = turned[1];
        }
        if (L.at(-1) !== s) L.push(s);
        p.model.group.updateMatrixWorld(true);
        const [a, b] = ['handL', 'handR'].map((q) =>
          p.model.bone[q].localToWorld(p.model.group.position.clone().set(0, -0.09, 0)),
        );
        if (p.model.poseName === 'pray') two = Math.min(two, a.distanceTo(b));
        when[p.model.poseName] ??= F.clock - t0;
        // 術の間の、体の向き・左右の手の伸び（相手の方角を前とする）
        if (['chant', 'aim', 'release'].includes(p.model.poseName)) {
          const fx = foe.x - p.x,
            fz = foe.z - p.z,
            n = Math.hypot(fx, fz) || 1,
            ahead = (v) => ((v.x - p.x) * fx + (v.z - p.z) * fz) / n;
          cast.push({
            t: F.clock - t0,
            pose: p.model.poseName,
            side: p.model.veer * 57.3,
            coil: p.model.coil * 57.3,
            L: ahead(a),
            R: ahead(b),
          });
        }
        if (/^swing:|^unleash$/.test(p.model.poseName)) far.push(Math.hypot(b.x - p.x, b.z - p.z));
      }
      const last = (q) => cast.filter((c) => c.pose === q).at(-1);
      out[k] = {
        name: m.name,
        L,
        when,
        read: last('chant'),
        shot: last('release'),
        trace: k === 'one' ? cast : null,
        two,
        off,
        jump,
        far: Math.max(...far),
        cut: cuts.splice(0).includes(m.name),
      };
      until('command');
      out[k].back = !p.weapon.held.stowed;
    }
    return out;
  });
  const { one, grand } = r;
  const show = JSON.stringify({ ...one, trace: 0, L: one.L.join() });
  ok(
    `${n} 術は、詠唱→回頭→左手の順で、本を出したまま放つ`,
    one.L.join().includes('chant,aim,release') && !one.L.join().includes('本なし') && one.cut,
    show,
  );
  ok(`${n} 詠唱は右を向き、体はまだ回さない`, one.read.side < -60 && one.read.coil < 1, show);
  ok(`${n} 発動は体だけを20〜35度回す`, one.shot.side < -60 && one.shot.coil >= 20 && one.shot.coil <= 35, show);
  ok(`${n} 左手だけが相手へ伸び、本を持つ右手は体のそば`, one.shot.L > 0.45 && one.shot.R < 0.3, show);
  // カットインは 1.85〜3.0 秒。その終わりには体も左手も止まり、放つまで手は差し出したまま
  const [ready, held] = [3.0, 3.55].map((t) => one.trace.find((q) => q.t >= t));
  ok(
    `${n} カットインが終わるときには構えが完成し、発動まで姿勢が飛ばない`,
    ready.pose === 'aim' &&
      Math.abs(ready.coil - 30) < 2 &&
      Math.abs(held.coil - ready.coil) < 2 &&
      ready.L > 0.3 &&
      Math.abs(held.L - ready.L) < 0.06,
    JSON.stringify([ready, held]),
  );
  ok(`${n} 溜めの後に、放つ`, Math.abs(one.when.release - one.when.chant - 3.6) < 0.05, show);
  ok(
    `${n} 必殺は、始めから終わりまで正面を向き、体の向きが跳ばない`,
    grand.off < 8 && grand.jump < 3 && one.jump < 14,
    `ずれ${grand.off.toFixed(1)}度 1コマ${grand.jump.toFixed(1)}度 ふつうの術は1コマ${one.jump.toFixed(1)}度`,
  );
  ok(
    `${n} 必殺は、本をしまい、手を合わせ、両手で放ち、本を戻す`,
    grand.L.join().includes('seal,seal（本なし）,pray（本なし）,raise（本なし）,unleash（本なし）') &&
      grand.two < 0.12 &&
      grand.far > 0.45 &&
      grand.back,
    JSON.stringify(grand),
  );
  ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
  await d.browser.close();
};
groups['声のスロットと響き'] = async (n) => {
  const d = await open(runAt(0, [-6, -40, 0], { hero: 'shino', gear: 'fists', owned: ['fists'] }), {});
  const asked = [];
  d.page.on('request', (q) => /\/voice\//.test(q.url()) && asked.push(q.url()));
  await d.page.mouse.click(400, 200);
  await d.page.waitForFunction(() => window.__audio.running, null, { timeout: 15000 });
  const r = await d.page.evaluate(async () => {
    const A = window.__audio,
      nap = (ms) => new Promise((q) => setTimeout(q, ms));
    __game.frame = () => {};
    await A.voice.equip('fumiriya', 'rulers');
    await A.voice.load('president');
    const c = A.ctx,
      m = c.createAnalyser(),
      d = new Float32Array(2048);
    m.fftSize = 2048;
    A.bus.VOICE.connect(m);
    A.bus.CUTIN_VOICE.connect(m);
    const loud = () => {
      m.getFloatTimeDomainData(d);
      return Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length);
    };
    // 声が鳴っている間のいちばん大きい所と、鳴り終わって 0.15 秒後に残っている音
    const hear = async (who, key) => {
      await nap(1800);
      const said = A.voice.say(who, key);
      if (!said) {
        await nap(200);
        return { said, top: loud(), tail: 0 };
      }
      const q = [...A.voice.now.values()].sort((a, b) => b.from - a.from)[0];
      let top = 0;
      while (c.currentTime < q.end) {
        top = Math.max(top, loud());
        await nap(16);
      }
      await nap(Math.max(0, (q.end + 0.15 - c.currentTime) * 1000));
      return { said, top, tail: loud() };
    };
    return {
      atk: await hear('fumiriya', 'atk'),
      hurt: await hear('fumiriya', 'hurt'),
      special: await hear('fumiriya', 'special-rulers-cry'),
      arte: await hear('fumiriya', 'arte-rulers-cry'),
      win: await hear('fumiriya', 'win'),
      chant: await hear('fumiriya', 'chant-rulers-1'),
      release: await hear('fumiriya', 'release-rulers-1'),
      none: await hear('fumiriya', 'chant-none-1'),
      other: await hear('fumiriya', 'chant-harisen-1'),
      foe: await hear('president', 'down'),
    };
  });
  const show = JSON.stringify(r);
  ok(
    `${n} 掛け声・詠唱・決め台詞・必殺技・勝利の声が実際に鳴る`,
    [r.atk, r.hurt, r.special, r.arte, r.win, r.chant, r.release, r.foe].every((q) => q.top > 0.03),
    show,
  );
  ok(`${n} 掛け声に響きは乗らない`, r.atk.tail < 0.001 && r.hurt.tail < 0.001, show);
  ok(`${n} 必殺技と奥義の決め台詞には、後に響きが残る`, r.special.tail > 0.002 && r.arte.tail > 0.002, show);
  ok(
    `${n} 置いていない声は無音で進む`,
    [r.none, r.other].every((q) => !q.said && q.top < 0.001),
    show,
  );
  ok(
    `${n} 使う人と武器の束だけを読む`,
    asked.length > 0 && asked.every((u) => /shino|fumiriya(-rulers)?-[0-9a-f]|president/.test(u)),
    asked.join(),
  );
  if (process.env.SHOW) console.log(show);
  ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
  await d.browser.close();
};
groups['空中の向きと戦いの場'] = async (n) => {
  // 宙にいる間は、頭から足への線が相手の側へ傾き、体の正面も相手を向く
  for (const [gear, hero] of [
    ['fists', 'fumiriya'],
    ['rulers', 'shibu'],
    ['harisen', 'shibu'],
  ]) {
    const d = await open(runAt(0, [-6, -40, 0], { hero, gear, owned: [gear] }), {}),
      r = await d.page.evaluate(() => {
        const g = __game,
          p = g.player,
          w = g.world,
          bad = [];
        g.frame = () => {};
        duel(
          g.story.actors.find((q) => q.def.foe === 'jerk'),
          false,
        );
        const F = w.fight;
        p.mine = { ...p.mine, rank: 30 };
        AUTO = { react: 'dodge' };
        let air = 0;
        const look = (name, foe) => {
          const y = p.special ? p.special.y : p.y;
          if (y < 1) {
            look.t = 0;
            return;
          }
          // 傾き始めの一瞬は見ない
          if ((look.t = (look.t ?? 0) + 1) < 14 || !foe) return;
          air++;
          const e = p.model.group.rotation,
            way = Math.atan2(foe.x - p.x, foe.z - p.z),
            off = Math.abs(Math.atan2(Math.sin(way - e.y), Math.cos(way - e.y))),
            far = Math.hypot(foe.x - p.x, foe.z - p.z);
          // 相手も同じ高さに浮いている間は、水平に向き合う
          const above = y - (foe.y ?? 0);
          // 体ごと回りながら昇る技は、相手を向き続けない
          if (name === '蒼天昇撃' || name === '夜叉・空中乱斬') return;
          if (far > 0.8 && (off > 0.5 || (above > 0.8 && e.x < 0.15)))
            bad.push(`${name} 高さ${y.toFixed(1)} 横${off.toFixed(2)} 傾き${e.x.toFixed(2)}`);
        };
        for (let i = -2; i < F.techs.length; i++) {
          p.maxHp = p.hp = 1e5;
          for (const f of w.living) f.maxHp = f.hp = 1e6;
          until('command');
          p.gauge = 100;
          F.choose(i < 0 ? { kind: 'special' } : { kind: 'tech', m: F.techs[i] });
          for (let k = 0; k < 900; k++) {
            g.tick(1 / 60);
            look(i < 0 ? '必殺' : F.techs[i].name, p.special?.foe ?? F.target);
            if (k > 30 && F.phase === 'command' && !p.special) break;
          }
        }
        until('command');
        run(0.5);
        return { air, bad: bad.slice(0, 6), rest: p.model.group.rotation.x };
      });
    ok(`${n} ${gear}：宙では体ごと相手へ傾いて向く`, r.air > 10 && !r.bad.length, JSON.stringify(r));
    ok(`${n} ${gear}：地上に戻れば、まっすぐ立つ`, Math.abs(r.rest) < 0.02, r.rest);
    ok(`${n} ${gear} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  }
  // 場は、駅前と18階の2つ。終われば、元の街へそのまま戻る
  for (const [stage, at, phase, want] of [
    [0, [-6, -40, 0], 'commute', 'akiba'],
    [2, [0, -2, 0], 'desk', 'office'],
  ]) {
    const d = await open(runAt(stage, at, { phase }), {}),
      r = await d.page.evaluate(async () => {
        const g = __game,
          s = g.world.stage,
          at = [g.player.x, g.player.z].map((v) => v.toFixed(1)).join();
        g.frame = () => {};
        const from = s.group.position.toArray().join();
        const a = g.story.actors.filter((q) => !q.def.boss && q.shown);
        duel(a.find((q) => q.def.foe === 'jerk') ?? a[0], false);
        const used = g.world.stage,
          moved = used.group.position.toArray().join() !== from || used !== s,
          id = used.def.id,
          I = g.renderer.info;
        g.draw();
        const load = [I.render.calls, I.render.triangles];
        until('command');
        g.world.fight.choose({ kind: 'flee' });
        for (let i = 0; i < 600 && g.battle; i++) g.tick(1 / 60);
        await new Promise((q) => setTimeout(q, 1200));
        run(0.5);
        return {
          id,
          moved,
          load,
          back: [!g.battle, g.world.stage === s, g.world.stage.group.position.toArray().join() === from],
          at,
        };
      });
    ok(`${n} 戦いの場は、実際に歩いている${want === 'akiba' ? '駅前' : '18階'}`, r.id === want, JSON.stringify(r));
    if (want === 'akiba') ok(`${n} 終われば元の景色へ戻る`, r.back.every(Boolean), JSON.stringify(r));
    ok(`${n} ${want} 描画200回・20万三角形以下`, r.load[0] <= 200 && r.load[1] <= 200000, r.load.join());
    ok(`${n} ${want} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  }
};
groups['セル画調の光'] = async (n) => {
  const d = await open(runAt(0, [-6, -40, 0], { gear: 'psy', owned: ['psy'] }), {}),
    r = await d.page.evaluate(() => {
      const g = __game,
        w = g.world,
        p = g.player;
      g.frame = () => {};
      duel(
        g.story.actors.find((q) => q.def.foe === 'jerk'),
        false,
      );
      const F = w.fight,
        add = new Set(),
        keep = new Set();
      p.maxHp = p.hp = 1e5;
      for (const f of w.living) f.maxHp = f.hp = 1e6;
      until('command');
      p.gauge = 100;
      F.choose({ kind: 'tech', m: F.techs[0] });
      let neg = 0,
        lines = 0,
        seen = new Set();
      for (let i = 0; i < 700 && (i < 30 || F.phase !== 'command'); i++) {
        g.tick(1 / 60);
        const q = w.fx.peak;
        if (q > 0) lines++;
        if (q > 0.2) neg++;
        w.fx.blaze.group.traverse((o) => {
          if (!o.isMesh || !o.visible || !o.material.uniforms) return;
          (o.material.blending === 2 ? add : keep).add(o.uuid);
          const u = o.material.uniforms.uK;
          if (u) seen.add(o.uuid + u.value.toFixed(4));
        });
      }
      return { neg, lines, add: add.size, keep: keep.size, steps: seen.size };
    });
  const show = JSON.stringify(r);
  ok(`${n} 技の光は、足し算でなく重ね塗り`, r.keep > 0 && r.add === 0, show);
  ok(`${n} 放つ瞬間に、短い反転と集中線が出る`, r.neg > 0 && r.neg <= 8 && r.lines > r.neg, show);
  ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
  await d.browser.close();
};
groups['突入の一閃'] = async (n) => {
  for (const gear of ['psy', 'fists', 'stapler']) {
    const d = await open(runAt(0, [-6, -40, 0], { hero: 'fumiriya', gear, owned: [gear] }), {}),
      r = await d.page.evaluate(() => {
        const g = __game,
          L = [],
          said = [],
          cut = g.ui.slash.bind(g.ui),
          a = g.story.actors.find((q) => q.def.foe === 'jerk' && q.shown);
        g.frame = () => {};
        g.ui.slash = (on, v) => (said.push([on, g.player.weapon?.id, !!v]), cut(on, v));
        g.player.x = a.x + 1.2;
        g.player.z = a.z + 1.2;
        g.enrage(a);
        for (let i = 0; i < 600 && g.mode === 'encounter'; i++) {
          g.tick(1 / 60);
          const w = g.player.weapon,
            s = `${g.battle.step}:${w?.id}${w?.held.stowed ? '（しまう）' : ''}`;
          if (L.at(-1) !== s) L.push(s);
        }
        return [L.join(), JSON.stringify(said)];
      });
    ok(
      `${n} ${gear}：街では刀で斬り、画面を切り裂いてから、自分の武器を抜く`,
      r[0].includes('hit:harisen') &&
        // 拳甲は手にはめたままなので、しまう段が無い
        r[0].endsWith(gear === 'fists' ? 'show:fists' : `show:${gear}（しまう）,show:${gear}`) &&
        r[1] ===
          JSON.stringify([
            [true, 'harisen', true],
            [false, gear, false],
          ]),
      r.join(' '),
    );
    ok(`${n} ${gear} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  }
};
groups['エンカウントの同期'] = async (n) => {
  const d = await open(runAt(0, [-6, -40, 0], { hero: 'fumiriya', gear: 'rulers', owned: ['rulers'] }), {}),
    get = (f, a) => d.page.evaluate(f, a),
    log = [];
  d.page.on('console', (m) => m.text().startsWith('[encounter]') && log.push(m.text()));
  await get(() => {
    const g = __game;
    g.frame = () => {};
    window.meet = () => {
      const L = g.story.actors.filter((q) => ['jerk', 'tout', 'phone', 'maid'].includes(q.def.foe) && q.shown);
      g.enrage(L[Math.floor(Math.random() * L.length)]);
      run(6, () => g.battle.step === 'load');
    };
    /** 幕が開く瞬間の、敵とカメラの状態 */
    window.opened = () => {
      const w = g.world;
      return {
        step: g.battle.step,
        ok: w.foes.every(
          (f) =>
            f.model.group.visible &&
            f.model.opacity === 1 &&
            f.state === 'idle' &&
            f.y === 0 &&
            Math.hypot(f.x - f.home.x, f.z - f.home.z) < 0.01 &&
            f.model.group.children.every((m) => !m.frustumCulled),
        ),
        // 紹介する相手が、画面の中に入っている
        seen: (() => {
          g.draw();
          const f = w.foes[0],
            q = w.cam.project(f.x, 1.2, f.z);
          return !q.behind && q.x > 0.1 && q.x < 0.9 && q.y > 0.05 && q.y < 0.95;
        })(),
        all: w.foes.length === g.battle.team.length,
      };
    };
  });
  const out = [];
  for (let i = 0; i < 6; i++) {
    await get(() => meet());
    for (let k = 0; k < 60 && (await get(() => __game.battle.step === 'load')); k++) {
      await get(() => run(1 / 60));
      await sleep(20);
    }
    out.push(await get(() => opened()));
    // 倒れかけ・消えかけの途中で抜けて、次の戦いに持ち越さないかを見る
    await get((i) => {
      const g = __game;
      run(2.2);
      kill();
      for (const f of g.world.foes) f.model.group.visible = false;
      run(0.3 + i * 0.2);
      g.token++;
      g.dropBattle();
      g.begin();
    }, i);
  }
  ok(
    `${n} 続けて戦っても、幕が開いた瞬間から全員が元の姿で見える`,
    out.every((o) => o.step === 'show' && o.ok && o.seen && o.all),
    JSON.stringify(out),
  );
  ok(
    `${n} 遷移ごとに1行の記録が出る`,
    log.length === 6 && log.every((t) => /ready=\d+ms loaded=\d+ms cam=\(.+visible=true opacity=1 pos=\(/.test(t)),
    log[0],
  );
  // 準備が遅れている間は、幕が閉じたままで、画面も描かない
  const slow = await get(() => {
    const g = __game,
      real = g.display.prepare.bind(g.display);
    let go;
    g.display.prepare = () => new Promise((r) => (go = r));
    meet();
    run(2);
    const a = [g.battle.step, g.veiled, !document.querySelector('#slash').classList.contains('hide')];
    go();
    g.display.prepare = real;
    return a;
  });
  await sleep(100);
  const then = await get(() => (run(0.2), __game.battle.step));
  ok(`${n} 準備が終わるまで幕を開けない`, slow.join() === 'load,true,true' && then === 'show', `${slow} → ${then}`);
  await get(() => (__game.token++, __game.dropBattle(), __game.begin()));
  const late = await get(() => {
    const g = __game;
    g.display.prepare = () => new Promise(() => {});
    meet();
    run(6.3);
    return [g.battle.step, g.encounters.at(-1).late, opened().ok];
  });
  ok(`${n} 準備が終わらなくても、上限の時間で始まる`, late.join() === 'show,true,true', late.join());
  ok(`${n} エラーなし`, d.errors.length === 0, d.errors.join('|'));
  await d.browser.close();
};
groups['背後からの技'] = async (n) => {
  const d = await open(runAt(0, [-6, -40, 0], { hero: 'fumiriya', gear: 'rulers', owned: ['rulers'] }), {}),
    get = (f, a) => d.page.evaluate(f, a);
  const o = await get(() => {
    const g = __game;
    g.frame = () => {};
    duel(g.story.actors.find((q) => q.def.foe === 'jerk'));
    const w = g.world,
      F = w.fight,
      p = g.player,
      f = F.target,
      B = w.fx.blaze,
      out = { hits: [], smoke: 0, ghosts: 0, cut: '', near: 9, front: 0 };
    w.cat.away = true;
    f.maxHp = f.hp = 1e6;
    f.steady(1e6);
    AUTO = { react: 'dodge' };
    p.mine = { ...p.mine, rank: 30 };
    until('command');
    p.gauge = 100;
    const m = F.techs.find((q) => q.way === 'behind');
    for (const [k, key] of [
      ['smoke', 'smoke'],
      ['ghost', 'ghosts'],
    ]) {
      const was = B[k].bind(B);
      B[k] = (...a) => (out[key]++, was(...a));
    }
    const hit = f.takeHit.bind(f);
    f.takeHit = (h) => {
      const r = hit(h),
        a = Math.atan2(p.x - f.x, p.z - f.z) - f.dir;
      out.hits.push({ dmg: h.dmg, back: Math.cos(a), d: Math.hypot(p.x - f.x, p.z - f.z), t: F.clock });
      return r;
    };
    const cut = w.events.cutin;
    w.events.cutin = (...a) => ((out.cut = a[0]), cut(...a));
    const dir = f.dir,
      x = f.x,
      z = f.z;
    // 相手が横を向いていても、相手から見た背後へ出る
    F.choose({ kind: 'tech', m });
    run(1);
    f.dir += 1.2;
    F.lurking = true;
    let moved = 0,
      two = true;
    run(8, () => {
      if (F.lurking && F.phase === 'attack' && !out.hits.length) {
        const c = Math.cos(Math.atan2(p.x - f.x, p.z - f.z) - f.dir),
          r = Math.hypot(p.x - f.x, p.z - f.z);
        if (c > 0.5) out.near = Math.min(out.near, r);
      }
      const last = out.hits.at(-1);
      if (last?.dmg && !moved && f.state === 'down') {
        moved = F.clock - last.t;
        out.way = null;
      }
      if (moved && out.way === null && F.clock - last.t > moved + 0.15)
        out.way = Math.cos(Math.atan2(f.x - x, f.z - z) - f.dir);
      if (p.phase === 'STRIKE' && p.trails[1]) two &&= p.weapon.held.parts.length === 2;
      return F.phase === 'command';
    });
    return { ...out, moved, two, dir };
  });
  ok(
    `${n} 相手の向きの真後ろ0.8〜1.2mへ回り、正面からは近づかない`,
    o.hits.length === 3 &&
      o.hits.every((h) => h.back < -0.9) &&
      // 3段目のとどめ（todome）だけは、背中に密着する
      o.hits.slice(0, 2).every((h) => h.d > 0.75 && h.d < 1.35) &&
      o.near > 1.3,
    JSON.stringify([o.hits, o.near]),
  );
  ok(
    `${n} 浅い斬り・交差斬り・とどめの3段で、数字は締めに1回`,
    o.hits.map((h) => h.dmg > 0).join() === 'false,false,true' && o.two,
  );
  ok(`${n} 残像で回り込み、煙はとどめの1回まで`, o.smoke <= 1 && o.ghosts >= 4, `${o.smoke},${o.ghosts}`);
  ok(`${n} とどめで、前へ吹き飛ぶ`, o.moved > 0 && o.moved < 0.2 && o.way > 0.9, `${o.moved},${o.way}`);
  ok(`${n} 技名と顔のカットインが出る`, o.cut === '双影・背後襲', o.cut);
  ok(`${n} エラーなし`, d.errors.length === 0, d.errors.join('|'));
  await d.browser.close();
};
groups['猫の番とユニット必殺'] = async (n) => {
  for (const gear of ['fists', 'rulers', 'harisen', 'stapler', 'psy']) {
    const d = await open(runAt(0, [-6, -40, 0], { hero: 'fumiriya', gear, owned: [gear] }), {}),
      get = (f, a) => d.page.evaluate(f, a);
    const o = await get(() => {
      const g = __game;
      g.frame = () => {};
      duel(g.story.actors.find((q) => q.def.foe === 'jerk'));
      const w = g.world,
        F = w.fight,
        p = g.player,
        f = F.target,
        out = {};
      f.maxHp = f.hp = 1e6;
      f.steady(1e6);
      p.maxHp = p.hp = 1e5;
      AUTO = { react: 'dodge', cat: false };
      const pal = () => run(40, () => (F.phase === 'command' && F.choose({ kind: 'guard' }), F.phase === 'cat'));
      pal();
      g.updateHud(null);
      g.ui.update(0.01);
      out.rows = [...document.querySelectorAll('#cmd .row')].map((e) => e.dataset.k).join();
      out.wrong = F.choose({ kind: 'attack' });
      const hp = f.hp;
      out.punch = F.choose({ kind: 'paw', id: 'punch' });
      run(1);
      out.hurt = hp - f.hp;
      pal();
      out.tired = F.blocked({ kind: 'paw', id: 'punch' });
      F.choose({ kind: 'watch' });
      AUTO = { react: 'dodge' };
      until('command');
      p.gauge = 100;
      const was = f.hp;
      let cut = '',
        top = 0;
      const arte = w.events.arte;
      w.events.arte = (...a) => ((cut = a[0]), arte(...a));
      out.unit = F.choose({ kind: 'special', want: 'unit' });
      run(20, () => ((top = Math.max(top, w.cat.model.group.scale.x)), F.phase === 'command' && F.rounds > 1));
      Object.assign(out, { cut, name: p.finisher('unit').name, top, did: was - f.hp, gauge: p.gauge });
      p.gauge = 100;
      out.again = F.blocked({ kind: 'special', want: 'unit' });
      out.solo = F.blocked({ kind: 'special', want: 'solo' });
      return out;
    });
    const t = `${n} ${gear}`;
    ok(
      `${t} 猫の番に、手を選べる`,
      /paw-punch/.test(o.rows) && /paw-claw/.test(o.rows) && /watch/.test(o.rows),
      o.rows,
    );
    ok(`${t} 猫パンチが当たり、次の番は休む`, !o.punch && o.hurt > 5 && !!o.wrong && !!o.tired, JSON.stringify(o));
    ok(
      `${t} ユニット必殺を猫と出せる。続けては出せない`,
      !o.unit && o.cut === o.name && o.did > 100 && o.gauge < 60 && !!o.again && !o.solo && o.top < 4,
      JSON.stringify(o),
    );
    ok(`${t} エラーなし`, d.errors.length === 0, d.errors.join('|'));
    await d.browser.close();
  }
};
groups['魔晶石と闇商人'] = async (n) => {
  const orbs = [
      'power',
      'life',
      'keen',
      'keen',
      'zeal',
      'haste',
      'guard',
      'tyrant',
      'sun',
      'epoch',
      'midas',
      'sage',
    ].map((id, i) => ({ uid: i + 1, id, xp: i % 3 ? 0 : 30 })),
    arms = { fists: { rank: 25, kind: 0, kinds: [0], nodes: [], slots: [1, 2] } },
    d = await open(
      runAt(0, [-6, -40, 0], { hero: 'fumiriya', gear: 'fists', owned: ['fists'], money: 9e7, orbs, arms }),
      {},
    ),
    get = (f, a) => d.page.evaluate(f, a),
    tap = async (a) => {
      await d.button(`[data-a=${a}]`);
      await sleep(400);
    };
  // 街の闇商人に話しかけて買う
  const near = await get(() => {
    const g = __game,
      a = g.story.actors.find((q) => q.def.id === 'shop-dark');
    g.player.x = a.x + Math.sin(a.def.dir) * 1.4;
    g.player.z = a.z + Math.cos(a.def.dir) * 1.4;
    return g.story.near(g.player.x, g.player.z)?.a?.def.id;
  });
  await get(() => __game.talkTo(__game.story.actors.find((q) => q.def.id === 'shop-dark')));
  await chat(d, 0);
  await sleep(400);
  const layout = await get(LAYOUT);
  await d.page.screenshot({ path: `${SHOTS}store-dark.png` });
  await tap('ruin');
  await tap('buy');
  const poor = await get(() => __game.life.money);
  await tap('kind-crit');
  const kinds = await get(() => [...document.querySelectorAll('.ledger .line')].map((e) => e.dataset.a).join());
  await tap('truth');
  await tap('buy');
  const got = await get(() => [__game.life.money, __game.life.orbs.at(-1).id].join());
  await tap('kind-all');
  await tap('back');
  const end = await get(() => [__game.mode, __game.paused].join());
  ok(
    `${n} 闇商人に話すと買え、お金が足りなければ断られ、街へ戻る`,
    near === 'shop-dark' && poor === 9e7 && got === '82000000,truth' && end === 'play,false',
    JSON.stringify([near, poor, got, end]),
  );
  ok(`${n} 分類で絞れる`, kinds === 'aurora,truth,heaven,keen', kinds);
  // はめる画面：表を下まで送っても、穴と分類は見えたまま
  await get(() => {
    const g = __game;
    g.pause();
    g.ui.forge(g.life, g.actions.forge, () => g.resume());
  });
  await sleep(400);
  await tap('tab-orb');
  layout.push(...(await get(LAYOUT)));
  const top = await get(() => {
    const L = document.querySelector('.scroller'),
      at = () =>
        ['.holes', '.kinds', '.ledger > p']
          .map((q) => {
            const r = document.querySelector(q).getBoundingClientRect();
            return [r.left, r.top, r.width].map(Math.round).join();
          })
          .join('/'),
      was = at();
    L.scrollTop = 9999;
    return { moved: L.scrollTop, same: was === at() };
  });
  await d.page.screenshot({ path: `${SHOTS}orb-ledger.png` });
  ok(`${n} 表を送っても、穴・分類・見出しは動かない`, top.moved > 50 && top.same, JSON.stringify(top));
  await tap('hole2');
  await tap('kind-crit');
  await tap('orb13');
  const crit = await get(() => [__game.life.arms.fists.slots.join(), __game.player.mine.crit]);
  ok(`${n} 心眼をはめると、会心率が100%を超える`, crit[0].startsWith('1,2,13') && crit[1] >= 1, crit.join(' '));
  ok(`${n} 文字とボタンの大きさ`, !layout.length, layout.join(' / '));
  // 戦いでの効き目
  const o = await get(() => {
    const g = __game,
      p = g.player,
      none = { ...p.traits };
    for (const k of Object.keys(none)) none[k] = 0;
    g.ui.closeSheet();
    g.resume();
    g.frame = () => {};
    p.traits = { ...none, start: 60, revive: 1 };
    const save = g.grown.bind(g);
    g.grown = () => {};
    duel(
      g.story.actors.find((q) => q.def.foe === 'jerk'),
      false,
    );
    const F = (window.F = g.world.fight),
      out = {};
    g.world.cat.away = true;
    Math.random = () => 0.5;
    AUTO = { react: 'hurt' };
    until('command');
    out.start = p.gauge;
    const foes = () => {
        for (const f of g.world.living) {
          f.maxHp = f.hp = 1e5;
          f.recover();
          f.steady(1e9);
          f.choose = () => ({ name: '試し', kind: 'swing', dmg: 20, beats: [0.8], poses: ['straight'], heavy: false });
        }
      },
      turn = () => {
        const n = F.rounds;
        F.choose({ kind: 'attack' });
        run(40, () => F.rounds > n && F.phase === 'command');
      };
    p.maxHp = 1e4;
    const one = (t, hp) => {
      foes();
      p.traits = { ...none, ...t };
      p.hp = hp;
      const f = F.target,
        was = f.hp;
      turn();
      return { hp: p.hp, dealt: was - f.hp };
    };
    out.plain = one({}, 5000);
    out.leech = one({ leech: 1 }, 5000);
    out.regen = one({ regen: 0.2 }, 5000);
    out.thorns = one({ thorns: 8 }, 5000);
    p.lives = 1;
    foes();
    p.traits = { ...none, revive: 1 };
    p.hp = 1;
    for (let i = 0; i < 3 && p.lives; i++) turn();
    out.revive = [p.hp, p.lives, p.isDown];
    foes();
    p.traits = { ...none, again: 1 };
    p.hp = 5000;
    let foe = 0;
    F.choose({ kind: 'attack' });
    const n = F.rounds;
    run(20, () => {
      if (F.actor) foe++;
      return F.rounds > n && F.phase === 'command';
    });
    out.again = [F.rounds - n, foe];
    // 最後の1人を反射で倒しても、勝って終わる
    const L = g.world.living;
    for (const f of L.slice(1)) f.hp = 0.001;
    p.traits = { ...none, exec: 1 };
    const live = g.world.living.length;
    foes();
    turn();
    out.exec = [live, g.world.living.length];
    g.grown = save;
    return out;
  });
  ok(`${n} 開戦時のやる気`, o.start >= 60, o.start);
  ok(`${n} 吸命で体力が戻る`, o.leech.hp > o.plain.hp + 5, JSON.stringify(o));
  ok(`${n} 霊泉で番ごとに回復`, o.regen.hp > o.plain.hp + 1000, JSON.stringify(o));
  ok(`${n} 鏡面で返す`, o.thorns.dealt > o.plain.dealt + 50, JSON.stringify(o));
  ok(`${n} 不死鳥で起き上がる`, o.revive[0] > 9000 && o.revive[1] === 0 && !o.revive[2], JSON.stringify(o));
  ok(`${n} 双星で続けて動く`, o.again[0] === 1 && o.again[1] === 0, JSON.stringify(o));
  ok(`${n} 滅殺で一撃`, o.exec[1] < o.exec[0], JSON.stringify(o));
  ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
  await d.browser.close();
};
groups['店と持ち物'] = async (n) => {
  const d = await open(runAt(0, [-6, -40, 0], { money: 9000 }), {}),
    get = (f, a) => d.page.evaluate(f, a);
  for (const [id, item] of [
    ['drug', 'salve'],
    ['burger', 'burger'],
    ['cafe', 'cake'],
  ]) {
    await get((id) => {
      const g = __game,
        a = g.story.actors.find((q) => q.def.id === `shop-${id}`);
      g.player.x = a.x + Math.sin(a.def.dir) * 1.4;
      g.player.z = a.z + Math.cos(a.def.dir) * 1.4;
      g.player.hp = 40;
      g.life.bag = {};
    }, id);
    await sleep(500);
    const near = await get(() => __game.story.near(__game.player.x, __game.player.z)?.a?.def.id);
    await get((id) => __game.talkTo(__game.story.actors.find((q) => q.def.id === `shop-${id}`)), id);
    await chat(d, 0);
    await sleep(400);
    const layout = await get(LAYOUT);
    await d.page.screenshot({ path: `${SHOTS}store-${id}.png` });
    const was = await get(() => __game.life.money);
    await d.button(`[data-a=${item}]`);
    await sleep(400);
    const got = await get((item) => [__game.life.bag[item], __game.life.money], item);
    await d.button('[data-a=bag]');
    await sleep(400);
    layout.push(...(await get(LAYOUT)));
    await d.page.screenshot({ path: `${SHOTS}bag-${id}.png` });
    await d.button(`[data-a=${item}]`);
    await sleep(400);
    const hp = await get((item) => [__game.player.hp, __game.life.bag[item] ?? 0], item);
    await d.button('[data-a=back]');
    await sleep(400);
    await d.button('[data-a=back]');
    await sleep(400);
    const end = await get(() => [__game.mode, __game.paused]);
    ok(
      `${n} ${id}：店員に話すと買え、持ち物から使えて、街へ戻る`,
      near === `shop-${id}` &&
        got[0] === 1 &&
        got[1] < was &&
        hp[0] > 45 &&
        hp[1] === 0 &&
        end[0] === 'play' &&
        !end[1],
      JSON.stringify([near, was, got, hp, end]),
    );
    ok(`${n} ${id}：文字とボタンの大きさ`, !layout.length, layout.join(' / '));
  }
  ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
  await d.browser.close();
};
groups['武器の持ち替えと勝利'] = async (n) => {
  const PAIR = {
    harisen: 'torso',
    rulers: 'hips',
    stapler: 'legR1',
    psy: 'hips',
  };
  const d = await open(runAt(0, [-6, -40, 0], { hero: 'fumiriya', gear: 'harisen', owned: Object.keys(PAIR) }), {});
  const all = await d.page.evaluate((PAIR) => {
    const g = __game,
      p = g.player,
      out = {};
    const HAND = () => 'handR';
    g.frame = () => {};
    Math.random = () => 0.99;
    for (const [id, bone] of Object.entries(PAIR)) {
      g.life.gear = id;
      g.grown();
      duel(
        g.story.actors.find((q) => q.def.foe === 'jerk'),
        false,
      );
      const F = g.world.fight;
      p.maxHp = p.hp = 1e4;
      for (const f of g.world.living) f.maxHp = f.hp = 1e6;
      until('command');
      for (let i = 0; i < 40; i++) g.tick(1 / 60);
      const h = p.weapon.held,
        root = () => h.parts[0].parent?.parent,
        m = p.model,
        r = { id: h.id, hand: root() === m.bone[HAND(id)], idle: m.poseName, hold: m.hold2, steps: [] };
      // 1撃の間に、関節が1コマで大きく飛ばない
      F.choose({ kind: 'attack' });
      let was = {},
        jump = 0;
      const phases = new Set();
      for (let i = 0; i < 420 && (i < 20 || F.phase === 'attack'); i++) {
        g.tick(1 / 60);
        phases.add(p.phase);
        for (const b of ['handL', 'handR', 'armL1', 'armL2', 'armR1', 'armR2', 'legL2', 'legR2']) {
          const q = m.bone[b].quaternion;
          if (was[b]) jump = Math.max(jump, (was[b].angleTo(q) * 180) / Math.PI);
          was[b] = q.clone();
        }
      }
      r.jump = jump;
      r.phases = phases.size;
      for (const f of [...g.world.living]) {
        f.hp = 0;
        g.battle.fallen.push(f);
      }
      g.win();
      g.battle.spoils ??= null;
      let ends = 0;
      for (let i = 0; i < 300 && g.mode === 'victory' && !ends; i++) {
        g.tick(1 / 60);
        const s = g.victory[0];
        if (r.steps.at(-1)?.[0] !== s) r.steps.push([s, h.stowed]);
        if (s === 'VICTORY_POSE') r.smile = !!m.smile;
        if (s === 'RESULT_UI') ends = 1;
      }
      r.at = !bone || root() === m.bone[bone];
      // 次の戦いの前に、必ず手へ戻る
      p.fight();
      const n = p.weapon.held;
      r.back = !n.stowed && n.parts[0].parent.parent === m.bone[HAND(id)] && !m.smile && !p.blade;
      out[id] = r;
      g.ui.closeSheet();
      g.dropBattle();
      g.setMode('play');
      p.reset(-6, -40, 100, 0);
    }
    return out;
  }, PAIR);
  for (const [id, r] of Object.entries(all)) {
    const at = `${n} ${id}`,
      s = r.steps.map((q) => q[0]).join('>');
    ok(`${at} 選んだ武器を手に持つ`, r.id === id && r.hand, JSON.stringify(r));
    ok(`${at} 素手の構えを流用しない`, r.idle !== 'idle', r.idle);
    ok(`${at} 5つの段階を通る`, r.phases >= 5, r.phases);
    ok(`${at} 関節が1コマで飛ばない`, r.jump < 50, r.jump);
    ok(`${at} しまう→姿勢→戦績の順に進む`, s === 'WAIT>VICTORY_SHEATHE>VICTORY_POSE>RESULT_UI', s);
    ok(`${at} 決めの姿勢では、しまい終えて笑顔になる`, r.steps[2]?.[1] && r.smile && r.at, JSON.stringify(r));
    ok(`${at} 次の戦いで手に戻る`, r.back, JSON.stringify(r));
  }
  for (const id of ['harisen']) ok(`${n} ${id} は構えで両手を添える`, all[id].hold > 0.8, all[id].hold);
  // 主人公ごとに手の大きさが違っても、柄の芯が手のひらの中心を通り、鍔と柄頭が手に触れない
  const grips = await d.page.evaluate(() => {
    const g = __game,
      p = g.player,
      V = g.world.cam.cam.position.constructor,
      out = [];
    for (const hero of ['f', 'm'])
      for (const id of ['rulers', 'harisen']) {
        g.life.gear = id;
        g.grown();
        p.become('shino', hero, 'suit');
        p.fight();
        const m = p.model,
          h = p.weapon.held,
          q = m.palm;
        // 頂点側の親指の曲げと同じ式で、親指がどこまで出るかを測る
        const G = m.near.attributes,
          fing = m.bones.indexOf(m.bone.fingR1),
          abs = new V();
        for (let b = m.bone.handR; b?.isBone; b = b.parent) abs.add(m.rest[m.bones.indexOf(b)]);
        const own = [m.bones.indexOf(m.bone.handR), fing, m.bones.indexOf(m.bone.fingR2)];
        for (let i = 0; i < 30; i++) {
          m.pose(m.stance.idle, i / 60, 0.1);
          m.update(1 / 60);
          p.hold(1 / 60);
        }
        const { x: R } = m.sway.thumb.value;
        let far = 0;
        for (let i = 0; i < G.position.count; i++) {
          let s = 0;
          for (let k = 0; k < 4; k++)
            if (own.includes(G.skinIndex.getComponent(i, k))) s += G.skinWeight.getComponent(i, k);
          const z = G.position.getZ(i) - abs.z - q.band[1],
            x = G.position.getX(i) - abs.x,
            y = G.position.getY(i) - abs.y;
          if (s >= 0.5 && z > 0 && y < q.w * 0.3) {
            far = Math.max(far, (R - x) * Math.sin((z * 0.62) / R));
          }
        }
        m.group.updateMatrixWorld(true);
        const part = h.parts[0],
          at = part.worldToLocal(m.bone.handR.localToWorld(q.at.clone())),
          // 刃の向きを上として、指が並ぶ範囲の両端
          ends = q.band
            .map((z) => part.worldToLocal(m.bone.handR.localToWorld(new V(q.at.x, q.at.y, z))).y)
            .sort((a, b) => a - b),
          // 芯の近くを除いた、手より上と下でいちばん近い出っ張り
          P = part.children[0].geometry.attributes.position;
        let up = 9,
          down = -9;
        for (let i = 0; i < P.count; i++)
          if (Math.hypot(P.getX(i), P.getZ(i)) > q.r * 1.35) {
            const y = P.getY(i);
            if (y > at.y) up = Math.min(up, y);
            else down = Math.max(down, y);
          }
        out.push({
          hero,
          id,
          w: q.w,
          off: Math.hypot(at.x, at.z),
          at: at.y,
          up: up - ends[1] - far,
          down: ends[0] - down,
          far: far / q.w,
        });
      }
    return out;
  });
  const worst = (f) => grips.reduce((a, b) => (f(b) > f(a) ? b : a));
  const off = worst((q) => Math.hypot(q.off, q.at));
  ok(`${n} 柄の芯が手のひらの中心を通る`, off.off < 0.002 && Math.abs(off.at) < 0.002, JSON.stringify(off));
  const near = worst((q) => -Math.min(q.up, q.down));
  ok(`${n} 鍔と柄頭が、指・親指・手首に触れない`, Math.min(near.up, near.down) > near.w * 0.03, JSON.stringify(near));
  if (process.env.SHOW) console.log(JSON.stringify(grips));
  ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
  await d.browser.close();
};

groups['技の時計と敵の状態'] = async (n) => {
  const all = ['fists', 'rulers', 'harisen', 'stapler', 'psy'];
  const one = async (gear) => {
    const d = await open(runAt(0, [-6, -40, 0], { hero: 'fumiriya', gear, owned: [gear] }), { ratio: 0.1 });
    const r = await d.page.evaluate((psy) => {
      const g = __game;
      g.frame = () => {};
      duel(g.story.actors.find((q) => q.def.foe === 'jerk'));
      const w = g.world,
        F = w.fight,
        p = g.player,
        B = w.fx.blaze,
        f = F.target,
        bad = [],
        tops = [],
        turnOf = (q, a) => q.angleTo(a) * 57.3;
      AUTO = { react: 'dodge' };
      w.cat.away = true;
      p.mine = { ...p.mine, rank: 30, speed: 1 };
      const enter = f.enter.bind(f);
      let log = [];
      f.enter = (s) => {
        const from = f.state,
          done = enter(s);
        if (done) log.push(`${from}>${s}`);
        return done;
      };
      for (const m of [F.attack, ...F.techs]) {
        p.hp = p.maxHp = 1e5;
        f.maxHp = f.hp = 1e6;
        f.steady(1e6);
        until('command');
        run(0.4);
        p.gauge = 300;
        p.line.stray = 0;
        log = [];
        const early = [],
          ghosts = B.ghosts.length,
          took = f.takeHit.bind(f);
        let hit = -1,
          react = -1,
          step = 0,
          was = null,
          top = 0,
          where = '',
          high = 0,
          hang = 0;
        for (const k of ['slash', 'trace', 'streak']) {
          const o = Object.getPrototypeOf(B)[k].bind(B);
          B[k] = (...a) => {
            if (p.phase === 'ANTICIPATION') early.push(k);
            return o(...a);
          };
        }
        f.takeHit = (h) => {
          const r = took(h);
          if (h.dmg && hit < 0) hit = h.delay ? -2 : step;
          return r;
        };
        F.choose(m === F.attack ? { kind: 'attack' } : { kind: 'tech', m });
        run(25, () => {
          step++;
          if (hit >= 0 && react < 0 && (f.state === 'hit' || f.state === 'down')) react = step - 1 - hit;
          if (F.phase === 'attack') {
            const now = p.model.bones.map((b) => b.quaternion.clone());
            if (was)
              now.forEach((q, i) => {
                if (i && turnOf(q, was[i]) > top) {
                  top = turnOf(q, was[i]);
                  where = `${p.model.bones[i].name}@${p.model.poseName}`;
                }
              });
            was = now;
            if (p.y > high + 1e-4) ((high = p.y), (hang = 0));
            else if (high > 1 && p.y > high - 1e-4) hang += F.dt;
          } else was = null;
          return F.phase === 'watch' || F.actor !== null;
        });
        for (const k of ['slash', 'trace', 'streak']) delete B[k];
        f.takeHit = took;
        run(3, () => f.state === 'idle');
        const o = f.model.group,
          left = [f.y, f.vy, f.kx, f.kz, f.spin, o.rotation.x, o.rotation.z, f.model.opacity - 1];
        if (p.line.stray) bad.push(`${m.name} 段階の外の光 ${p.line.stray}`);
        // 反撃の構え（弾いた瞬間）と、舞台の技（残像・火花・三日月などの出番を台本で決めている）は、溜めの間にも光る
        if (early.length && m.way !== 'counter' && !m.stage && !psy)
          bad.push(`${m.name} 溜めの間の斬撃 ${early.join()}`);
        if (hit !== -2 && react !== 0) bad.push(`${m.name} 敵の反応が${react}コマ後`);
        if (top > 70) bad.push(`${m.name} 1コマで${top.toFixed(0)}度 ${where}`);
        if (f.state !== 'idle' || left.some((v) => Math.abs(v) > 1e-3))
          bad.push(`${m.name} 敵が戻らない ${f.state} ${left.map((v) => v.toFixed(3)).join()}`);
        if (!log.some((s) => /(recover|hit)>idle/.test(s))) bad.push(`${m.name} 起き上がらない ${log.join()}`);
        if (B.ghosts.length !== ghosts) bad.push(`${m.name} 残像を戦いの途中で作った`);
        if (m.name === '天翔兜割') tops.push(high, hang, p.model.poseName);
      }
      return { bad, tops, ghosts: B.ghosts.length };
    }, gear === 'psy');
    ok(
      `${n} ${gear} 光は段階の中だけ、敵は当たった歩で反応して元に戻り、関節が飛ばない`,
      !r.bad.length,
      r.bad.join(' / '),
    );
    if (gear === 'harisen')
      ok(`${n} 天翔兜割は5m以上跳び、カットインの間、頂点にとどまる`, r.tops[1] > 0.5 && r.tops[0] > 5, r.tops.join());
    ok(`${n} ${gear} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  };
  // 同時に開くとメモリが足りず、ブラウザが落ちる
  for (const gear of all) await one(gear);
};
groups['満額の数字と武器での反撃'] = async (n) => {
  const d = await open(runAt(0, [-6, -40, 0], { hero: 'fumiriya', gear: 'rulers', owned: ['rulers'] }), { ratio: 0.1 });
  const r = await d.page.evaluate(() => {
    const g = __game;
    g.frame = () => {};
    const out = { low: [], counter: [] };
    duel(g.story.actors.find((q) => q.def.foe === 'jerk'));
    const w = g.world,
      F = w.fight,
      p = g.player,
      f = F.target;
    w.cat.away = true;
    let nums = [];
    const popup = w.events.popup;
    w.events.popup = (t, x, y, z, c) => {
      if (/dmg/.test(c)) nums.push(+t);
      popup(t, x, y, z, c);
    };
    for (const id of ['fists', 'rulers', 'harisen', 'stapler', 'psy']) {
      p.dropWeapon();
      p.own = id;
      p.draw(true);
      for (const kind of ['swing', 'shot']) {
        AUTO = { react: 'parry' };
        until('command');
        p.hp = p.maxHp = 1e5;
        f.maxHp = f.hp = 1e6;
        f.recover();
        f.steady(1e9);
        f.choose = () => ({ name: '試し', kind, dmg: 20, beats: [0.8], poses: ['straight'] });
        F.choose({ kind: 'guard' });
        const seen = new Set();
        nums = [];
        run(30, () => {
          if (F.actor === f && p.model.poseName.startsWith('swing:')) seen.add(p.model.poseName.slice(6));
          return F.phase === 'command' && (seen.size > 0 || !!F.choose({ kind: 'guard' }));
        });
        const want = p.style.counter;
        if ([...seen].join() !== want || !nums.length)
          out.counter.push(`${id} ${kind} ${[...seen].join()} ${nums.length}`);
      }
    }
    // 残りの体力が 1 でも、与えた威力の全部を出す
    AUTO = { react: 'dodge' };
    until('command');
    p.gauge = 100;
    f.hp = 1;
    nums = [];
    F.choose({ kind: 'special', want: 'solo' });
    run(20, () => nums.length > 0);
    out.low = nums;
    return out;
  });
  ok(
    `${n} 受け流した後は、どの武器も自分の武器で反撃する。飛び道具を弾いた後も同じ`,
    !r.counter.length,
    r.counter.join(' / '),
  );
  ok(`${n} 倒す一撃でも、数字は残りの体力で切らずに満額を出す`, r.low[0] > 100, r.low.join());
  ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
  await d.browser.close();
};

groups['武器を順に切り替える確認用の表示'] = async (n) => {
  const d = await open(
    runAt(0, [-6, -40, 0], { phase: 'commute', day: 3, hero: 'fumiriya', gear: 'rulers', owned: ['rulers'] }),
    {
      ratio: 0.3,
    },
  );
  const r = await d.page.evaluate(() => {
    const g = __game;
    g.frame = () => {};
    let T = 1e6;
    const one = () => {
      T += 1000 / 60;
      g.tick(1 / 60, T);
      g.inspect();
    };
    g.enrage(g.story.actors.find((q) => q.def.foe === 'jerk'));
    g.battle.step = 'shut';
    g.modeT = 9;
    g.updateEncounter();
    if (g.mode === 'intro') g.endIntro();
    else g.engage();
    g.world.cat.away = true;
    const F = g.world.fight,
      p = g.player,
      V = p.model.group.position.constructor,
      tap = (k) =>
        document.querySelector(`#probe [data-p=${k}]`).dispatchEvent(new Event('pointerdown', { bubbles: true })),
      text = () => document.querySelector('#probe')?.innerText ?? '';
    for (const f of g.world.living) f.maxHp = f.hp = 1e6;
    p.hp = p.maxHp = 1e6;
    const until = (f, n = 1500) => {
      while (n-- && !f()) one();
    };
    until(() => F.phase === 'command');
    g.paused = false;
    // 設定の「武器と動きの表示」と同じ切り替え
    g.ui.probe(false);
    const hidden = !document.querySelector('#probe');
    window.__panel(true);
    one();
    const out = [];
    for (let i = 0; i < 10; i++) {
      const id = p.own;
      F.choose({ kind: 'attack' });
      until(() => F.phase !== 'command');
      let bend = -9,
        head = -9,
        far = 0,
        clips = new Set();
      until(() => {
        if (/^(swing:|release$)/.test(p.model.poseName) && (p.phase === 'STRIKE' || p.phase === 'IMPACT')) {
          clips.add(text().split('動き ')[1]?.split('\n')[0]);
          const up = (b) => {
            const m = p.model.bone[b],
              a = m.getWorldPosition(new V()),
              q = m
                .localToWorld(new V(0, 1, 0))
                .sub(a)
                .normalize();
            return Math.atan2(q.x * Math.sin(p.dir) + q.z * Math.cos(p.dir), q.y);
          };
          p.model.group.updateMatrixWorld(true);
          bend = Math.max(bend, up('torso'));
          head = Math.max(head, up('head'));
          far = p.weapon.held.tip / (p.model.height / p.model.scale);
        }
        return F.phase === 'command';
      });
      const name = text().includes(`武器 ${id}`);
      out.push({ id, name, clips: clips.size, bend: +bend.toFixed(2), head: +head.toFixed(2), far: +far.toFixed(2) });
      tap('swap');
      one();
    }
    tap('clamp');
    one();
    const off = /姿勢の上限 OFF/.test(text());
    tap('clamp');
    tap('fix');
    one();
    const raw = /補正 OFF/.test(text());
    tap('fix');
    one();
    const b = [...document.querySelectorAll('#probe button')].map((e) => e.getBoundingClientRect().height);
    return { hidden, out, off, raw, low: Math.min(...b), back: p.own };
  });
  ok(`${n} はじめは出ていない`, r.hidden);
  ok(
    `${n} 5種の武器を2周する`,
    new Set(r.out.map((q) => q.id)).size === 5 && r.back === 'rulers',
    JSON.stringify(r.out),
  );
  ok(
    `${n} 武器と動きの名前が出る`,
    r.out.every((q) => q.name && q.clips),
    JSON.stringify(r.out),
  );
  ok(`${n} 補正と上限を切り替えられる`, r.off && r.raw);
  ok(`${n} ボタンの高さ`, r.low >= 43, r.low);
  ok(
    `${n} 攻撃中の胸の倒れが34度まで`,
    r.out.every((q) => q.bend < 0.6),
    JSON.stringify(r.out),
  );
  ok(
    `${n} 攻撃中の顔の倒れが20度まで`,
    r.out.every((q) => q.head < 0.35),
    JSON.stringify(r.out),
  );
  if (process.env.SHOW) console.log(JSON.stringify(r.out));
  ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
  await d.browser.close();
};

groups['木人道場'] = async (n) => {
  const save = freshSave(runAt(0, [-6, -40, 0])),
    d = await phone(s.url, { save });
  const kept = () => d.page.evaluate(() => localStorage.getItem('shukkin-musou-save')),
    before = await kept();
  await d.button('[data-a=dojo]');
  await d.page.waitForFunction(() => __game.dojo.on && __game.mode === 'play', null, { timeout: 90000 });
  // 全武器・全技を最後まで打つ。続けて、途中で打ち切って次へ移る
  const r = await d.page.evaluate(() => {
    const g = __game,
      D = g.dojo,
      out = { n: 0, stuck: [], hurt: [], home: [] };
    g.frame = () => {};
    D.show = () => {};
    const go = (sec, end) => {
      for (let i = 0; i < sec * 60; i++) {
        g.tick(1 / 60);
        if (end()) return true;
      }
      return false;
    };
    for (const foes of [1, 3]) {
      D.crowd(foes);
      for (const id of ['fists', 'rulers', 'harisen', 'stapler', 'psy']) {
        D.gear(id);
        const L = D.moves();
        for (const m of L) {
          D.play(m.key);
          out.n++;
          if (!go(25, () => D.going) || !go(25, () => !D.going)) out.stuck.push(id + m.key);
          if (g.world.foes.some((f) => f.hp < f.maxHp) || g.world.foes.length !== foes) out.hurt.push(id + m.key);
        }
        for (const m of L) {
          D.play(m.key);
          go(0.5 + (out.n % 5) * 0.4, () => false);
        }
        D.play('attack');
        go(0.1, () => false);
        if (Math.hypot(g.player.x, g.player.z - 3.4) > 1.5 || g.player.special) out.home.push(id);
      }
    }
    return out;
  });
  ok(`${n} 全武器・全技が最後まで打てる`, r.n >= 90 && !r.stuck.length, JSON.stringify(r));
  ok(`${n} 木人は倒れず、数も変わらない`, !r.hurt.length, JSON.stringify(r.hurt));
  ok(`${n} 途中で打ち切っても、初めの姿に戻る`, !r.home.length, JSON.stringify(r.home));
  ok(`${n} 遊んでいる保存に触れない`, before === (await kept()));
  // 見た目の画面：着替え・動き・寄り方を替えても止まらず、技に戻れる
  const look = await d.page.evaluate(async () => {
    const g = __game,
      D = g.dojo,
      L = D.look,
      bad = [];
    L.open();
    for (const id of ['stand', 'walk', 'run', 'stop', 'turn', 'gale']) {
      L.page = 'act';
      L.choose(id);
      for (let i = 0; i < 120; i++) L.update(1 / 60);
      const p = g.player;
      if (![p.x, p.z, p.dir].every(Number.isFinite)) bad.push(id);
    }
    L.page = 'wear';
    L.choose('tweed');
    const wear = g.life.outfit;
    L.close();
    D.dress();
    D.play('attack');
    for (let i = 0; i < 1500 && !D.going; i++) g.tick(1 / 60);
    return { bad, wear, back: D.going };
  });
  ok(
    `${n} 見た目を替えて動きを確かめ、技に戻れる`,
    !look.bad.length && look.wear === 'tweed' && look.back,
    JSON.stringify(look),
  );
  ok(`${n} 見た目を試しても、決めるまで保存に触れない`, before === (await kept()));
  ok(`${n} エラーなし`, !d.errors.length, d.errors.slice(0, 2).join());
  await d.browser.close();
};

const only = process.argv.slice(2),
  q = Object.entries(groups).filter(([k]) => !only.length || only.some((o) => k.includes(o)));
const run = async ([k, f]) => {
  const used = [];
  try {
    await mine.run(used, () => f(k));
  } catch (e) {
    ok(k, false, e.message.split('\n')[0]);
  }
  for (const d of used) await d.browser.close().catch(() => {});
};
// 押すタイミングを見る組は、並列の負荷で送信が遅れないよう先に単独で行う
for (let i; (i = q.findIndex(([k]) => k.startsWith('タッチ'))) >= 0;) await run(q.splice(i, 1)[0]);
// メモリの少ない機械では、JOBS=1 で1組ずつ走らせる
await Promise.all(
  Array.from({ length: +(process.env.JOBS ?? 4) }, async () => {
    for (let g; (g = q.shift());) await run(g);
  }),
);
s.stop();
console.log(bad ? `失敗 ${bad} 件` : '全て成功');
process.exit(bad ? 1 : 0);

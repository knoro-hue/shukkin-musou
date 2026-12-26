/** 表示・タッチ・保存・終盤の確認。npm run build && npm run test:checks */
import { freshSave, life, phone, runAt, serve, sleep, SHOTS } from './lib.mjs';

const s = await serve(4800 + Math.floor(Math.random() * 150));
let bad = 0;
const ok = (name, v, info = '') => {
  if (!v) bad++;
  console.log(`${v ? 'OK  ' : 'NG  '} ${name} ${v ? '' : info}`);
};
const open = async (run, o = {}) => {
  const d = await phone(s.url, { save: freshSave(run, o.tut ?? true), ...o });
  if (run) {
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
const state = (d) => d.page.evaluate(() => __game.player.state);
/** 敵を動かさず置くだけの練習相手 */
const dummy = (d, x = 0, z = -8.4) =>
  d.page.evaluate(
    ([x, z]) => {
      const g = __game;
      const f = duel(g.story.actors.find((q) => q.def.foe === 'jerk'))[0];
      g.world.practice = 'calm';
      f.update = () => {};
      f.x = x;
      f.z = z;
      g.world.cat.wait = 1e9;
      g.player.reset(0, 7, 100, 0);
      g.player.draw();
    },
    [x, z],
  );

const LAYOUT = () => {
  const S = __game.screen,
    root = { width: S.w, height: S.h },
    box = (e) => {
      const r = e.getBoundingClientRect(),
        o = document.getElementById('app').getBoundingClientRect();
      return S.turned
        ? {
            left: r.top,
            right: r.bottom,
            top: innerWidth - r.right,
            bottom: innerWidth - r.left,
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
      const m = e.closest('.sheet > .main');
      return !!m && m.scrollHeight > m.clientHeight + 1;
    },
    out = [],
    vis = (e) => {
      const c = getComputedStyle(e);
      return e.offsetParent !== null && c.visibility !== 'hidden' && +c.opacity > 0.05;
    };
  const btns = [...document.querySelectorAll('#app button')].filter(vis),
    sheet = document.querySelector('.sheet');
  const use = btns.filter((b) => !sheet || sheet.contains(b)).map((b) => ({ b, r: box(b) }));
  for (const { b, r } of use) {
    const n = b.textContent.trim() || b.id;
    if (r.left < -0.5 || r.right > root.width + 0.5 || (!scroll(b) && (r.top < -0.5 || r.bottom > root.height + 0.5)))
      out.push(`はみ出し:${n}`);
    if (r.height < 43) out.push(`小さい:${n}`);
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
      [844, 390],
      [932, 430],
      [667, 375],
      [740, 330],
      [390, 844],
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
        for (const h of ['hayase', 'iwakura', 'matoba', 'fumizuki', 'taira']) {
          await d.button(`[data-a=${h}]`);
          await sleep(350);
          if (h !== 'taira') await look(`hero-${h}`);
        }
        ok(
          `${n} 主人公を選べる`,
          await d.page.evaluate(() => __game.life.hero === 'taira' && __game.player.hero === 'taira'),
        );
        await d.button('[data-a=hammer]');
        await sleep(300);
        await look('hero-mix-arms');
        await d.button('[data-a=tab-mark]');
        await sleep(200);
        await d.button('[data-a=light]');
        await sleep(200);
        await look('hero-mix-mark');
        await d.button('[data-a=tab-wear]');
        await sleep(200);
        await d.button('[data-a=hoodie]');
        await d.page.waitForFunction(() => __game.player.outfit === 'hoodie');
        await look('hero-mix');
        await d.button('[data-a=tab-cat]');
        await sleep(200);
        await look('hero-mix-cat');
        await d.button('[data-a=go]');
        await mode(d, 'talk');
        ok(
          `${n} 主人公・武器・属性・服装を別々に選べる`,
          await d.page.evaluate(() => {
            const l = __game.life;
            return [l.hero, l.gear, l.element, l.outfit, l.owned.length].join() === 'taira,hammer,light,hoodie,2';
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
          const g = __game,
            a = g.story.actors.find((q) => q.def.foe === 'jerk');
          const f = duel(a, false)[0];
          g.player.gauge = 100;
          f.x = g.player.x;
          f.z = g.player.z - 1.1;
          f.setState('stagger', 6);
          g.world.cat.wait = 99; // 猫が先に吹き飛ばすと「つかむ」が出ない
          g.world.stats.maxCombo = 32;
          for (let i = 0; i < 12; i++) g.world.addCombo();
        });
        await look('battle');
        const b = await d.page.evaluate(() =>
          ['special', 'grab', 'p-light', 'p-heavy', 'p-skill', 'p-dodge'].map(
            (i) => document.getElementById(i).offsetWidth,
          ),
        );
        ok(`${n} ボタン寸法`, b[0] >= 64 && b[1] >= 56 && b.slice(2).every((q) => q >= 60), JSON.stringify(b));
        await d.page.evaluate(() => {
          const g = __game;
          g.world.practice = null;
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
        await d.button('[data-a=black]');
        await d.page.waitForFunction(() => __game.player.outfit === 'black');
        await sleep(300);
        await d.button('[data-a=back]');
        await sleep(300);
        await d.button('[data-a=mark]');
        await look('mark');
        await d.button('[data-a=water]');
        await sleep(200);
        ok(`${n} 途中で属性を替えられる`, await d.page.evaluate(() => __game.player.element.kind === 'water'));
        await d.button('[data-a=back]');
        await sleep(300);
        await d.button('[data-a=arm]');
        await look('carry');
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
          __game.player.hp = 1;
          __game.player.invuln = 0;
          __game.player.state = 'free';
          __game.player.receive(50, 0, 0);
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
        // 鍛えた 1.08 倍に、途中で着替えた黒服の 1.15 倍と、レベルの分が掛かる
        const up = await d.page.evaluate(() => 1 + 0.025 * (__game.life.lv - 1));
        ok(`${n} 腕力を鍛えられる`, g1 === `1,${(1.08 * 1.15 * up).toFixed(3)},64000`, g1);
        await d.button('[data-a=back]');
        await sleep(300);
        await d.button('[data-a=shop]');
        await look('shop');
        await d.button('[data-a=cards]');
        await sleep(400);
        await d.button('[data-a=repay]');
        await sleep(400);
        const g2 = await d.page.evaluate(() => [__game.life.gear, __game.life.money, __game.life.debt].join());
        ok(`${n} 武器の購入と返済`, g2.startsWith('cards,0,'), g2);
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
            () => __game.life.rest === 'sport' && __game.life.skill.power === 2 && __game.mode === 'home',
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
      ['タッチ・縦持ち', { w: 390, h: 844 }],
    ].map(([title, size]) => [
      title,
      async (n) => {
        const d = await open(runAt(0, [0, -8, 0]), size);
        await dummy(d);
        const T = d.touch,
          W = d.w,
          H = d.h;
        await d.page.evaluate(() => {
          const g = __game,
            a = g.player.act.bind(g.player),
            m = g.world.events.move;
          g.story.near = () => null;
          window.__h = [];
          window.__m = [];
          g.player.act = (x) => {
            window.__h.push(x.type);
            a(x);
          };
          g.world.events.move = (...q) => {
            window.__m.push(q[0]);
            m(...q);
          };
        });
        const hist = () =>
            d.page.evaluate(() => {
              const h = window.__h;
              window.__h = [];
              return h;
            }),
          made = () =>
            d.page.evaluate(() => {
              const h = window.__m;
              window.__m = [];
              return h.join();
            }),
          at = () =>
            d.page.evaluate(() => [__game.player.x, __game.player.z, __game.world.cam.yaw, __game.input.move.mag]),
          idle = () =>
            d.page.waitForFunction(
              () =>
                __game.player.state === 'free' &&
                __game.player.nextName('l') === '蒼牙突' &&
                __game.player.nextName('h') === '天竜落牙',
              null,
              { timeout: 5000 },
            );
        // 左：移動
        const a = await at();
        await d.stick.to(0, -1);
        await sleep(400);
        const b = await at();
        await sleep(200);
        const c = await at();
        ok(`${n} 左を倒すと歩き、止めても進み続ける`, b[1] < a[1] - 0.8 && c[1] < b[1] - 0.8, [a, b, c].join());
        await d.pad('light');
        await sleep(40);
        const both = await at();
        let h = await hist();
        ok(`${n} 歩きながら別の指で弱を押せる`, h.join() === 'light' && both[3] > 0.9, h.join() + both);
        await d.stick.off();
        await sleep(60);
        ok(`${n} 離したら止まる`, (await at())[3] === 0);
        await idle();
        await made();
        await hist();
        await d.pad('heavy');
        await sleep(60);
        await d.stick.to(1, 0);
        await d.pad('dodge');
        await sleep(60);
        h = await hist();
        ok(`${n} 倒した向きへ回避`, h.join() === 'heavy,dodge', h.join());
        await d.stick.off();
        await sleep(600);
        await hist();
        // 右：ボタン
        for (let i = 0; i < 10; i++) {
          await d.pad('light', 10);
          await sleep(20);
        }
        h = await hist();
        ok(`${n} 10連打が全て届く`, h.join() === Array(10).fill('light').join(), h.join());
        await sleep(500);
        await idle();
        await made();
        await d.pad('light');
        await sleep(130);
        await d.pad('light');
        await sleep(130);
        await d.pad('heavy');
        await sleep(1000); // 追撃が入ると、着地まで長くなる
        let m = await made();
        ok(`${n} 弱→弱→強で派生`, m.endsWith(',竜巻旋槍'), m);
        // 2回目は、押した時機によって追撃に替わる。その先のつながりは変わらない
        ok(`${n} 弱→弱→強の派生先が技表どおり`, /^蒼牙突,(竜尾払い|飛竜旋尾),竜巻旋槍$/.test(m), m);
        await sleep(500);
        await idle();
        // 機械を通すと0.1秒ほど延びるので、短めに指定する
        await d.pad('heavy');
        await sleep(120);
        m = await made();
        ok(`${n} 強を短く押すと強攻撃`, m === '天竜落牙', m);
        await sleep(900);
        await idle();
        {
          const [x, y] = await (async () => d.pads.heavy)();
          await T.down(x, y, 2);
          await sleep(600);
          const st = await state(d);
          await T.up(2);
          await sleep(100);
          m = await made();
          ok(`${n} 強の長押しで溜め攻撃`, st === 'charge' && m === '竜閃一穿', st + m);
        }
        await sleep(900);
        await idle();
        await d.page.evaluate(() => {
          __game.world.practice = null;
          __game.player.cds = {};
        });
        await d.pad('skill');
        await sleep(80);
        const g1 = await state(d);
        await sleep(900);
        await made();
        await d.pad('skill');
        await sleep(80);
        m = await made();
        ok(`${n} 技は待ち時間のあいだ出ない`, g1 === 'guard' && m === '', g1 + m);
        await hist();
        // 右の空き：見回し
        {
          const e0 = await at();
          await T.down(W * 0.5, H * 0.45);
          for (const x of [40, 80, 120, 150]) await T.move(W * 0.5 + x, H * 0.45);
          await T.up();
          await sleep(150);
          const e1 = await at();
          h = await hist();
          ok(
            `${n} 右側をなぞると、動かずに見回せる`,
            e0[2] - e1[2] > 0.8 && Math.hypot(e0[0] - e1[0], e0[1] - e1[1]) < 0.05 && !h.length,
            JSON.stringify([e0, e1, h]),
          );
        }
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
        ok(`${n} 指の取り上げで残らない`, await d.page.evaluate(() => !__game.input.stick.active));
        await hist();
        await d.page.evaluate(() => {
          const g = __game;
          g.world.practice = null;
          g.world.stage.dropWeapon('chair', g.player.x, g.player.z - 0.6, 8);
        });
        await sleep(500);
        await d.button('#grab');
        await sleep(150);
        const r = await d.page.evaluate(() => [__game.player.weapon?.id, __game.input.stick.active]);
        h = await hist();
        ok(`${n} つかむボタンで備品を持つ`, h.join() === 'grab' && r[0] === 'chair' && !r[1], h.join() + r);
        ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
        await d.browser.close();
      },
    ]),
  ),

  武器の技: async (n) => {
    const d = await open(runAt(0, [-6, -40, 0]));
    const r = await d.page.evaluate(async () => {
      const g = __game,
        w = g.world,
        p = g.player,
        a = { x: 0, z: 1 },
        out = [],
        run = (s) => {
          for (let i = 0; i < s * 60; i++) w.update(1 / 60);
        };
      const f = duel(g.story.actors.find((q) => q.def.foe === 'jerk'))[0];
      g.mode = 'x';
      f.maxHp = f.hp = 1e9;
      w.practice = null;
      w.cat.wait = 1e9; // 技だけを見るので、猫は手を出さない
      f.update = () => {};
      f.solid || f.setState('idle');
      const ids = [
        'fists',
        'umbrella',
        'rulers',
        'harisen',
        'hammer',
        'stapler',
        'cards',
        'legs',
        'psy',
        'chair',
        'cone',
      ];
      for (const id of ids) {
        p.dropWeapon();
        p.give(id, 99, true);
        const S = p.style,
          far = S.range > 6;
        for (const [k, m] of Object.entries(S.moves)) {
          if (!p.weapon) p.give(id, 99, true);
          p.state = 'free';
          p.moveId = '';
          p.comboT = 0;
          p.ammo = 14;
          w.mine.clear();
          p.x = a.x + 1.5;
          p.z = a.z + 1.5;
          const D = far && m.reach <= 0 ? 4 : 1.6;
          f.x = p.x;
          f.z = p.z - D;
          const h0 = f.hp;
          let n = 0;
          const land = p.land.bind(p);
          p.land = (...q) => {
            n++;
            f.x = p.x + Math.sin(p.dir) * D;
            f.z = p.z + Math.cos(p.dir) * D;
            return land(...q);
          };
          p.start(k, 'l');
          run(m.total + 0.9);
          delete p.land;
          const t = n;
          if (!(f.hp < h0) || (m.hits && !m.shot && t < m.hits))
            out.push(`${id}.${k} ${m.name} 命中${t}/${m.hits ?? 1}`);
        }
      }
      return { out, foe: !!f };
    });
    ok(`${n} 全武器の全技が、狙った相手に当たる`, r.foe && !r.out.length, r.out.join(' / '));
    const g2 = await d.page.evaluate(() => {
      const g = __game,
        w = g.world,
        p = g.player,
        f = w.living[0],
        run = (s) => {
          for (let i = 0; i < s * 60; i++) w.update(1 / 60);
        },
        out = [];
      p.dropWeapon();
      p.give('stapler', 0, true);
      p.state = 'free';
      f.x = p.x;
      f.z = p.z - 8;
      let h = f.hp;
      p.ammo = 3;
      p.act({ type: 'light' });
      run(0.6);
      out.push(f.hp < h, p.ammo === 2);
      p.act({ type: 'heavy' });
      run(0.7);
      out.push(p.ammo === 0 || p.state === 'reload');
      run(1.6);
      out.push(p.ammo === 14);
      p.dropWeapon();
      p.give('umbrella', 0, true);
      p.state = 'free';
      p.cds = {};
      p.act({ type: 'skill' });
      run(0.2);
      const hp = p.hp,
        res = p.receive(20, f.x, f.z);
      out.push(res === 'dodged' && p.hp === hp && p.state === 'attack');
      p.dropWeapon();
      p.give('cone', 1, false);
      p.state = 'free';
      p.own = 'umbrella';
      f.z = p.z - 1.4;
      f.x = p.x;
      p.act({ type: 'light' });
      run(0.6);
      out.push(p.weapon?.id === 'umbrella');
      return out;
    });
    ok(`${n} 遠くへ当たる・弾が減る・装填・槍の受け流し・拾った物が壊れたら自分の武器へ`, g2.every(Boolean), g2.join());
    ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  },

  必殺技: async (n) => {
    const d = await open(runAt(0, [-6, -40, 0]));
    const r = await d.page.evaluate(() => {
      const g = __game,
        w = g.world,
        p = g.player,
        out = [],
        a = g.story.actors.find((q) => q.def.foe === 'jerk');
      const f = duel(a)[0];
      g.frame = () => {};
      f.update = () => {};
      const I = g.renderer.info.render;
      let calls = 0,
        tri = 0;
      const go = (each) => {
        p.gauge = 100;
        p.hp = p.maxHp;
        p.enter('free');
        f.maxHp = 1e6;
        f.hp = 1e6;
        p.act({ type: 'special' });
        for (let k = 0; k < 9 && !p.special; k++) g.tick(1 / 60);
        const name = p.special?.d.name;
        let i = 0,
          hits = 0,
          last = f.hp;
        while (p.special && i++ < 60 * 12) {
          g.tick(1 / 60);
          if (i % 24 === 0) {
            g.draw();
            calls = Math.max(calls, I.calls);
            tri = Math.max(tri, I.triangles);
          }
          if (f.hp < last) hits++;
          last = f.hp;
          each?.(i);
        }
        return { name, hits, dmg: 1e6 - f.hp, end: i < 60 * 12 };
      };
      for (const id of [
        'fists',
        'umbrella',
        'rulers',
        'harisen',
        'hammer',
        'stapler',
        'cards',
        'legs',
        'psy',
        'chair',
        'cone',
      ]) {
        const L = [];
        for (let k = 0; k < 4; k++) {
          p.dropWeapon();
          if (id === 'chair' || id === 'cone') p.give(id, 99, true);
          else {
            p.own = id;
            p.draw();
          }
          const e = go();
          L.push(e.name);
          if (
            !e.name ||
            !e.end ||
            !e.hits ||
            e.dmg < 60 ||
            w.realm ||
            w.cam.shot ||
            p.state === 'special' ||
            !w.stage.group.visible
          )
            out.push(`${id} ${JSON.stringify(e)}`);
          if (p.gauge > 99) out.push(`${id} ゲージが減らない`);
        }
        if (L[0] === L[1] || L[0] !== L[2] || L[1] !== L[3]) out.push(`${id} 順番 ${L.join()}`);
      }
      p.own = 'cards';
      p.dropWeapon();
      p.draw();
      p.lastSpecial.cards = 0;
      let safe = true,
        seen = false;
      go((i) => {
        if (i === 40) safe = p.receive(50, f.x, f.z) !== 'hit' && p.hp === p.maxHp;
        if (w.realm && !seen) {
          seen = true;
          g.setMode('title');
          g.mode = 'play';
        }
      });
      g.tick(1 / 60);
      const clean = !w.realm && !w.cam.shot && w.stage.group.visible && !p.special;
      return { out, safe, clean: clean && seen, calls, tri };
    });
    ok(`${n} 全18種が出て当たり、続けて同じ技が出ない`, !r.out.length, r.out.join(' / '));
    ok(`${n} 技の間は無敵`, r.safe);
    ok(`${n} 途中で場面が変わっても結界とカメラが残らない`, r.clean);
    ok(`${n} 必殺中の負荷 ${r.calls}回 ${r.tri}`, r.calls <= 200 && r.tri <= 200000);
    ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  },

  ジョーカー: async (n) => {
    const d = await open(runAt(0, [-138, -122, -1.57], { day: 5, phase: 'leave' }));
    const r = await d.page.evaluate(async () => {
      const g = __game,
        w = g.world,
        p = g.player;
      g.life.day = 5;
      g.evening = true;
      g.loadStage('akiba');
      g.enter([-138, -122, -1.57], 100, 0);
      g.frame = () => {};
      const a = g.story.actors.find((q) => q.def.id === 'joker');
      if (!a) return null;
      const near = Math.hypot(a.x - p.x, a.z - p.z);
      p.maxHp = p.hp = 1e6;
      const f = duel(a)[0],
        used = new Set(),
        hp = p.hp,
        money = g.life.money,
        I = g.renderer.info.render;
      let wind = 9,
        calls = 0,
        max = 0;
      const step = (s) => {
        for (let i = 0; i < s * 60; i++) {
          g.tick(1 / 60);
          if (f.last) used.add(f.last);
          for (const t of w.threats) wind = Math.min(wind, t.total);
          max = Math.max(max, w.attackerCount);
          if (i % 40 === 0) {
            g.draw();
            calls = Math.max(calls, I.calls);
          }
        }
      };
      step(45);
      const hurt = hp - p.hp;
      f.takeHit({ dmg: f.maxHp * 0.6, sx: p.x, sz: p.z, knock: 0, stagger: 0.4 });
      const half = f.second && f.hp === f.maxHp / 2;
      step(45);
      for (let i = 0; i < 400 && f.alive; i++) f.takeHit({ dmg: 400, sx: p.x, sz: p.z, knock: 1, stagger: 0.2 });
      step(4);
      g.leave();
      await new Promise((q) => setTimeout(q, 900));
      return {
        near,
        name: f.name,
        used: [...used],
        wind,
        hurt,
        half,
        dead: !f.alive,
        prize: g.life.money - money,
        count: g.life.jokers,
        calls,
        max,
      };
    });
    ok(`${n} 金曜の帰り道にいる`, !!r && r.near < 24 && r.name === 'ジョーカー 西尾', JSON.stringify(r));
    ok(
      `${n} 5つの技を使い、予備動作は0.6秒以上`,
      r.used.length === 5 && r.wind >= 0.6 && r.max <= 1,
      r.used.join() + r.wind,
    );
    ok(`${n} 攻撃が当たる`, r.hurt > 100, r.hurt);
    ok(`${n} 半分で切り札、倒すと賞金`, r.half && r.dead && r.prize === 100000 && r.count === 1, JSON.stringify(r));
    ok(`${n} 負荷 ${r.calls}回`, r.calls <= 200);
    ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
  },

  中断と向き: async (n) => {
    const d = await open(runAt(2, [0, 1, 0], { phase: 'desk' }));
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
    await d.page.setViewportSize({ width: 390, height: 844 });
    await sleep(300);
    ok(
      `${n} 縦に持ち替えても横画面のまま続く`,
      await d.page.evaluate(
        () => !__game.paused && __game.screen.turned && __game.screen.w === 844 && __game.world.cam.cam.aspect > 2,
      ),
    );
    await d.page.setViewportSize({ width: 844, height: 390 });
    await sleep(300);
    ok(`${n} 横へ戻る`, await d.page.evaluate(() => !__game.screen.turned && !__game.paused));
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
    await sleep(500);
    d.stick.x = d.w * 0.8;
    await d.stick.to(0, -1);
    await sleep(80);
    const mv = await d.page.evaluate(() => [
      __game.input.move.mag,
      document.getElementById('p-light').getBoundingClientRect().left,
    ]);
    await d.stick.off();
    ok(`${n} 反転時は右で移動、左にボタン`, mv[0] > 0.9 && mv[1] < 200, mv.join());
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
      w.cat.wait = 1e9;
      const pair = () => {
        for (const f of w.foes) f.dispose();
        w.foes = [];
        const model = () => g.story.actors.find((a) => a.def.foe !== 'joker').def.model();
        for (const dx of [1, 2.4]) {
          g.place({ id: 'tout', name: '敵', model }, 0, { practice: false });
          Object.assign(w.foes.at(-1), { x: p.x + dx, z: p.z });
        }
        for (const f of w.foes) {
          f.hp = f.maxHp = 1000;
          f.weak = null;
          f.brain = function* () {
            for (;;) yield;
          };
        }
        return w.foes;
      };
      for (const el of ['fire', 'water', 'bolt', 'wind', 'earth', 'light']) {
        g.life.element = el;
        g.grown();
        p.hp = 50;
        p.gauge = 0;
        const [a, b] = pair();
        p.land(a, p, { dmg: 20, sx: p.x, sz: p.z, knock: 4, stagger: 0.3, heavy: false, down: false, breaks: false });
        const o = (out[el] = {
          hit: 1000 - a.hp,
          knock: Math.hypot(a.kx, a.kz),
          stagger: a.stateT,
          gauge: p.gauge,
          hp: p.hp,
        });
        a.x += 0;
        const x0 = a.t;
        for (let i = 0; i < 60 * 4; i++) w.foes.forEach((f) => f.update(1 / 60));
        o.later = 1000 - a.hp;
        o.other = 1000 - b.hp;
        o.pace = a.t - x0;
      }
      const [a] = pair();
      a.weak = 'light';
      p.land(a, p, { dmg: 20, sx: p.x, sz: p.z, knock: 4, stagger: 0.3, heavy: false, down: false, breaks: false });
      out.weak = 1000 - a.hp;
      a.hp = 5;
      a.ignite(500);
      for (let i = 0; i < 300; i++) a.update(1 / 60);
      out.burnt = a.hp;
      return out;
    });
    const say = (k) => `${k} ${JSON.stringify(r[k])}`;
    ok(
      `${n} 炎は当てた後も減り続け、倒しきらない`,
      r.fire.later > r.fire.hit * 1.2 && r.burnt >= 1,
      say('fire') + r.burnt,
    );
    ok(`${n} 水は相手がにぶる`, r.water.pace < r.wind.pace - 0.8, say('water'));
    ok(`${n} 雷は隣にも走る`, r.bolt.other > 5 && r.fire.other === 0, say('bolt'));
    ok(
      `${n} 風は遠くへ飛ばし、やる気がたまる`,
      r.wind.knock > r.fire.knock * 1.5 && r.wind.gauge > r.fire.gauge * 1.2,
      say('wind'),
    );
    ok(
      `${n} 地は重く、よろけが長い`,
      r.earth.hit > r.fire.hit * 1.05 && r.earth.stagger > r.fire.stagger * 1.3,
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
      for (const id of ['vest', 'shirt', 'hoodie', 'black']) {
        for (const f of w.foes) f.dispose();
        w.foes = [];
        g.life.outfit = id;
        g.battle = null;
        g.grown();
        g.outfitTurn();
        p.gauge = 0;
        p.hp = 40;
        p.invuln = 0;
        p.enter('free');
        const o = (out[id] = { max: p.maxHp, speed: p.speed, power: p.power, cd: p.cdMul });
        g.battle = B;
        g.outfitTurn();
        o.gauge = p.gauge;
        p.receive(10, p.x + 1, p.z);
        o.taken = 40 - p.hp;
        g.battle = null;
        const hp = p.hp;
        g.outfitTurn();
        o.rest = p.hp - hp;
      }
      return out;
    });
    const { vest: V, shirt: H, hoodie: P, black: B } = s;
    ok(
      `${n} 服装で体力・足・威力・守りが変わる`,
      P.max > V.max && B.max < V.max && H.speed > V.speed && B.power > V.power && P.taken < V.taken,
      JSON.stringify(s),
    );
    ok(
      `${n} 服装の能力が働く`,
      H.cd < 1 && P.rest === 15 && B.gauge === 30 && V.gauge === 0 && V.rest === 0,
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
        ['仕事の合間', runAt(2, [0, -9, 0], { phase: 'desk', slot: 1 })],
        ['仕事の途中', runAt(2, [0, -9, 0], { phase: 'job', slot: 2, job: 'x' })],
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
        p.invuln = 0;
        p.receive(999, 0, 0);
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
      life({ phase: 'leave', slot: 3, day: 25 }),
    );
    await sleep(300);
    await d.button('[data-a=cont]');
    await sleep(400);
    const pay = await d.page.evaluate(() => [__game.mode, __game.life.money, __game.life.pay]);
    ok(`${n} まとめ画面から再開しても給料は一度だけ`, pay[0] === 'home' && pay[1] === 61900, pay.join());
    await d.button('[data-a=near]');
    await sleep(500);
    const nx = await d.page.evaluate(() =>
      [__game.life.day, __game.life.slot, __game.life.absent.length, __game.evening, __game.player.x < -120].join(),
    );
    ok(`${n} 翌朝は会社の近くから`, nx === '26,0,0,false,true', nx);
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
      g.player.invuln = 0;
      g.player.state = 'free';
      g.player.receive(999, 0, 0);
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
    await d.page.waitForFunction(() => __game.mode === 'play');
    await sleep(300);
    await d.page.evaluate(() => {
      const b = __game.boss;
      b.phase = 2;
      b.setState('stun', 0.1);
      b.hp = b.maxHp * 0.12;
    });
    await d.page.waitForFunction(() => __game.boss.finalCharging, null, { timeout: 8000 });
    await d.page.evaluate(() => {
      const g = __game,
        b = g.boss;
      g.player.x = b.x;
      g.player.z = b.z + 2.6;
    });
    for (let i = 0; i < 5; i++) {
      // 続けて2回送り、押し時の追撃（強い一撃）にならないようにする
      await d.page.evaluate(() => [0, 1].forEach(() => __game.player.act({ type: 'light' })));
      await sleep(85);
    }
    await sleep(200);
    ok(`${n} 弱攻撃では中断しない`, await d.page.evaluate(() => __game.boss.finalCharging && __game.boss.hp >= 1));
    await d.pad('heavy', 450);
    await sleep(350);
    ok(
      `${n} 長押しの強攻撃で中断`,
      await d.page.evaluate(() => !__game.boss.finalCharging && __game.boss.state === 'stun'),
      await d.page.evaluate(() => __game.boss.state + __game.boss.finalCharging),
    );
    await d.page.evaluate(() => {
      __game.boss.hp = 5;
    });
    await sleep(600);
    await d.pad('light');
    await d.page.waitForFunction(() => __game.mode === 'finisher', null, { timeout: 4000 });
    await sleep(600);
    // 何もしないと押し切られ、やり直しになる
    await d.page.waitForFunction(() => __game.finRate < 1, null, { timeout: 6000 });
    ok(
      `${n} 押し切られても進行不能にならない`,
      await d.page.evaluate(() => __game.mode === 'finisher' && __game.player.hp >= 1),
    );
    await sleep(600);
    const f0 = await d.page.evaluate(() => {
      window.__p = 0;
      const o = __game.pushStamp.bind(__game);
      __game.pushStamp = () => {
        window.__p++;
        o();
      };
      return 0;
    });
    void f0;
    let taps = 0;
    await d.page.screenshot({ path: `${SHOTS}finisher.png` });
    // 指がずれた雑な連打でも、触れた回数がそのまま数えられる
    while (taps < 120 && (await d.page.evaluate(() => __game.mode)) === 'finisher') {
      await d.touch.down(480 + (taps % 5) * 12, 150 + (taps % 3) * 20);
      if (taps % 2) await d.touch.move(480 + (taps % 5) * 12 + 18, 150);
      await d.touch.up();
      taps++;
      await sleep(50);
    }
    const got = await d.page.evaluate(() => [__game.mode, window.__p]);
    ok(`${n} 雑な連打も全て数えて成功`, got[0] === 'reveal' && got[1] === taps, got + ' taps' + taps);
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
    await d.page.waitForFunction(() => __game.mode === 'result', null, { timeout: 7000 });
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
      window.AudioContext = class extends A {
        constructor() {
          super();
          window.__ctx.push(this);
        }
        createBufferSource() {
          const q = super.createBufferSource(),
            start = q.start.bind(q);
          // 長い曲だけを数える（効果音の素は1秒）
          q.start = (...a) => {
            if (q.buffer.duration > 20) window.__bgm.push(Math.round(q.loopEnd - q.loopStart));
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
    await d.page.evaluate(() => kill());
    await d.button('[data-a=ok]');
    ok(`${n} 片づくと街の曲に戻る`, await music(88));
    await d.button('#pause');
    await sleep(200);
    ok(`${n} 一時停止で止まる`, (await d.page.evaluate(() => window.__ctx[0].state)) === 'suspended');
    ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
    await d.browser.close();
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
    const st = () => d.page.evaluate(() => [__game.player.state, __game.player.z]),
      z = (await st())[1];
    await d.page.keyboard.down('w');
    await sleep(400);
    await d.page.keyboard.up('w');
    ok(`${n} キー移動`, (await st())[1] < z - 1);
    await d.page.evaluate(() => {
      const g = __game;
      duel(() => g.punchWalker({ look: 'tamura', x: 0, z: 0 }))[0].update = () => {};
    });
    await sleep(300);
    await d.page.keyboard.press('j');
    await sleep(60);
    ok(`${n} キー攻撃`, (await st())[0] === 'attack');
    await sleep(500);
    await d.page.keyboard.press('l');
    await sleep(50);
    ok(`${n} キー回避`, (await st())[0] === 'dodge');
    await sleep(500);
    await d.page.click('#p-light');
    await sleep(50);
    ok(`${n} マウス攻撃`, (await st())[0] === 'attack');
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
      }
      for (const id of ['M', 'C', 'G', 'H']) {
        go(id === 'H' ? 'top' : 'office', [0, -5, 0]);
        duel(() => (id === 'H' ? g.challenge() : g.enrage(g.story.actor(id))));
        await wait(350);
        out['幹部' + id] = [I.render.calls, I.render.triangles];
      }
      for (const id of ['street', 'office', 'cafe', 'void']) {
        go('akiba', [0, 6, 0]);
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
groups['街の集団とダッシュ'] = async (n) => {
  const d = await open(runAt(0, [-6, -5, 0], { gear: 'legs', owned: ['fists', 'legs'] })),
    get = (f, a) => d.page.evaluate(f, a);
  await d.page.waitForFunction(() => __game.mode === 'play');
  await get(() => {
    __game.frame = () => {};
    window.run = (s) => {
      for (let i = 0; i < s * 60; i++) __game.tick(1 / 60);
    };
    window.tilt = (m) =>
      Object.defineProperty(__game.player, 'stick', {
        configurable: true,
        get: () => ({ x: 0, y: -1, mag: m }),
        set() {},
      });
  });
  const v = await get(() => {
    const g = __game,
      p = g.player,
      sp = (m) => {
        tilt(0);
        run(0.4);
        p.x = -6;
        p.z = -5;
        tilt(m);
        run(1.2);
        const z = p.z;
        run(0.5);
        return (z - p.z) / 0.5;
      },
      cam = () => Math.hypot(g.world.cam.cam.position.x - p.x, g.world.cam.cam.position.z - p.z),
      walk = sp(0.5),
      near = cam(),
      dash = sp(1);
    return { walk, dash, rush: p.rush, lag: cam() - near };
  });
  ok(`${n} 深く倒して走り続けるとダッシュになる`, v.rush === 1 && v.dash > 9.5 && v.walk < 4, JSON.stringify(v));
  ok(`${n} ダッシュ中もカメラが離れない`, v.lag < 1.6, v.lag.toFixed(2));
  const hit = await get(() => {
    tilt(0);
    duel(__game.story.actors.find((a) => a.def.foe === 'jerk'))[0].update = () => {};
    __game.player.z = 8;
    tilt(1);
    run(1);
    __game.player.act({ type: 'light' });
    run(0.05);
    const k = __game.player.move?.name;
    tilt(0);
    run(1);
    const rush = __game.player.rush;
    __game.dropBattle();
    __game.begin();
    return [k, rush];
  });
  ok(`${n} ダッシュから攻撃すると、踏み込む技になる`, hit[0] === '疾風滑脚' && hit[1] === 0, hit.join());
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
groups['追撃と見切り'] = async (n) => {
  const d = await open(runAt(0, [-6, -40, 0])),
    get = (f, a) => d.page.evaluate(f, a);
  await get(() => {
    const g = __game,
      p = g.player,
      f = duel(g.story.actors.find((q) => q.def.foe === 'jerk'))[0];
    f.maxHp = f.hp = 1e9;
    f.update = () => {};
    g.world.cat.wait = 1e9;
    g.frame = () => {};
    window.F = f;
    window.reset = (gear) => {
      if (gear && p.weapon?.id !== gear) p.give(gear, 9, true);
      p.ammo = 14;
      p.enter('free');
      p.comboT = 0;
      p.moveId = '';
      p.buffer.clear();
      p.x = 0;
      p.z = 2;
      F.x = 0;
      F.z = 2 - (p.ranged ? 4 : 1.4);
    };
    window.run = (s) => {
      for (let i = 0; i < s * 60; i++) g.tick(1 / 60);
    };
    /** 輪が重なるまで進めて押す */
    window.tap = (k = 'light', at = (j) => j.left <= 0.02) => {
      for (let i = 0; i < 400; i++) {
        g.tick(1 / 120);
        const j = p.just;
        if (j && at(j)) {
          p.act({ type: k });
          return p.moveId;
        }
      }
      return '-';
    };
  });
  const r = await get(() => {
    const p = __game.player,
      bad = [];
    for (const gear of ['fists', 'legs', 'psy', 'umbrella', 'rulers', 'harisen', 'hammer', 'stapler', 'cards']) {
      p.dropWeapon();
      reset(gear);
      p.act({ type: 'light' });
      const h = F.hp,
        got = [tap(), tap(), tap()];
      run(1);
      const S = p.style.moves;
      if (got.join() !== 'j1,j2,j3' || p.just || h - F.hp < S.j1.dmg * (S.j1.hits ?? 1) * 2) bad.push([gear, ...got]);
    }
    return bad;
  });
  ok(`${n} どの武器でも、押し時に押すと3回まで追撃が続く`, !r.length, JSON.stringify(r));
  const q = await get(() => {
    const p = __game.player,
      out = [];
    reset('fists');
    p.act({ type: 'light' });
    tap('light', (j) => j.left > 0.1);
    out.push(p.moveId === 'l1' && p.just === null);
    run(0.3);
    out.push(p.moveId === 'l2');
    // 追撃は2つ目の技の代わりに入り、次は3つ目へつながる
    reset();
    p.act({ type: 'light' });
    out.push(tap() === 'j1');
    // 押し時を過ぎるまで待ってから押す
    for (let i = 0; i < 90 && !(p.just === null && p.t > 0.5); i++) run(1 / 60);
    p.act({ type: 'light' });
    run(0.1);
    out.push(p.moveId === 'l3');
    // 宙にいる間に早めに押しても、着地した時に出る
    reset();
    p.act({ type: 'light' });
    tap();
    run(0.1);
    p.act({ type: 'heavy' });
    run(0.6);
    out.push(p.moveId === 'h3');
    // 空振りでは輪が出ない
    reset();
    F.z = -8;
    p.act({ type: 'light' });
    let seen = false;
    for (let i = 0; i < 40; i++) {
      run(1 / 60);
      seen ||= !!p.just;
    }
    out.push(!seen);
    return out;
  });
  ok(`${n} 早押しは普通の連続技になり、追撃の後は技表どおりにつながる。空振りでは狙えない`, q.every(Boolean), q.join());
  const c = await get(() => {
    const g = __game,
      p = g.player,
      out = [];
    for (const [dx, dy, want] of [
      [0, 1, 'dodgeBack'],
      [1, 0, 'dodgeSide'],
      [-1, 0, 'dodgeSide'],
      [0, -1, 'dodge'],
    ]) {
      reset();
      p.dodgeCd = 0;
      p.act({ type: 'dodge', dx, dy });
      run(0.1);
      out.push(p.step === want);
      run(0.5);
    }
    reset();
    p.dodgeCd = 0;
    p.perfectAge = 9;
    p.act({ type: 'dodge', dx: 1, dy: 0 });
    run(0.03);
    const x = p.x,
      hp = p.hp;
    out.push(p.receive(20, F.x, F.z) === 'dodged', p.leanT > 0);
    run(0.3);
    out.push(p.hp === hp, p.x - x < 1.2, Math.abs(g.world.cam.arc) > 1);
    return out;
  });
  ok(`${n} 回避は向きで宙返り・側転・前転になり、見切るとのけぞる`, c.every(Boolean), c.join());
  const u = await get(() => {
    const g = __game,
      e = document.querySelector('#just'),
      p = g.player;
    run(1);
    reset();
    p.act({ type: 'light' });
    let on = false;
    for (let i = 0; i < 60; i++) {
      run(1 / 60);
      g.draw();
      const b = e.getBoundingClientRect();
      if (!e.classList.contains('hide')) on ||= b.left > 0 && b.right < innerWidth && b.top > 0;
    }
    return [on, e.classList.contains('hide')];
  });
  ok(`${n} 輪が敵の上に出て、終わると消える`, u.every(Boolean), u.join());
  ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
  await d.browser.close();
};
groups['照準と魔法'] = async (n) => {
  const d = await open(runAt(1, [0, -5, 0], { phase: 'desk', day: 3, gear: 'stapler', owned: ['fists', 'stapler'] })),
    get = (f, a) => d.page.evaluate(f, a);
  await d.page.waitForFunction(() => __game.mode === 'play');
  const set = await get(() => {
    const g = __game,
      w = g.world,
      p = g.player,
      A = g.story.actors.filter((a) => !a.def.boss && a.shown).slice(0, 2);
    g.frame = () => {};
    window.run = (s) => {
      for (let i = 0; i < s * 60; i++) g.tick(1 / 60);
    };
    duel(A[0]);
    g.place({ id: 'mate', name: '敵', model: A[1].def.model }, 1, { practice: false });
    p.z = 5;
    window.F = [...w.living];
    F.forEach((f, i) => {
      f.x = i ? 2.5 : -1.5;
      f.z = -3;
    });
    for (const f of F) {
      f.update = () => {};
      f.maxHp = f.hp = 1e6;
    }
    w.cat.wait = 1e9;
    p.draw();
    run(0.5);
    return [F.length, F.indexOf(p.sight.lock), document.querySelector('#aim').className];
  });
  ok(`${n} 遠距離の武器は、自動で狙いを付ける`, set[0] === 2 && set[1] >= 0 && set[2] === '', set.join());
  const at = await get(() => {
    const p = __game.player,
      f = F.find((q) => q !== p.sight.lock),
      q = __game.world.cam.project(f.x, f.model.height * 0.55, f.z);
    window.want = f;
    return [q.x, q.y];
  });
  const tap = await get(([x, y]) => {
    const g = __game;
    g.input.sink.tap({ x: x * g.screen.w, y: y * g.screen.h });
    const a = g.player.sight.lock === want;
    g.input.sink.tap(null);
    return [a, g.player.sight.lock !== want];
  }, at);
  ok(`${n} 触れた相手へ替わり、何もない所なら次の相手へ`, tap.every(Boolean), tap.join());
  // 横へ走る相手に撃つ。先読みと誘導が効いているか
  const rate = (on) =>
    get((on) => {
      const g = __game,
        p = g.player,
        f = F[0];
      p.sight.assist = on;
      F[1].x = p.x - 9;
      F[1].z = p.z + 4;
      let hit = 0;
      const land = p.land.bind(p);
      p.land = (...q) => {
        if (q[0] === f) hit++;
        return land(...q);
      };
      p.sight.choose(on ? f : null, true);
      let t = 0;
      f.update = (dt) => {
        t += dt;
        f.x = Math.sin(t * 1.1) * 4;
        f.z = p.z - 8.5;
        f.sync(dt);
      };
      for (let i = 0; i < 12; i++) {
        p.enter('free');
        p.ammo = 14;
        p.comboT = 0;
        p.act({ type: 'light' });
        run(0.9);
      }
      delete p.land;
      f.update = () => {};
      return hit;
    }, on);
  const plain = await rate(false),
    aided = await rate(true);
  ok(`${n} 動く相手への命中が上がる`, aided >= 11 && aided > plain, `なし${plain}/12 あり${aided}/12`);
  const cam = await get(() => {
    const g = __game,
      p = g.player,
      f = F[0];
    p.z = 0;
    f.x = p.x + 7;
    f.z = p.z + 3;
    p.sight.choose(f, true);
    run(2.5);
    const q = g.world.cam.project(f.x, 1, f.z);
    return !q.behind && q.x > 0 && q.x < 1;
  });
  ok(`${n} 後ろへ回った相手が、画面に入るまでカメラが付いて行く`, cam);
  const M = await get(() => {
    const g = __game,
      p = g.player,
      out = {};
    F[0].x = p.x;
    F[0].z = p.z - 6;
    F[1].x = p.x + 4;
    F[1].z = p.z - 7;
    p.hp = 20;
    for (const id of ['fire', 'ice', 'bolt', 'wind', 'earth', 'light', 'cure'])
      for (const lv of [0, 2]) {
        g.life.orbs = [
          { uid: 1, id, xp: lv * 45 },
          { uid: 2, id: lv ? 'all' : 'twin', xp: 0 },
        ];
        g.life.arms.stapler.slots = [1, 2];
        g.grown();
        p.magic.reset();
        p.enter('free');
        const el = p.element,
          a = F.map((f) => f.hp),
          hp = (p.hp = 20);
        p.act({ type: 'magic' });
        run(1.8);
        const cut = F.map((f, i) => a[i] - f.hp);
        out[id + lv] =
          p.element === el &&
          p.magic.wait > 0 &&
          (id === 'cure' ? p.hp > hp + 20 && !cut[0] : cut[0] > 5 && (!lv || cut[1] > 5));
        F[0].x = p.x;
        F[0].z = p.z - 6;
        F[1].x = p.x + 4;
        F[1].z = p.z - 7;
      }
    return out;
  });
  ok(`${n} どの魔法も効き、拡散は周りの敵にも届く`, Object.values(M).every(Boolean), JSON.stringify(M));
  const off = await get(() => {
    const g = __game;
    g.life.arms.stapler.slots = [];
    g.grown();
    run(0.1);
    return document.querySelector('#p-magic').classList.contains('hide');
  });
  ok(`${n} 石が無ければ、魔法のボタンは出ない`, off);
  ok(`${n} エラーなし`, !d.errors.length, d.errors.join());
  await d.browser.close();
};
// 育成（武器・猫・部屋・福引）と物語の画面
for (const [w, h] of [
  [844, 390],
  [667, 375],
  [740, 330],
])
  groups[`育成 ${w}x${h}`] = async (n) => {
    const d = await open(
        runAt(3, [0, 0, 0], {
          phase: 'home',
          day: 5,
          money: 500000,
          gear: 'umbrella',
          owned: ['fists', 'umbrella'],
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
    await look('夜');
    await tap('forge');
    await look('鍛える');
    await tap('rank');
    ok(`${n} 武器のランクが上がる`, await get(() => __game.life.arms.umbrella.rank === 2));
    for (const t of ['node', 'kind']) {
      await tap(`tab-${t}`);
      await look(`鍛える-${t}`);
    }
    await tap('tab-orb');
    await look('魔晶石');
    await tap('hole0');
    await tap('off');
    ok(`${n} 魔晶石を外すと、魔法のボタンに出ない`, await get(() => __game.player.magic.spells.length === 0));
    await tap('orb1');
    ok(`${n} 魔晶石をはめると、魔法が使える`, await get(() => __game.player.magic.spells[0]?.name === 'ファイア'));
    await tap('shop');
    await look('魔晶石の店');
    await tap('ice');
    ok(`${n} 魔晶石を買う`, await get(() => __game.life.orbs.at(-1).id === 'ice'));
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
      await sleep(600);
      await d.touch.tap(
        ...(await d.page.evaluate(() => {
          const r = document.querySelector('.act.on, #grab, .grab')?.getBoundingClientRect();
          return r ? [r.left + r.width / 2, r.top + r.height / 2] : [0, 0];
        })),
      );
      await sleep(200);
      if (await d.page.evaluate(() => __game.mode === 'play'))
        await d.page.evaluate(() => __game.talkTo(__game.story.actor(__game.saga.id)));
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
    f.takeHit({ dmg: 9999, sx: f.x, sz: f.z + 1, knock: 2, stagger: 1 });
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
const only = process.argv.slice(2),
  q = Object.entries(groups).filter(([k]) => !only.length || only.some((o) => k.includes(o)));
const run = async ([k, f]) => {
  try {
    await f(k);
  } catch (e) {
    ok(k, false, e.message.split('\n')[0]);
  }
};
// 押すタイミングを見る組は、並列の負荷で送信が遅れないよう先に単独で行う
for (let i; (i = q.findIndex(([k]) => k.startsWith('タッチ'))) >= 0;) await run(q.splice(i, 1)[0]);
await Promise.all(
  [0, 1, 2, 3].map(async () => {
    for (let g; (g = q.shift());) await run(g);
  }),
);
s.stop();
console.log(bad ? `失敗 ${bad} 件` : '全て成功');
process.exit(bad ? 1 : 0);

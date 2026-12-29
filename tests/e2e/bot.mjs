import { sleep } from './lib.mjs';

/** 画面内の状態から次の1手を決める（ページ内で実行） */
function decide() {
  const g = window.__game,
    w = g.world,
    p = g.player,
    b = w.stage.area();
  const base = {
    place: g.def.id,
    mode: g.mode,
    menu: g.ui.menuOpen,
    hp: Math.round(p.hp),
    yaw: w.cam.yaw,
    x: p.x,
    z: p.z,
  };
  const out = (q) => q.x < b.minX - 0.05 || q.x > b.maxX + 0.05 || q.z < b.minZ - 0.05 || q.z > b.maxZ + 0.05,
    oob = !Number.isFinite(p.x + p.z) || out(p) || w.living.some(out);
  const gr = w.stage.ground;
  base.oob = g.mode === 'play' && (oob || (!!gr && gr.dist(p.x, p.z) < 0.1));
  base.foes = w.living.length;
  base.clock = g.clock;
  if (g.mode === 'talk') {
    const s = g.story.step;
    return {
      ...base,
      act: s?.k === 'ask' ? 'choose' : 'next',
      options: s?.options ?? [],
      text: s?.text ?? '',
      who: s?.who,
    };
  }
  if (g.mode === 'focus') {
    const f = g.focus;
    return { ...base, act: f && !f.done && g.modeT > 0.65 && Math.abs(f.pos - f.zone) < f.good * 0.4 ? 'tap' : 'wait' };
  }
  if (g.mode !== 'play') return { ...base, act: 'none' };
  if (g.ui.menuOpen) return { ...base, act: 'none' };
  if (g.battle) {
    const F = w.fight;
    freeze(false);
    if (F?.phase === 'cat') {
      const k = [...document.querySelectorAll('#cmd .row:not(.off)')][0]?.dataset.k;
      return { ...base, act: k ? 'cmd' : 'watch', k };
    }
    if (!F || F.phase !== 'command') return { ...base, act: 'watch' };
    const s = g.tutorial.step,
      open = (q) => !!document.querySelector(`#cmd [data-k=${q}]`),
      cost = Math.min(...F.techs.map((m) => F.cost(m)));
    // いまのやる気で出せる、いちばん強い技
    const best = F.techs.findLastIndex((m) => F.cost(m) <= p.gauge);
    if (open('back'))
      return {
        ...base,
        tut: s,
        act: 'cmd',
        k: open('t0')
          ? `t${Math.max(0, best)}`
          : open('xunit') && !F.blocked({ kind: 'special', want: 'unit' })
            ? 'xunit'
            : 'xsolo',
      };
    if (s === 'skill') return { ...base, tut: s, act: 'cmd', k: 'tech' };
    if (s) return { ...base, tut: s, act: 'cmd', k: s === 'guard' ? 'guard' : 'attack' };
    if (!F.blocked({ kind: 'special' })) return { ...base, act: 'cmd', k: 'special' };
    if (p.hp < p.maxHp * 0.3 && F.rounds % 2) return { ...base, act: 'cmd', k: 'guard' };
    return { ...base, act: 'cmd', k: p.gauge >= cost + 30 ? 'tech' : 'attack' };
  }
  {
    const goal = g.goal;
    if (!goal && g.def.id !== 'top') return { ...base, act: 'none' };
    const go = goal && goal.id !== 'door' ? goal.id : null,
      want = goal?.text ?? '奥へ',
      at = goal ? g.wayPoint(goal) : { x: 0, z: -14.5 };
    const tt = g.talkTarget;
    if (go && tt && (tt.kind === 'npc' ? tt.a.def.id : tt.s.def.id) === go) return { ...base, act: 'grab', want };
    const W = gr ? { minX: p.x - 14, maxX: p.x + 14, minZ: p.z - 14, maxZ: p.z + 14 } : w.stage.area();
    const C = 0.5,
      A = W,
      nx = Math.round((A.maxX - A.minX) / C),
      nz = Math.round((A.maxZ - A.minZ) / C),
      R = p.radius + 0.12,
      bx = w.stage.boxes.filter(
        (q) => !q.off && q.maxX > W.minX && q.minX < W.maxX && q.maxZ > W.minZ && q.minZ < W.maxZ,
      );
    const free = (i, j) => {
      const x = A.minX + i * C,
        z = A.minZ + j * C;
      return (
        i > 0 &&
        j > 0 &&
        i < nx &&
        j < nz &&
        (!gr || gr.dist(x, z) > R + 0.1) &&
        !bx.some((q) => x > q.minX - R && x < q.maxX + R && z > q.minZ - R && z < q.maxZ + R) &&
        !w.stage.props.some((q) => q.solid && Math.hypot(q.x - x, q.z - z) < R + q.r)
      );
    };
    const ci = (x) => Math.max(1, Math.min(nx - 1, Math.round((x - A.minX) / C))),
      cj = (z) => Math.max(1, Math.min(nz - 1, Math.round((z - A.minZ) / C))),
      key = (i, j) => i * 1000 + j,
      s0 = [ci(p.x), cj(p.z)],
      prev = new Map([[key(...s0), null]]),
      qu = [s0];
    let end = null,
      near = null,
      nd = 1e9;
    while (qu.length) {
      const [i, j] = qu.shift(),
        x = A.minX + i * C,
        z = A.minZ + j * C;
      if (Math.hypot(x - at.x, z - at.z) < (go === 'seat' || go === 'meet' ? 1.1 : go ? 1.7 : 0.8)) {
        end = [i, j];
        break;
      }
      const q = Math.hypot(x - at.x, z - at.z);
      if (q < nd) {
        nd = q;
        near = [i, j];
      }
      for (const [a, b2] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ]) {
        const n = [i + a, j + b2];
        if (prev.has(key(...n)) || !free(...n) || (a && b2 && (!free(i + a, j) || !free(i, j + b2)))) continue;
        prev.set(key(...n), [i, j]);
        qu.push(n);
      }
    }
    if (!end && (gr || ['closed', 'opening'].includes(w.stage.doorState))) end = near; // 遠い目的地と、近づくと開く扉
    if (!end) return { ...base, act: 'none', why: `道がない ${want}`, noway: true };
    const path = [end];
    while (prev.get(key(...path[0]))) path.unshift(prev.get(key(...path[0])));
    const n = path[Math.min(2, path.length - 1)];
    let dx = A.minX + n[0] * C - p.x,
      dz = A.minZ + n[1] * C - p.z;
    if (path.length < 2) {
      dx = at.x - p.x;
      dz = at.z - p.z;
    }
    const y = w.cam.yaw,
      sn = Math.sin(y),
      cs = Math.cos(y),
      l = Math.hypot(dx, dz) || 1;
    return { ...base, act: 'drag', walk: true, want, dx: (dx * cs - dz * sn) / l, dy: (dx * sn + dz * cs) / l };
  }
}

/** 選ぶ番号。how は 'work'（引き受ける） 'refuse'（断る） 'punch'（殴る） */
const choose = (o, how) => {
  const hit = o.findIndex((t) => t.startsWith('殴')),
    no = o.findIndex((t) => t === '断る' || t.startsWith('定時なので'));
  if (how === 'punch' && hit >= 0) return hit;
  if (how === 'refuse' && no >= 0) return no;
  if (how === 'pay') return 0;
  if (no >= 0) return 0;
  const n = hit === o.length - 1 && hit > 0 ? hit : o.length;
  return o[0].startsWith('このまま') || o[0].startsWith('駅まで') ? 0 : Math.floor(Math.random() * n);
};
/** until が真になるまで、左手で移動し命令を選んで戦う */
export async function play(d, { until, maxSec = 170, log = () => {}, how = 'work' }) {
  const t0 = Date.now(),
    st = { deaths: 0, oob: 0, seen: [], minHp: 100, maxFoes: 0 };
  const X = d.w * 0.6,
    Y = d.h * 0.5;
  let lastMove = Date.now(),
    px = 0,
    pz = 0,
    lastMode = '',
    lastPlace = '';
  const lift = () => d.stick.off();
  while ((Date.now() - t0) / 1000 < maxSec) {
    const s = await d.page.evaluate(decide);
    st.minHp = Math.min(st.minHp, s.hp);
    st.maxFoes = Math.max(st.maxFoes, s.foes);
    if (s.oob) st.oob++;
    // 場所が変わると入力は切れるので、指を置き直す
    if (s.place !== lastPlace) await lift();
    lastPlace = s.place;
    if (s.mode !== lastMode) {
      log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s.mode} hp${s.hp}`);
      st.seen.push(s.mode);
      lastMode = s.mode;
      lastMove = Date.now();
    }
    if (await d.page.evaluate(until)) {
      await lift();
      return { ok: true, sec: (Date.now() - t0) / 1000, ...st };
    }
    if (Math.hypot(s.x - px, s.z - pz) > 0.3 || s.act !== 'drag') {
      px = s.x;
      pz = s.z;
      lastMove = Date.now();
    }
    if (Date.now() - lastMove > 12000) {
      await lift();
      return { ok: false, why: `進行不能 ${JSON.stringify(s)}`, ...st };
    }
    if (s.mode === 'dead') {
      await lift();
      if (s.menu) {
        st.deaths++;
        await sleep(300);
        await d.button('[data-a=r]');
        await sleep(500);
      } else await sleep(200);
      continue;
    }
    if (s.mode === 'finisher') {
      await lift();
      await d.touch.tap(X, Y);
      await sleep(45);
      continue;
    }
    if (s.mode === 'encounter' || s.mode === 'victory') {
      await lift();
      lastMove = Date.now();
      if (s.menu) await d.button('[data-a=ok]').catch(() => {});
      await sleep(250);
      continue;
    }
    if (['intro', 'reveal', 'ending'].includes(s.mode)) {
      await lift();
      await sleep(600);
      if (s.mode !== 'intro' || Math.random() < 0.3) await d.touch.tap(X, Y);
      continue;
    }
    if (s.act === 'wait') {
      await lift();
      lastMove = Date.now();
      await sleep(8);
      continue;
    }
    if (s.mode === 'home') {
      await lift();
      lastMove = Date.now();
      await sleep(400);
      await d.button('[data-a=p],[data-a=go],[data-a=relax],[data-a=bed]').catch(() => {});
      await sleep(300);
      continue;
    }
    if (s.act === 'next' || s.act === 'choose') {
      await lift();
      lastMove = Date.now();
      st.talks = (st.talks ?? 0) + 1;
      if (s.act === 'next') {
        await d.touch.tap(X, Y);
        await sleep(120);
      } else {
        await sleep(280);
        await d.button(`#talk [data-c="${choose(s.options, how)}"]`).catch(() => {});
        await sleep(80);
      }
      continue;
    }
    if (s.noway) {
      // 机の角に寄りすぎると道探しの余裕が足りない。少しずれて探し直し、本当に閉じ込められていたら不合格にする
      await lift();
      st.nudge = (st.nudge ?? 0) + 1;
      if (st.nudge > 8) return { ok: false, why: s.why, ...st };
      const a = st.nudge * 2.4;
      await d.stick.to(Math.cos(a), Math.sin(a));
      await sleep(220);
      await lift();
      continue;
    }
    if (s.act === 'drag') {
      await d.stick.to(s.dx, s.dy);
      await sleep(40);
      continue;
    }
    if (s.act === 'watch') {
      await lift();
      await sleep(60);
      continue;
    }
    if (s.act === 'cmd') {
      await lift();
      await d.button(`#cmd [data-k=${s.k}]`).catch(() => {});
      await sleep(90);
      continue;
    }
    await lift();
    if (s.mode === 'focus') {
      await d.touch.tap(X, Y);
      await sleep(70);
    } else if (s.act === 'grab') {
      await d.button('#grab').catch(() => {});
      await sleep(120);
    } else await sleep(80);
  }
  await lift();
  return { ok: false, why: '時間切れ', ...st };
}

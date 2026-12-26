import { sleep } from './lib.mjs';

/** 画面内の状態から次の1手を決める（ページ内で実行） */
function decide() {
  const g = window.__game,
    w = g.world,
    p = g.player,
    b = w.stage.area();
  const base = { mode: g.mode, menu: g.ui.menuOpen, hp: Math.round(p.hp), yaw: w.cam.yaw, x: p.x, z: p.z };
  const oob =
    !Number.isFinite(p.x + p.z) ||
    p.x < b.minX - 0.01 ||
    p.x > b.maxX + 0.01 ||
    p.z < b.minZ - 0.01 ||
    p.z > b.maxZ + 0.01 ||
    w.foes.some(
      (f) =>
        f.solid &&
        f.thrownT <= 0 &&
        (f.x < b.minX - 0.01 || f.x > b.maxX + 0.01 || f.z < b.minZ - 0.01 || f.z > b.maxZ + 0.01),
    );
  const gr = w.stage.ground;
  base.oob = g.mode === 'play' && (oob || (!!gr && gr.dist(p.x, p.z) < 0.1));
  base.foes = w.living.length;
  base.attackers = w.attackerCount;
  base.maxAttackers = w.maxAttackers;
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
  const inside = (s, x, z, pad) => {
    const dx = x - s.x,
      dz = z - s.z;
    if (s.kind === 'line') {
      const f = dx * Math.sin(s.dir) + dz * Math.cos(s.dir),
        q = dx * Math.cos(s.dir) - dz * Math.sin(s.dir);
      return f > -pad && f < s.len + pad && Math.abs(q) < s.w / 2 + pad;
    }
    const d = Math.hypot(dx, dz);
    if (d > s.r + pad) return false;
    if (s.kind === 'circle') return true;
    let a = Math.atan2(dx, dz) - s.dir;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    return Math.abs(a) < s.half + 0.2;
  };
  const escape = (test) => {
    let best = [0, 1],
      bs = -1e9;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283,
        x = p.x + Math.sin(a) * 3.6,
        z = p.z + Math.cos(a) * 3.6;
      let s = 0;
      if (x < b.minX + 0.4 || x > b.maxX - 0.4 || z < b.minZ + 0.4 || z > b.maxZ - 0.4) s -= 3;
      if (test(x, z)) s -= 5;
      const f = w.living[0];
      if (f) s -= Math.abs(Math.hypot(f.x - x, f.z - z) - 2) * 0.3;
      if (s > bs) {
        bs = s;
        best = [Math.sin(a), Math.cos(a)];
      }
    }
    return { act: 'flick', dx: best[0], dy: best[1] };
  };
  const step = g.tutorial.step;
  if (g.tutorial.active)
    return {
      ...base,
      tut: step,
      act:
        { move: 'drag', attack: 'tap', chain: 'chain', just: 'just', dodge: 'flick', skill: 'skill' }[step] ?? 'none',
      dx: 0,
      dy: step === 'dodge' ? 1 : -1,
    };
  const t = w.living.map((f) => ({ f, d: Math.hypot(f.x - p.x, f.z - p.z) - f.radius })).sort((a, c) => a.d - c.d)[0],
    boss = w.living.find((f) => f.isBoss);
  if (!t) {
    if (g.battle) return { ...base, act: 'none' };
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
  const near = w.threats.filter((h) => h.owner && h.total - h.t < 0.42 && inside(h.shape, p.x, p.z, 0.3));
  if (near.length) return { ...base, ...escape((x, z) => w.threats.some((h) => inside(h.shape, x, z, 0.3))) };
  const shot = w.shots.shots.find(
    (s) =>
      !s.hit &&
      (s.kind === 'wave'
        ? (() => {
            const d = Math.hypot(s.x - p.x, s.z - p.z) - s.r;
            return d > 0 && d < 2.2;
          })()
        : Math.hypot(s.x + s.vx * 0.2 - p.x, s.z + s.vz * 0.2 - p.z) < s.r + 1.0),
  );
  if (shot)
    return {
      ...base,
      ...(shot.kind === 'wave'
        ? { act: 'flick', dx: (shot.x - p.x) / 5, dy: (shot.z - p.z) / 5 }
        : escape((x, z) => Math.hypot(x - shot.x, z - shot.z) < 2)),
    };
  if (w.zones.some((z) => Math.hypot(z.x - p.x, z.z - p.z) < z.r + 0.2))
    return { ...base, ...escape((x, z) => w.zones.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 0.3)) };
  const btn = document.getElementById('special');
  if (!btn.classList.contains('hide') && !btn.classList.contains('guard') && !boss?.finalCharging)
    return { ...base, act: 'special' };
  const go = {
    act: 'drag',
    dx: (t.f.x - p.x) / (Math.hypot(t.f.x - p.x, t.f.z - p.z) || 1),
    dy: (t.f.z - p.z) / (Math.hypot(t.f.x - p.x, t.f.z - p.z) || 1),
  };
  const far = p.style.range > 6 ? 5.5 : 0;
  if (t.d > (far || (boss?.finalCharging ? 2.0 : 2.4))) return { ...base, ...go };
  if (boss?.finalCharging) return { ...base, act: 'hold' };
  const gb = document.getElementById('grab'),
    c = p.context();
  if (c?.kind === 'grab' && !gb.classList.contains('hide') && !gb.classList.contains('guard') && Math.random() < 0.25)
    return { ...base, act: 'grab' };
  if (boss?.id === 'C' && boss.state === 'active' && t.f === boss) {
    let a = Math.atan2(p.x - boss.x, p.z - boss.z) - boss.dir;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    if (Math.abs(a) < 1.2) return { ...base, act: Math.random() < 0.6 ? 'heavy' : 'flick', dx: go.dx, dy: go.dy };
  }
  const r = Math.random();
  if (r < 0.2 && p.skillWait <= 0) return { ...base, act: 'skill' };
  return { ...base, act: r < 0.45 ? 'heavy' : r < 0.5 ? 'hold' : 'tap' };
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
/** until が真になるまで、左手で移動し右手のボタンで戦う */
export async function play(d, { until, maxSec = 170, log = () => {}, how = 'work' }) {
  const t0 = Date.now(),
    st = { deaths: 0, oob: 0, over: 0, seen: [], minHp: 100, maxFoes: 0 };
  const X = d.w * 0.6,
    Y = d.h * 0.5;
  let lastMove = Date.now(),
    px = 0,
    pz = 0,
    lastMode = '';
  const lift = () => d.stick.off();
  while ((Date.now() - t0) / 1000 < maxSec) {
    const s = await d.page.evaluate(decide);
    if (!s.walk && !s.tut && s.dx !== undefined) {
      const c = Math.cos(s.yaw),
        n = Math.sin(s.yaw),
        x = s.dx,
        y = s.dy;
      s.dx = x * c - y * n;
      s.dy = x * n + y * c;
    }
    st.minHp = Math.min(st.minHp, s.hp);
    st.maxFoes = Math.max(st.maxFoes, s.foes);
    if (s.oob) st.oob++;
    if (s.attackers > s.maxAttackers) st.over++;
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
      await d.button('[data-a=p],[data-a=go],[data-a=relax]').catch(() => {});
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
    if (s.act === 'flick') {
      const k = Math.hypot(s.dx, s.dy) || 1;
      await d.stick.to(s.dx / k, s.dy / k);
      await d.pad('dodge');
      await sleep(120);
      continue;
    }
    await lift();
    if (s.mode === 'focus') {
      await d.touch.tap(X, Y);
      await sleep(70);
    } else if (s.act === 'tap') {
      await d.pad('light');
      await sleep(70);
    } else if (s.act === 'chain') {
      await d.pad('light');
      await sleep(170);
      await d.pad('heavy');
      await sleep(500);
    } else if (s.act === 'just') {
      // 追撃：弱を当て、輪が重なる瞬間にもう一度押す
      await d.pad('light');
      await d.page
        .waitForFunction(() => window.__game.player.just?.on, null, { timeout: 900, polling: 'raf' })
        .then(() => d.pad('light'))
        .catch(() => {});
      await sleep(300);
    } else if (s.act === 'heavy' || s.act === 'skill') {
      await d.pad(s.act);
      await sleep(90);
    } else if (s.act === 'hold') await d.pad('heavy', 620);
    else if (s.act === 'special' || s.act === 'grab') {
      await d.button(`#${s.act}`).catch(() => {});
      await sleep(120);
    } else await sleep(80);
  }
  await lift();
  return { ok: false, why: '時間切れ', ...st };
}

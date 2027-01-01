import { audio } from '../audio/audio';
import { FINISH_FEEL } from '../config/finish';
import type { MoveDef } from '../config/moves';
import { STYLES } from '../config/moves';
import { totalDamage, type SpecialDef } from '../config/specials';
import { catAt, STAGES, track, VOWS, type FoeMark, type Stage, type StageHit } from '../config/acts';
import { bladeOf } from '../config/swings';
import { FINISH, FINISH_ARTE, HOME } from '../config/turns';
import { clamp, dirTo, lerp, rand } from '../core/math';
import { ARTS, type ArtId } from '../render/arts';
import type { P3 } from '../render/blaze';
import { SHOTS } from '../render/director';
import { Vector3 } from 'three';
import type { Fight, Script } from './fight';
import type { Finisher } from '../player/player';
import type { Foe } from './foe';
import { avow, call, accent, arm, blow, dashTo, incant, recite, vow } from './heroturn';
import { onStage } from '../player/special';
import { CUES, mid, part, type Scene } from './cues';

const V = new Vector3();
/** 奥義の締め。体力は、ここで一度に減る */
function burst({ F, f, a, grand }: Scene, h: StageHit) {
  const { p, w } = F,
    all = grand!.area === 'one' ? [f] : w.living;
  w.fx.finish.land();
  for (const o of all) {
    const dmg =
        totalDamage(grand!) *
        (p.special?.arte ? FINISH_ARTE : FINISH) *
        p.might *
        p.bite(o) *
        p.fatal *
        (1 + p.traits.grand),
      y = o.y;
    if (
      o.takeHit(
        p.infuse({
          dmg,
          sx: o.x - Math.sin(a),
          sz: o.z - Math.cos(a),
          knock: h.fling?.[0] ?? 0,
          lift: h.fling?.[1] ?? 0,
          lie: h.lie && o === f,
          crush: 11,
          down: true,
          heavy: true,
          show: h.show,
        }),
      ) !== 'hit'
    )
      continue;
    p.afterglow(o, dmg, 4);
    p.smite(o);
    w.addCombo();
    w.events.popup(String(Math.max(1, Math.round(o.taken))), o.x, y + 1.6, o.z, 'dmg big sum');
  }
  w.fx.hitStop(h.stop);
  w.fx.slow(0.3, 0.5);
  w.events.popup(grand!.word, f.x, f.y + 3, f.z, 'word');
  w.cat.finish();
}

/** 敵全員の真ん中。動かせない大きな相手がいるときは、その手前にする */
const center = (L: readonly Foe[], f: Foe, a: number) => {
  const big = L.find((o) => o.fixed);
  if (big) return { x: big.x - Math.sin(a) * (big.radius + 1.4), z: big.z - Math.cos(a) * (big.radius + 1.4) };
  const n = L.length || 1,
    sum = (k: 'x' | 'z') => (L.length ? L.reduce((q, o) => q + o[k], 0) : f[k]) / n;
  return { x: sum('x'), z: sum('z') };
};
/** 舞台の技。1本の時計で、立ち位置・姿勢・相手・当たり・カメラ・光を進める */
export function* staged(
  F: Fight,
  m: MoveDef,
  f: Foe,
  S: Stage,
  grand: SpecialDef | null = null,
  want: Finisher = 'solo',
): Script {
  const { p, w } = F,
    D = F.director,
    B = SHOTS.blade,
    // 体の大きい相手には、その分だけ大きく動く
    size = 1 + Math.max(0, f.radius - 0.42) / 1.2;
  if (S.cast) {
    if (!grand) yield* incant(F, m, f);
    p.dir = dirTo(p.x, p.z, f.x, f.z);
  } else if (!S.pin) {
    if (!grand) {
      if (S.own) recite(F);
      if (S.back) p.weapon?.held.reverse(true);
      if (!S.swift) yield* vow(F, m.name, f, S.own, 1, S.back ? 'key:backhand' : 'key:vow');
      if (S.ready) {
        D.play(SHOTS.craft.vow, p, f, 1);
        audio.cue('draw', 0.8);
        audio.sfx('charge');
        w.fx.ring(p.x, p.z, 1.6);
        yield* F.wait(S.ready, (k) => p.model.pose('key:vow', k * S.ready!, 24));
      }
      if (S.lead) {
        CUES.cutin({ F, f, a: p.dir, name: m.name, grand, at: () => f }, S.lead);
        D.play(SHOTS.craft.vow, p, f, 1);
        yield* F.wait(S.lead, () => p.model.pose(S.ready ? 'key:vow' : `key:${S.keys}`, S.ready ?? 0, 20));
      }
    }
    if (S.stay) p.dir = dirTo(p.x, p.z, f.x, f.z);
    else D.play(SHOTS.craft.run, p, f, 1);
    if (S.stay) p.model.brace.low = 0;
    else if (STYLES[p.styleId].far && S.gap > 3) yield* sidle(F, f, S.gap * size);
    else yield* dashTo(F, f, S.gap * size, false, true, S.fast);
  }
  const a = dirTo(p.x, p.z, f.x, f.z),
    o0 = S.amid ? center(w.living, f, dirTo(p.x, p.z, f.x, f.z)) : { x: f.x, z: f.z },
    // 決め台詞の時刻を台本が決めているか
    told = S.cues.some(([, id]) => id === 'shout'),
    from = { x: p.x, z: p.z },
    first = S.path[0],
    start = F.clock,
    last = S.hits[S.hits.length - 1],
    at = (z: number, x = 0) => {
      const o = S.pin ? f : o0;
      return {
        x: o.x + (Math.sin(a) * z + Math.cos(a) * x) * size,
        z: o.z + (Math.cos(a) * z - Math.sin(a) * x) * size,
      };
    },
    // 奥義と最終奥義は、最後の一撃の直前に、決め台詞の帯をはさむ
    finale = !!grand && want !== 'unit',
    scene: Scene = { F, f, a, name: grand?.name ?? m.name, grand, at, finale },
    // 走り込みで残ったずれは、始めの一歩で消す
    slip = { x: from.x - at(first.z ?? 0, first.x).x, z: from.z - at(first.z ?? 0, first.x).z },
    pack = w.living.map((o) => ({ o, x: o.x - o0.x, z: o.z - o0.z })),
    b = bladeOf(S.ref);
  if (S.sky) w.stage.open(true);
  p.model.level = !!S.level && !S.lean;
  p.model.slant = S.lean ?? 1;
  // 光の出番を1つも飛ばさないよう、振り抜きが短くても、放つ段階は数コマ残す
  if (grand)
    arm(
      F,
      { ...m, area: grand.area ?? 'all', finishVfxPreset: p.vfxOf(want) },
      () => f,
      last.at,
      Math.max(0.16, last.whip),
      {},
      FINISH_FEEL.duck.big,
      S.bare,
    );
  else
    arm(
      F,
      m,
      () => f,
      last.at,
      Math.max(0.14, last.whip),
      {
        STRIKE: () => !told && call(F),
        BURST: accent(F, m, () => f, 0),
      },
      undefined,
      S.bare,
    );
  const show = (id: ArtId, i: number) => {
      // 幻影が殴る間は、光も幻影の拳先から出す
      const o = mid(f),
        q = w.fx.guard.busy
          ? { x: o.x - Math.sin(a) * 0.45, y: o.y + rand(-0.4, 0.4), z: o.z - Math.cos(a) * 0.45 }
          : { x: p.x + Math.sin(p.dir) * 0.7, y: 1.2 + p.y, z: p.z + Math.cos(p.dir) * 0.7 };
      ARTS[id]({
        fx: w.fx,
        el: p.hue,
        hand: S.hits[i].by ? part(F, S.hits[i].by!) : q,
        dir: a + (S.hits[i].way ?? 0),
        to: { ...mid(f), y: mid(f).y + (S.hits[i].high ?? 0) },
        all: w.living.map(mid),
        n: i,
        fly: 0,
        later: (sec, run) => F.later(sec, run),
      });
    },
    strike = (h: StageHit, i: number) => {
      if (h.art) show(h.art, i);
      if (grand && h === last) return burst(scene, h);
      if (h === last) {
        const q = {
          // 連続の当たりは、台本に書いた一撃ずつで見せている
          m: { ...m, multi: undefined, shot: undefined, slam: false, launch: false },
          ref: m.hits[m.hits.length - 1],
          b,
          at: 0,
          lead: 1,
          tail: 1,
          whip: h.whip,
          read: (t: number) => t,
          close: true,
          hold: 0,
          jump: 0,
          craft: { ...h, way: h.radial ? undefined : a + (h.way ?? 0), show: f.fixed ? undefined : h.show },
        };
        blow(F, q, m.hits.length - 1, f, true, 0);
        if (!told) F.later(0.16, () => avow(F));
        return;
      }
      // 途中の一撃。手応えだけで、体力は締めでまとめて減る
      for (const o of (grand ? grand.area !== 'one' : m.area === 'all') ? w.living : [f]) {
        const c = h.by && o === f ? part(F, h.by) : { ...mid(o), y: mid(o).y + (h.high ?? 0) },
          way = a + (h.way ?? 0),
          src = { x: o.x - Math.sin(way), z: o.z - Math.cos(way) };
        p.graze(o, src, h.push ?? 0, h.stop, !!h.back, o.fixed ? undefined : h.show, c);
        // 連打で白く塗りつぶさない
        if (h.stop < 0.035) o.model.flash(0xffffff, 0);
      }
      for (const t of p.trails) t.echo(0.5, 0.26);
      // 連射や連打の1発ずつは、軽く
      const light = h.stop < 0.035;
      w.fx.addShake(light ? 0.12 : 0.24);
      if (!light) w.fx.punch(0.25);
      audio.sfx(light ? 'hit' : 'heavy');
    };
  let i = -1,
    turn = 0,
    cut = 0,
    cue = 0,
    rite = 0,
    key: FoeMark | null = null,
    gone = false,
    vowed = !finale;
  while (F.clock < start + S.end) {
    const t = F.clock - start;
    if (!vowed && t >= (VOWS[grand!.stage!] ?? last.at - Math.max(0.16, last.whip + 0.04))) {
      vowed = true;
      w.events.finale(
        grand!.cry ?? `${grand!.name}！`,
        `${want === 'arte' ? 'arte' : 'special'}-${p.styleId}-cry`,
        want === 'arte',
      );
    }
    // --- 次の一撃の段階を始める ---
    if (i < 0 || (i < S.hits.length - 1 && t >= S.hits[i].at + Math.min(0.12, (S.hits[i + 1].at - S.hits[i].at) / 2))) {
      const h = S.hits[++i],
        n = i;
      p.limb = h.by ?? null;
      p.line.begin({
        STRIKE: () => !h.shot && audio.sfx(h === last ? 'swingHeavy' : 'swing'),
        IMPACT: () => strike(h, n),
      });
    }
    const h = S.hits[i];
    // --- 立ち位置 ---
    const o = at(track(S.path, t, 'z'), track(S.path, t, 'x')),
      // その場から始める技は、相手の側へ移るまで、元の立ち位置を保つ
      left = S.glide
        ? 1 - clamp((t - S.glide[0]) / (S.glide[1] - S.glide[0]), 0, 1)
        : S.stay
          ? +((track(S.path, t, 'z') ?? 0) < -3.5)
          : S.pin
            ? 1 - clamp(t / 0.36, 0, 1)
            : 1 - clamp(t / 0.14, 0, 1);
    if (!S.cast) {
      p.x = o.x + slip.x * left;
      p.z = o.z + slip.z * left;
      p.y = track(S.path, t, 'y');
      p.dir = a + track(S.path, t, 'face');
      w.stage.move(p, p.radius);
    }
    // 奥義の見せ場では、爆発までの間、刃の軌跡を出さない
    // 落ちてくる相手を待つ間は、刃の軌跡を引かない
    const idle = h.lie && !h.by && !S.pin;
    if (S.cast) p.line.step(t - h.at, Math.max(0.2, h.whip * 2), 0.3);
    else p.strike(S.ref, b, t - h.at, 0, { whip: h.whip, tail: 0.3, lead: Math.max(0.2, h.whip * 2) });
    if (idle) for (const q of p.trails) q.clear();
    if (S.rite) {
      while (rite < S.rite.length - 1 && S.rite[rite + 1][0] <= t) rite++;
      p.model.pose(S.rite[rite][1], w.time, 14);
    } else p.keyed(`key:${S.keys}`, t);
    // --- 相手 ---
    const L = S.foe;
    if (L && t >= L[0].t && t < last.at - 1e-4) {
      for (const q of L)
        if (q.t <= t) {
          if (q.key) key = q;
          if (q.gone !== undefined) gone = q.gone;
        }
      const herd = S.herd,
        apart = herd
          ? 1 -
            clamp((t - herd[0]) / 0.4, 0, 1) +
            (herd[1] < last.at ? clamp((t - herd[1]) / (last.at - herd[1]), 0, 1) : 0)
          : 1;
      pack.forEach(({ o, x, z }, n) => {
        if (S.amid) {
          // その場から、真ん中の落雷に押し出されながら浮く
          const r = Math.hypot(x, z),
            y = track(L, t, 'y'),
            to = Math.max(r, 1.9),
            [ux, uz] = r > 0.3 ? [x / r, z / r] : [Math.sin(a), Math.cos(a)],
            far = lerp(r, to, Math.min(1, y / 1.5));
          o.hang({
            x: o0.x + ux * far,
            y: Math.max(0, y + Math.sin(t * 5 + n * 1.7) * 0.16 * Math.min(1, y)),
            z: o0.z + uz * far,
            dir: Math.atan2(-ux, -uz) + Math.sin(t * 3 + n) * 0.4,
            key: key?.key,
            t: t - (key?.t ?? 0) + n * 0.3,
          });
          return;
        }
        if (!herd && o !== f && !grand) return;
        if (grand && o !== f) return;
        o.model.group.visible = !gone;
        const c = at(track(L, t, 'z'), track(L, t, 'x')),
          r = track(L, t, 'r'),
          q = track(L, t, 'a') + n * 2.1,
          far = o === f ? 0 : apart;
        o.hang({
          x: c.x + Math.sin(q) * r + x * far,
          y: Math.max(0, track(L, t, 'y') - n * 0.5 * Math.min(1, track(L, t, 'y'))),
          z: c.z + Math.cos(q) * r + z * far,
          dir: a + Math.PI + track(L, t, 'face') + n,
          key: key?.key,
          t: t - (key?.t ?? 0),
        });
      });
    }
    if (S.cat && w.cat.model) {
      const { A, Z, k } = catAt(S.cat, t),
        spot = (q: typeof A): P3 & { dir: number } => {
          if (q.on === 'hero') {
            const c = Math.cos(p.dir),
              s = Math.sin(p.dir);
            return { x: p.x + s * q.z + c * q.x, y: q.y, z: p.z + c * q.z - s * q.x, dir: p.dir + q.face };
          }
          if (q.on === 'head') {
            const h = f.model.bone.head.getWorldPosition(V);
            // ずらす向きは、攻める向きに合わせて回す
            const c = Math.cos(a),
              s = Math.sin(a);
            return { x: h.x + s * q.z + c * q.x, y: h.y + q.y, z: h.z + c * q.z - s * q.x, dir: a + q.face };
          }
          return { ...at(q.z, q.x), y: q.y, dir: a + q.face };
        },
        u = spot(A),
        v = spot(Z);
      turn += A.spin * F.dt;
      if (!A.spin) turn = 0;
      w.cat.puppet({
        x: lerp(u.x, v.x, k),
        y: lerp(u.y, v.y, k),
        z: lerp(u.z, v.z, k),
        dir: lerp(u.dir, v.dir, k),
        size: lerp(A.size, Z.size, k),
        roll: turn,
        pose: k >= 1 ? Z.pose : A.pose,
      });
      D.mark = { x: w.cat.x, y: w.cat.body.y + w.cat.size * 0.25, z: w.cat.z, r: 0.42 * w.cat.size };
    }
    // 幻影の頭から腰までを、カメラが追う
    if (w.fx.guard.busy) {
      const g = w.fx.guard.group.position;
      D.mark = { x: g.x + Math.sin(a) * 0.55, y: 2.05, z: g.z + Math.cos(a) * 0.55, r: 1.25 };
    }
    if (S.pin && t < last.at) f.keepDown();
    // --- カメラと光 ---
    while (cut < S.cuts.length && S.cuts[cut].t <= t) {
      const c = S.cuts[cut++];
      D.play(B[c.shot], p, f, c.side ?? 1, c.blend ?? 0, a);
    }
    while (cue < S.cues.length && S.cues[cue][0] <= t) {
      const [, id, v] = S.cues[cue++];
      F.cue(() => CUES[id](scene, v));
    }
    if (grand) p.t += F.dt;
    yield;
  }
  if (S.sky) w.stage.open(false);
  p.model.group.visible = true;
  p.model.level = false;
  p.model.slant = 1;
  D.ride = D.mark = null;
  if (S.cat) w.cat.puppet(null);
  if (p.weapon?.held.single) p.weapon.held.equip();
  w.fx.magic.wrap(null);
  w.fx.guard.hide();
  if (S.any) w.fx.blaze.mood(false);
  p.sheer();
  F.phase = 'watch';
  for (const { o } of pack) {
    o.hang(null);
    o.model.group.visible = true;
  }
  if (S.cast && w.living.length) {
    // 術者は動いていないので、切り替えずに、なめらかに構えへ戻る
    p.weapon?.held.take();
    D.play(SHOTS.think, p, F.target.alive ? F.target : w.living[0], 1, grand ? 0 : 0.7);
    F.opened = false;
    yield* F.wait(0.35, () => p.model.pose(p.stance, w.time, 9));
    return;
  }
  yield* settle(F);
}
/** 離れて撃つ技の、間合いの調整。近ければ後ろへ、遠ければ前へ滑る */
function* sidle(F: Fight, f: Foe, gap: number): Script {
  const { p } = F,
    d = Math.hypot(f.x - p.x, f.z - p.z);
  p.dir = dirTo(p.x, p.z, f.x, f.z);
  if (Math.abs(d - gap) < 0.3) return;
  const x0 = p.x,
    z0 = p.z,
    a = p.dir;
  audio.sfx('dodge');
  yield* F.wait(Math.min(0.26, Math.abs(d - gap) * 0.08 + 0.08), (k) => {
    const e = k * k * (3 - 2 * k) * (d - gap);
    p.x = x0 + Math.sin(a) * e;
    p.z = z0 + Math.cos(a) * e;
    p.model.pose('rush', F.w.time, 22);
  });
}
/** 構えの位置へ切り替える */
export function* settle(F: Fight): Script {
  const { p, w } = F;
  p.y = 0;
  if (!w.living.length) return;
  p.x = lerp(p.x, HOME.x, 1);
  p.z = lerp(p.z, HOME.z, 1);
  const f = F.target.alive ? F.target : w.living[0];
  p.dir = dirTo(p.x, p.z, f.x, f.z);
  p.model.pose(p.stance, w.time, 999);
  F.director.play(SHOTS.think, p, f, 1);
  F.opened = false;
  yield;
}
/** 奥義を、舞台で見せる。大きな相手は打ち上げられないので、従来の台本に任せる */
export const canStage = (d: SpecialDef, f: Foe) => onStage(d, f);
export function* stagedSpecial(F: Fight, f: Foe, d: SpecialDef, want: Finisher): Script {
  yield* staged(F, STYLES[F.p.styleId].attack, f, STAGES[d.stage!], d, want);
}

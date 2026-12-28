import { audio, vibrate } from '../audio/audio';
import { FINISH_FEEL } from '../config/finish';
import type { MoveDef } from '../config/moves';
import { STYLES } from '../config/moves';
import { totalDamage, type SpecialDef } from '../config/specials';
import { BANNER, STAGES, track, type CueId, type FoeMark, type Stage, type StageHit } from '../config/acts';
import { bladeOf } from '../config/swings';
import { FINISH, HOME } from '../config/turns';
import { VERSES } from '../config/verses';
import { clamp, dirTo, lerp, rand } from '../core/math';
import { ARTS, type ArtId } from '../render/arts';
import type { P3 } from '../render/blaze';
import { SHOTS } from '../render/director';
import type { Fight, Script } from './fight';
import type { Foe } from './foe';
import { accent, arm, blow, dashTo, vow } from './heroturn';

interface Scene {
  F: Fight;
  f: Foe;
  /** 攻める向き */ a: number;
  /** 必殺技の台本。技なら null */ grand: SpecialDef | null;
  /** 舞台の座標を、世界の座標へ直す */ at: (z: number, x?: number) => { x: number; z: number };
}
const mid = (o: Foe): P3 => ({ x: o.x, y: o.y + Math.min(1.5, o.model.height * 0.55), z: o.z }),
  /** 必殺の爆発が届く距離（m） */ REACH = 6.5,
  /** 竜巻の高さと太さ（m） */ TOWER = { h: 20, r: 1.35, sec: 1.95 };
/** n 回、gap 秒おきに出す */
const often = (F: Fight, n: number, gap: number, run: (i: number) => void) => {
  for (let i = 0; i < n; i++) F.later(i * gap, () => run(i));
};

/** 台本に書いた、光と音の出番 */
const CUES: Record<CueId, (s: Scene) => void> = {
  dust: ({ F: { p, w } }) => {
    for (const d of [-0.6, 0, 0.6]) w.fx.dust(p.x, p.z, p.dir + Math.PI + d);
  },
  gather: ({ F }) => {
    const { p, w } = F;
    audio.sfx('charge');
    w.fx.blaze.circle(p.x, 0, p.z, 1.3, p.hue, 0.8, 2);
    often(F, 9, 0.06, (i) => w.fx.blaze.converge(p.x, 0.9 + p.y, p.z, 6 + i, 2.4, p.hue));
  },
  ghost: ({ F }) => often(F, 4, 0.045, () => F.w.fx.blaze.ghost(F.p.model, 0.34)),
  streak: ({ F: { p, w } }) => {
    const B = w.fx.blaze,
      s = Math.sin(p.dir),
      c = Math.cos(p.dir);
    for (const [y, x] of [
      [0.95, 0.1],
      [1.25, -0.2],
      [0.7, -0.1],
    ])
      B.trace(
        { x: p.x - s * 3 + c * x, y, z: p.z - c * 3 - s * x },
        { x: p.x + s * 2.4 + c * x, y, z: p.z + c * 2.4 - s * x },
        p.hue,
        0.26,
        0.02,
      );
  },
  /** 横向きの竜巻。体のまわりに輪が次々と生まれ、後ろへ残る */
  drill: ({ F }) => {
    const { p, w } = F,
      B = w.fx.blaze;
    audio.sfx('swingHeavy');
    audio.say(p.hero, 'atk');
    w.fx.punch(0.5);
    often(F, 12, 0.036, (i) => {
      const s = Math.sin(p.dir),
        c = Math.cos(p.dir),
        y = 0.95 + p.y;
      B.ring(p.x + s * 0.5, y, p.z + c * 0.5, p.dir, 0.62 + (i % 3) * 0.16, p.hue, 0.36);
      for (let k = 0; k < 5; k++) {
        const q = i * 1.9 + k * 1.257,
          r = 0.75;
        B.puff(
          p.x + c * Math.cos(q) * r,
          y + Math.sin(q) * r,
          p.z - s * Math.cos(q) * r,
          [-s * 5 - c * Math.sin(q) * 5, Math.cos(q) * 5, -c * 5 + s * Math.sin(q) * 5],
          0.34,
          0.07,
          k % 2 ? p.hue.a : p.hue.b,
          3,
        );
      }
      if (i % 3 === 0) {
        B.ghost(p.model, 0.26);
        w.fx.dust(p.x, p.z, p.dir + Math.PI);
      }
    });
  },
  crack: ({ F: { p, w } }) => {
    const x = p.x + Math.sin(p.dir) * 0.6,
      z = p.z + Math.cos(p.dir) * 0.6;
    w.fx.blaze.crack(x, z, 1.5, p.hue, 1.4);
    w.fx.blaze.smoke(x, 0.1, z, 7, p.hue, 0.8, 0.8, 0.8);
    w.fx.addShake(0.35);
    audio.cue('land');
  },
  /** とどめの突き立て */
  plunge: ({ F: { p, w }, f }) => {
    const B = w.fx.blaze;
    B.crack(f.x, f.z, 1.9, p.hue, 1.6);
    B.pillar(f.x, f.z, 0.5, 4.2, p.hue, 0.5);
    B.smoke(f.x, 0.15, f.z, 10, p.hue, 1, 1, 1);
    w.fx.debris(f.x, f.z, 0.4, 12, 0x8a93a8);
    audio.cue('land');
  },
  petals: ({ F: { p, w }, f }) => {
    w.fx.petals.open(f.x, f.z, TOWER.r, TOWER.h, TOWER.sec);
    w.fx.blaze.crack(f.x, f.z, 2.1, p.hue, 2);
    audio.sfx('inhale');
    audio.sfx('special');
  },
  /** 竜巻が吸い上げる。根元で土けむりが回り続ける */
  lift: ({ F, f }) => {
    const { p, w } = F,
      at = { x: f.x, z: f.z };
    audio.sfx('swingHeavy');
    w.fx.addShake(0.4);
    often(F, 16, 0.1, (i) => {
      const a = i * 2.4;
      w.fx.dust(at.x + Math.sin(a) * 1.3, at.z + Math.cos(a) * 1.3, a + 1.6);
      w.fx.addShake(0.14);
      if (i % 4 === 0) {
        audio.sfx('swing');
        w.fx.ring(at.x, at.z, 2.4, p.hue.b, 0.4);
      }
    });
  },
  fall: () => audio.sfx('throw'),
  crash: ({ F: { p, w } }) => {
    const B = w.fx.blaze;
    for (const o of w.foes) {
      if (o.isBoss) continue;
      B.crack(o.x, o.z, 2.4, p.hue, 1.8);
      B.dome(o.x, 0.1, o.z, 1.9, p.hue, 0.4);
      B.smoke(o.x, 0.15, o.z, 14, p.hue, 1.4, 1.2, 1.3);
      w.fx.debris(o.x, o.z, 0.4, 16, 0x8a93a8);
    }
    w.fx.addShake(0.65);
    audio.cue('land');
    audio.cue('crack', 0.9);
  },
  /** 気合い。足元が割れ、気が炎のように吹き上がる */
  roar: ({ F }) => {
    const { p, w } = F,
      B = w.fx.blaze;
    audio.say(p.hero, 'atk');
    audio.sfx('special');
    audio.cue('boom', 0.6, 0.9);
    B.crack(p.x, p.z, 2.3, p.hue, 2);
    w.fx.shock(p.x, 1, p.z);
    w.fx.punch(0.7);
    w.fx.debris(p.x - Math.sin(p.dir) * 1.2, p.z - Math.cos(p.dir) * 1.2, 0.2, 7, 0x8a93a8);
    vibrate([30, 20, 60]);
    often(F, 17, 0.05, (i) => {
      w.fx.addShake(0.16);
      // 炎は背中と両脇から上げ、正面の姿を隠さない
      const bx = p.x - Math.sin(p.dir) * 1.1,
        bz = p.z - Math.cos(p.dir) * 1.1;
      if (i % 5 === 0) B.pillar(bx, bz, 0.8, 3.2, p.hue, 0.42);
      if (i % 4 === 2) w.fx.ring(p.x, p.z, 2.6, p.hue.b, 0.4);
      for (let k = 0; k < 7; k++) {
        const a = -p.dir - Math.PI / 2 + rand(-1.75, 1.75),
          r = rand(0.6, 1);
        B.puff(
          p.x + Math.cos(a) * r,
          rand(0, 0.7),
          p.z + Math.sin(a) * r,
          [-Math.cos(a) * 0.7, rand(4, 8), -Math.sin(a) * 0.7],
          rand(0.25, 0.45),
          rand(0.3, 0.55),
          k % 3 ? p.hue.a : p.hue.b,
          2,
          1,
        );
      }
    });
  },
  leap: ({ F: { p, w } }) => {
    audio.sfx('dodge');
    for (let k = 0; k < 4; k++) w.fx.dust(p.x, p.z, k * 1.57 + 0.7);
    w.fx.ring(p.x, p.z, 1.8, p.hue.b, 0.35);
  },
  /** 刃が一瞬だけ光る */
  flash: ({ F: { p, w } }) => {
    p.model.group.updateMatrixWorld(true);
    audio.cue('draw', 0.8, 1.3);
    for (const q of p.weapon?.held.parts ?? []) {
      const v = q.localToWorld(q.position.clone().set(0, (p.weapon?.held.tip ?? 0.7) * 0.7, 0));
      w.fx.blaze.flare(v.x, v.y, v.z, 0.4, p.hue, 0.14);
    }
  },
  /** 斬られた相手の体に、X の光が残り続ける */
  mark: ({ F, f, a }) => {
    const { p, w } = F,
      s = Math.sin(a + Math.PI / 2),
      c = Math.cos(a + Math.PI / 2);
    often(F, 5, 0.36, (i) => {
      const o = mid(f),
        r = 1.15 + i * 0.12;
      for (const k of [-1, 1])
        w.fx.blaze.trace(
          { x: o.x - s * r * k, y: o.y - r, z: o.z - c * r * k },
          { x: o.x + s * r * k, y: o.y + r, z: o.z + c * r * k },
          p.hue,
          0.5,
          0.05,
        );
    });
  },
  line: ({ F: { p, w }, grand }) => {
    if (!grand) return;
    w.events.verse(grand.line, true);
    audio.say(p.hero, 'special-rulers-cry');
  },
  hush: () => audio.hush(0.12),
  burst: ({ F: { p, w }, f }) => {
    const B = w.fx.blaze,
      o = mid(f);
    for (const [r, t] of [
      [4.6, 0.7],
      [2.8, 0.5],
    ])
      B.dome(o.x, o.y, o.z, r, p.hue, t);
    B.flare(o.x, o.y, o.z, 4, p.hue, 0.3);
    for (let i = 0; i < 6; i++) B.streak(o.x, o.y, o.z, 9, i * 0.52, p.hue, 0.5, 0.03);
    B.sparks(o.x, o.y, o.z, 60, p.hue, 16);
    B.smoke(o.x, o.y, o.z, 26, p.hue, 2.2, 2, 2.4);
    B.pillar(o.x, o.z, 1.5, 9, p.hue, 0.8);
    B.crack(f.x, f.z, 3.4, p.hue, 2);
    w.fx.shock(o.x, o.y, o.z);
    w.fx.invert(0.06);
    w.fx.focus(0.4);
    w.fx.punch(1);
    w.fx.addShake(0.7);
    w.fx.debris(f.x, f.z, 0.4, 26, 0x8a93a8);
    audio.cue('boom', 1);
    audio.sfx('break');
    vibrate([40, 30, 160]);
  },
  banner: ({ F, grand }) => {
    if (!grand) return;
    F.w.events.banner(grand.name, grand.read ?? '', BANNER);
    audio.sfx('stamp');
  },
};

/** 必殺技の締め。体力は、ここで一度に減る */
function burst({ F, f, a, grand }: Scene, h: StageHit) {
  const { p, w } = F,
    all = w.living;
  w.fx.finish.land();
  for (const o of all) {
    if (Math.hypot(o.x - f.x, o.z - f.z) > REACH) continue;
    const dmg = totalDamage(grand!) * FINISH * (all.length > 1 ? 0.62 : 1) * p.might * p.bite(o),
      y = o.y;
    if (
      o.takeHit(
        p.infuse({
          dmg,
          sx: o.x - Math.sin(a),
          sz: o.z - Math.cos(a),
          knock: h.fling![0],
          lift: h.fling![1],
          crush: 11,
          down: true,
          heavy: true,
          show: h.show,
        }),
      ) !== 'hit'
    )
      continue;
    p.afterglow(o, dmg, 4);
    w.addCombo();
    w.events.popup(String(Math.max(1, Math.round(o.taken))), o.x, y + 1.6, o.z, 'dmg big sum');
  }
  w.fx.hitStop(h.stop);
  w.fx.slow(0.3, 0.5);
  w.events.popup(grand!.word, f.x, f.y + 3, f.z, 'word');
  w.cat.finish();
}

/** 舞台の技。1本の時計で、立ち位置・姿勢・相手・当たり・カメラ・光を進める */
export function* staged(F: Fight, m: MoveDef, f: Foe, S: Stage, grand: SpecialDef | null = null): Script {
  const { p, w } = F,
    D = F.director,
    B = SHOTS.blade,
    // 体の大きい相手には、その分だけ大きく動く
    size = 1 + Math.max(0, f.radius - 0.42) / 1.2;
  if (!S.pin) {
    if (!grand) yield* vow(F, m.name, f);
    D.play(SHOTS.craft.run, p, f, 1);
    yield* dashTo(F, f, S.gap * size, false, true);
  }
  const a = dirTo(p.x, p.z, f.x, f.z),
    o0 = { x: f.x, z: f.z },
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
    scene: Scene = { F, f, a, grand, at },
    // 走り込みで残ったずれは、始めの一歩で消す
    slip = { x: from.x - at(first.z ?? 0, first.x).x, z: from.z - at(first.z ?? 0, first.x).z },
    pack = w.living.map((o) => ({ o, x: o.x - o0.x, z: o.z - o0.z })),
    b = bladeOf(S.ref);
  if (S.sky) w.stage.open(true);
  // 光の出番を1つも飛ばさないよう、振り抜きが短くても、放つ段階は数コマ残す
  if (grand)
    arm(
      F,
      { ...m, finishVfxPreset: p.vfxOf('solo') },
      () => f,
      last.at,
      Math.max(0.16, last.whip),
      {},
      FINISH_FEEL.duck.big,
    );
  else
    arm(F, m, () => f, last.at, Math.max(0.14, last.whip), {
      STRIKE: () => audio.say(p.hero, `release-${p.styleId}-${F.verse + 1}`),
      BURST: accent(F, m, () => f, 0),
    });
  const show = (id: ArtId, i: number) => {
      const q = { x: p.x + Math.sin(p.dir) * 0.7, y: 1.2 + p.y, z: p.z + Math.cos(p.dir) * 0.7 };
      ARTS[id]({
        fx: w.fx,
        el: p.hue,
        hand: q,
        dir: a + (S.hits[i].way ?? 0),
        to: mid(f),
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
          m: { ...m, multi: undefined },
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
          craft: { ...h, way: a + (h.way ?? 0), show: f.isBoss ? undefined : h.show },
        };
        blow(F, q, m.hits.length - 1, f, true, 0);
        F.later(0.16, () => w.events.verse(VERSES[p.styleId][F.verse].release, true));
        return;
      }
      // 途中の一撃。手応えだけで、体力は締めでまとめて減る
      for (const o of S.herd || grand ? w.living : [f]) {
        const c = mid(o),
          way = a + (h.way ?? 0),
          src = { x: o.x - Math.sin(way), z: o.z - Math.cos(way) };
        if (Math.hypot(o.x - p.x, o.z - p.z) > 3.4) continue;
        p.graze(o, src, h.push ?? 0, h.stop, false, o.isBoss ? undefined : h.show, c);
      }
      for (const t of p.trails) t.echo(0.5, 0.26);
      w.fx.addShake(0.24);
      w.fx.punch(0.25);
      audio.sfx('heavy');
    };
  let i = -1,
    cut = 0,
    cue = 0,
    key: FoeMark | null = null;
  while (F.clock < start + S.end) {
    const t = F.clock - start;
    // --- 次の一撃の段階を始める ---
    if (i < 0 || (i < S.hits.length - 1 && t >= S.hits[i].at + Math.min(0.12, (S.hits[i + 1].at - S.hits[i].at) / 2))) {
      const h = S.hits[++i],
        n = i;
      p.limb = null;
      p.line.begin({
        STRIKE: () => audio.sfx(h === last ? 'swingHeavy' : 'swing'),
        IMPACT: () => strike(h, n),
      });
    }
    const h = S.hits[i];
    // --- 立ち位置 ---
    const o = at(track(S.path, t, 'z'), track(S.path, t, 'x')),
      left = S.pin ? 1 - clamp(t / 0.36, 0, 1) : 1 - clamp(t / 0.14, 0, 1);
    p.x = o.x + slip.x * left;
    p.z = o.z + slip.z * left;
    p.y = track(S.path, t, 'y');
    p.dir = a + track(S.path, t, 'face');
    w.stage.move(p, p.radius);
    // 必殺の見せ場では、爆発までの間、刃の軌跡を出さない
    p.strike(S.ref, b, t - h.at, 0, { whip: h.whip, tail: 0.3, lead: Math.max(0.2, h.whip * 2) });
    p.keyed(`key:${S.keys}`, t);
    // --- 相手 ---
    const L = S.foe;
    if (L && t >= L[0].t && t < last.at - 1e-4) {
      for (const q of L) if (q.t <= t && q.key) key = q;
      const herd = S.herd,
        apart = herd ? 1 - clamp((t - herd[0]) / 0.4, 0, 1) + clamp((t - herd[1]) / (last.at - herd[1]), 0, 1) : 1;
      pack.forEach(({ o, x, z }, n) => {
        if (!herd && o !== f && !grand) return;
        if (grand && o !== f) return;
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
    if (S.pin && t < last.at) f.keepDown();
    // --- カメラと光 ---
    while (cut < S.cuts.length && S.cuts[cut].t <= t) {
      const c = S.cuts[cut++];
      D.play(B[c.shot], p, f, c.side ?? 1, c.blend ?? 0, a);
    }
    while (cue < S.cues.length && S.cues[cue][0] <= t) {
      const id = S.cues[cue++][1];
      F.cue(() => CUES[id](scene));
      // 暗転の裏で、次の番の立ち位置へ戻しておく
      if (id === 'banner') F.later(0.5, () => D.play(SHOTS.think, p, f, 1));
    }
    if (grand) p.t += F.dt;
    yield;
  }
  if (S.sky) w.stage.open(false);
  p.sheer();
  F.phase = 'watch';
  for (const { o } of pack) o.hang(null);
  yield* settle(F);
}
/** 構えの位置へ切り替える */
function* settle(F: Fight): Script {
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
/** 必殺技を、舞台で見せる。大きな相手は打ち上げられないので、従来の台本に任せる */
export const canStage = (d: SpecialDef, f: Foe) => !!d.stage && !f.isBoss;
export function* stagedSpecial(F: Fight, f: Foe, d: SpecialDef): Script {
  yield* staged(F, STYLES[F.p.styleId].attack, f, STAGES[d.stage!], d);
}

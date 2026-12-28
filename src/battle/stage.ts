import { audio, vibrate } from '../audio/audio';
import { FINISH_FEEL } from '../config/finish';
import { NAMED } from '../config/voice';
import type { MoveDef } from '../config/moves';
import { STYLES } from '../config/moves';
import { totalDamage, type SpecialDef } from '../config/specials';
import { BANNER, STAGES, track, type CueId, type FoeMark, type Stage, type StageHit } from '../config/acts';
import { bladeOf } from '../config/swings';
import { FINISH, HOME } from '../config/turns';
import { VERSES } from '../config/verses';
import { clamp, dirTo, lerp, rand } from '../core/math';
import type { Element } from '../config/look';
import { ARTS, type ArtId } from '../render/arts';
import type { P3 } from '../render/blaze';
import { SHOTS } from '../render/director';
import { Vector3 } from 'three';
import type { Fight, Script } from './fight';
import type { Finisher } from '../player/player';
import type { Foe } from './foe';
import { accent, arm, blow, dashTo, recite, vow } from './heroturn';

interface Scene {
  F: Fight;
  f: Foe;
  /** 攻める向き */ a: number;
  /** 技の名前 */ name: string;
  /** 必殺技の台本。技なら null */ grand: SpecialDef | null;
  /** 舞台の座標を、世界の座標へ直す */ at: (z: number, x?: number) => { x: number; z: number };
}
const mid = (o: Foe): P3 => ({ x: o.x, y: o.y + Math.min(1.5, o.model.height * 0.55), z: o.z }),
  /** 必殺の爆発が届く距離（m） */ REACH = 6.5,
  /** 竜巻の高さと太さ（m） */ TOWER = { h: 20, r: 1.35, sec: 1.95 };
const BOLT: Element = { kind: 'bolt', a: 0x58b0ff, b: 0xf4fbff },
  FROST: Element = { kind: 'water', a: 0x9adcf6, b: 0xffffff },
  WHITE: Element = { kind: 'light', a: 0xffffff, b: 0xffffff },
  SPARKS: Element = { kind: 'fire', a: 0xff9a30, b: 0xfff0c0 },
  DUST: Element = { kind: 'earth', a: 0x9a9488, b: 0xd0c8b8 },
  V = new Vector3();
/** 手や足の、いまの場所 */
const part = ({ p }: Fight, bone: string): P3 => {
  p.model.group.updateMatrixWorld(true);
  p.model.bone[bone].localToWorld(V.set(0, bone.startsWith('hand') ? -0.09 : 0, 0));
  return { x: V.x, y: V.y, z: V.z };
};
/** 刃先や銃口の、いまの場所。k は根元からの割合 */
const tipOf = (F: Fight, k = 1): P3 => {
  const h = F.p.weapon?.held;
  if (!h?.parts.length) return part(F, 'handR');
  F.p.model.group.updateMatrixWorld(true);
  h.parts[0].localToWorld(V.set(0, h.tip * k, 0));
  return { x: V.x, y: V.y, z: V.z };
};
/** 銃口から相手へ走る弾道。heavy は −1 連射、0 普通、1 強め、2 締め、3 頭、4 特大 */
function bullet(F: Fight, f: Foe, heavy: number, i = 0) {
  const { p, w } = F,
    B = w.fx.blaze,
    a = tipOf(F),
    o = mid(f),
    lying = f.state === 'down' && f.y < 0.3,
    high = heavy === 3 ? f.model.height * 0.3 : heavy < 0 ? [0.3, -0.2, 0.1, -0.35][i % 4] : 0.1,
    side = heavy < 0 ? [0.12, -0.16, 0.2, -0.06, 0][i % 5] : 0,
    to = lying
      ? { x: a.x + Math.sin(p.dir) * 0.4, y: 0.12, z: a.z + Math.cos(p.dir) * 0.4 }
      : { x: o.x + Math.cos(p.dir) * side, y: o.y + high, z: o.z - Math.sin(p.dir) * side },
    d = Math.hypot(to.x - a.x, to.z - a.z) || 1,
    past = lying ? 0 : heavy < 0 ? 0.8 : 3,
    far = {
      x: to.x + ((to.x - a.x) / d) * past,
      y: to.y + ((to.y - a.y) / d) * past,
      z: to.z + ((to.z - a.z) / d) * past,
    },
    big = Math.max(0, heavy);
  B.flare(a.x, a.y, a.z, 0.5 + big * 0.28, p.hue, 0.08 + big * 0.02);
  B.trace(a, far, p.hue, heavy < 0 ? 0.14 : 0.26 + big * 0.05, 0.026 + big * 0.016);
  B.sparks(to.x, to.y, to.z, heavy < 0 ? 3 : 8 + big * 5, p.hue, 6 + big * 2);
  if (big) {
    B.ring(a.x, a.y, a.z, p.dir, 0.35 + big * 0.15, p.hue, 0.22);
    B.ring(to.x, to.y, to.z, p.dir, 0.5 + big * 0.2, p.hue, 0.3);
    w.fx.punch(0.2 + big * 0.12);
  }
  // 銃口から出る火と、細く残る煙
  const mx = (to.x - a.x) / d,
    mz = (to.z - a.z) / d;
  for (let k = 0; k < (heavy < 0 ? 1 : 3 + big * 2); k++)
    w.fx.fire.lick({
      x: a.x,
      y: a.y,
      z: a.z,
      v: [mx * rand(2, 5 + big * 2) + rand(-0.5, 0.5), rand(-0.3, 0.8), mz * rand(2, 5 + big * 2) + rand(-0.5, 0.5)],
      life: rand(0.07, 0.14 + big * 0.04),
      size: rand(0.08, 0.13) * (1 + big * 0.4),
      rise: 1,
    });
  if (heavy >= 0 || i % 4 === 0)
    w.fx.fire.smoke({
      x: a.x,
      y: a.y,
      z: a.z,
      v: [mx * 1.4, 0.4, mz * 1.4],
      life: 0.9,
      size: 0.1 + big * 0.05,
      rise: 0.8,
      tint: 0x9a9aa0,
    });
  w.fx.shell(a.x, a.y, a.z);
  w.fx.addShake(heavy < 0 ? 0.1 : 0.2 + big * 0.08);
  if (heavy < 0 ? i % 2 === 0 : heavy < 2 || !audio.cue('stapler.cannon', 0.9)) audio.sfx('shoot');
}
/** n 回、gap 秒おきに出す */
const often = (F: Fight, n: number, gap: number, run: (i: number) => void) => {
  for (let i = 0; i < n; i++) F.later(i * gap, () => run(i));
};

/** 台本に書いた、光と音の出番 */
const CUES: Record<CueId, (s: Scene, v?: number) => void> = {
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
          rand(0.5, 0.95),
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
    audio.say(p.hero, `${NAMED.get(grand.name)}-cry`);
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
    B.sparks(o.x, o.y, o.z, 60, p.hue, 16);
    w.fx.fireball(o.x, o.y, o.z, 2.2);
    B.smoke(o.x, o.y, o.z, 14, p.hue, 2.2, 1.7, 2.4);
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

  // --- 拳 ---
  /** 途中のカットイン */
  cutin: ({ F, name }, v = 0.7) => {
    const { p, w } = F;
    audio.sfx('inhale');
    audio.cue('draw', 0.7);
    if (F.verse < 0) F.verse = 0;
    w.events.cutin(name, VERSES[p.styleId][F.verse].chant[1], p.hue, v);
  },
  /** その場から消える */
  blink: ({ F: { p, w } }) => {
    audio.sfx('dodge');
    w.fx.blaze.ghost(p.model, 0.4);
    w.fx.ring(p.x, p.z, 1.3, p.hue.b, 0.3);
    w.fx.blaze.streak(p.x, 1 + p.y, p.z, 2.6, 1.57, p.hue, 0.2, 0.02);
    w.fx.punch(0.25);
  },
  /** 体を包んで、後ろへ流れる炎 */
  flame: ({ F }, v = 0.6) => {
    const { p, w } = F;
    audio.cue('el.fire', 0.8);
    often(F, Math.round(v / 0.016), 0.016, (i) => {
      for (let k = 0; k < 3; k++) {
        const a = i * 0.6 + k * 2.09,
          r = rand(0.35, 0.6),
          x = p.x + Math.cos(a) * r,
          z = p.z + Math.sin(a) * r;
        if (w.fx.fire.front(x, z, w.cam.cam.position, p.x, p.z) && i % 3) continue;
        w.fx.fire.lick({
          x,
          y: p.y + rand(0.2, 1.4),
          z,
          v: [-Math.sin(a) * 2, rand(1, 3), Math.cos(a) * 2],
          life: rand(0.3, 0.55),
          size: rand(0.18, 0.32),
          rise: 3,
        });
      }
      w.fx.fire.spark({
        x: p.x,
        y: p.y + 0.8,
        z: p.z,
        v: [rand(-2, 2), rand(1, 4), rand(-2, 2)],
        life: rand(0.5, 1),
        size: 0.022,
      });
      w.fx.fire.warm(p.x, p.y + 0.8, p.z, 0.8);
    });
  },
  /** 引いた右の拳に火がともり、燃え上がる。v は秒数 */
  kindle: ({ F }, v = 0.3) => {
    const { w } = F,
      n = Math.round(v / 0.016);
    audio.sfx('charge');
    audio.cue('el.fire', 0.5, 1.2);
    often(F, n, 0.016, (i) => {
      const h = part(F, 'handR'),
        k = 0.35 + (i / n) * 0.65;
      if (i % 2)
        w.fx.fire.lick({
          x: h.x + rand(-0.06, 0.06),
          y: h.y + rand(-0.04, 0.06),
          z: h.z + rand(-0.06, 0.06),
          v: [rand(-0.3, 0.3), rand(0.4, 1.2), rand(-0.3, 0.3)],
          life: rand(0.2, 0.36),
          size: rand(0.1, 0.16) * (0.6 + k),
        });
      if (i % 2)
        w.fx.fire.spark({
          ...h,
          v: [rand(-1.4, 1.4), rand(0.6, 2.6), rand(-1.4, 1.4)],
          life: rand(0.4, 0.8),
          size: 0.018,
        });
      w.fx.fire.warm(h.x, h.y, h.z, k * 0.7);
    });
  },
  /** 昇る体を追って、炎の柱が渦を巻く。v は秒数 */
  inferno: ({ F }, v = 0.6) => {
    const { p, w } = F,
      A = w.fx.fire;
    audio.cue('el.fire', 1);
    audio.cue('boom', 0.5, 1.3);
    A.burst(p.x, 0.15, p.z, 26, 2.6, 2.6, 0.3);
    often(F, Math.round(v / 0.016), 0.016, (i) => {
      const h = part(F, 'handR');
      // 拳の火。強く光る

      A.lick({
        x: h.x + rand(-0.07, 0.07),
        y: h.y + rand(-0.05, 0.1),
        z: h.z + rand(-0.07, 0.07),
        v: [rand(-0.5, 0.5), rand(1.5, 3.2), rand(-0.5, 0.5)],
        life: rand(0.22, 0.36),
        size: rand(0.16, 0.26),
      });
      // 体の外側を回りながら、後ろへ残っていく渦
      for (let k = 0; k < 4; k++) {
        const a = i * 0.52 + k * 1.571,
          r = rand(0.5, 0.72),
          s = Math.sin(a),
          c = Math.cos(a);
        if (A.front(p.x + c, p.z + s, w.cam.cam.position, p.x, p.z) && i % 4) continue;
        A.lick({
          x: p.x + c * r,
          y: Math.max(0.1, p.y + rand(0.1, 1.5)),
          z: p.z + s * r,
          v: [-s * 3 + c * 0.7, rand(1.4, 3.6), c * 3 + s * 0.7],
          life: rand(0.36, 0.66),
          size: rand(0.2, 0.36),
          rise: 3,
        });
      }
      const a = rand(0, 6.28);
      A.spark({
        x: p.x + Math.cos(a) * 0.5,
        y: p.y + rand(0, 1.6),
        z: p.z + Math.sin(a) * 0.5,
        v: [Math.cos(a) * rand(1, 4), rand(1, 5), Math.sin(a) * rand(1, 4)],
        life: rand(0.7, 1.4),
        size: rand(0.014, 0.032),
        rise: 1,
      });
      // 床に残った火
      if (i % 3 === 0) {
        const r = rand(0.3, 1.1);
        A.lick({
          x: p.x + Math.cos(a) * r,
          y: 0.08,
          z: p.z + Math.sin(a) * r,
          v: [0, rand(0.4, 1.2), 0],
          life: rand(0.4, 0.8),
          size: rand(0.16, 0.28),
        });
      }
      if (i % 5 === 0)
        A.smoke({
          x: p.x + rand(-0.4, 0.4),
          y: p.y + rand(0.2, 1),
          z: p.z + rand(-0.4, 0.4),
          v: [rand(-0.6, 0.6), 1.6, rand(-0.6, 0.6)],
          life: rand(0.7, 1.2),
          size: rand(0.26, 0.4),
          rise: 1.4,
        });
      A.warm(p.x, p.y + 0.8, p.z, 1);
    });
  },
  /** 打ち抜いた拳の先で、火が弾ける。v は大きさ */
  cinder: ({ F, f }, v = 1) => {
    const o = mid(f);
    F.w.fx.fire.burst(o.x, o.y, o.z, Math.round(24 * v), 3.2 * v, 2.4 * v, 0.34 * v);
    audio.cue('el.fire', 0.8, 0.9);
  },
  /** 地をえぐる爆発。v は大きさ */
  boom: ({ F: { p, w }, f }, v = 1) => {
    const B = w.fx.blaze,
      o = mid(f),
      y = Math.max(0.4, o.y - 0.7);
    w.fx.fireball(o.x, y, o.z, Math.min(2, 0.95 * v));
    B.flare(o.x, y + 0.3, o.z, 1.9 * v, p.hue, 0.22);
    B.dome(o.x, y, o.z, 2.1 * v, p.hue, 0.34);
    B.sparks(o.x, o.y, o.z, Math.round(26 * v), p.hue, 11 + v * 2);
    // 吹き飛んだ土ぼこりが、低く広がる
    B.smoke(o.x, 0.25, o.z, Math.round(12 * v), DUST, 1.4 * v, 1.2 * v, 0.7);
    B.crack(o.x, o.z, 1.9 * v, p.hue, 2);
    w.fx.shock(o.x, o.y, o.z);
    w.fx.debris(o.x, o.z, 0.4, Math.round(14 * v), 0x8a93a8);
    w.fx.punch(0.8);
    w.fx.addShake(0.5 + v * 0.1);
    audio.cue('boom', 0.9, 1.1);
    vibrate([40, 20, 80]);
  },
  /** 右の拳に力が集まる。v は秒数 */
  fist: ({ F }, v = 0.6) => {
    const { p, w } = F;
    audio.sfx('charge');
    const n = Math.round(v / 0.05);
    often(F, n, 0.05, (i) => {
      const h = part(F, 'handR'),
        k = i / n;
      w.fx.blaze.converge(h.x, h.y, h.z, 3 + Math.round(k * 7), 1.5, p.hue);
      if (i % 2 === 0) w.fx.blaze.flare(h.x, h.y, h.z, 0.2 + k * 0.42, p.hue, 0.1);
      if (i % 4 === 0) w.fx.blaze.ring(h.x, h.y, h.z, p.dir + 0.8, 0.5 - k * 0.2, p.hue, 0.22);
      if (k > 0.5) w.fx.addShake(0.05 + k * 0.07);
    });
  },
  /** 打ち抜いた先へ突き抜ける風圧 */
  speed: ({ F: { p, w }, a }) => {
    const B = w.fx.blaze,
      s = Math.sin(a),
      c = Math.cos(a),
      y = 1.25;
    for (let i = 0; i < 4; i++)
      B.ring(p.x + s * (1.4 + i * 1.5), y, p.z + c * (1.4 + i * 1.5), a, 0.7 + i * 0.4, p.hue, 0.42);
    for (const [x, h, r] of [
      [0, 0, 0.07],
      [0.3, 0.3, 0.02],
      [-0.3, 0.24, 0.02],
      [0.2, -0.34, 0.02],
      [-0.26, -0.3, 0.02],
    ])
      B.trace(
        { x: p.x + s * 0.8 + c * x, y: y + h, z: p.z + c * 0.8 - s * x },
        { x: p.x + s * 9 + c * x * 2.4, y: y + h * 1.8, z: p.z + c * 9 - s * x * 2.4 },
        p.hue,
        0.4,
        r,
      );
    w.fx.punch(0.9);
    w.fx.addShake(0.55);
    audio.cue('boom', 0.7, 1.2);
    for (const d of [-0.8, 0, 0.8]) w.fx.dust(p.x, p.z, p.dir + Math.PI + d);
  },
  /** 吹き飛んだ先で、壁を突き破る */
  wall: ({ F, f, a }) => {
    const { p, w } = F,
      x0 = f.x,
      z0 = f.z;
    let done = false,
      slow = 0;
    often(F, 60, 0.025, () => {
      if (done) return;
      const d = Math.hypot(f.x - x0, f.z - z0),
        still = Math.hypot(f.x, f.z) > 7.6 || ++slow > 24;
      w.fx.dust(f.x, f.z, a + Math.PI);
      if (d < 3 || !still) return;
      done = true;
      const B = w.fx.blaze,
        X = f.x + Math.sin(a) * 0.4,
        Z = f.z + Math.cos(a) * 0.4;
      for (const k of [0, 0.5, 1]) B.ring(X, 1.3, Z, a, 1.1 + k * 1.3, p.hue, 0.5 + k * 0.2);
      B.smoke(X, 1.1, Z, 24, DUST, 1.8, 1.9, 2);
      B.crack(X, Z, 2.6, p.hue, 2);
      B.sparks(X, 1.3, Z, 24, p.hue, 12);
      w.fx.debris(X, Z, 2.6, 46, 0x9aa2b0);
      w.fx.shock(X, 1.3, Z);
      w.fx.addShake(0.6);
      w.fx.hitStop(0.06);
      audio.sfx('break');
      audio.cue('crack', 1);
      vibrate([50, 20, 90]);
    });
  },
  wolf: ({ F: { p, w } }, v = 1.2) => {
    w.fx.spirit.show('wolf', p.x, 2.75, p.z, 2.1, p.hue, v, 2.4);
    audio.cue('el.wind', 0.9, 0.7);
  },
  /** 両手の間で育つ光の玉 */
  ball: ({ F }, v = 0.8) => {
    const { p, w } = F,
      n = Math.round(v / 0.04);
    audio.sfx('charge');
    often(F, n, 0.04, (i) => {
      const l = part(F, 'handL'),
        r = part(F, 'handR'),
        k = i / n,
        x = (l.x + r.x) / 2,
        y = (l.y + r.y) / 2,
        z = (l.z + r.z) / 2;
      w.fx.blaze.converge(x, y, z, 4 + Math.round(k * 8), 2, p.hue);
      w.fx.blaze.flare(x, y, z, 0.28 + k * 0.62, p.hue, 0.09);
      if (i % 5 === 0) w.fx.blaze.streak(x, y, z, 1 + k * 2.4, rand(-1.5, 1.5), p.hue, 0.14, 0.02);
      w.fx.addShake(0.04 + k * 0.1);
    });
  },
  /** 両手から放つ、太い光の帯 */
  beam: ({ F, a }, v = 0.9) => {
    const { p, w } = F,
      B = w.fx.blaze,
      h = part(F, 'handR'),
      x = h.x + Math.sin(a) * 0.15 + Math.cos(a) * 0.07,
      z = h.z + Math.cos(a) * 0.15 - Math.sin(a) * 0.07;
    B.beam(x, h.y - 0.05, z, a, 13, 0.85, p.hue, v);
    w.fx.release(x, h.y, z, 0.8, 0.9);
    w.fx.shock(x, h.y, z);
    audio.sfx('special');
    audio.cue('boom', 1, 0.8);
    often(F, Math.round(v / 0.05), 0.05, (i) => {
      const s = Math.sin(a),
        c = Math.cos(a),
        d = 0.8 + (i % 6) * 1.3;
      B.ring(x + s * d, h.y, z + c * d, a, 0.75 + (i % 3) * 0.2, p.hue, 0.26);
      B.flare(x, h.y, z, 0.9, p.hue, 0.08);
      w.fx.addShake(0.3);
      w.fx.dust(p.x, p.z, a + Math.PI + rand(-0.7, 0.7));
    });
  },
  // --- 太刀 ---
  /** 床一面を走る霜と、細かい氷の結晶。v は広がる半径 */
  ice: ({ F: { w }, f }, v = 3) => {
    w.fx.ice.open(f.x, f.z, v, 0.95);
    for (let i = 0; i < 40; i++) {
      const a = rand(0, 6.28),
        r = rand(0.2, v);
      w.fx.blaze.puff(
        f.x + Math.cos(a) * r,
        rand(0.1, 1.6),
        f.z + Math.sin(a) * r,
        [rand(-0.4, 0.4), rand(0.2, 1.4), rand(-0.4, 0.4)],
        rand(0.6, 1.3),
        rand(0.02, 0.05),
        i % 2 ? 0xffffff : 0xa8e4ff,
        2.2,
        0,
        0,
        0.6,
      );
    }
    w.fx.blaze.smoke(f.x, 0.2, f.z, 12, FROST, v * 0.6, 1.2, 0.7);
    w.fx.addShake(0.3);
    audio.cue('el.ice', 1);
    audio.cue('crack', 0.7, 1.3);
  },
  /** 床を割って龍が昇る */
  dragon: ({ F, f }, v = 1.2) => {
    const { p, w } = F;
    w.fx.ascend(f.x, f.z, v, 9.5, 1.15);
    w.fx.blaze.crack(f.x, f.z, 2.8, p.hue, 2);
    w.fx.debris(f.x, f.z, 0.6, 26, 0x8a93a8);
    w.fx.blaze.smoke(f.x, 0.3, f.z, 18, p.hue, 1.6, 1.5, 2.4);
    w.fx.punch(0.7);
    audio.cue('boom', 0.9, 0.8);
    audio.sfx('special');
    often(F, 14, 0.06, () => w.fx.addShake(0.32));
  },
  /** 体のまわりに落ち続ける稲妻 */
  bolts: ({ F }, v = 0.8) => {
    const { p, w } = F;
    often(F, Math.round(v / 0.09), 0.09, (i) => {
      const a = i * 2.4,
        r = 0.5 + (i % 3) * 0.55;
      w.fx.blaze.bolt(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, 9, BOLT, 1.3, 0.2);
      const h = part(F, 'handR');
      w.fx.blaze.flare(h.x, h.y + 0.3, h.z, 0.45, BOLT, 0.08);
      if (i % 3 === 0) audio.cue('el.bolt', 0.7, 1.1);
    });
  },
  /** 刃とともに落ちる雷 */
  thunder: ({ F, f }) => {
    const { w } = F,
      B = w.fx.blaze;
    audio.cue('el.bolt', 1, 0.8);
    audio.cue('boom', 0.9);
    B.crack(f.x, f.z, 2.8, BOLT, 2);
    B.pillar(f.x, f.z, 0.6, 9, BOLT, 0.42);
    B.dome(f.x, 0.2, f.z, 2.6, BOLT, 0.4);
    w.fx.fire.burst(f.x, 0.15, f.z, 10, 3.4, 1.4, 0.2);
    B.smoke(f.x, 0.3, f.z, 6, DUST, 1.4, 1.4, 1.4);
    w.fx.debris(f.x, f.z, 0.5, 22, 0x8a93a8);
    w.fx.shock(f.x, 1, f.z);
    w.fx.addShake(0.65);
    often(F, 7, 0.05, (i) => {
      const a = i * 0.9;
      B.bolt(f.x + Math.sin(a) * i * 0.3, f.z + Math.cos(a) * i * 0.3, 10, BOLT, 2.2, 0.24);
    });
  },
  /** 刃先が床を削る火花。v は秒数 */
  drag: ({ F }, v = 0.6) => {
    const { p, w } = F;
    audio.cue('draw', 0.9, 0.7);
    often(F, Math.round(v / 0.02), 0.02, (i) => {
      const t = tipOf(F);
      for (let k = 0; k < 3; k++)
        w.fx.blaze.puff(
          t.x,
          0.06,
          t.z,
          [
            -Math.sin(p.dir) * rand(2, 6) + rand(-1.4, 1.4),
            rand(1.2, 4.2),
            -Math.cos(p.dir) * rand(2, 6) + rand(-1.4, 1.4),
          ],
          rand(0.2, 0.42),
          rand(0.025, 0.06),
          k ? 0xffb040 : 0xfff2c0,
          3.2,
          0,
          0,
          12,
          0.8,
        );
      if (i % 3 === 0)
        w.fx.blaze.trace(
          { x: t.x, y: 0.05, z: t.z },
          { x: t.x - Math.sin(p.dir) * 0.7, y: 0.05, z: t.z - Math.cos(p.dir) * 0.7 },
          SPARKS,
          0.5,
          0.03,
        );
    });
  },
  moon: ({ F: { p, w }, f }, v = 1) => {
    w.fx.spirit.show('crescent', f.x, 3.4, f.z, 2.7, { ...p.hue, b: 0xfff0b8 }, v, 7);
    audio.cue('draw', 0.8, 0.8);
  },
  /** 周りを氷の鏡で囲む */
  mirror: ({ F: { p, w }, f }, v = 2) => {
    w.fx.ice.open(f.x, f.z, 7, v, true);
    w.fx.blaze.mood(true, 0x3a86c8);
    p.vivid = true;
    audio.cue('el.ice', 1, 0.9);
    audio.cue('crack', 0.6);
    w.fx.blaze.smoke(f.x, 0.2, f.z, 16, FROST, 4, 1.6, 0.6);
  },
  shatter: ({ F: { w }, f }) => {
    w.fx.ice.shatter();
    w.fx.blaze.mood(false);
    w.fx.blaze.sparks(f.x, 1.4, f.z, 40, FROST, 12);
    w.fx.debris(f.x, f.z, 2.4, 26, 0xbfe6f8);
    w.fx.addShake(0.4);
    audio.sfx('break');
    audio.cue('crack', 1, 1.2);
  },
  /** 全ての鏡から、同時に斬る */
  every: ({ F, f }, v = 0.7) => {
    const { p, w } = F,
      n = Math.round(v / 0.045);
    often(F, n, 0.045, (i) => {
      const a = i * 2.4,
        r = 5.2,
        o = mid(f),
        s = Math.sin(a),
        c = Math.cos(a),
        y = 0.5 + (i % 4) * 0.45;
      w.fx.blaze.trace(
        { x: o.x + s * r, y, z: o.z + c * r },
        { x: o.x - s * r, y: 2.6 - y, z: o.z - c * r },
        p.hue,
        0.3,
        0.035,
      );
      if (i % 2 === 0) w.fx.blaze.ghost(p.model, 0.3);
      if (i % 2) audio.sfx('swing');
    });
  },
  dark: ({ F: { w } }, v = 0.8) => {
    w.fx.blackout(v);
    audio.hush(0.3);
  },
  /** 闇の中で、刃が一度だけ光る */
  shing: ({ F }) => {
    const { p, w } = F,
      t = tipOf(F, 0.6),
      B = w.fx.blaze;
    B.flare(t.x, t.y, t.z, 1.2, WHITE, 0.2);
    for (const [len, a] of [
      [7, 0],
      [4, 1.57],
      [2.4, 0.78],
      [2.4, -0.78],
    ])
      B.streak(t.x, t.y, t.z, len, a, WHITE, 0.26, 0.012);
    w.fx.flash = Math.max(w.fx.flash, 0.5);
    audio.cue('draw', 1, 1.5);
    audio.sfx('perfect');
    B.sparks(t.x, t.y, t.z, 8, p.hue, 5);
  },
  /** 画面を断つ、一本の線。v は傾き */
  line1: ({ F: { p, w }, f }, v = 0) => {
    const o = mid(f);
    w.fx.blaze.streak(o.x, o.y, o.z, 26, v, WHITE, 0.5, 0.0035);
    w.fx.blaze.streak(o.x, o.y, o.z, 18, v, p.hue, 0.4, 0.009);
    audio.sfx('swingHeavy');
  },
  /** 相手の後ろに、巨大な技名を立てる */
  title: ({ F: { w }, f, name }, v = 1.4) => {
    const c = w.cam.cam,
      d = Math.hypot(f.x - c.position.x, f.z - c.position.z) + 3.4,
      n = c.getWorldDirection(V),
      k = d / Math.max(0.3, Math.hypot(n.x, n.z)),
      wide = 2 * d * Math.tan((c.fov * Math.PI) / 360) * c.aspect;
    w.fx.board.show(name, { x: c.position.x + n.x * k, y: 3.5, z: c.position.z + n.z * k }, c, wide * 0.8, v);
    audio.sfx('stamp');
  },
  mono: ({ F: { w } }, v = 1.4) => w.fx.bleach(v),
  warrior: ({ F: { p, w } }, v = 1.3) => {
    w.fx.spirit.show('warrior', p.x, 2.7, p.z, 2.3, { ...p.hue, a: 0x4258ff }, v, 2.4);
    audio.cue('boom', 0.6, 0.7);
  },
  /** 闇に開く、九つの斬撃 */
  nine: ({ F, f }, v = 1.1) => {
    const { p, w } = F,
      B = w.fx.blaze;
    often(F, 9, v / 9, (i) => {
      const o = mid(f),
        a = i * 2.356,
        r = i === 8 ? 0 : 1.3,
        x = o.x + Math.cos(p.dir) * Math.cos(a) * r,
        z = o.z - Math.sin(p.dir) * Math.cos(a) * r,
        y = o.y + Math.sin(a) * r * 0.75,
        q = i * 0.7 + 0.3;
      B.streak(x, y, z, i === 8 ? 12 : 3, q, WHITE, 0.95, 0.014);
      B.streak(x, y, z, i === 8 ? 9 : 2.4, q, p.hue, 1.05, 0.03);
      B.flare(x, y, z, i === 8 ? 1.7 : 0.85, p.hue, 0.75);
      B.sparks(x, y, z, 12, p.hue, 9);
      w.fx.addShake(0.2 + i * 0.03);
      audio.sfx(i === 8 ? 'heavy' : 'hit');
      audio.sfx('swing');
      vibrate(14);
    });
  },
  // --- 銃 ---
  reload: ({ F }) => {
    const { p, w } = F;
    audio.sfx('reload');
    const h = part(F, 'handR');
    often(F, 6, 0.03, () => w.fx.shell(h.x, h.y, h.z));
    F.later(0.5, () => {
      const t = tipOf(F);
      w.fx.blaze.flare(t.x, t.y, t.z, 0.4, p.hue, 0.16);
      audio.cue('draw', 0.8, 1.4);
    });
  },
  /** 狙って1発。v が大きいほど重い */
  fire: ({ F, f }, v = 0) => bullet(F, f, v),
  /** 撃ち続ける。v は秒数 */
  spray: ({ F, f }, v = 0.5) => often(F, Math.max(2, Math.round(v / 0.045)), 0.045, (i) => bullet(F, f, -1, i)),
  /** 左右の銃で、回りながら全方位へ撃つ */
  storm: ({ F }, v = 1.2) => {
    const { p, w } = F;
    often(F, Math.round(v / 0.028), 0.028, (i) => {
      for (const [k, q] of (p.weapon?.held.muzzles ?? []).entries()) {
        const t = { ...q },
          a = Math.atan2(t.x - p.x, t.z - p.z),
          y = t.y - 0.4 - ((i + k) % 4) * 0.3,
          e = { x: t.x + Math.sin(a) * 9, y: Math.max(0.1, y - 0.6), z: t.z + Math.cos(a) * 9 };
        w.fx.blaze.trace(t, e, p.hue, 0.16, 0.03);
        w.fx.blaze.flare(t.x, t.y, t.z, 0.42, p.hue, 0.06);
        if (i % 3 === k) w.fx.shell(t.x, t.y, t.z);
        if (i % 2) w.fx.blaze.sparks(e.x, 0.1, e.z, 2, p.hue, 4, 1);
      }
      if (i % 3 === 0) audio.sfx('shoot');
      w.fx.addShake(0.13);
    });
  },
  /** 頭に合う照準 */
  lock: ({ F: { p, w }, f }) => {
    const o = { x: f.x, y: f.y + f.model.height * 0.84, z: f.z };
    w.fx.blaze.wheel(o, 0.42, p.dir, Math.PI / 2, p.hue, 0.42, 0, [2.4, 1]);
    for (const a of [0, 1.57]) w.fx.blaze.streak(o.x, o.y, o.z, 1.3, a, p.hue, 0.4, 0.008);
    audio.sfx('warn');
  },
  /** 爆発する、特大の1発 */
  cannon: ({ F, f }) => {
    const { p, w } = F;
    bullet(F, f, 4);
    const t = tipOf(F);
    w.fx.release(t.x, t.y, t.z, 0.9, 0.9);
    w.fx.blaze.beam(t.x, t.y, t.z, p.dir, 5, 0.34, p.hue, 0.24);
    audio.cue('stapler.cannon', 1, 0.85);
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
    w.addCombo();
    w.events.popup(String(Math.max(1, Math.round(o.taken))), o.x, y + 1.6, o.z, 'dmg big sum');
  }
  w.fx.hitStop(h.stop);
  w.fx.slow(0.3, 0.5);
  w.events.popup(grand!.word, f.x, f.y + 3, f.z, 'word');
  w.cat.finish();
}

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
  if (!S.pin) {
    if (!grand) {
      if (S.own) recite(F);
      yield* vow(F, m.name, f, S.own);
    }
    D.play(SHOTS.craft.run, p, f, 1);
    if (STYLES[p.styleId].far && S.gap > 3) yield* sidle(F, f, S.gap * size);
    else yield* dashTo(F, f, S.gap * size, false, true);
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
    scene: Scene = { F, f, a, name: grand?.name ?? m.name, grand, at },
    // 走り込みで残ったずれは、始めの一歩で消す
    slip = { x: from.x - at(first.z ?? 0, first.x).x, z: from.z - at(first.z ?? 0, first.x).z },
    pack = w.living.map((o) => ({ o, x: o.x - o0.x, z: o.z - o0.z })),
    b = bladeOf(S.ref);
  if (S.sky) w.stage.open(true);
  if (S.twin) p.weapon?.held.pairUp(true);
  // 光の出番を1つも飛ばさないよう、振り抜きが短くても、放つ段階は数コマ残す
  if (grand)
    arm(
      F,
      { ...m, finishVfxPreset: p.vfxOf(want) },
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
          craft: { ...h, way: a + (h.way ?? 0), show: f.isBoss ? undefined : h.show },
        };
        blow(F, q, m.hits.length - 1, f, true, 0);
        F.later(0.16, () => w.events.verse(VERSES[p.styleId][F.verse].release, true));
        return;
      }
      // 途中の一撃。手応えだけで、体力は締めでまとめて減る
      for (const o of S.herd || S.all || grand ? w.living : [f]) {
        const c = h.by && o === f ? part(F, h.by) : { ...mid(o), y: mid(o).y + (h.high ?? 0) },
          way = a + (h.way ?? 0),
          src = { x: o.x - Math.sin(way), z: o.z - Math.cos(way) };
        if (!h.shot && Math.hypot(o.x - p.x, o.z - p.z) > 3.4) continue;
        p.graze(o, src, h.push ?? 0, h.stop, false, o.isBoss ? undefined : h.show, c);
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
    cut = 0,
    cue = 0,
    key: FoeMark | null = null;
  while (F.clock < start + S.end) {
    const t = F.clock - start;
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
      const [, id, v] = S.cues[cue++];
      F.cue(() => CUES[id](scene, v));
      // 暗転の裏で、次の番の立ち位置へ戻しておく
      if (id === 'banner') F.later(0.5, () => D.play(SHOTS.think, p, f, 1));
    }
    if (grand) p.t += F.dt;
    yield;
  }
  if (S.sky) w.stage.open(false);
  if (S.twin) p.weapon?.held.pairUp(false);
  p.sheer();
  F.phase = 'watch';
  for (const { o } of pack) o.hang(null);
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
/** 必殺技を、舞台で見せる。大きな相手は打ち上げられないので、従来の台本に任せる */
export const canStage = (d: SpecialDef, f: Foe) => !!d.stage && !f.isBoss;
export function* stagedSpecial(F: Fight, f: Foe, d: SpecialDef, want: Finisher): Script {
  yield* staged(F, STYLES[F.p.styleId].attack, f, STAGES[d.stage!], d, want);
}

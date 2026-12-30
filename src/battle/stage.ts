import { audio, vibrate } from '../audio/audio';
import { FINISH_FEEL } from '../config/finish';
import { NAMED } from '../config/voice';
import type { MoveDef } from '../config/moves';
import { STYLES } from '../config/moves';
import { totalDamage, type SpecialDef } from '../config/specials';
import { catAt, BANNER, STAGES, track, type CueId, type FoeMark, type Stage, type StageHit } from '../config/acts';
import { bladeOf } from '../config/swings';
import { FINISH, FINISH_ARTE, HOME } from '../config/turns';
import { VERSES } from '../config/verses';
import { clamp, dirTo, lerp, rand } from '../core/math';
import { GRIT, RUBBLE, type Element } from '../config/look';
import { ARTS, type ArtId } from '../render/arts';
import type { P3 } from '../render/blaze';
import { SHOTS } from '../render/director';
import { SNOW } from '../render/effects';
import { BLACK } from '../render/fire';
import { Vector3 } from 'three';
import type { Fight, Script } from './fight';
import type { Finisher } from '../player/player';
import type { Foe } from './foe';
import { avow, call, decree, accent, arm, blow, dashTo, incant, recite, vow } from './heroturn';
import { onStage } from '../player/special';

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
  /** 肉球の色 */ PINK: Element = { kind: 'light', a: 0xff6f9f, b: 0xffe2ec },
  FROST: Element = { kind: 'water', a: 0xb4def2, b: 0xffffff },
  WHITE: Element = { kind: 'light', a: 0xffffff, b: 0xffffff },
  SPARKS: Element = { kind: 'fire', a: 0xff9a30, b: 0xfff0c0 },
  /** 撃ち出した弾の色 */ SLUG: Element = { kind: 'light', a: 0xffb050, b: 0xfff4d8 },
  DUST: Element = { kind: 'earth', a: 0x9a9488, b: 0xd0c8b8 },
  /** 投げ落とす火の玉の半径（m） */ BALL = 2.3,
  /** 頭上に育てる太陽の、高さと半径（m） */ SUN = { y: 14, r: 4.4 },
  /** 境界・蝕領域の、宙に開く穴の高さと半径（m） */ HOLE = { y: 3.7, r: 2.2 },
  V = new Vector3();
/** 手や足の、いまの場所 */
const part = ({ p }: Fight, bone: string): P3 => {
  p.model.group.updateMatrixWorld(true);
  p.model.bone[bone].localToWorld(V.set(0, bone.startsWith('hand') ? -0.09 : 0, 0));
  return { x: V.x, y: V.y, z: V.z };
};
/** 刃先や銃口の、いまの場所。k は根元からの割合、i は 0 で右手、1 で左手 */
const tipOf = (F: Fight, k = 1, i = 0): P3 => {
  const h = F.p.weapon?.held;
  if (!h?.parts.length) return part(F, 'handR');
  F.p.model.group.updateMatrixWorld(true);
  (h.parts[i] ?? h.parts[0]).localToWorld(V.set(0, h.tip * k, h.bore));
  return { x: V.x, y: V.y, z: V.z };
};
/** 左手にも銃を抜いているか */
const paired = (F: Fight) => !!F.p.weapon?.held.parts[1]?.visible;
/** 床の欠片や土ぼこりが、回り込みながら at へ吸い寄せられる。near から far（m）の間に、n 個出す */
const inhale = ({ w }: Fight, at: { x: number; z: number }, n: number, near: number, far: number) => {
  for (let q = 0; q < n; q++) {
    const a = rand(0, 6.283),
      d = rand(near, far),
      x = Math.sin(a) * d,
      z = Math.cos(a) * d,
      t = rand(0.35, 0.6),
      g = 0.9 / t;
    w.fx.blaze.puff(
      at.x + x,
      rand(0.06, 1.6),
      at.z + z,
      [-x * g + z * 1.8, rand(0.2, 1.4), -z * g - x * 1.8],
      t,
      q % 4 ? rand(0.03, 0.08) : rand(0.14, 0.34),
      [0xb9ab95, 0xe8e2d6, 0x9a9084][q % 3],
      0.8,
      q % 4 ? 0 : 2,
      0.6,
      0,
      0.12,
    );
  }
};
/** 銃口から相手へ走る弾道。heavy は −1 連射、0 普通、1 強め、2 締め、3 頭、4 特大 */
/** 龍の頭のある所 */
const HEAD = new Vector3();
/** 光線の、白く焼けた芯 */
const HEART: Element = { kind: 'light', a: 0xffe2b0, b: 0xffffff };
/** 駆けた筋に残る、白い風 */
const STREAM: Element = { ...RUBBLE, a: 0xdfe6ea, b: 0xffffff };
function bullet(
  F: Fight,
  f: Foe,
  heavy: number,
  i = 0,
  hand = paired(F) ? i % 2 : 0,
  floor?: P3,
  hue: Element = F.p.hue,
) {
  const { p, w } = F,
    B = w.fx.blaze,
    a = tipOf(F, 1, hand),
    o = mid(f),
    lying = f.state === 'down' && f.y < 0.3,
    high = heavy === 3 ? f.model.height * 0.3 : heavy < 0 ? [0.3, -0.2, 0.1, -0.35][i % 4] : 0.1,
    side = heavy < 0 ? [0.12, -0.16, 0.2, -0.06, 0][i % 5] : 0,
    to = floor
      ? floor
      : lying
        ? { x: a.x + Math.sin(p.dir) * 0.4, y: 0.12, z: a.z + Math.cos(p.dir) * 0.4 }
        : { x: o.x + Math.cos(p.dir) * side, y: o.y + high, z: o.z - Math.sin(p.dir) * side },
    d = Math.hypot(to.x - a.x, to.z - a.z) || 1,
    past = lying || floor ? 0 : heavy < 0 ? 0.8 : 3,
    far = {
      x: to.x + ((to.x - a.x) / d) * past,
      y: to.y + ((to.y - a.y) / d) * past,
      z: to.z + ((to.z - a.z) / d) * past,
    },
    big = Math.max(0, heavy);
  B.flare(a.x, a.y, a.z, 0.5 + big * 0.28, hue, 0.08 + big * 0.02);
  B.trace(a, far, hue, heavy < 0 ? 0.1 : 0.16 + big * 0.03, 0.018 + big * 0.01);
  // 弾そのもの。熱く光る粒が、尾を引いて銃口から飛んでいく
  const L = Math.hypot(far.x - a.x, far.y - a.y, far.z - a.z),
    steps = clamp(Math.round(L / 1.6), 2, 4),
    on = (k: number): P3 => ({ x: lerp(a.x, far.x, k), y: lerp(a.y, far.y, k), z: lerp(a.z, far.z, k) });
  for (let k = 0; k < steps; k++)
    F.later(k * 0.016, () =>
      B.trace(on(k / steps), on(Math.min(1, (k + 0.85) / steps)), SLUG, 0.09, 0.055 + big * 0.015),
    );
  w.fx.muzzle(a.x, a.y, a.z, Math.atan2(to.x - a.x, to.z - a.z), heavy < 0 ? 0.7 : 1 + big * 0.25);
  if (heavy < 0) w.fx.shell(a.x, a.y, a.z);
  // 弾の通った道を、稲妻が追いかける。ただの鉛の弾は、雷をまとわない
  const M = w.fx.magic,
    plain = hue === SLUG;
  for (let k = 0; !plain && k < (heavy < 0 ? +(i % 7 < 1) : 1 + Math.min(2, big)); k++)
    M.bolt(a, far, hue, heavy < 0 ? 0.3 : 0.45 + big * 0.12 + k * 0.12, heavy < 0 ? 0.16 : 0.24 + big * 0.05);
  if (!plain && (heavy >= 0 || i % 3 === 0)) M.crackle(a, heavy < 0 ? 1 : 3 + big, 0.4 + big * 0.18, hue, 0.14);
  if (!plain && heavy >= 0) M.crackle(to, 4 + big * 2, 0.9 + big * 0.4, hue, 0.26);
  B.sparks(to.x, to.y, to.z, heavy < 0 ? 3 : 8 + big * 5, hue, 6 + big * 2);
  if (big) {
    B.ring(a.x, a.y, a.z, p.dir, 0.35 + big * 0.15, hue, 0.22);
    B.ring(to.x, to.y, to.z, p.dir, 0.5 + big * 0.2, hue, 0.3);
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
  w.fx.addShake(heavy < 0 ? 0.1 : 0.2 + big * 0.08);
  if (heavy < 0 ? i % 2 === 0 : heavy < 2 || !audio.cue('stapler.cannon', 0.9)) audio.sfx('shoot');
}
/** n 回、gap 秒おきに出す */
const often = (F: Fight, n: number, gap: number, run: (i: number) => void) => {
  for (let i = 0; i < n; i++) F.later(i * gap, () => run(i));
};

/** 撃った数。左右の銃を、代わるがわる使う */
let gun = 0;
const HALF = Math.PI / 2;
/** 雷雲の高さ（m） */
const CLOUD = 15;
/** 台本に書いた、光と音の出番 */
const CUES: Record<CueId, (s: Scene, v?: number) => void> = {
  dust: ({ F: { p, w } }) => {
    for (const d of [-0.6, 0, 0.6]) w.fx.dust(p.x, p.z, p.dir + Math.PI + d);
  },
  gather: ({ F }) => {
    const { p, w } = F;
    audio.sfx('charge');
    often(F, 14, 0.05, (i) => {
      w.fx.blaze.converge(p.x, 1 + p.y, p.z, 6 + i, 2.4, p.hue);
      w.fx.blaze.light(p.x, p.z, 2, p.hue.a, 0.4 + i * 0.05);
    });
  },
  ghost: ({ F }) => often(F, 4, 0.045, () => F.w.fx.blaze.ghost(F.p.model, 0.34)),
  /** 残像を置いて、姿を消す。v は消えている秒数 */
  fade: ({ F, F: { p, w }, f }, v = 0.7) => {
    audio.sfx('dodge');
    // 左右へ割れた残像が、その場に薄く残る
    for (const [i, d] of [0, -0.2, 0.2, -0.38, 0.38].entries())
      w.fx.blaze.ghost(p.model, 0.8 - i * 0.07, i ? { x: f.x, z: f.z, a: d } : undefined, 2.4);
    w.fx.ring(p.x, p.z, 1.3, p.hue.b, 0.3);
    p.model.group.visible = false;
    audio.hush(v * 0.6);
    F.later(v, () => (p.model.group.visible = true));
  },
  /** 巨大な氷の槍が、床を突き破って相手を貫き、空まで運ぶ */
  glacier: ({ F, f }) => {
    const { w } = F,
      M = w.fx.magic,
      B = w.fx.blaze;
    audio.cue('el.ice', 1, 0.6);
    audio.cue('boom', 1, 0.6);
    audio.sfx('break');
    B.crack(f.x, f.z, 5, FROST, 3);
    M.spear({ x: f.x, y: -0.3, z: f.z }, { x: 0, y: 1, z: 0 }, 10.6, 1.25, 0, 0, 0.17);
    // 根元を固める、ひと回り小さい氷の柱
    for (let i = 0; i < 9; i++) {
      const a = i * 0.698 + 0.3,
        r = 0.9 + (i % 2) * 0.5;
      M.spear(
        { x: f.x + Math.sin(a) * r, y: -0.2, z: f.z + Math.cos(a) * r },
        { x: Math.sin(a) * 0.34, y: 1, z: Math.cos(a) * 0.34 },
        rand(2.6, 4.8),
        rand(0.36, 0.55),
        0.02 + (i % 3) * 0.03,
      );
    }
    w.fx.debris(f.x, f.z, 1, 44, 0xe2f1f8);
    w.fx.powder(f.x, 0.6, f.z, 90, 11);
    w.fx.chill(f.x, 0.4, f.z, 26, 5, 1);
    w.fx.flash = Math.max(w.fx.flash, 0.5);
    w.fx.addShake(1);
    w.fx.punch(1);
    vibrate([60, 30, 180]);
    // 昇っていく体のまわりで、氷の輪が次々に割れる
    often(F, 5, 0.035, () => {
      const o = mid(f);
      w.fx.air.ring(o.x, o.y, o.z, 0, 2, 0.4, 1.4, true);
      w.fx.powder(o.x, o.y, o.z, 14, 6);
    });
  },
  /** 肉球の形の当たり。相手の体じゅうに、ぽこぽこと残る。v は秒数 */
  catpaw: ({ F, F: { w }, f }, v = 1) => {
    often(F, Math.round(v / 0.075), 0.075, (i) => {
      const c = w.cat.size,
        o = mid(f),
        k = Math.min(1.9, 0.62 + c * 0.2),
        lying = f.state === 'down' || c > 3,
        q = {
          x: o.x + rand(-0.36, 0.36) * k,
          y: lying ? rand(0.35, 0.8) : rand(0.8, 1.65),
          z: o.z + rand(-0.25, 0.25) * k,
        };
      w.fx.paw(q.x, q.y, q.z, 0.27 * k, rand(-0.5, 0.5));
      w.fx.blaze.sparks(q.x, q.y, q.z, 5, PINK, 7);
      if (i % 2 === 0) w.fx.air.ring(q.x, q.y, q.z, 0, 0.9 * k, 0.22, 0.8, lying);
      if (i % 4 === 0) {
        w.fx.dust(o.x, o.z, rand(0, 6.28));
        audio.sfx('meow');
      }
      audio.sfx('hit');
      w.fx.punch(0.18 + c * 0.03);
      w.fx.addShake(0.1 + c * 0.05);
    });
    w.events.popup('猫パンチ！', f.x, 3, f.z, 'word');
  },
  /** 丸まった猫が、技の色の気をまとって飛ぶ。v は秒数 */
  catball: ({ F, F: { p, w } }, v = 1) => {
    audio.sfx('meow');
    audio.sfx('charge');
    let was: P3 | null = null;
    often(F, Math.round(v / 0.025), 0.025, (i) => {
      const c = w.cat.body,
        q = { x: c.x, y: c.y + 0.2, z: c.z };
      w.fx.blaze.aura(q.x, q.y - 0.15, q.z, p.hue, 0.3, 1);
      if (i % 3 === 0) w.fx.blaze.flare(q.x, q.y, q.z, 0.5, p.hue, 0.09);
      if (was && Math.hypot(was.x - q.x, was.y - q.y, was.z - q.z) > 0.16) {
        w.fx.blaze.trace(was, q, p.hue, 0.22, 0.09);
        w.fx.powder(q.x, q.y, q.z, 3, 2);
      }
      was = q;
    });
  },
  /** 銃口から放たれ、猫を乗せて進む雷の球。v は届くまでの秒数 */
  catorb: ({ F, F: { p, w } }, v = 0.9) => {
    const t = tipOf(F);
    w.fx.muzzle(t.x, t.y, t.z, p.dir, 2);
    w.fx.blaze.flare(t.x, t.y, t.z, 1.8, p.hue, 0.2);
    w.fx.punch(0.7);
    w.fx.addShake(0.4);
    audio.cue('stapler.cannon', 1, 0.8);
    audio.sfx('meow');
    vibrate([40, 20, 60]);
    const n = Math.round(v / 0.016);
    often(F, n, 0.016, (i) => {
      const c = w.cat.body,
        k = Math.min(1, i / 14),
        r = 0.62 * k,
        o = { x: c.x, y: c.y - 0.62, z: c.z };
      w.fx.magic.orb(0, 0, o.x, o.y, o.z, r, p.hue.a, 0.5);
      w.fx.blaze.light(o.x, o.z, 3, p.hue.a, 0.6);
      if (i % 3 === 0) {
        const a = rand(0, 6.283),
          e = rand(-1, 1),
          g = r * 1.9;
        w.fx.magic.bolt(
          { x: o.x + Math.cos(a) * r * 0.8, y: o.y + e * r * 0.7, z: o.z + Math.sin(a) * r * 0.8 },
          { x: o.x + Math.cos(a + 0.7) * g, y: Math.max(0.05, o.y + e * g), z: o.z + Math.sin(a + 0.7) * g },
          BOLT,
          0.24,
          0.12,
        );
      }
      if (i % 5 === 0) w.fx.debris(o.x, o.z, 0.1, 2, 0x8a93a8);
      if (i % 4 === 0) w.fx.blaze.sparks(o.x, o.y, o.z, 3, p.hue, 5);
      w.fx.addShake(0.06 + (i / n) * 0.14);
    });
  },
  /** 猫の周りだけに、魔力の輪と粒が回り、体が育っていく。v は秒数 */
  catgrow: ({ F, F: { p, w } }, v = 1.6) => {
    audio.sfx('charge');
    audio.sfx('meow');
    audio.cue('el.light', 0.8, 0.7);
    const n = Math.round(v / 0.025);
    often(F, n, 0.025, (i) => {
      const c = w.cat.body,
        s = w.cat.size,
        o = { x: c.x, y: c.y + s * 0.2, z: c.z },
        r = 0.34 * s + 0.2;
      w.fx.magic.gather(o.x, o.y, o.z, 3, r * 2.4, p.hue, 0.4);
      if (i % 9 === 0) {
        w.fx.blaze.wheel(o, r * 1.5, i * 0.5, HALF * 0.86, p.hue, 0.5, 4, [0.7, 1.15]);
        w.fx.blaze.wheel(o, r * 1.25, -i * 0.4, 0.5, p.hue, 0.45, -4, [1.1, 0.8]);
      }
      const a = i * 0.7;
      w.fx.blaze.puff(
        o.x + Math.cos(a) * r,
        o.y - r * 0.4,
        o.z + Math.sin(a) * r,
        [-Math.sin(a) * 4, 2.4, Math.cos(a) * 4],
        0.5,
        0.05 + s * 0.012,
        p.hue.b,
        1,
        0,
        0,
        0,
        0,
      );
      if (i % 20 === 10) audio.cue('el.wind', 0.5, 0.6 + i / n);
      w.fx.addShake(0.03 + (i / n) * 0.14);
    });
  },
  /** 猫が乗った衝撃。v は強さ */
  catstomp: ({ F: { w }, f }, v = 1) => {
    audio.sfx('meow');
    audio.sfx('heavy');
    audio.cue('land');
    if (v >= 1) audio.cue('boom', 1, 0.7);
    if (v >= 0.8) w.fx.blaze.crack(f.x, f.z, 1.6 * v, PINK, 2.4);
    // 肉球は、踏んだ顔の上に出す
    const h = f.model.bone.head.getWorldPosition(V);
    w.fx.paw(h.x, 0.5, h.z, 0.36 + 0.22 * v, 0);
    w.fx.debris(f.x, f.z, 0.5, Math.round(14 * v), 0x8a93a8);
    for (let i = 0; i < 8; i++) w.fx.dust(f.x, f.z, i * 0.785);
    w.fx.air.ring(f.x, 0.16, f.z, 0, 2.4 * v, 0.4, 1.1, true);
    w.fx.punch(0.5 * v);
    w.fx.addShake(0.35 * v);
    vibrate([40, 20, 60]);
  },
  /** 猫の連続引っかき。3本の爪あとが、交互に走る。v は秒数 */
  claws: ({ F, F: { p, w }, f, a }, v = 0.8) => {
    often(F, Math.round(v / 0.07), 0.07, (i) => {
      const lying = f.state === 'down' || (f.y < 0.4 && f.model.bone.head.getWorldPosition(V).y < 0.8),
        h = lying ? f.model.bone.head.getWorldPosition(V) : null,
        o = h ? { x: h.x, y: h.y + 0.16, z: h.z } : { x: f.x, y: f.y + 1.25, z: f.z },
        s = i % 2 ? 1 : -1,
        L = lying ? 0.34 : 0.5;
      for (const j of [-1, 0, 1]) {
        const c = Math.cos(a),
          q = Math.sin(a),
          x = j * 0.13,
          d = lying ? 0 : 0.3;
        w.fx.blaze.trace(
          { x: o.x + c * (x - s * L) + q * d, y: o.y + L * (lying ? 0.5 : 1), z: o.z - q * (x - s * L) + c * d },
          { x: o.x + c * (x + s * L) + q * d, y: o.y - L * (lying ? 0.1 : 1), z: o.z - q * (x + s * L) + c * d },
          p.hue,
          0.2,
          0.022,
        );
      }
      w.fx.blaze.sparks(o.x, o.y, o.z, 5, p.hue, 7);
      audio.sfx('swing', 'rulers');
      if (i % 4 === 0) audio.sfx('meow');
      w.fx.addShake(0.12);
    });
  },
  /** 決め台詞 */
  shout: ({ F }) => decree(F),
  /** 必殺の名前を、声と字幕で叫ぶ */
  name: ({ F: { p, w }, grand }) => {
    if (!grand) return;
    w.events.verse(grand.name, true);
    audio.say(p.hero, `${NAMED.get(grand.name)}-cry`);
  },
  await: ({ F, at }, v = 1.5) => {
    const D = F.director,
      o = at(5.3, 0.62),
      q = at(1.6, -0.12);
    D.ride = (eye, see) => {
      eye.set(o.x, 0.62, o.z);
      see.set(q.x, 0.86, q.z);
    };
    F.later(v, () => (D.ride = null));
  },
  /** 必殺の名前を、声だけで言う */
  cry: ({ F: { p }, grand }) => {
    if (grand) audio.say(p.hero, `${NAMED.get(grand.name)}-cry`);
  },
  /** 技名を出さない、顔と一言だけのカットイン */
  face: ({ F: { p, w }, grand }, v = 0.7) => {
    audio.sfx('inhale');
    audio.cue('draw', 0.7);
    if (grand) w.events.cutin('', grand.line, p.hue, v);
  },
  /** 気合い。足元から炎の気が噴き上がり、体を包んで揺れる。床の欠片が浮き、最後にひときわ強く弾ける。v は秒数 */
  kiai: ({ F }, v = 1.2) => {
    const { p, w } = F,
      B = w.fx.blaze,
      n = Math.round(v / 0.03);
    audio.sfx('charge');
    audio.cue('el.fire', 1, 0.7);
    B.crack(p.x, p.z, 1.9, p.hue, v + 1);
    often(F, n, 0.03, (i) => {
      const k = i / n;
      for (let q = 0; q < 4; q++) {
        const a = i * 0.7 + q * 1.257,
          // 構えが見えるよう、体から離れた所を昇らせる
          r = rand(0.72, 0.98);
        w.fx.fire.lick({
          x: p.x + Math.cos(a) * r,
          y: rand(0.05, 0.9),
          z: p.z + Math.sin(a) * r,
          v: [-Math.cos(a) * 0.5, rand(3, 5.5) + k * 2.5, -Math.sin(a) * 0.5],
          life: rand(0.3, 0.55),
          size: rand(0.12, 0.24) * (0.8 + k * 0.6),
          rise: 5,
        });
      }
      // 床の欠片が、気に押されて浮く
      if (i % 4 === 0) {
        const a = rand(0, 6.283),
          r = rand(0.8, 1.9);
        B.puff(
          p.x + Math.cos(a) * r,
          0.1,
          p.z + Math.sin(a) * r,
          [0, rand(1.2, 2.6), 0],
          0.8,
          rand(0.03, 0.08),
          RUBBLE.b,
          0.8,
          1,
          0.6,
          0,
          0.12,
        );
      }
      if (i % 8 === 0) {
        w.fx.air.ring(p.x, 0.2, p.z, 0, 1.6 + k * 1.4, 0.45, 1.1, true);
        for (let q = 0; q < 3; q++) w.fx.dust(p.x, p.z, i + q * 2.09);
      }
      B.light(p.x, p.z, 3.4, p.hue.b, 0.5 + k * 0.9);
      w.fx.addShake(0.05 + k * 0.16);
    });
    F.later(v * 0.55, () => {
      audio.say(p.hero, 'atk');
      w.fx.shock(p.x, 1, p.z);
      w.fx.punch(0.6);
      audio.cue('boom', 0.7, 1.1);
    });
  },
  /** 宙から、斜め下の相手へ放つ太い光線。v は秒数 */
  skybeam: ({ F, f, a }, v = 1) => {
    const { p, w } = F,
      B = w.fx.blaze,
      l = part(F, 'handL'),
      r = part(F, 'handR'),
      h = { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2, z: (l.z + r.z) / 2 },
      far = Math.hypot(f.x - h.x, f.z - h.z),
      down = Math.atan2(h.y - 0.2, far),
      len = Math.hypot(far, h.y - 0.2),
      at = (d: number): P3 => ({
        x: h.x + Math.sin(a) * Math.cos(down) * d,
        y: h.y - Math.sin(down) * d,
        z: h.z + Math.cos(a) * Math.cos(down) * d,
      });
    B.beam(h.x, h.y, h.z, a, len, 1.0, p.hue, v, 0.7, down);
    B.beam(h.x, h.y, h.z, a, len, 0.45, HEART, v * 0.9, 0.7, down);
    w.fx.release(h.x, h.y, h.z, 1, 1);
    w.fx.shock(h.x, h.y, h.z);
    w.fx.flash = Math.max(w.fx.flash, 0.5);
    B.mood(true, 0x401004);
    F.later(v + 0.2, () => B.mood(false));
    audio.sfx('special');
    audio.cue('boom', 1, 0.8);
    B.crack(f.x, f.z, 3, p.hue, v + 1.4);
    often(F, Math.round(v / 0.045), 0.045, (i) => {
      const d = 0.8 + (i % 6) * (len / 6.5),
        q = at(d),
        c = rand(0, 6.283);
      B.ring(q.x, q.y, q.z, a, 0.7 + d * 0.09, p.hue, 0.26);
      B.flare(h.x, h.y, h.z, 0.9, p.hue, 0.08);
      // 着弾した床で、火が輪になって吹き上がる
      for (let k = 0; k < 5; k++) {
        const e = c + k * 1.257;
        w.fx.fire.lick({
          x: f.x + Math.cos(e) * 0.7,
          y: 0.15,
          z: f.z + Math.sin(e) * 0.7,
          v: [Math.cos(e) * rand(3, 7), rand(2, 6), Math.sin(e) * rand(3, 7)],
          life: rand(0.3, 0.6),
          size: rand(0.3, 0.7),
          rise: 3,
        });
      }
      B.flare(f.x, 0.6, f.z, 1.5, p.hue, 0.08);
      if (i % 3 === 0) w.fx.debris(f.x, f.z, 0.3, 4, RUBBLE.a);
      w.fx.addShake(0.38);
    });
  },
  /** 宙の相手を、細かい斬撃が刻み続ける。v は秒数 */
  mince: ({ F, f }, v = 1) =>
    often(F, Math.round(v / 0.05), 0.05, (i) => {
      const { p, w } = F,
        // 巻き込んだ全員を、順に刻む
        near = w.living.filter((q) => Math.hypot(q.x - f.x, q.z - f.z) < 5),
        o = mid(near[i % near.length] ?? f),
        x = o.x + rand(-0.4, 0.4),
        y = o.y + rand(-0.6, 0.6),
        z = o.z + rand(-0.4, 0.4);
      w.fx.sever(x, y, z, i * 2.4, rand(-1.4, 1.4), rand(0.9, 1.5), 20);
      // 体を突き抜ける、白い太刀筋
      for (let q = 0; q < 4; q++) {
        const c = rand(0, 6.283),
          u = rand(-0.9, 0.9),
          r = rand(1.1, 2.3),
          d = { x: Math.cos(c) * Math.cos(u) * r, y: Math.sin(u) * r, z: Math.sin(c) * Math.cos(u) * r };
        w.fx.blaze.trace(
          { x: x - d.x, y: y - d.y, z: z - d.z },
          { x: x + d.x, y: y + d.y, z: z + d.z },
          HEART,
          0.16,
          0.05,
        );
      }
      w.fx.scraps(x, y, z, 3, 4);
      if (i % 2 === 0) w.fx.blaze.sparks(x, y, z, 4, p.hue, 6);
      if (i % 3 === 0) audio.sfx('swing');
      w.fx.addShake(0.1);
    }),
  /** 四方の遠くから、吹雪と氷の欠片が押し寄せて、相手へ集まる。v は秒数 */
  flock: ({ F, f }, v = 1.1) => {
    const { w } = F,
      n = Math.round(v / 0.025),
      M = w.fx.magic;
    audio.sfx('inhale');
    audio.cue('el.wind', 1, 0.6);
    audio.cue('el.ice', 1, 0.8);
    w.fx.blaze.mood(true, 0x3a86c8);
    w.fx.shroud(v + 0.4);
    M.storm({ x: f.x, y: 0, z: f.z }, 13, 7, v + 0.5, SNOW, { spin: 1.6, rise: -0.6, size: 0.055, long: 2, side: 0.4 });
    often(F, n, 0.025, (i) => {
      const k = i / n;
      for (let q = 0; q < 7; q++) {
        const a = rand(0, 6.283),
          d = rand(8, 14) * (1 - k * 0.4),
          t = rand(0.45, 0.7),
          c = Math.cos(a),
          s = Math.sin(a),
          y = rand(0.2, 5),
          g = 1.1 / t;
        if (q < 3)
          w.fx.fire.smoke({
            x: f.x + c * d,
            y,
            z: f.z + s * d,
            v: [-c * d * g - s * 4, (1 - y) * g, -s * d * g + c * 4],
            life: t,
            size: rand(0.7, 1.5),
            rise: 0,
            tint: q ? 0xdbeef8 : 0x94c0da,
          });
        else
          w.fx.blaze.puff(
            f.x + c * d,
            y,
            f.z + s * d,
            [-c * d * g - s * 3, (1 - y) * g, -s * d * g + c * 3],
            t,
            rand(0.03, 0.1),
            q % 2 ? 0xffffff : 0xbfe2f6,
            1.4,
            0,
            0,
            0,
            0.4,
          );
      }
      // 氷の槍も、四方から滑り込む
      if (i % 3 === 0) {
        const a = i * 2.4,
          c = Math.cos(a),
          s = Math.sin(a);
        M.spear(
          { x: f.x + c * 9, y: rand(0.4, 2.4), z: f.z + s * 9 },
          { x: -c, y: -0.06, z: -s },
          rand(0.8, 1.5),
          0.13,
          0,
          8,
          0.3,
        );
      }
      if (i % 10 === 0) w.fx.air.ring(f.x, 0.3, f.z, 0, 7 - k * 5, 0.35, 0.8, true);
      w.fx.addShake(0.05 + k * 0.22);
    });
  },
  /** 潰れた穴が、呑んだもの全てを吐いて破裂する */
  supernova: ({ F, f }, v = 1.4) => {
    const { w } = F,
      B = w.fx.blaze,
      E: Element = { kind: 'light', a: 0xff8a3a, b: 0xfff0d8 },
      V: Element = { kind: 'light', a: 0x8a4cff, b: 0xf0e0ff },
      x = f.x,
      z = f.z,
      y = HOLE.y;
    w.fx.flash = 1;
    w.fx.invert(0.1);
    w.fx.punch(1);
    w.fx.addShake(1);
    for (const [r, sec, k] of [
      [22, 1, 2.6],
      [14, 0.7, 2.2],
      [8, 0.5, 1.8],
    ])
      w.fx.air.shock(x, y, z, r, sec, k);
    w.fx.shock(x, y, z);
    B.dome(x, 0.2, z, 9, V, 0.7);
    B.dome(x, y - 2, z, 5.5, E, 0.5);
    B.flare(x, y, z, 6, E, 0.4);
    B.crack(x, z, 6.5, V, 3.2);
    B.pit(x, z, 3.4, 3.2);
    B.sparks(x, y, z, 90, E, 24);
    B.grit(x, y, z, 90, 26);
    B.light(x, z, 15, 0xffb070, 2.4);
    w.fx.debris(x, z, 2.5, 60, 0x8a8378);
    w.fx.ring(x, z, 12);
    audio.cue('boom', 1, 0.4);
    audio.cue('boom', 1, 0.7);
    audio.sfx('break');
    audio.sfx('special');
    vibrate([140, 40, 280]);
    // 光の球が膨らんで消え、床を爆風が走る
    often(F, 30, 0.016, (i) => {
      const k = i / 30;
      w.fx.magic.orb(0, 2, x, y, z, 0.8 + (1 - (1 - k) ** 3) * 2.8, 0xffa050, 1 - k);
    });
    often(F, Math.round(v / 0.04), 0.04, (i) => {
      const k = 1 - (i * 0.04) / v;
      for (let q = 0; q < 6; q++) {
        const a = q * 1.047 + i * 0.35,
          r = 1 + i * 0.4;
        w.fx.fire.smoke({
          x: x + Math.cos(a) * r,
          y: 0.3,
          z: z + Math.sin(a) * r,
          v: [Math.cos(a) * 9 * k, rand(0.4, 2), Math.sin(a) * 9 * k],
          life: rand(0.6, 1.1),
          size: rand(0.8, 1.6),
          rise: 0.4,
          tint: q % 2 ? 0xb9ab95 : 0x7a6a8a,
        });
      }
      if (i % 3 === 0)
        w.fx.magic.bolt({ x, y, z }, { x: x + rand(-8, 8), y: rand(0.1, 8), z: z + rand(-8, 8) }, V, 1.1, 0.2);
      w.fx.addShake(0.6 * k);
    });
  },
  /** 相手の頭上から、太い光線が降り注ぐ。v は秒数 */
  skyray: ({ F, f, a }, v = 0.9) => {
    const { w } = F,
      B = w.fx.blaze,
      E: Element = { kind: 'light', a: 0xb04cff, b: 0xffffff },
      { x, z } = f,
      top = 15;
    B.beam(x, top, z, a, top, 1.5, E, v, 0.2, Math.PI / 2);
    B.beam(x, top, z, a, top, 0.5, HEART, v * 0.95, 0.2, Math.PI / 2);
    w.fx.flash = Math.max(w.fx.flash, 0.7);
    w.fx.shock(x, 0.6, z);
    w.fx.punch(0.9);
    B.crack(x, z, 3.4, E, v + 1.6);
    audio.sfx('special');
    audio.cue('boom', 1, 0.7);
    audio.cue('stapler.cannon', 1, 0.6);
    often(F, Math.round(v / 0.04), 0.04, (i) => {
      const c = i * 2.4;
      if (i % 2 === 0) w.fx.air.ring(x, 0.2, z, 0, 2 + (i % 4), 0.35, 1.2, true);
      B.flare(x, 0.5, z, 2, E, 0.09);
      B.sparks(x, 0.4, z, 9, E, 13);
      for (let q = 0; q < 2; q++)
        w.fx.magic.bolt(
          { x: x + Math.cos(c + q * 3) * 0.9, y: rand(3, 9), z: z + Math.sin(c + q * 3) * 0.9 },
          { x: x + Math.cos(c + q * 3) * rand(1.6, 3.4), y: 0.05, z: z + Math.sin(c + q * 3) * rand(1.6, 3.4) },
          E,
          0.8,
          0.16,
        );
      if (i % 3 === 0) w.fx.debris(x, z, 0.3, 4, 0x6a6478);
      B.light(x, z, 8, 0xb04cff, 1.8);
      w.fx.addShake(0.42);
    });
  },
  /** 二丁同時の弾込め。左右の弾倉から、空の薬莢がこぼれる。v は秒数 */
  reload2: ({ F }, v = 0.86) => {
    const { p, w } = F;
    audio.sfx('reload');
    F.later(v * 0.36, () =>
      often(F, 6, 0.03, () => {
        for (const b of ['handL', 'handR']) {
          const h = part(F, b);
          w.fx.shell(h.x, h.y, h.z);
        }
      }),
    );
    for (const t of [0.48, 0.58, 0.68]) F.later(t * v, () => audio.cue('draw', 0.35, 1.8));
    F.later(v * 0.9, () => {
      for (const i of [0, 1]) {
        const t = tipOf(F, 1, i);
        w.fx.blaze.flare(t.x, t.y, t.z, 0.4, p.hue, 0.16);
      }
      audio.sfx('reload');
      audio.cue('draw', 0.9, 1.4);
    });
  },
  /** 残像と土ぼこりを引いて駆ける。v は秒数 */
  dash: ({ F }, v = 0.2) => {
    const { p, w } = F,
      n = Math.max(3, Math.round(v / 0.045));
    audio.sfx('dodge');
    for (const d of [-0.5, 0, 0.5]) w.fx.dust(p.x, p.z, p.dir + Math.PI + d);
    let x = p.x,
      z = p.z;
    often(F, n, 0.045, (i) => {
      w.fx.blaze.ghost(p.model, 0.42, undefined, 2.4);
      if (i) for (const y of [0.6, 1.15]) w.fx.blaze.trace({ x, y, z }, { x: p.x, y, z: p.z }, STREAM, 0.16, 0.012);
      if (i % 2 === 0) w.fx.dust(p.x, p.z, p.dir + Math.PI);
      [x, z] = [p.x, p.z];
    });
  },
  /** 床を割って飛び立つ。通った筋に、残像と風の輪が残る。v は昇る秒数 */
  launch: ({ F }, v = 0.3) => {
    const { p, w } = F,
      n = Math.max(4, Math.round(v / 0.04));
    audio.sfx('dodge');
    audio.cue('boom', 0.6, 1.5);
    w.fx.blaze.crack(p.x, p.z, 1.5, p.hue, 2);
    w.fx.debris(p.x, p.z, 0.2, 10, RUBBLE.a);
    w.fx.ring(p.x, p.z, 2.2);
    for (let i = 0; i < 6; i++) w.fx.dust(p.x, p.z, i * 1.047);
    w.fx.addShake(0.35);
    let o = { x: p.x, y: 0.3, z: p.z };
    often(F, n, 0.04, (i) => {
      const q = { x: p.x, y: p.y + 0.9, z: p.z };
      w.fx.blaze.ghost(p.model, 0.32);
      for (const k of [-0.16, 0.16])
        w.fx.blaze.trace({ x: o.x + k, y: o.y, z: o.z }, { x: q.x + k, y: q.y, z: q.z }, STREAM, 0.22, 0.014);
      if (i % 3 === 1) w.fx.air.ring(q.x, q.y, q.z, 0, 1.1, 0.4, 1.4, true);
      o = q;
    });
  },
  /** 落ちた一撃で、床が丸くくぼむ。v は大きさ */
  pit: ({ F: { p, w }, f }, v = 1.5) => {
    const B = w.fx.blaze;
    B.pit(f.x, f.z, 1.9 * v, 3.6);
    B.crack(f.x, f.z, 2.6 * v, p.hue, 3.4);
    B.smoke(f.x, 0.2, f.z, 16, DUST, 1.8 * v, 1.3 * v, 1);
    B.grit(f.x, 0.3, f.z, 24, 11);
    w.fx.shock(f.x, 0.5, f.z);
    w.fx.air.ring(f.x, 0.4, f.z, 0, 3.4 * v, 0.5, 1.6, true);
    w.fx.debris(f.x, f.z, 0.3, 22, RUBBLE.a);
    w.fx.punch(1);
    w.fx.addShake(0.9);
    audio.cue('land');
    audio.cue('boom', 1, 0.7);
    audio.cue('crack', 1, 0.8);
    vibrate([60, 20, 110]);
  },
  /** 宙の相手に撃ち込んだ弾が、まとめて爆ぜる */
  airburst: ({ F: { p, w }, f }) => {
    const B = w.fx.blaze,
      o = mid(f);
    w.fx.blast(o.x, o.y, o.z, 1.7, p.element);
    B.flare(o.x, o.y, o.z, 2.6, p.hue, 0.24);
    B.sparks(o.x, o.y, o.z, 34, p.hue, 13);
    B.smoke(o.x, o.y, o.z, 12, DUST, 1.5, 1.2, 0.6);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257;
      w.fx.magic.bolt(
        o,
        { x: o.x + Math.cos(a) * 2.6, y: o.y + Math.sin(a * 2) * 1.6, z: o.z + Math.sin(a) * 2.6 },
        p.hue,
        0.7,
        0.2,
      );
    }
    w.fx.shock(o.x, o.y, o.z);
    w.fx.punch(0.9);
    w.fx.addShake(0.6);
    audio.cue('boom', 1, 1);
    vibrate([40, 20, 80]);
  },
  /** 納めた刃へ、吹雪が吸い込まれていく。v は秒数 */
  frostblade: ({ F }, v = 2) => {
    const { p, w } = F,
      n = Math.round(v / 0.05);
    audio.cue('el.ice', 0.9, 0.7);
    audio.cue('el.wind', 0.8, 0.7);
    w.fx.magic.storm({ x: p.x, y: 0, z: p.z }, 2.6, 2.6, v + 0.3, SNOW, { spin: 6, rise: 0.6, size: 0.032, long: 1.7 });
    often(F, n, 0.05, (i) => {
      const h = part(F, 'handR'),
        t = tipOf(F),
        k = i / n,
        e = rand(0, 1),
        q = { x: lerp(h.x, t.x, e), y: lerp(h.y, t.y, e), z: lerp(h.z, t.z, e) };
      w.fx.powder(q.x, q.y, q.z, 4, 0.7 + k);
      w.fx.fire.smoke({
        x: q.x,
        y: q.y,
        z: q.z,
        v: [rand(-0.4, 0.4), -0.5, rand(-0.4, 0.4)],
        life: rand(0.5, 0.9),
        size: 0.16 + k * 0.24,
        rise: -0.3,
        tint: i % 2 ? 0xd6ecf8 : 0x9cc4dc,
      });
      if (i % 4 === 0) w.fx.chill(p.x, 0.2, p.z, 3, 2 + k * 2, 0.6);
      if (i % 5 === 0) w.fx.blaze.trace(h, t, p.hue, 0.2, 0.03 + k * 0.06);
      w.fx.addShake(0.03 + k * 0.08);
    });
  },
  /** 抜いた刃から、吹雪が前へ吹き荒れる。床は凍り、氷の柱が走る */
  blizzard: ({ F, f, a }) => {
    const { p, w } = F,
      M = w.fx.magic,
      s = Math.sin(a),
      c = Math.cos(a);
    audio.cue('el.ice', 1, 0.7);
    audio.cue('el.wind', 1, 0.9);
    audio.cue('boom', 1, 0.8);
    audio.cue('crack', 1, 1.1);
    w.fx.shroud(1.9);
    w.fx.ice.open(f.x + s * 1.5, f.z + c * 1.5, 6.5, 1.7);
    M.storm({ x: f.x + s, y: 0, z: f.z + c }, 5.4, 5.2, 2.3, SNOW, {
      spin: 5,
      rise: 1.4,
      size: 0.045,
      long: 2.2,
      side: 0.6,
    });
    // 刃の軌跡そのものが、冷気の帯になって広がる
    for (let i = 0; i < 5; i++)
      F.later(i * 0.03, () => {
        const y = 0.75 + i * 0.22;
        w.fx.sever(f.x + s * (i * 0.5 - 0.6), y, f.z + c * (i * 0.5 - 0.6), a, 0.06 - i * 0.05, 1.9 + i * 0.35, 15);
      });
    // 前へ吹きつける、粉雪と冷気
    often(F, 26, 0.03, (i) => {
      for (let j = 0; j < 3; j++) {
        const q = a + rand(-0.75, 0.75),
          v = rand(7, 15),
          o = { x: p.x + Math.sin(q) * 0.9, y: rand(0.3, 2.1), z: p.z + Math.cos(q) * 0.9 };
        w.fx.fire.smoke({
          ...o,
          v: [Math.sin(q) * v, rand(-0.2, 1.4), Math.cos(q) * v],
          life: rand(0.5, 1.1),
          size: rand(0.45, 1.1),
          rise: 0.2,
          tint: j ? 0xdbeef8 : 0x8fbcd8,
        });
        w.fx.powder(o.x + Math.sin(q) * v * 0.15, o.y, o.z + Math.cos(q) * v * 0.15, 4, 6);
      }
      if (i % 6 === 0) w.fx.chill(f.x, 0.3, f.z, 6, 6, 0.9);
      w.fx.addShake(0.3 - i * 0.008);
    });
    // 斬った先へ、氷の柱が次々に突き立つ
    for (let i = 0; i < 12; i++)
      F.later(0.05 + i * 0.028, () => {
        const d = -0.3 + i * 0.5,
          x = (i % 2 ? 1 : -1) * (0.5 + i * 0.13);
        M.spear(
          { x: f.x + s * d + c * x, y: -0.1, z: f.z + c * d - s * x },
          { x: s * 0.4 + c * x * 0.2, y: 1, z: c * 0.4 - s * x * 0.2 },
          1.5 + (i % 3) * 0.7,
          0.2 + (i % 2) * 0.08,
          0,
        );
      });
    w.fx.punch(1);
  },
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
      w.fx.gale(at.x, 0.6 + (i % 5) * 1.6, at.z, 3, 1.5);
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
      if (o.fixed) continue;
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
    vibrate([30, 20, 60]);
    often(F, 17, 0.05, (i) => {
      w.fx.addShake(0.16);
      if (i % 4 === 2) w.fx.ring(p.x, p.z, 2.6, p.hue.b, 0.4);
      const el = p.element;
      if (el.kind !== 'fire') {
        if (!i) {
          const cold = el.kind === 'water';
          if (cold || el.kind === 'wind')
            w.fx.magic.storm({ x: p.x, y: 0, z: p.z }, cold ? 2.4 : 1.7, 4.2, 1.3, cold ? SNOW : GRIT, {
              spin: cold ? 5 : 12,
              rise: cold ? 1.2 : 5.5,
              size: cold ? 0.034 : 0.013,
              long: cold ? 1 : 1.4,
              solid: cold ? 1 : 0.5,
            });
        }
        // 風は渦、氷は冷気、雷は放電が、足元の真下から湧き上がる
        if (el.kind === 'wind') {
          if (i % 3 === 0) w.fx.air.ring(p.x, 0.3 + (i % 5) * 0.5, p.z, 0, 1.3, 0.4, 0.8, true);
          if (i % 4 === 1) w.fx.sever(p.x, rand(0.8, 1.6), p.z, i * 1.9, rand(0.5, 1.5), 1, 12);
          w.fx.gale(p.x, 0.5 + (i % 4) * 0.45, p.z, 3, 0.8);
        } else if (el.kind === 'water') w.fx.chill(p.x, 0.2, p.z, 3, 2.4, 0.45);
        else {
          const g = i * 2.4;
          w.fx.magic.bolt(
            { x: p.x + Math.cos(g) * 0.9, y: 0.05, z: p.z + Math.sin(g) * 0.9 },
            { x: p.x + Math.cos(g + 0.6) * 0.5, y: rand(1.6, 3), z: p.z + Math.sin(g + 0.6) * 0.5 },
            el,
            0.4,
            0.2,
          );
        }
      }
      // 気は足元の真下から湧き、体を芯にして昇る。手前の火は低く小さくして、姿を隠さない
      for (let k = 0; k < (el.kind === 'fire' ? 12 : 4); k++) {
        const a = rand(0, 6.283),
          r = rand(0.1, 0.6),
          x = p.x + Math.cos(a) * r,
          z = p.z + Math.sin(a) * r,
          near = w.fx.fire.front(x, z, w.cam.cam.position, p.x, p.z),
          s = near ? 0.5 : 1;
        if (near && k % 3) continue;
        B.puff(
          x,
          rand(0, 0.3),
          z,
          [Math.cos(a) * 0.5, rand(4.5, 9) * s * s, Math.sin(a) * 0.5],
          rand(0.28, 0.5) * s,
          rand(0.55, 1.05) * s,
          el.kind === 'wind' ? (k % 2 ? GRIT.a : 0xd6d2ca) : k % 3 ? p.hue.a : p.hue.b,
          el.kind === 'wind' ? 0.8 : 2,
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
  line: ({ F: { p, w }, grand }) => {
    if (!grand) return;
    // 声は技名か、台本に書いた決め台詞。字幕も同じ言葉にする
    w.events.verse(grand.cry ?? grand.name, true);
    audio.say(p.hero, `${NAMED.get(grand.name)}-cry`);
  },
  hush: () => audio.hush(0.12),
  headline: ({ F: { p, w }, grand }, v = 2) => {
    if (!grand) return;
    w.events.headline(grand.name, v);
    audio.say(p.hero, `${NAMED.get(grand.name)}-cry`);
  },
  charged: ({ F }, v = 0.3) => {
    const { p, w } = F;
    audio.cue('el.bolt', 0.8, 1.2);
    audio.sfx('charge');
    w.fx.blaze.mood(true, 0x0c1424);
    F.later(v + 2.2, () => w.fx.blaze.mood(false));
    often(F, Math.round(v / 0.03), 0.03, (i) => {
      const o = { x: p.x, y: p.y + rand(0.3, 1.7), z: p.z },
        a = i * 2.4,
        r = 0.75;
      // 体に巻きつき、床へも逃げる稲妻
      w.fx.magic.crackle(o, 4, 0.9, BOLT, 0.14);
      w.fx.magic.bolt(
        { x: p.x + Math.sin(a) * r, y: 0.05, z: p.z + Math.cos(a) * r },
        { x: p.x - Math.sin(a) * 0.3, y: 1.8, z: p.z - Math.cos(a) * 0.3 },
        BOLT,
        0.35,
        0.14,
      );
      w.fx.blaze.light(p.x, p.z, 3.4, BOLT.a, 0.9 + i * 0.1);
      w.fx.blaze.sparks(o.x, o.y, o.z, 3, BOLT, 5);
      w.fx.addShake(0.12);
    });
  },
  boltout: ({ F }, v = 0.3) => {
    const { p, w } = F,
      B = w.fx.blaze,
      { x, z } = p;
    B.ghost(p.model, 0.3, undefined, 2.4);
    p.model.group.visible = false;
    F.later(v, () => (p.model.group.visible = true));
    for (let i = 0; i < 4; i++)
      w.fx.magic.bolt({ x, y: 0.1, z }, { x: x + rand(-1, 1), y: 16, z: z + rand(-1, 1) }, BOLT, 1.1, 0.26);
    B.pillar(x, z, 0.4, 16, BOLT, 0.26);
    B.flare(x, 1.1, z, 1.8, BOLT, 0.16);
    B.crack(x, z, 1.8, BOLT, 1.4);
    w.fx.ring(x, z, 1.8, BOLT.b, 0.3);
    w.fx.punch(0.4);
    audio.cue('el.bolt', 1, 1.1);
    audio.sfx('dodge');
  },
  descend: ({ F }) => {
    F.p.model.group.visible = true;
    thunder(F, F.p, 0.5);
  },
  quake: ({ F }, v = 0.6) => {
    const { p, w } = F,
      B = w.fx.blaze,
      h = part(F, 'handR'),
      at = { x: h.x, z: h.z };
    w.fx.blast(at.x, 0.5, at.z, 2, p.element);
    w.fx.flash = Math.max(w.fx.flash, 0.5);
    B.crack(at.x, at.z, 6, p.hue, 3);
    B.flare(at.x, 0.8, at.z, 3.4, p.hue, 0.26);
    w.fx.air.shock(at.x, 0.6, at.z, 9, 0.6, 2);
    w.fx.shock(at.x, 0.6, at.z);
    w.fx.debris(at.x, at.z, 1.2, 60, 0x8a93a8);
    w.fx.punch(1);
    w.fx.addShake(1);
    audio.cue('boom', 1, 0.6);
    audio.cue('crack', 1);
    audio.sfx('break');
    vibrate([80, 20, 200]);
    // 爆発が、輪になって外へ広がる
    [2.2, 4, 5.8].forEach((r, i) =>
      F.later(v * (0.12 + i * 0.26), () => {
        const n = 5 + i * 2;
        for (let q = 0; q < n; q++) {
          const c = (q / n) * 6.283 + i * 0.5,
            x = at.x + Math.sin(c) * r,
            z = at.z + Math.cos(c) * r;
          w.fx.fire.burst(x, 0.4, z, 7, 3.6, 1.5, 0.5);
          B.pillar(x, z, 0.6, 2.6 - i * 0.4, p.hue, 0.5);
          w.fx.dust(x, z, c);
        }
        w.fx.air.ring(at.x, 0.2, at.z, 0, r * 1.5, 0.45, 1.4, true);
        w.fx.debris(at.x, at.z, r * 0.7, 16, 0x8a93a8);
        w.fx.addShake(0.6);
        audio.cue('boom', 0.6, 0.9 + i * 0.12);
      }),
    );
  },
  mirage: ({ F }, v = 1) => {
    const { p, w } = F,
      B = w.fx.blaze,
      all = [...w.living],
      n = Math.round(v / 0.06);
    let k = 0;
    often(F, n, 0.06, (i) => {
      for (const o of all) {
        // 敵の1人ずつへ、違う向きから分身が駆け込み、斬って抜ける
        const q = k++ * 2.4,
          run = lerp(2.2, -2.2, i / (n - 1)),
          dx = Math.sin(q),
          dz = Math.cos(q);
        B.ghost(p.model, 0.34, { x: p.x, z: p.z, a: q + Math.PI - p.dir }, 2.2, {
          x: o.x + dx * run - p.x,
          z: o.z + dz * run - p.z,
        });
        if (i < n * 0.45) continue;
        const y = rand(0.8, 1.5);
        B.trace(
          { x: o.x + dx * 2.6, y, z: o.z + dz * 2.6 },
          { x: o.x - dx * 2.6, y: y + rand(-0.4, 0.4), z: o.z - dz * 2.6 },
          p.hue,
          0.24,
          0.024,
        );
        w.fx.sever(o.x, y, o.z, q, rand(-0.6, 0.6), 1.6, 20);
      }
      if (i > n * 0.45 && i % 2) audio.sfx('swing');
    });
  },
  vortex: ({ F }, v = 1.4) => {
    const { p, w } = F,
      B = w.fx.blaze,
      n = Math.round(v / 0.03);
    audio.sfx('inhale');
    audio.cue('el.wind', 1, 0.7);
    B.crack(p.x, p.z, 2.4, p.hue, v + 0.8);
    often(F, n, 0.03, (i) => {
      const k = i / n;
      inhale(F, p, 7, 2.6, 8);
      // 体のまわりを、刃の光が何段も重なって回る
      for (const q of [0, 1])
        B.slash(
          p.x,
          0.5 + ((i * 0.37 + q * 0.8) % 1.6),
          p.z,
          i * 1.9 + q * 3.1,
          1.3 + k * 0.7,
          1.7,
          rand(-0.2, 0.2),
          p.hue,
          0.2,
          0.86,
        );
      if (i % 3 === 0) B.ghost(p.model, 0.22, undefined, 1.8);
      if (i % 6 === 0) {
        w.fx.air.ring(p.x, 0.3 + k, p.z, 0, 4.4 - k * 1.8, 0.35, 1.2, true);
        w.fx.gale(p.x, 0.5 + k, p.z, 4, 1.4 + k);
      }
      if (i % 16 === 8) audio.cue('el.wind', 0.7, 0.8 + k * 0.4);
      if (i % 4 === 0) audio.sfx('swing');
      w.fx.addShake(0.08 + k * 0.2);
    });
  },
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
    w.fx.blast(o.x, o.y, o.z, 2.2, p.element);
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
  cutin: ({ F, name, grand }, v = 0.7) => {
    const { p, w } = F;
    audio.sfx('inhale');
    audio.cue('draw', 0.7);
    if (F.verse < 0) F.verse = 0;
    w.events.cutin(name, grand?.line ?? VERSES[p.styleId][F.verse].chant, p.hue, v);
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
    w.fx.blast(o.x, y, o.z, Math.min(2, 0.95 * v), p.element);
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
  /** 背後に、守り神の霊が立ち上がる。v は秒数 */
  guard: ({ F: { p, w }, a }, v = 6) => {
    w.fx.guard.show(p.x - Math.sin(a) * 0.95, 0.95, p.z - Math.cos(a) * 0.95, a, 1.4, p.hue, v);
    w.fx.fire.burst(p.x - Math.sin(a), 0.3, p.z - Math.cos(a), 40, 3, 7, 0.6);
    audio.cue('el.fire', 1, 0.6);
    audio.cue('boom', 0.8, 0.6);
  },
  /** 霊も一緒に殴り続ける。1発ごとに火が弾け、床が割れていく。v は秒数 */
  maul: ({ F, f, a }, v = 4.6) => {
    const { p, w } = F,
      G = w.fx.guard,
      A = w.fx.fire;
    G.busy = true;
    F.later(v, () => (G.busy = false));
    often(F, Math.round(v / 0.05), 0.05, (i) => {
      const k = i / (v / 0.05),
        o = mid(f),
        s = Math.sin(a),
        c = Math.cos(a);
      // 主人公の体をすり抜けて前へ出て、相手に張り付く
      G.group.position.x += (o.x - s * 1.95 - G.group.position.x) * 0.32;
      G.group.position.z += (o.z - c * 1.95 - G.group.position.z) * 0.32;
      G.target(o);
      const x = o.x + rand(-0.4, 0.4),
        y = o.y + rand(-0.5, 0.6),
        z = o.z + rand(-0.4, 0.4);
      for (let q = 0; q < 3; q++)
        A.lick({
          x,
          y,
          z,
          v: [s * rand(2, 6) + rand(-2.5, 2.5), rand(0, 3), c * rand(2, 6) + rand(-2.5, 2.5)],
          life: rand(0.16, 0.34),
          size: rand(0.2, 0.42) * (0.8 + k * 0.5),
          rise: 2,
        });
      // 霊の足元から、炎が湧き続ける
      const g = rand(0, 6.283);
      A.lick({
        x: G.group.position.x - s * 0.3 + Math.cos(g) * 0.7,
        y: 0.1,
        z: G.group.position.z - c * 0.3 + Math.sin(g) * 0.7,
        v: [0, rand(3, 6), 0],
        life: rand(0.3, 0.5),
        size: rand(0.35, 0.6),
        rise: 3,
      });
      if (i % 2 === 0) w.fx.blaze.ring(x, y, z, a, 0.5 + k * 0.4, p.hue, 0.2);
      if (i % 3 === 0) w.fx.blaze.sparks(x, y, z, 7, p.hue, 10);
      if (i % 5 === 0) w.fx.air.ring(o.x, o.y, o.z, a, 1.1 + k, 0.25, 0.9);
      if (i % 9 === 0) {
        w.fx.debris(o.x, o.z, 0.2, 5, 0x8a93a8);
        w.fx.dust(o.x, o.z, a + rand(-0.8, 0.8));
        w.fx.punch(0.3 + k * 0.3);
      }
      if (i % 24 === 12) w.fx.blaze.crack(o.x, o.z, 1.4 + k * 1.8, p.hue, 2.4);
      A.warm(o.x, o.y, o.z, 0.8 + k * 0.4);
      w.fx.addShake(0.16 + k * 0.2);
      if (i % 22 === 0) audio.say(p.hero, 'atk');
      if (i % 8 === 0) audio.cue('boom', 0.35 + k * 0.3, 1.5);
    });
  },
  /** 掲げた両手の上で、四方から集まる火が、大きな玉に育つ。v は秒数 */
  wish: ({ F }, v = 1.4) => {
    const { p, w } = F,
      n = Math.round(v / 0.016);
    audio.sfx('inhale');
    audio.sfx('charge');
    audio.cue('el.fire', 1, 0.5);
    w.fx.blaze.mood(true, 0x401004);
    often(F, n, 0.016, (i) => {
      const k = i / n,
        r = BALL * (1 - (1 - k) ** 1.7),
        y = p.y + 2.1 + r;
      w.fx.magic.orb(2, 2, p.x, y, p.z, 0.12 + r, 0xff7a20);
      w.fx.magic.gather(p.x, y, p.z, 2, 5 + r * 2, { a: 0xff8a2a, b: 0xffe2a0 }, 0.5);
      // 床の四方から、火の筋が昇って玉へ入る
      const a = rand(0, 6.283),
        d = rand(3, 6);
      w.fx.fire.spark({
        x: p.x + Math.cos(a) * d,
        y: rand(0.2, 3),
        z: p.z + Math.sin(a) * d,
        v: [-Math.cos(a) * d * 1.5, y * 1.5, -Math.sin(a) * d * 1.5],
        life: 0.6,
        size: rand(0.03, 0.06),
      });
      const e = rand(-0.8, 1.2),
        q = rand(0, 6.283);
      w.fx.fire.lick({
        x: p.x + Math.cos(q) * Math.cos(e) * r,
        y: y + Math.sin(e) * r,
        z: p.z + Math.sin(q) * Math.cos(e) * r,
        v: [Math.cos(q) * 2, rand(0.5, 3), Math.sin(q) * 2],
        life: rand(0.3, 0.6),
        size: rand(0.4, 0.8) * (0.4 + k),
        rise: 2,
      });
      w.fx.blaze.light(p.x, p.z, 5, 0xff8a30, k * 1.5);
      if (i % 12 === 0) w.fx.air.ring(p.x, y, p.z, 0, 3.4 - k, 0.4, 0.9);
      w.fx.addShake(0.05 + k * 0.2);
    });
  },
  /** 火の玉を投げ落とす。v は当たるまでの秒数 */
  hurl: ({ F, f }, v = 0.4) => {
    const { p, w } = F,
      n = Math.round(v / 0.016),
      a = { x: p.x, y: p.y + 2.1 + BALL, z: p.z };
    audio.say(p.hero, 'atk');
    audio.sfx('swingHeavy');
    audio.cue('el.fire', 1, 0.8);
    w.fx.punch(0.8);
    often(F, n + 1, 0.016, (i) => {
      const k = Math.min(1, i / n),
        e = k ** 1.5,
        x = lerp(a.x, f.x, e),
        y = lerp(a.y, 1.3, e),
        z = lerp(a.z, f.z, e);
      w.fx.magic.orb(2, 2, x, y, z, BALL * (1 + k * 0.12), 0xff7a20);
      for (let q = 0; q < 6; q++)
        w.fx.fire.lick({
          x: x + rand(-1, 1) * BALL * 0.8,
          y: y + rand(-1, 1) * BALL * 0.8,
          z: z + rand(-1, 1) * BALL * 0.8,
          v: [(a.x - f.x) * 0.9, 5, (a.z - f.z) * 0.9],
          life: rand(0.25, 0.55),
          size: rand(0.6, 1.3),
          rise: 2,
        });
      w.fx.blaze.light(f.x, f.z, 8, 0xff8a30, 0.6 + k * 1.4);
      w.fx.addShake(0.2 + k * 0.3);
    });
  },
  /** 火の玉が割れ、床ごと吹き飛ばす。v は燃え続ける秒数 */
  doom: ({ F, f }, v = 1.5) => {
    const { w } = F,
      B = w.fx.blaze,
      A = w.fx.fire,
      E: Element = { kind: 'fire', a: 0xff5a10, b: 0xffe8b0 },
      { x, z } = f;
    w.fx.flash = 1;
    w.fx.invert(0.07);
    w.fx.punch(1);
    w.fx.shock(x, 1, z);
    w.fx.addShake(0.7);
    w.fx.magic.scorch(x, z, 7, v + 1);
    B.dome(x, 0.2, z, 6, E, 0.6);
    B.pillar(x, z, 2, 13, E, 0.9);
    B.crack(x, z, 5, E, 3);
    B.sparks(x, 1.5, z, 70, E, 19);
    B.light(x, z, 13, 0xff9a40, 2.2);
    w.fx.debris(x, z, 1, 44, 0x4a4444);
    w.fx.fireball(x, 1.2, z, 2.6);
    A.burst(x, 0.4, z, 70, 9, 9, 1.1);
    audio.cue('boom', 1, 0.5);
    audio.cue('boom', 0.9, 0.85);
    audio.sfx('break');
    audio.sfx('special');
    vibrate([120, 40, 240]);
    often(F, 30, 0.016, (i) => {
      const k = i / 30;
      w.fx.magic.orb(2, 2, x, 1.2 + k, z, BALL + (1 - (1 - k) ** 3) * 3.2, 0xff7a20, 1 - Math.max(0, k - 0.3) / 0.7);
    });
    often(F, Math.round(v / 0.03), 0.03, (i) => {
      const k = 1 - (i * 0.03) / v;
      for (let q = 0; q < 6; q++) {
        const a = rand(0, 6.283),
          r = Math.sqrt(rand(0, 1)) * (2 + Math.min(1, i / 10) * 3);
        A.lick({
          x: x + Math.cos(a) * r,
          y: 0.15,
          z: z + Math.sin(a) * r,
          v: [Math.cos(a) * 2, rand(2, 7) * (0.4 + k), Math.sin(a) * 2],
          life: rand(0.45, 0.9),
          size: rand(0.4, 1.1) * (0.5 + k * 0.6),
          rise: 3,
        });
      }
      A.warm(x, 0.5, z, 1.2 * k);
      w.fx.addShake(0.4 * k);
    });
    F.later(v, () => B.mood(false));
  },
  // --- 残像と、刃に宿る気 ---
  /** 刃から払った気が、低く広がる */
  gust: ({ F: { p, w } }) => {
    w.fx.shock(p.x, 0.8, p.z);
    w.fx.air.ring(p.x, 0.5, p.z, 0, 2.8, 0.4, 1.3, true);
    w.fx.gale(p.x, 0.4, p.z, 5, 1.6);
    for (let i = 0; i < 4; i++) w.fx.dust(p.x, p.z, i * 1.571);
    for (const k of [-1, 1]) w.fx.sever(p.x, 1, p.z, p.dir + k * 0.5, k * 0.8, 1.6, 16);
    w.fx.punch(0.6);
    w.fx.addShake(0.35);
    audio.sfx('swingHeavy');
  },
  /** 相手を囲んで斬りつける、半透明の分身たち。v は秒数 */
  legion: ({ F, f }, v = 2.3) => {
    const { p, w } = F,
      n = Math.round(v / 0.046);
    often(F, n, 0.046, (i) => {
      // 分身は、主人公の今の姿を、相手のまわりへ回して置く
      for (const q of i % 2 ? [2.1, 4.2] : [1.05, 3.14, 5.2])
        w.fx.blaze.ghost(p.model, 0.26, { x: f.x, z: f.z, a: q + i * 0.37 }, 2);
      const o = mid(f),
        a = i * 2.4;
      // 四方八方から、見えない刃が抜けていく
      w.fx.sever(o.x, o.y + rand(-0.5, 0.5), o.z, a, rand(-1.4, 1.4), rand(0.9, 1.7), 20);
      if (i % 2 === 0)
        w.fx.blaze.slash(o.x, o.y + rand(-0.4, 0.5), o.z, a, rand(1.1, 2), 1.2, rand(-1.4, 1.4), p.hue, 0.18, 0.95);
      if (i % 12 === 0) w.fx.dust(o.x, o.z, a);
      if (i % 2) audio.sfx('swing');
      w.fx.addShake(0.12 + (i / n) * 0.16);
    });
  },
  /** 分身が輪になって相手を囲み、同じ構えで待つ。v は秒数 */
  encircle: ({ F, f }, v = 0.5) => {
    const { p, w } = F;
    audio.sfx('inhale');
    often(F, Math.round(v / 0.1), 0.1, () => {
      for (const q of [1.05, 2.1, 3.14, 4.19, 5.24]) w.fx.blaze.ghost(p.model, 0.24, { x: f.x, z: f.z, a: q }, 2.1);
    });
  },
  /** 囲んだ分身が、いっせいに相手を貫いて交差する */
  converge: ({ F, f }) => {
    const { p, w } = F,
      o = mid(f);
    often(F, 4, 0.03, () => {
      for (const q of [1.05, 2.1, 4.19, 5.24]) w.fx.blaze.ghost(p.model, 0.3, { x: f.x, z: f.z, a: q }, 2.1);
    });
    for (let i = 0; i < 6; i++) {
      const a = p.dir + i * 1.047,
        s = Math.sin(a),
        c = Math.cos(a);
      w.fx.blaze.trace(
        { x: o.x - s * 4, y: o.y - 0.2 + i * 0.08, z: o.z - c * 4 },
        { x: o.x + s * 4, y: o.y - 0.2 + i * 0.08, z: o.z + c * 4 },
        p.hue,
        0.5,
        0.016,
      );
      w.fx.sever(o.x, o.y, o.z, a, i * 0.5, 2, 22);
    }
    w.fx.shock(o.x, o.y, o.z);
    w.fx.punch(0.9);
    audio.sfx('swingHeavy');
  },
  /** 周りの景色を消し、闇の中で見せる。v は秒数 */
  abyss: ({ F, f }, v = 3.6) => {
    const B = F.w.fx.blaze;
    B.mood(true, 0x0a1220);
    B.light(f.x, f.z, 6, 0xb8c8e0, 0.8);
    F.later(v, () => B.mood(false));
  },
  /** 音より速く動き、目に見えなくなる。空気の壁を破る輪と、舞う土だけが残る。v は消えている秒数 */
  flit: ({ F }, v = 0.1) => {
    const { p, w } = F;
    w.fx.blaze.ghost(p.model, 0.2, undefined, 1.6);
    w.fx.air.ring(p.x, 1 + p.y, p.z, p.dir, 1.5, 0.3, 1.5, true);
    w.fx.gale(p.x, 0.6, p.z, 8, 0.8);
    for (const d of [-0.5, 0, 0.5]) w.fx.dust(p.x, p.z, p.dir + Math.PI + d);
    p.model.group.visible = false;
    F.later(v, () => (p.model.group.visible = true));
    w.fx.punch(0.3);
    audio.sfx('dodge');
    if (v > 0.2) audio.cue('boom', 0.6, 1.6);
  },
  /** 交差した双剣へ、床から巻き上がる風が吸い込まれ、刃を包んで渦を巻く。v は秒数 */
  imbue: ({ F }, v = 1.2) => {
    const { p, w } = F,
      n = Math.round(v / 0.03),
      B = w.fx.blaze;
    audio.sfx('charge');
    audio.cue('el.wind', 1, 0.8);
    const air = p.y > 0.5;
    w.fx.magic.storm({ x: p.x, y: air ? p.y - 0.9 : 0, z: p.z }, 1.5, 3.4, v + 0.1, GRIT, {
      spin: 13,
      rise: 4,
      size: 0.012,
      long: 1.4,
      solid: 0.45,
    });
    if (!air) B.crack(p.x, p.z, 1.7, p.hue, 2);
    often(F, n, 0.03, (i) => {
      const k = i / n;
      for (const j of [0, 1]) {
        const a = tipOf(F, 0.15, j),
          b = tipOf(F, 1.05, j),
          e = rand(0, 1),
          g = i * 0.9 + j * 3.1,
          r = 0.1 + rand(0, 0.12);
        const q = { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), z: lerp(a.z, b.z, e) };
        // 刃に巻き付いて、切っ先へ昇る気
        for (let u = 0; u < 2; u++)
          B.puff(
            q.x + Math.cos(g + u * 3.14) * r,
            q.y,
            q.z + Math.sin(g + u * 3.14) * r,
            [-Math.sin(g + u * 3.14) * 0.9, 0.5, Math.cos(g + u * 3.14) * 0.9],
            rand(0.12, 0.2),
            0.05 + k * 0.05,
            u ? p.hue.b : p.hue.a,
            1.2 + k,
          );
        if (i % 3 === j) B.trace(a, b, p.hue, 0.16, 0.025 + k * 0.05);
        if (i % 6 === j) B.flare(b.x, b.y, b.z, 0.2 + k * 0.35, p.hue, 0.12);
      }
      if (i % 9 === 0) w.fx.gale(p.x, p.y + 0.2, p.z, 1, 1.3);
      if (i % 5 === 0) w.fx.air.ring(p.x, p.y + 1.2, p.z, 0, 1.8 - k * 0.8, 0.35, 0.8);
      B.light(p.x, p.z, 2.4, p.hue.b, 0.2 + k * 0.6);
      w.fx.addShake(0.05 + k * 0.12);
    });
    F.later(v, () => audio.sfx('perfect'));
  },
  /** 床を X に深くえぐり、割れた床が跳ね上がる */
  rend: ({ F, f, a }) => {
    const { p, w } = F,
      B = w.fx.blaze;
    for (const k of [-1, 1]) {
      const d = a + k * 0.72,
        s = Math.sin(d),
        c = Math.cos(d);
      B.gash(f.x, f.z, d, 7.5, 0.55, 3.4);
      B.gash(f.x + 0.1, f.z, d + 0.05, 5, 0.3, 3.4);
      w.fx.sever(f.x, 0.6, f.z, d, 1.57, 2.4, 20);
      // 裂け目に沿って、破片と土煙が立つ
      for (let i = -4; i <= 4; i++)
        F.later(Math.abs(i) * 0.022, () => {
          const x = f.x + s * i * 0.8,
            z = f.z + c * i * 0.8;
          w.fx.debris(x, z, 0.1, 4, RUBBLE.a);
          if (i % 2 === 0) B.smoke(x, 0.1, z, 1, DUST, 0.4, 0.7, 0.8);
          B.grit(x, 0.2, z, 5, 6);
        });
    }
    B.crack(f.x, f.z, 4.2, p.hue, 3.4);
    B.crack(f.x, f.z, 2.4, p.hue, 3.4);
    w.fx.shock(f.x, 0.3, f.z);
    w.fx.air.ring(f.x, 0.3, f.z, 0, 4, 0.5, 1.5, true);
    w.fx.addShake(0.7);
    audio.cue('crack', 1, 0.7);
    audio.cue('land', 1);
    vibrate([60, 20, 120]);
  },
  // --- 太刀 ---
  /** 床一面を走る霜と、細かい氷の結晶。v は広がる半径 */
  ice: ({ F: { w }, f }, v = 3) => {
    w.fx.ice.open(f.x, f.z, v, 1.1);
    w.fx.shroud(1.6);
    w.fx.magic.storm({ x: f.x, y: 0, z: f.z }, v * 1.05, 3, 2, SNOW, {
      spin: 2.6,
      rise: -1.2,
      size: 0.032,
      long: 1.4,
      side: 0.6,
    });
    w.fx.chill(f.x, 0.25, f.z, 26, v * 1.1, 0.75);
    w.fx.addShake(0.3);
    audio.cue('el.ice', 1);
    audio.cue('crack', 0.7, 1.3);
  },
  /** 宙で掲げた刀へ、四方から冷気が吸い込まれて凍てつく。体の周りには何も出さない */
  chillblade: ({ F }, v = 0.55) => {
    const { p, w } = F,
      n = Math.round(v / 0.016);
    audio.sfx('inhale');
    audio.cue('el.ice', 1, 0.8);
    audio.cue('el.wind', 0.7, 1.1);
    often(F, n, 0.016, (i) => {
      const h = part(F, 'handR'),
        t = tipOf(F),
        k = i / n,
        e = rand(0.12, 1),
        q = { x: lerp(h.x, t.x, e), y: lerp(h.y, t.y, e), z: lerp(h.z, t.z, e) },
        c = { x: lerp(h.x, t.x, 0.6), y: lerp(h.y, t.y, 0.6), z: lerp(h.z, t.z, 0.6) };
      w.fx.magic.gather(c.x, c.y, c.z, 3, 2.6 - k * 0.8, { a: 0x8ed0f0, b: 0xffffff }, 0.3);
      w.fx.powder(q.x, q.y, q.z, 3, 0.8 + k);
      w.fx.fire.smoke({
        x: q.x,
        y: q.y,
        z: q.z,
        v: [rand(-0.5, 0.5), -0.7, rand(-0.5, 0.5)],
        life: rand(0.35, 0.6),
        size: 0.12 + k * 0.2,
        rise: -0.4,
        tint: i % 2 ? 0xe2f4ff : 0x9fd0ec,
      });
      if (i % 3 === 0) w.fx.blaze.trace(h, t, FROST, 0.16, 0.03 + k * 0.08);
      if (i % 5 === 0) w.fx.blaze.flare(c.x, c.y, c.z, 0.5 + k * 0.9, FROST, 0.1);
      w.fx.addShake(0.03 + k * 0.12);
    });
    F.later(v, () => {
      const t = tipOf(F);
      w.fx.blaze.flare(t.x, t.y, t.z, 1.6, FROST, 0.2);
      audio.cue('crack', 0.7, 1.5);
      p.model.flash(0xe8f6ff, 0.12);
    });
  },
  /** 刃とともに落ちる冷気。床から霜の刃が突き出し、ブリザードが弾ける */
  icefall: ({ F, f }) => {
    const { w } = F,
      M = w.fx.magic;
    audio.cue('el.ice', 1, 0.8);
    audio.cue('boom', 0.9, 0.9);
    audio.cue('crack', 1, 0.8);
    w.fx.ice.open(f.x, f.z, 4.2, 1.1);
    w.fx.shroud(1.6);
    w.fx.blast(f.x, 0.7, f.z, 1.7, FROST);
    for (let i = 0; i < 12; i++) {
      const a = i * 0.524,
        r = i % 2 ? 1.5 : 0.8;
      M.spear(
        { x: f.x + Math.sin(a) * r, y: -0.1, z: f.z + Math.cos(a) * r },
        { x: Math.sin(a) * 0.75, y: 1, z: Math.cos(a) * 0.75 },
        i % 2 ? 1.5 : 2.3,
        i % 2 ? 0.17 : 0.26,
        r * 0.03,
        0,
        0.12,
      );
    }
    F.later(0.62, () => M.shatter());
    w.fx.blaze.crack(f.x, f.z, 2.8, FROST, 2);
    w.fx.shock(f.x, 1, f.z);
    w.fx.punch(0.9);
    w.fx.addShake(0.65);
  },
  shatter: ({ F: { w }, f }) => {
    w.fx.ice.shatter();
    w.fx.magic.shatter();
    w.fx.blaze.mood(false);
    w.fx.powder(f.x, 1.4, f.z, 80, 9);
    w.fx.chill(f.x, 0.8, f.z, 20, 4, 0.9);
    w.fx.debris(f.x, f.z, 2.4, 26, 0xe2f1f8);
    w.fx.addShake(0.4);
    audio.sfx('break');
    audio.cue('crack', 1, 1.2);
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
    w.fx.blaze.streak(o.x, o.y, o.z, 26, v, WHITE, 0.4, 0.0009);
    w.fx.air.ring(o.x, o.y, o.z, p.dir, 2.4, 0.4, 1.4, true);
    audio.sfx('swingHeavy');
  },
  /** 相手の後ろに、巨大な技名を立てる */
  title: ({ F, F: { w }, f, name }, v = 1.4) => {
    const c = w.cam.cam,
      // 室内では、壁に隠れない所まで手前に立てる
      d = Math.min(F.director.bound < 99 ? 6.5 : 99, Math.hypot(f.x - c.position.x, f.z - c.position.z) + 3.4),
      n = c.getWorldDirection(V),
      k = d / Math.max(0.3, Math.hypot(n.x, n.z)),
      wide = 2 * d * Math.tan((c.fov * Math.PI) / 360) * c.aspect;
    w.fx.board.show(name, { x: c.position.x + n.x * k, y: 3.5, z: c.position.z + n.z * k }, c, wide * 0.8, v);
    audio.sfx('stamp');
  },
  samurai: ({ F: { p, w } }, v = 1.6) => {
    w.fx.spirit.show('samurai', p.x, 2.95, p.z, 3.1, { ...p.hue, a: 0x4258ff }, v, 2.6);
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
  reload: ({ F }, v = 0.98) => {
    const { p, w } = F,
      k = v / 0.98;
    audio.sfx('reload');
    // 弾倉を開いて空の薬莢を6発こぼし、左手で込め直す
    F.later(0.24 * k, () =>
      often(F, 6, 0.03, () => {
        const h = part(F, 'handR');
        w.fx.shell(h.x, h.y, h.z);
      }),
    );
    for (const t of [0.42, 0.5, 0.58]) F.later(t * k, () => audio.cue('draw', 0.35, 1.8));
    F.later(0.8 * k, () => {
      const t = tipOf(F);
      w.fx.blaze.flare(t.x, t.y, t.z, 0.4, p.hue, 0.16);
      audio.cue('draw', 0.8, 1.4);
    });
  },
  /** 狙って1発。v が大きいほど重い */
  fire: ({ F, f }, v = 0) => {
    bullet(F, f, v, gun++);
    if (v < 2 || !paired(F)) return;
    // 二丁の締めは、左右の銃で続けざまに
    F.later(0.045, () => bullet(F, f, Math.max(0, v - 1), gun++));
  },
  /** 通常の弾を1発。着弾した所で雷が弾ける。v が大きいほど重い */
  slug: ({ F, f }, v = 1) => {
    const { p, w } = F;
    bullet(F, f, v, gun++, undefined, undefined, SLUG);
    F.later(0.05, () => {
      const o = mid(f),
        B = w.fx.blaze,
        M = w.fx.magic;
      M.crackle(o, 7 + v * 4, 1.1 + v * 0.45, p.hue, 0.3);
      F.later(0.07, () => M.crackle(mid(f), 4 + v * 2, 0.8 + v * 0.3, p.hue, 0.26));
      // 相手の体から床へ、電気が抜ける
      M.bolt(o, { x: o.x + rand(-0.5, 0.5), y: 0.02, z: o.z + rand(-0.5, 0.5) }, p.hue, 0.5 + v * 0.15, 0.24);
      B.flare(o.x, o.y, o.z, 1 + v * 0.45, p.hue, 0.2);
      B.sparks(o.x, o.y, o.z, 12 + v * 8, p.hue, 9);
      B.ring(o.x, o.y, o.z, p.dir, 0.7 + v * 0.3, p.hue, 0.3);
      audio.cue('el.bolt', 0.6 + v * 0.2, 1.1);
    });
  },
  /** 離れた相手の、足元の床を撃つ */
  feet: ({ F, f, a }) => {
    const i = gun++,
      k = i % 2 ? 0.15 : -0.15,
      q = { x: f.x + Math.cos(a) * k, y: 0.22, z: f.z - Math.sin(a) * k };
    // 雷をまとわせない、ただの鉛の弾
    bullet(F, f, 0, i, 0, q, SLUG);
    F.w.fx.debris(q.x, q.z, 0.15, 5, RUBBLE.a);
    F.w.fx.blaze.sparks(q.x, q.y, q.z, 8, SLUG, 5);
    F.w.fx.dust(q.x, q.z, a);
  },
  /** 銃口から放つ、雷の太い光線 */
  verdict: ({ F, f, a }) => {
    const { p, w } = F;
    ARTS.judgement({
      fx: w.fx,
      el: p.hue,
      hand: tipOf(F),
      dir: a,
      to: mid(f),
      all: [mid(f)],
      n: 1,
      fly: 0,
      later: (sec, run) => F.later(sec, run),
    });
  },
  /** 左右の銃で、回りながら全方位へ撃つ */
  storm: ({ F }, v = 1.2) => {
    const { p, w } = F;
    often(F, Math.round(v / 0.028), 0.028, (i) => {
      const aloft = w.living.some((o) => o.y > 0.6);
      for (const [k, q] of (p.weapon?.held.muzzles ?? []).entries()) {
        const t = { ...q },
          a = Math.atan2(t.x - p.x, t.z - p.z),
          y = t.y - 0.4 - ((i + k) % 4) * 0.3,
          // 打ち上げた相手がいれば、斜め上へ撃つ
          e = {
            x: t.x + Math.sin(a) * 9,
            y: aloft ? t.y + rand(2, 5) : Math.max(0.1, y - 0.6),
            z: t.z + Math.cos(a) * 9,
          };
        w.fx.blaze.trace(t, e, i % 2 ? SLUG : p.hue, 0.12, 0.03);
        if (i % 3 === k) w.fx.shell(t.x, t.y, t.z);
        w.fx.blaze.flare(t.x, t.y, t.z, 0.42, p.hue, 0.06);
        if (i % 2 === k) w.fx.magic.bolt(t, e, p.hue, 0.4, 0.16);
        if (i % 2 && !aloft) w.fx.blaze.sparks(e.x, 0.1, e.z, 2, p.hue, 4, 1);
      }
      if (i % 3 === 0) audio.sfx('shoot');
      w.fx.addShake(0.13);
    });
  },
  /** 頭に合う照準 */
  lock: ({ F: { p, w }, f }) => {
    f.model.group.updateMatrixWorld(true);
    f.model.bone.head.getWorldPosition(V);
    const o = { x: V.x, y: V.y + 0.1, z: V.z };
    w.fx.blaze.wheel(o, 0.42, p.dir, Math.PI / 2, p.hue, 0.42, 0, [2.4, 1]);
    for (const a of [0, 1.57]) w.fx.blaze.streak(o.x, o.y, o.z, 1.3, a, p.hue, 0.4, 0.008);
    audio.sfx('warn');
  },
  // --- 太刀：その場から放つ斬撃・もや・氷の世界 ---
  /** 振りかぶった刃へ、冷気が集まる。v は秒数 */
  charge: ({ F }, v = 0.8) => {
    const { p, w } = F,
      n = Math.round(v / 0.03);
    audio.sfx('charge');
    often(F, n, 0.03, (i) => {
      const k = i / n,
        q = tipOf(F, rand(0.2, 1));
      if (i % 2 === 0) w.fx.blaze.converge(q.x, q.y, q.z, 3 + Math.round(k * 5), 1.8, p.hue);
      w.fx.fire.smoke({
        ...q,
        v: [rand(-0.3, 0.3), rand(-0.9, -0.2), rand(-0.3, 0.3)],
        life: rand(0.4, 0.8),
        size: rand(0.12, 0.22) * (0.6 + k),
        rise: -0.4,
        tint: 0xb8d2e2,
      });
      w.fx.powder(q.x, q.y, q.z, 2, 1.2);
      if (i % 6 === 0) w.fx.dust(p.x, p.z, i);
      w.fx.addShake(0.03 + k * 0.1);
    });
  },
  /** もやが足元からゆっくり広がり、辺りを覆う。v は秒数 */
  haze: ({ F, f }, v = 2.3) => {
    const { p, w } = F,
      n = Math.round(v / 0.05);
    audio.cue('el.wind', 0.6, 0.6);
    w.fx.shroud(v + 1, 0.32);
    w.fx.magic.storm({ x: (p.x + f.x) / 2, y: 0, z: (p.z + f.z) / 2 }, 17, 5, v + 1.2, SNOW, {
      spin: 0.4,
      rise: -0.8,
      size: 0.03,
      long: 0.8,
      side: 0.8,
    });
    w.fx.blaze.mood(true, 0x28324a);
    F.later(v + 0.3, () => w.fx.blaze.mood(false));
    // 辺り一面（前の10倍の広さ）を、薄く広いもやで覆う
    const cx = (p.x + f.x) / 2,
      cz = (p.z + f.z) / 2;
    often(F, n, 0.05, (i) => {
      const reach = 14.5 * Math.min(1, 0.45 + i / 12);
      for (let q = 0; q < 2; q++) {
        const a = rand(0, 6.283),
          r = Math.sqrt(rand(0.01, 1)) * reach,
          x = cx + Math.cos(a) * r,
          z = cz + Math.sin(a) * r,
          c = w.cam.cam.position;
        // カメラの目の前では、画面をふさぐので出さない
        if (Math.hypot(x - c.x, z - c.z) < 3) continue;
        w.fx.fire.smoke({
          x,
          y: rand(0.2, 1.7),
          z,
          v: [Math.cos(a + 1.6) * 0.6, rand(0, 0.15), Math.sin(a + 1.6) * 0.6],
          life: rand(1.8, 3),
          size: rand(1.5, 2.8),
          rise: 0.03,
          tint: 0x8c9fb2,
        });
      }
    });
  },
  /** もやに溶けて消える。v は秒数 */
  vanish: ({ F: { p, w }, F }, v = 0.7) => {
    for (let i = 0; i < 26; i++)
      w.fx.fire.smoke({
        x: p.x + rand(-0.4, 0.4),
        y: rand(0.1, 1.9),
        z: p.z + rand(-0.4, 0.4),
        v: [rand(-0.4, 0.4), rand(0, 0.4), rand(-0.4, 0.4)],
        life: rand(0.8, 1.4),
        size: rand(0.45, 0.8),
        rise: 0.2,
        tint: 0xa4b8ca,
      });
    F.later(0.22, () => {
      p.model.group.visible = false;
      w.fx.blaze.ghost(p.model, 0.6);
    });
    F.later(v, () => (p.model.group.visible = true));
    audio.sfx('dodge');
  },
  appear: ({ F: { p, w } }) => {
    p.model.group.visible = true;
    for (let i = 0; i < 12; i++) {
      const a = i * 0.52;
      w.fx.fire.smoke({
        x: p.x,
        y: rand(0.2, 1.4),
        z: p.z,
        v: [Math.cos(a) * 3, 0.2, Math.sin(a) * 3],
        life: rand(0.5, 0.9),
        size: rand(0.4, 0.7),
        rise: 0.2,
        tint: 0x9cb0c4,
      });
    }
    audio.hush(0.12);
  },
  /** 振った弧が、そのまま三日月になって相手を断つ */
  crescent: ({ F, f }) => {
    const { p, w } = F,
      o = mid(f),
      q = { x: p.x, y: p.y + 1.35, z: p.z },
      d = { x: o.x - q.x, y: o.y - q.y - 0.5, z: o.z - q.z },
      E = p.element,
      // 刃は、真上から真下へ抜ける
      tilt = -Math.PI / 2;
    w.fx.magic.slash(q, d, tilt, 3.4, 5, 0.62, E);
    F.later(0.05, () => w.fx.magic.slash(q, d, tilt, 2.4, 9, 0.5, p.hue, 0.6));
    w.fx.flash = Math.max(w.fx.flash, 0.3);
    w.fx.blast(o.x, o.y, o.z, 0.9, E);
    w.fx.punch(0.9);
    w.fx.shock(o.x, o.y, o.z);
    audio.sfx('swingHeavy');
    audio.cue('draw', 1, 0.8);
  },
  cup: ({ F }, v = 1) => {
    const n = 12;
    often(F, n, 0.02, (i) => (F.p.model.cup = (i + 1) / n));
    F.later(v, () => (F.p.model.cup = 0));
  },
  crush: ({ F, F: { p, w }, f, a }, v = 1) => {
    const B = w.fx.blaze,
      o = mid(f),
      s = Math.sin(a),
      c = Math.cos(a);
    w.fx.flash = Math.max(w.fx.flash, 0.6);
    if (v >= 1) w.fx.invert(0.07);
    w.fx.punch(1);
    w.fx.addShake(0.75);
    w.fx.shock(o.x, o.y, o.z);
    w.fx.blast(o.x, o.y, o.z, 1.8 * v, p.element);
    B.flare(o.x, o.y, o.z, 3 * v, p.hue, 0.26);
    B.sparks(o.x, o.y, o.z, 60, p.hue, 17);
    B.crack(f.x, f.z, 4, p.hue, 3);
    B.pit(f.x, f.z, 1.9, 3.4);
    B.grit(f.x, 0.3, f.z, 30, 12);
    B.smoke(f.x, 0.25, f.z, 18, DUST, 2.2, 1.7, 0.9);
    w.fx.debris(f.x, f.z, 0.5, 34, RUBBLE.a);
    // 蹴りの向きへ、空気の輪が何枚も抜ける
    for (let i = 0; i < 6; i++)
      F.later(i * 0.03, () => {
        const x = o.x + s * i * 0.75,
          z = o.z + c * i * 0.75;
        B.ring(x, o.y, z, a, 0.8 + i * 0.42, p.hue, 0.34);
        w.fx.air.ring(x, o.y, z, a, 1.4 + i * 0.5, 0.4, 1.6);
        w.fx.dust(x, z, a);
        if (i) B.crack(f.x + s * i * 0.75, f.z + c * i * 0.75, 1.3, p.hue, 2.4);
      });
    audio.cue('boom', 1, 0.75);
    audio.sfx('break');
    vibrate([70, 20, 140]);
  },
  righten: ({ F: { p, w } }) => {
    p.weapon?.held.reverse(false);
    audio.cue('draw', 0.8, 1.3);
    w.fx.ring(p.x, p.z, 1.2, p.hue.b, 0.2);
  },
  zephyr: ({ F }, v = 0.16) => {
    const { p, w } = F,
      B = w.fx.blaze;
    let was = { x: p.x, y: 0, z: p.z };
    audio.cue('el.wind', 0.9, 1.6);
    often(F, Math.max(5, Math.round(v / 0.017)), 0.017, (i) => {
      const q = { x: p.x, y: 0, z: p.z };
      for (const y of [0.25, 0.7, 1.1, 1.5]) {
        const k = rand(-0.12, 0.12);
        B.trace(
          { x: was.x + k, y, z: was.z + k },
          { x: q.x + k, y: y + rand(-0.05, 0.05), z: q.z + k },
          STREAM,
          0.36,
          0.022,
        );
      }
      w.fx.gale(q.x, 0.6, q.z, 7, 0.9);
      w.fx.dust(q.x, q.z, p.dir + Math.PI);
      if (i % 2 === 0) w.fx.air.ring(q.x, 0.9, q.z, p.dir, 1.3, 0.34, 1.6);
      was = q;
    });
  },
  scope: ({ F, f, a }) => {
    ARTS.scope({
      fx: F.w.fx,
      el: F.p.hue,
      hand: tipOf(F),
      dir: a,
      to: mid(f),
      all: [mid(f)],
      n: 0,
      fly: 0,
      later: (sec, run) => F.later(sec, run),
    });
    audio.cue('draw', 0.9, 1.5);
  },
  ruin: ({ F, f, a }, v = 1.4) => {
    const { p, w } = F,
      B = w.fx.blaze,
      M = w.fx.magic,
      g = tipOf(F),
      from = { ...g },
      s = Math.sin(a),
      c = Math.cos(a),
      far = Math.hypot(f.x - g.x, f.z - g.z),
      // 光線の上の、銃口から d 進んだ所。x は横、y は縦のずれ
      on = (d: number, x = 0, y = 0): P3 => ({
        x: from.x + s * d + c * x,
        y: Math.max(0.05, from.y + (1.1 - from.y) * Math.min(1, d / far) + y),
        z: from.z + c * d - s * x,
      });
    // 芯の光は細く。主役は、その周りを暴れる雷
    B.beam(from.x, from.y, from.z, a, far + 9, 0.34, p.hue, v, 2.4);
    B.beam(from.x, from.y, from.z, a, far + 9, 0.14, WHITE, v, 2.4);
    B.flare(from.x, from.y, from.z, 1.6, p.hue, 0.3);
    B.mood(true, 0x2a3a9a);
    F.later(v + 0.3, () => B.mood(false));
    w.fx.release(from.x, from.y, from.z, 1, 1);
    w.fx.shock(from.x, from.y, from.z);
    w.fx.flash = Math.max(w.fx.flash, 0.8);
    w.fx.invert(0.06);
    B.crack(p.x, p.z, 2.6, BOLT, 3);
    audio.sfx('special');
    audio.cue('boom', 1, 0.5);
    audio.cue('el.bolt', 1, 0.6);
    audio.cue('stapler.cannon', 1, 0.7);
    // 床が、手前から奥へ順にえぐれていく
    const N = 10;
    for (let i = 0; i < N; i++)
      F.later(0.02 + i * 0.06, () => {
        const q = on(0.9 + i * 0.98),
          k = 0.95 + i * 0.07;
        B.pit(q.x, q.z, k, 5);
        B.crack(q.x + c * rand(-0.4, 0.4), q.z - s * rand(-0.4, 0.4), 1.7 * k, BOLT, 3.6);
        B.grit(q.x, 0.2, q.z, 12, 9);
        B.smoke(q.x, 0.2, q.z, 5, DUST, 1.1, 1, 1.1);
        w.fx.debris(q.x, q.z, 0.2, 9, RUBBLE.a);
        // えぐれた縁の両側へ、土が跳ね上がる
        for (const u of [-1, 1]) w.fx.dust(q.x + c * u * 0.5, q.z - s * u * 0.5, a + u * 1.3);
        w.fx.addShake(0.35);
      });
    const n = Math.round(v / 0.04);
    often(F, n, 0.04, (i) => {
      // 束になって走る、太い雷。毎回、違う曲がり方をする
      for (let j = 0; j < 3; j++) {
        const q = i * 0.9 + j * 2.094,
          r = 0.55 + (j % 2) * 0.3;
        let was = on(0.1);
        for (let d = 1; d <= 3; d++) {
          const z = (far + 4) * (d / 3),
            e = on(z, Math.cos(q + d * 1.4) * r * d * 0.55, Math.sin(q + d * 1.4) * r * d * 0.5);
          M.bolt(was, e, d % 2 ? BOLT : p.hue, 1.5, 0.16);
          was = e;
        }
      }
      // 束から床へ落ち、えぐれた溝を走る
      const e = on(rand(0.8, far + 3), rand(-0.3, 0.3));
      M.bolt(e, { x: e.x + c * rand(-1.6, 1.6), y: 0.03, z: e.z - s * rand(-1.6, 1.6) }, BOLT, 0.95, 0.2);
      M.crackle(on(rand(1, far)), 3, 1.7, BOLT, 0.18);
      // 空からも、続けざまに落ちる
      if (i % 3 === 0) {
        const u = i % 2 ? 1 : -1,
          q = on(rand(1.5, far + 3), u * rand(0.8, 2.6));
        B.bolt(q.x, q.z, 26, BOLT, 5.5, 0.26);
        B.light(q.x, q.z, 5, 0x9ad0ff, 0.3);
        w.fx.debris(q.x, q.z, 0.2, 5, RUBBLE.a);
        audio.cue('el.bolt', 0.6, rand(0.8, 1.2));
      }
      // 相手の体を、雷が抜ける
      const o = mid(f);
      M.crackle(o, 4, 1.5, BOLT, 0.16);
      if (i % 2 === 0) B.sparks(o.x, o.y, o.z, 14, BOLT, 13);
      w.fx.addShake(0.42);
    });
    vibrate([60, 20, 60, 20, 260]);
  },
  melt: ({ F }, v = 2) => {
    const n = Math.round(v / 0.03);
    often(F, n, v / n, (i) => F.p.fade((i + 1) / n));
  },
  emerge: ({ F }, v = 0.3) => {
    const n = Math.round(v / 0.02);
    often(F, n, v / n, (i) => F.p.fade(1 - (i + 1) / n));
  },
  /** 床から氷が走り、ドームが頭上で閉じ、相手も氷に閉じこめる。v は砕けるまでの秒数 */
  freeze: ({ F, f }, v = 2.1) => {
    const { p, w } = F,
      M = w.fx.magic,
      x = (p.x + f.x) / 2,
      z = (p.z + f.z) / 2;
    // 足元から、ゆっくりと世界が氷に閉ざされていく
    M.dome(0, x, z, 18.6, 11, v, v * 0.62);
    w.fx.ice.open(x, z, 13.8, v, false, v * 0.55);
    w.fx.shroud(v);
    w.fx.blaze.mood(true, 0x3a86c8);
    p.vivid = true;
    audio.cue('el.ice', 1, 0.9);
    F.later(0.62, () => {
      M.dome(1, f.x, f.z, 0.62 + f.radius * 0.5, f.model.height * 1.12, v - 0.62);
      audio.cue('el.ice', 1, 1.2);
      audio.cue('crack', 0.8, 1.2);
      w.fx.addShake(0.3);
    });
    // ドームの中を、ブリザードが巻き続ける
    M.storm({ x, y: 0, z }, 9, 5.6, v + 0.7, SNOW, { spin: 1.4, rise: -1, size: 0.05, long: 1.9, side: 0.5 });
    often(F, Math.round(v / 0.05), 0.05, (i) => {
      const a = i * 2.4,
        r = 1 + (i % 9) * 1.3;
      w.fx.fire.smoke({
        x: x + Math.cos(a) * r,
        y: rand(0.15, i % 3 ? 0.5 : 2),
        z: z + Math.sin(a) * r,
        v: [-Math.sin(a) * 2.4, 0, Math.cos(a) * 2.4],
        life: rand(1, 1.7),
        size: rand(0.5, 1),
        rise: -0.05,
        tint: 0xa8c4d6,
      });
      if (i % 8 === 0) audio.cue('el.wind', 0.4, 0.8);
    });
  },
  /** 頭上と四方から、巨大な氷の刃が相手を切り刻む */
  icecut: ({ F, f, a }) => {
    const { w } = F,
      M = w.fx.magic,
      o = mid(f);
    audio.cue('el.ice', 1, 0.7);
    audio.sfx('swingHeavy');
    // 太刀と重なる、特大の1本
    M.spear(
      { x: o.x - Math.sin(a) * 0.5, y: 10.5, z: o.z - Math.cos(a) * 0.5 },
      { x: 0, y: -1, z: 0 },
      4.6,
      0.62,
      0,
      5.9,
      0.18,
    );
    for (let i = 0; i < 9; i++) {
      const q = a + 0.5 + i * 0.7,
        e = 0.25 + (i % 3) * 0.32,
        r = 5.4,
        d = { x: -Math.sin(q) * Math.cos(e), y: -Math.sin(e), z: -Math.cos(q) * Math.cos(e) };
      M.spear({ x: o.x - d.x * r, y: o.y - d.y * r, z: o.z - d.z * r }, d, 2.5, 0.3, 0.05 + i * 0.014, r - 1.5, 0.15);
      F.later(0.18 + i * 0.012, () => {
        w.fx.blaze.streak(o.x, o.y, o.z, 7, i * 0.7, FROST, 0.24, 0.012);
        if (i % 3 === 0) audio.sfx('swing');
      });
    }
    F.later(0.18, () => {
      w.fx.blaze.sparks(o.x, o.y, o.z, 46, FROST, 13);
      w.fx.blaze.crack(f.x, f.z, 2.8, FROST, 2);
      w.fx.chill(o.x, 0.6, o.z, 26, 5, 0.9);
      w.fx.powder(o.x, o.y, o.z, 70, 11);
      w.fx.debris(f.x, f.z, 1.6, 20, 0xe2f1f8);
      w.fx.shock(o.x, o.y, o.z);
      w.fx.punch(0.9);
      w.fx.addShake(0.65);
      audio.cue('crack', 1, 1);
    });
  },
  // --- 魔導書 ---
  /** 手元で火球が育ち、相手へ飛んで、燃え上がる。v は当たるまでの秒数 */
  redball: ({ F, f }, v = 0.92) => {
    const { w } = F,
      n = Math.round(v / 0.016),
      // 育つ間は変えず、放ってからを速くする
      grow = 0.48 / v;
    audio.sfx('charge');
    audio.cue('el.fire', 0.9, 0.8);
    let from: P3 | null = null;
    often(F, n + 1, 0.016, (i) => {
      const k = i / n,
        h = part(F, 'handL'),
        o = mid(f),
        go = clamp((k - grow) / (1 - grow), 0, 1),
        r = 0.1 + 0.36 * Math.min(1, k / grow) + go * 0.16;
      h.x += Math.sin(F.p.dir) * (0.25 + r);
      h.z += Math.cos(F.p.dir) * (0.25 + r);
      if (go > 0 && !from) {
        from = h;
        audio.sfx('swingHeavy');
        w.fx.release(h.x, h.y, h.z, 0.6, 0.6);
      }
      const e = go * go * (1.4 - 0.4 * go),
        c = from ?? h,
        x = lerp(c.x, o.x, e),
        y = lerp(c.y, o.y, e) + Math.sin(e * Math.PI) * 0.3,
        z = lerp(c.z, o.z, e);
      w.fx.magic.orb(0, 2, x, y, z, r, 0xff6a18);
      for (let q = 0; q < (go ? 5 : 2); q++)
        w.fx.fire.lick({
          x: x + rand(-r, r) * 0.8,
          y: y + rand(-r, r) * 0.8,
          z: z + rand(-r, r) * 0.8,
          v: [rand(-0.6, 0.6), rand(0.6, 1.8), rand(-0.6, 0.6)],
          life: rand(0.25, 0.5),
          size: r * rand(0.5, 0.95),
          rise: 3,
        });
      w.fx.fire.spark({ x, y, z, v: [rand(-2, 2), rand(0.5, 3), rand(-2, 2)], life: rand(0.4, 0.9), size: 0.02 });
      w.fx.fire.warm(x, y, z, 0.6 + k * 0.5);
      w.fx.blaze.light(x, z, 2.6, 0xff7a24, 0.9);
    });
  },
  /** ブラックホール。宙に開いた球へ、床も光も人も、渦を巻いて落ちていく。v は秒数 */
  blackhole: ({ F, f }, v = 2.6) => {
    const { p, w } = F,
      B = w.fx.blaze,
      n = Math.round(v / 0.016),
      at = { x: f.x, y: HOLE.y, z: f.z };
    F.director.mark = { ...at, r: HOLE.r * 1.3 };
    B.mood(true, 0x08060c);
    F.later(v + 0.35, () => B.mood(false));
    audio.sfx('inhale');
    audio.cue('boom', 0.8, 0.4);
    audio.cue('el.wind', 1, 0.5);
    w.fx.debris(f.x, f.z, 0.3, 20, 0x8a8378);
    B.crack(f.x, f.z, 3.4, RUBBLE, v + 1.4);
    often(F, n, 0.016, (i) => {
      const k = i / n,
        // 開き、育ち、最後に一瞬でつぶれる
        r = HOLE.r * (1 - (1 - Math.min(1, k * 1.7)) ** 3) * (k > 0.94 ? (1 - k) / 0.06 : 1);
      w.fx.magic.orb(1, 3, at.x, at.y, at.z, r, 0xffb070);
      w.fx.air.lens(at.x, at.y, at.z, r * 3.4, 0.35 + k * 0.9);
      // 床の欠片と土ぼこりが、筋になって吸い上げられる
      for (let q = 0; q < 9; q++) {
        const a = rand(0, 6.283),
          d = rand(2.4, 8),
          big = q % 4 === 0,
          y = q < 6 ? 0.08 : rand(0.4, 7),
          x = Math.sin(a) * d,
          z = Math.cos(a) * d,
          t = rand(0.45, 0.8),
          g = 1.05 / t;
        B.puff(
          at.x + x,
          y,
          at.z + z,
          [-x * g + z * 1.3, (at.y - y) * g, -z * g - x * 1.3],
          t,
          big ? rand(0.12, 0.36) : rand(0.02, 0.06),
          [0x8a8378, 0xb9ab95, 0x6a6258, 0xe8e2d6, 0x9a9084][q % 5],
          0.8,
          big ? 2 : 0,
          0.6,
          0,
          0.12,
        );
      }
      if (i % 2 === 0) {
        const a = rand(0, 6.283),
          d = rand(3, 7);
        w.fx.fire.smoke({
          x: at.x + Math.sin(a) * d,
          y: rand(0.1, 2.5),
          z: at.z + Math.cos(a) * d,
          v: [-Math.sin(a) * d * 3.4 + Math.cos(a) * 5, 6.5, -Math.cos(a) * d * 3.4 - Math.sin(a) * 5],
          life: 0.8,
          size: rand(0.5, 1.1),
          rise: 0,
          tint: GRIT.b,
        });
      }
      // 吸い込まれる光は、縁で引き伸ばされて消える
      if (i % 3 === 0) w.fx.magic.gather(at.x, at.y, at.z, 2, 6, { a: 0xffb070, b: 0xffffff }, 0.7);
      if (i % 9 === 0) {
        w.fx.air.ring(f.x, 0.14, f.z, 0, 4.6 - k * 2, 0.35, 0.9, true);
        w.fx.scraps(f.x + rand(-3, 3), 0.3, f.z + rand(-3, 3), 3, 5);
      }
      // 画面ごと、穴へ引かれる
      if (i % 5 === 0) w.fx.punch(0.12 + k * 0.45);
      if (i % 40 === 20) audio.cue('el.wind', 0.8, 0.4 + k * 0.5);
      B.light(p.x, p.z, 4, 0x201820, 0.3);
      w.fx.addShake(0.08 + k * 0.34);
    });
    F.later(v * 0.94, () => audio.hush(0.14));
    // つぶれた反動で、飲み込んだものを全て吐き出す
    F.later(v + 0.06, () => {
      w.fx.flash = Math.max(w.fx.flash, 0.6);
      w.fx.invert(0.06);
      w.fx.air.shock(at.x, at.y, at.z, 11, 0.7, 2.2);
      w.fx.air.shock(at.x, at.y, at.z, 6, 0.5, 1.6);
      w.fx.shock(at.x, at.y, at.z);
      B.grit(at.x, at.y, at.z, 90, 22);
      B.flare(at.x, at.y, at.z, 3.2, { kind: 'light', a: 0xffc890, b: 0xffffff }, 0.24);
      w.fx.debris(f.x, f.z, 3.4, 60, 0x8a8378);
      w.fx.ring(f.x, f.z, 7);
      w.fx.punch(1);
      w.fx.addShake(0.7);
      audio.cue('boom', 1, 0.5);
      audio.sfx('break');
      vibrate([80, 20, 220]);
    });
  },
  /** 龍の頭の後ろに乗り、龍の見ている景色を写す。v 秒後に降りる */
  ride: ({ F, f }, v = 1.2) => {
    const D = F.director;
    D.ride = (eye, at) => {
      F.w.fx.mount(eye);
      const o = mid(f);
      at.set(o.x, o.y * 0.6, o.z);
    };
    F.later(v, () => (D.ride = null));
  },
  /** 太刀を、左の腰の鞘に納める */
  sheathe: ({ F: { p } }) => {
    p.weapon?.held.sheathe();
    audio.sfx('guard');
    audio.cue('draw', 0.5, 0.8);
  },
  /** 一瞬で抜く。鞘走りの火花が散る */
  unsheathe: ({ F, F: { p, w } }) => {
    p.weapon?.held.unsheathe();
    const h = part(F, 'handR');
    w.fx.blaze.sparks(h.x, h.y, h.z, 14, SPARKS, 9);
    audio.cue('draw', 1, 1.5);
  },
  /** 音より速い踏み込み。空気の壁を破り、通った床が左右へめくれる */
  /** 打ち上がる相手を、冷気の筋が追って昇る */
  soar: ({ F, f }) => {
    const { p, w } = F;
    w.fx.blaze.pillar(f.x, f.z, 0.7, 9, p.hue, 0.6);
    w.fx.chill(f.x, 0.4, f.z, 22, 4, 0.8);
    often(F, 16, 0.03, (i) => {
      const o = mid(f);
      w.fx.powder(o.x, o.y, o.z, 6, 3);
      if (i % 4 === 0) w.fx.air.ring(o.x, o.y, o.z, 0, 1.2, 0.35, 1.1, true);
    });
  },
  sonic: ({ F, a }) => {
    const { p, w } = F,
      s = Math.sin(a),
      c = Math.cos(a);
    audio.cue('boom', 1, 1.5);
    audio.sfx('dodge');
    w.fx.shock(p.x, 1, p.z);
    w.fx.punch(1);
    w.fx.addShake(0.5);
    for (let i = 0; i < 4; i++) w.fx.air.ring(p.x + s * i * 0.8, 1.05, p.z + c * i * 0.8, a, 1.1 + i * 0.25, 0.4, 1.7);
    w.fx.blaze.gash(p.x + s * 1.5, p.z + c * 1.5, a, 3.2, 0.34);
    often(F, 5, 0.012, () => w.fx.blaze.ghost(p.model, 0.3));
    const x0 = p.x,
      z0 = p.z;
    for (let i = 0; i < 12; i++) {
      const d = i * 0.26,
        q = i % 2 ? 1 : -1;
      w.fx.fire.smoke({
        x: x0 + s * d,
        y: 0.15,
        z: z0 + c * d,
        v: [c * q * rand(2, 4) - s, rand(0.6, 1.8), -s * q * rand(2, 4) - c],
        life: rand(0.5, 0.9),
        size: rand(0.2, 0.4),
        rise: 0.4,
        tint: GRIT.b,
      });
      w.fx.blaze.grit(x0 + s * d, 0.15, z0 + c * d, 4, 7);
    }
  },
  /** 黒い炎の爆発。v は大きさ */
  blackburst: ({ F: { w }, f }, v = 1.2) => {
    const o = mid(f),
      B = w.fx.blaze,
      E: Element = { kind: 'light', a: 0x8a3cff, b: 0xe8d0ff };
    w.fx.blackfire(o.x, Math.max(0.5, o.y), o.z, v);
    B.flare(o.x, o.y, o.z, 2 * v, E, 0.24);
    B.sparks(o.x, o.y, o.z, Math.round(24 * v), E, 12);
    B.crack(f.x, f.z, 2.1 * v, E, 2);
    B.smoke(o.x, 0.2, o.z, Math.round(8 * v), DUST, 1.5 * v, 1.2 * v, 0.6);
    B.light(o.x, o.z, 5 * v, 0x8a4cff, 1.4);
    w.fx.debris(o.x, o.z, 0.4, Math.round(12 * v), 0x6a6478);
    w.fx.shock(o.x, o.y, o.z);
    w.fx.punch(0.8);
    w.fx.addShake(0.45 + v * 0.1);
    audio.cue('boom', 1, 0.8);
    audio.cue('el.fire', 0.9, 0.7);
    vibrate([40, 20, 90]);
  },
  /** 特大の黒い爆発。柱が立ち、輪が床を走る。v は大きさ */
  devour: ({ F, f }, v = 1.5) => {
    const { w } = F,
      B = w.fx.blaze,
      o = mid(f),
      E: Element = { kind: 'light', a: 0x8a3cff, b: 0xf0e0ff };
    // 爆発の広がりを、画面に入れておく
    F.director.mark = { x: f.x, y: 2, z: f.z, r: 3.4 };
    w.fx.blackfire(o.x, 0.8, o.z, v * 1.15);
    w.fx.flash = Math.max(w.fx.flash, 0.7);
    w.fx.invert(0.06);
    B.dome(o.x, 0.4, o.z, 3 * v, E, 0.5);
    B.crack(f.x, f.z, 3.2 * v, E, 2.6);
    w.fx.shock(o.x, 1.2, o.z);
    w.fx.punch(1);
    w.fx.addShake(0.7);
    w.fx.debris(f.x, f.z, 0.6, 40, 0x6a6478);
    audio.cue('boom', 1, 0.6);
    audio.sfx('break');
    audio.sfx('special');
    vibrate([60, 30, 200]);
    // 黒い火柱が、しばらく昇り続ける
    often(F, 26, 0.03, (i) => {
      for (let q = 0; q < 6; q++) {
        const a = rand(0, 6.283),
          r = rand(0, 0.75) * v;
        w.fx.fire.lick({
          x: o.x + Math.cos(a) * r,
          y: rand(0.1, 1),
          z: o.z + Math.sin(a) * r,
          v: [Math.cos(a) * 0.8, rand(7, 14) * Math.min(1.4, v), Math.sin(a) * 0.8],
          life: rand(0.5, 0.95),
          size: rand(0.5, 0.95) * Math.min(1.7, v),
          rise: 4,
          tint: BLACK,
        });
      }
      // 床を走る黒い炎の波
      if (i < 14)
        for (let q = 0; q < 6; q++) {
          const a = q * 1.047 + i * 0.4,
            r = 0.6 + i * 0.36 * v;
          w.fx.fire.lick({
            x: o.x + Math.cos(a) * r,
            y: 0.15,
            z: o.z + Math.sin(a) * r,
            v: [Math.cos(a) * 3, rand(1, 2.4), Math.sin(a) * 3],
            life: rand(0.4, 0.7),
            size: rand(0.4, 0.7),
            tint: BLACK,
          });
        }
      w.fx.addShake(0.3);
    });
  },
  /** 30m の空に雷雲がうずまき、奥で光る。v は秒数 */
  cloud: ({ F, f }, v = 2.2) => {
    const { w } = F,
      B = w.fx.blaze;
    audio.cue('el.wind', 0.8, 0.5);
    B.mood(true, 0x141c30);
    F.director.mark = { x: f.x, y: CLOUD - 1, z: f.z, r: 6 };
    F.later(v + 0.3, () => B.mood(false));
    for (let i = 0; i < 90; i++) {
      const a = i * 2.4,
        r = 1 + Math.sqrt(i) * 1.7;
      w.fx.fire.smoke({
        x: f.x + Math.cos(a) * r,
        y: CLOUD + rand(-1.5, 2.5) - r * 0.12,
        z: f.z + Math.sin(a) * r,
        v: [-Math.sin(a) * 5, 0, Math.cos(a) * 5],
        life: v * rand(1, 1.5),
        size: rand(2.6, 4.6),
        rise: 0,
        tint: i % 3 ? 0x262c40 : 0x5c6888,
      });
    }
    often(F, 9, 0.17, (i) => {
      const a = i * 2.1;
      // 雲の中で、光だけが先に走る
      B.flare(f.x + Math.cos(a) * 5, CLOUD - 1, f.z + Math.sin(a) * 5, 6 + i, BOLT, 0.16);
      B.streak(f.x + Math.cos(a) * 3, CLOUD - 1.4, f.z + Math.sin(a) * 3, 12, a, BOLT, 0.16, 0.012);
      if (i % 2) audio.cue('el.bolt', 0.35 + i * 0.08, 0.7);
      w.fx.addShake(0.1 + i * 0.03);
    });
    // 落ちる先が、床で光り始める
    often(F, 40, 0.03, (i) => {
      const a = i * 2.4;
      w.fx.magic.gather(f.x, 0.3, f.z, 2, 2.6, BOLT, 0.4);
      if (i % 5 === 0)
        B.trace(
          { x: f.x + Math.cos(a) * 1.4, y: 0.06, z: f.z + Math.sin(a) * 1.4 },
          { x: f.x, y: rand(0.2, 1), z: f.z },
          BOLT,
          0.12,
          0.02,
        );
    });
  },
  /** 雲から床まで貫く、特大の雷 */
  judge: ({ F, f }) => thunder(F, f, 1),
  /** 床から氷の刃が順に突き出し、相手を貫く */
  spears: ({ F, f, a }) => {
    const { w } = F,
      M = w.fx.magic;
    audio.cue('el.ice', 1, 1);
    // 術者の側から走ってきて、足元で特大の1本になる
    for (let i = 0; i < 7; i++) {
      const d = 3.6 - i * 0.55,
        s = i % 2 ? 0.34 : -0.34;
      M.spear(
        { x: f.x - Math.sin(a) * d + Math.cos(a) * s, y: -0.1, z: f.z - Math.cos(a) * d - Math.sin(a) * s },
        { x: Math.sin(a) * 0.55 + Math.cos(a) * s * 0.7, y: 1, z: Math.cos(a) * 0.55 - Math.sin(a) * s * 0.7 },
        0.9 + i * 0.16,
        0.16 + i * 0.015,
        i * 0.014,
      );
    }
    M.spear(
      { x: f.x - Math.sin(a) * 0.35, y: -0.1, z: f.z - Math.cos(a) * 0.35 },
      { x: Math.sin(a) * 0.12, y: 1, z: Math.cos(a) * 0.12 },
      4.6,
      0.42,
      0.1,
      0,
      0.12,
    );
    for (let i = 0; i < 9; i++) {
      const q = a + i * 0.698,
        r = rand(0.75, 1.3);
      M.spear(
        { x: f.x + Math.sin(q) * r, y: -0.1, z: f.z + Math.cos(q) * r },
        { x: -Math.sin(q) * 0.42, y: 1, z: -Math.cos(q) * 0.42 },
        rand(2.2, 3.3),
        rand(0.2, 0.28),
        0.1 + (i % 3) * 0.03,
      );
    }
    F.later(0.1, () => {
      w.fx.blaze.crack(f.x, f.z, 2.6, FROST, 2.4);
      w.fx.debris(f.x, f.z, 0.6, 22, 0xe2f1f8);
      w.fx.chill(f.x, 0.4, f.z, 20, 3.4, 0.8);
      w.fx.powder(f.x, 1.2, f.z, 50, 8);
      w.fx.addShake(0.6);
      w.fx.punch(0.7);
      audio.cue('crack', 1, 0.9);
    });
  },
  /** 無数の光の矢が現れ、相手を包む。v は放つまでの秒数 */
  siege: ({ F, f }, v = 1.5) => {
    const { w } = F,
      o = mid(f);
    w.fx.magic.siege({ x: o.x, y: 1, z: o.z }, 5, v, 0xffc860);
    audio.sfx('charge');
    often(F, 9, v / 11, (i) => {
      audio.cue('draw', 0.3 + i * 0.05, 1.2 + i * 0.05);
      w.fx.blaze.light(o.x, o.z, 5, 0xffd890, 0.3 + i * 0.09);
    });
  },
  /** 一斉射撃。矢が次々と刺さる光。v は秒数 */
  volley: ({ F, f }, v = 0.5) => {
    const { w } = F,
      E: Element = { kind: 'light', a: 0xffc860, b: 0xffffff };
    audio.sfx('swingHeavy');
    audio.sfx('special');
    w.fx.punch(0.6);
    often(F, Math.round(v / 0.03), 0.03, (i) => {
      const o = mid(f),
        x = o.x + rand(-0.4, 0.4),
        y = o.y + rand(-0.6, 0.6),
        z = o.z + rand(-0.4, 0.4);
      w.fx.blaze.flare(x, y, z, rand(0.5, 1), E, 0.1);
      w.fx.blaze.sparks(x, y, z, 5, E, 9);
      w.fx.addShake(0.26);
      if (i % 2) audio.sfx('hit');
    });
  },
  /** 光の爆発。白く弾けてから、火の玉になる。v は大きさ */
  nova: ({ F: { p, w }, f }, v = 1.5) => {
    const o = mid(f),
      B = w.fx.blaze,
      E: Element = { kind: 'light', a: p.hue.a, b: 0xffffff };
    w.fx.flash = Math.max(w.fx.flash, 0.7);
    B.flare(o.x, o.y, o.z, 3.2 * v, E, 0.3);
    B.dome(o.x, 0.4, o.z, 2.8 * v, E, 0.5);
    B.pillar(o.x, o.z, 1.1 * v, 10, E, 0.6);
    B.sparks(o.x, o.y, o.z, Math.round(44 * v), E, 16);
    B.crack(f.x, f.z, 2.6 * v, E, 2.2);
    B.light(o.x, o.z, 7 * v, 0xffe0a0, 1.8);
    w.fx.fireball(o.x, 0.8, o.z, 1.1 * v);
    B.smoke(o.x, 0.25, o.z, Math.round(12 * v), DUST, 1.8 * v, 1.4 * v, 0.7);
    w.fx.debris(o.x, o.z, 0.5, Math.round(18 * v), 0x8a93a8);
    w.fx.shock(o.x, o.y, o.z);
    w.fx.punch(1);
    w.fx.addShake(0.7);
    audio.cue('boom', 1, 0.85);
    audio.sfx('break');
    vibrate([50, 20, 140]);
  },
  /** 全員を呑む、黒雲の竜巻。風の刃が、四方から走り続ける。v は秒数 */
  tempest: ({ F, f }, v = 2.5) => {
    const { p, w } = F,
      B = w.fx.blaze,
      M = w.fx.magic,
      E = p.element;
    audio.cue('el.wind', 1, 0.6);
    audio.sfx('inhale');
    B.mood(true, 0x16171a);
    F.later(v + 0.4, () => B.mood(false));
    M.storm({ x: f.x, y: 0, z: f.z }, 4.4, 9, v + 0.3, GRIT, {
      spin: 10,
      rise: 5,
      size: 0.016,
      long: 1.6,
      solid: 0.7,
    });
    // 底が広く、上ほど細い、円錐の渦
    B.twister(f.x, f.z, 2.1, 11, E, v, true);
    F.later(0.12, () => B.twister(f.x, f.z, 3.1, 9, E, v - 0.2, true));
    often(F, Math.round(v / 0.05), 0.05, (i) => {
      const k = Math.min(1, i / 12),
        a = i * 2.4;
      if (i % 4 === 0) w.fx.gale(f.x, 0.3, f.z, 3, 1.6 + k);
      // 上ほど内側を回る
      const y = 0.3 + (i % 9) * 0.8,
        r = 4 - y * 0.42;
      B.grit(f.x + Math.sin(a) * r, y, f.z + Math.cos(a) * r, 3, 6);
      for (const q of [0, 2.1, 4.2]) w.fx.dust(f.x + Math.sin(a + q) * 4.2, f.z + Math.cos(a + q) * 4.2, a + q + 1.9);
      // 周りの空気と土が、足元から渦へ引き込まれる
      inhale(F, f, 4, 4.5, 9);
      if (i % 12 === 0) audio.cue('el.wind', 0.7, 0.7 + (i % 5) * 0.08);
      if (i % 5 === 0) w.fx.debris(f.x + rand(-2, 2), f.z + rand(-2, 2), 0.6, 2, 0x8a93a8);
      w.fx.addShake(0.1 + k * 0.2);
    });
  },
  /** 次元の穴を開き、v 秒後から光線を撃ち込む */
  rift: ({ F, f }, v = 0.9) => {
    const { w } = F,
      end = 2.3,
      E: Element = { kind: 'light', a: 0xb04cff, b: 0xffffff };
    w.fx.magic.rift({ x: f.x, y: 1.25, z: f.z }, v, end, 0xb04cff);
    w.fx.blaze.mood(true, 0x1a0a30);
    F.later(end + 0.4, () => w.fx.blaze.mood(false));
    audio.sfx('inhale');
    often(F, 6, v / 7, (i) => audio.cue('el.wind', 0.4 + i * 0.06, 0.7 + i * 0.08));
    F.later(v, () =>
      often(F, Math.round((end - v) / 0.04), 0.04, (i) => {
        const o = mid(f),
          x = o.x + rand(-0.35, 0.35),
          y = o.y + rand(-0.6, 0.6),
          z = o.z + rand(-0.35, 0.35);
        w.fx.blaze.flare(x, y, z, rand(0.4, 0.8), E, 0.09);
        w.fx.blaze.sparks(x, y, z, 4, E, 10);
        w.fx.addShake(0.22);
        if (i % 3 === 0) audio.sfx('shoot');
        if (i % 4 === 0) w.fx.dust(f.x + rand(-1, 1), f.z + rand(-1, 1), rand(0, 6));
      }),
    );
  },
  /** 両手の間へ、霊力の玉が集まり続ける。v は秒数 */
  soul: ({ F }, v = 1.2) => {
    const { p, w } = F,
      n = Math.round(v / 0.016),
      dark = p.special?.arte,
      E = dark ? { a: 0x8a4cff, b: 0xd8b0ff } : { a: 0xff6a20, b: 0xffe0a0 };
    audio.sfx('charge');
    often(F, n, 0.016, (i) => {
      const l = part(F, 'handL'),
        r = part(F, 'handR'),
        q = dark ? r : { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2, z: (l.z + r.z) / 2 };
      w.fx.magic.gather(q.x, q.y, q.z, 1 + +(i > n / 2), 2.8, E, 0.7);
      w.fx.blaze.light(p.x, p.z, 2.4, E.a, 0.3 + (i / n) * 0.7);
    });
  },
  /** 頭上に、小さな太陽を育てる。v は秒数 */
  sun: ({ F }, v = 1.7) => {
    const { p, w } = F,
      n = Math.round(v / 0.016);
    audio.sfx('inhale');
    audio.cue('el.fire', 1, 0.6);
    w.fx.blaze.mood(true, 0x401004);
    often(F, n, 0.016, (i) => {
      const k = i / n,
        r = SUN.r * (1 - (1 - k) ** 2.2),
        y = SUN.y - (1 - k) * 6;
      w.fx.magic.orb(2, 2, p.x, y, p.z, 0.15 + r, 0xff7a20);
      F.director.mark = { x: p.x, y, z: p.z, r: r + 0.6 };
      const a = rand(0, 6.283),
        e = rand(-0.9, 1.2);
      w.fx.fire.lick({
        x: p.x + Math.cos(a) * Math.cos(e) * r,
        y: y + Math.sin(e) * r,
        z: p.z + Math.sin(a) * Math.cos(e) * r,
        v: [Math.cos(a) * 4, rand(1, 6), Math.sin(a) * 4],
        life: rand(0.5, 1),
        size: rand(0.9, 1.8) * (0.5 + k),
        rise: 3,
      });
      w.fx.fire.warm(p.x, 0.6, p.z, 0.5 + k * 0.7);
      w.fx.blaze.light(p.x, p.z, 5, 0xff8a30, k * 1.4);
      if (i % 5 === 0) w.fx.dust(p.x, p.z, i * 0.7);
      w.fx.addShake(0.05 + k * 0.22);
    });
  },
  /** 太陽が、弧を描いて相手へ落ちる。v は秒数 */
  sunfall: ({ F, f }, v = 0.4) => {
    const { p, w } = F,
      n = Math.round(v / 0.016),
      x0 = p.x,
      z0 = p.z;
    audio.sfx('swingHeavy');
    audio.cue('el.fire', 1, 0.8);
    audio.cue('boom', 0.6, 1.6);
    often(F, n + 1, 0.016, (i) => {
      const k = Math.min(1, i / n),
        x = lerp(x0, f.x, k),
        y = lerp(SUN.y, 1.6, k ** 1.5),
        z = lerp(z0, f.z, k);
      w.fx.magic.orb(2, 2, x, y, z, lerp(SUN.r, 3.2, k), 0xff7a20);
      F.director.mark = { x, y, z, r: lerp(SUN.r, 3.2, k) };
      // 落ちた道筋に、長い炎の尾が残る
      for (let q = 0; q < 9; q++) {
        const a = rand(0, 6.283),
          r = rand(0.3, 1) * 2.4;
        w.fx.fire.lick({
          x: x + Math.cos(a) * r,
          y: y + rand(1, 7),
          z: z + Math.sin(a) * r,
          v: [rand(-1, 1), rand(4, 12), rand(-1, 1)],
          life: rand(0.35, 0.8),
          size: rand(0.9, 2),
          rise: 3,
        });
      }
      w.fx.fire.warm(f.x, 0.5, f.z, 0.6 + k);
      w.fx.blaze.light(f.x, f.z, 12, 0xff8a30, 0.8 + k * 1.6);
      if (i % 3 === 0) w.fx.air.ring(x, y, z, 0, 5, 0.3, 1.4, true);
      w.fx.addShake(0.3 + k * 0.4);
    });
  },
  /** 辺り一面を焼き尽くす、超大爆発。v は燃え続ける秒数 */
  inferna: ({ F, f }, v = 2.6) => {
    const { p, w } = F,
      B = w.fx.blaze,
      A = w.fx.fire,
      E: Element = { kind: 'fire', a: 0xff5a10, b: 0xffe8b0 },
      { x, z } = f;
    // 爆発の広がりを、画面に入れておく
    F.director.mark = { x: f.x, y: 2, z: f.z, r: 5 };
    w.fx.flash = 1;
    w.fx.invert(0.07);
    w.fx.punch(1);
    w.fx.shock(x, 1, z);
    w.fx.addShake(0.7);
    w.fx.magic.scorch(x, z, 13, v + 0.9);
    B.dome(x, 0.2, z, 9, E, 0.7);
    B.dome(x, 0.2, z, 5.5, E, 0.5);
    B.pillar(x, z, 2.6, 16, E, 0.9);
    B.crack(x, z, 6, E, 3);
    B.sparks(x, 1.5, z, 90, E, 22);
    B.light(x, z, 16, 0xff9a40, 2.4);
    w.fx.debris(x, z, 1, 60, 0x4a4444);
    w.fx.fireball(x, 1.4, z, 3);
    audio.cue('boom', 1, 0.45);
    audio.cue('boom', 0.9, 0.8);
    audio.sfx('break');
    audio.sfx('special');
    vibrate([120, 40, 260]);
    // 太陽が割れて、ふくらみながら空へ昇る
    often(F, 56, 0.016, (i) => {
      const k = i / 56;
      w.fx.magic.orb(
        2,
        2,
        x,
        1.2 + k * 3.2,
        z,
        SUN.r - 0.6 + (1 - (1 - k) ** 3) * 2.4,
        0xff7a20,
        1 - Math.max(0, k - 0.45) / 0.55,
      );
    });
    // 炎の輪が、床の端まで走る
    often(F, 26, 0.03, (i) => {
      const r = 1.6 + i * 0.42;
      for (let q = 0; q < 9; q++) {
        const a = q * 0.698 + i * 0.29 + rand(-0.2, 0.2);
        // 立っている主人公は、炎の輪が避けて通る
        if (Math.hypot(x + Math.cos(a) * r - p.x, z + Math.sin(a) * r - p.z) < 1.5) continue;
        A.lick({
          x: x + Math.cos(a) * r,
          y: 0.2,
          z: z + Math.sin(a) * r,
          v: [Math.cos(a) * 5, rand(3, 9), Math.sin(a) * 5],
          life: rand(0.55, 1.1),
          size: rand(0.8, 1.8),
          rise: 4,
        });
      }
      w.fx.addShake(0.55);
    });
    // 遅れて、あちこちで誘爆する
    often(F, 7, 0.17, (i) => {
      const a = i * 2.4 + 0.6,
        r = 2.4 + (i % 3) * 1.9,
        X = x + Math.cos(a) * r,
        Z = z + Math.sin(a) * r;
      if (Math.hypot(X - p.x, Z - p.z) < 2.4) return;
      w.fx.fireball(X, 0.6, Z, 1.6);
      B.flare(X, 1, Z, 2, E, 0.2);
      audio.cue('boom', 0.6, 1 + (i % 3) * 0.12);
      w.fx.addShake(0.5);
    });
    // 焼け野原に残る火と、空を覆う黒煙
    F.later(0.5, () =>
      often(F, Math.round((v - 0.4) / 0.03), 0.03, (i) => {
        for (let q = 0; q < 4; q++) {
          const a = rand(0, 6.283),
            r = Math.sqrt(rand(0, 1)) * 8.5,
            X = x + Math.cos(a) * r,
            Z = z + Math.sin(a) * r;
          if (Math.hypot(X - p.x, Z - p.z) < 1.2) continue;
          A.lick({
            x: X,
            y: 0.1,
            z: Z,
            v: [0, rand(0.6, 2.2), 0],
            life: rand(0.5, 1),
            size: rand(0.25, 0.6),
            rise: 2.4,
          });
          A.spark({
            x: X,
            y: 0.3,
            z: Z,
            v: [rand(-1, 1), rand(2, 6), rand(-1, 1)],
            life: rand(1, 2),
            size: rand(0.02, 0.045),
            rise: 1,
          });
          if (i % 4 === 0)
            A.smoke({
              x: X,
              y: 0.8,
              z: Z,
              v: [0, rand(1, 2.4), 0],
              life: rand(1.4, 2.4),
              size: rand(0.7, 1.3),
              rise: 1.4,
            });
        }
        A.warm(x, 0.5, z, 1.3);
      }),
    );
    F.later(v + 0.6, () => B.mood(false));
  },
  stow: ({ F: { p } }) => p.weapon?.held.stow(),
  /** 右手の包帯がほどけていく。v は秒数 */
  unwrap: ({ F }, v = 2) => {
    const { p, w } = F,
      n = Math.round((v + 1.2) / 0.016),
      arm = p.model.bone.armR2;
    audio.sfx('guard');
    w.fx.magic.wrap(arm, 0);
    often(F, n, 0.016, (i) => {
      const t = i * 0.016,
        k = clamp((t - 0.5) / (v - 0.5), 0, 1);
      w.fx.magic.wrap(arm, k * k * (3 - 2 * k) * 1.05 + Math.max(0, t - v) * 0.7);
      if (t > 0.6 && i % 14 === 0) audio.sfx('swing');
      // ほどけた所から、黒い炎が漏れ出す
      if (k > 0.05 && i % 2) {
        const h = part(F, 'handR');
        w.fx.fire.lick({
          x: h.x + rand(-0.05, 0.05),
          y: h.y + rand(-0.14, 0.05),
          z: h.z + rand(-0.05, 0.05),
          v: [rand(-0.2, 0.2), rand(0.4, 1.1), rand(-0.2, 0.2)],
          life: rand(0.2, 0.4),
          size: rand(0.05, 0.1) * (0.5 + k),
          tint: BLACK,
        });
      }
    });
    F.later(v + 1.2, () => w.fx.magic.wrap(null));
  },
  /** 右腕に、黒い炎が燃え広がる。v は秒数 */
  blackarm: ({ F }, v = 3) => {
    const { p, w } = F,
      n = Math.round(v / 0.016);
    audio.cue('el.fire', 1, 0.6);
    w.fx.blaze.mood(true, 0x120620);
    often(F, n, 0.016, (i) => {
      const k = Math.min(1, (i / n) * 1.6),
        h = part(F, 'handR'),
        e = part(F, 'armR2');
      for (let q = 0; q < 2 + +(k > 0.5); q++) {
        const s = rand(0, 1);
        w.fx.fire.lick({
          x: lerp(h.x, e.x, s) + rand(-0.05, 0.05),
          y: lerp(h.y, e.y, s) + rand(-0.03, 0.08),
          z: lerp(h.z, e.z, s) + rand(-0.05, 0.05),
          v: [rand(-0.5, 0.5), rand(0.3, 1.2), rand(-0.5, 0.5)],
          life: rand(0.22, 0.42),
          size: rand(0.09, 0.17) * (0.6 + k * 0.7),
          rise: 1.2,
          tint: BLACK,
        });
      }
      if (i % 3 === 0)
        w.fx.fire.spark({
          ...h,
          v: [rand(-1.6, 1.6), rand(0.6, 3), rand(-1.6, 1.6)],
          life: rand(0.5, 1),
          size: 0.02,
          tint: BLACK,
        });
      if (i % 40 === 20) {
        w.fx.blaze.crack(p.x, p.z, 1 + k * 1.4, { kind: 'light', a: 0x8a3cff, b: 0xe0c0ff }, 1.6);
        w.fx.shock(p.x, 0.8, p.z);
        audio.cue('boom', 0.3 + k * 0.3, 0.6);
      }
      w.fx.blaze.light(p.x, p.z, 3, 0x8a4cff, 0.4 + k * 0.8);
      w.fx.addShake(0.04 + k * 0.16);
    });
  },
  /** 右手から黒い龍を放ち、v 秒かけて空を巡らせ、相手に突っ込ませる */
  rear: ({ F }, v = 1.7) => {
    const { p, w } = F,
      h = part(F, 'handR'),
      E: Element = { kind: 'light', a: 0x8a3cff, b: 0xe8d0ff };
    w.fx.rear(h, p, p.dir, 1.5, v);
    w.fx.release(h.x, h.y, h.z, 1, 1);
    w.fx.shock(h.x, h.y, h.z);
    w.fx.blaze.crack(p.x, p.z, 2.6, E, 2.4);
    w.fx.debris(p.x, p.z, 0.3, 20, 0x6a6478);
    w.fx.addShake(0.6);
    audio.sfx('heavy', 'psy');
    audio.cue('boom', 1, 0.7);
    vibrate([60, 20, 120]);
    often(F, Math.round(v / 0.05), 0.05, () => {
      w.fx.crown(HEAD);
      F.director.mark = { x: HEAD.x, y: HEAD.y, z: HEAD.z, r: 1.25 };
      w.fx.addShake(0.1);
    });
    F.later(0.35, () => {
      audio.cue('el.fire', 1, 0.45);
      audio.cue('boom', 0.8, 1.2);
    });
  },
  prowl: ({ F, f }, v = 3.5) => {
    const { p, w } = F,
      h = part(F, 'handR'),
      E: Element = { kind: 'light', a: 0x8a3cff, b: 0xe8d0ff };
    // 頭上へ立ち上がっていたら、その頭の所から飛び出す
    w.fx.prowl(w.fx.crown(HEAD) ? { ...HEAD } : h, mid(f), 1.7, v);
    w.fx.release(h.x, h.y, h.z, 1, 1);
    w.fx.blackfire(h.x + Math.sin(p.dir) * 0.8, h.y, h.z + Math.cos(p.dir) * 0.8, 0.7);
    w.fx.shock(h.x, h.y, h.z);
    w.fx.blaze.crack(p.x, p.z, 2.6, E, 2.4);
    w.fx.debris(p.x, p.z, 0.3, 20, 0x6a6478);
    w.fx.addShake(0.6);
    audio.sfx('heavy', 'psy');
    audio.cue('boom', 1, 0.7);
    vibrate([60, 20, 120]);
    often(F, Math.round(v / 0.05), 0.05, (i) => {
      const q = part(F, 'handR');
      w.fx.mount(HEAD);
      F.director.mark = { x: HEAD.x, y: HEAD.y, z: HEAD.z, r: 1.8 };
      // 尾が抜けるまで、手元から黒い炎が吹き出す
      if (i < 16)
        for (let k = 0; k < 4; k++)
          w.fx.fire.lick({
            ...q,
            v: [Math.sin(p.dir) * rand(3, 7) + rand(-1, 1), rand(0.5, 3), Math.cos(p.dir) * rand(3, 7) + rand(-1, 1)],
            life: rand(0.3, 0.6),
            size: rand(0.25, 0.45),
            tint: BLACK,
          });
      w.fx.addShake(0.14 + (i * 0.05 > v * 0.8 ? 0.3 : 0));
      if (i % 14 === 7) audio.cue('el.fire', 0.8, 0.5);
      if (i % 18 === 9) audio.cue('el.wind', 0.8, 0.6);
    });
    F.later(v * 0.8, () => {
      audio.sfx('inhale');
      audio.sfx('swingHeavy');
    });
  },
};

/** 空から床まで、特大の雷を落とす。k は太さと、火の玉や煙の濃さ。1 より小さいと、中の人が見える */
function thunder(F: Fight, f: { x: number; z: number }, k: number) {
  const { w } = F,
    B = w.fx.blaze;
  audio.cue('el.bolt', 1, 0.6);
  audio.cue('boom', 1, 0.7);
  audio.sfx('break');
  w.fx.flash = Math.max(w.fx.flash, 0.9);
  w.fx.invert(0.06);
  w.fx.punch(1);
  w.fx.addShake(0.7);
  w.fx.shock(f.x, 1, f.z);
  vibrate([80, 30, 200]);
  B.pillar(f.x, f.z, 0.9 * k, 30, BOLT, 0.5);
  B.crack(f.x, f.z, 4.4, BOLT, 2.6);
  B.dome(f.x, 0.2, f.z, 3.6, BOLT, 0.45);
  B.light(f.x, f.z, 9, 0x9ad0ff, 2);
  if (k >= 1) w.fx.fireball(f.x, 0.5, f.z, 1.2);
  B.smoke(f.x, 0.3, f.z, Math.round(18 * k), DUST, 2.4, 1.8, 1);
  w.fx.debris(f.x, f.z, 0.5, 38, 0x8a93a8);
  w.fx.magic.scorch(f.x, f.z, 2.8, 1.4);
  often(F, k >= 1 ? 12 : 6, 0.045, (i) => {
    const a = i * 2.4,
      r = i < 4 ? i * 0.12 : (i - 2) * 0.3;
    B.bolt(f.x + Math.sin(a) * r, f.z + Math.cos(a) * r, 30, BOLT, (i < 4 ? 11 : 4.5) * k * k, 0.3);
    // 床を這う電気
    for (let q = 0; q < 3; q++) {
      const g = a + q * 2.1,
        s = rand(1.4, 4);
      B.trace(
        { x: f.x, y: 0.1, z: f.z },
        { x: f.x + Math.sin(g) * s, y: rand(0.05, 0.5), z: f.z + Math.cos(g) * s },
        BOLT,
        0.14,
        0.03,
      );
    }
    w.fx.addShake(0.4);
    if (i % 4 === 1) audio.cue('el.bolt', 0.7, 0.9);
  });
}

/** 必殺技の締め。体力は、ここで一度に減る */
function burst({ F, f, a, grand }: Scene, h: StageHit) {
  const { p, w } = F,
    all = w.living;
  w.fx.finish.land();
  for (const o of all) {
    if (Math.hypot(o.x - f.x, o.z - f.z) > REACH) continue;
    const dmg =
        totalDamage(grand!) *
        (p.special?.arte ? FINISH_ARTE : FINISH) *
        (all.length > 1 ? 0.62 : 1) *
        p.might *
        p.bite(o) *
        (1 + p.fx('grand')),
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
    scene: Scene = { F, f, a, name: grand?.name ?? m.name, grand, at },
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
      { ...m, finishVfxPreset: p.vfxOf(want) },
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
      for (const o of S.herd || S.all || grand ? w.living : [f]) {
        const c = h.by && o === f ? part(F, h.by) : { ...mid(o), y: mid(o).y + (h.high ?? 0) },
          way = a + (h.way ?? 0),
          src = { x: o.x - Math.sin(way), z: o.z - Math.cos(way) };
        if (!h.shot && Math.hypot(o.x - p.x, o.z - p.z) > 3.4) continue;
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
    gone = false;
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
    // 必殺の見せ場では、爆発までの間、刃の軌跡を出さない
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
    if (w.fx.guard.busy) D.mark = { x: w.fx.guard.group.position.x, y: 2.2, z: w.fx.guard.group.position.z, r: 1.25 };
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
/** 必殺技を、舞台で見せる。大きな相手は打ち上げられないので、従来の台本に任せる */
export const canStage = (d: SpecialDef, f: Foe) => onStage(d, f);
export function* stagedSpecial(F: Fight, f: Foe, d: SpecialDef, want: Finisher): Script {
  yield* staged(F, STYLES[F.p.styleId].attack, f, STAGES[d.stage!], d, want);
}

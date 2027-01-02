import { audio } from '../audio/audio';
import { PROLOGUE } from '../config/prologue';
import { SCENE } from '../config/voice';
import type { Focus } from '../render/camera';
import { AVATAR } from '../render/vrm';
import { AIR, Springs } from '../render/spring';
import { placeArms } from '../render/placearm';
import { VICTORY } from '../config/stance';
import { ReelView } from '../ui/reel';
import { BattleFlow } from './battle';
import { GRADES } from '../config/look';
import { LIGHTS } from './common';

/** 主人公の立つ所 [x, z, 向き] */
const MARK = [-60, -90, -1.45] as const;
/** 見下ろすビルの屋上の縁と高さ（m）、立つ向き */
const ROOF = { x: -52, z: -74.9, y: 132, dir: Math.PI + 0.75 };
/** 跳ぶ場面の区切り（秒）：踏み切る、いちばん高い所、降り立つ */
const LEAP = { go: 0.5, top: 2.15, land: 2.6, over: 5 };
/** スーツに戻り始める時刻と、戻り終える時刻（場面ごとの秒） */
const SUIT = { from: 0.7, till: 2.1 };
/** 場面の番号 */
const N = { order: 2, leap: 3, roof: 4, suit: 5 };
/** 題字を見せておく秒 */
const TITLE = 2.6;
const ease = (k: number) => {
  const c = Math.min(1, Math.max(0, k));
  return c * c * (3 - 2 * c);
};

/** 冒頭の場面。夜の街に立つ主人公が指令を受け、会社員の姿に変わって、題字が出る。触ると次へ、いつでも飛ばせる */
export abstract class ReelFlow extends BattleFlow {
  private reelV: ReelView | null = null;
  /** いまの場面の番号。-1 は幕の裏、PROLOGUE.length は題字 */ private reelN = -1;
  private reelT = 0;
  private reelSec = 0;
  private cue = 0;
  private reelDone: () => void = () => {};
  /** 宙にいる間。足元の影を描かない */ protected aloft = false;
  /** 冒頭の間の、主人公の姿勢 */
  protected get reelPose() {
    return 'stand';
  }

  protected playReel(name: string, done: () => void) {
    const w = this.world,
      p = this.player,
      tk = ++this.token;
    this.reelDone = done;
    this.ui.hud(false);
    this.input.setEnabled(false);
    this.reelN = -1;
    this.reelV = new ReelView(
      this.ui.root,
      name,
      () => {
        // 画面を離れて戻った後、触るまで音が止まる端末がある
        audio.unlock();
        if (this.reelN >= 0 && this.reelN < PROLOGUE.length && this.reelT > 0.5) this.nextCut();
      },
      () => this.reelN < PROLOGUE.length && this.nextCut(PROLOGUE.length),
    );
    void audio.voice.load(SCENE);
    // 黒い幕が描かれてから、夜の街を組む
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (tk !== this.token) return;
        this.evening = true;
        this.loadStage('akiba');
        this.story.group.visible = false;
        this.setMode('reel');
        p.reset(MARK[0], MARK[1], p.maxHp);
        p.dir = MARK[2];
        p.change('armed');
        w.cat.settle(MARK[0], MARK[1] + 60, 0);
        w.stage.night();
        const l = LIGHTS.night;
        w.setLight(l.sky, l.ground, l.key, l.bg, l.near, l.far);
        this.display.post.grade = GRADES.night;
        w.cam.focus = this.reelShot(0, 0);
        w.cam.cut();
        audio.play('joker');
        // 街を組む間に声が手放されることがあるので、ここで待つ
        const voice = Promise.race([audio.voice.load(SCENE), new Promise((go) => setTimeout(go, 6000))]);
        void voice.then(() => {
          if (tk === this.token && this.reelN < 0) this.nextCut(0);
        });
      }),
    );
  }
  private nextCut(n = this.reelN + 1) {
    const w = this.world,
      p = this.player,
      v = this.reelV!;
    this.reelN = n;
    this.reelT = this.cue = 0;
    audio.silence(SCENE);
    if (n >= PROLOGUE.length) {
      this.reelSec = TITLE;
      v.title();
      audio.play('');
      audio.sfx('special');
      audio.cue('boom', 0.9);
      return;
    }
    const d = PROLOGUE[n],
      sec = audio.say(SCENE, `say-${d.key}`);
    this.reelSec = sec ? sec + 0.75 : d.sec;
    v.dark(false);
    v.say(d.text);
    v.when(n ? '' : '3月31日　23:47　秋葉原');
    v.order(0);
    // 先へ飛ばされても、立つ所と風がその場面どおりになるようにする
    const high = n >= N.roof;
    this.aloft = false;
    p.x = high ? ROOF.x : MARK[0];
    p.z = high ? ROOF.z : MARK[1];
    p.dir = high ? ROOF.dir : n === N.leap ? Math.atan2(ROOF.x - MARK[0], ROOF.z - MARK[1]) : MARK[2];
    w.stage.hoist(high ? ROOF.y : 0);
    const [ax, ay, az] = AIR.akiba,
      gust = high ? 3.2 : 1;
    Springs.air.set(ax * gust, ay * gust, az * gust);
    p.model.brace.low = p.model.brace.tuck = 0;
    if (n !== N.roof) for (const c of p.model.carry) c.k = 0;
    w.cam.focus = this.reelShot(n, 0);
    w.cam.cut();
  }
  /** 場面ごとの構図。どれも、ゆっくり動かし続ける */
  private reelShot(n: number, t: number): Focus {
    const p = this.player,
      h = p.model.height,
      k = Math.min(1, t / Math.max(1, this.reelSec)),
      at = (y: number, dist: number, yaw: number, height: number, fov: number, more: Partial<Focus> = {}): Focus => ({
        x: p.x,
        z: p.z,
        y: h * y,
        dist,
        height: more.free ? h * height : Math.max(1.02, h * height),
        yaw: p.dir + yaw,
        fov,
        hard: true,
        ...more,
      });
    return [
      // 街を見下ろす背中へ、遠くから近づく
      () => at(0.62, 6.4 - 1.9 * k, Math.PI - 0.42 + 0.12 * k, 0.66, 40, { shift: 0.02 }),
      // 横顔から正面へ回り込む
      () => at(0.9, 1.75 - 0.2 * k, 1.05 - 0.6 * k, 0.9, 30, { shift: 0.03 }),
      // 指令書を読む間。人を画面の上へ寄せる
      () => at(0.8, 2.7 - 0.2 * k, -0.55 + 0.1 * k, 0.78, 34, { shift: 0.16 }),
      // 後ろの低い所から見上げたまま、一緒に昇っていく
      () => {
        const up = ease((t - LEAP.go) / 0.5),
          down = ease((t - LEAP.top) / (LEAP.land - LEAP.top));
        return at(0.62, 4.6 + 1.2 * up, Math.PI - 0.55 + 0.35 * up, 0.3 - 0.95 * up + 1.7 * down, 50, {
          free: true,
          shift: 0.02,
        });
      },
      // 屋上。背中越しに街を見下ろし、途中で、下から見上げる正面へ切り替わる
      () =>
        k < 0.46
          ? at(0.3, 3.3 - 1.2 * k, Math.PI - 0.5 + 0.3 * k, 2.15, 56, { free: true, shift: 0.02 })
          : at(0.68, 2.9 - 0.9 * k, 0.45 - 0.25 * k, 0.3, 42, { free: true, shift: 0.05 }),
      // スーツへ変わり、顔へ寄って終わる
      () =>
        at(0.56 + 0.3 * ease((t - SUIT.till) / 1.4), 3.4 - 1.5 * ease((t - SUIT.till) / 1.4), 0.18, 0.72, 36, {
          free: true,
        }),
    ][Math.min(n, N.suit)]();
  }
  protected updateReel(real: number) {
    if (this.reelN < 0) return;
    const w = this.world,
      p = this.player,
      v = this.reelV!,
      B = w.fx.blaze,
      el = p.element;
    this.reelT += real;
    const t = this.reelT,
      n = this.reelN;
    if (n >= PROLOGUE.length) {
      if (t < this.reelSec || this.cue) return;
      // 題字を出したまま、朝の駅前を組み立てる
      this.cue = 1;
      this.story.group.visible = true;
      w.stage.hoist(0);
      for (const c of p.model.carry) c.k = 0;
      p.model.brace.low = p.model.brace.tuck = 0;
      this.reelDone();
      v.close();
      this.reelV = null;
      this.reelN = -1;
      return;
    }
    w.cam.focus = this.reelShot(n, t);
    // 裏で街の描き方を用意する間に、スーツへ戻されることがある
    if (this.cue < 2 || n < N.suit) if (AVATAR.body && AVATAR.body.form !== 'armed') p.change('armed');
    if (n === N.order) {
      const row = Math.min(4, 1 + Math.floor((t / this.reelSec) * 4.6));
      if (row !== this.cue) {
        this.cue = row;
        v.order(row);
        audio.sfx('ui');
      }
    } else if (n === N.leap) this.leapUp(t);
    else if (n === N.roof) {
      // 片手を腰に当て、街を見下ろす
      placeArms(p.model, VICTORY.arms, 1);
      if (!this.cue && t > this.reelSec * 0.46) {
        this.cue = 1;
        w.cam.cut();
      }
    } else if (n === N.suit) {
      if (!this.cue) {
        this.cue = 1;
        audio.sfx('charge');
      }
      const k = (t - SUIT.from) / (SUIT.till - SUIT.from),
        y = (p.model.height + 0.12) * (1 - ease(k));
      if (k >= 0 && k < 1) {
        // 頭の上から足元へ、陣が下りながらスーツに変わる
        AVATAR.body?.wipe(y, el.a);
        if (this.cue === 1) {
          this.cue = 2;
          this.ring = [B.circle(p.x, y, p.z, 1, el, (SUIT.till - SUIT.from) * 1.3, 2.4)];
        }
        for (const c of this.ring) c.mesh.position.set(p.x, Math.max(0.03, y), p.z);
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * 6.283,
            r = 0.35 + Math.random() * 0.5;
          B.puff(
            p.x + Math.cos(a) * r,
            y,
            p.z + Math.sin(a) * r,
            [0, 0.3 + Math.random(), 0],
            0.45,
            0.03,
            i ? el.a : el.b,
            2.4,
          );
        }
      } else if (k >= 1 && this.cue < 3) {
        this.cue = 3;
        p.change('suit');
        w.fx.ring(p.x, p.z, 2.2, el.b, 0.5);
      }
    }
    if (t >= this.reelSec) this.nextCut();
  }
  /** 魔法陣を踏んで跳び、宙でもう1度踏んで、ビルの屋上へ降り立つ */
  private leapUp(t: number) {
    const w = this.world,
      p = this.player,
      el = p.element,
      B = w.fx.blaze,
      m = p.model,
      u = Math.min(1, Math.max(0, (t - LEAP.go) / (LEAP.top - LEAP.go))),
      d = Math.min(1, Math.max(0, (t - LEAP.top) / (LEAP.land - LEAP.top))),
      peak = ROOF.y + LEAP.over,
      y = d > 0 ? peak - LEAP.over * d * d : peak * (1 - (1 - u) ** 1.9),
      mix = (a: number, b: number, k: number) => a + (b - a) * k;
    // 壁の外側を昇り、縁を越えてから屋上へ入る
    p.x = mix(MARK[0], ROOF.x, 0.85 * ease(u) + 0.15 * ease(d));
    p.z = mix(mix(MARK[1], -80, ease(u)), ROOF.z, ease(d));
    w.stage.hoist(y);
    this.aloft = u > 0 && d < 1;
    m.brace.low = t < LEAP.go || t > LEAP.land ? 1 : 0;
    m.brace.tuck = this.aloft ? 1 : 0;
    const step = (at: number, size: number) => {
      // 足場の陣は、踏んだ所に残り、景色と一緒に下へ流れる
      const c = B.circle(p.x, 0.02, p.z, size, el, 0.9, 3);
      this.ring.push(c);
      this.foot.push({ c, x: p.x, y: at, z: p.z });
      audio.cue('leap', 1, size > 1.3 ? 0.9 : 1.15);
      audio.cue('el.wind', 0.7);
    };
    if (!this.cue) {
      this.cue = 1;
      this.foot = [];
      audio.sfx('charge');
    }
    if (this.cue === 1 && t >= LEAP.go) {
      this.cue = 2;
      step(0, 1.5);
    }
    if (this.cue === 2 && y > 62) {
      this.cue = 3;
      step(y, 1.1);
    }
    for (const f of this.foot) f.c.mesh.position.set(f.x, f.y - y + 0.02, f.z);
    // 風を切る光の筋
    if (this.aloft)
      for (let i = 0; i < 2; i++) {
        const a = Math.random() * 6.283,
          r = 0.7 + Math.random() * 1.6;
        B.puff(
          p.x + Math.cos(a) * r,
          2.6,
          p.z + Math.sin(a) * r,
          [0, (d > 0 ? 9 : -16) * (0.7 + Math.random() * 0.6), 0],
          0.3,
          0.03,
          i ? el.a : el.b,
          1.6,
        );
      }
    if (this.cue === 3 && d >= 1) {
      this.cue = 4;
      audio.cue('land');
      w.fx.ring(p.x, p.z, 3, el.b, 0.6);
    }
  }
  private foot: { c: ReelFlow['ring'][0]; x: number; y: number; z: number }[] = [];
  private ring: ReturnType<BattleFlow['world']['fx']['blaze']['circle']>[] = [];
}

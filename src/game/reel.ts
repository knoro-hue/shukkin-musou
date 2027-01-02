import { audio } from '../audio/audio';
import { PROLOGUE } from '../config/prologue';
import { SCENE } from '../config/voice';
import type { Focus } from '../render/camera';
import { AVATAR } from '../render/vrm';
import { erupt, gather, type Span } from '../render/summon';
import { ReelView } from '../ui/reel';
import { BattleFlow, VOICE_OF } from './battle';
import { GRADES } from '../config/look';
import { LIGHTS } from './common';
import { graspOf } from '../render/held';
import * as THREE from 'three';

/** 主人公の立つ所 [x, z, 向き] */
const MARK = [-60, -90, -1.45] as const;
/** 武器が現れ始める時刻と、形になる時刻。スーツに戻り始める時刻と、戻り終える時刻（場面ごとの秒） */
const ARM = { from: 0.5, till: 1.5 },
  SUIT = { from: 0.7, till: 2.1 };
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
  private melt: Span[] = [];
  private reelDone: () => void = () => {};
  /** 冒頭の間の、主人公の姿勢 */
  protected get reelPose() {
    return this.reelN === 3 && this.player.weapon?.held.shown ? this.player.stance : 'stand';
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
    // 先へ飛ばされても、姿がその場面どおりになるようにする
    if (n === 3) {
      p.draw(true);
      p.weapon!.held.show(false);
    } else if (p.weapon) {
      this.melt = p.weapon.held.shown ? p.weapon.held.spans : [];
      p.weapon.held.show(false);
      p.model.grasp = 'open';
    }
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
        height: Math.max(1.02, h * height),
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
      // 武器が現れる。全身が入る引き
      () => at(0.62, 4.1 - 0.5 * k, -0.35 + 0.15 * k, 0.5, 40, { shift: 0.05 }),
      // スーツへ変わり、顔へ寄って終わる
      () => at(0.56 + 0.3 * ease((t - SUIT.till) / 1.4), 3.4 - 1.5 * ease((t - SUIT.till) / 1.4), 0.18, 0.72, 36),
    ][Math.min(n, 4)]();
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
      this.reelDone();
      v.close();
      this.reelV = null;
      this.reelN = -1;
      return;
    }
    w.cam.focus = this.reelShot(n, t);
    // 裏で街の描き方を用意する間に、スーツへ戻されることがある
    if (this.cue < 2 || n < 4) if (AVATAR.body && AVATAR.body.form !== 'armed') p.change('armed');
    const palms = () => [p.model.bone.handR.getWorldPosition(new THREE.Vector3())];
    if (n === 2) {
      const row = Math.min(4, 1 + Math.floor((t / this.reelSec) * 4.6));
      if (row !== this.cue) {
        this.cue = row;
        v.order(row);
        audio.sfx('ui');
      }
    } else if (n === 3) {
      v.order(0);
      const { held } = p.weapon!,
        k = (t - ARM.from) / (ARM.till - ARM.from);
      if (k < 1) gather(w.fx, p.x, p.z, palms(), el, Math.max(0, Math.min(1, k + 0.3)), real);
      if (k >= 0 && !this.cue) {
        this.cue = 1;
        held.equip();
        held.show(true);
        p.model.grasp = graspOf(held.id);
        audio.sfx('charge');
        audio.cue(VOICE_OF[el.kind], 0.7);
      }
      if (this.cue === 1) held.grow(Math.max(0.01, ease(k)));
      if (k >= 1 && this.cue === 1) {
        this.cue = 2;
        erupt(w.fx, p.x, p.z, p.dir, held.spans, el, 0.8);
        audio.cue('draw', 0.8);
      }
    } else if (n === 4) {
      if (!this.cue) {
        this.cue = 1;
        if (this.melt.length) erupt(w.fx, p.x, p.z, p.dir, this.melt, el, 0.5);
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
  private ring: ReturnType<BattleFlow['world']['fx']['blaze']['circle']>[] = [];
}
